// oxlint-disable no-await-in-loop
import {
  OnpbSection,
  PharmacyStatus,
  UserRole,
  UserStatus,
} from '@nutrilink/database';

import type { DbClient } from '../lib/db';

const LOCAL_DATABASE_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

export const DEMO_NUTRITIONISTS = [
  {
    id: 'demo-nutritionist-001',
    userId: 'demo-user-nutritionist-001',
    email: 'nutritionist.demo.001@nutrilink.test',
    name: 'Aïcha Demo',
    professionalId: 'DEMO-NUT-001',
    firstName: 'Aïcha',
    lastName: 'Demo',
    phoneNumber: '+229 01 40 00 00 01',
    officeAddress: 'Quartier Démonstration',
    city: 'Cotonou',
    isVerified: true,
    isAvailable: true,
    defaultFee: 15000,
    specialties: ['Diabétologie', 'Nutrition clinique'],
    biography: 'Profil fictif destiné aux démonstrations locales.',
    totalExecutedMissions: 24,
  },
  {
    id: 'demo-nutritionist-002',
    userId: 'demo-user-nutritionist-002',
    email: 'nutritionist.demo.002@nutrilink.test',
    name: 'Benoît Demo',
    professionalId: 'DEMO-NUT-002',
    firstName: 'Benoît',
    lastName: 'Demo',
    phoneNumber: '+229 01 40 00 00 02',
    officeAddress: 'Quartier Démonstration',
    city: 'Porto-Novo',
    isVerified: false,
    isAvailable: true,
    defaultFee: 12000,
    specialties: ['Pédiatrie'],
    biography: 'Profil fictif destiné aux démonstrations locales.',
    totalExecutedMissions: 3,
  },
  {
    id: 'demo-nutritionist-003',
    userId: 'demo-user-nutritionist-003',
    email: 'nutritionist.demo.003@nutrilink.test',
    name: 'Clarisse Demo',
    professionalId: 'DEMO-NUT-003',
    firstName: 'Clarisse',
    lastName: 'Demo',
    phoneNumber: '+229 01 40 00 00 03',
    officeAddress: 'Quartier Démonstration',
    city: 'Abomey-Calavi',
    isVerified: true,
    isAvailable: false,
    defaultFee: 18000,
    specialties: ['Sport', 'Gestion du poids', 'Nutrition clinique'],
    biography: 'Profil fictif destiné aux démonstrations locales.',
    totalExecutedMissions: 41,
  },
  {
    id: 'demo-nutritionist-004',
    userId: 'demo-user-nutritionist-004',
    email: 'nutritionist.demo.004@nutrilink.test',
    name: 'David Demo',
    professionalId: 'DEMO-NUT-004',
    firstName: 'David',
    lastName: 'Demo',
    phoneNumber: '+229 01 40 00 00 04',
    officeAddress: 'Quartier Démonstration',
    city: 'Parakou',
    isVerified: true,
    isAvailable: true,
    defaultFee: 14000,
    specialties: ['Néphrologie'],
    biography: 'Profil fictif destiné aux démonstrations locales.',
    totalExecutedMissions: 16,
  },
  {
    id: 'demo-nutritionist-005',
    userId: 'demo-user-nutritionist-005',
    email: 'nutritionist.demo.005@nutrilink.test',
    name: 'Estelle Demo',
    professionalId: 'DEMO-NUT-005',
    firstName: 'Estelle',
    lastName: 'Demo',
    phoneNumber: '+229 01 40 00 00 05',
    officeAddress: 'Quartier Démonstration',
    city: 'Ouidah',
    isVerified: false,
    isAvailable: false,
    defaultFee: 11000,
    specialties: [],
    biography: null,
    totalExecutedMissions: 0,
  },
  {
    id: 'demo-nutritionist-006',
    userId: 'demo-user-nutritionist-006',
    email: 'nutritionist.demo.006@nutrilink.test',
    name: 'Félix Demo',
    professionalId: 'DEMO-NUT-006',
    firstName: 'Félix',
    lastName: 'Demo',
    phoneNumber: '+229 01 40 00 00 06',
    officeAddress: 'Quartier Démonstration',
    city: 'Cotonou',
    isVerified: true,
    isAvailable: true,
    defaultFee: 16000,
    specialties: ['Cardiologie', 'Diabétologie'],
    biography: 'Profil fictif destiné aux démonstrations locales.',
    totalExecutedMissions: 32,
  },
  {
    id: 'demo-nutritionist-007',
    userId: 'demo-user-nutritionist-007',
    email: 'nutritionist.demo.007@nutrilink.test',
    name: 'Grâce Demo',
    professionalId: 'DEMO-NUT-007',
    firstName: 'Grâce',
    lastName: 'Demo',
    phoneNumber: '+229 01 40 00 00 07',
    officeAddress: 'Quartier Démonstration',
    city: 'Bohicon',
    isVerified: true,
    isAvailable: true,
    defaultFee: 13000,
    specialties: ['Santé maternelle'],
    biography: 'Profil fictif destiné aux démonstrations locales.',
    totalExecutedMissions: 8,
  },
  {
    id: 'demo-nutritionist-008',
    userId: 'demo-user-nutritionist-008',
    email: 'nutritionist.demo.008@nutrilink.test',
    name: 'Hervé Demo',
    professionalId: 'DEMO-NUT-008',
    firstName: 'Hervé',
    lastName: 'Demo',
    phoneNumber: '+229 01 40 00 00 08',
    officeAddress: 'Quartier Démonstration',
    city: 'Natitingou',
    isVerified: false,
    isAvailable: true,
    defaultFee: 15000,
    specialties: ['Pédiatrie', 'Allergies alimentaires'],
    biography: 'Profil fictif destiné aux démonstrations locales.',
    totalExecutedMissions: 5,
  },
  {
    id: 'demo-nutritionist-009',
    userId: 'demo-user-nutritionist-009',
    email: 'nutritionist.demo.009@nutrilink.test',
    name: 'Inès Demo',
    professionalId: 'DEMO-NUT-009',
    firstName: 'Inès',
    lastName: 'Demo',
    phoneNumber: '+229 01 40 00 00 09',
    officeAddress: 'Quartier Démonstration',
    city: 'Lokossa',
    isVerified: true,
    isAvailable: false,
    defaultFee: 17000,
    specialties: ['Nutrition gériatrique'],
    biography: 'Profil fictif destiné aux démonstrations locales.',
    totalExecutedMissions: 19,
  },
  {
    id: 'demo-nutritionist-010',
    userId: 'demo-user-nutritionist-010',
    email: 'nutritionist.demo.010@nutrilink.test',
    name: 'Julien Demo',
    professionalId: 'DEMO-NUT-010',
    firstName: 'Julien',
    lastName: 'Demo',
    phoneNumber: '+229 01 40 00 00 10',
    officeAddress: 'Quartier Démonstration',
    city: 'Cotonou',
    isVerified: true,
    isAvailable: true,
    defaultFee: 14500,
    specialties: ['Sport'],
    biography: 'Profil fictif destiné aux démonstrations locales.',
    totalExecutedMissions: 12,
  },
  {
    id: 'demo-nutritionist-011',
    userId: 'demo-user-nutritionist-011',
    email: 'nutritionist.demo.011@nutrilink.test',
    name: 'Khadija Demo',
    professionalId: 'DEMO-NUT-011',
    firstName: 'Khadija',
    lastName: 'Demo',
    phoneNumber: '+229 01 40 00 00 11',
    officeAddress: 'Quartier Démonstration',
    city: 'Allada',
    isVerified: false,
    isAvailable: true,
    defaultFee: 12500,
    specialties: ['Nutrition clinique', 'Santé maternelle'],
    biography: 'Profil fictif destiné aux démonstrations locales.',
    totalExecutedMissions: 2,
  },
  {
    id: 'demo-nutritionist-012',
    userId: 'demo-user-nutritionist-012',
    email: 'nutritionist.demo.012@nutrilink.test',
    name: 'Lionel Demo',
    professionalId: 'DEMO-NUT-012',
    firstName: 'Lionel',
    lastName: 'Demo',
    phoneNumber: '+229 01 40 00 00 12',
    officeAddress: 'Quartier Démonstration',
    city: 'Porto-Novo',
    isVerified: true,
    isAvailable: true,
    defaultFee: 15500,
    specialties: ['Diabétologie', 'Néphrologie'],
    biography: 'Profil fictif destiné aux démonstrations locales.',
    totalExecutedMissions: 27,
  },
] as const;

