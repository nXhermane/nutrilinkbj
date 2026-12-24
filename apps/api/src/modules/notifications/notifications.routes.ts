import { Elysia, sse, t } from 'elysia';

import { authenticate } from '../../middleware/authenticate';
import { providersPlugin } from '../../plugins/providers.plugin';
import {
  getNotificationCursorById,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  watchNotificationChanges,
} from './notifications.service';
import {
  ListNotificationsQuerySchema,
  MarkAllReadResponseSchema,
  NotificationListResponseSchema,
  NotificationSchema,
} from './notifications.types';

export const notificationsModule = new Elysia({
  prefix: '/notifications',
  name: 'notifications',
})
  .use(authenticate)
  .use(providersPlugin())
  .get(
    '/events',
    {
      auth: true,
      query: t.Object({ after: t.Optional(t.String({ minLength: 1 })) }),
    },
    async ({ query, request, session, set, user }) => {
      set.headers['cache-control'] = 'no-cache, no-transform';
      set.headers['x-accel-buffering'] = 'no';

      const cursorId = request.headers.get('last-event-id') || query.after;
      const cursor = cursorId
        ? await getNotificationCursorById(user.id, cursorId)
        : null;

      return (async function* () {
        for await (const event of watchNotificationChanges(
          user.id,
          cursor,
          request.signal,
          { sessionExpiresAt: session.expiresAt.getTime() },
        )) {
          if (event.type === 'heartbeat') {
            yield sse({ event: event.type, data: '' });
          } else {
            yield sse({
              id: event.notification.id,
              event: event.type,
              data: event.notification,
            });
          }
        }
      })();
    },
  )
  .get(
    '/',
    {
      auth: true,
      query: ListNotificationsQuerySchema,
      response: { 200: NotificationListResponseSchema },
    },
    ({ query, user }) => listNotifications(query, user.id),
  )
  .post(
    '/read-all',
    {
      auth: true,
      response: { 200: MarkAllReadResponseSchema },
    },
    ({ user, clock }) => markAllNotificationsRead(user.id, { clock }),
  )
  .post(
    '/:id/read',
    {
      auth: true,
      params: t.Object({ id: t.String({ minLength: 1 }) }),
      response: { 200: NotificationSchema },
    },
    ({ params, user, clock }) =>
      markNotificationRead(params.id, user.id, { clock }),
  );
