import {
  DisputeReason,
  DisputeStatus,
  PaymentStatus,
  RecipientType,
  SplitStatus,
  type DisputeRow,
  type PaymentRow,
  type RevenueSplitRow,
} from '@nutrilink/database';
import { NotificationType } from '@nutrilink/database/enums';

import { db, DbClient } from '../../lib/db';
import {
  BusinessRuleViolation,
  ConflictError,
  NotFoundError,
} from '../../lib/errors';
import type { Clock } from '../../providers/clock/clock.interface';
import { clockInstant } from '../../utils/clock-instant';
import { decodeCursor, encodeCursor } from '../../utils/cursor';
import { AuditContext } from '../audit/audit.types';
import {
  applyDisputeOpenedToMission,
  getMissionForBillingPayment,
  restoreMissionStatusAfterDispute,
} from '../missions/missions.service';
import { notify } from '../notifications/notifications.service';
import {
  NOTIFICATION_TARGET_TYPES,
  type NotificationEvent,
} from '../notifications/notifications.types';
import { requireNutritionistProfile } from '../profiles/profiles.guards';
import {
  BILLING_AUDIT_ACTIONS,
  BILLING_RESOURCES_TYPE,
  logAudit,
} from './billing.audit';
import {
  toDisputeResponse,
  toPaymentResponse,
  toRevenueSplitResponse,
} from './billing.mappers';
import {
  areAllSplitsPaid,
  canArbitrateDispute,
  canMarkSplitPaid,
  canOpenDispute,
} from './billing.policies';
import { calculateFees, FeeBreakdown, PricingConfig } from './billing.pricing';
import {
  ArbitrateDisputeInput,
  DisputeResponse,
  ListDistributionsQuery,
  ListDistributionsResponse,
  ListDisputesQuery,
  ListDisputesResponse,
  MarkDistributionPaidInput,
  OpenDisputeInput,
  PaymentResponse,
  PlatformFeePoint,
  RecordPaymentInput,
  RevenueSplitResponse,
} from './billing.types';

const DUE_SPLIT_FILTER = { status: SplitStatus.DUE } as const;

const OPEN_DISPUTE_STATUSES = [
  DisputeStatus.OPEN,
  DisputeStatus.UNDER_REVIEW,
] as const;

export interface BillingDependencies {
  clock: Clock;
}

export interface BillingAuditContext extends AuditContext {
  requestId: string;
}

/**
 * Enregistre un paiement d'encaissement au comptoir de l'officine et ventile
 * de façon atomique les lignes de répartition financière (RevenueSplit).
 */
