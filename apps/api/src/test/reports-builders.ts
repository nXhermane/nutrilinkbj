import { BudgetTier, Gender, ReportStatus } from '@nutrilink/database';

import { db } from '../lib/db';
import { buildPatient } from './patients-builders';
import { buildNutritionistProfile } from './profiles-builders';

const inst = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms);

export type BuildReportInput = {
  id?: string;
  patientId?: string;
  prescriberId?: string;
  status?: ReportStatus;
  patientAge?: number;
  patientGender?: Gender;
  weightKg?: string;
  heightCm?: number;
  bmi?: string;
  allergiesIntolerances?: string[];
  associatedPathologies?: string[];
  dietaryBudgetTier?: BudgetTier;
  culturalRestrictions?: string | null;
  therapeuticObjectives?: string;
  clinicalObservations?: string;
  previousPlanIds?: string[];
  lockedAt?: Temporal.Instant | null;
  createdAt?: Temporal.Instant;
  updatedAt?: Temporal.Instant;
};

export async function buildReport(overrides: BuildReportInput = {}) {
  const prescriberId =
    overrides.prescriberId ?? (await buildNutritionistProfile()).id;
  const patientId =
    overrides.patientId ??
    (await buildPatient({ referringNutritionistId: prescriberId })).id;

  return db.orm.public.ConsultationReport.create({
    id: overrides.id ?? `rpt_${crypto.randomUUID()}`,
    patientId,
    prescriberId,
    status: overrides.status ?? ReportStatus.DRAFT,
    patientAge: overrides.patientAge ?? 42,
    patientGender: overrides.patientGender ?? Gender.FEMALE,
    weightKg: overrides.weightKg ?? '70.50',
    heightCm: overrides.heightCm ?? 168,
    bmi: overrides.bmi ?? '25.00',
    allergiesIntolerances: overrides.allergiesIntolerances ?? ['Lactose'],
    associatedPathologies: overrides.associatedPathologies ?? [
      'Diabete_Type_2',
    ],
    dietaryBudgetTier: overrides.dietaryBudgetTier ?? BudgetTier.MEDIUM,
    culturalRestrictions: overrides.culturalRestrictions ?? null,
    therapeuticObjectives:
      overrides.therapeuticObjectives ?? 'Rééquilibrage lipidique',
    clinicalObservations:
      overrides.clinicalObservations ?? 'Habitudes alimentaires à revoir',
    previousPlanIds: overrides.previousPlanIds ?? [],
    lockedAt: overrides.lockedAt ?? null,
    createdAt: overrides.createdAt ?? inst(Date.now()),
    updatedAt: overrides.updatedAt ?? inst(Date.now()),
  });
}

export type BuildReportAttachmentInput = {
  id?: string;
  reportId?: string;
  fileName?: string;
  storagePath?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  isAnonymized?: boolean;
  createdAt?: Temporal.Instant;
};

export async function buildReportAttachment(
  overrides: BuildReportAttachmentInput = {},
) {
  const reportId = overrides.reportId ?? (await buildReport()).id;

  return db.orm.public.ReportAttachment.create({
    id: overrides.id ?? `att_${crypto.randomUUID()}`,
    reportId,
    fileName: overrides.fileName ?? 'bilan.pdf',
    storagePath:
      overrides.storagePath ??
      `reports/${reportId}/attachments/${crypto.randomUUID()}.pdf`,
    mimeType: overrides.mimeType ?? 'application/pdf',
    fileSizeBytes: overrides.fileSizeBytes ?? 1024,
    isAnonymized: overrides.isAnonymized ?? false,
    createdAt: overrides.createdAt ?? inst(Date.now()),
  });
}
