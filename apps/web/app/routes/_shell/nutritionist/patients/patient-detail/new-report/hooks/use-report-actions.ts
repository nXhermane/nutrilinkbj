import { useMutation, useQueryClient } from '@tanstack/react-query';

import { missionsQueryKeys } from '~/routes/_shell/nutritionist/missions/missions.queries';

import { uploadReportAttachment } from '../../patient-detail.mutations';
import { patientDetailQueryKeys } from '../../patient-detail.queries';
import { createPatientReport } from '../new-report.mutations';

type UploadAttachmentVariables = {
  patientId: string;
  reportId: string;
  file: File;
  isAnonymized: boolean;
};

export function useReportActions() {
  const queryClient = useQueryClient();

  const create = useMutation({
    mutationFn: createPatientReport,
    onSuccess: (_report, input) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: patientDetailQueryKeys.overview(input.patientId),
        }),
        queryClient.invalidateQueries({
          queryKey: missionsQueryKeys.availableReports(input.patientId),
        }),
      ]),
  });

  const uploadAttachment = useMutation({
    mutationFn: ({
      patientId: _patientId,
      ...input
    }: UploadAttachmentVariables) => uploadReportAttachment(input),
    onSuccess: (_attachment, { patientId }) =>
      queryClient.invalidateQueries({
        queryKey: patientDetailQueryKeys.overview(patientId),
      }),
  });

  return { create, uploadAttachment };
}
