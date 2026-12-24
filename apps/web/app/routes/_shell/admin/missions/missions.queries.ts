import type { ListAdminMissionsQuery } from '@nutrilink/api/schemas';
import { queryOptions } from '@tanstack/react-query';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export const missionsQueryKeys = {
  all: ['admin', 'missions'] as const,
  list: (query: ListAdminMissionsQuery) =>
    [...missionsQueryKeys.all, 'list', query] as const,
};

export async function fetchMissions(query: ListAdminMissionsQuery) {
  return unwrap(await api.admin.missions.get({ query }));
}

export const missionsQueryOptions = {
  list: (query: ListAdminMissionsQuery) =>
    queryOptions({
      queryKey: missionsQueryKeys.list(query),
      queryFn: () => fetchMissions(query),
    }),
};
