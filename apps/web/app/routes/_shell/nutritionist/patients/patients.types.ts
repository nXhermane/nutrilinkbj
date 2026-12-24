import type { ListPatientsQuery } from '@nutrilink/api/schemas';

export type PatientsFilters = Pick<ListPatientsQuery, 'search' | 'status'>;
