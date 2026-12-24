import { useQuery } from '@tanstack/react-query';

import { meQueryOptions } from '../pharmacy.queries';

export function useIsApproved() {
  const { data } = useQuery({
    ...meQueryOptions,
    select: (d) =>
      !!(
        d.pharmacy?.approvedAt &&
        d.pharmacy.approvedById &&
        d.pharmacy.approvedAt !== null &&
        d.pharmacy.approvedById !== null
      ),
  });
  return data;
}
