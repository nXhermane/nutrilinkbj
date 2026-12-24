import type { AuditLogRow } from '@nutrilink/database';
import { or } from '@nutrilink/database';

import { QUERIES_LIMIT_DEFAULT } from '../../lib/constants';
import { db } from '../../lib/db';
import { decodeCursor, encodeCursor } from '../../utils/cursor';
import { escapeLike } from '../../utils/sql';
import type {
  AuditContext,
  AuditEventBase,
  ListAuditLogsQuery,
  ListAuditLogsResponse,
} from './audit.types';

export type AuditDbClient =
  | typeof db
  | Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Ligne `AuditLog` créée, sans la relation `user`.
 *
 * Alias explicite pour que la déclaration émise de `logAudit` reste portable.
 */
export type AuditLogRecord = Omit<AuditLogRow, 'user'>;

/**
 * Enregistre une entrée immuable dans le journal d'audit (`AuditLog`).
 */
export async function logAudit<TEvent extends AuditEventBase>(
  event: TEvent,
  context: AuditContext,
  client?: AuditDbClient,
): Promise<AuditLogRecord> {
  return (client || db).orm.public.AuditLog.create({
    userId: context.userId ?? null,
    action: event.action,
    resource: event.resource.type,
    resourceId: event.resource.id,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent ?? null,
    metadata: event.metadata as AuditLogRow['metadata'],
  });
}

export async function listAuditLogs(
  query: ListAuditLogsQuery,
): Promise<ListAuditLogsResponse> {
  const limit = query.limit ?? QUERIES_LIMIT_DEFAULT;
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;

  const filtered = query.search
    ? db.orm.public.AuditLog.where((auditLog) => {
        const search = `%${escapeLike(query.search as string)}%`;
        return or(
          auditLog.resource.ilike(search),
          auditLog.resourceId.ilike(search),
          auditLog.userId.ilike(search),
          auditLog.ipAddress.ilike(search),
          auditLog.action.ilike(search),
        );
      })
    : db.orm.public.AuditLog;
  const ordered = filtered
    .select(
      'id',
      'timestamp',
      'action',
      'resource',
      'resourceId',
      'userId',
      'ipAddress',
    )
    .include('user', (user) => user.select('id', 'email'))
    .orderBy([
      (auditLog) => auditLog.timestamp.desc(),
      (auditLog) => auditLog.id.desc(),
    ]);

  const [rows, totals] = await Promise.all([
    (cursor
      ? ordered.cursor({ timestamp: cursor.createdAt, id: cursor.id })
      : ordered
    )
      .limit(limit + 1)
      .all(),
    filtered.aggregate((auditLog) => ({ total: auditLog.count() })),
  ]);

  const auditLogs = rows.slice(0, limit);
  const last = auditLogs[auditLogs.length - 1];

  return {
    auditLogs: auditLogs.map((auditLog) => ({
      id: auditLog.id,
      timestamp: auditLog.timestamp.toString(),
      action: auditLog.action,
      resource: auditLog.resource,
      resourceId: auditLog.resourceId,
      author: auditLog.user
        ? { id: auditLog.user.id, email: auditLog.user.email }
        : null,
      ipAddress: auditLog.ipAddress,
    })),
    nextCursor:
      rows.length > limit && last
        ? encodeCursor({ createdAt: last.timestamp, id: last.id })
        : null,
    pagination: { limit, total: totals.total },
  };
}
