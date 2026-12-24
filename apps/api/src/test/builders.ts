import { UserStatus, UserRole } from '@nutrilink/database';

import { db } from '../lib/db';

const HEURES_72_EN_MS = 72 * 60 * 60 * 1000;

export type BuildUserInput = {
  id?: string;
  name?: string | null;
  email?: string;
  emailVerified?: boolean;
  image?: string | null;
  role?: UserRole;
  status?: UserStatus;
  createdAt?: Temporal.Instant;
  lastLoginAt?: Temporal.Instant | null;
  deletedAt?: Temporal.Instant | null;
};

export async function buildUser(overrides: BuildUserInput = {}) {
  return db.orm.public.User.create({
    id: overrides.id ?? `usr_test_${crypto.randomUUID()}`,
    name: 'Compte de test NutriLink',
    email: `test+${crypto.randomUUID()}@nutrilink.test`,
    emailVerified: true,
    role: UserRole.NUTRITIONIST,
    status: UserStatus.ACTIVE,
    ...overrides,
  });
}

export type BuildInvitationInput = {
  email?: string;
  role?: UserRole;
  tokenHash?: string;
  userId?: string;
  invitedById?: string;
  expiresAt?: Temporal.Instant;
  usedAt?: Temporal.Instant | null;
  revokedAt?: Temporal.Instant | null;
  createdAt?: Temporal.Instant;
};

export async function buildInvitation(overrides: BuildInvitationInput = {}) {
  let inviteeEmail: string | undefined;
  let userId = overrides.userId;
  if (userId === undefined) {
    const invitee = await buildUser({
      status: UserStatus.INVITED,
      emailVerified: false,
    });
    userId = invitee.id;
    inviteeEmail = invitee.email;
  }

  let invitedById = overrides.invitedById;
  if (invitedById === undefined) {
    const admin = await buildUser({ role: UserRole.ADMIN });
    invitedById = admin.id;
  }

  return db.orm.public.Invitation.create({
    email: inviteeEmail ?? `invitation+${crypto.randomUUID()}@nutrilink.test`,
    role: UserRole.NUTRITIONIST,
    tokenHash: crypto.randomUUID().replaceAll('-', ''),
    userId,
    invitedById,
    expiresAt: Temporal.Instant.fromEpochMilliseconds(
      Date.now() + HEURES_72_EN_MS,
    ),
    usedAt: null,
    revokedAt: null,
    ...overrides,
  });
}
