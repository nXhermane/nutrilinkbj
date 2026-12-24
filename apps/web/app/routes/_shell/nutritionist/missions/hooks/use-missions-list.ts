import type { ListMissionsQuery } from '@nutrilink/api/schemas';
import type { MissionStatus } from '@nutrilink/database/enums';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { useDebouncedValue } from '~/hooks/use-debounced-value';
import { getErrorMessage } from '~/lib/error';

import { missionsQueryOptions } from '../missions.queries';
import type { MissionsFilters } from '../missions.type';

const DEFAULT_LIMIT = 20;
const initialState = {
  executed: false,
};
export function useMissionsList() {
  const [filters, setFilters] = useState<MissionsFilters>(initialState);
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [page, setPage] = useState(1);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);

  const cursor = cursors[page - 1] ?? null;
  const debouncedSearch = useDebouncedValue(filters.search ?? '').trim();
  const query: ListMissionsQuery = {
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.closed !== undefined ? { closed: filters.closed } : {}),
    ...(filters.executed !== undefined ? { executed: filters.executed } : {}),
    limit,
    ...(cursor ? { cursor } : {}),
  };

  const missionsQuery = useQuery(missionsQueryOptions.list(query));
  const data = missionsQuery.data;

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

  const setStatus = (status: MissionStatus | undefined) => {
    setFilters((current) => ({
      ...current,
      status,
    }));
    resetPagination();
  };

  const setExecuted = (executed: boolean | undefined) => {
    setFilters((current) => ({
      ...current,
      executed,
    }));
    resetPagination();
  };

  const setClosed = (closed: boolean | undefined) => {
    setFilters((current) => ({
      ...current,
      closed,
    }));
    resetPagination();
  };

  const resetFilters = () => {
    setFilters(initialState);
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
    missions: data?.missions ?? [],
    total,
    limit,
    page,
    pageCount,
    filters,
    isPending: missionsQuery.isPending,
    isError: missionsQuery.isError,
    errorMessage: missionsQuery.error
      ? getErrorMessage(
          missionsQuery.error,
          'Impossible de charger les missions.',
        )
      : null,
    refetch: missionsQuery.refetch,
    setSearch,
    setStatus,
    setExecuted,
    setClosed,
    resetFilters,
    setPageSize,
    goToPage,
  };
}
