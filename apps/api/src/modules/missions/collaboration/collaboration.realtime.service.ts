import { and, not, or } from '@nutrilink/database';

import { db } from '../../../lib/db';
import { watchSseEvents } from '../../../lib/sse';
import type { Clock } from '../../../providers/clock/clock.interface';
import { clockInstant } from '../../../utils/clock-instant';
import { requireNutritionistProfile } from '../../profiles/profiles.guards';
import { requireMission } from '../missions.internal';
import type { MessageReadResponse } from './collaboration.types';

interface MessageStreamPosition {
  id: string;
  at: Temporal.Instant;
}

interface MessageStreamCursor {
  created: MessageStreamPosition | null;
  read: MessageStreamPosition | null;
}

export type MissionMessageStreamChange =
  | {
      type: 'message.created';
      missionId: string;
      messageId: string;
    }
  | {
      type: 'message.read';
      missionId: string;
      messageId: string;
      readAt: string;
    };

export type MissionMessageStreamEvent =
  | { type: 'heartbeat' }
  | {
      type: 'message.created' | 'message.read';
      id: string;
      data: MissionMessageStreamChange;
    };

export const MISSION_MESSAGE_SSE_CONFIG = {
  pollIntervalMs: 5_000,
  heartbeatIntervalMs: 15_000,
  maxDurationMs: 240_000,
} as const;

const MESSAGE_STREAM_BATCH_SIZE = 100;

const serialize = (position: MessageStreamPosition | null) =>
  position ? { id: position.id, at: position.at.toString() } : null;

function encodeMessageStreamCursor(
  missionId: string,
  cursor: MessageStreamCursor,
): string {
  return Buffer.from(
    JSON.stringify({
      missionId,
      created: serialize(cursor.created),
      read: serialize(cursor.read),
    }),
  ).toString('base64url');
}

function decodeMessageStreamCursor(
  missionId: string,
  raw: string,
): MessageStreamCursor | null {
  if (!raw || raw.length > 2_048) return null;

  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString()) as {
      missionId?: unknown;
      created?: { id?: unknown; at?: unknown } | null;
      read?: { id?: unknown; at?: unknown } | null;
    };
    if (parsed.missionId !== missionId) return null;

    const parsePosition = (
      position: typeof parsed.created,
    ): MessageStreamPosition | null => {
      if (position === null) return null;
      if (
        !position ||
        typeof position.id !== 'string' ||
        typeof position.at !== 'string'
      ) {
        throw new Error('Repère SSE invalide');
      }
      return { id: position.id, at: Temporal.Instant.from(position.at) };
    };

    return {
      created: parsePosition(parsed.created),
      read: parsePosition(parsed.read),
    };
  } catch {
    return null;
  }
}

async function getLatestMessageStreamCursor(
  missionId: string,
): Promise<MessageStreamCursor> {
  const [created, read] = await Promise.all([
    db.orm.public.MissionMessage.where({ missionId })
      .select('id', 'createdAt')
      .orderBy([
        (message) => message.createdAt.desc(),
        (message) => message.id.desc(),
      ])
      .first(),
    db.orm.public.MissionMessage.where((message) =>
      and(message.missionId.eq(missionId), not(message.readAt.isNull())),
    )
      .select('id', 'readAt')
      .orderBy([
        (message) => message.readAt.desc(),
        (message) => message.id.desc(),
      ])
      .first(),
  ]);

  return {
    created: created ? { id: created.id, at: created.createdAt } : null,
    read: read?.readAt ? { id: read.id, at: read.readAt } : null,
  };
}

async function findMessagesCreatedAfter(
  missionId: string,
  cursor: MessageStreamPosition | null,
) {
  return db.orm.public.MissionMessage.where((message) =>
    cursor
      ? and(
          message.missionId.eq(missionId),
          or(
            message.createdAt.gt(cursor.at),
            and(message.createdAt.eq(cursor.at), message.id.gt(cursor.id)),
          ),
        )
      : message.missionId.eq(missionId),
  )
    .select('id', 'createdAt')
    .orderBy([
      (message) => message.createdAt.asc(),
      (message) => message.id.asc(),
    ])
    .limit(MESSAGE_STREAM_BATCH_SIZE)
    .all();
}

