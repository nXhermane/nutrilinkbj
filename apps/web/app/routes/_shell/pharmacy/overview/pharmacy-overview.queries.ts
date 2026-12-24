import { queryOptions } from '@tanstack/react-query';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export const pharmacyHistoryKeys = {
  all: ['pharmacy', 'history'] as const,
  list: () => [...pharmacyHistoryKeys.all, 'list'] as const,
};

async function fetchPharmacyHistory() {
  return unwrap(await api.pharmacy.history.get({ query: { limit: 5 } }));
}

export const pharmacyHistoryOptions = {
  list: () =>
    queryOptions({
      queryKey: pharmacyHistoryKeys.list(),
      queryFn: fetchPharmacyHistory,
    }),
};
