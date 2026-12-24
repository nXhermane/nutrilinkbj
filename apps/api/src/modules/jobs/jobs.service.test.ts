import { beforeEach, describe, expect, it } from 'bun:test';

import {
  JobResult,
  MissionStatus,
  MissionType,
  NotificationType,
  PlanStatus,
  PlanVersionStatus,
} from '@nutrilink/database';

import { db } from '../../lib/db';
import { FixedClock } from '../../providers/clock/fixed.provider';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import {
  buildMealPlan,
  buildMealPlanVersion,
} from '../../test/meal-plans-builders';
import { buildMission } from '../../test/missions-builders';
import { runJobsTick, type JobsTaskHandler } from './jobs.service';
import { JOB_TASK_NAMES } from './jobs.types';
import type { JobsTickResponse, JobTaskName } from './jobs.types';

const databaseAvailable = await isDatabaseAvailable();
const describeDatabase = databaseAvailable ? describe : describe.skip;

const FIXED_MS = Date.UTC(2026, 11, 4, 0, 0, 0);
const DAY_MS = 24 * 60 * 60 * 1000;
const inst = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms);

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}

function tickResult(result: JobsTickResponse) {
  if (result.skipped) throw new Error('Le tick aurait dû être exécuté');
  return result;
}

function taskResult(result: JobsTickResponse, taskName: JobTaskName) {
  const task = tickResult(result).tasks.find(
    (entry) => entry.name === taskName,
  );
  if (!task) throw new Error(`Tâche absente du résultat : ${taskName}`);
  return task;
}

