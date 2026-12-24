import { t, type UnwrapSchema } from 'elysia';

import {
  PaymentMethodSchema,
  PaymentResponseSchema,
  PaymentStatusSchema,
} from '../billing/billing.types';

export const SearchWithdrawalSchema = t.Object({
  code: t.String({
    minLength: 4,
    maxLength: 32,
    error: 'Code de retrait invalide',
  }),
});

export const WithdrawalSearchResultSchema = t.Object({
  missionId: t.String(),
  missionNumber: t.String(),
  planNumber: t.String(),
  patientPseudonym: t.String(),
  status: t.String(),
  isAvailable: t.Boolean(),
  pickupExpirationDate: t.String({ format: 'date-time' }),
  isExpired: t.Boolean(),
  hasActivePayment: t.Boolean(),
  amounts: t.Object({
    missionFee: t.Integer(),
    printingFee: t.Integer(),
    platformFee: t.Integer(),
    pharmacyFee: t.Integer(),
    totalAmount: t.Integer(),
  }),
  lastPayment: t.Nullable(PaymentResponseSchema),
  copiesCount: t.Integer(),
  latestPrint: t.Nullable(
    t.Object({
      printLogId: t.String(),
      copyNumber: t.Integer(),
      documentUrl: t.String(),
      deliveredToPatient: t.Boolean(),
      deliveredAt: t.Nullable(t.String({ format: 'date-time' })),
    }),
  ),
});

export const PrintWithdrawalResponseSchema = t.Object({
  printLogId: t.String(),
  copyNumber: t.Integer(),
  appliedWatermark: t.String(),
  documentUrl: t.String(),
  printedAt: t.String({ format: 'date-time' }),
});

export const ConfirmPickupResponseSchema = t.Object({
  missionId: t.String(),
  deliveredToPatient: t.Boolean(),
  deliveredAt: t.String({ format: 'date-time' }),
  copyNumber: t.Integer(),
});

export const PharmacyHistoryQuerySchema = t.Object({
  limit: t.Optional(t.Integer({ minimum: 1, maximum: 100 })),
  cursor: t.Optional(t.String()),
});

export const PharmacyHistoryItemSchema = t.Object({
  id: t.String(),
  mealPlanId: t.String(),
  planNumber: t.String(),
  missionId: t.String(),
  missionNumber: t.String(),
  copyNumber: t.Integer(),
  appliedWatermark: t.String(),
  deliveredToPatient: t.Boolean(),
  deliveredAt: t.Nullable(t.String({ format: 'date-time' })),
  createdAt: t.String({ format: 'date-time' }),
  payment: t.Nullable(PaymentResponseSchema),
});

export const PharmacyHistoryResponseSchema = t.Object({
  items: t.Array(PharmacyHistoryItemSchema),
  nextCursor: t.Nullable(t.String()),
  pagination: t.Object({
    limit: t.Number(),
    total: t.Number(),
  }),
});

export const PharmacyPaymentsQuerySchema = PharmacyHistoryQuerySchema; // intentional alias: same pagination params

export const PharmacyPaymentHistoryItemSchema = t.Object({
  id: t.String(),
  missionId: t.String(),
  missionNumber: t.String(),
  totalAmount: t.Integer(),
  paymentMethod: PaymentMethodSchema,
  status: PaymentStatusSchema,
  receiptReference: t.Nullable(t.String()),
  isReprint: t.Boolean(),
  paidAt: t.Nullable(t.String({ format: 'date-time' })),
  createdAt: t.String({ format: 'date-time' }),
});

export const PharmacyPaymentsResponseSchema = t.Object({
  items: t.Array(PharmacyPaymentHistoryItemSchema),
  nextCursor: t.Nullable(t.String()),
  pagination: t.Object({
    limit: t.Number(),
    total: t.Number(),
  }),
});

export const PharmacyMetricsResponseSchema = t.Object({
  totalCollected: t.Integer(),
  printCount: t.Integer(),
  deliveredCount: t.Integer(),
});

export type SearchWithdrawalInput = UnwrapSchema<typeof SearchWithdrawalSchema>;
export type WithdrawalSearchResult = UnwrapSchema<
  typeof WithdrawalSearchResultSchema
>;
export type PrintWithdrawalResponse = UnwrapSchema<
  typeof PrintWithdrawalResponseSchema
>;
export type ConfirmPickupResponse = UnwrapSchema<
  typeof ConfirmPickupResponseSchema
>;
export type PharmacyHistoryQuery = UnwrapSchema<
  typeof PharmacyHistoryQuerySchema
>;
export type PharmacyHistoryItem = UnwrapSchema<
  typeof PharmacyHistoryItemSchema
>;
export type PharmacyHistoryResponse = UnwrapSchema<
  typeof PharmacyHistoryResponseSchema
>;
export type PharmacyPaymentsQuery = PharmacyHistoryQuery;
export type PharmacyPaymentHistoryItem = UnwrapSchema<
  typeof PharmacyPaymentHistoryItemSchema
>;
export type PharmacyPaymentsResponse = UnwrapSchema<
  typeof PharmacyPaymentsResponseSchema
>;
export type PharmacyMetricsResponse = UnwrapSchema<
  typeof PharmacyMetricsResponseSchema
>;
