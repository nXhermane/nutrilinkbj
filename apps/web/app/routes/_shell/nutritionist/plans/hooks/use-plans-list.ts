import type { ListMealPlansQuery } from '@nutrilink/api/schemas';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { getErrorMessage } from '~/lib/error';

import { plansQueryOptions } from '../plans.queries';

const DEFAULT_LIMIT = 10;

export function usePlansList() {
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [page, setPage] = useState(1);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);

  const cursor = cursors[page - 1] ?? null;
  const query: ListMealPlansQuery = {
    limit,
    ...(cursor ? { cursor } : {}),
  };

  const plansQuery = useQuery(plansQueryOptions.list(query));
  const data = plansQuery.data;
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
    plans: data?.mealPlans ?? [],
    total,
    limit,
    page,
    pageCount,
    isPending: plansQuery.isPending,
    isError: plansQuery.isError,
    errorMessage: plansQuery.error
      ? getErrorMessage(
          plansQuery.error,
          'Impossible de charger les plans alimentaires.',
        )
      : null,
    refetch: plansQuery.refetch,
    setPageSize,
    goToPage,
  };
}
