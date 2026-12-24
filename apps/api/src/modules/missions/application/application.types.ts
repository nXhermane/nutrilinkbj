import { ApplicationStatus } from '@nutrilink/database/enums';
import { t, type UnwrapSchema } from 'elysia';

import {
  QUERIES_LIMIT_DEFAULT,
  QUERIES_LIMIT_MAX,
  QUERIES_LIMIT_MIN,
} from '../../../lib/constants';

export const APPLICATION_COVER_NOTE_MAX_LENGTH = 1000;

export const ApplicationStatusSchema = t.Union([
  t.Literal(ApplicationStatus.SUBMITTED),
  t.Literal(ApplicationStatus.ACCEPTED),
  t.Literal(ApplicationStatus.REJECTED),
  t.Literal(ApplicationStatus.WITHDRAWN),
]);

const ApplicationResponseProperties = {
  id: t.String(),
  missionId: t.String(),
  nutritionistId: t.String(),
  proposedPrice: t.Integer(),
  ratingSnapshot: t.Number(),
  status: ApplicationStatusSchema,
  coverNote: t.Nullable(t.String()),
  createdAt: t.String({ format: 'date-time' }),
  decidedAt: t.Nullable(t.String({ format: 'date-time' })),
};

export const NutritionistApplicationProfileSchema = t.Object({
  firstName: t.String(),
  lastName: t.String(),
  biography: t.Nullable(t.String()),
  totalExecutedMissions: t.Integer(),
  image: t.Nullable(t.String()),
});

export const ApplicationResponseSchema = t.Object(
  ApplicationResponseProperties,
);

export const ApplicationListItemResponseSchema = t.Object({
  ...ApplicationResponseProperties,
  nutritionist: NutritionistApplicationProfileSchema,
});

export const ApplicationListResponseSchema = t.Object({
  items: t.Array(ApplicationListItemResponseSchema),
  nextCursor: t.Nullable(t.String()),
});

export const CreateApplicationSchema = t.Object({
  coverNote: t.Optional(
    t.String({
      minLength: 3,
      maxLength: APPLICATION_COVER_NOTE_MAX_LENGTH,
    }),
  ),
});

export const ListApplicationsQuerySchema = t.Object({
  limit: t.Optional(
    t.Integer({
      minimum: QUERIES_LIMIT_MIN,
      maximum: QUERIES_LIMIT_MAX,
      default: QUERIES_LIMIT_DEFAULT,
    }),
  ),
  cursor: t.Optional(t.String()),
});

export type CreateApplicationInput = UnwrapSchema<
  typeof CreateApplicationSchema
>;
export type ListApplicationsQuery = UnwrapSchema<
  typeof ListApplicationsQuerySchema
>;
export type ApplicationResponse = UnwrapSchema<
  typeof ApplicationResponseSchema
>;
export type NutritionistApplicationProfile = UnwrapSchema<
  typeof NutritionistApplicationProfileSchema
>;
export type ApplicationListItemResponse = UnwrapSchema<
  typeof ApplicationListItemResponseSchema
>;
export type ApplicationListResponse = UnwrapSchema<
  typeof ApplicationListResponseSchema
>;
