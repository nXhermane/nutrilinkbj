import { beforeEach, describe, expect, it } from 'bun:test';

import { NotificationType, PushStatus } from '@nutrilink/database';

import { db } from '../../lib/db';
import { ConflictError, NotFoundError } from '../../lib/errors';
import { FixedClock } from '../../providers/clock/fixed.provider';
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import {
  buildNotification,
  buildNotificationEvent,
} from '../../test/notifications-builders';
import {
  buildDeduplicationKey,
  findNotificationCursorAfter,
  getNotificationCursorById,
  getLatestNotificationCursor,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notify,
  notifyMany,
  watchNotificationChanges,
} from './notifications.service';
import type { NotificationsDependencies } from './notifications.types';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const FIXE_MS = Date.UTC(2026, 10, 17, 10, 0, 0);
const FIXE = Temporal.Instant.fromEpochMilliseconds(FIXE_MS);

function deps(): NotificationsDependencies {
  return { clock: new FixedClock(FIXE_MS) };
}

describe('notifications.service — clé d idempotence', () => {
  it('construit une clé stable depuis eventType, entityId et recipientId', () => {
    expect(
      buildDeduplicationKey(
        buildNotificationEvent({
          recipientId: 'user-1',
          deduplicationEntityId: 'mission-1',
        }),
      ),
    ).toBe('MISSION_OPENED:mission-1:user-1');
  });
});

describeDatabase('notifications.service — notify (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('crée la ligne avec la clé applicative et le push en attente', async () => {
    const user = await buildUser();
    const event = buildNotificationEvent({
      recipientId: user.id,
      deduplicationEntityId: 'payment-1',
      targetId: 'mission-1',
      targetType: 'mission',
    });

    const result = await notify(event);

    expect(result.recipientId).toBe(user.id);
    expect(result.type).toBe(NotificationType.MISSION_OPENED);
    expect(result.targetId).toBe('mission-1');
    expect(result.targetId).not.toBe(event.deduplicationEntityId);
    expect(result.deduplicationKey).toBe(buildDeduplicationKey(event));
    expect(result.pushStatus).toBe(PushStatus.PENDING);
  });

  it('déduplique par entityId même si la cible de navigation diffère', async () => {
    const user = await buildUser();
    const event = buildNotificationEvent({
      recipientId: user.id,
      deduplicationEntityId: 'payment-1',
      targetId: 'mission-1',
      targetType: 'mission',
    });
    const duplicate = {
      ...event,
      targetId: 'mission-2',
    };
    const key = buildDeduplicationKey(event);

    const first = await notify(event);
    const second = await notify(duplicate);

    expect(second.id).toBe(first.id);
    expect(second.targetId).toBe('mission-1');
    const rows = await db.orm.public.Notification.where({
      deduplicationKey: key,
    }).all();
    expect(rows).toHaveLength(1);
  });
});

describeDatabase('notifications.service — notifyMany (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('ne fait rien pour une liste vide', async () => {
    expect(await notifyMany([])).toBeUndefined();
  });

  it('crée toutes les lignes d un lot nominal', async () => {
    const user = await buildUser();
    const events = [
      buildNotificationEvent({
        recipientId: user.id,
        deduplicationEntityId: 'mission-lot-1',
        targetId: 'mission-1',
        targetType: 'mission',
      }),
      buildNotificationEvent({
        recipientId: user.id,
        deduplicationEntityId: 'mission-lot-2',
        targetId: 'mission-2',
        targetType: 'mission',
      }),
    ];

    await notifyMany(events);

    const rows = await db.orm.public.Notification.where({
      recipientId: user.id,
    }).all();
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.targetId).toSorted()).toEqual([
      'mission-1',
      'mission-2',
    ]);
  });

  it('découpe en lots de 100 au-delà de 100 événements', async () => {
    const user = await buildUser();
    const events = Array.from({ length: 101 }, (_, index) =>
      buildNotificationEvent({
        recipientId: user.id,
        deduplicationEntityId: `mission-lot-${index}`,
      }),
    );

    await notifyMany(events);

    const rows = await db.orm.public.Notification.where({
      recipientId: user.id,
    }).all();
    expect(rows).toHaveLength(101);
  });

  it('lève ConflictError pour un doublon dans un même lot', async () => {
    const user = await buildUser();
    const event = buildNotificationEvent({
      recipientId: user.id,
      deduplicationEntityId: 'mission-doublon-interne',
    });

    const error = await notifyMany([event, event]).catch(
      (cause: unknown) => cause,
    );

    expect(error).toBeInstanceOf(ConflictError);
    const details = (error as ConflictError).details as {
      expected: number;
      created: number;
    };
    expect(details.expected).toBe(2);
    expect(details.created).toBeLessThan(details.expected);
  });

  it('lève ConflictError si une ligne est déjà persistée', async () => {
    const user = await buildUser();
    const persisted = buildNotificationEvent({
      recipientId: user.id,
      deduplicationEntityId: 'mission-deja-persistee',
    });
    await notify(persisted);

    const error = await notifyMany([
      persisted,
      buildNotificationEvent({
        recipientId: user.id,
        deduplicationEntityId: 'mission-nouvelle',
      }),
    ]).catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(ConflictError);
    const details = (error as ConflictError).details as {
      expected: number;
      created: number;
    };
    expect(details.expected).toBe(2);
    expect(details.created).toBeLessThan(details.expected);
  });

  it('annule la transaction appelante quand un lot est en conflit', async () => {
    const user = await buildUser();
    const persisted = buildNotificationEvent({
      recipientId: user.id,
      deduplicationEntityId: 'mission-persistee-avant-tx',
    });
    await notify(persisted);

    await expect(
      db.transaction(async (tx) => {
        await notifyMany(
          [
            persisted,
            buildNotificationEvent({
              recipientId: user.id,
              deduplicationEntityId: 'mission-annulee',
            }),
          ],
          tx,
        );
      }),
    ).rejects.toThrow(ConflictError);

    const rows = await db.orm.public.Notification.where({
      recipientId: user.id,
    }).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.deduplicationKey).toBe(buildDeduplicationKey(persisted));
  });
});

