import { t, type UnwrapSchema } from 'elysia';

import {
  QUERIES_LIMIT_DEFAULT,
  QUERIES_LIMIT_MAX,
  QUERIES_LIMIT_MIN,
  QUERIES_SEARCH_MAX_LENGTH,
} from '../../lib/constants';

export interface AuditContext {
  userId?: string | null;
  ipAddress: string;
  userAgent?: string | null;
}

export type AuditScalar = string | number | boolean | null;
/**
 * Politique d'audit par champ :
 *  - "values"    : on journalise l'ancienne et la nouvelle valeur
 *  - "name_only" : on journalise seulement le nom du champ (données personnelles)
 *  - champ absent : modification non auditée (bruit)
 */
export type AuditFieldMode = 'values' | 'name_only';

export type AuditFieldPolicy<T extends object> = Partial<
  Record<keyof T, AuditFieldMode>
>;

export interface AuditEventBase {
  action: string;

  resource: {
    type: string;
    id: string;
  };

  metadata?: Record<string, unknown>;
}

export type UpdateAuditMetadata = {
  changedFields: string[];
  values: Record<string, { from: AuditScalar; to: AuditScalar }>;
};

export const ListAuditLogsQuerySchema = t.Object({
  search: t.Optional(
    t.String({
      minLength: 1,
      maxLength: QUERIES_SEARCH_MAX_LENGTH,
    }),
  ),
  limit: t.Optional(
    t.Integer({
      minimum: QUERIES_LIMIT_MIN,
      maximum: QUERIES_LIMIT_MAX,
      default: QUERIES_LIMIT_DEFAULT,
    }),
  ),
  cursor: t.Optional(t.String()),
});

export const AuditLogAuthorSchema = t.Nullable(
  t.Object({
    id: t.String(),
    email: t.String({ format: 'email' }),
  }),
);

export const AuditLogSummarySchema = t.Object({
  id: t.String(),
  timestamp: t.String({ format: 'date-time' }),
  action: t.String(),
  resource: t.String(),
  resourceId: t.String(),
  author: AuditLogAuthorSchema,
  ipAddress: t.String(),
});

export const ListAuditLogsResponseSchema = t.Object({
  auditLogs: t.Array(AuditLogSummarySchema),
  nextCursor: t.Nullable(t.String()),
  pagination: t.Object({
    limit: t.Number(),
    total: t.Number(),
  }),
});

export type ListAuditLogsQuery = UnwrapSchema<typeof ListAuditLogsQuerySchema>;
export type AuditLogAuthor = UnwrapSchema<typeof AuditLogAuthorSchema>;
export type AuditLogSummary = UnwrapSchema<typeof AuditLogSummarySchema>;
export type ListAuditLogsResponse = UnwrapSchema<
  typeof ListAuditLogsResponseSchema
>;
