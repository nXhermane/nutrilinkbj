import { useQuery } from '@tanstack/react-query';

import { getErrorMessage } from '~/lib/error';

import { missionsQueryOptions } from '../missions.queries';

export function useMissionDetail(id: string) {
  const query = useQuery({
    ...missionsQueryOptions.detail(id),
    enabled: Boolean(id),
  });

  return {
    mission: query.data,
    isPending: query.isPending,
    isError: query.isError,
    error: query.error,
    errorMessage: query.error
      ? getErrorMessage(query.error, 'Impossible de charger cette mission.')
      : null,
    refetch: query.refetch,
  };
}