describeDatabase(
  'notifications.service — flux de créations (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('détecte une création après le repère, y compris à date égale avec id stable', async () => {
      const user = await buildUser();
      const createdAt = FIXE;
      await buildNotification({
        id: 'notif_cursor_a',
        recipientId: user.id,
        createdAt,
        deduplicationKey: `MISSION_OPENED:cursor-a:${user.id}`,
      });
      const cursor = await getLatestNotificationCursor(user.id);
      const created = await buildNotification({
        id: 'notif_cursor_b',
        recipientId: user.id,
        createdAt,
        deduplicationKey: `MISSION_OPENED:cursor-b:${user.id}`,
      });

      const detected = await findNotificationCursorAfter(user.id, cursor);

      expect(detected?.id).toBe(created.id);
    });

    it('détecte les notifications créées par notifyMany', async () => {
      const user = await buildUser();
      await buildNotification({ recipientId: user.id });
      const cursor = await getLatestNotificationCursor(user.id);

      await notifyMany([
        buildNotificationEvent({
          recipientId: user.id,
          deduplicationEntityId: 'batch-1',
        }),
        buildNotificationEvent({
          recipientId: user.id,
          deduplicationEntityId: 'batch-2',
        }),
      ]);

      expect(await findNotificationCursorAfter(user.id, cursor)).not.toBeNull();
    });

    it('ne signale pas une insertion dédupliquée déjà persistée', async () => {
      const user = await buildUser();
      const event = buildNotificationEvent({ recipientId: user.id });
      await notify(event);
      const cursor = await getLatestNotificationCursor(user.id);

      await notify(event);

      expect(await findNotificationCursorAfter(user.id, cursor)).toBeNull();
    });

    it('ne signale pas une notification annulée par rollback', async () => {
      const user = await buildUser();
      await buildNotification({ recipientId: user.id });
      const cursor = await getLatestNotificationCursor(user.id);
      const event = buildNotificationEvent({
        recipientId: user.id,
        deduplicationEntityId: 'mission-rollback',
      });

      await expect(
        db.transaction(async (tx) => {
          await notify(event, tx);
          throw new Error('rollback attendu');
        }),
      ).rejects.toThrow('rollback attendu');

      expect(await findNotificationCursorAfter(user.id, cursor)).toBeNull();
    });

    it('ne signale pas les changements de lecture', async () => {
      const user = await buildUser();
      const notification = await buildNotification({ recipientId: user.id });
      await buildNotification({ recipientId: user.id });
      const cursor = await getLatestNotificationCursor(user.id);

      await markNotificationRead(notification.id, user.id, deps());
      await markAllNotificationsRead(user.id, deps());

      expect(await findNotificationCursorAfter(user.id, cursor)).toBeNull();
    });

    it('résout le curseur uniquement pour son destinataire', async () => {
      const user = await buildUser();
      const autre = await buildUser();
      const mienne = await buildNotification({
        recipientId: user.id,
        createdAt: FIXE,
      });
      const notificationAutre = await buildNotification({
        recipientId: autre.id,
        createdAt: FIXE,
      });

      expect(await getNotificationCursorById(user.id, mienne.id)).toEqual({
        id: mienne.id,
        createdAt: mienne.createdAt,
      });
      expect(
        await getNotificationCursorById(user.id, notificationAutre.id),
      ).toBeNull();
    });

    it('reprend le flux et livre chaque notification dans l ordre au destinataire', async () => {
      const user = await buildUser();
      const autre = await buildUser();
      const initiale = await buildNotification({
        recipientId: user.id,
        createdAt: FIXE,
      });
      const cursor = await getNotificationCursorById(user.id, initiale.id);
      const controller = new AbortController();
      const stream = watchNotificationChanges(
        user.id,
        cursor,
        controller.signal,
        {
          pollIntervalMs: 2,
          heartbeatIntervalMs: 1_000,
          maxDurationMs: 1_000,
        },
      );

      try {
        expect((await stream.next()).value).toEqual({ type: 'heartbeat' });
        await buildNotification({
          recipientId: autre.id,
          createdAt: Temporal.Instant.fromEpochMilliseconds(FIXE_MS + 500),
        });
        const premiere = await buildNotification({
          id: 'notif_stream_first',
          recipientId: user.id,
          createdAt: Temporal.Instant.fromEpochMilliseconds(FIXE_MS + 1000),
          title: 'Première notification',
          body: 'Contenu transmis par le flux',
        });
        const seconde = await buildNotification({
          id: 'notif_stream_second',
          recipientId: user.id,
          createdAt: Temporal.Instant.fromEpochMilliseconds(FIXE_MS + 2000),
        });

        expect((await stream.next()).value).toMatchObject({
          type: 'notification.created',
          notification: {
            id: premiere.id,
            title: premiere.title,
            body: premiere.body,
          },
        });
        expect((await stream.next()).value).toMatchObject({
          type: 'notification.created',
          notification: { id: seconde.id },
        });
      } finally {
        controller.abort();
        await stream.next();
      }
    });
  },
);