export const DEMO_ADMIN = {
  id: 'demo-user-admin-001',
  email: 'admin.demo@nutrilink.test',
  name: 'Admin Demo',
  role: UserRole.ADMIN,
} as const;

// Les villes reprennent celles du jeu nutritionniste afin que les deux jeux
// restent complémentaires pour une future démonstration de mission.
export const DEMO_PHARMACIES = [
  {
    id: 'demo-pharmacy-001',
    name: 'Pharmacie du Littoral',
    address: '12 avenue de la République',
    city: 'Cotonou',
    region: 'Littoral',
    phoneNumber: '+229 01 50 00 00 01',
    contactEmail: 'pharmacie.001.demo@nutrilink.test',
    status: PharmacyStatus.ACTIVE,
  },
  {
    id: 'demo-pharmacy-002',
    name: 'Pharmacie de la Marina',
    address: '8 boulevard de la Marine',
    city: 'Cotonou',
    region: 'Littoral',
    phoneNumber: '+229 01 50 00 00 02',
    contactEmail: 'pharmacie.002.demo@nutrilink.test',
    status: PharmacyStatus.ACTIVE,
  },
  {
    id: 'demo-pharmacy-003',
    name: 'Pharmacie du Port',
    address: '4 rue du Port',
    city: 'Porto-Novo',
    region: 'Ouémé',
    phoneNumber: '+229 01 50 00 00 03',
    contactEmail: 'pharmacie.003.demo@nutrilink.test',
    status: PharmacyStatus.ACTIVE,
  },
  {
    id: 'demo-pharmacy-004',
    name: 'Pharmacie de l’Atlantique',
    address: '21 route de Cotonou',
    city: 'Abomey-Calavi',
    region: 'Atlantique',
    phoneNumber: '+229 01 50 00 00 04',
    contactEmail: 'pharmacie.004.demo@nutrilink.test',
    status: PharmacyStatus.ACTIVE,
  },
  {
    id: 'demo-pharmacy-005',
    name: 'Pharmacie des Palmiers',
    address: '3 place du Marché',
    city: 'Ouidah',
    region: 'Atlantique',
    phoneNumber: '+229 01 50 00 00 05',
    contactEmail: 'pharmacie.005.demo@nutrilink.test',
    status: PharmacyStatus.PENDING,
  },
  {
    id: 'demo-pharmacy-006',
    name: 'Pharmacie du Borgou',
    address: '15 avenue de l’Indépendance',
    city: 'Parakou',
    region: 'Borgou',
    phoneNumber: '+229 01 50 00 00 06',
    contactEmail: 'pharmacie.006.demo@nutrilink.test',
    status: PharmacyStatus.PENDING,
  },
  {
    id: 'demo-pharmacy-007',
    name: 'Pharmacie du Zou',
    address: '7 rue des Écoles',
    city: 'Bohicon',
    region: 'Zou',
    phoneNumber: '+229 01 50 00 00 07',
    contactEmail: 'pharmacie.007.demo@nutrilink.test',
    status: PharmacyStatus.SUSPENDED,
  },
  {
    id: 'demo-pharmacy-008',
    name: 'Pharmacie de la Donga',
    address: '9 avenue du Nord',
    city: 'Natitingou',
    region: 'Donga',
    phoneNumber: '+229 01 50 00 00 08',
    contactEmail: 'pharmacie.008.demo@nutrilink.test',
    status: PharmacyStatus.REVOKED,
  },
] as const;

