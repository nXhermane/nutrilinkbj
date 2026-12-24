import { beforeEach, describe, expect, it } from 'bun:test';

import { UserStatus, UserRole } from '@nutrilink/database';

import { db } from '../lib/db';
import {
  ACCESS_AUDIT_ACTIONS,
  ACCESS_RESOURCES_TYPE,
} from '../modules/access/access.audit';
import { logAudit } from '../modules/audit/audit.service';
import type {
  AuditContext,
  AuditEventBase,
} from '../modules/audit/audit.types';
import { buildInvitation, buildUser } from './builders';
import { isDatabaseAvailable } from './db-availability';
import { cleanupTestDatabase } from './db-cleanup';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

describeDatabase("Socle d'integration BDD (T-008) — db.orm + logAudit", () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('buildUser insere et relit un utilisateur fictif via db.orm', async () => {
    const created = await buildUser({ role: UserRole.ADMIN });

    const found = await db.orm.public.User.where({ id: created.id }).first();
    expect(found?.email).toBe(created.email);
    expect(found?.role).toBe('ADMIN');
    expect(found?.status).toBe('ACTIVE');
    expect(found?.emailVerified).toBe(true);
  });

  it("buildInvitation cree les comptes requis et relit l'invitation", async () => {
    const invitation = await buildInvitation();

    const relu = await db.orm.public.Invitation.where({
      tokenHash: invitation.tokenHash,
    }).first();
    expect(relu?.id).toBe(invitation.id);
    const invite = await db.orm.public.User.where({
      id: invitation.userId,
    }).first();
    expect(invite?.status).toBe(UserStatus.INVITED);
    const admin = await db.orm.public.User.where({
      id: invitation.invitedById,
    }).first();
    expect(admin?.role).toBe(UserRole.ADMIN);
  });

  it('accepte deux invitations successives pour un meme utilisateur (schema T-006)', async () => {
    const invite = await buildUser({
      status: UserStatus.INVITED,
      emailVerified: false,
    });
    const admin = await buildUser({ role: UserRole.ADMIN });

    await buildInvitation({
      userId: invite.id,
      invitedById: admin.id,
      tokenHash: 'hash-test-premiere-invitation',
    });
    await buildInvitation({
      userId: invite.id,
      invitedById: admin.id,
      tokenHash: 'hash-test-seconde-invitation',
    });

    const invitations = await db.orm.public.Invitation.where({
      userId: invite.id,
    }).all();
    expect(invitations).toHaveLength(2);
  });

  it('logAudit ecrit une entree reelle dans AuditLog (nouvelle signature event, context)', async () => {
    const user = await buildUser();
    const event: AuditEventBase = {
      action: ACCESS_AUDIT_ACTIONS.ACCOUNT_INVITED,
      resource: { type: ACCESS_RESOURCES_TYPE.USER, id: user.id },
      metadata: {
        email: user.email,
        role: UserRole.NUTRITIONIST,
        invitationId: 'invt_test_0001',
      },
    };
    const context: AuditContext = {
      userId: user.id,
      ipAddress: '203.0.113.10',
      userAgent: 'NutriLink-Test/1.0',
    };

    const log = await logAudit(event, context);

    const relu = await db.orm.public.AuditLog.where({ id: log.id }).first();
    expect(relu?.action).toBe('access.account.invited');
    expect(relu?.resource).toBe('user');
    expect(relu?.resourceId).toBe(user.id);
  });

  it('logAudit en transaction (client, event, context) : commit persiste, rollback eliminee (BR-013)', async () => {
    const user = await buildUser();
    const eventCommit: AuditEventBase = {
      action: ACCESS_AUDIT_ACTIONS.ACCOUNT_SUSPENDED,
      resource: { type: ACCESS_RESOURCES_TYPE.USER, id: user.id },
      metadata: { email: user.email, role: user.role },
    };
    const eventRollback: AuditEventBase = {
      action: ACCESS_AUDIT_ACTIONS.ACCOUNT_REVOKED,
      resource: { type: ACCESS_RESOURCES_TYPE.USER, id: user.id },
      metadata: { email: user.email, role: user.role },
    };
    const context: AuditContext = {
      userId: user.id,
      ipAddress: '203.0.113.11',
    };

    await db.transaction(async (tx) => {
      await logAudit(eventCommit, context, tx);
    });

    const committe = await db.orm.public.AuditLog.where({
      action: ACCESS_AUDIT_ACTIONS.ACCOUNT_SUSPENDED,
      resourceId: user.id,
    }).first();
    expect(committe?.ipAddress).toBe('203.0.113.11');

    await expect(
      db.transaction(async (tx) => {
        await logAudit(eventRollback, context, tx);
        throw new Error('rollback volontaire — smoke test T-008');
      }),
    ).rejects.toThrow('rollback volontaire — smoke test T-008');

    const apresRollback = await db.orm.public.AuditLog.where({
      action: ACCESS_AUDIT_ACTIONS.ACCOUNT_REVOKED,
      resourceId: user.id,
    }).first();
    expect(apresRollback).toBeNull();
  });

  it("cleanupTestDatabase vide les tables Acces et AuditLog dans l'ordre des FK", async () => {
    const invitation = await buildInvitation();
    const event: AuditEventBase = {
      action: ACCESS_AUDIT_ACTIONS.ACCOUNT_INVITATION_RESENT,
      resource: { type: ACCESS_RESOURCES_TYPE.INVITATION, id: invitation.id },
      metadata: {
        email: invitation.email,
        role: invitation.role,
        invitationId: invitation.id,
      },
    };
    const context: AuditContext = {
      userId: null,
      ipAddress: '203.0.113.13',
    };

    await logAudit(event, context);

    await cleanupTestDatabase();

    const utilisateurRestant = await db.orm.public.User.where({
      id: invitation.userId,
    }).first();
    expect(utilisateurRestant).toBeNull();
    const invitationRestante = await db.orm.public.Invitation.where({
      id: invitation.id,
    }).first();
    expect(invitationRestante).toBeNull();
    const auditRestant = await db.orm.public.AuditLog.where({
      resourceId: invitation.id,
    }).first();
    expect(auditRestant).toBeNull();
  });
});
