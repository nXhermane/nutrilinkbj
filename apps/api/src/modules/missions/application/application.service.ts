import {
  ApplicationStatus,
  MissionStatus as MissionStatusEnum,
  MissionType,
  NotificationType,
  ReviewStatus,
  type ApplicationRow,
} from '@nutrilink/database';

import { QUERIES_LIMIT_DEFAULT } from '../../../lib/constants';
import { db, type DbClient } from '../../../lib/db';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../../lib/errors';
import { clockInstant } from '../../../utils/clock-instant';
import { decodeCursor, encodeCursor } from '../../../utils/cursor';
import { notify } from '../../notifications/notifications.service';
import { NOTIFICATION_TARGET_TYPES } from '../../notifications/notifications.types';
import { requireNutritionistProfile } from '../../profiles/profiles.guards';
import {
  MISSION_AUDIT_ACTIONS,
  MISSION_RESOURCES_TYPE,
  logAudit,
} from '../missions.audit';
import {
  toApplicationListItemResponse,
  toApplicationResponse,
  type ApplicationWithNutritionistRow,
} from '../missions.mappers';
import {
  isAwaitingExecutor,
  isCandidatable,
  isMissionPrescriber,
} from '../missions.policies';
import type {
  MissionsAuditContext,
  MissionsDependencies,
} from '../missions.types';
import {
  canApplyWithProfile,
  canListApplications,
  canWithdrawApplication,
  shouldMarkApplicationsReceived,
} from './application.policies';
import type {
  ApplicationListResponse,
  ApplicationResponse,
  CreateApplicationInput,
  ListApplicationsQuery,
} from './application.types';

async function calculateAverageRating(
  nutritionistProfileId: string,
  tx?: DbClient,
): Promise<number> {
  const receivedReviews = await (tx || db).orm.public.Review.where({
    executorId: nutritionistProfileId,
    status: ReviewStatus.PUBLISHED,
  }).all();
  if (receivedReviews.length === 0) return 0;
  const sum = receivedReviews.reduce((total, r) => total + r.overallRating, 0);
  return Number((sum / receivedReviews.length).toFixed(2));
}

