import type { ListPharmaciesQuery } from '@nutrilink/api/schemas';

export type PharmaciesFilters = Pick<ListPharmaciesQuery, 'status' | 'search'>;
