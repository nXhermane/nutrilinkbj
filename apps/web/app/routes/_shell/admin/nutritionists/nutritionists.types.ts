import type { ListNutritionistProfilesQuery } from '@nutrilink/api/schemas';

export type NutritionistsFilters = Pick<
  ListNutritionistProfilesQuery,
  'search' | 'isVerified'
>;
