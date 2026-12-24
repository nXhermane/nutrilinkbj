import { performance } from 'node:perf_hooks';

import { JobResult, NotificationType } from '@nutrilink/database/enums';

import { db, type DbClient } from '../../lib/db';
import { logger } from '../../lib/logger';
import type { Clock } from '../../providers/clock/clock.interface';
import { clockInstant } from '../../utils/clock-instant';
import {
  listValidatedMealPlanMissionIds,
  makeValidatedMealPlanAvailableAtPickup,
} from '../meal-plans/meal-plans.service';
import {
  listDuePlanAvailabilityMissions,
  listMissionsAwaitingReport,
} from '../missions/missions.internal';
import {
  buildDeduplicationKey,
  findExistingNotificationDeduplicationKeys,
  notify,
} from '../notifications/notifications.service';
import {
  NOTIFICATION_TARGET_TYPES,
  type NotificationEvent,
} from '../notifications/notifications.types';
import {
  JOB_TASK_NAMES,
  type JobTaskName,
  type JobTaskResult,
  type JobsTickResponse,
} from './jobs.types';

export const JOBS_TICK_BUDGET_MS = 60_000;
export const JOBS_TICK_MAX_ITEMS_PER_TASK = 100;

export interface JobsTaskContext {
  now: Temporal.Instant;
  deadline: number;
  maxItemsPerTask: number;
}

export interface JobsTaskOutcome {
  processedCount: number;
  truncated: boolean;
}

export type JobsTaskHandler = (
  tx: DbClient,
  context: JobsTaskContext,
) => Promise<JobsTaskOutcome>;

export interface JobsDependencies {
  clock: Clock;
  maxDurationMs?: number;
  maxItemsPerTask?: number;
  taskHandlers?: Partial<Record<JobTaskName, JobsTaskHandler>>;
}

const taskOrder: JobTaskName[] = [
  JOB_TASK_NAMES.REMIND_MISSING_REPORTS,
  JOB_TASK_NAMES.MAKE_PLANS_AVAILABLE,
];

function missingReportEvents(
  mission: Awaited<ReturnType<typeof listMissionsAwaitingReport>>[number],
  reminderDate: string,
): NotificationEvent[] {
  const recipientIds = new Set(
    [mission.prescriber?.userId, mission.executor?.userId].filter(
      (userId): userId is string => typeof userId === 'string',
    ),
  );

  return [...recipientIds].map((recipientId) => ({
    eventType: NotificationType.REPORT_REQUIRED,
    recipientId,
    deduplicationEntityId: `${mission.id}:${reminderDate}`,
    targetId: mission.id,
    targetType: NOTIFICATION_TARGET_TYPES.MISSION,
    title: 'Compte rendu requis',
    body: `Le compte rendu de la mission ${mission.missionNumber} est attendu.`,
  }));
}

async function remindMissingReports(
  tx: DbClient,
  context: JobsTaskContext,
): Promise<JobsTaskOutcome> {
  const missions = await listMissionsAwaitingReport(tx);
  const reminderDate = context.now.toString().slice(0, 10);
  const groups = missions
    .map((mission) => ({
      missionId: mission.id,
      events: missingReportEvents(mission, reminderDate),
    }))
    .filter((group) => group.events.length > 0);
  const eventKeys = groups.flatMap((group) =>
    group.events.map((event) => buildDeduplicationKey(event)),
  );
  const existingKeys = await findExistingNotificationDeduplicationKeys(
    eventKeys,
    tx,
  );
  const pendingGroups = groups.flatMap((group) => {
    const events = group.events.filter(
      (event) => !existingKeys.has(buildDeduplicationKey(event)),
    );
    return events.length > 0 ? [{ missionId: group.missionId, events }] : [];
  });
  const selected = pendingGroups.slice(0, context.maxItemsPerTask);
  let processedCount = 0;
  let attemptedCount = 0;

  for (const group of selected) {
    if (performance.now() >= context.deadline) break;
    attemptedCount += 1;
    for (const event of group.events) {
      // eslint-disable-next-line no-await-in-loop -- conserve l’ordre et l’atomicité du groupe de notifications
      await notify(event, tx);
      processedCount += 1;
    }
  }

  return {
    processedCount,
    truncated:
      pendingGroups.length > selected.length ||
      attemptedCount < selected.length,
  };
}

async function makePlansAvailable(
  tx: DbClient,
  context: JobsTaskContext,
): Promise<JobsTaskOutcome> {
  const dueMissions = await listDuePlanAvailabilityMissions(tx, context.now);
  const validatedPlanMissionIds = new Set(
    await listValidatedMealPlanMissionIds(
      tx,
      dueMissions.map((mission) => mission.id),
    ),
  );
  const eligibleMissions = dueMissions.filter((mission) =>
    validatedPlanMissionIds.has(mission.id),
  );
  const selected = eligibleMissions.slice(0, context.maxItemsPerTask);
  let processedCount = 0;
  let attemptedCount = 0;

  for (const mission of selected) {
    if (performance.now() >= context.deadline) break;
    attemptedCount += 1;
    // eslint-disable-next-line no-await-in-loop -- chaque transition mission/plan est transactionnelle et séquentielle
    const planMadeAvailable = await makeValidatedMealPlanAvailableAtPickup(
      tx,
      mission,
      context.now,
    );
    if (planMadeAvailable) {
      processedCount += 1;
    }
  }

  return {
    processedCount,
    truncated:
      eligibleMissions.length > selected.length ||
      attemptedCount < selected.length,
  };
}

