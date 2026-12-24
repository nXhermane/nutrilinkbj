import type { ListAdminMissionsQuery } from '@nutrilink/api/schemas';

export type MissionsFilters = Pick<
  ListAdminMissionsQuery,
  'search' | 'status' | 'type'
>;
