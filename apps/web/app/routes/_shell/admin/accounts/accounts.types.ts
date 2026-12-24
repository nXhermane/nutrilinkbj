import type { ListAccountsQuery } from '@nutrilink/api/schemas';

export type AccountsFilters = Pick<
  ListAccountsQuery,
  'search' | 'role' | 'status'
>;
