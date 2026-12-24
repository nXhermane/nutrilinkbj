import type { MealPlanRow, MealPlanVersionRow } from '@nutrilink/database';
import { PlanStatus } from '@nutrilink/database/enums';

import { iso, isoOrNull } from '../../utils/dates';
import {
  PlanVerificationStatus,
  type MealPlanResponse,
  type MealPlanVersionResponse,
  type PublicPlanVerificationResponse,
} from './meal-plans.types';

export function toMealPlanVersionResponse(
  version: MealPlanVersionRow,
): MealPlanVersionResponse {
  return {
    id: version.id,
    version: version.version,
    hasWatermarkedDocument: Boolean(version.watermarkedFilePath),
    sha256Checksum: version.sha256Checksum,
    fileSizeBytes: version.fileSizeBytes,
    status: version.status,
    rejectionReason: version.rejectionReason ?? null,
    uploadedAt: iso(version.uploadedAt),
    approvedAt: isoOrNull(version.approvedAt),
  };
}

export type ExtendedMealPlanRow = Pick<
  MealPlanRow,
  | 'activeVersionNumber'
  | 'availableAt'
  | 'createdAt'
  | 'firstDeliveredAt'
  | 'id'
  | 'missionId'
  | 'planNumber'
  | 'qrHmacSignature'
  | 'status'
  | 'updatedAt'
> & {
  mission: {
    missionNumber: string;
    patient: {
      pseudonym: string;
    } | null;
    review: {
      overallRating: number;
    } | null;
  } | null;
};

export function toMealPlanResponse(
  plan: ExtendedMealPlanRow,
  versions: MealPlanVersionRow[] = [],
): MealPlanResponse {
  const mappedVersions = versions.map(toMealPlanVersionResponse);
  const activeVersion =
    mappedVersions.find((v) => v.version === plan.activeVersionNumber) ?? null;

  return {
    id: plan.id,
    planNumber: plan.planNumber,
    missionId: plan.missionId,
    status: plan.status,
    qrHmacSignature: plan.qrHmacSignature,
    activeVersionNumber: plan.activeVersionNumber,
    availableAt: isoOrNull(plan.availableAt),
    firstDeliveredAt: isoOrNull(plan.firstDeliveredAt),
    createdAt: iso(plan.createdAt),
    updatedAt: iso(plan.updatedAt),
    activeVersion,
    versions: mappedVersions,
    mission: {
      missionNumber: plan.mission?.missionNumber ?? '',
      rating: plan.mission?.review?.overallRating ?? null,
    },
    patient: plan.mission?.patient
      ? {
          pseudonym: plan.mission.patient.pseudonym,
        }
      : null,
  };
}

export function toPublicPlanVerificationResponse(
  plan: MealPlanRow | null,
): PublicPlanVerificationResponse {
  if (!plan) {
    return { status: PlanVerificationStatus.UNKNOWN };
  }

  if (plan.status === PlanStatus.REVOKED) {
    return {
      status: PlanVerificationStatus.REVOKED,
      planNumber: plan.planNumber,
      issuedAt: iso(plan.createdAt),
    };
  }

  return {
    status: PlanVerificationStatus.AUTHENTIC,
    planNumber: plan.planNumber,
    issuedAt: iso(plan.createdAt),
    deliveredAt: isoOrNull(plan.firstDeliveredAt),
  };
}
