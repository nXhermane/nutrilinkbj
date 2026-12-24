import { queryOptions } from '@tanstack/react-query';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export const editReportQueryKeys = {
  detail: (id: string) => ['reports', 'detail', id] as const,
};

export async function fetchReport(id: string) {
  return unwrap(await api.reports({ id }).get());
}

export const editReportQueryOptions = {
  detail: (id: string) =>
    queryOptions({
      queryKey: editReportQueryKeys.detail(id),
      queryFn: () => fetchReport(id),
    }),
};
