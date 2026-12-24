import type { UpdateNutritionistProfileInput } from '@nutrilink/api/schemas';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export async function updateNutritionistProfile(
  data: UpdateNutritionistProfileInput,
) {
  return unwrap(await api.profiles.nutritionist.patch(data));
}
