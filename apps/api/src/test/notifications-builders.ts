import { NotificationType, PushStatus } from '@nutrilink/database';

import { db } from '../lib/db';
import type { NotificationEvent } from '../modules/notifications/notifications.types';
import { buildUser } from './builders';

const inst = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms);

export type BuildNotificationInput = {
  id?: string;
  recipientId?: string;
  type?: NotificationType;
  title?: string;
  body?: string;
  targetId?: string;
  targetType?: string;
  isRead?: boolean;
  readAt?: Temporal.Instant | null;
  pushStatus?: PushStatus;
  pushError?: string | null;
  deduplicationKey?: string | null;
  createdAt?: Temporal.Instant;
};

export async function buildNotification(
  overrides: BuildNotificationInput = {},
) {
  const recipientId = overrides.recipientId ?? (await buildUser()).id;
  const type = overrides.type ?? NotificationType.MISSION_OPENED;
  const targetId = overrides.targetId ?? `mission_${crypto.randomUUID()}`;

  return db.orm.public.Notification.create({
    id: overrides.id ?? `notif_${crypto.randomUUID()}`,
    recipientId,
    type,
    title: overrides.title ?? 'Notification de test',
    body: overrides.body ?? 'Corps de la notification de test.',
    targetId,
    targetType: overrides.targetType ?? 'mission',
    isRead: overrides.isRead ?? false,
    readAt: overrides.readAt ?? null,
    pushStatus: overrides.pushStatus ?? PushStatus.PENDING,
    pushError: overrides.pushError ?? null,
    deduplicationKey:
      overrides.deduplicationKey === undefined
        ? `${type}:${targetId}:${recipientId}`
        : overrides.deduplicationKey,
    createdAt: overrides.createdAt ?? inst(Date.now()),
  });
}

export type BuildNotificationEventInput = Partial<NotificationEvent>;

export function buildNotificationEvent(
  overrides: BuildNotificationEventInput = {},
): NotificationEvent {
  return {
    eventType: NotificationType.MISSION_OPENED,
    recipientId: `usr_test_${crypto.randomUUID()}`,
    deduplicationEntityId: 'mission-1',
    targetId: 'target-mission-1',
    targetType: 'mission',
    title: 'Notification de test',
    body: 'Corps de la notification de test.',
    ...overrides,
  };
}