describeDatabase(
  'jobs.service — orchestration du tick (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('ne lance que les deux tâches conservées dans le tick', async () => {
      const result = tickResult(
        await runJobsTick({ clock: new FixedClock(FIXED_MS) }),
      );

      expect(result.tasks.map((task) => task.name)).toEqual([
        JOB_TASK_NAMES.REMIND_MISSING_REPORTS,
        JOB_TASK_NAMES.MAKE_PLANS_AVAILABLE,
      ]);
    });

    it('envoie au plus un rappel quotidien pour un rapport privé manquant', async () => {
      const mission = await buildMission({
        type: MissionType.PRIVATE,
        status: MissionStatus.AWAITING_REPORT,
        reportId: null,
      });
      const prescriber = await db.orm.public.NutritionistProfile.where({
        id: mission.prescriberId,
      }).first();
      if (!prescriber)
        throw new Error('Profil prescripteur de la fixture introuvable');
      const clock = new FixedClock(FIXED_MS);

      await runJobsTick({ clock });
      await runJobsTick({ clock });

      const sameDayNotifications = await db.orm.public.Notification.where({
        targetId: mission.id,
        type: NotificationType.REPORT_REQUIRED,
      }).all();
      expect(sameDayNotifications).toHaveLength(1);
      expect(sameDayNotifications[0]?.recipientId).toBe(prescriber.userId);
      expect(sameDayNotifications[0]?.body).toBe(
        `Le compte rendu de la mission ${mission.missionNumber} est attendu.`,
      );

      clock.advanceByMs(DAY_MS);
      await runJobsTick({ clock });

      const nextDayNotifications = await db.orm.public.Notification.where({
        targetId: mission.id,
        type: NotificationType.REPORT_REQUIRED,
      }).all();
      expect(nextDayNotifications).toHaveLength(2);
    });

    it('rend disponibles seulement les plans acceptés dont la date de retrait est atteinte', async () => {
      const createPlanMission = async (
        pickupDate: number,
        planStatus: PlanStatus,
        versionStatus?: PlanVersionStatus,
      ) => {
        const mission = await buildMission({
          type: MissionType.PUBLIC,
          status: MissionStatus.PLAN_VALIDATED,
          pickupDate: inst(pickupDate),
        });
        await db.orm.public.Mission.where({ id: mission.id }).update({
          executorId: mission.prescriberId,
        });
        const plan = await buildMealPlan({
          missionId: mission.id,
          status: planStatus,
        });
        if (versionStatus) {
          await buildMealPlanVersion({
            mealPlanId: plan.id,
            status: versionStatus,
            approvedAt: inst(FIXED_MS - 1),
          });
        }
        return { mission, plan };
      };

      const due = await createPlanMission(
        FIXED_MS,
        PlanStatus.VALIDATED,
        PlanVersionStatus.ACCEPTED,
      );
      const overdue = await createPlanMission(
        FIXED_MS - DAY_MS,
        PlanStatus.VALIDATED,
        PlanVersionStatus.ACCEPTED,
      );
      const future = await createPlanMission(
        FIXED_MS + 1,
        PlanStatus.VALIDATED,
        PlanVersionStatus.ACCEPTED,
      );
      const revoked = await createPlanMission(
        FIXED_MS - DAY_MS,
        PlanStatus.REVOKED,
      );
      const clock = new FixedClock(FIXED_MS);

      const first = await runJobsTick({ clock });
      await runJobsTick({ clock });

      expect(
        taskResult(first, JOB_TASK_NAMES.MAKE_PLANS_AVAILABLE),
      ).toMatchObject({
        status: JobResult.SUCCESS,
        processed: 2,
      });
      const dueStates = await Promise.all(
        [due, overdue].map(async (candidate) => {
          const [mission, plan] = await Promise.all([
            db.orm.public.Mission.where({ id: candidate.mission.id }).first(),
            db.orm.public.MealPlan.where({ id: candidate.plan.id }).first(),
          ]);
          return { mission, plan };
        }),
      );
      for (const { mission, plan } of dueStates) {
        expect(mission?.status).toBe(MissionStatus.AVAILABLE_IN_PHARMACY);
        expect(plan?.status).toBe(PlanStatus.AVAILABLE);
        expect(plan?.availableAt?.toString()).toBe(inst(FIXED_MS).toString());
      }
      expect(
        (await db.orm.public.Mission.where({ id: future.mission.id }).first())
          ?.status,
      ).toBe(MissionStatus.PLAN_VALIDATED);
      expect(
        (await db.orm.public.MealPlan.where({ id: future.plan.id }).first())
          ?.status,
      ).toBe(PlanStatus.VALIDATED);
      expect(
        (await db.orm.public.Mission.where({ id: revoked.mission.id }).first())
          ?.status,
      ).toBe(MissionStatus.PLAN_VALIDATED);
      expect(
        (await db.orm.public.MealPlan.where({ id: revoked.plan.id }).first())
          ?.status,
      ).toBe(PlanStatus.REVOKED);
      expect(
        await db.orm.public.Notification.where({
          type: NotificationType.PLAN_AVAILABLE,
        }).all(),
      ).toHaveLength(2);
    });

    it('signale la troncature des rappels et reprend les missions restantes au tick suivant', async () => {
      const missions = await Promise.all([
        buildMission({
          type: MissionType.PRIVATE,
          status: MissionStatus.AWAITING_REPORT,
          reportId: null,
        }),
        buildMission({
          type: MissionType.PRIVATE,
          status: MissionStatus.AWAITING_REPORT,
          reportId: null,
        }),
      ]);
      const clock = new FixedClock(FIXED_MS);

      const first = tickResult(
        await runJobsTick({ clock, maxItemsPerTask: 1 }),
      );
      expect(first.truncated).toBe(true);
      const missionIds = new Set(missions.map((mission) => mission.id));
      const notificationsAfterFirstTick =
        await db.orm.public.Notification.where({
          type: NotificationType.REPORT_REQUIRED,
        }).all();
      expect(
        notificationsAfterFirstTick.filter((notification) =>
          missionIds.has(notification.targetId),
        ),
      ).toHaveLength(1);

      const second = tickResult(
        await runJobsTick({ clock, maxItemsPerTask: 1 }),
      );
      expect(second.truncated).toBe(false);
      const notificationsAfterSecondTick =
        await db.orm.public.Notification.where({
          type: NotificationType.REPORT_REQUIRED,
        }).all();
      expect(
        notificationsAfterSecondTick.filter((notification) =>
          missionIds.has(notification.targetId),
        ),
      ).toHaveLength(2);
    });

    it('ne bloque pas les autres tâches après un échec isolé et annule les effets partiels', async () => {
      const mission = await buildMission({
        type: MissionType.PUBLIC,
        status: MissionStatus.OPEN,
      });
      let availabilityRan = false;
      const taskHandlers: Partial<Record<JobTaskName, JobsTaskHandler>> = {
        [JOB_TASK_NAMES.REMIND_MISSING_REPORTS]: async (tx) => {
          await tx.orm.public.Mission.where({ id: mission.id }).update({
            status: MissionStatus.CANCELLED,
          });
          throw new Error('fixture failure');
        },
        [JOB_TASK_NAMES.MAKE_PLANS_AVAILABLE]: async () => {
          availabilityRan = true;
          return { processedCount: 0, truncated: false };
        },
      };

      const result = await runJobsTick({
        clock: new FixedClock(FIXED_MS),
        taskHandlers,
      });

      expect(
        taskResult(result, JOB_TASK_NAMES.REMIND_MISSING_REPORTS),
      ).toMatchObject({
        status: JobResult.FAILURE,
        processed: 0,
      });
      expect(availabilityRan).toBe(true);
      expect(
        (await db.orm.public.Mission.where({ id: mission.id }).first())?.status,
      ).toBe(MissionStatus.OPEN);
      const failedRun = await db.orm.public.JobRun.where({
        taskName: JOB_TASK_NAMES.REMIND_MISSING_REPORTS,
      }).first();
      expect(failedRun?.status).toBe(JobResult.FAILURE);
      expect(failedRun?.errorDetails).toBe('Task execution failed');
      expect(JSON.stringify(result)).not.toContain('fixture failure');
    });

    it('ignore un tick lorsqu’un autre tick détient le verrou transactionnel', async () => {
      const started = deferred();
      const firstTickGate = deferred();
      const taskHandlers: Partial<Record<JobTaskName, JobsTaskHandler>> = {
        [JOB_TASK_NAMES.REMIND_MISSING_REPORTS]: async () => {
          started.resolve();
          await firstTickGate.promise;
          return { processedCount: 0, truncated: false };
        },
      };

      const firstTick = runJobsTick({
        clock: new FixedClock(FIXED_MS),
        taskHandlers,
      });
      await started.promise;
      const concurrentTick = await runJobsTick({
        clock: new FixedClock(FIXED_MS),
      });
      firstTickGate.resolve();
      const firstResult = await firstTick;

      expect(concurrentTick).toEqual({ skipped: true });
      expect(firstResult.skipped).toBe(false);
    });
  },
);
