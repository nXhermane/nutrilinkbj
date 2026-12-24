import type {
  DisputeRow,
  PaymentRow,
  RevenueSplitRow,
} from '@nutrilink/database';

import type {
  DisputeResponse,
  PaymentResponse,
  RevenueSplitResponse,
} from './billing.types';

export function toRevenueSplitResponse(
  row: RevenueSplitRow,
): RevenueSplitResponse {
  return {
    id: row.id,
    paymentId: row.paymentId,
    recipientType: row.recipientType,
    recipientId: row.recipientId,
    amount: row.amount,
    status: row.status,
    paidAt: row.paidAt ? row.paidAt.toString() : null,
    transferReference: row.transferReference,
    processedById: row.processedById,
    createdAt: row.createdAt.toString(),
  };
}

export function toPaymentResponse(
  row: PaymentRow,
  splits?: RevenueSplitRow[],
): PaymentResponse {
  return {
    id: row.id,
    missionId: row.missionId,
    pharmacyId: row.pharmacyId,
    totalAmount: row.totalAmount,
    missionFee: row.missionFee,
    printingFee: row.printingFee,
    platformFee: row.platformFee,
    pharmacyFee: row.pharmacyFee,
    status: row.status,
    paymentMethod: row.paymentMethod,
    receiptReference: row.receiptReference,
    isReprint: row.isReprint,
    paidAt: row.paidAt ? row.paidAt.toString() : null,
    createdAt: row.createdAt.toString(),
    splits: splits ? splits.map(toRevenueSplitResponse) : undefined,
  };
}

export function toDisputeResponse(row: DisputeRow): DisputeResponse {
  return {
    id: row.id,
    missionId: row.missionId,
    openedById: row.openedById,
    arbitratedById: row.arbitratedById,
    reason: row.reason,
    description: row.description,
    status: row.status,
    resolutionSummary: row.resolutionSummary,
    hasRefundImpact: row.hasRefundImpact,
    openedAt: row.openedAt.toString(),
    closedAt: row.closedAt ? row.closedAt.toString() : null,
  };
}
