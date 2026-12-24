import type {
  AttachReportInput,
  CreateMissionInput,
  CreateMessageInput,
  CreateRatingInput,
  ReportDraftInput,
  RejectMealPlanInput,
  SelectExecutorInput,
  SwitchToPrivateInput,
  UploadMealPlanInput,
} from '@nutrilink/api/schemas';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export async function createNutritionistMission(input: CreateMissionInput) {
  return unwrap(await api.missions.post(input));
}

export async function selectNutritionistMissionExecutor(
  missionId: string,
  input: SelectExecutorInput,
) {
  return unwrap(await api.missions({ id: missionId }).select.post(input));
}

export async function switchNutritionistMissionToPrivate(
  missionId: string,
  input: SwitchToPrivateInput,
) {
  return unwrap(
    await api.missions({ id: missionId })['switch-to-private'].post(input),
  );
}

export async function cancelNutritionistMission(missionId: string) {
  return unwrap(await api.missions({ id: missionId }).cancel.post());
}

export async function createNutritionistReport(input: ReportDraftInput) {
  return unwrap(await api.reports.post(input));
}

export async function updateNutritionistReport(
  reportId: string,
  input: ReportDraftInput,
) {
  return unwrap(await api.reports({ id: reportId }).put(input));
}

export async function submitNutritionistReport(reportId: string) {
  return unwrap(await api.reports({ id: reportId }).submit.post());
}

export async function attachNutritionistReport(
  reportId: string,
  input: AttachReportInput,
) {
  return unwrap(await api.reports({ id: reportId }).attach.post(input));
}

export async function uploadNutritionistMealPlan(
  missionId: string,
  input: UploadMealPlanInput,
) {
  return unwrap(
    await api['meal-plans'].missions({ missionId }).upload.post(input),
  );
}

export async function validateNutritionistMealPlan(planId: string) {
  return unwrap(await api['meal-plans']({ id: planId }).validate.post());
}

export async function rejectNutritionistMealPlan(
  planId: string,
  input: RejectMealPlanInput,
) {
  return unwrap(await api['meal-plans']({ id: planId }).reject.post(input));
}

export async function sendNutritionistMissionMessage(
  missionId: string,
  input: CreateMessageInput,
) {
  return unwrap(await api.missions({ id: missionId }).messages.post(input));
}

export async function markNutritionistMissionMessagesRead(missionId: string) {
  return unwrap(await api.missions({ id: missionId }).messages.read.post());
}

export async function rateNutritionistMission(
  missionId: string,
  input: CreateRatingInput,
) {
  return unwrap(await api.missions({ id: missionId }).rating.post(input));
}
