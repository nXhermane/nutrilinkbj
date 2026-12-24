import type { ListPharmaciesQuery } from '@nutrilink/api/schemas';
import type { PharmacyStatus } from '@nutrilink/database/enums';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { useDebouncedValue } from '~/hooks/use-debounced-value';
import { getErrorMessage } from '~/lib/error';

import { pharmaciesQueryOptions } from '../pharmacies.queries';
import type { PharmaciesFilters } from '../pharmacies.types';

const DEFAULT_LIMIT = 20;

export function usePharmaciesList() {
  const [filters, setFilters] = useState<PharmaciesFilters>({});
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [page, setPage] = useState(1);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);

  const cursor = cursors[page - 1] ?? null;
  const debouncedSearch = useDebouncedValue(filters.search ?? '').trim();
  const query: ListPharmaciesQuery = {
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    limit,
    ...(cursor ? { cursor } : {}),
  };

  const pharmaciesQuery = useQuery(pharmaciesQueryOptions.list(query));
  const data = pharmaciesQuery.data;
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

  const setStatus = (status: PharmacyStatus | undefined) => {
    setFilters((current) => ({
      ...current,
      status,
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
    pharmacies: data?.pharmacies ?? [],
    total,
    limit,
    page,
    pageCount,
    filters,
    isPending: pharmaciesQuery.isPending,
    isError: pharmaciesQuery.isError,
    errorMessage: pharmaciesQuery.error
      ? getErrorMessage(
          pharmaciesQuery.error,
          'Impossible de charger les officines partenaires.',
        )
      : null,
    refetch: pharmaciesQuery.refetch,
    setSearch,
    setStatus,
    resetFilters,
    setPageSize,
    goToPage,
  };
}
