import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  deleteReportAttachment,
  uploadReportAttachment,
} from '../../patient-detail.mutations';
import { patientDetailQueryKeys } from '../../patient-detail.queries';
import { updatePatientReport } from '../edit-report.mutations';
import { editReportQueryKeys } from '../edit-report.queries';

type UploadAttachmentVariables = {
  patientId: string;
  reportId: string;
  file: File;
  isAnonymized: boolean;
};

type DeleteAttachmentVariables = {
  patientId: string;
  reportId: string;
  attachmentId: string;
};

export function useReportActions() {
  const queryClient = useQueryClient();

  const update = useMutation({
    mutationFn: updatePatientReport,
    onSuccess: (_report, { input }) =>
      queryClient.invalidateQueries({
        queryKey: patientDetailQueryKeys.overview(input.patientId),
      }),
  });

  const uploadAttachment = useMutation({
    mutationFn: ({
      patientId: _patientId,
      ...input
    }: UploadAttachmentVariables) => uploadReportAttachment(input),
    onSuccess: (_attachment, { reportId, patientId }) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: editReportQueryKeys.detail(reportId),
        }),
        queryClient.invalidateQueries({
          queryKey: patientDetailQueryKeys.overview(patientId),
        }),
      ]),
  });

  const removeAttachment = useMutation({
    mutationFn: ({
      patientId: _patientId,
      ...input
    }: DeleteAttachmentVariables) => deleteReportAttachment(input),
    onSuccess: (_result, { reportId, patientId }) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: editReportQueryKeys.detail(reportId),
        }),
        queryClient.invalidateQueries({
          queryKey: patientDetailQueryKeys.overview(patientId),
        }),
      ]),
  });

  return { update, uploadAttachment, removeAttachment };
}
