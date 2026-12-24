import type { ListMealPlansQuery } from '@nutrilink/api/schemas';
import { queryOptions } from '@tanstack/react-query';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export const plansQueryKeys = {
  all: ['plans'] as const,
  list: (query: ListMealPlansQuery) =>
    [...plansQueryKeys.all, 'list', query] as const,
};

export async function fetchPlans(query: ListMealPlansQuery) {
  return unwrap(await api['meal-plans'].get({ query }));
}

export const plansQueryOptions = {
  list: (query: ListMealPlansQuery) =>
    queryOptions({
      queryKey: plansQueryKeys.list(query),
      queryFn: () => fetchPlans(query),
    }),
};
