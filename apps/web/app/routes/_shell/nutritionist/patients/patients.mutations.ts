import type { CreatePatientInput } from '@nutrilink/api/schemas';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export async function createPatient(input: CreatePatientInput) {
  return unwrap(await api.patients.post(input));
}