export async function recordCounterPayment(
  missionId: string,
  pharmacyId: string,
  userId: string,
  input: RecordPaymentInput,
  isReprint: boolean,
  auditContext: BillingAuditContext,
  deps: BillingDependencies,
  customPricing?: Partial<PricingConfig>,
  tx?: DbClient,
): Promise<PaymentResponse> {
  const execute = async (client: DbClient): Promise<PaymentResponse> => {
    const mission = await getMissionForBillingPayment(missionId, client);

    if (!isReprint) {
      const existingPayment = await client.orm.public.Payment.where({
        missionId,
        isReprint: false,
      }).first();

      if (existingPayment) {
        if (existingPayment.status === PaymentStatus.PAID) {
          const splits = await client.orm.public.RevenueSplit.where({
            paymentId: existingPayment.id,
          }).all();
          return toPaymentResponse(
            existingPayment as PaymentRow,
            splits as RevenueSplitRow[],
          );
        }
        throw new ConflictError(
          `Un paiement existe déjà pour cette mission avec le statut '${existingPayment.status}'.`,
        );
      }
    }

    const missionFee = mission.fixedFee ?? 0;
    const breakdown: FeeBreakdown = calculateFees({
      missionFee,
      isReprint,
      config: customPricing,
    });

    const nowInstant = clockInstant(deps.clock);

    const payment = await client.orm.public.Payment.create({
      missionId,
      pharmacyId,
      totalAmount: breakdown.totalAmount,
      missionFee: breakdown.missionFee,
      printingFee: breakdown.printingFee,
      platformFee: breakdown.platformFee,
      pharmacyFee: breakdown.pharmacyFee,
      fixedRules: breakdown.fixedRules as PaymentRow['fixedRules'],
      status: PaymentStatus.PAID,
      paymentMethod: input.paymentMethod,
      receiptReference: input.receiptReference ?? null,
      isReprint,
      paidAt: nowInstant,
    });
    const nutritionistUserId =
      mission.executor?.userId ?? mission.prescriber?.userId;

    if (!nutritionistUserId) {
      throw new BusinessRuleViolation(
        `Impossible d'enregistrer le paiement : aucun bénéficiaire (exécutant ou prescripteur) n'est rattaché à la mission '${mission.id}'.`,
        {
          rule: 'PAYMENT_REQUIRES_BENEFICIARY',
          missionId: mission.id,
          missionNumber: mission.missionNumber,
        },
      );
    }
    // Lignes de répartition
    // 1. Part Exécutant / Nutritionniste
    // 2. Part Officine (frais techniques impression + rémunération guichet)
    // 3. Part Plateforme
    const splitsToCreate = [
      {
        paymentId: payment.id,
        recipientType: RecipientType.EXECUTOR,
        recipientId: nutritionistUserId,
        amount: breakdown.missionFee,
        status: SplitStatus.DUE,
      },
      {
        paymentId: payment.id,
        recipientType: RecipientType.PHARMACY,
        recipientId: pharmacyId,
        amount: breakdown.printingFee + breakdown.pharmacyFee,
        status: SplitStatus.DUE,
      },
      {
        paymentId: payment.id,
        recipientType: RecipientType.PLATFORM,
        recipientId: null,
        amount: breakdown.platformFee,
        status: SplitStatus.DUE,
      },
    ];

    const createdSplits =
      await client.orm.public.RevenueSplit.createAll(splitsToCreate);

    await logAudit(
      {
        action: BILLING_AUDIT_ACTIONS.PAYMENT_RECORDED,
        resource: {
          type: BILLING_RESOURCES_TYPE.PAYMENT,
          id: payment.id,
        },
        metadata: {
          missionId,
          pharmacyId,
          totalAmount: breakdown.totalAmount,
          paymentMethod: input.paymentMethod,
          isReprint,
          splitsCount: createdSplits.length,
        },
      },
      {
        userId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent,
      },
      client,
    );

    if (nutritionistUserId) {
      const event: NotificationEvent = {
        eventType: NotificationType.PAYMENT_PROCESSED,
        recipientId: nutritionistUserId,
        deduplicationEntityId: payment.id,
        targetId: missionId,
        targetType: NOTIFICATION_TARGET_TYPES.MISSION,
        title: isReprint
          ? 'Paiement de réimpression enregistré'
          : 'Paiement enregistré',
        body: isReprint
          ? `Le paiement de réimpression de la mission ${mission.missionNumber} a été enregistré.`
          : `Le paiement de la mission ${mission.missionNumber} a été enregistré.`,
      };
      await notify(event, client);
    }

    return toPaymentResponse(
      payment as PaymentRow,
      createdSplits as RevenueSplitRow[],
    );
  };

  return tx
    ? execute(tx)
    : db.transaction((transaction) => execute(transaction));
}

/**
 * Liste administrative des sommes dues et lignes de reversement.
 */
export async function listDistributions(
  query: ListDistributionsQuery,
): Promise<ListDistributionsResponse> {
  const limit = query.limit ?? 50;
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;

  let splitsQuery = db.orm.public.RevenueSplit;

  if (query.status) {
    splitsQuery = splitsQuery.where({
      status: query.status,
    });
  }
  if (query.recipientType) {
    splitsQuery = splitsQuery.where({
      recipientType: query.recipientType,
    });
  }
  if (query.recipientId) {
    splitsQuery = splitsQuery.where({
      recipientId: query.recipientId,
    });
  }

  const ordered = splitsQuery
    .orderBy((s) => s.createdAt.desc())
    .orderBy((s) => s.id.desc());

  const paginatedQuery = cursor
    ? ordered.cursor({ createdAt: cursor.createdAt, id: cursor.id })
    : ordered;

  const [items, totals] = await Promise.all([
    paginatedQuery.limit(limit + 1).all(),
    splitsQuery.aggregate((agg) => ({
      total: agg.count(),
    })),
  ]);

  const pagedItems = items.slice(0, limit);
  const last = pagedItems[pagedItems.length - 1];

  let dueSplitsQuery = db.orm.public.RevenueSplit.where(DUE_SPLIT_FILTER);

  if (query.recipientType) {
    dueSplitsQuery = dueSplitsQuery.where({
      recipientType: query.recipientType,
    });
  }
  if (query.recipientId) {
    dueSplitsQuery = dueSplitsQuery.where({
      recipientId: query.recipientId,
    });
  }

  const dueAmounts = await dueSplitsQuery.select('amount').all();
  const totalDUEAmount = dueAmounts.reduce((acc, curr) => acc + curr.amount, 0);
  return {
    revenueSplits: pagedItems.map((r) =>
      toRevenueSplitResponse(r as RevenueSplitRow),
    ),
    totalDUEAmount,
    nextCursor: items.length > limit && last ? encodeCursor(last) : null,
    pagination: {
      total: totals.total,
      limit,
    },
  };
}

