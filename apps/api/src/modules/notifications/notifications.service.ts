import { and, or } from '@nutrilink/database';

import { db } from '../../lib/db';
import { ConflictError, NotFoundError } from '../../lib/errors';
import { watchSseEvents } from '../../lib/sse';
import { clockInstant } from '../../utils/clock-instant';
import { decodeCursor, encodeCursor } from '../../utils/cursor';
import {
  toNotificationResponse,
  type NotificationRecord,
} from './notifications.mappers';
import type {
  ListNotificationsQuery,
  NotificationsDependencies,
  NotificationEvent,
  NotificationListResponse,
  NotificationResponse,
  MarkAllReadResponse,
} from './notifications.types';
import { NOTIFICATIONS_LIMIT_DEFAULT } from './notifications.types';

export type NotificationDbClient =
  | typeof db
  | Parameters<Parameters<typeof db.transaction>[0]>[0];

export interface NotificationCreationCursor {
  id: string;
  createdAt: Temporal.Instant;
}

export type NotificationStreamEvent =
  | { type: 'heartbeat' }
  | { type: 'notification.created'; notification: NotificationResponse };

export const NOTIFICATION_SSE_CONFIG = {
  pollIntervalMs: 5_000,
  heartbeatIntervalMs: 15_000,
  maxDurationMs: 240_000,
} as const;

export interface WatchNotificationChangesOptions {
  pollIntervalMs?: number;
  heartbeatIntervalMs?: number;
  maxDurationMs?: number;
  sessionExpiresAt?: number;
}

const NOTIFY_MANY_BATCH_SIZE = 100;
const NOTIFICATION_STREAM_BATCH_SIZE = 100;

function toNotificationCursor(
  row: { id: string; createdAt: Temporal.Instant } | null | undefined,
): NotificationCreationCursor | null {
  return row ? { id: row.id, createdAt: row.createdAt } : null;
}

/** Renvoie le repère le plus récent du destinataire, sans charger le contenu. */
export async function getLatestNotificationCursor(
  recipientId: string,
): Promise<NotificationCreationCursor | null> {
  const row = await db.orm.public.Notification.where({ recipientId })
    .select('id', 'createdAt')
    .orderBy([(n) => n.createdAt.desc(), (n) => n.id.desc()])
    .first();

  return toNotificationCursor(row);
}

/** Résout un curseur uniquement parmi les notifications de son destinataire. */
export async function getNotificationCursorById(
  recipientId: string,
  notificationId: string,
): Promise<NotificationCreationCursor | null> {
  const row = await db.orm.public.Notification.where({
    id: notificationId,
    recipientId,
  })
    .select('id', 'createdAt')
    .first();

  return toNotificationCursor(row);
}

/** Cherche une création après le repère, sans lire les données métier. */
export async function findNotificationCursorAfter(
  recipientId: string,
  cursor: NotificationCreationCursor | null,
): Promise<NotificationCreationCursor | null> {
  const query = db.orm.public.Notification.where((n) =>
    cursor
      ? and(
          n.recipientId.eq(recipientId),
          or(
            n.createdAt.gt(cursor.createdAt),
            and(n.createdAt.eq(cursor.createdAt), n.id.gt(cursor.id)),
          ),
        )
      : n.recipientId.eq(recipientId),
  );
  const row = await query
    .select('id', 'createdAt')
    .orderBy([(n) => n.createdAt.desc(), (n) => n.id.desc()])
    .first();

  return toNotificationCursor(row);
}

async function findNotificationsAfter(
  recipientId: string,
  cursor: NotificationCreationCursor | null,
): Promise<NotificationRecord[]> {
  const query = db.orm.public.Notification.where((n) =>
    cursor
      ? and(
          n.recipientId.eq(recipientId),
          or(
            n.createdAt.gt(cursor.createdAt),
            and(n.createdAt.eq(cursor.createdAt), n.id.gt(cursor.id)),
          ),
        )
      : n.recipientId.eq(recipientId),
  );
  const rows = await query
    .orderBy([(n) => n.createdAt.asc(), (n) => n.id.asc()])
    .limit(NOTIFICATION_STREAM_BATCH_SIZE)
    .all();

  return rows as NotificationRecord[];
}

/** Suit les créations visibles en base pour un seul destinataire authentifié. */
export async function* watchNotificationChanges(
  recipientId: string,
  initialCursor: NotificationCreationCursor | null,
  signal: AbortSignal,
  options: WatchNotificationChangesOptions = {},
): AsyncGenerator<NotificationStreamEvent> {
  let cursor = initialCursor;
  const stream = watchSseEvents(
    async function* () {
      const notifications = await findNotificationsAfter(recipientId, cursor);
      for (const notification of notifications) {
        cursor = { id: notification.id, createdAt: notification.createdAt };
        yield {
          type: 'notification.created' as const,
          notification: toNotificationResponse(notification),
        };
      }
    },
    signal,
    {
      pollIntervalMs:
        options.pollIntervalMs ?? NOTIFICATION_SSE_CONFIG.pollIntervalMs,
      heartbeatIntervalMs:
        options.heartbeatIntervalMs ??
        NOTIFICATION_SSE_CONFIG.heartbeatIntervalMs,
      maxDurationMs:
        options.maxDurationMs ?? NOTIFICATION_SSE_CONFIG.maxDurationMs,
      sessionExpiresAt: options.sessionExpiresAt,
    },
  );

  for await (const event of stream) {
    if (event.type === 'heartbeat') {
      yield event;
    } else {
      yield event.data;
    }
  }
}

