import { queryOptions } from '@tanstack/react-query';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export const notificationsQueryKeys = {
  all: ['notifications'] as const,
  list: (userId: string) =>
    [...notificationsQueryKeys.all, 'list', userId] as const,
};

export const notificationsQueryOptions = {
  list: (userId: string) =>
    queryOptions({
      queryKey: notificationsQueryKeys.list(userId),
      queryFn: async () =>
        unwrap(await api.notifications.get({ query: { limit: 100 } })),
    }),
};

export async function markNotificationRead(notificationId: string) {
  return unwrap(await api.notifications({ id: notificationId }).read.post());
}

export async function markAllNotificationsRead() {
  return unwrap(await api.notifications['read-all'].post());
}
