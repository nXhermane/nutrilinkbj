import { BudgetTier, Gender, ReportStatus } from '@nutrilink/database/enums';
import { t, type UnwrapSchema } from 'elysia';

import {
  QUERIES_LIMIT_DEFAULT,
  QUERIES_LIMIT_MAX,
  QUERIES_LIMIT_MIN,
} from '../../lib/constants';
import type { Clock } from '../../providers/clock/clock.interface';
import type { FileStore } from '../../providers/storage/storage.interface';
import { AuditContext } from '../audit/audit.types';

export const REPORT_THERAPEUTIC_OBJECTIVES_MAX_LENGTH = 2000;
export const REPORT_CLINICAL_OBSERVATIONS_MAX_LENGTH = 20_000;
export const REPORT_CULTURAL_RESTRICTIONS_MAX_LENGTH = 1000;
export const REPORT_TAG_MAX_LENGTH = 100;
export const REPORT_TAG_LIST_MAX_ITEMS = 100;
export const REPORT_ATTACHMENT_FILENAME_MAX_LENGTH = 255;
export const REPORT_ATTACHMENT_MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 Mo

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

const DateTimeSchema = t.String({ format: 'date-time' });

export const GenderSchema = t.Union([
  t.Literal(Gender.MALE),
  t.Literal(Gender.FEMALE),
  t.Literal(Gender.OTHER),
]);

export const BudgetTierSchema = t.Union([
  t.Literal(BudgetTier.VERY_LOW),
  t.Literal(BudgetTier.LOW),
  t.Literal(BudgetTier.MEDIUM),
  t.Literal(BudgetTier.HIGH),
]);

export const ReportStatusSchema = t.Union([
  t.Literal(ReportStatus.DRAFT),
  t.Literal(ReportStatus.SUBMITTED),
  t.Literal(ReportStatus.LOCKED),
]);

const TagArraySchema = t.Array(
  t.String({ minLength: 1, maxLength: REPORT_TAG_MAX_LENGTH }),
  { maxItems: REPORT_TAG_LIST_MAX_ITEMS },
);

export const ReportDraftSchema = t.Object({
  patientId: t.String({ minLength: 1 }),
  patientAge: t.Integer({ minimum: 0, maximum: 130 }),
  patientGender: GenderSchema,
  weightKg: t.Number({ minimum: 1, maximum: 500 }),
  heightCm: t.Integer({ minimum: 30, maximum: 272 }),
  allergiesIntolerances: t.Optional(TagArraySchema),
  associatedPathologies: t.Optional(TagArraySchema),
  dietaryBudgetTier: BudgetTierSchema,
  culturalRestrictions: t.Optional(
    t.String({
      minLength: 1,
      maxLength: REPORT_CULTURAL_RESTRICTIONS_MAX_LENGTH,
    }),
  ),
  therapeuticObjectives: t.String({
    minLength: 1,
    maxLength: REPORT_THERAPEUTIC_OBJECTIVES_MAX_LENGTH,
  }),
  clinicalObservations: t.String({
    minLength: 1,
    maxLength: REPORT_CLINICAL_OBSERVATIONS_MAX_LENGTH,
  }),
  previousPlanIds: t.Optional(TagArraySchema),
});

export const AttachReportSchema = t.Object({
  missionId: t.String({ minLength: 1 }),
});

export const UploadAttachmentSchema = t.Object({
  file: t.File({
    maxSize: REPORT_ATTACHMENT_MAX_SIZE_BYTES,
    error: 'Un fichier valide (10 Mo max) est requis',
  }),
  isAnonymized: t.Optional(t.Union([t.Boolean(), t.String()])),
});

export const ReportAttachmentResponseSchema = t.Object({
  id: t.String(),
  reportId: t.String(),
  fileName: t.String(),
  mimeType: t.String(),
  fileSizeBytes: t.Integer(),
  isAnonymized: t.Boolean(),
  createdAt: DateTimeSchema,
});

/** Vue prescripteur : compte rendu complet, données patient et attachments compris. */
export const ReportResponseSchema = t.Object({
  id: t.String(),
  patientId: t.String(),
  prescriberId: t.String(),
  status: ReportStatusSchema,
  patientAge: t.Integer(),
  patientGender: GenderSchema,
  weightKg: t.Number(),
  heightCm: t.Integer(),
  bmi: t.Number(),
  allergiesIntolerances: t.Array(t.String()),
  associatedPathologies: t.Array(t.String()),
  dietaryBudgetTier: BudgetTierSchema,
  culturalRestrictions: t.Nullable(t.String()),
  therapeuticObjectives: t.String(),
  clinicalObservations: t.String(),
  previousPlanIds: t.Array(t.String()),
  attachments: t.Array(ReportAttachmentResponseSchema),
  lockedAt: t.Nullable(DateTimeSchema),
  createdAt: DateTimeSchema,
  updatedAt: DateTimeSchema,
});

/**
 * Vue exécutant : projection fermée du compte rendu attaché à sa mission.
 * Sans `patientId` (non consultable côté Patient) ni `status` (le rapport visible
 * est toujours verrouillé ; `lockedAt` porte la date d'attachement).
 * Les attachments ne contiennent que les pièces marquées `isAnonymized: true`.
 */
export const ReportBriefResponseSchema = t.Object({
  id: t.String(),
  prescriberId: t.String(),
  patientAge: t.Integer(),
  patientGender: GenderSchema,
  weightKg: t.Number(),
  heightCm: t.Integer(),
  bmi: t.Number(),
  allergiesIntolerances: t.Array(t.String()),
  associatedPathologies: t.Array(t.String()),
  dietaryBudgetTier: BudgetTierSchema,
  culturalRestrictions: t.Nullable(t.String()),
  therapeuticObjectives: t.String(),
  clinicalObservations: t.String(),
  previousPlanIds: t.Array(t.String()),
  attachments: t.Array(ReportAttachmentResponseSchema),
  lockedAt: t.Nullable(DateTimeSchema),
  createdAt: DateTimeSchema,
  updatedAt: DateTimeSchema,
});

export const ReportListResponseSchema = t.Object({
  reports: t.Array(ReportResponseSchema),
  nextCursor: t.Nullable(t.String()),
  pagination: t.Object({
    total: t.Number(),
    limit: t.Number(),
  }),
});

export const ListReportsQuerySchema = t.Object({
  status: t.Optional(ReportStatusSchema),
  patientId: t.Optional(t.String()),
  limit: t.Optional(
    t.Integer({
      minimum: QUERIES_LIMIT_MIN,
      maximum: QUERIES_LIMIT_MAX,
      default: QUERIES_LIMIT_DEFAULT,
    }),
  ),
  cursor: t.Optional(t.String()),
});

export interface ReportsAuditContext extends AuditContext {
  requestId: string;
}

export interface ReportsDependencies {
  clock: Clock;
  storage: FileStore;
}

export type ReportDraftInput = UnwrapSchema<typeof ReportDraftSchema>;
export type AttachReportInput = UnwrapSchema<typeof AttachReportSchema>;
export type UploadAttachmentInput = UnwrapSchema<typeof UploadAttachmentSchema>;
export type ReportAttachmentResponse = UnwrapSchema<
  typeof ReportAttachmentResponseSchema
>;
export type ReportResponse = UnwrapSchema<typeof ReportResponseSchema>;
export type ReportBriefResponse = UnwrapSchema<
  typeof ReportBriefResponseSchema
>;
export type ReportListResponse = UnwrapSchema<typeof ReportListResponseSchema>;
export type ListReportsQuery = UnwrapSchema<typeof ListReportsQuerySchema>;
