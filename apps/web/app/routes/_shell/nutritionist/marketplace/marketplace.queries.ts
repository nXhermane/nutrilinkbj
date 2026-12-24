import type { ListPublicMissionsQuery } from '@nutrilink/api/schemas';
import { queryOptions } from '@tanstack/react-query';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export const marketplaceQueryKeys = {
  all: ['marketplace'] as const,
  list: (query: ListPublicMissionsQuery) =>
    [...marketplaceQueryKeys.all, 'list', query] as const,
  lists: () => [...marketplaceQueryKeys.all, 'list'] as const,
};

export async function fetchPublicMissions(query: ListPublicMissionsQuery) {
  return unwrap(await api.missions.public.get({ query }));
}

export const marketplaceQueryOptions = {
  list: (query: ListPublicMissionsQuery) =>
    queryOptions({
      queryKey: marketplaceQueryKeys.list(query),
      queryFn: () => fetchPublicMissions(query),
    }),
};
