import {
  PaymentStatus,
  PlanStatus,
  type MealPlanRow,
  type MissionRow,
  type PaymentRow,
  type PharmacyRow,
  type PrintLogRow,
} from '@nutrilink/database';
import { NotificationType } from '@nutrilink/database/enums';

import { API_VERSION_PREFIX } from '../../lib/api-version';
import { db } from '../../lib/db';
import {
  BusinessRuleViolation,
  ExternalServiceError,
  NotFoundError,
} from '../../lib/errors';
import { logger } from '../../lib/logger';
import type { Clock } from '../../providers/clock/clock.interface';
import { sanitizeDownloadFilename } from '../../providers/storage/storage-key';
import type { FileStore } from '../../providers/storage/storage.interface';
import { clockInstant } from '../../utils/clock-instant';
import { decodeCursor, encodeCursor } from '../../utils/cursor';
import type { AuditDbClient } from '../audit/audit.service';
import { AuditContext } from '../audit/audit.types';
import {
  getPharmacyPaymentsTotal,
  listPharmacyPayments,
} from '../billing/billing.internal';
import { calculateFees, FeeBreakdown } from '../billing/billing.pricing';
import { recordCounterPayment } from '../billing/billing.service';
import { PaymentResponse, RecordPaymentInput } from '../billing/billing.types';
import {
  applyPatientPickupToMission,
  findMissionByWithdrawalCode,
  getMissionForBillingPayment,
} from '../missions/missions.service';
import { notify } from '../notifications/notifications.service';
import {
  NOTIFICATION_TARGET_TYPES,
  type NotificationEvent,
} from '../notifications/notifications.types';
import { requireActivePharmacy } from '../profiles/profiles.guards';
import {
  logAudit,
  PHARMACY_AUDIT_ACTIONS,
  PHARMACY_RESOURCES_TYPE,
} from './pharmacies.audit';
import {
  toConfirmPickupResponse,
  toPharmacyHistoryItem,
  toPrintWithdrawalResponse,
  toWithdrawalSearchResult,
} from './pharmacies.mappers';
import {
  canConfirmPickup,
  canPrintPlan,
  canReprintPlan,
  isMissionEligibleForWithdrawal,
} from './pharmacies.policies';
import {
  ConfirmPickupResponse,
  PharmacyHistoryQuery,
  PharmacyHistoryResponse,
  PharmacyMetricsResponse,
  PharmacyPaymentsQuery,
  PharmacyPaymentsResponse,
  PrintWithdrawalResponse,
  SearchWithdrawalInput,
  WithdrawalSearchResult,
} from './pharmacies.types';

export interface PharmacyDependencies {
  clock: Clock;
  storage: FileStore;
}

export interface PharmacyAuditContext extends AuditContext {
  requestId: string;
}

function assertPickupNotExpired(
  mission: Pick<MissionRow, 'pickupExpirationDate'>,
  clock: Clock,
): void {
  if (
    Temporal.Instant.compare(
      clockInstant(clock),
      mission.pickupExpirationDate,
    ) > 0
  ) {
    throw new BusinessRuleViolation(
      'La date limite de retrait de ce plan alimentaire est dépassée. Le paiement, les impressions et les réimpressions ne sont plus autorisés.',
      { rule: 'PICKUP_EXPIRED' },
    );
  }
}

