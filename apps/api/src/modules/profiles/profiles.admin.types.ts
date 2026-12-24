import { PharmacyStatus } from '@nutrilink/database/enums';
import { t, UnwrapSchema } from 'elysia';

import {
  QUERIES_LIMIT_DEFAULT,
  QUERIES_LIMIT_MAX,
  QUERIES_LIMIT_MIN,
  QUERIES_SEARCH_MAX_LENGTH,
} from '../../lib/constants';
import type { Clock } from '../../providers/clock/clock.interface';
import {
  NutritionistProfileResponseSchema,
  PharmacyResponseSchema,
} from './profiles.types';

export const AdminProfileTargetParamsSchema = t.Object({
  id: t.String({ minLength: 1 }),
});

export type ProfileAdminActor = {
  id: string;
  name: string | null;
};

export type ProfileAdminServiceDependencies = {
  clock: Clock;
};

export const ListNutritionistProfilesQuerySchema = t.Object({
  search: t.Optional(
    t.String({
      minLength: 1,
      maxLength: QUERIES_SEARCH_MAX_LENGTH,
    }),
  ),
  isVerified: t.Optional(t.Boolean()),
  limit: t.Optional(
    t.Integer({
      minimum: QUERIES_LIMIT_MIN,
      maximum: QUERIES_LIMIT_MAX,
      default: QUERIES_LIMIT_DEFAULT,
    }),
  ),
  cursor: t.Optional(t.String()),
});

export type ListNutritionistProfilesQuery = UnwrapSchema<
  typeof ListNutritionistProfilesQuerySchema
>;

export const ListNutritionistProfilesResponseSchema = t.Object({
  profiles: t.Array(NutritionistProfileResponseSchema),
  nextCursor: t.Nullable(t.String()),
  pagination: t.Object({
    limit: t.Number(),
    total: t.Number(),
  }),
});

export type ListNutritionistProfilesResponse = UnwrapSchema<
  typeof ListNutritionistProfilesResponseSchema
>;

export const ListPharmaciesQuerySchema = t.Object({
  search: t.Optional(
    t.String({
      minLength: 1,
      maxLength: QUERIES_SEARCH_MAX_LENGTH,
    }),
  ),
  status: t.Optional(t.Enum(PharmacyStatus)),
  limit: t.Optional(
    t.Integer({
      minimum: QUERIES_LIMIT_MIN,
      maximum: QUERIES_LIMIT_MAX,
      default: QUERIES_LIMIT_DEFAULT,
    }),
  ),
  cursor: t.Optional(t.String()),
});

export type ListPharmaciesQuery = UnwrapSchema<
  typeof ListPharmaciesQuerySchema
>;

export const ListPharmaciesResponseSchema = t.Object({
  pharmacies: t.Array(PharmacyResponseSchema),
  nextCursor: t.Nullable(t.String()),
  pagination: t.Object({
    limit: t.Number(),
    total: t.Number(),
  }),
});

export type ListPharmaciesResponse = UnwrapSchema<
  typeof ListPharmaciesResponseSchema
>;
