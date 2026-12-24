import {
  ApplicationStatus,
  type MissionRow,
  MissionStatus,
  MissionStatus as MissionStatusEnum,
  MissionType,
  NotificationType,
  and,
  not,
  or,
  UserRole,
} from '@nutrilink/database';

import { QUERIES_LIMIT_DEFAULT } from '../../lib/constants';
import { db, type DbClient } from '../../lib/db';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../lib/errors';
import { clockInstant } from '../../utils/clock-instant';
import { decodeCursor, encodeCursor } from '../../utils/cursor';
import { buildMissionNumber } from '../../utils/mission-number';
import { escapeLike } from '../../utils/sql';
import { buildWithdrawalCode } from '../../utils/withdrawal-code';
import type { AuditDbClient } from '../audit/audit.service';
import { notifyMany, notify } from '../notifications/notifications.service';
import {
  NOTIFICATION_TARGET_TYPES,
  type NotificationEvent,
} from '../notifications/notifications.types';
import {
  requireEligiblePatientForPrescribing,
  requireReferringPractitioner,
} from '../patients/patients.internal';
import { requireNutritionistProfile } from '../profiles/profiles.guards';
import {
  listNotifiableNutritionistUserIds,
  listUserIdsForNutritionistProfiles,
} from '../profiles/profiles.internal';
import { canBeSelected } from './application/application.policies';
import {
  MISSION_AUDIT_ACTIONS,
  MISSION_RESOURCES_TYPE,
  logAudit,
} from './missions.audit';
import {
  ExtendedMissionRow,
  toMissionResponse,
  toPublicMissionResponse,
  type PublicMissionRow,
} from './missions.mappers';
import {
  canAttachReport,
  canCancelMission,
  canSelectExecutor,
  canSwitchToPrivate,
  canViewAsExecutor,
  canViewMission,
  checkMissionDateCoherencies,
  isMissionPrescriber,
  missionViewFor,
} from './missions.policies';
import type {
  CreateMissionInput,
  ListMissionsQuery,
  ListPublicMissionsQuery,
  MissionListResponse,
  MissionResponse,
  PublicMissionListResponse,
  MissionsAuditContext,
  MissionsDependencies,
  SelectExecutorInput,
  SwitchToPrivateInput,
} from './missions.types';
import {
  CLOSED_MISSION_STATUSES,
  MISSION_APPLICATIONS_DEFAULT_DEADLINE_HOURS,
  PUBLIC_MISSION_STATUSES,
} from './missions.types';

const CODE_MAX_ATTEMPTS = 5;

function defaultApplicationsDeadline(now: Date): Temporal.Instant {
  const delayMs = MISSION_APPLICATIONS_DEFAULT_DEADLINE_HOURS * 60 * 60 * 1000;
  return Temporal.Instant.fromEpochMilliseconds(now.getTime() + delayMs);
}

export async function loadMissionWithRelations(
  missionId: string,
  tx: DbClient,
  options: { includeReview?: boolean } = {},
): Promise<ExtendedMissionRow> {
  const baseQuery = tx.orm.public.Mission.where({ id: missionId })
    .include('patient', (p) => p.select('pseudonym'))
    .include('prescriber', (pr) =>
      pr
        .select('firstName', 'lastName')
        .include('user', (u) => u.select('email', 'image')),
    )
    .include('executor', (ex) =>
      ex
        .select('firstName', 'lastName')
        .include('user', (u) => u.select('email', 'image')),
    );

  const missionQuery = options.includeReview
    ? baseQuery.include('review', (review) =>
        review.select(
          'id',
          'missionId',
          'prescriberId',
          'executorId',
          'overallRating',
          'accuracyRating',
          'budgetComplianceRating',
          'clarityRating',
          'deadlineRating',
          'comment',
          'status',
          'createdAt',
        ),
      )
    : baseQuery;

  const row = await missionQuery.first();

  if (!row) throw new NotFoundError('Mission');
  return row as ExtendedMissionRow;
}

