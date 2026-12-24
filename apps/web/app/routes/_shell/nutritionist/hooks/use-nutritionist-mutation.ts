import type { UpdateNutritionistProfileInput } from '@nutrilink/api/schemas';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { updateNutritionistProfile } from '../nutritionist.mutations';
import { meQueryKeys } from '../nutritionist.queries';

export function useNutritionistMutation() {
  const queryClient = useQueryClient();
  const invalidateProfile = () =>
    queryClient.invalidateQueries({ queryKey: meQueryKeys });

  const updateProfile = useMutation({
    mutationFn: (data: UpdateNutritionistProfileInput) =>
      updateNutritionistProfile(data),
    onSettled: invalidateProfile,
  });

  return { updateProfile };
}
