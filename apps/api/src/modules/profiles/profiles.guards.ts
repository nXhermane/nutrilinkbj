import {
  PharmacyStatus,
  UserRole,
  type PharmacyMemberRow,
  type PharmacyRow,
} from '@nutrilink/database';

import { db } from '../../lib/db';
import { ForbiddenError } from '../../lib/errors';
import { getMyProfile } from './profiles.service';
import type { NutritionistProfileResponse } from './profiles.types';

const DEFAULT_NUTRITIONIST_FORBIDDEN_MESSAGE =
  'Rôle insuffisant pour gérer des missions';

export async function requireNutritionistProfile(
  userId: string,
  forbiddenMessage = DEFAULT_NUTRITIONIST_FORBIDDEN_MESSAGE,
): Promise<NutritionistProfileResponse> {
  const profile = await getMyProfile(userId);
  if (profile.role !== UserRole.NUTRITIONIST) {
    throw new ForbiddenError(forbiddenMessage);
  }
  if (!profile.nutritionistProfile) {
    throw new ForbiddenError('Profil nutritionniste incomplet');
  }
  return profile.nutritionistProfile;
}

export async function requireActivePharmacy(userId: string): Promise<{
  pharmacy: PharmacyRow;
  member: PharmacyMemberRow;
}> {
  const member = await db.orm.public.PharmacyMember.where({
    userId,
    isActive: true,
  }).first();

  if (!member) {
    throw new ForbiddenError(
      "L'utilisateur n'est rattaché à aucune officine active",
    );
  }

  const pharmacy = await db.orm.public.Pharmacy.where({
    id: member.pharmacyId,
  }).first();

  if (
    !pharmacy ||
    pharmacy.status !== PharmacyStatus.ACTIVE ||
    !member.isActive
  ) {
    throw new ForbiddenError(
      "L'officine n'est pas conventionnée ou n'est plus active",
    );
  }

  return {
    pharmacy: pharmacy as PharmacyRow,
    member: member as PharmacyMemberRow,
  };
}