describeDatabase('notifications.service — lecture (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('liste uniquement les notifications du destinataire', async () => {
    const owner = await buildUser();
    const other = await buildUser();
    const mine = await buildNotification({ recipientId: owner.id });
    await buildNotification({ recipientId: other.id });

    const result = await listNotifications({}, owner.id);

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.id).toBe(mine.id);
    expect(result.items[0]?.createdAt).toBe(mine.createdAt.toString());
    expect(result.items[0]?.readAt).toBeNull();
    expect(result.nextCursor).toBeNull();
  });

  it('filtre sur les notifications non lues', async () => {
    const user = await buildUser();
    await buildNotification({ recipientId: user.id });
    await buildNotification({
      recipientId: user.id,
      type: NotificationType.APPLICATION_ACCEPTED,
      isRead: true,
      readAt: FIXE,
      deduplicationKey: `APPLICATION_ACCEPTED:mission-1:${user.id}`,
    });

    const result = await listNotifications({ unreadOnly: true }, user.id);

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.isRead).toBe(false);
  });

  it('retourne un curseur pour la page suivante', async () => {
    const user = await buildUser();
    await buildNotification({
      recipientId: user.id,
      createdAt: FIXE,
      deduplicationKey: `MISSION_OPENED:mission-ancienne:${user.id}`,
    });
    await buildNotification({
      recipientId: user.id,
      createdAt: Temporal.Instant.fromEpochMilliseconds(FIXE_MS + 1000),
      deduplicationKey: `MISSION_OPENED:mission-recente:${user.id}`,
    });

    const firstPage = await listNotifications({ limit: 1 }, user.id);
    expect(firstPage.items).toHaveLength(1);
    expect(firstPage.nextCursor).not.toBeNull();

    const secondPage = await listNotifications(
      { limit: 1, cursor: firstPage.nextCursor ?? undefined },
      user.id,
    );
    expect(secondPage.items).toHaveLength(1);
    expect(secondPage.items[0]?.id).not.toBe(firstPage.items[0]?.id);
  });
});

describeDatabase(
  'notifications.service — lecture marquée (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('refuse de marquer comme lue une notification d un autre destinataire', async () => {
      const other = await buildUser();
      const notification = await buildNotification({ recipientId: other.id });

      await expect(
        markNotificationRead(notification.id, 'usr_inconnu', deps()),
      ).rejects.toThrow(NotFoundError);
    });

    it('marque comme lue avec l horloge injectée', async () => {
      const user = await buildUser();
      const notification = await buildNotification({ recipientId: user.id });

      const result = await markNotificationRead(
        notification.id,
        user.id,
        deps(),
      );

      expect(result.isRead).toBe(true);
      expect(result.readAt).toBe(FIXE.toString());
    });

    it('marque toutes les non lues et retourne le compte', async () => {
      const user = await buildUser();
      await buildNotification({ recipientId: user.id });
      await buildNotification({
        recipientId: user.id,
        type: NotificationType.APPLICATION_RECEIVED,
        deduplicationKey: `APPLICATION_RECEIVED:mission-2:${user.id}`,
      });
      await buildNotification({
        recipientId: user.id,
        type: NotificationType.APPLICATION_ACCEPTED,
        isRead: true,
        readAt: FIXE,
        deduplicationKey: `APPLICATION_ACCEPTED:mission-3:${user.id}`,
      });

      expect(await markAllNotificationsRead(user.id, deps())).toEqual({
        count: 2,
      });
    });
  },
);
