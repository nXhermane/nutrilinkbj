import {
  MissionStatus,
  MissionType,
  PlanStatus,
  PlanVersionStatus,
} from '@nutrilink/database';

import { db } from '../lib/db';
import { buildUser } from './builders';
import { buildMission } from './missions-builders';

const inst = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms);

/** Empreinte factice au bon format : 64 caractères hexadécimaux. */
function hex64(): string {
  return `${crypto.randomUUID().replaceAll('-', '')}${crypto
    .randomUUID()
    .replaceAll('-', '')}`;
}

export type BuildMealPlanInput = {
  id?: string;
  planNumber?: string;
  missionId?: string;
  status?: PlanStatus;
  qrHmacSignature?: string;
  activeVersionNumber?: number;
  availableAt?: Temporal.Instant | null;
  firstDeliveredAt?: Temporal.Instant | null;
  createdAt?: Temporal.Instant;
  updatedAt?: Temporal.Instant;
};

export async function buildMealPlan(overrides: BuildMealPlanInput = {}) {
  const missionId =
    overrides.missionId ??
    (
      await buildMission({
        type: MissionType.PUBLIC,
        status: MissionStatus.IN_PROGRESS,
      })
    ).id;

  return db.orm.public.MealPlan.create({
    id: overrides.id ?? `mpl_${crypto.randomUUID()}`,
    planNumber:
      overrides.planNumber ?? `PLN-TEST-${crypto.randomUUID().slice(0, 8)}`,
    missionId,
    status: overrides.status ?? PlanStatus.UPLOADED,
    qrHmacSignature: overrides.qrHmacSignature ?? hex64(),
    activeVersionNumber: overrides.activeVersionNumber ?? 1,
    availableAt: overrides.availableAt ?? null,
    firstDeliveredAt: overrides.firstDeliveredAt ?? null,
    createdAt: overrides.createdAt ?? inst(Date.now()),
    updatedAt: overrides.updatedAt ?? inst(Date.now()),
  });
}

export type BuildMealPlanVersionInput = {
  id?: string;
  mealPlanId?: string;
  version?: number;
  rawFilePath?: string;
  watermarkedFilePath?: string | null;
  sha256Checksum?: string;
  fileSizeBytes?: number;
  status?: PlanVersionStatus;
  rejectionReason?: string | null;
  uploadedAt?: Temporal.Instant;
  uploadedById?: string;
  approvedAt?: Temporal.Instant | null;
};

export async function buildMealPlanVersion(
  overrides: BuildMealPlanVersionInput = {},
) {
  const mealPlanId = overrides.mealPlanId ?? (await buildMealPlan()).id;
  const version = overrides.version ?? 1;
  const rawFilePath =
    overrides.rawFilePath ??
    `meal-plans/${mealPlanId}/v${version}/raw_${crypto.randomUUID()}.pdf`;
  const uploadedById = overrides.uploadedById ?? (await buildUser()).id;

  return db.orm.public.MealPlanVersion.create({
    id: overrides.id ?? `mpv_${crypto.randomUUID()}`,
    mealPlanId,
    version,
    rawFilePath,
    watermarkedFilePath:
      overrides.watermarkedFilePath === undefined
        ? rawFilePath
        : overrides.watermarkedFilePath,
    sha256Checksum: overrides.sha256Checksum ?? hex64(),
    fileSizeBytes: overrides.fileSizeBytes ?? 1024,
    status: overrides.status ?? PlanVersionStatus.WATERMARKED,
    rejectionReason: overrides.rejectionReason ?? null,
    uploadedAt: overrides.uploadedAt ?? inst(Date.now()),
    uploadedById,
    approvedAt: overrides.approvedAt ?? null,
  });
}
