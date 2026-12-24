import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';

import { NotificationType, UserRole } from '@nutrilink/database';
import { Elysia } from 'elysia';

import { API_VERSION_PREFIX } from '../../lib/api-version';
import { auth } from '../../lib/auth';
import { db } from '../../lib/db';
import {
  errorPlugin,
  type ErrorResponseBody,
} from '../../plugins/error.plugin';
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import { buildNotification } from '../../test/notifications-builders';
import { notificationsModule } from './notifications.routes';
import type {
  MarkAllReadResponse,
  NotificationListResponse,
  NotificationResponse,
} from './notifications.types';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

let getSessionSpy: ReturnType<typeof spyOn> | null = null;

afterEach(() => {
  getSessionSpy?.mockRestore();
  getSessionSpy = null;
});

function sessionUtilisateur(id: string, role: UserRole): void {
  getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue({
    user: {
      id,
      name: 'Compte de test NutriLink',
      email: `route+${id}@nutrilink.test`,
      emailVerified: true,
      role,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    session: {
      id: 'sess-test',
      userId: id,
      token: 'session-test-factice',
      expiresAt: new Date(Date.now() + 3_600_000),
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  } as never);
}

function construireApp() {
  return new Elysia({ prefix: API_VERSION_PREFIX })
    .use(errorPlugin)
    .use(notificationsModule);
}

function requisition(path: string, init?: RequestInit): Promise<Response> {
  return construireApp().handle(new Request(`http://localhost${path}`, init));
}

function requetePost(path: string): Promise<Response> {
  return requisition(path, { method: 'POST' });
}

const CHEMIN_NOTIFICATIONS = '/api/v1/notifications';
const CHEMIN_NOTIFICATIONS_EVENTS = `${CHEMIN_NOTIFICATIONS}/events`;

describe('notifications.routes — contrôle d’accès (sans BDD)', () => {
  it('401 UNAUTHORIZED sans session sur GET /api/v1/notifications', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await requisition(CHEMIN_NOTIFICATIONS);

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('401 UNAUTHORIZED sans session sur GET /api/v1/notifications/events', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await requisition(CHEMIN_NOTIFICATIONS_EVENTS);

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('401 UNAUTHORIZED sans session sur POST /:id/read', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await requetePost(
      `${CHEMIN_NOTIFICATIONS}/notif_quelconque/read`,
    );

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('401 UNAUTHORIZED sans session sur POST /read-all', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await requetePost(`${CHEMIN_NOTIFICATIONS}/read-all`);

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });
});

describeDatabase('notifications.routes — GET /events (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('200 avec le type SSE et des en-têtes sans cache ni buffering', async () => {
    const user = await buildUser();
    sessionUtilisateur(user.id, UserRole.NUTRITIONIST);

    const res = await requisition(CHEMIN_NOTIFICATIONS_EVENTS);

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(res.headers.get('cache-control')).toContain('no-cache');
    expect(res.headers.get('x-accel-buffering')).toBe('no');
    const reader = res.body?.getReader();
    expect(reader).toBeDefined();

    const firstChunk = await reader?.read();
    expect(new TextDecoder().decode(firstChunk?.value)).toContain(
      'event: heartbeat',
    );
    await reader?.cancel();
  });

  it('reprend après Last-Event-ID et transmet l ID SSE avec la notification complète', async () => {
    const user = await buildUser();
    sessionUtilisateur(user.id, UserRole.NUTRITIONIST);
    const now = Date.now();
    const cursor = await buildNotification({
      recipientId: user.id,
      createdAt: Temporal.Instant.fromEpochMilliseconds(now - 3000),
      deduplicationKey: `MISSION_OPENED:baseline:${user.id}`,
    });
    const lastEvent = await buildNotification({
      recipientId: user.id,
      createdAt: Temporal.Instant.fromEpochMilliseconds(now - 2000),
      deduplicationKey: `MISSION_OPENED:last-event:${user.id}`,
    });

    const res = await requisition(
      `${CHEMIN_NOTIFICATIONS_EVENTS}?after=${cursor.id}`,
      { headers: { 'last-event-id': lastEvent.id } },
    );
    const reader = res.body?.getReader();
    expect(reader).toBeDefined();
    await reader?.read();

    const nextChunk = reader?.read();
    const created = await buildNotification({
      recipientId: user.id,
      title: 'Titre confidentiel de test',
      body: 'Corps confidentiel de test',
      targetId: 'mission-sse-test',
      targetType: 'mission',
      createdAt: Temporal.Instant.fromEpochMilliseconds(now - 1000),
      deduplicationKey: `MISSION_OPENED:sse:${user.id}`,
    });
    const event = await nextChunk;
    const payload = new TextDecoder().decode(event?.value);

    expect(res.status).toBe(200);
    expect(payload).toContain(`id: ${created.id}`);
    expect(payload).toContain('event: notification.created');
    const dataLine = payload
      .split('\n')
      .find((line) => line.startsWith('data: '));
    expect(dataLine).toBeDefined();
    expect(JSON.parse(dataLine?.slice('data: '.length) ?? '{}')).toMatchObject({
      id: created.id,
      type: NotificationType.MISSION_OPENED,
      title: 'Titre confidentiel de test',
      body: 'Corps confidentiel de test',
      targetId: 'mission-sse-test',
      targetType: 'mission',
      isRead: false,
      readAt: null,
    });
    await reader?.cancel();
  }, 10_000);
});

describeDatabase('notifications.routes — GET / (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('200 paginé {items, nextCursor} avec limit puis cursor', async () => {
    const user = await buildUser();
    sessionUtilisateur(user.id, UserRole.NUTRITIONIST);
    const ancienne = await buildNotification({
      recipientId: user.id,
      createdAt: Temporal.Instant.fromEpochMilliseconds(Date.now() - 2000),
      deduplicationKey: `MISSION_OPENED:ancienne:${user.id}`,
    });
    const recente = await buildNotification({
      recipientId: user.id,
      createdAt: Temporal.Instant.fromEpochMilliseconds(Date.now() - 1000),
      deduplicationKey: `MISSION_OPENED:recente:${user.id}`,
    });

    const premier = await requisition(`${CHEMIN_NOTIFICATIONS}?limit=1`);

    expect(premier.status).toBe(200);
    const corpsPremier = (await premier.json()) as NotificationListResponse;
    expect(corpsPremier.items).toHaveLength(1);
    expect(corpsPremier.items[0]?.id).toBe(recente.id);
    expect(typeof corpsPremier.nextCursor).toBe('string');

    const second = await requisition(
      `${CHEMIN_NOTIFICATIONS}?limit=1&cursor=${corpsPremier.nextCursor ?? ''}`,
    );

    expect(second.status).toBe(200);
    const corpsSecond = (await second.json()) as NotificationListResponse;
    expect(corpsSecond.items).toHaveLength(1);
    expect(corpsSecond.items[0]?.id).toBe(ancienne.id);
    expect(corpsSecond.nextCursor).toBeNull();
  });

  it('200 avec filtre unreadOnly : seules les non lues sont renvoyées', async () => {
    const user = await buildUser();
    sessionUtilisateur(user.id, UserRole.NUTRITIONIST);
    await buildNotification({
      recipientId: user.id,
      deduplicationKey: `MISSION_OPENED:non-lue:${user.id}`,
    });
    await buildNotification({
      recipientId: user.id,
      type: NotificationType.APPLICATION_ACCEPTED,
      isRead: true,
      readAt: Temporal.Instant.fromEpochMilliseconds(Date.now()),
      deduplicationKey: `APPLICATION_ACCEPTED:lue:${user.id}`,
    });

    const res = await requisition(`${CHEMIN_NOTIFICATIONS}?unreadOnly=true`);

    expect(res.status).toBe(200);
    const body = (await res.json()) as NotificationListResponse;
    expect(body.items).toHaveLength(1);
    expect(body.items[0]?.isRead).toBe(false);
  });

  it('200 : isolation — aucune notification d’un autre destinataire', async () => {
    const user = await buildUser();
    const autre = await buildUser();
    sessionUtilisateur(user.id, UserRole.NUTRITIONIST);
    const mienne = await buildNotification({ recipientId: user.id });
    await buildNotification({ recipientId: autre.id });

    const res = await requisition(CHEMIN_NOTIFICATIONS);

    expect(res.status).toBe(200);
    const body = (await res.json()) as NotificationListResponse;
    expect(body.items).toHaveLength(1);
    expect(body.items[0]?.id).toBe(mienne.id);
    expect(body.nextCursor).toBeNull();
  });
});

