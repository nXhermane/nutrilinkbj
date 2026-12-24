import { useMutation, useQueryClient } from '@tanstack/react-query';

import { createNutritionistMission } from '../missions.mutations';
import { missionsQueryKeys } from '../missions.queries';

export function useMissionActions() {
  const queryClient = useQueryClient();

  const create = useMutation({
    mutationFn: createNutritionistMission,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: missionsQueryKeys.all }),
  });

  return { create };
}
