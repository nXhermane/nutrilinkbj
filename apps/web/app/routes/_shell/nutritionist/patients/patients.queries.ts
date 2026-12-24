import type { ListPatientsQuery } from '@nutrilink/api/schemas';
import { queryOptions } from '@tanstack/react-query';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export const patientsQueryKeys = {
  all: ['patients'] as const,
  list: (query: ListPatientsQuery) =>
    [...patientsQueryKeys.all, 'list', query] as const,
  detail: (id: string) => [...patientsQueryKeys.all, 'detail', id] as const,
};

export async function fetchPatients(query: ListPatientsQuery) {
  return unwrap(await api.patients.get({ query }));
}

export async function fetchPatient(id: string) {
  return unwrap(await api.patients({ id }).get());
}

export const patientsQueryOptions = {
  list: (query: ListPatientsQuery) =>
    queryOptions({
      queryKey: patientsQueryKeys.list(query),
      queryFn: () => fetchPatients(query),
    }),
  detail: (id: string) =>
    queryOptions({
      queryKey: patientsQueryKeys.detail(id),
      queryFn: () => fetchPatient(id),
    }),
};
