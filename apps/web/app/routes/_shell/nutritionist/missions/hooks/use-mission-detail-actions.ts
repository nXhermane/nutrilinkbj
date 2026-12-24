import type {
  CreateRatingInput,
  MissionResponse,
  ReportDraftInput,
} from '@nutrilink/api/schemas';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  attachNutritionistReport,
  cancelNutritionistMission,
  createNutritionistReport,
  markNutritionistMissionMessagesRead,
  rateNutritionistMission,
  rejectNutritionistMealPlan,
  selectNutritionistMissionExecutor,
  sendNutritionistMissionMessage,
  submitNutritionistReport,
  switchNutritionistMissionToPrivate,
  updateNutritionistReport,
  uploadNutritionistMealPlan,
  validateNutritionistMealPlan,
} from '../missions.mutations';
import { missionsQueryKeys } from '../missions.queries';

export function useMissionDetailActions() {
  const queryClient = useQueryClient();
  const refreshMission = (missionId: string, refreshApplications = false) => {
    void queryClient.invalidateQueries({
      queryKey: missionsQueryKeys.detail(missionId),
    });
    void queryClient.invalidateQueries({ queryKey: missionsQueryKeys.lists() });
    if (refreshApplications) {
      void queryClient.invalidateQueries({
        queryKey: missionsQueryKeys.applications(missionId),
      });
    }
  };

  const selectExecutor = useMutation({
    mutationFn: ({
      missionId,
      applicationId,
    }: {
      missionId: string;
      applicationId: string;
    }) => selectNutritionistMissionExecutor(missionId, { applicationId }),
    onSuccess: (mission, { missionId }) => {
      queryClient.setQueryData(missionsQueryKeys.detail(missionId), mission);
      refreshMission(missionId, true);
    },
  });

  const switchToPrivate = useMutation({
    mutationFn: ({
      missionId,
      input,
    }: {
      missionId: string;
      input: { fixedFee?: number };
    }) => switchNutritionistMissionToPrivate(missionId, input),
    onSuccess: (mission, { missionId }) => {
      queryClient.setQueryData(missionsQueryKeys.detail(missionId), mission);
      refreshMission(missionId, true);
    },
  });

  const cancel = useMutation({
    mutationFn: ({ missionId }: { missionId: string }) =>
      cancelNutritionistMission(missionId),
    onSuccess: (mission, { missionId }) => {
      queryClient.setQueryData(missionsQueryKeys.detail(missionId), mission);
      refreshMission(missionId, true);
    },
  });

  const invalidateAvailableReports = (patientId: string) =>
    queryClient.invalidateQueries({
      queryKey: missionsQueryKeys.availableReports(patientId),
    });

  const createReport = useMutation({
    mutationFn: createNutritionistReport,
    onSuccess: (report) => invalidateAvailableReports(report.patientId),
  });
  const updateReport = useMutation({
    mutationFn: ({
      reportId,
      input,
    }: {
      reportId: string;
      input: ReportDraftInput;
    }) => updateNutritionistReport(reportId, input),
    onSuccess: (report) => invalidateAvailableReports(report.patientId),
  });
  const submitReport = useMutation({
    mutationFn: submitNutritionistReport,
    onSuccess: (report) => invalidateAvailableReports(report.patientId),
  });
  const attachReport = useMutation({
    mutationFn: ({
      missionId,
      reportId,
    }: {
      missionId: string;
      reportId: string;
    }) => attachNutritionistReport(reportId, { missionId }),
    onSuccess: (report, { missionId }) => {
      refreshMission(missionId);
      void invalidateAvailableReports(report.patientId);
      void queryClient.invalidateQueries({
        queryKey: missionsQueryKeys.report(missionId, report.id, 'prescriber'),
      });
    },
  });

  const uploadPlan = useMutation({
    mutationFn: ({ missionId, file }: { missionId: string; file: File }) =>
      uploadNutritionistMealPlan(missionId, { file }),
    onSuccess: (_plan, { missionId }) => {
      refreshMission(missionId);
      void queryClient.invalidateQueries({
        queryKey: missionsQueryKeys.mealPlan(missionId),
      });
    },
  });

  const validatePlan = useMutation({
    mutationFn: ({ planId }: { missionId: string; planId: string }) =>
      validateNutritionistMealPlan(planId),
    onSuccess: (_plan, { missionId }) => {
      refreshMission(missionId);
      void queryClient.invalidateQueries({
        queryKey: missionsQueryKeys.mealPlan(missionId),
      });
    },
  });

  const rejectPlan = useMutation({
    mutationFn: ({
      planId,
      reason,
    }: {
      missionId: string;
      planId: string;
      reason: string;
    }) => rejectNutritionistMealPlan(planId, { reason }),
    onSuccess: (_plan, { missionId }) => {
      refreshMission(missionId);
      void queryClient.invalidateQueries({
        queryKey: missionsQueryKeys.mealPlan(missionId),
      });
    },
  });

  const sendMessage = useMutation({
    mutationFn: ({
      missionId,
      content,
    }: {
      missionId: string;
      content: string;
    }) => sendNutritionistMissionMessage(missionId, { content }),
    onSuccess: (_message, { missionId }) => {
      void queryClient.invalidateQueries({
        queryKey: missionsQueryKeys.messages(missionId),
      });
    },
  });
  const markMessagesRead = useMutation({
    mutationFn: markNutritionistMissionMessagesRead,
    onSuccess: (_response, missionId) => {
      void queryClient.invalidateQueries({
        queryKey: missionsQueryKeys.messages(missionId),
      });
    },
  });

  const rateMission = useMutation({
    mutationFn: ({
      missionId,
      input,
    }: {
      missionId: string;
      input: CreateRatingInput;
    }) => rateNutritionistMission(missionId, input),
    onSuccess: (review, { missionId }) => {
      const currentMission = queryClient.getQueryData<MissionResponse>(
        missionsQueryKeys.detail(missionId),
      );
      if (currentMission) {
        queryClient.setQueryData(missionsQueryKeys.detail(missionId), {
          ...currentMission,
          review,
        });
      }
      refreshMission(missionId);
    },
  });

  return {
    selectExecutor,
    switchToPrivate,
    cancel,
    createReport,
    updateReport,
    submitReport,
    attachReport,
    uploadPlan,
    validatePlan,
    rejectPlan,
    sendMessage,
    markMessagesRead,
    rateMission,
  };
}
