import type { ListPublicMissionsQuery } from '@nutrilink/api/schemas';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { getErrorMessage } from '~/lib/error';
import { PAGE_SIZE_OPTIONS } from '~/routes/_shell/components/table-pagination';

import { marketplaceQueryOptions } from '../marketplace.queries';

const DEFAULT_LIMIT = PAGE_SIZE_OPTIONS[0];

export function useMarketplaceList() {
  const [limit, setLimit] = useState<number>(DEFAULT_LIMIT);
  const [page, setPage] = useState(1);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);

  const cursor = cursors[page - 1] ?? null;
  const query: ListPublicMissionsQuery = {
    limit,
    ...(cursor ? { cursor } : {}),
  };
  const missionsQuery = useQuery(marketplaceQueryOptions.list(query));
  const data = missionsQuery.data;
  const total = data?.pagination.total ?? 0;
  const pageCount =
    data && !data.nextCursor ? page : Math.max(1, Math.ceil(total / limit));

  const resetPagination = () => {
    setCursors([null]);
    setPage(1);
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
    isPending: missionsQuery.isPending,
    isError: missionsQuery.isError,
    errorMessage: missionsQuery.error
      ? getErrorMessage(
          missionsQuery.error,
          'Impossible de charger les missions ouvertes.',
        )
      : null,
    refetch: missionsQuery.refetch,
    setPageSize,
    goToPage,
  };
}