describeDatabase(
  'notifications.routes — POST /:id/read (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('404 NOT_FOUND sur une notification appartenant à un autre utilisateur', async () => {
      const user = await buildUser();
      const autre = await buildUser();
      sessionUtilisateur(user.id, UserRole.NUTRITIONIST);
      const notificationAutre = await buildNotification({
        recipientId: autre.id,
      });

      const res = await requetePost(
        `${CHEMIN_NOTIFICATIONS}/${notificationAutre.id}/read`,
      );

      expect(res.status).toBe(404);
      const body = (await res.json()) as ErrorResponseBody;
      expect(body.error.code).toBe('NOT_FOUND');
    });

    it('200 sur la sienne : isRead true et readAt renseigné', async () => {
      const user = await buildUser();
      sessionUtilisateur(user.id, UserRole.NUTRITIONIST);
      const notification = await buildNotification({ recipientId: user.id });

      const res = await requetePost(
        `${CHEMIN_NOTIFICATIONS}/${notification.id}/read`,
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as NotificationResponse;
      expect(body.id).toBe(notification.id);
      expect(body.isRead).toBe(true);
      expect(body.readAt).toEqual(expect.any(String));

      const rangee = await db.orm.public.Notification.where({
        id: notification.id,
      }).first();
      expect(rangee?.isRead).toBe(true);
      expect(rangee?.readAt).not.toBeNull();
    });
  },
);

