import { PatientStatus } from '@nutrilink/database/enums';
import { t, type UnwrapSchema } from 'elysia';

import {
  QUERIES_LIMIT_DEFAULT,
  QUERIES_LIMIT_MAX,
  QUERIES_LIMIT_MIN,
  QUERIES_SEARCH_MAX_LENGTH,
} from '../../lib/constants';
import { AuditContext } from '../audit/audit.types';

export const PATIENT_PSEUDONYM_MIN_LENGTH = 3;
export const PATIENT_PSEUDONYM_MAX_LENGTH = 60;

export const PatientResponseSchema = t.Object({
  id: t.String(),
  uniqueNumber: t.String(),
  pseudonym: t.String(),
  referringNutritionistId: t.String(),
  status: t.Union([
    t.Literal(PatientStatus.ACTIVE),
    t.Literal(PatientStatus.ARCHIVED),
  ]),
  consentGiven: t.Boolean(),
  consentRecordedAt: t.Nullable(t.String({ format: 'date-time' })),
  createdAt: t.String({ format: 'date-time' }),
  updatedAt: t.String({ format: 'date-time' }),
});

export const CreatePatientSchema = t.Object({
  pseudonym: t.String({
    minLength: PATIENT_PSEUDONYM_MIN_LENGTH,
    maxLength: PATIENT_PSEUDONYM_MAX_LENGTH,
  }),
  consentGiven: t.Optional(t.Boolean()),
});

export const UpdatePatientSchema = t.Object({
  pseudonym: t.Optional(
    t.String({
      minLength: PATIENT_PSEUDONYM_MIN_LENGTH,
      maxLength: PATIENT_PSEUDONYM_MAX_LENGTH,
    }),
  ),
  consentGiven: t.Optional(t.Boolean()),
});

export const ListPatientsQuerySchema = t.Object({
  search: t.Optional(
    t.String({ minLength: 1, maxLength: QUERIES_SEARCH_MAX_LENGTH }),
  ),
  status: t.Optional(t.Enum(PatientStatus)),
  limit: t.Optional(
    t.Integer({
      minimum: QUERIES_LIMIT_MIN,
      maximum: QUERIES_LIMIT_MAX,
      default: QUERIES_LIMIT_DEFAULT,
    }),
  ),
  cursor: t.Optional(t.String()),
});

export const PatientListResponseSchema = t.Object({
  patients: t.Array(PatientResponseSchema),
  counts: t.Object({
    archived: t.Number(),
    active: t.Number(),
  }),
  nextCursor: t.Nullable(t.String()),
  pagination: t.Object({
    limit: t.Number(),
    total: t.Number(),
  }),
});

export interface PatientAuditContext extends AuditContext {
  requestId: string;
}

export type CreatePatientInput = UnwrapSchema<typeof CreatePatientSchema>;
export type UpdatePatientInput = UnwrapSchema<typeof UpdatePatientSchema>;
export type ListPatientsQuery = UnwrapSchema<typeof ListPatientsQuerySchema>;
export type PatientResponse = UnwrapSchema<typeof PatientResponseSchema>;
export type PatientListResponse = UnwrapSchema<
  typeof PatientListResponseSchema
>;
