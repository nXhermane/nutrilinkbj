import { MissionStatus } from '@nutrilink/database/enums';
import { t, type UnwrapSchema } from 'elysia';

import {
  QUERIES_LIMIT_DEFAULT,
  QUERIES_LIMIT_MAX,
  QUERIES_LIMIT_MIN,
  QUERIES_SEARCH_MAX_LENGTH,
} from '../../lib/constants';
import { MissionResponseSchema, MissionTypeSchema } from './missions.types';

export const AdminMissionTargetParamsSchema = t.Object({
  id: t.String({ minLength: 1 }),
});

export const ListAdminMissionsQuerySchema = t.Object({
  search: t.Optional(
    t.String({
      minLength: 1,
      maxLength: QUERIES_SEARCH_MAX_LENGTH,
    }),
  ),
  status: t.Optional(t.Enum(MissionStatus)),
  type: t.Optional(MissionTypeSchema),
  limit: t.Optional(
    t.Integer({
      minimum: QUERIES_LIMIT_MIN,
      maximum: QUERIES_LIMIT_MAX,
      default: QUERIES_LIMIT_DEFAULT,
    }),
  ),
  cursor: t.Optional(t.String()),
});

export type ListAdminMissionsQuery = UnwrapSchema<
  typeof ListAdminMissionsQuerySchema
>;

export const ListAdminMissionsResponseSchema = t.Object({
  missions: t.Array(MissionResponseSchema),
  nextCursor: t.Nullable(t.String()),
  pagination: t.Object({
    limit: t.Number(),
    total: t.Number(),
  }),
});

export type ListAdminMissionsResponse = UnwrapSchema<
  typeof ListAdminMissionsResponseSchema
>;
