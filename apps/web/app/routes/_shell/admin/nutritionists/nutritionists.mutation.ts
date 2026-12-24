import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export async function verifyNutritionistProfile(id: string) {
  return unwrap(await api.admin.profiles.nutritionists({ id }).verify.post());
}