export async function createMission(
  input: CreateMissionInput,
  userId: string,
  auditContext: MissionsAuditContext,
  deps: MissionsDependencies,
): Promise<MissionResponse> {
  const profile = await requireNutritionistProfile(userId);
  await requireEligiblePatientForPrescribing(input.patientId, profile.id);

  const isPrivate = input.type === MissionType.PRIVATE;
  if (isPrivate && input.fixedFee === undefined) {
    throw new ValidationError(
      'Tarif requis dès la création d’une mission privée',
      {
        fixedFee: 'required',
      },
    );
  }

  const socle = {
    patientId: input.patientId,
    prescriberId: profile.id,
    type: input.type,
    submissionDeadline: Temporal.Instant.from(input.submissionDeadline),
    pickupDate: Temporal.Instant.from(input.pickupDate),
    pickupExpirationDate: Temporal.Instant.from(input.pickupExpirationDate),
    specialInstructions: input.specialInstructions ?? null,
  };

  const posture = isPrivate
    ? {
        status: MissionStatusEnum.AWAITING_REPORT,
        executorId: profile.id,
        fixedFee: input.fixedFee ?? null,
        applicationsDeadline: null,
      }
    : {
        status: MissionStatusEnum.OPEN,
        executorId: null,
        fixedFee: null,
        applicationsDeadline: input.applicationsDeadline
          ? Temporal.Instant.from(input.applicationsDeadline)
          : defaultApplicationsDeadline(deps.clock.now()),
      };

  const isValidDates = checkMissionDateCoherencies(
    { ...socle, ...posture },
    clockInstant(deps.clock),
  );
  if (!isValidDates) {
    throw new ValidationError(
      "L'ordre chronologique des dates de la mission est invalide (candidatures < soumission < enlèvement < expiration).",
    );
  }
  const created = await db.transaction(async (tx) => {
    /* eslint-disable no-await-in-loop -- retry séquentiel voulu : chaque tentative dépend du conflit précédent, dans la même transaction */
    for (let attempt = 0; attempt < CODE_MAX_ATTEMPTS; attempt++) {
      const missionNumber = buildMissionNumber(deps.clock.now());
      const withdrawalCode = buildWithdrawalCode(deps.clock.now());
      const [row] = await tx.orm.public.Mission.createAll(
        [{ ...socle, ...posture, missionNumber, withdrawalCode }],
        { onConflict: 'skip' },
      );
      if (!row) continue;

      await logAudit(
        {
          action: MISSION_AUDIT_ACTIONS.CREATED,
          resource: { type: MISSION_RESOURCES_TYPE.MISSION, id: row.id },
          metadata: {
            missionNumber: row.missionNumber,
            patientId: row.patientId,
            type: row.type,
            status: row.status,
          },
        },
        {
          userId,
          ipAddress: auditContext.ipAddress,
          userAgent: auditContext.userAgent ?? null,
        },
        tx,
      );

      if (row.type === MissionType.PUBLIC) {
        const recipientIds = await listNotifiableNutritionistUserIds(tx);
        const events: NotificationEvent[] = recipientIds
          .filter((recipientId) => recipientId !== userId)
          .map((recipientId) => ({
            eventType: NotificationType.MISSION_OPENED,
            recipientId,
            deduplicationEntityId: row.id,
            targetId: row.id,
            targetType: NOTIFICATION_TARGET_TYPES.MISSION,
            title: 'Nouvelle mission publique',
            body: `La mission ${row.missionNumber} est ouverte aux candidatures.`,
          }));
        await notifyMany(events, tx);
      }
      const full = await loadMissionWithRelations(row.id, tx);
      return full;
    }
    /* eslint-enable no-await-in-loop */
    throw new ConflictError(
      'Numéro ou code de retrait déjà attribué — réessayez',
    );
  });

  return toMissionResponse(created, 'prescriber');
}

export async function listMyMissions(
  query: ListMissionsQuery,
  userId: string,
): Promise<MissionListResponse> {
  const profile = await requireNutritionistProfile(userId);
  const limit = query.limit ?? QUERIES_LIMIT_DEFAULT;
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;
  const status = query.status;

  let searchQuery = db.orm.public.Mission.where((m) =>
    query.executed === undefined
      ? or(m.prescriberId.eq(profile.id), m.executorId.eq(profile.id))
      : query.executed === false
        ? m.prescriberId.eq(profile.id)
        : m.executorId.eq(profile.id),
  );

  if (query.search) {
    searchQuery = searchQuery.where((m) =>
      m.missionNumber.ilike(`%${escapeLike(query.search as string)}%`),
    );
  }
  if (query.patientId) {
    await requireReferringPractitioner(query.patientId, profile.id);
    searchQuery = searchQuery.where({
      patientId: query.patientId,
    });
  }

  searchQuery = query.closed
    ? searchQuery.where((m) => m.status.in(CLOSED_MISSION_STATUSES))
    : searchQuery;

  if (status) {
    searchQuery = Array.isArray(status)
      ? searchQuery.where((m) => m.status.in(status))
      : searchQuery.where({
          status,
        });
  }

  const ordered = searchQuery.orderBy([
    (m) => m.createdAt.desc(),
    (m) => m.id.desc(),
  ]);

  const paginatedQuery = cursor
    ? ordered.cursor({ createdAt: cursor.createdAt, id: cursor.id })
    : ordered;

  const [rows, totals] = await Promise.all([
    paginatedQuery
      .include('patient', (p) => p.select('pseudonym'))
      .include('prescriber', (pr) =>
        pr
          .select('firstName', 'lastName')
          .include('user', (u) => u.select('email', 'image')),
      )
      .include('executor', (ex) =>
        ex
          .select('firstName', 'lastName')
          .include('user', (u) => u.select('email', 'image')),
      )
      .limit(limit + 1)
      .all(),
    searchQuery.aggregate((agg) => ({
      total: agg.count(),
    })),
  ]);

  const items = rows.slice(0, limit);
  const last = items[items.length - 1];

  return {
    missions: items.map((row) =>
      toMissionResponse(
        row as ExtendedMissionRow,
        missionViewFor(row as MissionRow, profile.id),
      ),
    ),
    nextCursor: rows.length > limit && last ? encodeCursor(last) : null,
    pagination: { limit, total: totals.total },
  };
}

