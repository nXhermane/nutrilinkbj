import { NotificationType } from '@nutrilink/database/enums';

const NOTIFICATION_DESTINATIONS: Partial<
  Record<NotificationType, 'marketplace' | 'mission'>
> = {
  [NotificationType.MISSION_OPENED]: 'marketplace',
  [NotificationType.MISSION_CANCELLED]: 'marketplace',
  [NotificationType.APPLICATION_RECEIVED]: 'mission',
  [NotificationType.APPLICATION_ACCEPTED]: 'mission',
  [NotificationType.APPLICATION_REJECTED]: 'marketplace',
  [NotificationType.PLAN_SUBMITTED]: 'mission',
  [NotificationType.PLAN_VALIDATED]: 'mission',
  [NotificationType.PLAN_REJECTED]: 'mission',
  [NotificationType.PLAN_REVOKED]: 'mission',
  [NotificationType.PICKUP_CONFIRMED]: 'mission',
  [NotificationType.PAYMENT_PROCESSED]: 'mission',
  [NotificationType.MISSION_MESSAGE_RECEIVED]: 'mission',
};

export function resolveNotificationDestination(
  type: NotificationType,
  targetType: string,
  targetId: string,
): string | null {
  if (targetType !== 'mission' || !targetId.trim()) return null;

  const destination = NOTIFICATION_DESTINATIONS[type];
  if (destination === 'marketplace') return '/nutritionist/marketplace';
  if (destination === 'mission') {
    return `/nutritionist/missions/${encodeURIComponent(targetId)}`;
  }

  return null;
}
