import { describe, expect, it } from 'bun:test';

import { UserRole, UserStatus } from '@nutrilink/database';

import {
  canChangeStatus,
  canInvite,
  canResendInvitation,
  deriveInvitationState,
  isInvitationValid,
  permissionsForRole,
  ROLE_PERMISSIONS,
  statusTransitionFor,
} from './access.policies';
import type { AccountStatusAction } from './access.types';

describe('access.policies - canInvite', () => {
  it('autorise uniquement les rôles NUTRITIONIST et PHARMACY', () => {
    expect(canInvite(UserRole.NUTRITIONIST)).toBe(true);
    expect(canInvite(UserRole.PHARMACY)).toBe(true);
  });

  it('refuse le rôle ADMIN', () => {
    expect(canInvite(UserRole.ADMIN)).toBe(false);
  });
});

describe('access.policies - canResendInvitation & isInvitationValid', () => {
  const NOW = 1_000_000;

  it('valide une invitation non utilisée, non révoquée et non expirée', () => {
    const invitation = {
      usedAt: null,
      revokedAt: null,
      expiresAtMs: NOW + 1_000,
    };

    expect(canResendInvitation(invitation, NOW)).toBe(true);
    expect(isInvitationValid(invitation, NOW)).toBe(true);
  });

  it('refuse une invitation déjà consommée', () => {
    const invitation = {
      usedAt: new Date(),
      revokedAt: null,
      expiresAtMs: NOW + 1_000,
    };

    expect(canResendInvitation(invitation, NOW)).toBe(false);
    expect(isInvitationValid(invitation, NOW)).toBe(false);
  });

  it('refuse une invitation révoquée', () => {
    const invitation = {
      usedAt: null,
      revokedAt: new Date(),
      expiresAtMs: NOW + 1_000,
    };

    expect(canResendInvitation(invitation, NOW)).toBe(false);
    expect(isInvitationValid(invitation, NOW)).toBe(false);
  });

  it('refuse une invitation expirée', () => {
    expect(
      canResendInvitation(
        { usedAt: null, revokedAt: null, expiresAtMs: NOW },
        NOW,
      ),
    ).toBe(false);
    expect(
      canResendInvitation(
        { usedAt: null, revokedAt: null, expiresAtMs: NOW - 1_000 },
        NOW,
      ),
    ).toBe(false);
  });
});

describe('access.policies - deriveInvitationState', () => {
  const NOW = 1_000_000;

  it('dérive les quatre états additives', () => {
    expect(
      deriveInvitationState(
        { usedAt: null, revokedAt: null, expiresAtMs: NOW + 1 },
        NOW,
      ),
    ).toStrictEqual({
      valid: true,
      expired: false,
      used: false,
      revoked: false,
    });
    expect(
      deriveInvitationState(
        { usedAt: new Date(), revokedAt: null, expiresAtMs: NOW + 1 },
        NOW,
      ),
    ).toStrictEqual({
      valid: false,
      expired: false,
      used: true,
      revoked: false,
    });
    expect(
      deriveInvitationState(
        { usedAt: null, revokedAt: new Date(), expiresAtMs: NOW + 1 },
        NOW,
      ),
    ).toStrictEqual({
      valid: false,
      expired: false,
      used: false,
      revoked: true,
    });
    expect(
      deriveInvitationState(
        { usedAt: null, revokedAt: null, expiresAtMs: NOW },
        NOW,
      ),
    ).toStrictEqual({
      valid: false,
      expired: true,
      used: false,
      revoked: false,
    });
  });

  it('invitation utilisée puis expirée ⇒ used: true, expired: false', () => {
    expect(
      deriveInvitationState(
        {
          usedAt: new Date(),
          revokedAt: null,
          expiresAtMs: NOW - 1,
        },
        NOW,
      ),
    ).toStrictEqual({
      valid: false,
      expired: false,
      used: true,
      revoked: false,
    });
  });

  it('invitation révoquée puis expirée ⇒ revoked: true, expired: false', () => {
    expect(
      deriveInvitationState(
        {
          usedAt: null,
          revokedAt: new Date(),
          expiresAtMs: NOW - 1,
        },
        NOW,
      ),
    ).toStrictEqual({
      valid: false,
      expired: false,
      used: false,
      revoked: true,
    });
  });

  it('applique la priorité usedAt avant revokedAt sans exposer expired', () => {
    expect(
      deriveInvitationState(
        {
          usedAt: new Date(),
          revokedAt: new Date(),
          expiresAtMs: NOW - 1,
        },
        NOW,
      ),
    ).toStrictEqual({
      valid: false,
      expired: false,
      used: true,
      revoked: false,
    });
  });
});