export async function listPublicMissions(
  query: ListPublicMissionsQuery,
  userId: string,
  deps: MissionsDependencies,
): Promise<PublicMissionListResponse> {
  const profile = await requireNutritionistProfile(userId);
  const limit = query.limit ?? QUERIES_LIMIT_DEFAULT;
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;
  const now = clockInstant(deps.clock);

  const openMissions = db.orm.public.Mission.where((m) =>
    m.type.eq(MissionType.PUBLIC),
  )
    .where((m) => m.status.in(PUBLIC_MISSION_STATUSES))
    .where((m) => m.applicationsDeadline.gt(now))
    .where((m) => not(m.prescriberId.eq(profile.id)));

  const ordered = openMissions.orderBy([
    (m) => m.createdAt.desc(),
    (m) => m.id.desc(),
  ]);

  const paginatedQuery = cursor
    ? ordered.cursor({ createdAt: cursor.createdAt, id: cursor.id })
    : ordered;

  const [rows, totals] = await Promise.all([
    paginatedQuery
      .include('patient', (p) => p.select('pseudonym'))
      .include('prescriber', (pr) =>
        pr
          .select('firstName', 'lastName')
          .include('user', (u) => u.select('email', 'image')),
      )
      .include('executor', (ex) =>
        ex
          .select('firstName', 'lastName')
          .include('user', (u) => u.select('email', 'image')),
      )
      .include('applications', (application) =>
        application
          .where((a) => a.status.eq(ApplicationStatus.SUBMITTED))
          .where((a) => a.nutritionistId.eq(profile.id))
          .select('nutritionistId'),
      )
      .limit(limit + 1)
      .all(),
    ordered.aggregate((agg) => ({
      total: agg.count(),
    })),
  ]);

  const items = rows.slice(0, limit);
  const last = items[items.length - 1];

  return {
    missions: items.map((row) =>
      toPublicMissionResponse(row as PublicMissionRow, profile.id),
    ),
    nextCursor: rows.length > limit && last ? encodeCursor(last) : null,
    pagination: { total: totals.total, limit },
  };
}

export async function listMissionsCreatedInRange(
  start: Temporal.Instant,
  endExclusive: Temporal.Instant,
): Promise<Temporal.Instant[]> {
  const rows = await db.orm.public.Mission.where((m) => m.createdAt.gte(start))
    .where((m) => m.createdAt.lt(endExclusive))
    .select('createdAt')
    .all();

  return rows.map((row) => row.createdAt);
}

export async function countOpenMissions(): Promise<number> {
  const aggregate = await db.orm.public.Mission.where({
    status: MissionStatusEnum.OPEN,
  }).aggregate((mission) => ({ total: mission.count() }));

  return aggregate.total;
}

export async function getMission(
  missionId: string,
  userId: string,
): Promise<MissionResponse> {
  const profile = await requireNutritionistProfile(userId);
  const mission = await loadMissionWithRelations(missionId, db, {
    includeReview: true,
  });
  if (!canViewMission(mission, profile.id)) {
    throw new NotFoundError('Missions');
  }
  return toMissionResponse(mission, missionViewFor(mission, profile.id));
}

