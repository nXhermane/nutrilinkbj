import { useMutation, useQueryClient } from '@tanstack/react-query';

import { verifyNutritionistProfile } from '../nutritionists.mutation';
import { nutritionistsQueryKeys } from '../nutritionists.queries';

export function useNutritionistActions() {
  const queryClient = useQueryClient();
  const invalidateNutritionists = () =>
    queryClient.invalidateQueries({ queryKey: nutritionistsQueryKeys.all });

  const verify = useMutation({
    mutationFn: (id: string) => verifyNutritionistProfile(id),
    onSettled: invalidateNutritionists,
  });

  return { verify };
}
