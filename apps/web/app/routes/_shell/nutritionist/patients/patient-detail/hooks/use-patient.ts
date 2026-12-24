import { useQuery } from '@tanstack/react-query';

import { getErrorMessage } from '~/lib/error';

import { patientDetailQueryOptions } from '../patient-detail.queries';

export function usePatient(id: string) {
  const query = useQuery(patientDetailQueryOptions.overview(id));

  return {
    overview: query.data,
    isPending: query.isPending,
    isError: query.isError,
    errorMessage: query.error
      ? getErrorMessage(query.error, 'Impossible de charger ce patient.')
      : null,
    refetch: query.refetch,
  };
}