/**
 * Construit la clé applicative d'idempotence, utilisée comme cible de conflit à l'insert.
 */
export function buildDeduplicationKey(
  event: Pick<
    NotificationEvent,
    'eventType' | 'deduplicationEntityId' | 'recipientId'
  >,
): string {
  return `${event.eventType}:${event.deduplicationEntityId}:${event.recipientId}`;
}

export async function findExistingNotificationDeduplicationKeys(
  deduplicationKeys: string[],
  tx: NotificationDbClient = db,
): Promise<Set<string>> {
  if (deduplicationKeys.length === 0) return new Set();

  const found = new Set<string>();
  const batchSize = 500;

  for (let index = 0; index < deduplicationKeys.length; index += batchSize) {
    const batch = deduplicationKeys.slice(index, index + batchSize);
    /* eslint-disable-next-line no-await-in-loop -- lots séquentiels limitent la taille de chaque requête SQL */
    const rows = await tx.orm.public.Notification.where((notification) =>
      notification.deduplicationKey.in(batch),
    )
      .select('deduplicationKey')
      .all();

    for (const row of rows) {
      if (row.deduplicationKey) found.add(row.deduplicationKey);
    }
  }

  return found;
}

/**
 * Écrit une notification in-app, au plus une fois par événement et destinataire.
 * Le push n'est pas déclenché ici : `pushStatus` reste `PENDING`.
 */
export async function notify(
  event: NotificationEvent,
  tx?: NotificationDbClient,
): Promise<NotificationRecord> {
  const orm = (tx || db).orm.public;
  const deduplicationKey = buildDeduplicationKey(event);

  const [row] = await orm.Notification.createAll(
    [
      {
        recipientId: event.recipientId,
        type: event.eventType,
        title: event.title,
        body: event.body,
        targetId: event.targetId,
        targetType: event.targetType,
        deduplicationKey,
      },
    ],
    { onConflict: 'skip', conflictOn: ['deduplicationKey'] },
  );

  if (row) return row as NotificationRecord;

  const existing = await orm.Notification.where({ deduplicationKey }).first();
  if (!existing) {
    throw new NotFoundError(
      `Notification introuvable après conflit sur ${deduplicationKey}`,
    );
  }
  return existing as NotificationRecord;
}

/** Écrit plusieurs notifications par lots, sans résultat à retourner. */
export async function notifyMany(
  events: NotificationEvent[],
  tx?: NotificationDbClient,
): Promise<void> {
  if (events.length === 0) return;

  const orm = (tx || db).orm.public;

  for (let index = 0; index < events.length; index += NOTIFY_MANY_BATCH_SIZE) {
    const batch = events.slice(index, index + NOTIFY_MANY_BATCH_SIZE);
    /* eslint-disable-next-line no-await-in-loop -- lots séquentiels voulus : un lot en conflit doit annuler la transaction avant le lot suivant */
    const created = await orm.Notification.createAll(
      batch.map((event) => ({
        recipientId: event.recipientId,
        type: event.eventType,
        title: event.title,
        body: event.body,
        targetId: event.targetId,
        targetType: event.targetType,
        deduplicationKey: buildDeduplicationKey(event),
      })),
      { onConflict: 'skip', conflictOn: ['deduplicationKey'] },
    );

    if (created.length !== batch.length) {
      throw new ConflictError(
        'Notifications du lot non créées : doublon de clé de déduplication',
        { expected: batch.length, created: created.length },
      );
    }
  }
}

/** Liste les notifications du destinataire, avec filtre optionnel non lues. */
export async function listNotifications(
  query: ListNotificationsQuery,
  userId: string,
): Promise<NotificationListResponse> {
  const limit = query.limit ?? NOTIFICATIONS_LIMIT_DEFAULT;
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;

  const owned = db.orm.public.Notification.where((n) =>
    n.recipientId.eq(userId),
  );
  const filtered = query.unreadOnly
    ? owned.where((n) => n.isRead.eq(false))
    : owned;
  const ordered = filtered.orderBy([
    (n) => n.createdAt.desc(),
    (n) => n.id.desc(),
  ]);

  const rows = await (
    cursor
      ? ordered.cursor({ createdAt: cursor.createdAt, id: cursor.id })
      : ordered
  )
    .limit(limit + 1)
    .all();

  const items = rows.slice(0, limit);
  const last = items[items.length - 1];

  return {
    items: items.map((row) => toNotificationResponse(row)),
    nextCursor: rows.length > limit && last ? encodeCursor(last) : null,
  };
}

/** Marque une notification comme lue, uniquement si elle appartient à l'acteur. */
export async function markNotificationRead(
  notificationId: string,
  userId: string,
  deps: NotificationsDependencies,
): Promise<NotificationResponse> {
  const criteria = { id: notificationId, recipientId: userId };
  const row = await db.orm.public.Notification.where(criteria).first();
  if (!row) throw new NotFoundError('Notification');

  const updated = row.isRead
    ? row
    : await db.orm.public.Notification.where(criteria).update({
        isRead: true,
        readAt: clockInstant(deps.clock),
      });

  return toNotificationResponse(updated || row);
}

/** Marque toutes les notifications non lues de l'acteur. */
export async function markAllNotificationsRead(
  userId: string,
  deps: NotificationsDependencies,
): Promise<MarkAllReadResponse> {
  const count = await db.orm.public.Notification.where((n) =>
    and(n.recipientId.eq(userId), n.isRead.eq(false)),
  ).updateAndCount({
    isRead: true,
    readAt: clockInstant(deps.clock),
  });

  return { count };
}