async function executePrintWithdrawal(
  tx: AuditDbClient,
  params: {
    mission: MissionRow;
    mealPlan: MealPlanRow;
    paymentId: string;
    pharmacy: PharmacyRow;
    userId: string;
    auditContext: PharmacyAuditContext;
    deps: PharmacyDependencies;
  },
): Promise<PrintWithdrawalResponse> {
  assertPickupNotExpired(params.mission, params.deps.clock);

  const existingPrints = await tx.orm.public.PrintLog.where({
    mealPlanId: params.mealPlan.id,
  })
    .orderBy((print) => print.copyNumber.desc())
    .all();

  const nextCopyNumber =
    existingPrints.length > 0 ? (existingPrints[0]?.copyNumber ?? 0) + 1 : 1;

  const nowIsoDate = new Date(
    params.deps.clock.now().getTime(),
  ).toLocaleDateString('fr-FR');
  const appliedWatermark = `Exemplaire n°${nextCopyNumber} - Officine ${params.pharmacy.name} - Délivré le ${nowIsoDate}`;

  const activeVersion = await tx.orm.public.MealPlanVersion.where({
    mealPlanId: params.mealPlan.id,
    version: params.mealPlan.activeVersionNumber,
  }).first();

  if (!activeVersion) {
    throw new NotFoundError('Version de plan alimentaire introuvable');
  }

  const created = await tx.orm.public.PrintLog.create({
    mealPlanId: params.mealPlan.id,
    paymentId: params.paymentId,
    pharmacyId: params.pharmacy.id,
    printedById: params.userId,
    copyNumber: nextCopyNumber,
    appliedWatermark,
    deliveredToPatient: false,
  });

  await logAudit(
    {
      action: PHARMACY_AUDIT_ACTIONS.PRINT_GENERATED,
      resource: {
        type: PHARMACY_RESOURCES_TYPE.PRINT_LOG,
        id: created.id,
      },
      metadata: {
        pharmacyId: params.pharmacy.id,
        mealPlanId: params.mealPlan.id,
        paymentId: params.paymentId,
        copyNumber: nextCopyNumber,
        appliedWatermark,
      },
    },
    {
      userId: params.userId,
      ipAddress: params.auditContext.ipAddress,
      userAgent: params.auditContext.userAgent,
    },
    tx,
  );

  return toPrintWithdrawalResponse({
    printLog: created as PrintLogRow,
    documentUrl: `${API_VERSION_PREFIX}/pharmacy/withdrawals/${params.mission.id}/prints/${created.id}/document`,
  });
}

/**
 * Recherche un retrait par son code de retrait au comptoir de l'officine.
 */
export async function searchWithdrawal(
  userId: string,
  input: SearchWithdrawalInput,
  auditContext: PharmacyAuditContext,
  deps: PharmacyDependencies,
): Promise<WithdrawalSearchResult> {
  const { pharmacy } = await requireActivePharmacy(userId);

  const mission = await findMissionByWithdrawalCode(
    input.code.trim().toUpperCase(),
  );

  if (!mission) {
    throw new NotFoundError('Code de retrait inconnu ou invalide');
  }

  const mealPlan = await db.orm.public.MealPlan.where({
    missionId: mission.id,
  }).first();

  if (!mealPlan) {
    throw new BusinessRuleViolation(
      "Aucun plan alimentaire n'est rattaché à cette mission",
      { rule: 'MEAL_PLAN_NOT_FOUND' },
    );
  }

  const patient = await db.orm.public.Patient.where({
    id: mission.patientId,
  }).first();

  const nowMs = deps.clock.now().getTime();
  const expirationMs = mission.pickupExpirationDate.epochMilliseconds;
  const isExpired = nowMs > expirationMs;

  const isAvailable =
    isMissionEligibleForWithdrawal(mission) &&
    !isExpired &&
    mealPlan.status !== PlanStatus.REVOKED;

  // NOTE: ici on essaye de dire que si le patient a deja payé, meme s'il ne s'agit  pas de l'officine courant,
  // ou s'il a déjà imprimer dans une autre officine autre que celui ci, on peut appliquer les règles de reprint et s'il a
  // déjà payé dans une autre officine, cela est prise en compte aussi.
  const lastPayment = await db.orm.public.Payment.where({
    missionId: mission.id,
  })
    .orderBy((p) => p.createdAt.desc())
    .first();

  const existingPrints = await db.orm.public.PrintLog.where({
    mealPlanId: mealPlan.id,
  }).all();
  const latestPrint =
    existingPrints
      .filter((printLog) => printLog.pharmacyId === pharmacy.id)
      .toSorted((first, second) => second.copyNumber - first.copyNumber)[0] ??
    null;

  const isReprint = existingPrints.length > 0;
  const breakdown: FeeBreakdown = calculateFees({
    missionFee: mission.fixedFee ?? 0,
    isReprint,
  });

  await logAudit(
    {
      action: PHARMACY_AUDIT_ACTIONS.SEARCH_WITHDRAWAL,
      resource: {
        type: PHARMACY_RESOURCES_TYPE.MISSION,
        id: mission.id,
      },
      metadata: {
        pharmacyId: pharmacy.id,
        withdrawalCode: input.code,
        found: true,
      },
    },
    {
      userId,
      ipAddress: auditContext.ipAddress,
      userAgent: auditContext.userAgent,
    },
  );

  return toWithdrawalSearchResult({
    mission: mission as MissionRow,
    mealPlan: mealPlan as MealPlanRow,
    patientPseudonym: patient ? patient.pseudonym : 'Anonyme',
    isAvailable,
    isExpired,
    amounts: breakdown,
    lastPayment: lastPayment as PaymentRow | null,
    copiesCount: existingPrints.length,
    latestPrint,
  });
}

