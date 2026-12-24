import { queryOptions } from '@tanstack/react-query';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export type AdminOverviewRange = {
  start: string;
  end: string;
};

export const adminOverviewQueryKeys = {
  all: ['admin', 'overview'] as const,
  metrics: (range: AdminOverviewRange) =>
    [...adminOverviewQueryKeys.all, 'metrics', range.start, range.end] as const,
  alerts: () => [...adminOverviewQueryKeys.all, 'alerts'] as const,
};

export const adminOverviewQueryOptions = {
  metrics: (range: AdminOverviewRange) =>
    queryOptions({
      queryKey: adminOverviewQueryKeys.metrics(range),
      queryFn: async () => {
        return unwrap(await api.admin.metrics.get({ query: range }));
      },
    }),
  alerts: queryOptions({
    queryKey: adminOverviewQueryKeys.alerts(),
    queryFn: async () => {
      return unwrap(await api.admin.alerts.get());
    },
  }),
};
