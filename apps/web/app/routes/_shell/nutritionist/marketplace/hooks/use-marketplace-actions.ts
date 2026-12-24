import type { CreateApplicationInput } from '@nutrilink/api/schemas';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { missionsQueryKeys } from '~/routes/_shell/nutritionist/missions/missions.queries';

import { applyForPublicMission } from '../marketplace.mutations';
import { marketplaceQueryKeys } from '../marketplace.queries';

export function useMarketplaceActions() {
  const queryClient = useQueryClient();

  const apply = useMutation({
    mutationFn: ({
      missionId,
      input,
    }: {
      missionId: string;
      input: CreateApplicationInput;
    }) => applyForPublicMission(missionId, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: marketplaceQueryKeys.all,
        }),
        queryClient.invalidateQueries({
          queryKey: missionsQueryKeys.all,
        }),
      ]);
    },
  });

  return { apply };
}
