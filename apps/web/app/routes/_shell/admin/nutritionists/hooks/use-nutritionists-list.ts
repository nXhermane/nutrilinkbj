import type { ListNutritionistProfilesQuery } from '@nutrilink/api/schemas';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { useDebouncedValue } from '~/hooks/use-debounced-value';
import { getErrorMessage } from '~/lib/error';
import { NutritionistApprovalState } from '~/lib/ui-meta';

import { nutritionistsQueryOptions } from '../nutritionists.queries';
import type { NutritionistsFilters } from '../nutritionists.types';

const DEFAULT_LIMIT = 20;

export function useNutritionistsList() {
  const [filters, setFilters] = useState<NutritionistsFilters>({});
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [page, setPage] = useState(1);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);

  const cursor = cursors[page - 1] ?? null;
  const debouncedSearch = useDebouncedValue(filters.search ?? '').trim();
  const query: ListNutritionistProfilesQuery = {
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    ...(filters.isVerified !== undefined
      ? { isVerified: filters.isVerified }
      : {}),
    limit,
    ...(cursor ? { cursor } : {}),
  };

  const nutritionistsQuery = useQuery(nutritionistsQueryOptions.list(query));
  const data = nutritionistsQuery.data;
  const total = data?.pagination.total ?? 0;
  const pageCount =
    data && !data.nextCursor ? page : Math.max(1, Math.ceil(total / limit));

  const resetPagination = () => {
    setCursors([null]);
    setPage(1);
  };

  const setSearch = (search: string) => {
    setFilters((current) => ({
      ...current,
      search: search.trim() ? search : undefined,
    }));
    resetPagination();
  };

  const setStatus = (status: NutritionistApprovalState | undefined) => {
    setFilters((current) => ({
      ...current,
      isVerified:
        status === undefined
          ? undefined
          : status === NutritionistApprovalState.APPROVED,
    }));
    resetPagination();
  };

  const resetFilters = () => {
    setFilters({});
    resetPagination();
  };

  const setPageSize = (size: number) => {
    setLimit(size);
    resetPagination();
  };

  const goToPage = (target: number) => {
    if (target < 1 || target > pageCount || target === page) return;

    if (target < page) {
      setPage(target);
      return;
    }

    const nextCursor = data?.nextCursor;
    if (!nextCursor) return;

    setCursors((current) => {
      const updated = [...current];
      updated[page] = nextCursor;
      return updated;
    });
    setPage(target);
  };

  return {
    profiles: data?.profiles ?? [],
    total,
    limit,
    page,
    pageCount,
    filters,
    isPending: nutritionistsQuery.isPending,
    isError: nutritionistsQuery.isError,
    errorMessage: nutritionistsQuery.error
      ? getErrorMessage(
          nutritionistsQuery.error,
          'Impossible de charger les profiles.',
        )
      : null,
    refetch: nutritionistsQuery.refetch,
    setSearch,
    setStatus,
    resetFilters,
    setPageSize,
    goToPage,
  };
}
