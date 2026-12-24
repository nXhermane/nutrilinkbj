import {
  NotificationType,
  type NotificationType as NotificationTypeValue,
} from '@nutrilink/database/enums';
import { t, type UnwrapSchema } from 'elysia';

import type { Clock } from '../../providers/clock/clock.interface';

export interface NotificationsDependencies {
  clock: Clock;
}

export const NOTIFICATIONS_LIMIT_MIN = 1;
export const NOTIFICATIONS_LIMIT_MAX = 100;
export const NOTIFICATIONS_LIMIT_DEFAULT = 20;

const DateTimeSchema = t.String({ format: 'date-time' });

export const NOTIFICATION_TARGET_TYPES = {
  MISSION: 'mission',
  APPLICATION: 'application',
  PLAN: 'plan',
  PAYMENT: 'payment',
} as const;

export const NotificationTypeSchema = t.Union([
  t.Literal(NotificationType.MISSION_OPENED),
  t.Literal(NotificationType.MISSION_CANCELLED),
  t.Literal(NotificationType.MISSION_MESSAGE_RECEIVED),
  t.Literal(NotificationType.APPLICATION_RECEIVED),
  t.Literal(NotificationType.APPLICATION_ACCEPTED),
  t.Literal(NotificationType.APPLICATION_REJECTED),
  t.Literal(NotificationType.REPORT_REQUIRED),
  t.Literal(NotificationType.PLAN_SUBMITTED),
  t.Literal(NotificationType.PLAN_VALIDATED),
  t.Literal(NotificationType.PLAN_REJECTED),
  t.Literal(NotificationType.PLAN_AVAILABLE),
  t.Literal(NotificationType.PLAN_REVOKED),
  t.Literal(NotificationType.PICKUP_CONFIRMED),
  t.Literal(NotificationType.PAYMENT_PROCESSED),
  t.Literal(NotificationType.ACCOUNT_SUSPENDED),
  t.Literal(NotificationType.ACCOUNT_REVOKED),
]);

export const NotificationSchema = t.Object({
  id: t.String(),
  type: NotificationTypeSchema,
  title: t.String(),
  body: t.String(),
  targetId: t.String(),
  targetType: t.String(),
  isRead: t.Boolean(),
  readAt: t.Nullable(DateTimeSchema),
  createdAt: DateTimeSchema,
});

export const NotificationListResponseSchema = t.Object({
  items: t.Array(NotificationSchema),
  nextCursor: t.Nullable(t.String()),
});

export const ListNotificationsQuerySchema = t.Object({
  unreadOnly: t.Optional(t.Boolean()),
  limit: t.Optional(
    t.Integer({
      minimum: NOTIFICATIONS_LIMIT_MIN,
      maximum: NOTIFICATIONS_LIMIT_MAX,
      default: NOTIFICATIONS_LIMIT_DEFAULT,
    }),
  ),
  cursor: t.Optional(t.String()),
});

export const MarkAllReadResponseSchema = t.Object({
  count: t.Integer(),
});

export type NotificationEventType = NotificationTypeValue;
export type NotificationTargetType =
  (typeof NOTIFICATION_TARGET_TYPES)[keyof typeof NOTIFICATION_TARGET_TYPES];

export interface NotificationEvent {
  eventType: NotificationEventType;
  recipientId: string;
  deduplicationEntityId: string;
  targetId: string;
  targetType: NotificationTargetType;
  title: string;
  body: string;
}

export type ListNotificationsQuery = UnwrapSchema<
  typeof ListNotificationsQuerySchema
>;
export type NotificationResponse = UnwrapSchema<typeof NotificationSchema>;
export type NotificationListResponse = UnwrapSchema<
  typeof NotificationListResponseSchema
>;
export type MarkAllReadResponse = UnwrapSchema<
  typeof MarkAllReadResponseSchema
>;
