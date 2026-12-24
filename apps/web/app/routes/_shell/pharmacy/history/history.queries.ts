import { queryOptions } from '@tanstack/react-query';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export const pharmacyHistoryKeys = {
  all: ['pharmacy', 'history'] as const,
  prints: (limit: number, cursor?: string) =>
    [...pharmacyHistoryKeys.all, 'prints', { limit, cursor }] as const,
  payments: (limit: number, cursor?: string) =>
    [...pharmacyHistoryKeys.all, 'payments', { limit, cursor }] as const,
  metrics: () => [...pharmacyHistoryKeys.all, 'metrics'] as const,
};

export const pharmacyHistoryOptions = {
  prints: (limit: number, cursor?: string) =>
    queryOptions({
      queryKey: pharmacyHistoryKeys.prints(limit, cursor),
      queryFn: async () =>
        unwrap(
          await api.pharmacy.history.get({
            query: cursor ? { limit, cursor } : { limit },
          }),
        ),
    }),
  payments: (limit: number, cursor?: string) =>
    queryOptions({
      queryKey: pharmacyHistoryKeys.payments(limit, cursor),
      queryFn: async () =>
        unwrap(
          await api.pharmacy.payments.get({
            query: cursor ? { limit, cursor } : { limit },
          }),
        ),
    }),
  metrics: () =>
    queryOptions({
      queryKey: pharmacyHistoryKeys.metrics(),
      queryFn: async () => unwrap(await api.pharmacy.metrics.get()),
    }),
};

export type PharmacyHistoryPaymentsData = Awaited<
  ReturnType<
    NonNullable<ReturnType<typeof pharmacyHistoryOptions.payments>['queryFn']>
  >
>;

export type PharmacyHistoryPrintsData = Awaited<
  ReturnType<
    NonNullable<ReturnType<typeof pharmacyHistoryOptions.prints>['queryFn']>
  >
>;

export type PharmacyHistoryMetricsData = Awaited<
  ReturnType<
    NonNullable<ReturnType<typeof pharmacyHistoryOptions.metrics>['queryFn']>
  >
>;
