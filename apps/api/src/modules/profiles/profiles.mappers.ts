import type {
  NutritionistProfileRow,
  PharmacyMemberRow,
  PharmacyRow,
  UserStatus,
} from '@nutrilink/database';

import { isoOrNull, iso } from '../../utils/dates';
import type {
  NutritionistProfileResponse,
  PharmacyMemberResponse,
  PharmacyResponse,
} from './profiles.types';

export type ExtendedNutritionistProfileRow = Pick<
  NutritionistProfileRow,
  | 'id'
  | 'userId'
  | 'professionalId'
  | 'firstName'
  | 'lastName'
  | 'phoneNumber'
  | 'officeAddress'
  | 'city'
  | 'isVerified'
  | 'verifiedAt'
  | 'verifiedById'
  | 'isAvailable'
  | 'defaultFee'
  | 'specialties'
  | 'biography'
  | 'totalExecutedMissions'
  | 'createdAt'
  | 'updatedAt'
> & {
  user?: { email: string; image: string | null; status: UserStatus } | null;
  receivedReviews?: number | null;
};

export function toNutritionistProfileResponse(
  row: ExtendedNutritionistProfileRow,
): NutritionistProfileResponse {
  const { receivedReviews, ...base } = row;
  const rawRating = receivedReviews ? Number(receivedReviews) : 0;
  const rating = Number(rawRating.toFixed(1));
  return {
    ...base,
    user: base.user ?? null,
    rating,
    specialties: [...row.specialties],
    verifiedAt: isoOrNull(row.verifiedAt),
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

export function toPharmacyResponse(row: PharmacyRow): PharmacyResponse {
  return {
    ...row,
    approvedAt: isoOrNull(row.approvedAt),
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

export function toPharmacyMemberResponse(
  row: PharmacyMemberRow,
): PharmacyMemberResponse {
  return {
    ...row,
    createdAt: iso(row.createdAt),
  };
}
