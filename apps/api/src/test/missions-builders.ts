import {
  ApplicationStatus,
  MissionStatus,
  MissionType,
  ReviewStatus,
} from '@nutrilink/database';

import { db } from '../lib/db';
import { buildUser } from './builders';
import { buildPatient } from './patients-builders';
import { buildNutritionistProfile } from './profiles-builders';

const inst = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms);

const JOUR_EN_MS = 24 * 60 * 60 * 1000;

export type BuildMissionInput = {
  id?: string;
  missionNumber?: string;
  withdrawalCode?: string;
  patientId?: string;
  prescriberId?: string;
  executorId?: string | null;
  type?: MissionType;
  status?: MissionStatus;
  fixedFee?: number | null;
  submissionDeadline?: Temporal.Instant;
  pickupDate?: Temporal.Instant;
  pickupExpirationDate?: Temporal.Instant;
  pickupCompletedAt?: Temporal.Instant | null;
  specialInstructions?: string | null;
  applicationsDeadline?: Temporal.Instant | null;
  reportId?: string | null;
  assignedAt?: Temporal.Instant | null;
  closedAt?: Temporal.Instant | null;
  createdAt?: Temporal.Instant;
  updatedAt?: Temporal.Instant;
};

async function profilNutritionnisteEquip() {
  const user = await buildUser();
  return buildNutritionistProfile({ userId: user.id });
}

export async function buildMission(overrides: BuildMissionInput = {}) {
  const now = Date.now();
  const prescriberId =
    overrides.prescriberId ?? (await profilNutritionnisteEquip()).id;
  const patientId =
    overrides.patientId ??
    (await buildPatient({ referringNutritionistId: prescriberId })).id;
  const type = overrides.type ?? MissionType.PUBLIC;
  const publique = type === MissionType.PUBLIC;

  return db.orm.public.Mission.create({
    id: overrides.id ?? `mtn_${crypto.randomUUID()}`,
    missionNumber:
      overrides.missionNumber ?? `MIS-TEST-${crypto.randomUUID().slice(0, 8)}`,
    withdrawalCode: `N${crypto.randomUUID().replace(/-/g, '').slice(0, 9).toUpperCase()}`,
    patientId,
    prescriberId,
    executorId: overrides.executorId ?? (publique ? null : prescriberId),
    type,
    status:
      overrides.status ??
      (publique ? MissionStatus.OPEN : MissionStatus.AWAITING_REPORT),
    fixedFee: overrides.fixedFee ?? (publique ? null : 5000),
    submissionDeadline:
      overrides.submissionDeadline ?? inst(now + 7 * JOUR_EN_MS),
    pickupDate: overrides.pickupDate ?? inst(now + 10 * JOUR_EN_MS),
    pickupExpirationDate:
      overrides.pickupExpirationDate ?? inst(now + 40 * JOUR_EN_MS),
    pickupCompletedAt: overrides.pickupCompletedAt ?? null,
    specialInstructions: overrides.specialInstructions ?? null,
    applicationsDeadline:
      overrides.applicationsDeadline ??
      (publique ? inst(now + 5 * 60 * 60 * 1000) : null),
    reportId: overrides.reportId ?? null,
    assignedAt: overrides.assignedAt ?? null,
    closedAt: overrides.closedAt ?? null,
    createdAt: overrides.createdAt ?? inst(now),
    updatedAt: overrides.updatedAt ?? inst(now),
  });
}

export type BuildApplicationInput = {
  id?: string;
  missionId?: string;
  nutritionistId?: string;
  proposedPrice?: number;
  ratingSnapshot?: string;
  status?: ApplicationStatus;
  coverNote?: string | null;
  decidedAt?: Temporal.Instant | null;
  createdAt?: Temporal.Instant;
};

export async function buildApplication(overrides: BuildApplicationInput = {}) {
  return db.orm.public.Application.create({
    id: overrides.id ?? `cnd_${crypto.randomUUID()}`,
    missionId: overrides.missionId ?? (await buildMission()).id,
    nutritionistId:
      overrides.nutritionistId ?? (await profilNutritionnisteEquip()).id,
    proposedPrice: overrides.proposedPrice ?? 5000,
    ratingSnapshot: overrides.ratingSnapshot ?? '0.00',
    status: overrides.status ?? ApplicationStatus.SUBMITTED,
    coverNote: overrides.coverNote ?? null,
    decidedAt: overrides.decidedAt ?? null,
    createdAt: overrides.createdAt ?? inst(Date.now()),
  });
}

export type BuildReviewInput = {
  id?: string;
  missionId?: string;
  prescriberId?: string;
  executorId?: string;
  overallRating?: number;
  accuracyRating?: number;
  budgetComplianceRating?: number;
  clarityRating?: number;
  deadlineRating?: number;
  comment?: string | null;
  status?: ReviewStatus;
  createdAt?: Temporal.Instant;
};

export async function buildReview(overrides: BuildReviewInput = {}) {
  return db.orm.public.Review.create({
    id: overrides.id ?? `rev_${crypto.randomUUID()}`,
    missionId: overrides.missionId ?? (await buildMission()).id,
    prescriberId:
      overrides.prescriberId ?? (await profilNutritionnisteEquip()).id,
    executorId: overrides.executorId ?? (await profilNutritionnisteEquip()).id,
    overallRating: overrides.overallRating ?? 5,
    accuracyRating: overrides.accuracyRating ?? 5,
    budgetComplianceRating: overrides.budgetComplianceRating ?? 5,
    clarityRating: overrides.clarityRating ?? 5,
    deadlineRating: overrides.deadlineRating ?? 5,
    comment: overrides.comment ?? null,
    status: overrides.status ?? ReviewStatus.PUBLISHED,
    createdAt: overrides.createdAt ?? inst(Date.now()),
  });
}

export type BuildMessageInput = {
  id?: string;
  missionId?: string;
  senderId?: string;
  content?: string;
  isRead?: boolean;
  readAt?: Temporal.Instant | null;
  createdAt?: Temporal.Instant;
};

export async function buildMessage(overrides: BuildMessageInput = {}) {
  return db.orm.public.MissionMessage.create({
    id: overrides.id ?? `msg_${crypto.randomUUID()}`,
    missionId: overrides.missionId ?? (await buildMission()).id,
    senderId: overrides.senderId ?? (await buildUser()).id,
    content: overrides.content ?? 'message de test',
    isRead: overrides.isRead ?? false,
    readAt: overrides.readAt ?? null,
    createdAt: overrides.createdAt ?? inst(Date.now()),
  });
}