describe('access.policies - canChangeStatus', () => {
  const ADMIN = { id: 'admin_123' };

  it('interdit l auto-ciblage', () => {
    expect(
      canChangeStatus(
        ADMIN,
        { id: ADMIN.id, status: UserStatus.ACTIVE },
        'suspend',
      ),
    ).toBe(false);
    expect(
      canChangeStatus(
        ADMIN,
        { id: ADMIN.id, status: UserStatus.ACTIVE },
        'revoke',
      ),
    ).toBe(false);
    expect(
      canChangeStatus(
        ADMIN,
        { id: ADMIN.id, status: UserStatus.SUSPENDED },
        'reactivate',
      ),
    ).toBe(false);
  });

  it('autorise les transitions valides sur un autre compte', () => {
    expect(
      canChangeStatus(
        ADMIN,
        { id: 'autre_user', status: UserStatus.ACTIVE },
        'suspend',
      ),
    ).toBe(true);
    expect(
      canChangeStatus(
        ADMIN,
        { id: 'autre_user', status: UserStatus.SUSPENDED },
        'reactivate',
      ),
    ).toBe(true);
    expect(
      canChangeStatus(
        ADMIN,
        { id: 'autre_user', status: UserStatus.ACTIVE },
        'revoke',
      ),
    ).toBe(true);
    expect(
      canChangeStatus(
        ADMIN,
        { id: 'autre_user', status: UserStatus.SUSPENDED },
        'revoke',
      ),
    ).toBe(true);
  });

  it('refuse les transitions invalides', () => {
    expect(
      canChangeStatus(
        ADMIN,
        { id: 'autre_user', status: UserStatus.ACTIVE },
        'reactivate',
      ),
    ).toBe(false);
    expect(
      canChangeStatus(
        ADMIN,
        { id: 'autre_user', status: UserStatus.SUSPENDED },
        'suspend',
      ),
    ).toBe(false);
    expect(
      canChangeStatus(
        ADMIN,
        { id: 'autre_user', status: UserStatus.REVOKED },
        'reactivate',
      ),
    ).toBe(false);
    expect(
      canChangeStatus(
        ADMIN,
        { id: 'autre_user', status: UserStatus.INVITED },
        'suspend',
      ),
    ).toBe(false);
  });
});

describe('access.policies - statusTransitionFor', () => {
  it('fournit le bon statut cible', () => {
    expect(statusTransitionFor('suspend')?.to).toBe(UserStatus.SUSPENDED);
    expect(statusTransitionFor('reactivate')?.to).toBe(UserStatus.ACTIVE);
    expect(statusTransitionFor('revoke')?.to).toBe(UserStatus.REVOKED);
  });

  it('renvoie null pour une action inconnue', () => {
    expect(statusTransitionFor('unknown' as AccountStatusAction)).toBeNull();
  });
});

describe('access.policies - permissionsForRole', () => {
  it('dérive les permissions du rôle depuis la map locale, sans partage de tableau', () => {
    const admin = permissionsForRole(UserRole.ADMIN);

    expect(admin).toStrictEqual([...ROLE_PERMISSIONS[UserRole.ADMIN]]);
    expect(admin.length).toBeGreaterThan(0);
    expect(permissionsForRole(UserRole.NUTRITIONIST)).toStrictEqual([]);
    expect(permissionsForRole(UserRole.PHARMACY)).toStrictEqual([]);

    admin.push('mutation-test');
    expect(permissionsForRole(UserRole.ADMIN)).not.toContain('mutation-test');
  });
});
