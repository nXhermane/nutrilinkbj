import { UserRole, UserStatus } from '@nutrilink/database';

import type {
  AccessActor,
  AccountStatusAction,
  AccountStatusTarget,
  InvitationState,
} from './access.types';

export const INVITABLE_ROLES: UserRole[] = [
  UserRole.NUTRITIONIST,
  UserRole.PHARMACY,
];

export function canInvite(role: UserRole): boolean {
  return INVITABLE_ROLES.includes(role);
}

export type InvitationTiming = {
  usedAt: unknown | null;
  revokedAt: unknown | null;
  expiresAtMs: number;
};

export function deriveInvitationState(
  invitation: InvitationTiming,
  nowMs: number,
): InvitationState {
  const used = invitation.usedAt !== null;
  const revoked = !used && invitation.revokedAt !== null;
  const expired = !used && !revoked && invitation.expiresAtMs <= nowMs;

  return {
    valid: !used && !revoked && !expired,
    expired,
    used,
    revoked,
  };
}

export function canResendInvitation(
  invitation: InvitationTiming,
  nowMs: number,
): boolean {
  return deriveInvitationState(invitation, nowMs).valid;
}

export const isInvitationValid = canResendInvitation;

const STATUS_TRANSITIONS: Record<
  AccountStatusAction,
  {
    readonly allowedFrom: readonly UserStatus[];
    readonly to: AccountStatusTarget;
  }
> = {
  suspend: {
    allowedFrom: [UserStatus.ACTIVE],
    to: UserStatus.SUSPENDED,
  },
  reactivate: {
    allowedFrom: [UserStatus.SUSPENDED],
    to: UserStatus.ACTIVE,
  },
  revoke: {
    allowedFrom: [UserStatus.ACTIVE, UserStatus.SUSPENDED],
    to: UserStatus.REVOKED,
  },
};

export function statusTransitionFor(
  action: AccountStatusAction,
): (typeof STATUS_TRANSITIONS)[AccountStatusAction] | null {
  return STATUS_TRANSITIONS[action] ?? null;
}

export function canChangeStatus(
  actor: AccessActor,
  target: { id: string; status: UserStatus },
  action: AccountStatusAction,
): boolean {
  if (actor.id === target.id) {
    return false;
  }

  const transition = statusTransitionFor(action);
  return transition !== null && transition.allowedFrom.includes(target.status);
}

export const ROLE_PERMISSIONS = {
  [UserRole.ADMIN]: [
    'accounts:list',
    'accounts:status:update',
    'invitations:create',
    'invitations:resend',
    'invitations:list',
    'invitations:revoke',
  ],
  [UserRole.NUTRITIONIST]: [],
  [UserRole.PHARMACY]: [],
} as const satisfies Record<UserRole, readonly string[]>;

/** Permissions effectives d'un rôle, dérivées de la map locale du module Accès. */
export function permissionsForRole(role: UserRole): string[] {
  return [...ROLE_PERMISSIONS[role]];
}