export const DEMO_PHARMACY_MEMBERS = [
  {
    id: 'demo-pharmacy-member-001',
    userId: 'demo-user-pharmacy-001',
    email: 'pharmacy.member.001@nutrilink.test',
    firstName: 'Aminatou',
    lastName: 'Demo',
    pharmacyId: 'demo-pharmacy-001',
    onpbRegistrationNumber: 'DEMO-ONPB-001',
    onpbSection: OnpbSection.A,
    onpbRegistrationYear: 2016,
    isActive: true,
  },
  {
    id: 'demo-pharmacy-member-002',
    userId: 'demo-user-pharmacy-002',
    email: 'pharmacy.member.002@nutrilink.test',
    firstName: 'Bocar',
    lastName: 'Demo',
    pharmacyId: 'demo-pharmacy-002',
    onpbRegistrationNumber: 'DEMO-ONPB-002',
    onpbSection: OnpbSection.A,
    onpbRegistrationYear: 2017,
    isActive: true,
  },
  {
    id: 'demo-pharmacy-member-003',
    userId: 'demo-user-pharmacy-003',
    email: 'pharmacy.member.003@nutrilink.test',
    firstName: 'Chantal',
    lastName: 'Demo',
    pharmacyId: 'demo-pharmacy-003',
    onpbRegistrationNumber: 'DEMO-ONPB-003',
    onpbSection: OnpbSection.A,
    onpbRegistrationYear: 2018,
    isActive: true,
  },
  {
    id: 'demo-pharmacy-member-004',
    userId: 'demo-user-pharmacy-004',
    email: 'pharmacy.member.004@nutrilink.test',
    firstName: 'Désiré',
    lastName: 'Demo',
    pharmacyId: 'demo-pharmacy-004',
    onpbRegistrationNumber: 'DEMO-ONPB-004',
    onpbSection: OnpbSection.A,
    onpbRegistrationYear: 2019,
    isActive: true,
  },
  {
    id: 'demo-pharmacy-member-005',
    userId: 'demo-user-pharmacy-005',
    email: 'pharmacy.member.005@nutrilink.test',
    firstName: 'Élodie',
    lastName: 'Demo',
    pharmacyId: 'demo-pharmacy-005',
    onpbRegistrationNumber: 'DEMO-ONPB-005',
    onpbSection: OnpbSection.A,
    onpbRegistrationYear: 2020,
    isActive: true,
  },
  {
    id: 'demo-pharmacy-member-006',
    userId: 'demo-user-pharmacy-006',
    email: 'pharmacy.member.006@nutrilink.test',
    firstName: 'Firmin',
    lastName: 'Demo',
    pharmacyId: 'demo-pharmacy-006',
    onpbRegistrationNumber: 'DEMO-ONPB-006',
    onpbSection: OnpbSection.A,
    onpbRegistrationYear: 2021,
    isActive: true,
  },
  {
    id: 'demo-pharmacy-member-007',
    userId: 'demo-user-pharmacy-007',
    email: 'pharmacy.member.007@nutrilink.test',
    firstName: 'Gisèle',
    lastName: 'Demo',
    pharmacyId: 'demo-pharmacy-007',
    onpbRegistrationNumber: 'DEMO-ONPB-007',
    onpbSection: OnpbSection.A,
    onpbRegistrationYear: 2022,
    isActive: true,
  },
  {
    id: 'demo-pharmacy-member-008',
    userId: 'demo-user-pharmacy-008',
    email: 'pharmacy.member.008@nutrilink.test',
    firstName: 'Henri',
    lastName: 'Demo',
    pharmacyId: 'demo-pharmacy-008',
    onpbRegistrationNumber: 'DEMO-ONPB-008',
    onpbSection: OnpbSection.A,
    onpbRegistrationYear: 2023,
    isActive: true,
  },
  {
    id: 'demo-pharmacy-member-009',
    userId: 'demo-user-pharmacy-009',
    email: 'pharmacy.member.009@nutrilink.test',
    firstName: 'Issa',
    lastName: 'Demo',
    pharmacyId: 'demo-pharmacy-001',
    onpbRegistrationNumber: 'DEMO-ONPB-009',
    onpbSection: OnpbSection.A,
    onpbRegistrationYear: 2024,
    isActive: true,
  },
  {
    id: 'demo-pharmacy-member-010',
    userId: 'demo-user-pharmacy-010',
    email: 'pharmacy.member.010@nutrilink.test',
    firstName: 'Juliette',
    lastName: 'Demo',
    pharmacyId: 'demo-pharmacy-005',
    onpbRegistrationNumber: 'DEMO-ONPB-010',
    onpbSection: OnpbSection.A,
    onpbRegistrationYear: 2025,
    isActive: false,
  },
] as const;

