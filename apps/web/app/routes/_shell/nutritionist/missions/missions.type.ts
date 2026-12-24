import type { ListMissionsQuery } from '@nutrilink/api/schemas';

export type MissionsFilters = Omit<
  ListMissionsQuery,
  'cursor' | 'limit' | 'patientId'
>;
