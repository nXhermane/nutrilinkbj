import { describe, expect, it } from 'bun:test';

import type { PharmacyMemberRow, PharmacyRow } from '@nutrilink/database';
import { OnpbSection, PharmacyStatus, UserStatus } from '@nutrilink/database';

import {
  ExtendedNutritionistProfileRow,
  toNutritionistProfileResponse,
  toPharmacyMemberResponse,
  toPharmacyResponse,
} from './profiles.mappers';

const INSTANT_EPOCH_MS = 1_700_000_000_000;
const INSTANT_ISO = '2023-11-14T22:13:20Z';

function instant(): Temporal.Instant {
  return Temporal.Instant.fromEpochMilliseconds(INSTANT_EPOCH_MS);
}

function nutritionistRow(
  overrides: Partial<ExtendedNutritionistProfileRow> = {},
): ExtendedNutritionistProfileRow {
  return {
    id: 'nprof_1',
    userId: 'usr_1',
    professionalId: 'PROF_1',
    firstName: 'Alice',
    lastName: 'Dupont',
    phoneNumber: '0140000000',
    officeAddress: null,
    city: 'Cotonou',
    isVerified: false,
    verifiedAt: null,
    verifiedById: null,
    isAvailable: true,
    defaultFee: 5000,
    specialties: ['nutrition clinique'],
    biography: null,
    totalExecutedMissions: 3,
    createdAt: instant(),
    updatedAt: instant(),
    user: null,
    receivedReviews: null,
    ...overrides,
  };
}

function pharmacyRow(overrides: Partial<PharmacyRow> = {}): PharmacyRow {
  return {
    id: 'pharm_1',
    name: 'Officine de test',
    address: '123 Rue de la Santé',
    city: 'Cotonou',
    region: 'Littoral',
    phoneNumber: '0140000000',
    contactEmail: 'contact@officine.test',
    status: PharmacyStatus.PENDING,
    approvedAt: null,
    approvedById: null,
    createdAt: instant(),
    updatedAt: instant(),
    ...overrides,
  } as PharmacyRow;
}

function membershipRow(
  overrides: Partial<PharmacyMemberRow> = {},
): PharmacyMemberRow {
  return {
    id: 'pmb_1',
    pharmacyId: 'pharm_1',
    userId: 'usr_1',
    onpbRegistrationNumber: 'ONPB-00123',
    onpbSection: OnpbSection.A,
    onpbRegistrationYear: 2015,
    isActive: true,
    createdAt: instant(),
    ...overrides,
  } as PharmacyMemberRow;
}

describe('profiles.mappers — toNutritionistProfileResponse', () => {
  it('convertit createdAt/updatedAt en ISO et conserve verifiedAt null', () => {
    const response = toNutritionistProfileResponse(nutritionistRow());

    expect(response.createdAt).toBe(INSTANT_ISO);
    expect(response.updatedAt).toBe(INSTANT_ISO);
    expect(response.verifiedAt).toBeNull();
  });

  it('convertit verifiedAt en ISO quand il est présent', () => {
    const response = toNutritionistProfileResponse(
      nutritionistRow({ verifiedAt: instant() }),
    );

    expect(response.verifiedAt).toBe(INSTANT_ISO);
  });

  it('copie specialties dans un nouveau tableau et restitue les autres champs', () => {
    const row = nutritionistRow();
    const response = toNutritionistProfileResponse(row);

    expect(response.specialties).toEqual(row.specialties as string[]);
    expect(response.specialties).not.toBe(row.specialties as string[]);
    expect(response.id).toBe('nprof_1');
    expect(response.professionalId).toBe('PROF_1');
    expect(response.firstName).toBe('Alice');
    expect(response.defaultFee).toBe(5000);
    expect(response.totalExecutedMissions).toBe(3);
  });

  it('restitue le statut de l’utilisateur inclus dans le profil', () => {
    const response = toNutritionistProfileResponse(
      nutritionistRow({
        user: {
          email: 'alice.nutrition@nutrilink.test',
          image: null,
          status: UserStatus.SUSPENDED,
        },
      }),
    );

    expect(response.user).toStrictEqual({
      email: 'alice.nutrition@nutrilink.test',
      image: null,
      status: UserStatus.SUSPENDED,
    });
  });
});

describe('profiles.mappers — toPharmacyResponse', () => {
  it('approuvedAt null reste null et les dates deviennent ISO', () => {
    const response = toPharmacyResponse(pharmacyRow());

    expect(response.approvedAt).toBeNull();
    expect(response.createdAt).toBe(INSTANT_ISO);
    expect(response.updatedAt).toBe(INSTANT_ISO);
    expect(response.status).toBe(PharmacyStatus.PENDING);
    expect(response).not.toHaveProperty('licenseNumber');
  });

  it('convertit approvedAt en ISO quand la pharmacie est approuvée', () => {
    const response = toPharmacyResponse(
      pharmacyRow({
        status: PharmacyStatus.ACTIVE,
        approvedAt: instant(),
        approvedById: 'usr_admin',
      }),
    );

    expect(response.approvedAt).toBe(INSTANT_ISO);
    expect(response.approvedById).toBe('usr_admin');
  });
});

describe('profiles.mappers — toPharmacyMemberResponse', () => {
  it('convertit createdAt en ISO et restitue les champs ONPB du membre', () => {
    const response = toPharmacyMemberResponse(membershipRow());

    expect(response.id).toBe('pmb_1');
    expect(response.pharmacyId).toBe('pharm_1');
    expect(response.userId).toBe('usr_1');
    expect(response.onpbRegistrationNumber).toBe('ONPB-00123');
    expect(response.onpbSection).toBe(OnpbSection.A);
    expect(response.onpbRegistrationYear).toBe(2015);
    expect(response.isActive).toBe(true);
    expect(response.createdAt).toBe(INSTANT_ISO);
  });
});
