import { PlanStatus, PlanVersionStatus } from '@nutrilink/database/enums';
import { t, type UnwrapSchema } from 'elysia';

import {
  QUERIES_LIMIT_DEFAULT,
  QUERIES_LIMIT_MAX,
  QUERIES_LIMIT_MIN,
} from '../../lib/constants';

export const MIN_FILE_SIZE_BYTES = 1024; // 1 Ko
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 Mo

export const UploadMealPlanSchema = t.Object({
  file: t.File({
    type: 'application/pdf',
    maxSize: MAX_FILE_SIZE_BYTES,
    error: 'Un fichier PDF valide de 10 Mo maximum est requis',
  }),
});

export const MealPlanDocumentQuerySchema = t.Object({
  version: t.Optional(
    t.String({
      pattern: '^[1-9][0-9]*$',
      error: 'Le numéro de version doit être un entier positif',
    }),
  ),
});

export const RejectMealPlanSchema = t.Object({
  reason: t.String({ minLength: 5, maxLength: 1000 }),
});

export const RevokeMealPlanSchema = t.Object({
  reason: t.String({ minLength: 5, maxLength: 1000 }),
});

export const MealPlanVersionResponseSchema = t.Object({
  id: t.String(),
  version: t.Integer(),
  hasWatermarkedDocument: t.Boolean(),
  sha256Checksum: t.String(),
  fileSizeBytes: t.Integer(),
  status: t.Enum(PlanVersionStatus),
  rejectionReason: t.Nullable(t.String()),
  uploadedAt: t.String({ format: 'date-time' }),
  approvedAt: t.Nullable(t.String({ format: 'date-time' })),
});

export const MealPlanResponseSchema = t.Object({
  id: t.String(),
  planNumber: t.String(),
  missionId: t.String(),
  status: t.Enum(PlanStatus),
  qrHmacSignature: t.String(),
  activeVersionNumber: t.Integer(),
  availableAt: t.Nullable(t.String({ format: 'date-time' })),
  firstDeliveredAt: t.Nullable(t.String({ format: 'date-time' })),
  createdAt: t.String({ format: 'date-time' }),
  updatedAt: t.String({ format: 'date-time' }),
  mission: t.Object({
    missionNumber: t.String(),
    rating: t.Nullable(t.Integer({ minimum: 1, maximum: 5 })),
  }),
  patient: t.Nullable(
    t.Object({
      pseudonym: t.String(),
    }),
  ),
  activeVersion: t.Nullable(MealPlanVersionResponseSchema),
  versions: t.Array(MealPlanVersionResponseSchema),
});

export const PlanVerificationStatus = {
  AUTHENTIC: 'AUTHENTIC',
  REVOKED: 'REVOKED',
  UNKNOWN: 'UNKNOWN',
} as const;

export const PublicPlanVerificationResponseSchema = t.Object({
  status: t.Enum(PlanVerificationStatus),
  planNumber: t.Optional(t.String()),
  issuedAt: t.Optional(t.String({ format: 'date-time' })),
  deliveredAt: t.Optional(t.Nullable(t.String({ format: 'date-time' }))),
});

export const ListMealPlansQuerySchema = t.Object({
  patientId: t.Optional(t.String()),
  status: t.Optional(t.Enum(PlanStatus)),
  search: t.Optional(t.String()),
  limit: t.Optional(
    t.Integer({
      minimum: QUERIES_LIMIT_MIN,
      maximum: QUERIES_LIMIT_MAX,
      default: QUERIES_LIMIT_DEFAULT,
    }),
  ),
  cursor: t.Optional(t.String()),
});

export const ListMealPlansResponseSchema = t.Object({
  mealPlans: t.Array(MealPlanResponseSchema),
  nextCursor: t.Nullable(t.String()),
  pagination: t.Object({
    limit: t.Number(),
    total: t.Number(),
  }),
});

export type PublicPlanVerificationResponse = UnwrapSchema<
  typeof PublicPlanVerificationResponseSchema
>;
export type UploadMealPlanInput = UnwrapSchema<typeof UploadMealPlanSchema>;
export type MealPlanDocumentQueryInput = UnwrapSchema<
  typeof MealPlanDocumentQuerySchema
>;
export type RejectMealPlanInput = UnwrapSchema<typeof RejectMealPlanSchema>;
export type RevokeMealPlanInput = UnwrapSchema<typeof RevokeMealPlanSchema>;
export type MealPlanVersionResponse = UnwrapSchema<
  typeof MealPlanVersionResponseSchema
>;
export type MealPlanResponse = UnwrapSchema<typeof MealPlanResponseSchema>;
export type ListMealPlansQuery = UnwrapSchema<typeof ListMealPlansQuerySchema>;
export type ListMealPlansResponse = UnwrapSchema<
  typeof ListMealPlansResponseSchema
>;
