import { and } from '@nutrilink/database';
import type { MealPlanRow, MealPlanVersionRow } from '@nutrilink/database';
import {
  MissionType,
  NotificationType,
  PlanStatus,
  PlanVersionStatus,
  UserRole,
} from '@nutrilink/database/enums';

import { QUERIES_LIMIT_DEFAULT } from '../../lib/constants';
import { db, DbClient } from '../../lib/db';
import {
  ConflictError,
  ExternalServiceError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../lib/errors';
import { logger } from '../../lib/logger';
import type { Clock } from '../../providers/clock/clock.interface';
import { sanitizeDownloadFilename } from '../../providers/storage/storage-key';
import type {
  FileStore,
  FileStreamResult,
} from '../../providers/storage/storage.interface';
import { clockInstant } from '../../utils/clock-instant';
import { decodeCursor, encodeCursor } from '../../utils/cursor';
import { generatePlanHmac, verifyPlanHmac } from '../../utils/plan-hmac';
import { buildPlanNumber } from '../../utils/plan-number';
import { AuditContext } from '../audit/audit.types';
import type { DuePlanAvailabilityMission } from '../missions/missions.internal';
import {
  applyDueMealPlanAvailabilityToMission,
  applyMealPlanRejectionToMission,
  applyMealPlanUploadToMission,
  applyMealPlanValidationToMission,
  findMissionForMealPlanVerification,
  getMissionForMealPlanAccess,
  getMissionForMealPlanReview,
  getMissionForMealPlanUpload,
} from '../missions/missions.service';
import { notify, notifyMany } from '../notifications/notifications.service';
import {
  NOTIFICATION_TARGET_TYPES,
  type NotificationEvent,
} from '../notifications/notifications.types';
import { requireReferringPractitioner } from '../patients/patients.internal';
import { requireNutritionistProfile } from '../profiles/profiles.guards';
import { incrementTotalExecutedMissions } from '../profiles/profiles.internal';
import {
  MEAL_PLAN_AUDIT_ACTIONS,
  MEAL_PLAN_RESOURCES_TYPE,
  logAudit,
} from './meal-plans.audit';
import {
  ExtendedMealPlanRow,
  toMealPlanResponse,
  toPublicPlanVerificationResponse,
} from './meal-plans.mappers';
import {
  defaultMealPlanPdfProcessor,
  validatePdfUploadBytes,
  type MealPlanPdfProcessor,
} from './meal-plans.pdf';
import {
  canAccessMealPlanDocument,
  canRejectMealPlan,
  canRevokeMealPlan,
  canValidateMealPlan,
} from './meal-plans.policies';
import {
  findMealPlanDetailsPage,
  getMealPlanDetailsById,
  getMealPlanDetailsByMissionId,
  type MealPlanWithDetails,
} from './meal-plans.queries';
import {
  ListMealPlansQuery,
  ListMealPlansResponse,
  MAX_FILE_SIZE_BYTES,
  MIN_FILE_SIZE_BYTES,
  PlanVerificationStatus,
  type MealPlanResponse,
  type PublicPlanVerificationResponse,
  type RejectMealPlanInput,
  type RevokeMealPlanInput,
} from './meal-plans.types';

export interface MealPlansAuditContext extends AuditContext {
  requestId: string;
}

export interface MealPlansDependencies {
  clock: Clock;
  storage: FileStore;
  pdfProcessor?: MealPlanPdfProcessor;
}

export interface MealPlanDocumentStream {
  stream: ReadableStream<Uint8Array>;
  filename: string;
  contentType: string;
  sizeBytes: number;
  version: number;
}

const PUBLIC_SIGNATURE_HEX_REGEX = /^[0-9a-f]{64}$/i;

function buildRawStorageKey(
  missionId: string,
  version: number,
  objectId: string,
): string {
  return `meal-plans/${missionId}/v${version}/raw_${objectId}.pdf`;
}

function buildWatermarkedStorageKey(
  missionId: string,
  version: number,
  objectId: string,
): string {
  return `meal-plans/${missionId}/v${version}/watermarked_${objectId}.pdf`;
}

async function cleanupUploadedKeys(
  storage: FileStore,
  keys: readonly string[],
  requestId: string,
): Promise<void> {
  if (keys.length === 0) return;

  const results = await Promise.allSettled(
    keys.map((key) => storage.deleteFile(key)),
  );
  for (const [index, result] of results.entries()) {
    if (result.status === 'rejected') {
      logger.error('Failed to cleanup orphaned meal-plan storage object', {
        requestId,
        key: keys[index],
        error:
          result.reason instanceof Error
            ? result.reason.message
            : String(result.reason),
      });
    }
  }
}

function toAuditActor(userId: string, auditContext: MealPlansAuditContext) {
  return {
    userId,
    ipAddress: auditContext.ipAddress,
    userAgent: auditContext.userAgent,
  };
}

function presentPlan(plan: MealPlanWithDetails): MealPlanResponse {
  return toMealPlanResponse(
    plan as ExtendedMealPlanRow,
    (plan.versions as MealPlanVersionRow[] | undefined) ?? [],
  );
}

async function notifyMissionExecutor(
  tx: DbClient,
  mission: {
    id: string;
    missionNumber: string;
    executor?: { userId: string } | null;
  },
  planId: string,
  eventType: NotificationEvent['eventType'],
  title: string,
  outcome: string,
): Promise<void> {
  const recipientId = mission.executor?.userId ?? null;
  if (!recipientId) return;

  const event: NotificationEvent = {
    eventType,
    recipientId,
    deduplicationEntityId: planId,
    targetId: mission.id,
    targetType: NOTIFICATION_TARGET_TYPES.MISSION,
    title,
    body: `Le plan alimentaire de la mission ${mission.missionNumber} a été ${outcome}.`,
  };
  await notify(event, tx);
}

export async function listValidatedMealPlanMissionIds(
  client: DbClient,
  missionIds: string[],
): Promise<string[]> {
  if (missionIds.length === 0) return [];

  const plans = await client.orm.public.MealPlan.where((plan) =>
    and(plan.missionId.in(missionIds), plan.status.eq(PlanStatus.VALIDATED)),
  )
    .select('id', 'missionId', 'activeVersionNumber')
    .all();
  if (plans.length === 0) return [];

  const versions = await client.orm.public.MealPlanVersion.where((version) =>
    and(
      version.mealPlanId.in(plans.map((plan) => plan.id)),
      version.status.eq(PlanVersionStatus.ACCEPTED),
    ),
  )
    .select('mealPlanId', 'version')
    .all();
  const acceptedVersions = new Set(
    versions.map((version) => `${version.mealPlanId}:${version.version}`),
  );

  return plans
    .filter((plan) =>
      acceptedVersions.has(`${plan.id}:${plan.activeVersionNumber}`),
    )
    .map((plan) => plan.missionId);
}

export async function makeValidatedMealPlanAvailableAtPickup(
  tx: DbClient,
  mission: DuePlanAvailabilityMission,
  now: Temporal.Instant,
): Promise<boolean> {
  const plan = await tx.orm.public.MealPlan.where({
    missionId: mission.id,
    status: PlanStatus.VALIDATED,
  }).first();
  if (!plan) return false;

  const activeVersion = await tx.orm.public.MealPlanVersion.where({
    mealPlanId: plan.id,
    version: plan.activeVersionNumber,
  }).first();
  if (!activeVersion || activeVersion.status !== PlanVersionStatus.ACCEPTED) {
    return false;
  }

  const updatedPlan = await tx.orm.public.MealPlan.where({
    id: plan.id,
    status: PlanStatus.VALIDATED,
  }).update({
    status: PlanStatus.AVAILABLE,
    availableAt: now,
  });
  if (!updatedPlan) return false;

  const updatedMission = await applyDueMealPlanAvailabilityToMission(
    tx,
    mission.id,
    now,
  );
  if (!updatedMission) {
    const restoredPlan = await tx.orm.public.MealPlan.where({
      id: plan.id,
      status: PlanStatus.AVAILABLE,
      availableAt: now,
    }).update({
      status: PlanStatus.VALIDATED,
      availableAt: null,
    });
    if (!restoredPlan) {
      throw new ConflictError('Le plan alimentaire n’a pas pu être rétabli');
    }
    return false;
  }

  await notifyMissionExecutor(
    tx,
    mission,
    plan.id,
    NotificationType.PLAN_AVAILABLE,
    'Plan alimentaire disponible',
    'disponible',
  );

  return true;
}

export async function uploadMealPlan(
  missionId: string,
  file: File,
  userId: string,
  auditContext: MealPlansAuditContext,
  deps: MealPlansDependencies,
): Promise<MealPlanResponse> {
  const profile = await requireNutritionistProfile(userId);
  const mission = await getMissionForMealPlanUpload(missionId, profile.id);

  if (file.size === 0) {
    throw new ValidationError('Le fichier téléversé est vide', {
      file: 'empty_file',
    });
  }
  if (file.size < MIN_FILE_SIZE_BYTES) {
    throw new ValidationError(
      'Le fichier PDF est inférieur à la taille minimale autorisée (1 Ko)',
      { file: 'file_too_small' },
    );
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new ValidationError(
      'Le fichier dépasse la taille maximale autorisée de 10 Mo',
      { file: 'file_too_large' },
    );
  }

  const rawBytes = new Uint8Array(await file.arrayBuffer());
  validatePdfUploadBytes(rawBytes);

  const nowInstant = clockInstant(deps.clock);
  const isPrivate = mission.type === MissionType.PRIVATE;
  const pdfProcessor = deps.pdfProcessor ?? defaultMealPlanPdfProcessor;

  const existingPlan = await db.orm.public.MealPlan.where({
    missionId,
  }).first();
  const latestVersion = existingPlan
    ? await db.orm.public.MealPlanVersion.where({
        mealPlanId: existingPlan.id,
      })
        .orderBy((v) => v.version.desc())
        .first()
    : undefined;

  const nextVersion = (latestVersion?.version ?? 0) + 1;
  const planNumber =
    existingPlan?.planNumber ?? buildPlanNumber(deps.clock.now());
  const qrHmacSignature =
    existingPlan?.qrHmacSignature ??
    generatePlanHmac({
      planNumber,
      missionId,
      withdrawalCode: mission.withdrawalCode,
    });

  const processed = await pdfProcessor.process(rawBytes, {
    missionId,
    planNumber,
    version: nextVersion,
    qrHmacSignature,
  });

  const rawKey = buildRawStorageKey(
    missionId,
    nextVersion,
    crypto.randomUUID(),
  );
  const watermarkedKey = processed.isWatermarked
    ? buildWatermarkedStorageKey(missionId, nextVersion, crypto.randomUUID())
    : null;

  const uploadedKeys: string[] = [];

  try {
    await deps.storage.putFile({
      key: rawKey,
      body: processed.rawBytes,
      contentType: 'application/pdf',
      checksumSha256Hex: processed.rawSha256Hex,
    });
    uploadedKeys.push(rawKey);

    if (watermarkedKey) {
      await deps.storage.putFile({
        key: watermarkedKey,
        body: processed.watermarkedBytes,
        contentType: 'application/pdf',
        checksumSha256Hex: processed.watermarkedSha256Hex,
      });
      uploadedKeys.push(watermarkedKey);
    }
  } catch (error) {
    logger.error('Storage error during meal plan upload', {
      requestId: auditContext.requestId,
      missionId,
      planId: existingPlan?.id ?? null,
      error: error instanceof Error ? error.message : String(error),
    });
    await cleanupUploadedKeys(
      deps.storage,
      uploadedKeys,
      auditContext.requestId,
    );
    throw new ExternalServiceError(
      'Storage',
      'Échec du stockage du plan alimentaire',
    );
  }

  const storedChecksum = processed.isWatermarked
    ? processed.watermarkedSha256Hex
    : processed.rawSha256Hex;
  const storedSizeBytes = processed.isWatermarked
    ? processed.watermarkedSizeBytes
    : processed.rawSizeBytes;

  try {
    await db.transaction(async (tx) => {
      await applyMealPlanUploadToMission(tx, missionId, isPrivate);
      const currentPlan = await tx.orm.public.MealPlan.where({
        missionId,
      }).first();
      const currentLatest = currentPlan
        ? await tx.orm.public.MealPlanVersion.where({
            mealPlanId: currentPlan.id,
          })
            .orderBy((v) => v.version.desc())
            .first()
        : undefined;
      const currentNextVersion = (currentLatest?.version ?? 0) + 1;

      if (
        Boolean(currentPlan) !== Boolean(existingPlan) ||
        currentNextVersion !== nextVersion
      ) {
        throw new ConflictError(
          'Le plan alimentaire a été modifié pendant le téléversement, veuillez réessayer',
        );
      }

      const plan =
        currentPlan ??
        (await tx.orm.public.MealPlan.create({
          planNumber,
          missionId,
          status: isPrivate ? PlanStatus.VALIDATED : PlanStatus.UPLOADED,
          qrHmacSignature,
          activeVersionNumber: 1,
          availableAt: isPrivate ? nowInstant : null,
        }));

      const createdVersion = await tx.orm.public.MealPlanVersion.create({
        mealPlanId: plan.id,
        version: nextVersion,
        rawFilePath: rawKey,
        watermarkedFilePath: watermarkedKey,
        sha256Checksum: storedChecksum,
        fileSizeBytes: storedSizeBytes,
        status: isPrivate
          ? PlanVersionStatus.ACCEPTED
          : PlanVersionStatus.WATERMARKED,
        uploadedById: userId,
        uploadedAt: nowInstant,
        approvedAt: isPrivate ? nowInstant : null,
      });

      await tx.orm.public.MealPlan.where({ id: plan.id }).update({
        activeVersionNumber: nextVersion,
        status: isPrivate ? PlanStatus.VALIDATED : PlanStatus.UPLOADED,
        availableAt: isPrivate ? nowInstant : plan.availableAt,
      });

      await logAudit(
        {
          action: MEAL_PLAN_AUDIT_ACTIONS.UPLOADED,
          resource: {
            type: MEAL_PLAN_RESOURCES_TYPE.MEAL_PLAN_VERSION,
            id: createdVersion.id,
          },
          metadata: {
            mealPlanId: plan.id,
            missionId,
            version: nextVersion,
            planNumber: plan.planNumber,
            sha256Checksum: storedChecksum,
            fileSizeBytes: storedSizeBytes,
            isAutoValidated: isPrivate,
          },
        },
        toAuditActor(userId, auditContext),
        tx,
      );

      if (mission.prescriber?.userId) {
        const event: NotificationEvent = {
          eventType: NotificationType.PLAN_SUBMITTED,
          recipientId: mission.prescriber.userId,
          deduplicationEntityId: plan.id,
          targetId: mission.id,
          targetType: NOTIFICATION_TARGET_TYPES.MISSION,
          title: 'Plan alimentaire déposé',
          body: `Le plan alimentaire de la mission ${mission.missionNumber} a été déposé.`,
        };
        await notify(event, tx);
      }
    });
  } catch (error) {
    await cleanupUploadedKeys(
      deps.storage,
      uploadedKeys,
      auditContext.requestId,
    );
    throw error;
  }

  return presentPlan(await getMealPlanDetailsByMissionId(db, missionId));
}

export async function validateMealPlan(
  planId: string,
  userId: string,
  auditContext: MealPlansAuditContext,
  deps: MealPlansDependencies,
): Promise<MealPlanResponse> {
  const profile = await requireNutritionistProfile(userId);

  const plan = await getMealPlanDetailsById(db, planId);
  const mission = await getMissionForMealPlanReview(plan.missionId, profile.id);

  if (!canValidateMealPlan(mission, plan, profile.id)) {
    throw new ConflictError('Le plan ne peut pas être validé');
  }

  const nowInstant = clockInstant(deps.clock);
  const nowMs = deps.clock.now().getTime();
  const isAvailableNow = mission.pickupDate.epochMilliseconds <= nowMs;

  const updated = await db.transaction(async (tx) => {
    await applyMealPlanValidationToMission(tx, mission.id, isAvailableNow);

    await tx.orm.public.MealPlanVersion.where({
      mealPlanId: plan.id,
      version: plan.activeVersionNumber,
    }).update({
      status: PlanVersionStatus.ACCEPTED,
      approvedAt: nowInstant,
    });

    await tx.orm.public.MealPlan.where({ id: plan.id }).update({
      status: isAvailableNow ? PlanStatus.AVAILABLE : PlanStatus.VALIDATED,
      availableAt: isAvailableNow ? nowInstant : null,
    });

    await incrementTotalExecutedMissions(tx, profile.id);

    await logAudit(
      {
        action: MEAL_PLAN_AUDIT_ACTIONS.VALIDATED,
        resource: {
          type: MEAL_PLAN_RESOURCES_TYPE.MEAL_PLAN,
          id: plan.id,
        },
        metadata: {
          missionId: mission.id,
          planNumber: plan.planNumber,
          version: plan.activeVersionNumber,
          availableAt: isAvailableNow ? nowInstant.toString() : null,
        },
      },
      toAuditActor(userId, auditContext),
      tx,
    );

    await notifyMissionExecutor(
      tx,
      mission,
      plan.id,
      NotificationType.PLAN_VALIDATED,
      'Plan alimentaire validé',
      'validé',
    );

    return getMealPlanDetailsById(tx, plan.id);
  });

  return presentPlan(updated);
}

/**
 * Rejette une version de plan alimentaire (avec motif explicatif).
 */
export async function rejectMealPlan(
  planId: string,
  input: RejectMealPlanInput,
  userId: string,
  auditContext: MealPlansAuditContext,
): Promise<MealPlanResponse> {
  const profile = await requireNutritionistProfile(userId);

  const plan = await getMealPlanDetailsById(db, planId);
  const mission = await getMissionForMealPlanReview(plan.missionId, profile.id);

  if (!canRejectMealPlan(mission, plan, profile.id)) {
    throw new ConflictError('Le plan ne peut pas être rejeté');
  }

  const updated = await db.transaction(async (tx) => {
    await applyMealPlanRejectionToMission(tx, mission.id);

    await tx.orm.public.MealPlanVersion.where({
      mealPlanId: plan.id,
      version: plan.activeVersionNumber,
    }).update({
      status: PlanVersionStatus.REJECTED,
      rejectionReason: input.reason,
    });

    await logAudit(
      {
        action: MEAL_PLAN_AUDIT_ACTIONS.REJECTED,
        resource: {
          type: MEAL_PLAN_RESOURCES_TYPE.MEAL_PLAN,
          id: plan.id,
        },
        metadata: {
          missionId: mission.id,
          planNumber: plan.planNumber,
          version: plan.activeVersionNumber,
          reason: input.reason,
        },
      },
      toAuditActor(userId, auditContext),
      tx,
    );

    await notifyMissionExecutor(
      tx,
      mission,
      plan.id,
      NotificationType.PLAN_REJECTED,
      'Plan alimentaire refusé',
      'refusé',
    );

    return getMealPlanDetailsById(tx, plan.id);
  });

  return presentPlan(updated);
}

/**
 * Révocation administrative d'un plan alimentaire.
 */
export async function revokeMealPlan(
  planId: string,
  input: RevokeMealPlanInput,
  user: { id: string; role: UserRole },
  auditContext: MealPlansAuditContext,
): Promise<MealPlanResponse> {
  const plan = await getMealPlanDetailsById(db, planId);

  if (!canRevokeMealPlan(user.role, plan)) {
    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenError('Action réservée aux administrateurs');
    }
    throw new ConflictError('Le plan est déjà révoqué');
  }

  const updated = await db.transaction(async (tx) => {
    const current = await getMealPlanDetailsById(tx, plan.id);
    if (!canRevokeMealPlan(user.role, current)) {
      throw new ConflictError('Le plan est déjà révoqué');
    }

    await tx.orm.public.MealPlan.where({ id: plan.id }).update({
      status: PlanStatus.REVOKED,
    });

    await logAudit(
      {
        action: MEAL_PLAN_AUDIT_ACTIONS.REVOKED,
        resource: {
          type: MEAL_PLAN_RESOURCES_TYPE.MEAL_PLAN,
          id: plan.id,
        },
        metadata: {
          missionId: plan.missionId,
          planNumber: plan.planNumber,
          reason: input.reason,
        },
      },
      toAuditActor(user.id, auditContext),
      tx,
    );

    const revokedMission = await tx.orm.public.Mission.where({
      id: plan.missionId,
    })
      .include('executor', (executor) => executor.select('userId'))
      .include('prescriber', (prescriber) => prescriber.select('userId'))
      .first();

    if (revokedMission) {
      const recipients = new Set(
        [
          revokedMission.prescriber?.userId ?? null,
          revokedMission.executor?.userId ?? null,
        ].filter((id): id is string => id !== null),
      );
      const events: NotificationEvent[] = [...recipients].map(
        (recipientId) => ({
          eventType: NotificationType.PLAN_REVOKED,
          recipientId,
          deduplicationEntityId: plan.id,
          targetId: plan.missionId,
          targetType: NOTIFICATION_TARGET_TYPES.MISSION,
          title: 'Plan alimentaire révoqué',
          body: `Le plan alimentaire de la mission ${revokedMission.missionNumber} a été révoqué.`,
        }),
      );

      if (events.length === 1 && events[0]) {
        await notify(events[0], tx);
      } else if (events.length > 1) {
        await notifyMany(events, tx);
      }
    }

    return getMealPlanDetailsById(tx, plan.id);
  });

  return presentPlan(updated);
}

