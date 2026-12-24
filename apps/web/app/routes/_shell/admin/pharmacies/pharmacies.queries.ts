import type { ListPharmaciesQuery } from '@nutrilink/api/schemas';
import { queryOptions } from '@tanstack/react-query';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export const pharmaciesQueryKeys = {
  all: ['admin', 'pharmacies'] as const,
  list: (query: ListPharmaciesQuery) =>
    [...pharmaciesQueryKeys.all, 'list', query] as const,
};

export async function fetchPharmacies(query: ListPharmaciesQuery) {
  return unwrap(await api.admin.profiles.pharmacies.get({ query }));
}

export const pharmaciesQueryOptions = {
  list: (query: ListPharmaciesQuery) =>
    queryOptions({
      queryKey: pharmaciesQueryKeys.list(query),
      queryFn: () => fetchPharmacies(query),
    }),
};