describeDatabase(
  'notifications.routes — POST /read-all (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('200 {count} : marque uniquement les non lues de l’acteur', async () => {
      const user = await buildUser();
      const autre = await buildUser();
      sessionUtilisateur(user.id, UserRole.NUTRITIONIST);
      await buildNotification({
        recipientId: user.id,
        deduplicationKey: `MISSION_OPENED:a:${user.id}`,
      });
      await buildNotification({
        recipientId: user.id,
        type: NotificationType.APPLICATION_RECEIVED,
        deduplicationKey: `APPLICATION_RECEIVED:b:${user.id}`,
      });
      await buildNotification({
        recipientId: user.id,
        type: NotificationType.APPLICATION_ACCEPTED,
        isRead: true,
        readAt: Temporal.Instant.fromEpochMilliseconds(Date.now()),
        deduplicationKey: `APPLICATION_ACCEPTED:c:${user.id}`,
      });
      const notificationAutre = await buildNotification({
        recipientId: autre.id,
      });

      const res = await requetePost(`${CHEMIN_NOTIFICATIONS}/read-all`);

      expect(res.status).toBe(200);
      expect((await res.json()) as MarkAllReadResponse).toEqual({ count: 2 });

      const nonLuesActeur = await db.orm.public.Notification.where({
        recipientId: user.id,
        isRead: false,
      }).all();
      expect(nonLuesActeur).toHaveLength(0);

      const apres = await db.orm.public.Notification.where({
        id: notificationAutre.id,
      }).first();
      expect(apres?.isRead).toBe(false);
    });
  },
);
