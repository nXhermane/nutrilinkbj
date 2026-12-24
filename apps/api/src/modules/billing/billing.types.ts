import {
  DisputeReason,
  DisputeStatus,
  PaymentMethod,
  PaymentStatus,
  RecipientType,
  SplitStatus,
} from '@nutrilink/database/enums';
import { t, type UnwrapSchema } from 'elysia';

export const PaymentMethodSchema = t.Enum(PaymentMethod);
export const PaymentStatusSchema = t.Enum(PaymentStatus);
export const RecipientTypeSchema = t.Enum(RecipientType);
export const SplitStatusSchema = t.Enum(SplitStatus);
export const DisputeReasonSchema = t.Enum(DisputeReason);
export const DisputeStatusSchema = t.Enum(DisputeStatus);

export const RecordPaymentSchema = t.Object({
  paymentMethod: PaymentMethodSchema,
  receiptReference: t.Optional(t.String({ maxLength: 100 })),
});

export const RevenueSplitResponseSchema = t.Object({
  id: t.String(),
  paymentId: t.String(),
  recipientType: RecipientTypeSchema,
  recipientId: t.Nullable(t.String()),
  amount: t.Integer(),
  status: SplitStatusSchema,
  paidAt: t.Nullable(t.String({ format: 'date-time' })),
  transferReference: t.Nullable(t.String()),
  processedById: t.Nullable(t.String()),
  createdAt: t.String({ format: 'date-time' }),
});

export const PaymentResponseSchema = t.Object({
  id: t.String(),
  missionId: t.String(),
  pharmacyId: t.String(),
  totalAmount: t.Integer(),
  missionFee: t.Integer(),
  printingFee: t.Integer(),
  platformFee: t.Integer(),
  pharmacyFee: t.Integer(),
  status: PaymentStatusSchema,
  paymentMethod: PaymentMethodSchema,
  receiptReference: t.Nullable(t.String()),
  isReprint: t.Boolean(),
  paidAt: t.Nullable(t.String({ format: 'date-time' })),
  createdAt: t.String({ format: 'date-time' }),
  splits: t.Optional(t.Array(RevenueSplitResponseSchema)),
});

export const ListDistributionsQuerySchema = t.Object({
  status: t.Optional(SplitStatusSchema),
  recipientType: t.Optional(RecipientTypeSchema),
  recipientId: t.Optional(t.String()),
  limit: t.Optional(t.Integer({ minimum: 1, maximum: 100 })),
  cursor: t.Optional(t.String()),
});

export const MarkDistributionPaidSchema = t.Object({
  transferReference: t.String({ minLength: 2, maxLength: 120 }),
  paidAt: t.Optional(t.String({ format: 'date-time' })),
});

export const ListDistributionsResponseSchema = t.Object({
  revenueSplits: t.Array(RevenueSplitResponseSchema),
  totalDUEAmount: t.Integer(),
  nextCursor: t.Nullable(t.String()),
  pagination: t.Object({
    total: t.Number(),
    limit: t.Number(),
  }),
});

export const OpenDisputeSchema = t.Object({
  reason: DisputeReasonSchema,
  description: t.String({ minLength: 10, maxLength: 2000 }),
});

export const ArbitrateDisputeSchema = t.Object({
  status: DisputeStatusSchema,
  resolutionSummary: t.String({ minLength: 5, maxLength: 2000 }),
  hasRefundImpact: t.Boolean(),
});

export const DisputeResponseSchema = t.Object({
  id: t.String(),
  missionId: t.String(),
  openedById: t.String(),
  arbitratedById: t.Nullable(t.String()),
  reason: DisputeReasonSchema,
  description: t.String(),
  status: DisputeStatusSchema,
  resolutionSummary: t.Nullable(t.String()),
  hasRefundImpact: t.Boolean(),
  openedAt: t.String({ format: 'date-time' }),
  closedAt: t.Nullable(t.String({ format: 'date-time' })),
});

export const ListDisputesQuerySchema = t.Object({
  status: t.Optional(DisputeStatusSchema),
  missionId: t.Optional(t.String()),
  limit: t.Optional(t.Integer({ minimum: 1, maximum: 100 })),
  cursor: t.Optional(t.String()),
});

export const ListDisputesResponseSchema = t.Object({
  disputes: t.Array(DisputeResponseSchema),
  nextCursor: t.Nullable(t.String()),
  pagination: t.Object({
    total: t.Number(),
    limit: t.Number(),
  }),
});

/** Projection minimale d'un encaissement pour les agrégats admin. */
export type PlatformFeePoint = {
  paidAt: Temporal.Instant;
  amount: number;
};

export type RecordPaymentInput = UnwrapSchema<typeof RecordPaymentSchema>;
export type PaymentResponse = UnwrapSchema<typeof PaymentResponseSchema>;
export type RevenueSplitResponse = UnwrapSchema<
  typeof RevenueSplitResponseSchema
>;
export type ListDistributionsQuery = UnwrapSchema<
  typeof ListDistributionsQuerySchema
>;
export type MarkDistributionPaidInput = UnwrapSchema<
  typeof MarkDistributionPaidSchema
>;
export type ListDistributionsResponse = UnwrapSchema<
  typeof ListDistributionsResponseSchema
>;
export type OpenDisputeInput = UnwrapSchema<typeof OpenDisputeSchema>;
export type ArbitrateDisputeInput = UnwrapSchema<typeof ArbitrateDisputeSchema>;
export type DisputeResponse = UnwrapSchema<typeof DisputeResponseSchema>;
export type ListDisputesQuery = UnwrapSchema<typeof ListDisputesQuerySchema>;
export type ListDisputesResponse = UnwrapSchema<
  typeof ListDisputesResponseSchema
>;
