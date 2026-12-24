import type { ListNutritionistProfilesQuery } from '@nutrilink/api/schemas';
import { queryOptions } from '@tanstack/react-query';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export const nutritionistsQueryKeys = {
  all: ['admin', 'nutritionists'] as const,
  list: (query: ListNutritionistProfilesQuery) =>
    [...nutritionistsQueryKeys.all, 'list', query] as const,
};

export async function fetchNutritionists(query: ListNutritionistProfilesQuery) {
  return unwrap(await api.admin.profiles.nutritionists.get({ query }));
}

export const nutritionistsQueryOptions = {
  list: (query: ListNutritionistProfilesQuery) =>
    queryOptions({
      queryKey: nutritionistsQueryKeys.list(query),
      queryFn: () => fetchNutritionists(query),
    }),
};