export async function applyToMission(
  missionId: string,
  input: CreateApplicationInput,
  userId: string,
  auditContext: MissionsAuditContext,
  deps: MissionsDependencies,
): Promise<ApplicationResponse> {
  const profile = await requireNutritionistProfile(userId);
  if (!canApplyWithProfile(profile)) {
    throw new ForbiddenError(
      'Profil non vérifié, indisponible ou sans tarif — candidature impossible',
    );
  }

  const submittedApplication = await db.transaction(async (tx) => {
    const mission = await tx.orm.public.Mission.where({
      id: missionId,
    })
      .include('prescriber', (prescriber) => prescriber.select('userId'))
      .include('executor', (executor) => executor.select('userId'))
      .first();
    if (!mission) throw new NotFoundError('Mission');

    if (isMissionPrescriber(mission, profile.id)) {
      throw new ForbiddenError('On ne candidater pas à sa propre mission');
    }
    if (!isCandidatable(mission, profile.id, clockInstant(deps.clock))) {
      const expired =
        mission.type === MissionType.PUBLIC &&
        isAwaitingExecutor(mission) &&
        mission.applicationsDeadline !== null &&
        Temporal.Instant.compare(
          mission.applicationsDeadline,
          clockInstant(deps.clock),
        ) <= 0;
      if (expired) {
        throw new ConflictError('Délai de candidature dépassé');
      }
      throw new NotFoundError('Mission');
    }

    const existingApplication = await tx.orm.public.Application.where({
      missionId,
      nutritionistId: profile.id,
    }).first();
    if (
      existingApplication &&
      existingApplication.status === ApplicationStatus.SUBMITTED
    ) {
      throw new ConflictError('Candidature déjà déposée');
    }

    const proposedPrice = profile.defaultFee as number;
    const ratingSnapshot = (
      await calculateAverageRating(profile.id, tx)
    ).toFixed(2);

    let row: ApplicationRow | undefined;

    if (existingApplication) {
      row = (await tx.orm.public.Application.where({
        id: existingApplication.id,
      }).update({
        status: ApplicationStatus.SUBMITTED,
        proposedPrice,
        ratingSnapshot,
        coverNote: input.coverNote ?? null,
        decidedAt: null,
      })) as ApplicationRow | undefined;
    } else {
      const [createdApplication] = await tx.orm.public.Application.createAll(
        [
          {
            missionId,
            nutritionistId: profile.id,
            proposedPrice,
            ratingSnapshot,
            coverNote: input.coverNote ?? null,
            status: ApplicationStatus.SUBMITTED,
          },
        ],
        { onConflict: 'skip' },
      );
      row = createdApplication as ApplicationRow | undefined;
    }

    if (!row) throw new ConflictError('Candidature déjà déposée');

    if (shouldMarkApplicationsReceived(mission)) {
      await tx.orm.public.Mission.where({ id: missionId })
        .where((m) => m.status.eq(MissionStatusEnum.OPEN))
        .update({ status: MissionStatusEnum.APPLICATIONS_RECEIVED });
    }

    await logAudit(
      {
        action: MISSION_AUDIT_ACTIONS.APPLICATION_SUBMITTED,
        resource: { type: MISSION_RESOURCES_TYPE.APPLICATION, id: row.id },
        metadata: {
          missionId,
          nutritionistId: profile.id,
          proposedPrice,
        },
      },
      {
        userId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );

    const prescriberUserId = mission.prescriber?.userId;
    if (prescriberUserId) {
      await notify(
        {
          eventType: NotificationType.APPLICATION_RECEIVED,
          recipientId: prescriberUserId,
          deduplicationEntityId: row.id,
          targetId: mission.id,
          targetType: NOTIFICATION_TARGET_TYPES.MISSION,
          title: 'Nouvelle candidature',
          body: `Une candidature a été déposée sur la mission ${mission.missionNumber}.`,
        },
        tx,
      );
    }

    return row;
  });

  return toApplicationResponse(submittedApplication);
}

export async function withdrawApplication(
  missionId: string,
  applicationId: string,
  userId: string,
  auditContext: MissionsAuditContext,
  deps: MissionsDependencies,
): Promise<ApplicationResponse> {
  const profile = await requireNutritionistProfile(userId);

  const application = await db.orm.public.Application.where({
    id: applicationId,
  }).first();
  if (
    !application ||
    application.missionId !== missionId ||
    application.nutritionistId !== profile.id
  ) {
    throw new NotFoundError('Candidature');
  }
  if (!canWithdrawApplication(application, profile.id)) {
    throw new ConflictError('Candidature déjà traitée');
  }

  const withdrawnApplication = await db.transaction(async (tx) => {
    const row = await tx.orm.public.Application.where({
      id: applicationId,
      status: ApplicationStatus.SUBMITTED,
    }).update({
      status: ApplicationStatus.WITHDRAWN,
      decidedAt: clockInstant(deps.clock),
    });
    if (!row) throw new ConflictError('Candidature déjà traitée');

    await logAudit(
      {
        action: MISSION_AUDIT_ACTIONS.APPLICATION_WITHDRAWN,
        resource: {
          type: MISSION_RESOURCES_TYPE.APPLICATION,
          id: applicationId,
        },
        metadata: { missionId, nutritionistId: profile.id },
      },
      {
        userId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );

    return row;
  });

  return toApplicationResponse(withdrawnApplication as ApplicationRow);
}

export async function listApplications(
  missionId: string,
  query: ListApplicationsQuery,
  userId: string,
): Promise<ApplicationListResponse> {
  const profile = await requireNutritionistProfile(userId);

  const mission = await db.orm.public.Mission.where({ id: missionId }).first();
  if (!mission || !canListApplications(mission, profile.id)) {
    throw new NotFoundError('Mission');
  }

  const limit = query.limit ?? QUERIES_LIMIT_DEFAULT;
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;

  const ordered = db.orm.public.Application.where((a) =>
    a.missionId.eq(missionId),
  )
    .include('nutritionist', (nutritionist) =>
      nutritionist
        .select('biography', 'lastName', 'firstName', 'totalExecutedMissions')
        .include('user', (user) => user.select('image')),
    )
    .orderBy([(a) => a.createdAt.desc(), (a) => a.id.desc()]);

  const rows = await (
    cursor
      ? ordered.cursor({ createdAt: cursor.createdAt, id: cursor.id })
      : ordered
  )
    .limit(limit + 1)
    .all();

  const items = rows.slice(0, limit);
  const last = items[items.length - 1];

  return {
    items: items.map((row) =>
      toApplicationListItemResponse(row as ApplicationWithNutritionistRow),
    ),
    nextCursor: rows.length > limit && last ? encodeCursor(last) : null,
  };
}