/**
 * Récupère le plan et l'historique complet d'une mission.
 */
export async function getMealPlanByMission(
  missionId: string,
  userId: string,
): Promise<MealPlanResponse> {
  const profile = await requireNutritionistProfile(userId);
  await getMissionForMealPlanAccess(missionId, profile.id);

  return presentPlan(await getMealPlanDetailsByMissionId(db, missionId));
}

/**
 * Récupère les détails d'un plan par son identifiant.
 */
export async function getMealPlanById(
  planId: string,
  userId: string,
): Promise<MealPlanResponse> {
  const profile = await requireNutritionistProfile(userId);

  const plan = await getMealPlanDetailsById(db, planId);
  await getMissionForMealPlanAccess(plan.missionId, profile.id);

  return presentPlan(plan);
}

/**
 * Streame le document PDF du plan alimentaire directement via le backend,
 * sans exposer d'URL présignée ni de clé interne de stockage.
 */
export async function getMealPlanDocumentStream(
  planId: string,
  actor: { userId: string; role: UserRole },
  auditContext: MealPlansAuditContext,
  deps: MealPlansDependencies,
  requestedVersion?: number,
): Promise<MealPlanDocumentStream> {
  const actorProfileId =
    actor.role === UserRole.ADMIN
      ? null
      : (await requireNutritionistProfile(actor.userId)).id;

  const plan = await db.orm.public.MealPlan.where({ id: planId }).first();
  if (!plan) {
    throw new NotFoundError('Plan alimentaire');
  }

  const mission = await getMissionForMealPlanAccess(
    plan.missionId,
    actorProfileId,
    actor.role,
  );

  const targetVersionNumber = requestedVersion ?? plan.activeVersionNumber;
  const version = await db.orm.public.MealPlanVersion.where({
    mealPlanId: plan.id,
    version: targetVersionNumber,
  }).first();

  if (!version) {
    throw new NotFoundError('Version de plan alimentaire');
  }

  if (
    !canAccessMealPlanDocument(
      mission,
      plan as MealPlanRow,
      version as MealPlanVersionRow,
      actorProfileId,
      actor.role,
    )
  ) {
    throw new ForbiddenError('Accès interdit au document de ce plan');
  }

  const filePath = version.watermarkedFilePath ?? version.rawFilePath;

  let fileStream: FileStreamResult | null;
  try {
    fileStream = await deps.storage.getFileStream(filePath);
  } catch (error) {
    logger.error('Storage error during meal plan download', {
      requestId: auditContext.requestId,
      planId: plan.id,
      version: version.version,
      error: error instanceof Error ? error.message : String(error),
    });
    throw new ExternalServiceError(
      'Storage',
      'Échec de la récupération du document',
    );
  }

  if (!fileStream) {
    throw new NotFoundError('Document du plan alimentaire');
  }

  try {
    await logAudit(
      {
        action: MEAL_PLAN_AUDIT_ACTIONS.DOCUMENT_DOWNLOADED,
        resource: {
          type: MEAL_PLAN_RESOURCES_TYPE.MEAL_PLAN,
          id: plan.id,
        },
        metadata: {
          missionId: plan.missionId,
          planNumber: plan.planNumber,
          version: version.version,
          storagePath: filePath,
        },
      },
      toAuditActor(actor.userId, auditContext),
    );
  } catch (error) {
    await fileStream.stream.cancel().catch(() => undefined);
    throw error;
  }

  return {
    stream: fileStream.stream,
    filename: sanitizeDownloadFilename(
      `${plan.planNumber}-v${version.version}.pdf`,
    ),
    contentType: 'application/pdf',
    sizeBytes: fileStream.sizeBytes,
    version: version.version,
  };
}

