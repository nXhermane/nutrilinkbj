import type { ListAuditLogsQuery } from '@nutrilink/api/schemas';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { useDebouncedValue } from '~/hooks/use-debounced-value';
import { getErrorMessage } from '~/lib/error';

import { auditLogsQueryOptions } from '../audit.queries';
import type { AuditFilters } from '../audit.types';

const DEFAULT_LIMIT = 20;

export function useAuditLogs() {
  const [filters, setFilters] = useState<AuditFilters>({
    search: '',
  });
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [page, setPage] = useState(1);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);

  const cursor = cursors[page - 1] ?? null;
  const debouncedSearch = useDebouncedValue(filters.search.trim());
  const query: ListAuditLogsQuery = {
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    limit,
    ...(cursor ? { cursor } : {}),
  };

  const auditLogsQuery = useQuery(auditLogsQueryOptions.list(query));
  const data = auditLogsQuery.data;
  const total = data?.pagination.total ?? 0;
  const pageCount =
    data && !data.nextCursor ? page : Math.max(1, Math.ceil(total / limit));

  const resetPagination = () => {
    setCursors([null]);
    setPage(1);
  };

  const setSearch = (search: string) => {
    setFilters({ search });
    resetPagination();
  };

  const resetSearch = () => setSearch('');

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
    auditLogs: data?.auditLogs ?? [],
    total,
    limit,
    page,
    pageCount,
    filters,
    isPending: auditLogsQuery.isPending,
    isError: auditLogsQuery.isError,
    errorMessage: auditLogsQuery.error
      ? getErrorMessage(
          auditLogsQuery.error,
          'Impossible de charger le journal d’audit.',
        )
      : null,
    refetch: auditLogsQuery.refetch,
    setSearch,
    resetSearch,
    setPageSize,
    goToPage,
  };
}
