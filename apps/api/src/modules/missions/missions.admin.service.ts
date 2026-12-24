import { QUERIES_LIMIT_DEFAULT } from '../../lib/constants';
import { db } from '../../lib/db';
import { decodeCursor, encodeCursor } from '../../utils/cursor';
import { escapeLike } from '../../utils/sql';
import type {
  ListAdminMissionsQuery,
  ListAdminMissionsResponse,
} from './missions.admin.types';
import { type ExtendedMissionRow, toMissionResponse } from './missions.mappers';
import { loadMissionWithRelations } from './missions.service';
import type { MissionResponse } from './missions.types';

export async function listAdminMissions(
  query: ListAdminMissionsQuery,
): Promise<ListAdminMissionsResponse> {
  const limit = query.limit ?? QUERIES_LIMIT_DEFAULT;
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;
  const status = query.status;
  const type = query.type;

  let searchQuery = db.orm.public.Mission;

  if (status) {
    searchQuery = searchQuery.where({ status });
  }

  if (type) {
    searchQuery = searchQuery.where({ type });
  }

  if (query.search) {
    searchQuery = searchQuery.where((m) =>
      m.missionNumber.ilike(`%${escapeLike(query.search as string)}%`),
    );
  }

  const ordered = searchQuery.orderBy([
    (m) => m.createdAt.desc(),
    (m) => m.id.desc(),
  ]);

  const paginatedQuery = cursor
    ? ordered.cursor({ createdAt: cursor.createdAt, id: cursor.id })
    : ordered;
  const [rows, totals] = await Promise.all([
    paginatedQuery
      .include('patient', (p) => p.select('pseudonym'))
      .include('prescriber', (pr) =>
        pr
          .select('firstName', 'lastName')
          .include('user', (u) => u.select('email', 'image')),
      )
      .include('executor', (ex) =>
        ex
          .select('firstName', 'lastName')
          .include('user', (u) => u.select('email', 'image')),
      )
      .limit(limit + 1)
      .all(),
    searchQuery.aggregate((aggregate) => ({
      total: aggregate.count(),
    })),
  ]);

  const missions = rows.slice(0, limit);
  const last = missions[missions.length - 1];

  return {
    missions: missions.map((row) =>
      toMissionResponse(row as ExtendedMissionRow, 'prescriber'),
    ),
    nextCursor:
      rows.length > limit && last
        ? encodeCursor({ createdAt: last.createdAt, id: last.id })
        : null,
    pagination: { limit, total: totals.total },
  };
}

export async function getAdminMission(id: string): Promise<MissionResponse> {
  const mission = await loadMissionWithRelations(id, db);
  return toMissionResponse(mission, 'prescriber');
}
