import type { ListPatientsQuery } from '@nutrilink/api/schemas';
import type { PatientStatus } from '@nutrilink/database/enums';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { useDebouncedValue } from '~/hooks/use-debounced-value';
import { getErrorMessage } from '~/lib/error';

import { patientsQueryOptions } from '../patients.queries';
import type { PatientsFilters } from '../patients.types';

const DEFAULT_LIMIT = 10;

export function usePatientsList() {
  const [filters, setFilters] = useState<PatientsFilters>({});
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [page, setPage] = useState(1);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);

  const cursor = cursors[page - 1] ?? null;
  const debouncedSearch = useDebouncedValue(filters.search ?? '').trim();

  const query: ListPatientsQuery = {
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    limit,
    ...(cursor ? { cursor } : {}),
  };

  const patientsQuery = useQuery(patientsQueryOptions.list(query));
  const data = patientsQuery.data;
  const counts = {
    active: data?.counts.active ?? 0,
    archived: data?.counts.archived ?? 0,
  };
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

  const setStatus = (status: PatientStatus | undefined) => {
    setFilters((current) => ({ ...current, status }));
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
    patients: data?.patients ?? [],
    counts: {
      ...counts,
      all: counts.active + counts.archived,
    },
    total,
    search: debouncedSearch,
    filters,
    page,
    pageCount,
    pageSize: limit,
    isPending: patientsQuery.isPending,
    isError: patientsQuery.isError,
    errorMessage: patientsQuery.error
      ? getErrorMessage(
          patientsQuery.error,
          'Impossible de charger les patients.',
        )
      : null,
    refetch: patientsQuery.refetch,
    setSearch,
    setStatus,
    resetFilters,
    setPageSize,
    goToPage,
  };
}