/**
 * Enregistre le paiement au guichet pour ce retrait de mission.
 */
export async function payWithdrawal(
  missionId: string,
  userId: string,
  input: RecordPaymentInput,
  auditContext: PharmacyAuditContext,
  deps: PharmacyDependencies,
): Promise<PaymentResponse> {
  const { pharmacy } = await requireActivePharmacy(userId);
  const mission = await getMissionForBillingPayment(missionId);
  assertPickupNotExpired(mission, deps.clock);

  return recordCounterPayment(
    missionId,
    pharmacy.id,
    userId,
    input,
    false, // premier paiement normal
    auditContext,
    deps,
  );
}

/**
 * Déclenche l'impression physique et génère l'URL présignée de téléchargement du PDF avec le filigrane.
 */
export async function printWithdrawal(
  missionId: string,
  userId: string,
  auditContext: PharmacyAuditContext,
  deps: PharmacyDependencies,
): Promise<PrintWithdrawalResponse> {
  const { pharmacy } = await requireActivePharmacy(userId);

  const mission = await getMissionForBillingPayment(missionId);
  assertPickupNotExpired(mission, deps.clock);

  const mealPlan = await db.orm.public.MealPlan.where({
    missionId: mission.id,
  }).first();

  if (!mealPlan) {
    throw new NotFoundError('Plan alimentaire');
  }

  if (mealPlan.status === PlanStatus.REVOKED) {
    throw new BusinessRuleViolation('Ce plan alimentaire a été révoqué', {
      rule: 'PLAN_REVOKED',
    });
  }

  // Vérifier qu'un paiement valide existe
  const payment = await db.orm.public.Payment.where({
    missionId: mission.id,
    status: PaymentStatus.PAID,
  })
    .orderBy((p) => p.createdAt.desc())
    .first();

  if (!canPrintPlan(payment)) {
    throw new BusinessRuleViolation(
      'Le paiement préalable est exigé pour procéder à l’impression',
      { rule: 'PAYMENT_REQUIRED' },
    );
  }

  return db.transaction((tx) =>
    executePrintWithdrawal(tx, {
      mission: mission as MissionRow,
      mealPlan: mealPlan as MealPlanRow,
      paymentId: payment!.id,
      pharmacy,
      userId,
      auditContext,
      deps,
    }),
  );
}

export interface PharmacyPrintDocumentStream {
  stream: ReadableStream<Uint8Array>;
  filename: string;
  contentType: string;
  sizeBytes: number;
}

/**
 * Streame le PDF d'un exemplaire imprimé directement via le backend.
 */
export async function getWithdrawalPrintDocumentStream(
  missionId: string,
  printLogId: string,
  userId: string,
  deps: PharmacyDependencies,
): Promise<PharmacyPrintDocumentStream> {
  const { pharmacy } = await requireActivePharmacy(userId);
  const mission = await getMissionForBillingPayment(missionId);
  assertPickupNotExpired(mission, deps.clock);

  const mealPlan = await db.orm.public.MealPlan.where({
    missionId: mission.id,
  }).first();
  if (!mealPlan) {
    throw new NotFoundError('Plan alimentaire');
  }

  const printLog = await db.orm.public.PrintLog.where({
    id: printLogId,
    mealPlanId: mealPlan.id,
    pharmacyId: pharmacy.id,
  }).first();
  if (!printLog) {
    throw new NotFoundError('Tirage d’impression');
  }

  const activeVersion = await db.orm.public.MealPlanVersion.where({
    mealPlanId: mealPlan.id,
    version: mealPlan.activeVersionNumber,
  }).first();
  if (!activeVersion) {
    throw new NotFoundError('Version de plan alimentaire introuvable');
  }

  const sourceStoragePath =
    activeVersion.watermarkedFilePath ?? activeVersion.rawFilePath;

  let fileStream;
  try {
    fileStream = await deps.storage.getFileStream(sourceStoragePath);
  } catch (error) {
    logger.error('Storage error during pharmacy print document download', {
      missionId,
      printLogId,
      pharmacyId: pharmacy.id,
      error: error instanceof Error ? error.message : String(error),
    });
    throw new ExternalServiceError(
      'Storage',
      'Échec de récupération du document à imprimer',
    );
  }

  if (!fileStream) {
    throw new NotFoundError('Document du plan alimentaire');
  }

  return {
    stream: fileStream.stream,
    filename: sanitizeDownloadFilename(
      `${mealPlan.planNumber}-Exemplaire-${printLog.copyNumber}.pdf`,
    ),
    contentType: 'application/pdf',
    sizeBytes: fileStream.sizeBytes,
  };
}

