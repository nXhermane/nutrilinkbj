import type {
  ApplicationRow,
  MissionRow,
  ReviewRow,
} from '@nutrilink/database';

import { iso, isoOrNull } from '../../utils/dates';
import type {
  ApplicationListItemResponse,
  ApplicationResponse,
} from './application/application.types';
import { toReviewResponse } from './collaboration/collaboration.mappers';
import type {
  MissionResponse,
  MissionView,
  PublicMissionResponse,
} from './missions.types';

export type ExtendedMissionRow = Pick<
  MissionRow,
  | 'id'
  | 'missionNumber'
  | 'patientId'
  | 'prescriberId'
  | 'executorId'
  | 'reportId'
  | 'type'
  | 'status'
  | 'fixedFee'
  | 'withdrawalCode'
  | 'submissionDeadline'
  | 'pickupCompletedAt'
  | 'pickupDate'
  | 'pickupExpirationDate'
  | 'applicationsDeadline'
  | 'closedAt'
  | 'specialInstructions'
  | 'assignedAt'
  | 'createdAt'
  | 'updatedAt'
> & {
  patient: {
    pseudonym: string;
  } | null;
  executor: {
    firstName: string;
    lastName: string;
    user: {
      email: string;
      image: string | null;
    };
  } | null;
  prescriber: {
    firstName: string;
    lastName: string;
    user: {
      email: string;
      image: string | null;
    };
  } | null;
  review?: ReviewRow | null;
};

export type PublicMissionRow = ExtendedMissionRow & {
  applications: Pick<ApplicationRow, 'nutritionistId'>[];
};

export function toMissionResponse(
  row: ExtendedMissionRow,
  view: MissionView,
): MissionResponse {
  const base: MissionResponse = {
    id: row.id,
    missionNumber: row.missionNumber,
    patientId: row.patientId,
    prescriberId: row.prescriberId,
    executorId: row.executorId,
    reportId: row.reportId,
    type: row.type,
    status: row.status,
    fixedFee: row.fixedFee,
    withdrawalCode: row.withdrawalCode,
    submissionDeadline: iso(row.submissionDeadline),
    pickupDate: iso(row.pickupDate),
    pickupExpirationDate: iso(row.pickupExpirationDate),
    pickupCompletedAt: isoOrNull(row.pickupCompletedAt),
    specialInstructions: row.specialInstructions,
    applicationsDeadline: isoOrNull(row.applicationsDeadline),
    assignedAt: isoOrNull(row.assignedAt),
    closedAt: isoOrNull(row.closedAt),
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
    patient: row.patient,
    executor: row.executor
      ? {
          firstName: row.executor.firstName,
          lastName: row.executor.lastName,
          email: row.executor.user.email,
          image: row.executor.user.image,
        }
      : null,
    prescriber: row.prescriber
      ? {
          firstName: row.prescriber.firstName,
          lastName: row.prescriber.lastName,
          email: row.prescriber.user.email,
          image: row.prescriber.user.image,
        }
      : null,
    review: row.review ? toReviewResponse(row.review) : null,
  };

  if (view === 'prescriber') return base;

  return {
    ...base,
    patientId: null,
    patient: null,
    withdrawalCode: null,
    // Les évaluations sont confidentielles entre le prescripteur et la plateforme.
    review: null,
  };
}

export function toPublicMissionResponse(
  row: PublicMissionRow,
  nutritionistId: string,
): PublicMissionResponse {
  return {
    ...toMissionResponse(row, 'executor'),
    hasApplied: row.applications.some(
      (application) => application.nutritionistId === nutritionistId,
    ),
  };
}

export function toApplicationResponse(
  row: ApplicationRow,
): ApplicationResponse {
  return {
    id: row.id,
    missionId: row.missionId,
    nutritionistId: row.nutritionistId,
    proposedPrice: row.proposedPrice,
    ratingSnapshot: Number(row.ratingSnapshot),
    status: row.status,
    coverNote: row.coverNote,
    createdAt: iso(row.createdAt),
    decidedAt: isoOrNull(row.decidedAt),
  };
}

export type ApplicationWithNutritionistRow = ApplicationRow & {
  nutritionist: {
    firstName: string;
    lastName: string;
    biography: string | null;
    totalExecutedMissions: number;
    user: {
      image: string | null;
    };
  };
};

export function toApplicationListItemResponse(
  row: ApplicationWithNutritionistRow,
): ApplicationListItemResponse {
  return {
    ...toApplicationResponse(row),
    nutritionist: {
      firstName: row.nutritionist.firstName,
      lastName: row.nutritionist.lastName,
      biography: row.nutritionist.biography,
      totalExecutedMissions: row.nutritionist.totalExecutedMissions,
      image: row.nutritionist.user.image,
    },
  };
}
