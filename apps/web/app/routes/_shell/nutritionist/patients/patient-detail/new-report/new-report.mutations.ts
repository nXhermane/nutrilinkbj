import type { ReportDraftInput } from '@nutrilink/api/schemas';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export async function createPatientReport(input: ReportDraftInput) {
  return unwrap(await api.reports.post(input));
}
