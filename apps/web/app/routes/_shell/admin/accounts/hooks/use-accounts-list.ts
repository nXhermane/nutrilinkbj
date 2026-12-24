import type { ListAccountsQuery } from '@nutrilink/api/schemas';
import type { UserRole, UserStatus } from '@nutrilink/database/enums';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { useDebouncedValue } from '~/hooks/use-debounced-value';
import { getErrorMessage } from '~/lib/error';

import { accountsQueryOptions } from '../accounts.queries';
import type { AccountsFilters } from '../accounts.types';

const DEFAULT_LIMIT = 20;

export function useAccountsList() {
  const [filters, setFilters] = useState<AccountsFilters>({});
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [page, setPage] = useState(1);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);

  const cursor = cursors[page - 1] ?? null;
  const debouncedSearch = useDebouncedValue(filters.search ?? '').trim();
  const query: ListAccountsQuery = {
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    ...(filters.role ? { role: filters.role } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    limit,
    ...(cursor ? { cursor } : {}),
  };

  const accountsQuery = useQuery(accountsQueryOptions.list(query));
  const data = accountsQuery.data;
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

  const setRole = (role: UserRole | undefined) => {
    setFilters((current) => ({ ...current, role }));
    resetPagination();
  };

  const setStatus = (status: UserStatus | undefined) => {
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
    accounts: data?.accounts ?? [],
    total,
    limit,
    page,
    pageCount,
    filters,
    isPending: accountsQuery.isPending,
    isError: accountsQuery.isError,
    errorMessage: accountsQuery.error
      ? getErrorMessage(
          accountsQuery.error,
          'Impossible de charger les comptes.',
        )
      : null,
    refetch: accountsQuery.refetch,
    setSearch,
    setRole,
    setStatus,
    resetFilters,
    setPageSize,
    goToPage,
  };
}