/**
 * Confirme la remise physique du plan alimentaire en main propre au patient.
 */
export async function confirmPickup(
  missionId: string,
  userId: string,
  auditContext: PharmacyAuditContext,
  deps: PharmacyDependencies,
): Promise<ConfirmPickupResponse> {
  const { pharmacy } = await requireActivePharmacy(userId);

  const mission = await getMissionForBillingPayment(missionId);

  const mealPlan = await db.orm.public.MealPlan.where({
    missionId: mission.id,
  }).first();

  if (!mealPlan) {
    throw new NotFoundError('Plan alimentaire');
  }

  // Dernier exemplaire imprimé pour cette officine
  const lastPrint = await db.orm.public.PrintLog.where({
    mealPlanId: mealPlan.id,
    pharmacyId: pharmacy.id,
  })
    .orderBy((p) => p.copyNumber.desc())
    .first();

  if (!lastPrint) {
    throw new BusinessRuleViolation(
      "Aucune impression n'a été effectuée pour ce retrait",
      { rule: 'PRINT_REQUIRED_BEFORE_PICKUP' },
    );
  }

  if (!canConfirmPickup(lastPrint)) {
    return toConfirmPickupResponse({
      missionId: mission.id,
      deliveredToPatient: true,
      deliveredAt: lastPrint.deliveredAt ?? clockInstant(deps.clock),
      copyNumber: lastPrint.copyNumber,
    });
  }

  const nowInstant = clockInstant(deps.clock);

  await db.transaction(async (tx) => {
    await tx.orm.public.PrintLog.where({ id: lastPrint.id }).update({
      deliveredToPatient: true,
      deliveredAt: nowInstant,
    });

    await applyPatientPickupToMission(mission.id, nowInstant, tx);

    await tx.orm.public.MealPlan.where({ id: mealPlan.id }).update({
      status: PlanStatus.DELIVERED,
      firstDeliveredAt: mealPlan.firstDeliveredAt ?? nowInstant,
    });

    await logAudit(
      {
        action: PHARMACY_AUDIT_ACTIONS.PICKUP_CONFIRMED,
        resource: {
          type: PHARMACY_RESOURCES_TYPE.PRINT_LOG,
          id: lastPrint.id,
        },
        metadata: {
          pharmacyId: pharmacy.id,
          missionId: mission.id,
          mealPlanId: mealPlan.id,
          copyNumber: lastPrint.copyNumber,
        },
      },
      {
        userId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent,
      },
      tx,
    );

    const prescriberUserId = mission.prescriber?.userId;
    if (prescriberUserId) {
      const event: NotificationEvent = {
        eventType: NotificationType.PICKUP_CONFIRMED,
        recipientId: prescriberUserId,
        deduplicationEntityId: mission.id,
        targetId: mission.id,
        targetType: NOTIFICATION_TARGET_TYPES.MISSION,
        title: 'Plan retiré',
        body: `Le plan alimentaire de la mission ${mission.missionNumber} a été remis au patient.`,
      };
      await notify(event, tx);
    }
  });

  return toConfirmPickupResponse({
    missionId: mission.id,
    deliveredToPatient: true,
    deliveredAt: nowInstant,
    copyNumber: lastPrint.copyNumber,
  });
}

/**
 * Déclenche une réimpression suite à perte ou duplicata.
 * Enregistre le paiement de réimpression et génère le nouvel exemplaire.
 */
