import type {
  NotificationListResponse,
  NotificationResponse,
} from '@nutrilink/api/schemas';
import { NotificationType } from '@nutrilink/database/enums';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { QueryKey } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';

import { useSession } from '~/lib/auth-client';
import { env } from '~/lib/env';
import { resolveNotificationDestination } from '~/lib/notification-navigation';
import { appStore$ } from '~/lib/store';

import { marketplaceQueryKeys } from '../nutritionist/marketplace/marketplace.queries';
import { missionsQueryKeys } from '../nutritionist/missions/missions.queries';
import {
  markAllNotificationsRead,
  markNotificationRead,
  notificationsQueryKeys,
  notificationsQueryOptions,
} from '../shell.queries';

const NOTIFICATION_QUERY_KEYS: Partial<
  Record<NotificationType, readonly QueryKey[]>
> = {
  [NotificationType.APPLICATION_ACCEPTED]: [marketplaceQueryKeys.all],
  [NotificationType.APPLICATION_REJECTED]: [marketplaceQueryKeys.all],
  [NotificationType.MISSION_CANCELLED]: [marketplaceQueryKeys.all],
  [NotificationType.MISSION_OPENED]: [marketplaceQueryKeys.all],
  [NotificationType.PLAN_SUBMITTED]: [missionsQueryKeys.all],
  [NotificationType.PLAN_REJECTED]: [missionsQueryKeys.all],
  [NotificationType.PLAN_VALIDATED]: [missionsQueryKeys.all],
  [NotificationType.PLAN_REVOKED]: [missionsQueryKeys.all],
  [NotificationType.MISSION_MESSAGE_RECEIVED]: [missionsQueryKeys.all],
};

export function useNotifications({ listenToEvents = false } = {}) {
  const navigate = useNavigate();
  const { data: session } = useSession();
  const userId = session?.user.id;
  const queryClient = useQueryClient();
  const notifications = useQuery({
    ...notificationsQueryOptions.list(userId ?? ''),
    enabled: Boolean(userId),
  });
  const notificationsDataRef = useRef(notifications.data);

  useEffect(() => {
    notificationsDataRef.current = notifications.data;
  }, [notifications.data]);

  const invalidateNotifications = useCallback(
    () =>
      queryClient.invalidateQueries({ queryKey: notificationsQueryKeys.all }),
    [queryClient],
  );
  const markRead = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: invalidateNotifications,
  });
  const markAllRead = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: invalidateNotifications,
  });

  useEffect(() => {
    if (!listenToEvents || !userId || !notifications.isSuccess) return;

    const latestNotification = notificationsDataRef.current?.items[0];
    const cursorQuery = latestNotification
      ? `?after=${encodeURIComponent(latestNotification.id)}`
      : '';
    const eventSource = new EventSource(
      `${env.API_URL}/api/v1/notifications/events${cursorQuery}`,
      { withCredentials: true },
    );
    const handleNotification = (event: Event) => {
      let payload: unknown;

      try {
        payload = JSON.parse((event as MessageEvent<string>).data);
      } catch {
        void invalidateNotifications();
        return;
      }

      if (
        typeof payload !== 'object' ||
        payload === null ||
        !('id' in payload) ||
        typeof payload.id !== 'string'
      ) {
        void invalidateNotifications();
        return;
      }

      const notification = payload as NotificationResponse;
      const listQueryKey = notificationsQueryKeys.list(userId);
      let inserted = false;
      let missingCache = false;

      queryClient.setQueryData<NotificationListResponse>(
        listQueryKey,
        (current) => {
          if (!current) {
            missingCache = true;
            return current;
          }
          if (current.items.some((item) => item.id === notification.id))
            return current;

          inserted = true;
          return {
            ...current,
            items: [notification, ...current.items]
              .toSorted(
                (left, right) =>
                  Date.parse(right.createdAt) - Date.parse(left.createdAt) ||
                  right.id.localeCompare(left.id),
              )
              .slice(0, 100),
          };
        },
      );

      if (missingCache) void invalidateNotifications();
      if (!inserted && !missingCache) return;

      for (const queryKey of NOTIFICATION_QUERY_KEYS[notification.type] ?? []) {
        void queryClient.invalidateQueries({ queryKey });
      }
    };

    eventSource.addEventListener('notification.created', handleNotification);

    return () => eventSource.close();
  }, [
    invalidateNotifications,
    listenToEvents,
    notifications.isSuccess,
    queryClient,
    userId,
  ]);

  const handleNotificationClick = async (
    notification: NotificationResponse,
  ) => {
    const destination = resolveNotificationDestination(
      notification.type,
      notification.targetType,
      notification.targetId,
    );

    if (!notification.isRead) {
      try {
        await markRead.mutateAsync(notification.id);
      } catch {
        return;
      }
    }

    appStore$.ui.notificationsOpen.set(false);
    if (destination) navigate(destination);
  };

  const items = notifications.data?.items ?? [];

  return {
    notifications,
    items,
    unreadCount: items.filter((notification) => !notification.isRead).length,
    markRead,
    markAllRead,
    handleNotificationClick,
    invalidateNotifications,
  };
}