export async function listPlatformFeePaymentsInRange(
  start: Temporal.Instant,
  endExclusive: Temporal.Instant,
): Promise<PlatformFeePoint[]> {
  const rows = await db.orm.public.Payment.where((p) =>
    p.status.in([PaymentStatus.PAID, PaymentStatus.DISTRIBUTED]),
  )
    .where((p) => p.paidAt.gte(start))
    .where((p) => p.paidAt.lt(endExclusive))
    .select('paidAt', 'platformFee')
    .all();

  return rows.flatMap((row) =>
    row.paidAt === null
      ? []
      : [{ paidAt: row.paidAt, amount: row.platformFee }],
  );
}

export async function countDueSplits(): Promise<number> {
  const aggregate = await db.orm.public.RevenueSplit.where(
    DUE_SPLIT_FILTER,
  ).aggregate((s) => ({ total: s.count() }));

  return aggregate.total;
}

/**
 * Marque un reversement comme versé (virement bancaire ou Mobile Money certifié par admin).
 */
export async function markDistributionPaid(
  splitId: string,
  adminUserId: string,
  input: MarkDistributionPaidInput,
  auditContext: BillingAuditContext,
  deps: BillingDependencies,
): Promise<RevenueSplitResponse> {
  const split = await db.orm.public.RevenueSplit.where({ id: splitId }).first();
  if (!split) {
    throw new NotFoundError('Ligne de reversement');
  }

  if (!canMarkSplitPaid(split)) {
    throw new ConflictError('Ce reversement a déjà été réglé');
  }

  const nowInstant = clockInstant(deps.clock);
  const paidAt = input.paidAt
    ? Temporal.Instant.from(input.paidAt)
    : nowInstant;

  const result = await db.transaction(async (tx) => {
    const updatedSplit = await tx.orm.public.RevenueSplit.where({
      id: splitId,
    }).update({
      status: SplitStatus.PAID,
      paidAt,
      transferReference: input.transferReference,
      processedById: adminUserId,
    });

    // Vérifier si tous les splits de ce paiement sont maintenant réglés
    const allSplitsForPayment = await tx.orm.public.RevenueSplit.where({
      paymentId: split.paymentId,
    }).all();

    if (areAllSplitsPaid(allSplitsForPayment)) {
      await tx.orm.public.Payment.where({ id: split.paymentId }).update({
        status: PaymentStatus.DISTRIBUTED,
      });
    }

    await logAudit(
      {
        action: BILLING_AUDIT_ACTIONS.DISTRIBUTION_PAID,
        resource: {
          type: BILLING_RESOURCES_TYPE.REVENUE_SPLIT,
          id: splitId,
        },
        metadata: {
          paymentId: split.paymentId,
          recipientType: split.recipientType,
          recipientId: split.recipientId,
          amount: split.amount,
          transferReference: input.transferReference,
        },
      },
      {
        userId: adminUserId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent,
      },
      tx,
    );

    return updatedSplit;
  });

  return toRevenueSplitResponse(result as RevenueSplitRow);
}

/**
 * Ouvre un litige sur une mission par un participant légitime.
 */
export async function openDispute(
  missionId: string,
  userId: string,
  input: OpenDisputeInput,
  auditContext: BillingAuditContext,
): Promise<DisputeResponse> {
  const profile = await requireNutritionistProfile(
    userId,
    'Profil nutritionniste requis pour ouvrir un litige',
  );

  const mission = await getMissionForBillingPayment(missionId);

  if (!canOpenDispute(mission, profile.id)) {
    throw new BusinessRuleViolation(
      "Impossible d'ouvrir un litige sur cette mission dans son état actuel",
      { rule: 'DISPUTE_NOT_ALLOWED' },
    );
  }

  const existingOpenDispute = await db.orm.public.Dispute.where({
    missionId,
    status: DisputeStatus.OPEN,
  }).first();
  if (existingOpenDispute) {
    throw new ConflictError('Un litige est déjà ouvert sur cette mission');
  }

  const result = await db.transaction(async (tx) => {
    const { previousStatus } = await applyDisputeOpenedToMission(missionId, tx);

    const dispute = await tx.orm.public.Dispute.create({
      missionId,
      openedById: userId,
      reason: input.reason as DisputeReason,
      description: input.description,
      previousMissionStatus: previousStatus,
      status: DisputeStatus.OPEN,
    });

    await tx.orm.public.Payment.where({
      missionId,
      status: PaymentStatus.PAID,
    }).update({
      status: PaymentStatus.DISPUTED,
    });

    await logAudit(
      {
        action: BILLING_AUDIT_ACTIONS.DISPUTE_OPENED,
        resource: {
          type: BILLING_RESOURCES_TYPE.DISPUTE,
          id: dispute.id,
        },
        metadata: {
          missionId,
          openedById: userId,
          reason: input.reason,
        },
      },
      {
        userId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent,
      },
      tx,
    );

    return dispute;
  });

  return toDisputeResponse(result as DisputeRow);
}

