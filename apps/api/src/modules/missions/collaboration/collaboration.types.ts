import { ReviewStatus } from '@nutrilink/database/enums';
import { t, type UnwrapSchema } from 'elysia';

import {
  QUERIES_LIMIT_DEFAULT,
  QUERIES_LIMIT_MAX,
  QUERIES_LIMIT_MIN,
} from '../../../lib/constants';

export const MISSION_MESSAGE_MAX_LENGTH = 2000;
export const REVIEW_COMMENT_MAX_LENGTH = 1000;
export const RATING_MIN = 1;
export const RATING_MAX = 5;
const DateTimeSchema = t.String({ format: 'date-time' });

/** Message fermé prescripteur ↔ exécutant, rattaché à la mission. */
export const CreateMessageSchema = t.Object({
  content: t.String({
    minLength: 1,
    maxLength: MISSION_MESSAGE_MAX_LENGTH,
  }),
});

export const MessageResponseSchema = t.Object({
  id: t.String(),
  missionId: t.String(),
  senderId: t.String(),
  content: t.String(),
  isRead: t.Boolean(),
  readAt: t.Nullable(DateTimeSchema),
  createdAt: DateTimeSchema,
});

export const MessageListResponseSchema = t.Object({
  messages: t.Array(MessageResponseSchema),
  nextCursor: t.Nullable(t.String()),
  pagination: t.Object({
    total: t.Number(),
    limit: t.Number(),
  }),
});

export const MessageReadResponseSchema = t.Object({
  messageIds: t.Array(t.String()),
  readAt: t.Nullable(DateTimeSchema),
});

export const ListMessagesQuerySchema = t.Object({
  limit: t.Optional(
    t.Integer({
      minimum: QUERIES_LIMIT_MIN,
      maximum: QUERIES_LIMIT_MAX,
      default: QUERIES_LIMIT_DEFAULT,
    }),
  ),
  cursor: t.Optional(t.String()),
});

const RatingValueSchema = t.Integer({
  minimum: RATING_MIN,
  maximum: RATING_MAX,
});

/** Cinq notes entières de 1 à 5. */
export const CreateRatingSchema = t.Object({
  overallRating: RatingValueSchema, // ne serait t'il pas plus judicieux d'implémenter le calcule du overallrating coté backend en computant ces cinqs critères
  accuracyRating: RatingValueSchema,
  budgetComplianceRating: RatingValueSchema,
  clarityRating: RatingValueSchema,
  deadlineRating: RatingValueSchema,
  comment: t.Optional(
    t.String({ minLength: 1, maxLength: REVIEW_COMMENT_MAX_LENGTH }),
  ),
});

/** Une seule évaluation par mission ; `status` est posé par le serveur (`PUBLISHED`). */
export const ReviewResponseSchema = t.Object({
  id: t.String(),
  missionId: t.String(),
  prescriberId: t.String(),
  executorId: t.String(),
  overallRating: RatingValueSchema,
  accuracyRating: RatingValueSchema,
  budgetComplianceRating: RatingValueSchema,
  clarityRating: RatingValueSchema,
  deadlineRating: RatingValueSchema,
  comment: t.Nullable(t.String()),
  status: t.Enum(ReviewStatus),
  createdAt: DateTimeSchema,
});

export type CreateMessageInput = UnwrapSchema<typeof CreateMessageSchema>;
export type MessageResponse = UnwrapSchema<typeof MessageResponseSchema>;
export type MessageListResponse = UnwrapSchema<
  typeof MessageListResponseSchema
>;
export type MessageReadResponse = UnwrapSchema<
  typeof MessageReadResponseSchema
>;
export type ListMessagesQuery = UnwrapSchema<typeof ListMessagesQuerySchema>;
export type CreateRatingInput = UnwrapSchema<typeof CreateRatingSchema>;
export type ReviewResponse = UnwrapSchema<typeof ReviewResponseSchema>;
