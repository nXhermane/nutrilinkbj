import type { ListAccountsQuery } from '@nutrilink/api/schemas';
import { queryOptions } from '@tanstack/react-query';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export const accountsQueryKeys = {
  all: ['admin', 'accounts'] as const,
  list: (query: ListAccountsQuery) =>
    [...accountsQueryKeys.all, 'list', query] as const,
};

export async function fetchAccounts(query: ListAccountsQuery) {
  return unwrap(await api.admin.accounts.get({ query }));
}

export const accountsQueryOptions = {
  list: (query: ListAccountsQuery) =>
    queryOptions({
      queryKey: accountsQueryKeys.list(query),
      queryFn: () => fetchAccounts(query),
    }),
};