// Note: dans cancelMission, il reste un truc a corriger
// normalement quant on attache un compte rendu a mission, le compte rendu passe en locked donc
// acutellement si la mission est cancel, on neleve pas le lock alors que a cause de cela ce compte rendu ne peut plus etre utiliser pour un autre mission
// TODO: Peut etre on va le corriger apres le mvp.
export async function cancelMission(
  missionId: string,
  userId: string,
  auditContext: MissionsAuditContext,
  deps: MissionsDependencies,
): Promise<MissionResponse> {
  const profile = await requireNutritionistProfile(userId);

  const existingMission = await db.orm.public.Mission.where({
    id: missionId,
  }).first();
  if (!existingMission || !isMissionPrescriber(existingMission, profile.id)) {
    throw new NotFoundError('Mission');
  }
  if (!canCancelMission(existingMission, profile.id)) {
    throw new ConflictError(
      'Transition invalide — la mission a déjà un exécutant retenu',
    );
  }

  const cancelled = await db.transaction(async (tx) => {
    const row = await tx.orm.public.Mission.where({ id: missionId })
      .where((m) =>
        or(
          m.status.eq(MissionStatusEnum.OPEN),
          m.status.eq(MissionStatusEnum.APPLICATIONS_RECEIVED),
        ),
      )
      .include('patient', (p) => p.select('pseudonym'))
      .include('prescriber', (pr) =>
        pr
          .select('firstName', 'lastName')
          .include('user', (u) => u.select('email', 'image')),
      )
      .include('executor', (ex) =>
        ex
          .select('firstName', 'lastName')
          .include('user', (u) => u.select('email', 'image')),
      )
      .update({ status: MissionStatusEnum.CANCELLED });
    if (!row) {
      throw new ConflictError(
        'Transition invalide — la mission a déjà un exécutant retenu',
      );
    }

    const rejectedApplications = await rejectSubmittedApplications(
      tx,
      missionId,
      null,
      clockInstant(deps.clock),
    );

    await logAudit(
      {
        action: MISSION_AUDIT_ACTIONS.CANCELLED,
        resource: { type: MISSION_RESOURCES_TYPE.MISSION, id: missionId },
        metadata: {
          missionNumber: row.missionNumber,
          previousStatus: existingMission.status,
          rejectedApplications: rejectedApplications.count,
        },
      },
      {
        userId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );

    const submitted = await tx.orm.public.Application.where({ missionId })
      .where((a) => a.status.eq(ApplicationStatus.SUBMITTED))
      .select('nutritionistId')
      .all();
    const candidateUserIds = await listUserIdsForNutritionistProfiles(
      tx,
      submitted.map((application) => application.nutritionistId),
    );
    const recipients = new Set([userId, ...candidateUserIds]);

    const events: NotificationEvent[] = [...recipients].map((recipientId) => ({
      eventType: NotificationType.MISSION_CANCELLED,
      recipientId,
      deduplicationEntityId: missionId,
      targetId: missionId,
      targetType: NOTIFICATION_TARGET_TYPES.MISSION,
      title: 'Mission annulée',
      body: `La mission ${row.missionNumber} a été annulée.`,
    }));
    await notifyMany(events, tx);

    return row;
  });

  return toMissionResponse(cancelled as ExtendedMissionRow, 'prescriber');
}

/** Après attribution, la mission attend le compte rendu — ou démarre s'il est déjà posé. */
export function getStatusAfterAssignment(
  mission: Pick<MissionRow, 'reportId'>,
): MissionStatus {
  return mission.reportId === null
    ? MissionStatusEnum.AWAITING_REPORT
    : MissionStatusEnum.IN_PROGRESS;
}

interface RejectedApplications {
  count: number;
  nutritionistIds: string[];
}

/** Refuse, en bloc, les candidatures encore soumises d'une mission. */
async function rejectSubmittedApplications(
  tx: AuditDbClient,
  missionId: string,
  applicationExceptee: string | null,
  decidedAt: Temporal.Instant,
): Promise<RejectedApplications> {
  const base = tx.orm.public.Application.where({ missionId }).where((a) =>
    a.status.eq(ApplicationStatus.SUBMITTED),
  );
  const candidates = await (
    applicationExceptee
      ? base.where((a) => not(a.id.eq(applicationExceptee)))
      : base
  )
    .select('id', 'nutritionistId')
    .all();

  if (candidates.length === 0) {
    return { count: 0, nutritionistIds: [] };
  }

  await tx.orm.public.Application.where((a) =>
    a.id.in(candidates.map((c) => c.id)),
  ).updateAll({ status: ApplicationStatus.REJECTED, decidedAt });

  return {
    count: candidates.length,
    nutritionistIds: candidates.map((candidate) => candidate.nutritionistId),
  };
}

/**
 * Retient un candidat : l'exécutant est fixé, son tarif est scellé et devient
 * immuable, les autres candidatures sont refusées.
 */
export async function selectMissionExecutor(
  missionId: string,
  input: SelectExecutorInput,
  userId: string,
  auditContext: MissionsAuditContext,
  deps: MissionsDependencies,
): Promise<MissionResponse> {
  const profile = await requireNutritionistProfile(userId);

  const selected = await db.transaction(async (tx) => {
    const existingMission = await tx.orm.public.Mission.where({
      id: missionId,
    }).first();
    if (!existingMission || !isMissionPrescriber(existingMission, profile.id)) {
      throw new NotFoundError('Mission');
    }
    if (!canSelectExecutor(existingMission, profile.id)) {
      throw new ConflictError(
        'Transition invalide — la mission a déjà un exécutant retenu',
      );
    }

    const selectedApplication = await tx.orm.public.Application.where({
      id: input.applicationId,
      missionId,
    })
      .include('nutritionist', (nutritionist) => nutritionist.select('userId'))
      .first();
    if (!selectedApplication) throw new NotFoundError('Candidature');
    if (!canBeSelected(selectedApplication)) {
      throw new ConflictError('Candidature déjà traitée');
    }

    const assignedAt = clockInstant(deps.clock);

    const row = await tx.orm.public.Mission.where({ id: missionId })
      .where((m) =>
        or(
          m.status.eq(MissionStatusEnum.OPEN),
          m.status.eq(MissionStatusEnum.APPLICATIONS_RECEIVED),
        ),
      )
      .include('patient', (p) => p.select('pseudonym'))
      .include('prescriber', (pr) =>
        pr
          .select('firstName', 'lastName')
          .include('user', (u) => u.select('email', 'image')),
      )
      .include('executor', (ex) =>
        ex
          .select('firstName', 'lastName')
          .include('user', (u) => u.select('email', 'image')),
      )
      .update({
        status: getStatusAfterAssignment(existingMission),
        executorId: selectedApplication.nutritionistId,
        fixedFee: selectedApplication.proposedPrice,
        assignedAt,
      });
    if (!row) {
      throw new ConflictError(
        'Transition invalide — la mission a déjà un exécutant retenu',
      );
    }

    const updatedApplication = await tx.orm.public.Application.where({
      id: selectedApplication.id,
      status: ApplicationStatus.SUBMITTED,
    }).update({
      status: ApplicationStatus.ACCEPTED,
      decidedAt: assignedAt,
    });
    if (!updatedApplication) {
      throw new ConflictError('Candidature déjà traitée');
    }

    const rejectedApplications = await rejectSubmittedApplications(
      tx,
      missionId,
      selectedApplication.id,
      assignedAt,
    );

    await logAudit(
      {
        action: MISSION_AUDIT_ACTIONS.EXECUTOR_SELECTED,
        resource: { type: MISSION_RESOURCES_TYPE.MISSION, id: missionId },
        metadata: {
          missionNumber: row.missionNumber,
          applicationId: selectedApplication.id,
          executorId: selectedApplication.nutritionistId,
          fixedFee: selectedApplication.proposedPrice,
          rejectedApplications: rejectedApplications.count,
        },
      },
      {
        userId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );

    const selectedUserId = selectedApplication.nutritionist?.userId;
    if (selectedUserId) {
      await notify(
        {
          eventType: NotificationType.APPLICATION_ACCEPTED,
          recipientId: selectedUserId,
          deduplicationEntityId: selectedApplication.id,
          targetId: missionId,
          targetType: NOTIFICATION_TARGET_TYPES.MISSION,
          title: 'Candidature retenue',
          body: `Votre candidature à la mission ${row.missionNumber} a été retenue.`,
        },
        tx,
      );
    }

    const rejectedUserIds = await listUserIdsForNutritionistProfiles(
      tx,
      rejectedApplications.nutritionistIds,
    );
    const events: NotificationEvent[] = rejectedUserIds.map((recipientId) => ({
      eventType: NotificationType.APPLICATION_REJECTED,
      recipientId,
      deduplicationEntityId: missionId,
      targetId: missionId,
      targetType: NOTIFICATION_TARGET_TYPES.MISSION,
      title: 'Candidature refusée',
      body: `Votre candidature à la mission ${row.missionNumber} n'a pas été retenue.`,
    }));
    await notifyMany(events, tx);

    return row;
  });

  return toMissionResponse(selected as ExtendedMissionRow, 'prescriber');
}

/**
 * Bascule une mission publique sans candidat retenu en mission privée :
 * le prescripteur s'auto-attribue la prestation, les candidatures sont refusées.
 */
export async function switchMissionToPrivate(
  missionId: string,
  input: SwitchToPrivateInput,
  userId: string,
  auditContext: MissionsAuditContext,
  deps: MissionsDependencies,
): Promise<MissionResponse> {
  const profile = await requireNutritionistProfile(userId);

  const existingMission = await db.orm.public.Mission.where({
    id: missionId,
  }).first();
  if (!existingMission || !isMissionPrescriber(existingMission, profile.id)) {
    throw new NotFoundError('Mission');
  }
  if (!canSwitchToPrivate(existingMission, profile.id)) {
    throw new ConflictError(
      'Transition invalide — seule une mission publique en attente de candidature passe en privée',
    );
  }

  const assignedAt = clockInstant(deps.clock);

  const privateMission = await db.transaction(async (tx) => {
    const row = await tx.orm.public.Mission.where({ id: missionId })
      .where((m) =>
        or(
          m.status.eq(MissionStatusEnum.OPEN),
          m.status.eq(MissionStatusEnum.APPLICATIONS_RECEIVED),
        ),
      )
      .include('patient', (p) => p.select('pseudonym'))
      .include('prescriber', (pr) =>
        pr
          .select('firstName', 'lastName')
          .include('user', (u) => u.select('email', 'image')),
      )
      .include('executor', (ex) =>
        ex
          .select('firstName', 'lastName')
          .include('user', (u) => u.select('email', 'image')),
      )
      .update({
        type: MissionType.PRIVATE,
        status: getStatusAfterAssignment(existingMission),
        executorId: profile.id,
        fixedFee: input.fixedFee ?? null,
        applicationsDeadline: null,
        assignedAt,
      });
    if (!row) {
      throw new ConflictError(
        'Transition invalide — seule une mission publique en attente de candidature passe en privée',
      );
    }

    const rejectedApplications = await rejectSubmittedApplications(
      tx,
      missionId,
      null,
      assignedAt,
    );

    await logAudit(
      {
        action: MISSION_AUDIT_ACTIONS.SWITCHED_PRIVATE,
        resource: { type: MISSION_RESOURCES_TYPE.MISSION, id: missionId },
        metadata: {
          missionNumber: row.missionNumber,
          previousStatus: existingMission.status,
          rejectedApplications: rejectedApplications.count,
        },
      },
      {
        userId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );

    const rejectedUserIds = await listUserIdsForNutritionistProfiles(
      tx,
      rejectedApplications.nutritionistIds,
    );
    const events: NotificationEvent[] = rejectedUserIds.map((recipientId) => ({
      eventType: NotificationType.APPLICATION_REJECTED,
      recipientId,
      deduplicationEntityId: missionId,
      targetId: missionId,
      targetType: NOTIFICATION_TARGET_TYPES.MISSION,
      title: 'Candidature refusée',
      body: `Votre candidature à la mission ${row.missionNumber} n'a pas été retenue.`,
    }));
    await notifyMany(events, tx);

    return row;
  });

  return toMissionResponse(privateMission as ExtendedMissionRow, 'prescriber');
}

/**
 * Attache un compte rendu à une mission, dans la transaction appelante.
 * Écriture autoritaire côté Mission : validation de l'état, unicité et bascule
 * `AWAITING_REPORT → IN_PROGRESS` (les autres statuts ne bougent pas).
 */
export async function applyReportToMission(
  tx: AuditDbClient,
  missionId: string,
  reportId: string,
  actorProfileId: string,
  reportPatientId: string,
): Promise<void> {
  const mission = await tx.orm.public.Mission.where({ id: missionId }).first();
  if (!mission || !isMissionPrescriber(mission, actorProfileId)) {
    throw new NotFoundError('Mission');
  }
  if (!canAttachReport(mission, actorProfileId)) {
    throw new ConflictError(
      'Transition invalide — seule une mission non démarrée accepte un compte rendu',
    );
  }
  if (mission.patientId !== reportPatientId) {
    throw new ConflictError(
      'Le patient du compte rendu diffère de celui de la mission',
    );
  }
  if (mission.reportId !== null) {
    throw new ConflictError('Compte rendu déjà attaché à une mission');
  }

  const updated = await tx.orm.public.Mission.where({
    id: missionId,
    reportId: null,
  }).update({
    reportId,
    status:
      mission.status === MissionStatusEnum.AWAITING_REPORT
        ? MissionStatusEnum.IN_PROGRESS
        : mission.status,
  });

  if (!updated) {
    throw new ConflictError('Compte rendu déjà attaché à une mission');
  }
}

/**
 * Renvoie l'identifiant du compte rendu attaché à une mission, en réservant
 * l'accès à l'exécutant retenu. Utilisé par le module Reports pour servir la
 * vue exécutant sans que Reports ait à lire la table `missions` lui-même.
 */
export async function getReportIdAsExecutor(
  missionId: string,
  actorProfileId: string,
): Promise<string> {
  const mission = await db.orm.public.Mission.where({ id: missionId }).first();
  if (!mission || !canViewAsExecutor(mission, actorProfileId)) {
    throw new NotFoundError('Mission');
  }
  if (mission.reportId === null) {
    throw new NotFoundError('Compte rendu');
  }
  return mission.reportId;
}

type MissionRowWithUserIds = Omit<MissionRow, 'prescriber' | 'executor'> & {
  prescriber: {
    userId: string;
  } | null;
  executor: {
    userId: string;
  } | null;
};
/**
 * Vérifie et renvoie la mission autorisée pour un dépôt de plan alimentaire.
 * Utilisé par le module MealPlans pour éviter l'accès direct à la table missions.
 */
export async function getMissionForMealPlanUpload(
  missionId: string,
  actorProfileId: string,
): Promise<MissionRowWithUserIds> {
  const mission = await db.orm.public.Mission.where({ id: missionId })
    .include('prescriber', (prescriber) => prescriber.select('userId'))
    .include('executor', (executor) => executor.select('userId'))
    .first();
  if (!mission) {
    throw new NotFoundError('Mission');
  }

  const isExecutor =
    mission.type === MissionType.PUBLIC &&
    mission.executorId === actorProfileId;
  const isPrivatePrescriber =
    mission.type === MissionType.PRIVATE &&
    mission.prescriberId === actorProfileId;

  if (!isExecutor && !isPrivatePrescriber) {
    throw new ForbiddenError(
      'Seul l’exécutant (ou le prescripteur en mission privée) peut déposer un plan',
    );
  }

  if (mission.status !== MissionStatusEnum.IN_PROGRESS) {
    throw new ConflictError(
      'La mission doit être en cours pour déposer un plan alimentaire',
    );
  }

  return mission as MissionRowWithUserIds;
}

/**
 * Vérifie et renvoie la mission pour la revue (validation / rejet) d'un plan par le prescripteur.
 */
export async function getMissionForMealPlanReview(
  missionId: string,
  actorProfileId: string,
): Promise<MissionRowWithUserIds> {
  const mission = await db.orm.public.Mission.where({ id: missionId })
    .include('prescriber', (prescriber) => prescriber.select('userId'))
    .include('executor', (executor) => executor.select('userId'))
    .first();
  if (!mission || mission.prescriberId !== actorProfileId) {
    throw new NotFoundError('Mission');
  }

  if (mission.type === MissionType.PRIVATE) {
    throw new ConflictError(
      'Les plans de missions privées sont auto-validés lors du dépôt',
    );
  }

  if (mission.status !== MissionStatusEnum.PLAN_SUBMITTED) {
    throw new ConflictError(
      'La mission n’a pas de plan en attente de validation',
    );
  }

  return mission as MissionRowWithUserIds;
}

/**
 * Vérifie et renvoie la mission pour la consultation d'un plan par ses parties prenantes.
 */
export async function getMissionForMealPlanAccess(
  missionId: string,
  actorProfileId: string | null,
  actorRole?: UserRole,
): Promise<MissionRowWithUserIds> {
  const mission = (await db.orm.public.Mission.where({
    id: missionId,
  })
    .include('prescriber', (prescriber) => prescriber.select('userId'))
    .include('executor', (executor) => executor.select('userId'))
    .first()) as MissionRowWithUserIds;
  if (!mission) {
    throw new NotFoundError('Mission');
  }

  if (actorRole === UserRole.ADMIN) {
    return mission;
  }

  if (
    !actorProfileId ||
    (mission.prescriberId !== actorProfileId &&
      mission.executorId !== actorProfileId)
  ) {
    throw new ForbiddenError('Accès non autorisé à cette mission');
  }

  return mission;
}

/**
 * Charge la mission liée à un plan pour la vérification publique du QR code.
 * Aucune autorisation n'est exigée ici : seul le code de retrait sert à
 * revalider le HMAC, après le lookup sur la signature.
 */
export async function findMissionForMealPlanVerification(
  missionId: string,
): Promise<MissionRow | null> {
  const mission = await db.orm.public.Mission.where({ id: missionId }).first();
  return mission ? (mission as MissionRow) : null;
}

/**
 * Applique la transition de statut de mission lors du dépôt d'un plan alimentaire.
 */
export async function applyMealPlanUploadToMission(
  tx: AuditDbClient,
  missionId: string,
  isPrivate: boolean,
): Promise<void> {
  const updated = await tx.orm.public.Mission.where({ id: missionId })
    .where((m) => m.status.eq(MissionStatusEnum.IN_PROGRESS))
    .update({
      status: isPrivate
        ? MissionStatusEnum.AVAILABLE_IN_PHARMACY
        : MissionStatusEnum.PLAN_SUBMITTED,
    });

  if (!updated) {
    throw new ConflictError(
      'La mission doit être en cours pour déposer un plan alimentaire',
    );
  }
}

/**
 * Applique la transition de statut de mission lors de la validation du plan par le prescripteur.
 */
export async function applyMealPlanValidationToMission(
  tx: AuditDbClient,
  missionId: string,
  makeAvailable: boolean,
): Promise<void> {
  await tx.orm.public.Mission.where({ id: missionId }).update({
    status: makeAvailable
      ? MissionStatusEnum.AVAILABLE_IN_PHARMACY
      : MissionStatusEnum.PLAN_VALIDATED,
  });
}

export async function applyDueMealPlanAvailabilityToMission(
  tx: DbClient,
  missionId: string,
  now: Temporal.Instant,
): Promise<boolean> {
  const updated = await tx.orm.public.Mission.where((mission) =>
    and(
      mission.id.eq(missionId),
      mission.type.eq(MissionType.PUBLIC),
      mission.status.eq(MissionStatusEnum.PLAN_VALIDATED),
      mission.pickupDate.lte(now),
    ),
  ).update({ status: MissionStatusEnum.AVAILABLE_IN_PHARMACY });

  return Boolean(updated);
}

/**
 * Applique la transition de statut de mission lors du rejet du plan par le prescripteur.
 */
export async function applyMealPlanRejectionToMission(
  tx: AuditDbClient,
  missionId: string,
): Promise<void> {
  await tx.orm.public.Mission.where({ id: missionId }).update({
    status: MissionStatusEnum.IN_PROGRESS,
  });
}

/**
 * Récupère une mission par son ID pour l'encaissement comptoir du module billing.
 */
export async function getMissionForBillingPayment(
  missionId: string,
  tx?: AuditDbClient,
): Promise<MissionRowWithUserIds> {
  const orm = tx?.orm ?? db.orm;
  const mission = await orm.public.Mission.where({ id: missionId })
    .include('prescriber', (prescriber) => prescriber.select('userId'))
    .include('executor', (executor) => executor.select('userId'))
    .first();
  if (!mission) {
    throw new NotFoundError('Mission');
  }
  return mission as MissionRowWithUserIds;
}

/**
 * Transite la mission vers IN_DISPUTE lors de l'ouverture d'un litige.
 */
export async function applyDisputeOpenedToMission(
  missionId: string,
  tx: AuditDbClient,
): Promise<{ previousStatus: MissionStatus }> {
  const mission = await tx.orm.public.Mission.where({ id: missionId }).first();
  if (!mission) {
    throw new NotFoundError('Mission');
  }

  const previousStatus = mission.status;

  await tx.orm.public.Mission.where({ id: missionId }).update({
    status: MissionStatusEnum.IN_DISPUTE,
  });

  return { previousStatus };
}

/**
 * Restaure le statut original d'une mission lors de la résolution d'un litige.
 */
export async function restoreMissionStatusAfterDispute(
  missionId: string,
  restoredStatus: MissionStatus,
  tx: AuditDbClient,
): Promise<MissionRow> {
  const updated = await tx.orm.public.Mission.where({ id: missionId }).update({
    status: restoredStatus,
  });

  if (!updated) {
    throw new NotFoundError('Mission');
  }

  return updated as MissionRow;
}

/**
 * Recherche une mission par son code de retrait unique.
 */
export async function findMissionByWithdrawalCode(
  code: string,
  tx?: AuditDbClient,
): Promise<MissionRow | null> {
  const orm = tx?.orm ?? db.orm;
  const mission = await orm.public.Mission.where({
    withdrawalCode: code.trim().toUpperCase(),
  }).first();
  return mission ? (mission as MissionRow) : null;
}

/**
 * Confirme le retrait patient : transite la mission vers PICKED_UP et enregistre l'instant.
 */
export async function applyPatientPickupToMission(
  missionId: string,
  pickupInstant: Temporal.Instant,
  tx: AuditDbClient,
): Promise<MissionRow> {
  const updated = await tx.orm.public.Mission.where({ id: missionId }).update({
    status: MissionStatusEnum.PICKED_UP,
    pickupCompletedAt: pickupInstant,
  });

  if (!updated) {
    throw new NotFoundError('Mission');
  }

  return updated as MissionRow;
}