export async function reprintWithdrawal(
  missionId: string,
  userId: string,
  input: RecordPaymentInput,
  auditContext: PharmacyAuditContext,
  deps: PharmacyDependencies,
): Promise<PrintWithdrawalResponse> {
  const { pharmacy } = await requireActivePharmacy(userId);

  return db.transaction(async (tx) => {
    const mission = await getMissionForBillingPayment(missionId, tx);
    assertPickupNotExpired(mission, deps.clock);

    const mealPlan = await tx.orm.public.MealPlan.where({
      missionId: mission.id,
    }).first();

    if (!mealPlan) {
      throw new NotFoundError('Plan alimentaire');
    }

    const existingPrints = await tx.orm.public.PrintLog.where({
      mealPlanId: mealPlan.id,
    }).all();

    if (existingPrints.length === 0) {
      throw new BusinessRuleViolation(
        "Un duplicata n'est possible que si un premier exemplaire a déjà été délivré",
        { rule: 'INITIAL_PRINT_REQUIRED' },
      );
    }

    if (!canReprintPlan(existingPrints)) {
      throw new BusinessRuleViolation(
        'Le dernier exemplaire doit avoir été remis au patient avant une réimpression',
        { rule: 'PREVIOUS_PRINT_NOT_DELIVERED' },
      );
    }

    const payment = await recordCounterPayment(
      missionId,
      pharmacy.id,
      userId,
      input,
      true, // isReprint = true
      auditContext,
      deps,
      undefined,
      tx,
    );

    return executePrintWithdrawal(tx, {
      mission: mission as MissionRow,
      mealPlan: mealPlan as MealPlanRow,
      paymentId: payment.id,
      pharmacy,
      userId,
      auditContext,
      deps,
    });
  });
}

/**
 * Historique des impressions et délivrances de l'officine.
 */
export async function getPharmacyHistory(
  userId: string,
  query: PharmacyHistoryQuery,
): Promise<PharmacyHistoryResponse> {
  const { pharmacy } = await requireActivePharmacy(userId);
  const limit = query.limit ?? 50;
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;

  const ordered = db.orm.public.PrintLog.where({
    pharmacyId: pharmacy.id,
  })
    .orderBy((p) => p.createdAt.desc())
    .orderBy((p) => p.id.desc());

  const [logs, totals] = await Promise.all([
    (cursor
      ? ordered.cursor({ createdAt: cursor.createdAt, id: cursor.id })
      : ordered
    )
      .include('mealPlan', (mealPlan) => mealPlan.include('mission'))
      .include('payment')
      .limit(limit + 1)
      .all(),
    ordered.aggregate((printLog) => ({ total: printLog.count() })),
  ]);

  const pagedLogs = logs.slice(0, limit);
  const last = pagedLogs[pagedLogs.length - 1];

  const items = pagedLogs.map((printLog) => {
    const mealPlan = printLog.mealPlan as
      | (MealPlanRow & {
          mission: MissionRow | null;
        })
      | null;

    if (!mealPlan) {
      throw new NotFoundError('MealPlan');
    }
    if (!mealPlan.mission) {
      throw new NotFoundError('Mission');
    }
    return toPharmacyHistoryItem({
      printLog: printLog as PrintLogRow,
      mealPlan,
      mission: mealPlan.mission,
      payment: (printLog.payment as PaymentRow) ?? null,
    });
  });

  return {
    items,
    nextCursor: logs.length > limit && last ? encodeCursor(last) : null,
    pagination: { limit, total: totals.total },
  };
}

export async function getPharmacyPayments(
  userId: string,
  query: PharmacyPaymentsQuery,
): Promise<PharmacyPaymentsResponse> {
  const { pharmacy } = await requireActivePharmacy(userId);
  return listPharmacyPayments(pharmacy.id, query);
}

export async function getPharmacyMetrics(
  userId: string,
): Promise<PharmacyMetricsResponse> {
  const { pharmacy } = await requireActivePharmacy(userId);
  const [totalCollected, printTotals, deliveredTotals] = await Promise.all([
    getPharmacyPaymentsTotal(pharmacy.id),
    db.orm.public.PrintLog.where({ pharmacyId: pharmacy.id }).aggregate(
      (printLog) => ({ total: printLog.count() }),
    ),
    db.orm.public.PrintLog.where({
      pharmacyId: pharmacy.id,
      deliveredToPatient: true,
    }).aggregate((printLog) => ({ total: printLog.count() })),
  ]);

  return {
    totalCollected,
    printCount: printTotals.total,
    deliveredCount: deliveredTotals.total,
  };
}
