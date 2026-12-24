import { NotificationRow } from '@nutrilink/database';

import { iso, isoOrNull } from '../../utils/dates';
import { NotificationResponse } from './notifications.types';

export type NotificationRecord = Omit<NotificationRow, 'recipient'>;

export function toNotificationResponse(
  row: NotificationRecord,
): NotificationResponse {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    targetId: row.targetId,
    targetType: row.targetType,
    isRead: row.isRead,
    readAt: isoOrNull(row.readAt),
    createdAt: iso(row.createdAt),
  };
}
