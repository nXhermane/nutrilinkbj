import type { ListInvitationsQuery } from '@nutrilink/api/schemas';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { getErrorMessage } from '~/lib/error';

import { invitationsQueryOptions } from '../invitations.queries';

const DEFAULT_LIMIT = 20;

export function useInvitationsList() {
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [page, setPage] = useState(1);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);

  const cursor = cursors[page - 1] ?? null;
  const query: ListInvitationsQuery = {
    limit,
    ...(cursor ? { cursor } : {}),
  };

  const invitationsQuery = useQuery(invitationsQueryOptions.list(query));
  const data = invitationsQuery.data;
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
    invitations: data?.invitations ?? [],
    total,
    limit,
    page,
    pageCount,
    isPending: invitationsQuery.isPending,
    isError: invitationsQuery.isError,
    errorMessage: invitationsQuery.error
      ? getErrorMessage(
          invitationsQuery.error,
          'Impossible de charger les invitations.',
        )
      : null,
    refetch: invitationsQuery.refetch,
    setPageSize,
    goToPage,
  };
}
