import type { ReportDraftInput } from '@nutrilink/api/schemas';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export async function updatePatientReport({
  reportId,
  input,
}: {
  reportId: string;
  input: ReportDraftInput;
}) {
  return unwrap(await api.reports({ id: reportId }).put(input));
}
