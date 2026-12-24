import type {
  UpdatePatientInput,
  ReportAttachmentResponse,
} from '@nutrilink/api/schemas';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export async function archivePatient(patientId: string) {
  return unwrap(await api.patients({ id: patientId }).archive.post());
}

export async function updatePatient(data: {
  patientId: string;
  data: UpdatePatientInput;
}) {
  return unwrap(await api.patients({ id: data.patientId }).patch(data.data));
}

export async function uploadReportAttachment({
  reportId,
  file,
  isAnonymized,
}: {
  reportId: string;
  file: File;
  isAnonymized: boolean;
}): Promise<ReportAttachmentResponse> {
  return unwrap(
    await api.reports({ id: reportId }).attachments.post({
      file,
      isAnonymized,
    }),
  );
}

export async function deleteReportAttachment({
  reportId,
  attachmentId,
}: {
  reportId: string;
  attachmentId: string;
}) {
  return unwrap(
    await api.reports({ id: reportId }).attachments({ attachmentId }).delete(),
  );
}
