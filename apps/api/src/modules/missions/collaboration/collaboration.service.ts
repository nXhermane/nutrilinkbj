import { MissionMessageRow, MissionType, ReviewRow } from '@nutrilink/database';

import { QUERIES_LIMIT_DEFAULT } from '../../../lib/constants';
import { db } from '../../../lib/db';
import {
  BusinessRuleViolation,
  ConflictError,
  NotFoundError,
} from '../../../lib/errors';
import { decodeCursor, encodeCursor } from '../../../utils/cursor';
import { notify } from '../../notifications/notifications.service';
import { NOTIFICATION_TARGET_TYPES } from '../../notifications/notifications.types';
import { requireNutritionistProfile } from '../../profiles/profiles.guards';
import { listUserIdsForNutritionistProfiles } from '../../profiles/profiles.internal';
import {
  MISSION_AUDIT_ACTIONS,
  MISSION_RESOURCES_TYPE,
  logAudit,
} from '../missions.audit';
import { requireMission } from '../missions.internal';
import {
  canPostMessageInMission,
  isMissionPrescriber,
  isMissionRatable,
} from '../missions.policies';
import { MissionsAuditContext } from '../missions.types';
import { toMessageResponse, toReviewResponse } from './collaboration.mappers';
import {
  CreateMessageInput,
  CreateRatingInput,
  ListMessagesQuery,
  MessageListResponse,
  MessageResponse,
  ReviewResponse,
} from './collaboration.types';

/**
 * Dépose un message dans la messagerie fermée de la mission. L'auteur est
 * l'utilisateur connecté ; le message n'est ni modifiable ni supprimable.
 */
export async function postMissionMessage(
  missionId: string,
  input: CreateMessageInput,
  userId: string,
  auditContext: MissionsAuditContext,
): Promise<MessageResponse> {
  const profile = await requireNutritionistProfile(userId);
  const mission = await requireMission(missionId, profile.id);

  if (!canPostMessageInMission(mission)) {
    if (mission.type === MissionType.PUBLIC) {
      throw new BusinessRuleViolation(
        'La messagerie nécessite un exécutant retenu',
        { rule: 'MESSAGING_NOT_ALLOWED_WITHOUT_EXECUTOR' },
      );
    }

    throw new BusinessRuleViolation(
      'La messagerie est réservée aux missions publiques',
      { rule: 'MESSAGING_NOT_ALLOWED_FOR_PRIVATE_MISSION' },
    );
  }

  const message = await db.transaction(async (tx) => {
    const createdMessage = await tx.orm.public.MissionMessage.create({
      missionId: mission.id,
      senderId: userId,
      content: input.content,
    });

    await logAudit(
      {
        action: MISSION_AUDIT_ACTIONS.MESSAGE_SENT,
        resource: {
          type: MISSION_RESOURCES_TYPE.MESSAGE,
          id: createdMessage.id,
        },
        metadata: { missionId: mission.id, senderId: userId },
      },
      {
        userId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );

    const recipientProfileId =
      mission.prescriberId === profile.id
        ? mission.executorId
        : mission.prescriberId;
    if (recipientProfileId) {
      const [recipientId] = await listUserIdsForNutritionistProfiles(tx, [
        recipientProfileId,
      ]);

      if (recipientId) {
        await notify(
          {
            eventType: 'MISSION_MESSAGE_RECEIVED',
            recipientId,
            deduplicationEntityId: createdMessage.id,
            targetId: mission.id,
            targetType: NOTIFICATION_TARGET_TYPES.MISSION,
            title: 'Nouveau message',
            body: 'Vous avez reçu un nouveau message dans une mission.',
          },
          tx,
        );
      }
    }

    return createdMessage;
  });

  return toMessageResponse(message as MissionMessageRow);
}

/** Fil des échanges de la mission, réservé aux deux acteurs, paginé par curseur. */
export async function listMissionMessages(
  missionId: string,
  query: ListMessagesQuery,
  userId: string,
): Promise<MessageListResponse> {
  const profile = await requireNutritionistProfile(userId);
  await requireMission(missionId, profile.id);

  const limit = query.limit ?? QUERIES_LIMIT_DEFAULT;
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;

  const ordered = db.orm.public.MissionMessage.where({ missionId }).orderBy([
    (m) => m.createdAt.desc(),
    (m) => m.id.desc(),
  ]);

  const paginatedQuery = cursor
    ? ordered.cursor({ createdAt: cursor.createdAt, id: cursor.id })
    : ordered;

  const [rows, totals] = await Promise.all([
    paginatedQuery.limit(limit + 1).all(),
    ordered.aggregate((agg) => ({
      total: agg.count(),
    })),
  ]);
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];

  return {
    messages: items.map((row) => toMessageResponse(row as MissionMessageRow)),
    nextCursor: rows.length > limit && last ? encodeCursor(last) : null,
    pagination: { total: totals.total, limit },
  };
}

/**
 * Le prescripteur évalue l'exécutant d'une mission publique au plan validé.
 * TODO:  je dois discuter avec le client pour savoir si on pourrai pas opter pour un calculte automatique du overallrating
 */
export async function rateMission(
  missionId: string,
  input: CreateRatingInput,
  userId: string,
  auditContext: MissionsAuditContext,
): Promise<ReviewResponse> {
  const profile = await requireNutritionistProfile(userId);

  const mission = await db.orm.public.Mission.where({ id: missionId }).first();
  if (!mission || !isMissionPrescriber(mission, profile.id)) {
    throw new NotFoundError('Mission');
  }
  if (!isMissionRatable(mission)) {
    throw new ConflictError(
      'Notation fermée — la note ouvre sur une mission publique dès la validation du plan',
    );
  }

  const review = await db.transaction(async (tx) => {
    const [createdReview] = await tx.orm.public.Review.createAll(
      [
        {
          missionId,
          prescriberId: profile.id,
          executorId: mission.executorId as string,
          overallRating: input.overallRating,
          accuracyRating: input.accuracyRating,
          budgetComplianceRating: input.budgetComplianceRating,
          clarityRating: input.clarityRating,
          deadlineRating: input.deadlineRating,
          comment: input.comment ?? null,
        },
      ],
      { onConflict: 'skip' },
    );
    if (!createdReview) throw new ConflictError('Mission déjà notée');

    await logAudit(
      {
        action: MISSION_AUDIT_ACTIONS.RATED,
        resource: { type: MISSION_RESOURCES_TYPE.REVIEW, id: createdReview.id },
        metadata: {
          missionId,
          executorId: createdReview.executorId,
          overallRating: createdReview.overallRating,
        },
      },
      {
        userId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );

    return createdReview;
  });

  return toReviewResponse(review as ReviewRow);
}