/**
 * Endpoint public de vérification d'authenticité d'un plan alimentaire.
 */
export async function verifyPublicPlan(
  tokenOrSignature: string,
): Promise<PublicPlanVerificationResponse> {
  if (!PUBLIC_SIGNATURE_HEX_REGEX.test(tokenOrSignature)) {
    return { status: PlanVerificationStatus.UNKNOWN };
  }

  const plan = await db.orm.public.MealPlan.where({
    qrHmacSignature: tokenOrSignature,
  }).first();
  if (!plan) {
    return { status: PlanVerificationStatus.UNKNOWN };
  }

  const mission = await findMissionForMealPlanVerification(plan.missionId);
  if (
    !mission ||
    !verifyPlanHmac(
      {
        planNumber: plan.planNumber,
        missionId: plan.missionId,
        withdrawalCode: mission.withdrawalCode,
      },
      tokenOrSignature,
    )
  ) {
    return { status: PlanVerificationStatus.UNKNOWN };
  }

  return toPublicPlanVerificationResponse(plan as MealPlanRow);
}

export async function listMealPlans(
  query: ListMealPlansQuery,
  userId: string,
): Promise<ListMealPlansResponse> {
  const profile = await requireNutritionistProfile(userId);
  const limit = query.limit ?? QUERIES_LIMIT_DEFAULT;
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;

  if (query.patientId) {
    await requireReferringPractitioner(query.patientId, profile.id);
  }

  const { rows, total } = await findMealPlanDetailsPage(
    db,
    {
      prescriberId: profile.id,
      search: query.search,
      status: query.status,
      patientId: query.patientId,
    },
    { limit, cursor },
  );

  const items = rows.slice(0, limit);
  const last = items[items.length - 1];

  return {
    mealPlans: items.map(presentPlan),
    nextCursor: rows.length > limit && last ? encodeCursor(last) : null,
    pagination: { limit, total },
  };
}
