import type {
  ConsultationReportRow,
  ReportAttachmentRow,
} from '@nutrilink/database';

import { iso, isoOrNull } from '../../utils/dates';
import type {
  ReportAttachmentResponse,
  ReportBriefResponse,
  ReportResponse,
} from './reports.types';

export function toReportAttachmentResponse(
  row: ReportAttachmentRow,
): ReportAttachmentResponse {
  return {
    id: row.id,
    reportId: row.reportId,
    fileName: row.fileName,
    mimeType: row.mimeType,
    fileSizeBytes: row.fileSizeBytes,
    isAnonymized: row.isAnonymized,
    createdAt: iso(row.createdAt),
  };
}

export function toReportResponse(
  row: ConsultationReportRow,
  attachments: ReportAttachmentRow[] = [],
): ReportResponse {
  return {
    id: row.id,
    patientId: row.patientId,
    prescriberId: row.prescriberId,
    status: row.status,
    patientAge: row.patientAge,
    patientGender: row.patientGender,
    weightKg: Number(row.weightKg),
    heightCm: row.heightCm,
    bmi: Number(row.bmi),
    allergiesIntolerances: [...row.allergiesIntolerances],
    associatedPathologies: [...row.associatedPathologies],
    dietaryBudgetTier: row.dietaryBudgetTier,
    culturalRestrictions: row.culturalRestrictions,
    therapeuticObjectives: row.therapeuticObjectives,
    clinicalObservations: row.clinicalObservations,
    previousPlanIds: [...row.previousPlanIds],
    attachments: attachments.map(toReportAttachmentResponse),
    lockedAt: isoOrNull(row.lockedAt),
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

export function toReportBriefResponse(
  row: ConsultationReportRow,
  attachments: ReportAttachmentRow[] = [],
): ReportBriefResponse {
  const anonymizedAttachments = attachments.filter((att) => att.isAnonymized);

  return {
    id: row.id,
    prescriberId: row.prescriberId,
    patientAge: row.patientAge,
    patientGender: row.patientGender,
    weightKg: Number(row.weightKg),
    heightCm: row.heightCm,
    bmi: Number(row.bmi),
    allergiesIntolerances: [...row.allergiesIntolerances],
    associatedPathologies: [...row.associatedPathologies],
    dietaryBudgetTier: row.dietaryBudgetTier,
    culturalRestrictions: row.culturalRestrictions,
    therapeuticObjectives: row.therapeuticObjectives,
    clinicalObservations: row.clinicalObservations,
    previousPlanIds: [...row.previousPlanIds],
    attachments: anonymizedAttachments.map(toReportAttachmentResponse),
    lockedAt: isoOrNull(row.lockedAt),
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}