const defaultTaskHandlers: Record<JobTaskName, JobsTaskHandler> = {
  [JOB_TASK_NAMES.REMIND_MISSING_REPORTS]: remindMissingReports,
  [JOB_TASK_NAMES.MAKE_PLANS_AVAILABLE]: makePlansAvailable,
};

async function createTaskSavepoint(tx: DbClient): Promise<void> {
  await tx.execute(
    tx.raw.sql`SAVEPOINT jobs_tick_task`.affectedCount().build(),
  );
}

async function rollbackTaskSavepoint(tx: DbClient): Promise<void> {
  await tx.execute(
    tx.raw.sql`ROLLBACK TO SAVEPOINT jobs_tick_task`.affectedCount().build(),
  );
  await tx.execute(
    tx.raw.sql`RELEASE SAVEPOINT jobs_tick_task`.affectedCount().build(),
  );
}

async function releaseTaskSavepoint(tx: DbClient): Promise<void> {
  await tx.execute(
    tx.raw.sql`RELEASE SAVEPOINT jobs_tick_task`.affectedCount().build(),
  );
}

async function runTask(
  tx: DbClient,
  taskName: JobTaskName,
  handler: JobsTaskHandler,
  context: JobsTaskContext,
  clock: Clock,
): Promise<{ result: JobTaskResult; truncated: boolean }> {
  const startedAt = clockInstant(clock);
  const startedMonotonic = performance.now();
  const jobRun = await tx.orm.public.JobRun.create({
    taskName,
    startedAt,
    status: JobResult.SUCCESS,
    processedCount: 0,
  });
  await createTaskSavepoint(tx);

  let outcome: JobsTaskOutcome;
  try {
    outcome = await handler(tx, context);
    await releaseTaskSavepoint(tx);
  } catch (error) {
    await rollbackTaskSavepoint(tx);
    const finishedAt = clockInstant(clock);
    const durationMs = Math.max(
      0,
      Math.round(performance.now() - startedMonotonic),
    );
    await tx.orm.public.JobRun.where({ id: jobRun.id }).update({
      finishedAt,
      durationMs,
      status: JobResult.FAILURE,
      processedCount: 0,
      errorDetails: 'Task execution failed',
    });
    logger.error('Periodic task failed', {
      taskName,
      errorType: error instanceof Error ? error.name : 'UnknownError',
    });

    return {
      result: {
        name: taskName,
        status: JobResult.FAILURE,
        processed: 0,
        durationMs: durationMs,
      },
      truncated: false,
    };
  }

  const finishedAt = clockInstant(clock);
  const durationMs = Math.max(
    0,
    Math.round(performance.now() - startedMonotonic),
  );
  await tx.orm.public.JobRun.where({ id: jobRun.id }).update({
    finishedAt,
    durationMs,
    status: JobResult.SUCCESS,
    processedCount: outcome.processedCount,
    errorDetails: null,
  });

  return {
    result: {
      name: taskName,
      status: JobResult.SUCCESS,
      processed: outcome.processedCount,
      durationMs: durationMs,
    },
    truncated: outcome.truncated,
  };
}

export async function tryAcquireJobsTickLock(
  client: DbClient,
): Promise<boolean> {
  const result = await client.query(
    client.raw
      .sql`SELECT pg_try_advisory_xact_lock(1314210892, 1246776149) AS acquired`
      .returnsRow({ acquired: 'pg/bool@1' })
      .build(),
  );

  return result[0]?.acquired === true;
}

export async function runJobsTick(
  deps: JobsDependencies,
): Promise<JobsTickResponse> {
  const startedMonotonic = performance.now();
  const maxDurationMs = Math.max(0, deps.maxDurationMs ?? JOBS_TICK_BUDGET_MS);
  const maxItemsPerTask = Math.max(
    1,
    Math.floor(deps.maxItemsPerTask ?? JOBS_TICK_MAX_ITEMS_PER_TASK),
  );
  const now = clockInstant(deps.clock);

  return db.transaction(async (tx) => {
    if (!(await tryAcquireJobsTickLock(tx))) return { skipped: true };

    const deadline = startedMonotonic + maxDurationMs;
    const context: JobsTaskContext = { now, deadline, maxItemsPerTask };
    const tasks: JobTaskResult[] = [];
    let truncated = false;

    for (const taskName of taskOrder) {
      if (performance.now() >= deadline) {
        truncated = true;
        break;
      }

      // eslint-disable-next-line no-await-in-loop -- les tâches partagent un verrou et des savepoints ordonnés
      const taskExecution = await runTask(
        tx,
        taskName,
        deps.taskHandlers?.[taskName] ?? defaultTaskHandlers[taskName],
        context,
        deps.clock,
      );
      tasks.push(taskExecution.result);
      if (taskExecution.truncated) truncated = true;
    }

    return { skipped: false, truncated, tasks };
  });
}