export function assertLocalDatabaseUrl(databaseUrl: string): void {
  const url = new URL(databaseUrl);

  if (
    !LOCAL_DATABASE_HOSTS.has(url.hostname) ||
    url.protocol !== 'postgresql:'
  ) {
    throw new Error(
      'Le seed de démonstration est réservé à une base PostgreSQL locale.',
    );
  }
}

type DemoUserInput = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
};

async function upsertDemoUser(
  tx: DbClient,
  user: DemoUserInput,
): Promise<void> {
  const existingUser = await tx.orm.public.User.where({ id: user.id }).first();

  const userData = {
    name: user.name,
    email: user.email,
    emailVerified: true,
    role: user.role,
    status: UserStatus.ACTIVE,
  };

  if (existingUser) {
    await tx.orm.public.User.where({ id: user.id }).update(userData);
  } else {
    await tx.orm.public.User.create({ id: user.id, ...userData });
  }
}

export async function seedDemoAccounts(tx: DbClient): Promise<number> {
  // L'admin est inséré en premier : les officines approuvées référencent son id.
  await upsertDemoUser(tx, DEMO_ADMIN);

  for (const nutritionist of DEMO_NUTRITIONISTS) {
    await upsertDemoUser(tx, {
      id: nutritionist.userId,
      name: nutritionist.name,
      email: nutritionist.email,
      role: UserRole.NUTRITIONIST,
    });

    const existingProfile = await tx.orm.public.NutritionistProfile.where({
      id: nutritionist.id,
    }).first();

    const profileData = {
      userId: nutritionist.userId,
      professionalId: nutritionist.professionalId,
      firstName: nutritionist.firstName,
      lastName: nutritionist.lastName,
      phoneNumber: nutritionist.phoneNumber,
      officeAddress: nutritionist.officeAddress,
      city: nutritionist.city,
      isVerified: nutritionist.isVerified,
      verifiedAt: nutritionist.isVerified
        ? Temporal.Instant.fromEpochMilliseconds(Date.now())
        : null,
      verifiedById: null,
      isAvailable: nutritionist.isAvailable,
      defaultFee: nutritionist.defaultFee,
      specialties: [...nutritionist.specialties],
      biography: nutritionist.biography,
      totalExecutedMissions: nutritionist.totalExecutedMissions,
    };

    if (existingProfile) {
      await tx.orm.public.NutritionistProfile.where({
        id: nutritionist.id,
      }).update(profileData);
    } else {
      await tx.orm.public.NutritionistProfile.create({
        id: nutritionist.id,
        ...profileData,
      });
    }
  }

  // Chaque membre possède un compte distinct : PharmacyMember.userId est unique.
  for (const member of DEMO_PHARMACY_MEMBERS) {
    await upsertDemoUser(tx, {
      id: member.userId,
      name: `${member.firstName} ${member.lastName}`,
      email: member.email,
      role: UserRole.PHARMACY,
    });
  }

  for (const pharmacy of DEMO_PHARMACIES) {
    const existingPharmacy = await tx.orm.public.Pharmacy.where({
      id: pharmacy.id,
    }).first();

    // Une officine en attente reste approuvable via approvePharmacyProfile.
    const isPending = pharmacy.status === PharmacyStatus.PENDING;
    const pharmacyData = {
      name: pharmacy.name,
      address: pharmacy.address,
      city: pharmacy.city,
      region: pharmacy.region,
      phoneNumber: pharmacy.phoneNumber,
      contactEmail: pharmacy.contactEmail,
      status: pharmacy.status,
      approvedAt: isPending
        ? null
        : Temporal.Instant.fromEpochMilliseconds(Date.now()),
      approvedById: isPending ? null : DEMO_ADMIN.id,
    };

    if (existingPharmacy) {
      await tx.orm.public.Pharmacy.where({ id: pharmacy.id }).update(
        pharmacyData,
      );
    } else {
      await tx.orm.public.Pharmacy.create({
        id: pharmacy.id,
        ...pharmacyData,
      });
    }
  }

  for (const member of DEMO_PHARMACY_MEMBERS) {
    const existingMembership = await tx.orm.public.PharmacyMember.where({
      id: member.id,
    }).first();

    const membershipData = {
      pharmacyId: member.pharmacyId,
      userId: member.userId,
      onpbRegistrationNumber: member.onpbRegistrationNumber,
      onpbSection: member.onpbSection,
      onpbRegistrationYear: member.onpbRegistrationYear,
      isActive: member.isActive,
    };

    if (existingMembership) {
      await tx.orm.public.PharmacyMember.where({ id: member.id }).update(
        membershipData,
      );
    } else {
      await tx.orm.public.PharmacyMember.create({
        id: member.id,
        ...membershipData,
      });
    }
  }

  return (
    DEMO_NUTRITIONISTS.length +
    DEMO_PHARMACIES.length +
    DEMO_PHARMACY_MEMBERS.length +
    1
  );
}
