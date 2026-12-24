import {
  DisputeReason,
  DisputeStatus,
  MissionStatus,
  PaymentMethod,
  PaymentStatus,
  RecipientType,
  SplitStatus,
  type DisputeRow,
  type PaymentRow,
  type RevenueSplitRow,
} from '@nutrilink/database';

import { db } from '../lib/db';
import { buildUser } from './builders';
import { buildMission } from './missions-builders';
import { buildPharmacy } from './profiles-builders';

const inst = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms);

/**
 * Construit un enregistrement de paiement pour tests.
 */
export type BuildPaymentInput = {
  id?: string;
  missionId?: string;
  pharmacyId?: string;
  totalAmount?: number;
  missionFee?: number;
  printingFee?: number;
  platformFee?: number;
  pharmacyFee?: number;
  status?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  receiptReference?: string | null;
  isReprint?: boolean;
  paidAt?: Temporal.Instant | null;
  createdAt?: Temporal.Instant;
};

export async function buildPayment(
  overrides: BuildPaymentInput = {},
): Promise<PaymentRow> {
  const missionId = overrides.missionId ?? (await buildMission()).id;
  const pharmacyId = overrides.pharmacyId ?? (await buildPharmacy()).id;
  const now = Date.now();

  const result = await db.orm.public.Payment.create({
    id: overrides.id ?? `pay_${crypto.randomUUID()}`,
    missionId,
    pharmacyId,
    totalAmount: overrides.totalAmount ?? 10000,
    missionFee: overrides.missionFee ?? 5000,
    printingFee: overrides.printingFee ?? 2000,
    platformFee: overrides.platformFee ?? 2000,
    pharmacyFee: overrides.pharmacyFee ?? 1000,
    fixedRules: {
      missionFee: 'fixed',
      printingFee: 'fixed',
      platformFee: 'percentage',
    },
    status: overrides.status ?? PaymentStatus.PAID,
    paymentMethod: overrides.paymentMethod ?? PaymentMethod.CASH,
    receiptReference: overrides.receiptReference ?? null,
    isReprint: overrides.isReprint ?? false,
    paidAt: overrides.paidAt ?? inst(now),
    createdAt: overrides.createdAt ?? inst(now),
  });

  return result as PaymentRow;
}

/**
 * Construit une ligne de répartition financière pour tests.
 */
export type BuildRevenueSplitInput = {
  id?: string;
  paymentId?: string;
  recipientType?: RecipientType;
  recipientId?: string | null;
  amount?: number;
  status?: SplitStatus;
  paidAt?: Temporal.Instant | null;
  transferReference?: string | null;
  processedById?: string | null;
  createdAt?: Temporal.Instant;
};

export async function buildRevenueSplit(
  overrides: BuildRevenueSplitInput = {},
): Promise<RevenueSplitRow> {
  const paymentId = overrides.paymentId ?? (await buildPayment()).id;
  const now = Date.now();

  const result = await db.orm.public.RevenueSplit.create({
    id: overrides.id ?? `split_${crypto.randomUUID()}`,
    paymentId,
    recipientType: overrides.recipientType ?? RecipientType.EXECUTOR,
    recipientId: overrides.recipientId ?? (await buildUser()).id,
    amount: overrides.amount ?? 5000,
    status: overrides.status ?? SplitStatus.DUE,
    paidAt: overrides.paidAt ?? null,
    transferReference: overrides.transferReference ?? null,
    processedById: overrides.processedById ?? null,
    createdAt: overrides.createdAt ?? inst(now),
  });

  return result as RevenueSplitRow;
}

/**
 * Construit un litige pour tests.
 */
export type BuildDisputeInput = {
  id?: string;
  missionId?: string;
  openedById?: string;
  arbitratedById?: string | null;
  reason?: DisputeReason;
  description?: string;
  previousMissionStatus?: MissionStatus;
  status?: DisputeStatus;
  resolutionSummary?: string | null;
  hasRefundImpact?: boolean;
  openedAt?: Temporal.Instant;
  closedAt?: Temporal.Instant | null;
};

export async function buildDispute(
  overrides: BuildDisputeInput = {},
): Promise<DisputeRow> {
  const now = Date.now();
  const missionId = overrides.missionId ?? (await buildMission()).id;
  const userId = overrides.openedById ?? (await buildUser()).id;

  const result = await db.orm.public.Dispute.create({
    id: overrides.id ?? `disp_${crypto.randomUUID()}`,
    missionId,
    openedById: userId,
    arbitratedById: overrides.arbitratedById ?? null,
    reason: overrides.reason ?? DisputeReason.QUALITY_ISSUE,
    description: overrides.description ?? 'Description de test du litige',
    previousMissionStatus:
      overrides.previousMissionStatus ?? MissionStatus.AVAILABLE_IN_PHARMACY,
    status: overrides.status ?? DisputeStatus.OPEN,
    resolutionSummary: overrides.resolutionSummary ?? null,
    hasRefundImpact: overrides.hasRefundImpact ?? false,
    openedAt: overrides.openedAt ?? inst(now),
    closedAt: overrides.closedAt ?? null,
  });

  return result as DisputeRow;
}
