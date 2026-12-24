import { queryOptions } from '@tanstack/react-query';

import { meQueryOptions } from '../nutritionist.queries';

export const nutritionistProfileQueryOptions = queryOptions({
  ...meQueryOptions,
  select: (data) => data.nutritionistProfile,
});