/**
 * Arbitre et tranche un litige par un administrateur.
 */
export async function arbitrateDispute(
  disputeId: string,
  adminUserId: string,
  input: ArbitrateDisputeInput,
  auditContext: BillingAuditContext,
  deps: BillingDependencies,
): Promise<DisputeResponse> {
  const dispute = await db.orm.public.Dispute.where({ id: disputeId }).first();
  if (!dispute) {
    throw new NotFoundError('Litige');
  }

  if (!canArbitrateDispute(dispute)) {
    throw new ConflictError('Ce litige a déjà été clôturé');
  }

  const nowInstant = clockInstant(deps.clock);
  const isClosing =
    input.status === DisputeStatus.RESOLVED ||
    input.status === DisputeStatus.DISMISSED;

  const result = await db.transaction(async (tx) => {
    const updated = await tx.orm.public.Dispute.where({ id: disputeId }).update(
      {
        status: input.status,
        resolutionSummary: input.resolutionSummary,
        hasRefundImpact: input.hasRefundImpact,
        arbitratedById: adminUserId,
        closedAt: isClosing ? nowInstant : null,
      },
    );

    if (isClosing) {
      if (input.hasRefundImpact) {
        await tx.orm.public.Payment.where({
          missionId: dispute.missionId,
          status: PaymentStatus.DISPUTED,
        }).update({
          status: PaymentStatus.REFUNDED,
        });
      } else {
        await tx.orm.public.Payment.where({
          missionId: dispute.missionId,
          status: PaymentStatus.DISPUTED,
        }).update({
          status: PaymentStatus.PAID,
        });
      }

      await restoreMissionStatusAfterDispute(
        dispute.missionId,
        dispute.previousMissionStatus,
        tx,
      );
    }

    await logAudit(
      {
        action: BILLING_AUDIT_ACTIONS.DISPUTE_ARBITRATED,
        resource: {
          type: BILLING_RESOURCES_TYPE.DISPUTE,
          id: disputeId,
        },
        metadata: {
          missionId: dispute.missionId,
          status: input.status,
          hasRefundImpact: input.hasRefundImpact,
          resolutionSummary: input.resolutionSummary,
        },
      },
      {
        userId: adminUserId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent,
      },
      tx,
    );

    return updated;
  });

  return toDisputeResponse(result as DisputeRow);
}

/**
 * Liste les litiges pour l'administration.
 */
export async function listDisputes(
  query: ListDisputesQuery,
): Promise<ListDisputesResponse> {
  const limit = query.limit ?? 50;
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;

  let q = db.orm.public.Dispute;

  if (query.status) {
    q = q.where({ status: query.status });
  }
  if (query.missionId) {
    q = q.where({ missionId: query.missionId });
  }

  const ordered = q
    .orderBy((d) => d.openedAt.desc())
    .orderBy((d) => d.id.desc());

  const paginatedQuery = cursor
    ? ordered.cursor({ openedAt: cursor.createdAt, id: cursor.id })
    : ordered;

  const [items, totals] = await Promise.all([
    paginatedQuery.limit(limit + 1).all(),
    ordered.aggregate((agg) => ({
      total: agg.count(),
    })),
  ]);

  const pagedItems = items.slice(0, limit);
  const last = pagedItems[pagedItems.length - 1];

  return {
    disputes: pagedItems.map((d) => toDisputeResponse(d as DisputeRow)),
    nextCursor:
      items.length > limit && last
        ? encodeCursor({ createdAt: last.openedAt, id: last.id })
        : null,
    pagination: { total: totals.total, limit },
  };
}

export async function countOpenDisputes(): Promise<number> {
  const aggregate = await db.orm.public.Dispute.where((d) =>
    d.status.in([...OPEN_DISPUTE_STATUSES]),
  ).aggregate((d) => ({ total: d.count() }));

  return aggregate.total;
}

export async function countUnhandledDisputes(): Promise<number> {
  const aggregate = await db.orm.public.Dispute.where({
    status: DisputeStatus.OPEN,
  }).aggregate((d) => ({ total: d.count() }));

  return aggregate.total;
}

export async function countDisputesOpenedInRange(
  start: Temporal.Instant,
  endExclusive: Temporal.Instant,
): Promise<number> {
  const aggregate = await db.orm.public.Dispute.where((d) =>
    d.openedAt.gte(start),
  )
    .where((d) => d.openedAt.lt(endExclusive))
    .aggregate((d) => ({ total: d.count() }));

  return aggregate.total;
}
