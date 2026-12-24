import { OnpbSection, PharmacyStatus } from '@nutrilink/database';

import { db } from '../lib/db';

export type BuildNutritionistProfileInput = {
  id?: string;
  userId?: string;
  professionalId?: string;
  firstName?: string;
  lastName?: string;
  phoneNumber?: string;
  officeAddress?: string | null;
  city?: string;
  isVerified?: boolean;
  verifiedAt?: Temporal.Instant | null;
  verifiedById?: string | null;
  isAvailable?: boolean;
  defaultFee?: number;
  specialties?: string[];
  biography?: string | null;
  totalExecutedMissions?: number;
  createdAt?: Temporal.Instant;
  updatedAt?: Temporal.Instant;
};

export async function buildNutritionistProfile(
  overrides: BuildNutritionistProfileInput = {},
) {
  return db.orm.public.NutritionistProfile.create({
    id: overrides.id ?? `nprof_${crypto.randomUUID()}`,
    userId: overrides.userId ?? `usr_test_${crypto.randomUUID()}`,
    professionalId: overrides.professionalId ?? `PROF_${crypto.randomUUID()}`,
    firstName: overrides.firstName ?? 'Alice',
    lastName: overrides.lastName ?? 'Dupont',
    phoneNumber: overrides.phoneNumber ?? '0140000000',
    officeAddress: overrides.officeAddress ?? null,
    city: overrides.city ?? 'Cotonou',
    isVerified: overrides.isVerified ?? false,
    verifiedAt: overrides.verifiedAt ?? null,
    verifiedById: overrides.verifiedById ?? null,
    isAvailable: overrides.isAvailable ?? true,
    defaultFee: overrides.defaultFee ?? 5000,
    specialties: overrides.specialties ?? [],
    biography: overrides.biography ?? null,
    totalExecutedMissions: overrides.totalExecutedMissions ?? 0,
    createdAt:
      overrides.createdAt ?? Temporal.Instant.fromEpochMilliseconds(Date.now()),
    updatedAt:
      overrides.updatedAt ?? Temporal.Instant.fromEpochMilliseconds(Date.now()),
  });
}

export type BuildPharmacyInput = {
  id?: string;
  name?: string;
  address?: string;
  city?: string;
  region?: string;
  phoneNumber?: string;
  contactEmail?: string | null;
  status?: PharmacyStatus;
  approvedAt?: Temporal.Instant | null;
  approvedById?: string | null;
  createdAt?: Temporal.Instant;
  updatedAt?: Temporal.Instant;
};

export async function buildPharmacy(overrides: BuildPharmacyInput = {}) {
  return db.orm.public.Pharmacy.create({
    id: overrides.id ?? `pharm_${crypto.randomUUID()}`,
    name: overrides.name ?? 'Officine de test',
    address: overrides.address ?? '123 Rue de la Santé',
    city: overrides.city ?? 'Cotonou',
    region: overrides.region ?? 'Littoral',
    phoneNumber: overrides.phoneNumber ?? '0140000000',
    contactEmail: overrides.contactEmail ?? 'contact@officine.test',
    status: overrides.status ?? PharmacyStatus.PENDING,
    approvedAt: overrides.approvedAt ?? null,
    approvedById: overrides.approvedById ?? null,
    createdAt:
      overrides.createdAt ?? Temporal.Instant.fromEpochMilliseconds(Date.now()),
    updatedAt:
      overrides.updatedAt ?? Temporal.Instant.fromEpochMilliseconds(Date.now()),
  });
}

export type BuildPharmacyMemberInput = {
  id?: string;
  pharmacyId?: string;
  userId?: string;
  onpbRegistrationNumber?: string;
  onpbSection?: OnpbSection;
  onpbRegistrationYear?: number;
  isActive?: boolean;
  createdAt?: Temporal.Instant;
};

export async function buildPharmacyMember(
  overrides: BuildPharmacyMemberInput = {},
) {
  return db.orm.public.PharmacyMember.create({
    id: overrides.id ?? `pmb_${crypto.randomUUID()}`,
    pharmacyId: overrides.pharmacyId ?? `pharm_${crypto.randomUUID()}`,
    userId: overrides.userId ?? `usr_test_${crypto.randomUUID()}`,
    onpbRegistrationNumber:
      overrides.onpbRegistrationNumber ?? `ONPB_${crypto.randomUUID()}`,
    onpbSection: overrides.onpbSection ?? OnpbSection.A,
    onpbRegistrationYear: overrides.onpbRegistrationYear ?? 2015,
    isActive: overrides.isActive ?? true,
    createdAt:
      overrides.createdAt ?? Temporal.Instant.fromEpochMilliseconds(Date.now()),
  });
}
