import { useQuery } from '@tanstack/react-query';

import { meQueryOptions } from '../nutritionist.queries';

export function useIsVerified() {
  const { data } = useQuery({
    ...meQueryOptions,
    select: (d) => d.nutritionistProfile?.isVerified ?? false,
  });
  return data;
}