async function findMessagesReadAfter(
  missionId: string,
  cursor: MessageStreamPosition | null,
) {
  const matchingMessages = db.orm.public.MissionMessage.where((message) =>
    and(message.missionId.eq(missionId), not(message.readAt.isNull())),
  );
  const afterCursor = cursor
    ? matchingMessages.where((message) =>
        or(
          message.readAt.gt(cursor.at),
          and(message.readAt.eq(cursor.at), message.id.gt(cursor.id)),
        ),
      )
    : matchingMessages;

  return afterCursor
    .select('id', 'readAt')
    .orderBy([(message) => message.readAt.asc(), (message) => message.id.asc()])
    .limit(MESSAGE_STREAM_BATCH_SIZE)
    .all();
}

/** Marque comme lus les messages reçus de la mission, de façon idempotente. */
export async function markMissionMessagesRead(
  missionId: string,
  userId: string,
  clock: Clock,
): Promise<MessageReadResponse> {
  const profile = await requireNutritionistProfile(userId);
  await requireMission(missionId, profile.id);

  return db.transaction(async (tx) => {
    const readAt = clockInstant(clock);
    const updated = await tx.orm.public.MissionMessage.where((message) =>
      and(
        message.missionId.eq(missionId),
        not(message.senderId.eq(userId)),
        message.isRead.eq(false),
      ),
    )
      .select('id')
      .updateAll({
        isRead: true,
        readAt: readAt,
      });

    if (updated.length === 0) {
      return { messageIds: [], readAt: null };
    }

    const messageIds = updated.map((row) => row.id);

    return {
      messageIds,
      readAt: messageIds.length > 0 ? readAt.toString() : null,
    };
  });
}

/** Suit les créations et premières lectures sans partager l’accès aux données du domaine. */
export async function watchMissionMessageChanges(
  missionId: string,
  userId: string,
  signal: AbortSignal,
  sessionExpiresAt: number,
  lastEventId?: string,
): Promise<AsyncGenerator<MissionMessageStreamEvent>> {
  const profile = await requireNutritionistProfile(userId);
  await requireMission(missionId, profile.id);

  const cursor = lastEventId
    ? (decodeMessageStreamCursor(missionId, lastEventId) ??
      (await getLatestMessageStreamCursor(missionId)))
    : await getLatestMessageStreamCursor(missionId);

  const stream = watchSseEvents(
    async function* () {
      const [created, read] = await Promise.all([
        findMessagesCreatedAfter(missionId, cursor.created),
        findMessagesReadAfter(missionId, cursor.read),
      ]);
      const changes = [
        ...created.map((message) => ({
          kind: 'created' as const,
          id: message.id,
          at: message.createdAt,
        })),
        ...read.flatMap((message) =>
          message.readAt
            ? [
                {
                  kind: 'read' as const,
                  id: message.id,
                  at: message.readAt,
                },
              ]
            : [],
        ),
      ].toSorted(
        (left, right) =>
          Temporal.Instant.compare(left.at, right.at) ||
          left.kind.localeCompare(right.kind) ||
          left.id.localeCompare(right.id),
      );

      for (const change of changes) {
        const position = { id: change.id, at: change.at };
        if (change.kind === 'created') cursor.created = position;
        else cursor.read = position;

        const data: MissionMessageStreamChange =
          change.kind === 'created'
            ? { type: 'message.created', missionId, messageId: change.id }
            : {
                type: 'message.read',
                missionId,
                messageId: change.id,
                readAt: change.at.toString(),
              };

        yield {
          type: data.type,
          id: encodeMessageStreamCursor(missionId, cursor),
          data,
        };
      }
    },
    signal,
    { ...MISSION_MESSAGE_SSE_CONFIG, sessionExpiresAt },
  );

  return (async function* () {
    for await (const event of stream) {
      if (event.type === 'heartbeat') yield event;
      else yield event.data;
    }
  })();
}
