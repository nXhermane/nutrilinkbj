import type { CreateApplicationInput } from '@nutrilink/api/schemas';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export async function applyForPublicMission(
  missionId: string,
  input: CreateApplicationInput,
) {
  return unwrap(await api.missions({ id: missionId }).applications.post(input));
}
