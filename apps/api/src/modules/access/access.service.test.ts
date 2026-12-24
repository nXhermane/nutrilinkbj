import { beforeEach, describe, expect, it, spyOn } from 'bun:test';

import { UserStatus, UserRole } from '@nutrilink/database';
import { verifyPassword } from 'better-auth/crypto';

import { db } from '../../lib/db';
import { ConflictError, ForbiddenError, NotFoundError } from '../../lib/errors';
import { FixedClock } from '../../providers/clock/fixed.provider';
import type {
  Mailer,
  MailSendResult,
} from '../../providers/mailer/mailer.interface';
import { buildInvitation, buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import {
  buildNutritionistProfile,
  buildPharmacy,
  buildPharmacyMember,
} from '../../test/profiles-builders';
import { maskEmail } from '../../utils/mask-email';
import { ACCESS_AUDIT_ACTIONS, ACCESS_RESOURCES_TYPE } from './access.audit';
import {
  activateInvitation,
  changeAccountStatus,
  createInvitation,
  getInvitationState,
  getResetPasswordTokenState,
  hashInvitationToken,
  listAccounts,
  listInvitations,
  resendInvitation,
  revokeInvitation,
} from './access.service';
import type {
  AccessActor,
  AccessAuditContext,
  AccountStatusAction,
  AccountStatusTarget,
  CreateInvitationInput,
  CreateInvitationResponse,
} from './access.types';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const TTL_INVITATION_MS = 72 * 60 * 60 * 1000;

const CONTEXT_ESSAI: AccessAuditContext = {
  requestId: 'req-test',
  ipAddress: '203.0.113.20',
  userAgent: 'NutriLink-Test/1.0',
};

class CaptureMailer implements Mailer {
  readonly messages: { to: string; subject: string; html: string }[] = [];
  failure: string | null = null;
  beforeSend: ((to: string) => Promise<void>) | null = null;

  async send(
    to: string,
    subject: string,
    html: string,
  ): Promise<MailSendResult> {
    await this.beforeSend?.(to);
    if (this.failure !== null) {
      return { ok: false, error: this.failure };
    }
    this.messages.push({ to, subject, html });
    return { ok: true };
  }
}

function tokenExtraitDuLien(html: string): string {
  const match = html.match(/token=([0-9a-f]+)/);
  if (!match?.[1]) {
    throw new Error('lien d’activation absent du mail capturé');
  }
  return match[1];
}

async function expectError<T extends Error>(
  promise: Promise<unknown>,
  ctor: new (...args: never[]) => T,
): Promise<T> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ctor) return error;
    throw new Error(`erreur attendue ${ctor.name}, reçue : ${String(error)}`, {
      cause: error,
    });
  }
  throw new Error(`${ctor.name} attendue, aucune erreur levée`);
}

describeDatabase('access.service — invitations (intégration BDD)', () => {
  let mailer: CaptureMailer;
  let clock: FixedClock;
  let admin: AccessActor;

  beforeEach(async () => {
    await cleanupTestDatabase();
    mailer = new CaptureMailer();
    clock = new FixedClock(Date.now());
    const row = await buildUser({ role: UserRole.ADMIN });
    admin = { id: row.id };
  });

  const deps = () => ({ mailer, clock });

  async function creerInvitation(
    input?: Partial<CreateInvitationInput>,
  ): Promise<CreateInvitationResponse> {
    return createInvitation(
      {
        email: `invite+${crypto.randomUUID()}@nutrilink.test`,
        role: UserRole.NUTRITIONIST,
        ...input,
      },
      admin,
      CONTEXT_ESSAI,
      deps(),
    );
  }

  it('crée User(INVITED) hors Better Auth + Invitation + email après commit', async () => {
    const email = `nouveau+${crypto.randomUUID()}@nutrilink.test`;

    const result = await creerInvitation({ email });

    const user = await db.orm.public.User.where({ email }).first();
    expect(user).not.toBeNull();
    expect(user?.status).toBe(UserStatus.INVITED);
    expect(user?.emailVerified).toBe(false);
    expect(user?.role).toBe(UserRole.NUTRITIONIST);

    const accounts = await db.orm.public.Account.where({
      userId: user?.id,
    }).all();
    expect(accounts).toHaveLength(0);

    const invitation = await db.orm.public.Invitation.where({
      id: result.invitationId,
    }).first();
    expect(invitation?.userId).toBe(user?.id);
    expect(invitation?.invitedById).toBe(admin.id);
    expect(invitation?.usedAt).toBeNull();
    expect(invitation?.expiresAt.epochMilliseconds).toBe(
      clock.now().getTime() + TTL_INVITATION_MS,
    );

    const token = tokenExtraitDuLien(mailer.messages[0]?.html ?? '');
    expect(invitation?.tokenHash).toBe(hashInvitationToken(token));
    expect(invitation?.tokenHash).not.toBe(token);

    expect(result.emailSent).toBe(true);
    expect(mailer.messages).toHaveLength(1);
    expect(mailer.messages[0]?.to).toBe(email);
    expect(mailer.messages[0]?.html).toContain(`/activate?token=${token}`);

    const audit = await db.orm.public.AuditLog.where({
      action: ACCESS_AUDIT_ACTIONS.ACCOUNT_INVITED,
      resourceId: user?.id,
    }).first();
    expect(audit?.userId).toBe(admin.id);
    expect(audit?.ipAddress).toBe(CONTEXT_ESSAI.ipAddress);
    expect(audit?.userAgent).toBe(CONTEXT_ESSAI.userAgent);
  });

  it('refuse 409 si un compte ACTIVE existe déjà pour cet email', async () => {
    const existing = await buildUser({ status: UserStatus.ACTIVE });

    const error = await expectError(
      creerInvitation({ email: existing.email }),
      ConflictError,
    );
    expect(error.statusCode).toBe(409);
    const invitations = await db.orm.public.Invitation.where({
      email: existing.email,
    }).all();
    expect(invitations).toHaveLength(0);
  });

  it('refuse 409 si le compte existe SUSPENDED ou REVOKED', async () => {
    const suspended = await buildUser({ status: UserStatus.SUSPENDED });
    const revoked = await buildUser({ status: UserStatus.REVOKED });

    await expectError(
      creerInvitation({ email: suspended.email }),
      ConflictError,
    );
    await expectError(creerInvitation({ email: revoked.email }), ConflictError);
  });

  it('refuse 409 si une invitation valide est déjà en cours', async () => {
    const invite = await buildUser({
      status: UserStatus.INVITED,
      emailVerified: false,
    });
    await buildInvitation({ userId: invite.id, invitedById: admin.id });

    const error = await expectError(
      creerInvitation({ email: invite.email }),
      ConflictError,
    );
    expect(error.statusCode).toBe(409);
  });

  it('ré-invite le MÊME user quand l’invitation précédente est expirée', async () => {
    const invite = await buildUser({
      status: UserStatus.INVITED,
      emailVerified: false,
    });
    await buildInvitation({
      userId: invite.id,
      invitedById: admin.id,
      expiresAt: Temporal.Instant.fromEpochMilliseconds(
        Date.now() - 60 * 60 * 1000,
      ) as never,
    });

    const result = await creerInvitation({ email: invite.email });

    const users = await db.orm.public.User.where({
      email: invite.email,
    }).all();
    expect(users).toHaveLength(1);
    const invitations = await db.orm.public.Invitation.where({
      userId: invite.id,
    }).all();
    expect(invitations).toHaveLength(2);
    const nouvelle = await db.orm.public.Invitation.where({
      id: result.invitationId,
    }).first();
    expect(nouvelle?.userId).toBe(invite.id);
    expect(result.emailSent).toBe(true);
  });

  it('met à jour le rôle du compte INVITED avant l’envoi du mail', async () => {
    const invite = await buildUser({
      role: UserRole.NUTRITIONIST,
      status: UserStatus.INVITED,
      emailVerified: false,
    });
    await buildInvitation({
      email: invite.email,
      role: UserRole.NUTRITIONIST,
      userId: invite.id,
      invitedById: admin.id,
      expiresAt: Temporal.Instant.fromEpochMilliseconds(
        Date.now() - 60 * 60 * 1000,
      ) as never,
    });
    mailer.beforeSend = async (to) => {
      expect(to).toBe(invite.email);
      const user = await db.orm.public.User.where({ id: invite.id }).first();
      expect(user?.role).toBe(UserRole.PHARMACY);
    };

    const result = await creerInvitation({
      email: invite.email,
      role: UserRole.PHARMACY,
    });

    const user = await db.orm.public.User.where({ id: invite.id }).first();
    expect(user?.role).toBe(UserRole.PHARMACY);
    const invitation = await db.orm.public.Invitation.where({
      id: result.invitationId,
    }).first();
    expect(invitation?.role).toBe(UserRole.PHARMACY);
    expect(result.emailSent).toBe(true);
    expect(mailer.messages).toHaveLength(1);
  });

  it('échec d’envoi ⇒ emailSent: false, invitation conservée', async () => {
    mailer.failure = 'expéditeur SMTP fictif indisponible';
    const email = `failure+${crypto.randomUUID()}@nutrilink.test`;

    const result = await creerInvitation({ email });

    expect(result.emailSent).toBe(false);
    const user = await db.orm.public.User.where({ email }).first();
    expect(user?.status).toBe(UserStatus.INVITED);
    const invitation = await db.orm.public.Invitation.where({
      id: result.invitationId,
    }).first();
    expect(invitation).not.toBeNull();
    expect(mailer.messages).toHaveLength(0);
  });

  it('resend : renvoie le MÊME token et audite ACCOUNT_INVITATION_RESENT', async () => {
    const { invitationId } = await creerInvitation();
    const mailRenvoyé = new CaptureMailer();

    const result = await resendInvitation(invitationId, admin, CONTEXT_ESSAI, {
      mailer: mailRenvoyé,
      clock,
    });

    expect(result.emailSent).toBe(true);
    expect(mailRenvoyé.messages).toHaveLength(1);
    const tokenRenvoyé = tokenExtraitDuLien(
      mailRenvoyé.messages[0]?.html ?? '',
    );

    const invitations = await db.orm.public.Invitation.where({
      id: invitationId,
    }).all();
    expect(invitations).toHaveLength(1);
    expect(invitations[0]?.tokenHash).toBe(hashInvitationToken(tokenRenvoyé));

    const audit = await db.orm.public.AuditLog.where({
      action: ACCESS_AUDIT_ACTIONS.ACCOUNT_INVITATION_RESENT,
      resourceId: invitationId,
    }).first();
    expect(audit?.userId).toBe(admin.id);
  });

  it('resend : 409 si l’invitation est expirée', async () => {
    const { invitationId } = await creerInvitation();
    clock.advanceByMs(TTL_INVITATION_MS + 60 * 1000);

    const error = await expectError(
      resendInvitation(invitationId, admin, CONTEXT_ESSAI, deps()),
      ConflictError,
    );
    expect(error.statusCode).toBe(409);
    expect(mailer.messages).toHaveLength(1);
  });

  it('resend : 409 si l’invitation a déjà été utilisée', async () => {
    const { invitationId } = await creerInvitation();
    await db.orm.public.Invitation.where({ id: invitationId }).update({
      usedAt: Temporal.Instant.fromEpochMilliseconds(Date.now()) as never,
    });

    await expectError(
      resendInvitation(invitationId, admin, CONTEXT_ESSAI, deps()),
      ConflictError,
    );
  });

  it('resend : 404 sur invitation inconnue', async () => {
    const error = await expectError(
      resendInvitation('invt_inconnue-test', admin, CONTEXT_ESSAI, deps()),
      NotFoundError,
    );
    expect(error.statusCode).toBe(404);
  });

  it('refuse le rôle ADMIN à la création (defense en profondeur)', async () => {
    const error = await expectError(
      createInvitation(
        {
          email: `admin+${crypto.randomUUID()}@nutrilink.test`,
          role: 'ADMIN' as 'NUTRITIONIST',
        },
        admin,
        CONTEXT_ESSAI,
        deps(),
      ),
      ForbiddenError,
    );
    expect(error.statusCode).toBe(403);
  });
});

const MOT_DE_PASSE_ACTIVATION = 'Premier-Atelier-2026!';

const CONTEXT_ACTIVATION: AccessAuditContext = {
  requestId: 'req-test-activation',
  ipAddress: '203.0.113.21',
  userAgent: 'NutriLink-Test/1.0',
};

describeDatabase('access.service — état et activation', () => {
  let mailer: CaptureMailer;
  let clock: FixedClock;
  let admin: AccessActor;

  beforeEach(async () => {
    await cleanupTestDatabase();
    mailer = new CaptureMailer();
    clock = new FixedClock(Date.now());
    const row = await buildUser({ role: UserRole.ADMIN });
    admin = { id: row.id };
  });

  const depsActivation = () => ({ clock });

  async function inviter(): Promise<{
    invitationId: string;
    email: string;
    userId: string;
    token: string;
  }> {
    const email = `activer+${crypto.randomUUID()}@nutrilink.test`;
    const { invitationId } = await createInvitation(
      { email, role: UserRole.NUTRITIONIST },
      admin,
      CONTEXT_ESSAI,
      { mailer, clock },
    );
    const user = await db.orm.public.User.where({ email }).first();
    if (!user) throw new Error('compte invité introuvable (fixture)');
    const token = tokenExtraitDuLien(mailer.messages.at(-1)?.html ?? '');
    return {
      invitationId,
      email,
      userId: user.id,
      token,
    };
  }

  it('invitation valide : état { valid: true, expired: false, used: false, maskedEmail: string }', async () => {
    const { token, email } = await inviter();

    const etat = await getInvitationState(token, depsActivation());

    expect(etat).toStrictEqual({
      valid: true,
      expired: false,
      used: false,
      revoked: false,
      maskedEmail: maskEmail(email),
    });
  });

  it('invitation expirée (fenêtre 72 h dépassée) : { valid: false, expired: true }', async () => {
    const { token } = await inviter();
    clock.advanceByMs(TTL_INVITATION_MS + 60_000);

    expect(await getInvitationState(token, depsActivation())).toStrictEqual({
      valid: false,
      expired: true,
      used: false,
      revoked: false,
    });
  });

  it('invitation consommée après activation : { used: true }', async () => {
    const { token } = await inviter();
    await activateInvitation(
      { token, password: MOT_DE_PASSE_ACTIVATION },
      CONTEXT_ACTIVATION,
      depsActivation(),
    );

    expect(await getInvitationState(token, depsActivation())).toStrictEqual({
      valid: false,
      expired: false,
      used: true,
      revoked: false,
    });
  });

  it('invitation utilisée puis expirée : état verrouillé { used: true, expired: false }', async () => {
    const { token } = await inviter();
    await activateInvitation(
      { token, password: MOT_DE_PASSE_ACTIVATION },
      CONTEXT_ACTIVATION,
      depsActivation(),
    );
    clock.advanceByMs(TTL_INVITATION_MS + 60_000);

    expect(await getInvitationState(token, depsActivation())).toStrictEqual({
      valid: false,
      expired: false,
      used: true,
      revoked: false,
    });
  });

  it('révocation définitive : état revoked, activation et renvoi refusés', async () => {
    const { invitationId, token } = await inviter();

    const revoquee = await revokeInvitation(
      invitationId,
      admin,
      CONTEXT_ESSAI,
      depsActivation(),
    );

    expect(revoquee.invitationId).toBe(invitationId);
    expect(Date.parse(revoquee.revokedAt)).toBe(clock.now().getTime());
    expect(await getInvitationState(token, depsActivation())).toStrictEqual({
      valid: false,
      expired: false,
      used: false,
      revoked: true,
    });

    const activationRefusee = await expectError(
      activateInvitation(
        { token, password: MOT_DE_PASSE_ACTIVATION },
        CONTEXT_ACTIVATION,
        depsActivation(),
      ),
      NotFoundError,
    );
    expect(activationRefusee.code).toContain('NOT_FOUND');

    const renvoiRefuse = await expectError(
      resendInvitation(invitationId, admin, CONTEXT_ESSAI, { mailer, clock }),
      ConflictError,
    );
    expect(renvoiRefuse.message).toContain('révoquée');

    const invitation = await db.orm.public.Invitation.where({
      id: invitationId,
    }).first();
    expect(invitation?.revokedAt?.epochMilliseconds).toBe(
      clock.now().getTime(),
    );
    expect(invitation?.usedAt).toBeNull();

    const audit = await db.orm.public.AuditLog.where({
      action: ACCESS_AUDIT_ACTIONS.ACCOUNT_INVITATION_REVOKED,
      resourceId: invitationId,
    }).first();
    expect(audit?.userId).toBe(admin.id);
    expect(audit?.resource).toBe(ACCESS_RESOURCES_TYPE.INVITATION);
    expect(mailer.messages).toHaveLength(1);
  });

  it('invitation révoquée puis expirée : état verrouillé { revoked: true, expired: false }', async () => {
    const { invitationId, token } = await inviter();
    await revokeInvitation(
      invitationId,
      admin,
      CONTEXT_ESSAI,
      depsActivation(),
    );
    clock.advanceByMs(TTL_INVITATION_MS + 60_000);

    expect(await getInvitationState(token, depsActivation())).toStrictEqual({
      valid: false,
      expired: false,
      used: false,
      revoked: true,
    });
  });

  it('revoke refuse une invitation déjà utilisée ou déjà révoquée', async () => {
    const { invitationId, token } = await inviter();
    await activateInvitation(
      { token, password: MOT_DE_PASSE_ACTIVATION },
      CONTEXT_ACTIVATION,
      depsActivation(),
    );

    const dejaUtilisee = await expectError(
      revokeInvitation(invitationId, admin, CONTEXT_ESSAI, depsActivation()),
      ConflictError,
    );
    expect(dejaUtilisee.message).toContain('déjà été utilisée');

    const { invitationId: autreId } = await inviter();
    await revokeInvitation(autreId, admin, CONTEXT_ESSAI, depsActivation());

    const dejaRevoquee = await expectError(
      revokeInvitation(autreId, admin, CONTEXT_ESSAI, depsActivation()),
      ConflictError,
    );
    expect(dejaRevoquee.message).toContain('déjà été révoquée');
  });

  it('token mal formé ou inconnu : état uniforme, aucune divulgation', async () => {
    const inconnu = await getInvitationState('f'.repeat(64), depsActivation());
    const tropCourt = await getInvitationState('abc', depsActivation());
    const nonHex = await getInvitationState('z'.repeat(64), depsActivation());
    const hexMajuscules = await getInvitationState(
      'F'.repeat(64),
      depsActivation(),
    );

    const etatUniforme = {
      valid: false,
      expired: false,
      used: false,
      revoked: false,
    };
    expect(inconnu).toStrictEqual(etatUniforme);
    expect(tropCourt).toStrictEqual(etatUniforme);
    expect(nonHex).toStrictEqual(etatUniforme);
    expect(hexMajuscules).toStrictEqual(etatUniforme);
  });

  it('activation : ACTIVE + emailVerified + usedAt + Account credential + audit + cookies de session', async () => {
    const { invitationId, email, userId, token } = await inviter();

    const result = await activateInvitation(
      { token, password: MOT_DE_PASSE_ACTIVATION },
      CONTEXT_ACTIVATION,
      depsActivation(),
    );

    expect(result.userId).toBe(userId);
    expect(result.email).toBe(email);
    expect(result.role).toBe(UserRole.NUTRITIONIST);
    expect(result.sessionEstablished).toBe(true);
    expect(result.sessionCookies.length).toBeGreaterThan(0);
    expect(
      result.sessionCookies.some((cookie) =>
        cookie.startsWith('better-auth.session_token='),
      ),
    ).toBe(true);
    expect(
      result.sessionCookies.some((cookie) => cookie.includes('HttpOnly')),
    ).toBe(true);

    const user = await db.orm.public.User.where({ id: userId }).first();
    expect(user?.status).toBe(UserStatus.ACTIVE);
    expect(user?.emailVerified).toBe(true);

    const invitation = await db.orm.public.Invitation.where({
      id: invitationId,
    }).first();
    expect(invitation?.usedAt?.epochMilliseconds).toBe(clock.now().getTime());

    const account = await db.orm.public.Account.where({ userId }).first();
    expect(account).not.toBeNull();
    expect(account?.providerId).toBe('credential');
    expect(account?.accountId).toBe(userId);
    expect(account?.password).not.toBe(MOT_DE_PASSE_ACTIVATION);
    expect(
      await verifyPassword({
        hash: account?.password ?? '',
        password: MOT_DE_PASSE_ACTIVATION,
      }),
    ).toBe(true);

    const audit = await db.orm.public.AuditLog.where({
      action: ACCESS_AUDIT_ACTIONS.ACCOUNT_ACTIVATED,
      resourceId: userId,
    }).first();
    expect(audit?.userId).toBe(userId);
    expect(audit?.ipAddress).toBe(CONTEXT_ACTIVATION.ipAddress);
    expect(audit?.userAgent).toBe(CONTEXT_ACTIVATION.userAgent);

    const sessions = await db.orm.public.Session.where({ userId }).all();
    expect(sessions.length).toBeGreaterThan(0);
  });

  it('refus uniforme 404 quelle que soit la cause (mal formé, inconnu, expiré, utilisé)', async () => {
    const { token } = await inviter();
    await activateInvitation(
      { token, password: MOT_DE_PASSE_ACTIVATION },
      CONTEXT_ACTIVATION,
      depsActivation(),
    );
    const { token: tokenExpire } = await inviter();
    clock.advanceByMs(TTL_INVITATION_MS + 60_000);

    const refus = await Promise.all([
      expectError(
        activateInvitation(
          { token: 'zz-mal-forme', password: MOT_DE_PASSE_ACTIVATION },
          CONTEXT_ACTIVATION,
          depsActivation(),
        ),
        NotFoundError,
      ),
      expectError(
        activateInvitation(
          { token: 'a'.repeat(64), password: MOT_DE_PASSE_ACTIVATION },
          CONTEXT_ACTIVATION,
          depsActivation(),
        ),
        NotFoundError,
      ),
      expectError(
        activateInvitation(
          { token: tokenExpire, password: MOT_DE_PASSE_ACTIVATION },
          CONTEXT_ACTIVATION,
          depsActivation(),
        ),
        NotFoundError,
      ),
      expectError(
        activateInvitation(
          { token, password: MOT_DE_PASSE_ACTIVATION },
          CONTEXT_ACTIVATION,
          depsActivation(),
        ),
        NotFoundError,
      ),
    ]);

    for (const error of refus) {
      expect(error.statusCode).toBe(404);
      expect(error.message).toBe(refus[0]?.message);
      expect(error.message).not.toMatch(/expir|utilis|form/i);
    }
  });

  it('seconde activation concurrente : la transition conditionnelle refuse (409), rollback propre', async () => {
    const { invitationId, userId, token } = await inviter();
    await db.orm.public.User.where({ id: userId }).update({
      status: UserStatus.ACTIVE,
    });

    const error = await expectError(
      activateInvitation(
        { token, password: MOT_DE_PASSE_ACTIVATION },
        CONTEXT_ACTIVATION,
        depsActivation(),
      ),
      ConflictError,
    );
    expect(error.statusCode).toBe(409);

    const invitation = await db.orm.public.Invitation.where({
      id: invitationId,
    }).first();
    expect(invitation?.usedAt).toBeNull();
    const accounts = await db.orm.public.Account.where({ userId }).all();
    expect(accounts).toHaveLength(0);
    const audits = await db.orm.public.AuditLog.where({
      action: ACCESS_AUDIT_ACTIONS.ACCOUNT_ACTIVATED,
      resourceId: userId,
    }).all();
    expect(audits).toHaveLength(0);
  });

  it('deux activations simultanées : une seule aboutit', async () => {
    const { userId, token } = await inviter();

    const results = await Promise.allSettled([
      activateInvitation(
        { token, password: MOT_DE_PASSE_ACTIVATION },
        CONTEXT_ACTIVATION,
        depsActivation(),
      ),
      activateInvitation(
        { token, password: MOT_DE_PASSE_ACTIVATION },
        CONTEXT_ACTIVATION,
        depsActivation(),
      ),
    ]);

    const réussies = results.filter((r) => r.status === 'fulfilled');
    expect(réussies).toHaveLength(1);
    const refusées = results.filter((r) => r.status === 'rejected');
    expect(refusées).toHaveLength(1);
    const erreur = (refusées[0] as PromiseRejectedResult).reason as Error;
    expect(
      erreur instanceof ConflictError || erreur instanceof NotFoundError,
    ).toBe(true);

    const audits = await db.orm.public.AuditLog.where({
      action: ACCESS_AUDIT_ACTIONS.ACCOUNT_ACTIVATED,
      resourceId: userId,
    }).all();
    expect(audits).toHaveLength(1);
    const accounts = await db.orm.public.Account.where({ userId }).all();
    expect(accounts).toHaveLength(1);
  });
});

describeDatabase('access.service — liste des invitations', () => {
  let admin: AccessActor;

  beforeEach(async () => {
    await cleanupTestDatabase();
    const row = await buildUser({ role: UserRole.ADMIN });
    admin = { id: row.id };
  });

  it('liste fermée, états dérivés et pagination par curseur', async () => {
    const base = Date.now();
    const maintenant = Temporal.Instant.fromEpochMilliseconds(base);
    const invitationValide = await buildInvitation({
      invitedById: admin.id,
      createdAt: Temporal.Instant.fromEpochMilliseconds(base),
      expiresAt: Temporal.Instant.fromEpochMilliseconds(
        base + TTL_INVITATION_MS,
      ),
    });
    const invitationExpiree = await buildInvitation({
      invitedById: admin.id,
      createdAt: Temporal.Instant.fromEpochMilliseconds(base + 1000),
      expiresAt: Temporal.Instant.fromEpochMilliseconds(base - 1000),
    });
    const invitationRevoquee = await buildInvitation({
      invitedById: admin.id,
      createdAt: Temporal.Instant.fromEpochMilliseconds(base + 2000),
      expiresAt: Temporal.Instant.fromEpochMilliseconds(base - 1000),
      revokedAt: maintenant,
    });
    const invitationUtilisee = await buildInvitation({
      invitedById: admin.id,
      createdAt: Temporal.Instant.fromEpochMilliseconds(base + 3000),
      expiresAt: Temporal.Instant.fromEpochMilliseconds(base - 1000),
      usedAt: maintenant,
    });

    const premier = await listInvitations(
      { limit: 2 },
      { clock: new FixedClock(base) },
    );
    const second = await listInvitations(
      { limit: 2, cursor: premier.nextCursor as string },
      { clock: new FixedClock(base) },
    );
    const defauts = await listInvitations({}, { clock: new FixedClock(base) });

    expect(premier.pagination).toStrictEqual({ limit: 2, total: 4 });
    expect(defauts.pagination).toStrictEqual({ limit: 20, total: 4 });
    expect(premier.invitations).toHaveLength(2);
    expect(second.invitations).toHaveLength(2);
    expect(second.nextCursor).toBeNull();
    const ids = [...premier.invitations, ...second.invitations].map(
      (invitation) => invitation.id,
    );
    expect(new Set(ids)).toEqual(
      new Set([
        invitationValide.id,
        invitationExpiree.id,
        invitationRevoquee.id,
        invitationUtilisee.id,
      ]),
    );

    const champs = [
      'createdAt',
      'email',
      'expired',
      'expiresAt',
      'id',
      'revoked',
      'revokedAt',
      'role',
      'used',
      'usedAt',
      'valid',
    ].toSorted();
    for (const invitation of defauts.invitations) {
      expect(Object.keys(invitation).toSorted()).toStrictEqual(champs);
    }

    const parId = new Map(
      defauts.invitations.map((invitation) => [invitation.id, invitation]),
    );
    expect(parId.get(invitationValide.id)).toMatchObject({
      valid: true,
      expired: false,
      used: false,
      revoked: false,
      usedAt: null,
      revokedAt: null,
    });
    expect(parId.get(invitationExpiree.id)).toMatchObject({
      valid: false,
      expired: true,
      used: false,
      revoked: false,
    });
    expect(parId.get(invitationRevoquee.id)).toMatchObject({
      valid: false,
      expired: false,
      used: false,
      revoked: true,
    });
    expect(parId.get(invitationUtilisee.id)).toMatchObject({
      valid: false,
      expired: false,
      used: true,
      revoked: false,
    });
    expect(JSON.stringify(defauts)).not.toMatch(/token|hash|password/i);
  });

  it('curseur invalide : VALIDATION_ERROR « Curseur invalide »', async () => {
    await expect(
      listInvitations(
        { cursor: 'not-base64-!!!' },
        { clock: new FixedClock(Date.now()) },
      ),
    ).rejects.toThrow('Curseur invalide');
  });
});

const CHAMPS_COMPTES_AUTORISES = [
  'id',
  'email',
  'name',
  'role',
  'status',
  'lastLoginAt',
  'createdAt',
  'verified',
];

describeDatabase('access.service — liste des comptes', () => {
  let admin: AccessActor;
  let adminCreeLe: Temporal.Instant;

  beforeEach(async () => {
    await cleanupTestDatabase();
    const row = await buildUser({ role: UserRole.ADMIN });
    admin = { id: row.id };
    adminCreeLe = row.createdAt;
  });

  it('liste fermée : aucune donnée sensible renvoyée, même présente en base', async () => {
    const target = await buildUser({
      status: UserStatus.ACTIVE,
      name: 'Cible fictive',
    });
    await db.orm.public.Account.create({
      id: `acct_${crypto.randomUUID()}`,
      accountId: target.id,
      providerId: 'credential',
      userId: target.id,
      password: 'hachage-factice-jamais-reel',
      createdAt: Temporal.Instant.fromEpochMilliseconds(Date.now()) as never,
    });
    await db.orm.public.TwoFactor.create({
      id: `tfa_${crypto.randomUUID()}`,
      secret: 'SECRET-TOTP-FACTICE',
      backupCodes: 'codes-de-secours-factices',
      userId: target.id,
    });
    await buildInvitation({ userId: target.id, invitedById: admin.id });

    const result = await listAccounts({});

    expect(result.accounts.length).toBeGreaterThan(0);
    for (const compte of result.accounts) {
      expect(Object.keys(compte).toSorted()).toStrictEqual(
        [...CHAMPS_COMPTES_AUTORISES].toSorted(),
      );
    }
    const json = JSON.stringify(result);
    expect(json).not.toContain('hachage-factice-jamais-reel');
    expect(json).not.toContain('SECRET-TOTP-FACTICE');
    expect(json).not.toMatch(/password/i);
    expect(json).not.toMatch(/secret/i);
    expect(json).not.toMatch(/token/i);
    expect(json).not.toMatch(/hash/i);
  });

  it('pagination par curseur : fenêtres disjointes, total stable, défauts limit=20', async () => {
    const base = adminCreeLe.epochMilliseconds + 1000;
    await Promise.all(
      Array.from({ length: 5 }, (_, index) =>
        buildUser({
          name: `Compte paginé ${crypto.randomUUID()}`,
          createdAt: Temporal.Instant.fromEpochMilliseconds(
            base + index * 1000,
          ),
        }),
      ),
    );

    const premiereFenetre = await listAccounts({ limit: 2 });
    const deuxiemeFenetre = await listAccounts({
      limit: 2,
      cursor: premiereFenetre.nextCursor as string,
    });
    const troisiemeFenetre = await listAccounts({
      limit: 2,
      cursor: deuxiemeFenetre.nextCursor as string,
    });
    const defauts = await listAccounts({});

    expect(premiereFenetre.pagination).toStrictEqual({ limit: 2, total: 6 });
    expect(deuxiemeFenetre.pagination).toStrictEqual({ limit: 2, total: 6 });
    expect(defauts.pagination).toStrictEqual({ limit: 20, total: 6 });
    expect(premiereFenetre.accounts).toHaveLength(2);
    expect(deuxiemeFenetre.accounts).toHaveLength(2);

    const ids = [premiereFenetre, deuxiemeFenetre, troisiemeFenetre].flatMap(
      (fenetre) => fenetre.accounts.map((compte) => compte.id),
    );
    expect(ids).toHaveLength(6);
    expect(new Set(ids).size).toBe(6);
    expect(troisiemeFenetre.accounts).toHaveLength(2);
    expect(troisiemeFenetre.nextCursor).toBeNull();
    expect(defauts.accounts).toHaveLength(6);
    expect(defauts.nextCursor).toBeNull();
  });

  it('curseur : dernière fenêtre partielle sans nextCursor', async () => {
    const base = adminCreeLe.epochMilliseconds + 1000;
    await Promise.all(
      Array.from({ length: 4 }, (_, index) =>
        buildUser({
          name: `Compte partiel ${crypto.randomUUID()}`,
          createdAt: Temporal.Instant.fromEpochMilliseconds(
            base + index * 1000,
          ),
        }),
      ),
    );

    const premiereFenetre = await listAccounts({ limit: 3 });
    const fin = await listAccounts({
      limit: 3,
      cursor: premiereFenetre.nextCursor as string,
    });

    expect(premiereFenetre.accounts).toHaveLength(3);
    expect(premiereFenetre.pagination).toStrictEqual({ limit: 3, total: 5 });
    expect(fin.accounts).toHaveLength(2);
    expect(fin.nextCursor).toBeNull();
    expect(fin.pagination).toStrictEqual({ limit: 3, total: 5 });
  });

  it('curseur invalide : VALIDATION_ERROR « Curseur invalide »', async () => {
    await expect(listAccounts({ cursor: 'not-base64-!!!' })).rejects.toThrow(
      'Curseur invalide',
    );
  });

  it('search : email et name, insensible à la casse, total filtré', async () => {
    const specific = await buildUser({
      email: 'zoe.particuliere@nutrilink.test',
      name: 'Zoé Spécifique',
    });
    await buildUser({
      email: `autre+${crypto.randomUUID()}@nutrilink.test`,
      name: 'Autre Compte',
    });
    await buildUser({
      email: `.encore+${crypto.randomUUID()}@nutrilink.test`,
      name: 'Point . Séparé',
    });

    const parEmail = await listAccounts({ search: 'PARTICULIERE', limit: 50 });
    expect(parEmail.accounts.map((compte) => compte.id)).toStrictEqual([
      specific.id,
    ]);
    expect(parEmail.pagination).toStrictEqual({ limit: 50, total: 1 });

    const parName = await listAccounts({ search: 'spécif', limit: 50 });
    expect(parName.accounts.map((compte) => compte.id)).toStrictEqual([
      specific.id,
    ]);

    const sansResultat = await listAccounts({ search: 'inexistant-xyz' });
    expect(sansResultat.accounts).toHaveLength(0);
    expect(sansResultat.nextCursor).toBeNull();
    expect(sansResultat.pagination.total).toBe(0);
  });

  it('search : les métacaractères LIKE sont littéraux, curseur compatible', async () => {
    const avecPercent = await buildUser({
      email: `pct+${crypto.randomUUID()}@nutrilink.test`,
      name: 'Remise 100% valeur',
    });
    await buildUser({
      email: `pct2+${crypto.randomUUID()}@nutrilink.test`,
      name: 'Pourcentage pas pareil',
    });
    await buildUser({ name: 'Deuxieme compte filtre' });

    const resultats = await listAccounts({ search: '% valeur', limit: 50 });
    expect(resultats.accounts.map((compte) => compte.id)).toStrictEqual([
      avecPercent.id,
    ]);

    const premier = await listAccounts({ search: 'compte', limit: 1 });
    expect(premier.accounts).toHaveLength(1);
    expect(premier.nextCursor).not.toBeNull();
    const second = await listAccounts({
      search: 'compte',
      limit: 1,
      cursor: premier.nextCursor as string,
    });
    expect(second.accounts).toHaveLength(1);
    expect(second.accounts[0].id).not.toBe(premier.accounts[0].id);
  });

  it('role et status : filtres seuls, combinés et compatibles avec search/curseur', async () => {
    const nutriActif = await buildUser({
      role: UserRole.NUTRITIONIST,
      status: UserStatus.ACTIVE,
      name: 'Filtre Nutri Actif',
    });
    await buildUser({
      role: UserRole.NUTRITIONIST,
      status: UserStatus.INVITED,
      emailVerified: false,
      name: 'Filtre Nutri Invite',
    });
    const pharmaActif = await buildUser({
      role: UserRole.PHARMACY,
      status: UserStatus.ACTIVE,
      name: 'Filtre Pharma Actif',
    });

    const parRole = await listAccounts({
      role: UserRole.NUTRITIONIST,
      limit: 50,
    });
    expect(
      parRole.accounts.every((c) => c.role === UserRole.NUTRITIONIST),
    ).toBe(true);
    expect(parRole.accounts.map((c) => c.id)).toContain(nutriActif.id);
    expect(parRole.accounts.map((c) => c.id)).not.toContain(pharmaActif.id);

    const parStatut = await listAccounts({
      status: UserStatus.INVITED,
      limit: 50,
    });
    expect(
      parStatut.accounts.every((c) => c.status === UserStatus.INVITED),
    ).toBe(true);

    const combine = await listAccounts({
      role: UserRole.NUTRITIONIST,
      status: UserStatus.ACTIVE,
      limit: 50,
    });
    expect(combine.accounts.map((c) => c.id)).toStrictEqual([nutriActif.id]);
    expect(combine.pagination).toStrictEqual({ limit: 50, total: 1 });

    const avecSearch = await listAccounts({
      role: UserRole.NUTRITIONIST,
      status: UserStatus.ACTIVE,
      search: 'Nutri Actif',
      limit: 50,
    });
    expect(avecSearch.accounts.map((c) => c.id)).toStrictEqual([nutriActif.id]);

    const sansResultat = await listAccounts({
      role: UserRole.PHARMACY,
      status: UserStatus.INVITED,
      limit: 50,
    });
    expect(sansResultat.accounts).toHaveLength(0);
    expect(sansResultat.nextCursor).toBeNull();
    expect(sansResultat.pagination.total).toBe(0);

    const nutriActifDeux = await buildUser({
      role: UserRole.NUTRITIONIST,
      status: UserStatus.ACTIVE,
      name: 'Second Nutri Actif',
    });
    const premier = await listAccounts({
      role: UserRole.NUTRITIONIST,
      status: UserStatus.ACTIVE,
      limit: 1,
    });
    expect(premier.accounts).toHaveLength(1);
    expect(premier.pagination).toStrictEqual({ limit: 1, total: 2 });
    expect(premier.nextCursor).not.toBeNull();

    const second = await listAccounts({
      role: UserRole.NUTRITIONIST,
      status: UserStatus.ACTIVE,
      limit: 1,
      cursor: premier.nextCursor as string,
    });
    expect(second.accounts).toHaveLength(1);
    expect(second.accounts[0].id).not.toBe(premier.accounts[0].id);
    expect(new Set([premier.accounts[0].id, second.accounts[0].id])).toEqual(
      new Set([nutriActif.id, nutriActifDeux.id]),
    );
    expect(second.nextCursor).toBeNull();
  });

  it('tri déterministe : createdAt desc puis départage id desc à horodatage égal', async () => {
    const instantPartage = Temporal.Instant.fromEpochMilliseconds(
      1_700_000_000_000,
    ) as never;
    await Promise.all(
      ['usr_zz_liaison', 'usr_aa_liaison', 'usr_mm_liaison'].map((id) =>
        db.orm.public.User.create({
          id,
          email: `tri+${id}@nutrilink.test`,
          name: 'Compte de tri',
          emailVerified: true,
          role: UserRole.NUTRITIONIST,
          status: UserStatus.ACTIVE,
          createdAt: instantPartage,
        }),
      ),
    );
    const recent = await buildUser();

    const premier = await listAccounts({ limit: 50 });
    const second = await listAccounts({ limit: 50 });

    const ids = premier.accounts.map((compte) => compte.id);
    expect(ids).toStrictEqual(second.accounts.map((compte) => compte.id));
    expect(ids.filter((id) => id.endsWith('_liaison'))).toStrictEqual([
      'usr_zz_liaison',
      'usr_mm_liaison',
      'usr_aa_liaison',
    ]);
    expect(ids.indexOf(recent.id)).toBeLessThan(ids.indexOf('usr_zz_liaison'));
  });

  it('lastLoginAt : colonne réelle users.last_login_at — null explicite, ISO sinon', async () => {
    const sansLogin = await buildUser({ name: 'Jamais connecté' });
    const avecLogin = await buildUser({
      name: 'Déjà connecté',
      lastLoginAt: Temporal.Instant.fromEpochMilliseconds(
        1_700_000_000_000,
      ) as never,
    });

    const result = await listAccounts({ limit: 50 });
    const parId = new Map(
      result.accounts.map((compte) => [compte.id, compte] as const),
    );

    expect(parId.get(sansLogin.id)?.lastLoginAt).toBeNull();
    const iso = parId.get(avecLogin.id)?.lastLoginAt;
    expect(typeof iso).toBe('string');
    expect(Date.parse(iso as string)).toBe(1_700_000_000_000);
    expect(typeof parId.get(sansLogin.id)?.createdAt).toBe('string');
  });

  it('tous les statuts visibles par l’admin : INVITED, ACTIVE, SUSPENDED, REVOKED', async () => {
    const invite = await buildUser({
      status: UserStatus.INVITED,
      emailVerified: false,
    });
    const active = await buildUser({ status: UserStatus.ACTIVE });
    const suspended = await buildUser({ status: UserStatus.SUSPENDED });
    const revoked = await buildUser({ status: UserStatus.REVOKED });

    const result = await listAccounts({ limit: 50 });
    const parId = new Map(
      result.accounts.map((compte) => [compte.id, compte] as const),
    );

    expect(parId.get(invite.id)?.status).toBe(UserStatus.INVITED);
    expect(parId.get(active.id)?.status).toBe(UserStatus.ACTIVE);
    expect(parId.get(suspended.id)?.status).toBe(UserStatus.SUSPENDED);
    expect(parId.get(revoked.id)?.status).toBe(UserStatus.REVOKED);
    expect(parId.get(invite.id)?.name).toBe('Compte de test NutriLink');
  });

  it('verified : nutritionniste vérifié et pharmacie approuvée à true, les autres à false', async () => {
    const nutriVerifie = await buildUser({ role: UserRole.NUTRITIONIST });
    const nutriNonVerifie = await buildUser({ role: UserRole.NUTRITIONIST });
    const pharmacienApprouve = await buildUser({ role: UserRole.PHARMACY });
    const sansProfil = await buildUser({ role: UserRole.NUTRITIONIST });

    await buildNutritionistProfile({
      userId: nutriVerifie.id,
      firstName: 'AliceFictiveVerified',
      isVerified: true,
    });
    await buildNutritionistProfile({
      userId: nutriNonVerifie.id,
      isVerified: false,
    });

    const officine = await buildPharmacy({
      approvedAt: Temporal.Instant.fromEpochMilliseconds(Date.now()) as never,
      approvedById: admin.id,
    });
    await buildPharmacyMember({
      pharmacyId: officine.id,
      userId: pharmacienApprouve.id,
      isActive: true,
    });

    const result = await listAccounts({ limit: 50 });
    const parId = new Map(
      result.accounts.map((compte) => [compte.id, compte] as const),
    );

    expect(parId.get(nutriVerifie.id)?.verified).toBe(true);
    expect(parId.get(pharmacienApprouve.id)?.verified).toBe(true);
    expect(parId.get(nutriNonVerifie.id)?.verified).toBe(false);
    expect(parId.get(sansProfil.id)?.verified).toBe(false);
    expect(parId.get(admin.id)?.verified).toBe(false);

    const json = JSON.stringify(result);
    expect(json).not.toContain('AliceFictiveVerified');
    expect(json).not.toContain('professionalId');
  });
});

async function creerSession(userId: string): Promise<void> {
  await db.orm.public.Session.create({
    id: `sess_${crypto.randomUUID()}`,
    token: crypto.randomUUID().replaceAll('-', ''),
    expiresAt: Temporal.Instant.fromEpochMilliseconds(
      Date.now() + 3_600_000,
    ) as never,
    createdAt: Temporal.Instant.fromEpochMilliseconds(Date.now()) as never,
    userId,
  });
}

async function sessionsDe(userId: string): Promise<number> {
  return (await db.orm.public.Session.where({ userId }).all()).length;
}

async function auditsPour(action: string, resourceId: string): Promise<number> {
  return (await db.orm.public.AuditLog.where({ action, resourceId }).all())
    .length;
}

describeDatabase('access.service — transitions de statut', () => {
  let admin: AccessActor;

  beforeEach(async () => {
    await cleanupTestDatabase();
    const row = await buildUser({ role: UserRole.ADMIN });
    admin = { id: row.id };
  });

  const TRANSITIONS_AUTORISEES: {
    source: UserStatus;
    action: AccountStatusAction;
    cible: AccountStatusTarget;
    audit: string;
    sessionsCoupees: boolean;
  }[] = [
    {
      source: UserStatus.ACTIVE,
      action: 'suspend',
      cible: UserStatus.SUSPENDED,
      audit: ACCESS_AUDIT_ACTIONS.ACCOUNT_SUSPENDED,
      sessionsCoupees: true,
    },
    {
      source: UserStatus.SUSPENDED,
      action: 'reactivate',
      cible: UserStatus.ACTIVE,
      audit: ACCESS_AUDIT_ACTIONS.ACCOUNT_REACTIVATED,
      sessionsCoupees: false,
    },
    {
      source: UserStatus.ACTIVE,
      action: 'revoke',
      cible: UserStatus.REVOKED,
      audit: ACCESS_AUDIT_ACTIONS.ACCOUNT_REVOKED,
      sessionsCoupees: true,
    },
    {
      source: UserStatus.SUSPENDED,
      action: 'revoke',
      cible: UserStatus.REVOKED,
      audit: ACCESS_AUDIT_ACTIONS.ACCOUNT_REVOKED,
      sessionsCoupees: true,
    },
  ];

  it('chaque transition autorisée : statut final + sessions de la cible supprimées + audit transactionnel', async () => {
    await Promise.all(
      TRANSITIONS_AUTORISEES.map(async (cas) => {
        const target = await buildUser({ status: cas.source });
        await creerSession(target.id);
        await creerSession(target.id);
        const autre = await buildUser({ status: UserStatus.ACTIVE });
        await creerSession(autre.id);

        const response = await changeAccountStatus(
          target.id,
          cas.action,
          admin,
          CONTEXT_ESSAI,
        );

        expect(response).toStrictEqual({
          userId: target.id,
          status: cas.cible,
        });

        const user = await db.orm.public.User.where({ id: target.id }).first();
        expect(user?.status).toBe(cas.cible);

        expect(await sessionsDe(target.id)).toBe(cas.sessionsCoupees ? 0 : 2);
        expect(await sessionsDe(autre.id)).toBe(1);
        expect(
          await db.orm.public.User.where({ id: target.id }).first(),
        ).not.toBeNull();

        expect(await auditsPour(cas.audit, target.id)).toBe(1);
        const audit = await db.orm.public.AuditLog.where({
          action: cas.audit,
          resourceId: target.id,
        }).first();
        expect(audit?.userId).toBe(admin.id);
        expect(audit?.resource).toBe(ACCESS_RESOURCES_TYPE.USER);
        expect(audit?.ipAddress).toBe(CONTEXT_ESSAI.ipAddress);
        expect(audit?.userAgent).toBe(CONTEXT_ESSAI.userAgent);
        expect(JSON.stringify(audit?.metadata)).not.toMatch(
          /token|password|secret/i,
        );
      }),
    );
  });

  it('refus sans AUCUNE modification : transitions interdites (dont INVITED→* et REVOKED→* terminal) ⇒ 409', async () => {
    const TRANSITIONS_INTERDITES: {
      source: UserStatus;
      action: AccountStatusAction;
    }[] = [
      { source: UserStatus.INVITED, action: 'suspend' },
      { source: UserStatus.INVITED, action: 'reactivate' },
      { source: UserStatus.INVITED, action: 'revoke' },
      { source: UserStatus.ACTIVE, action: 'reactivate' },
      { source: UserStatus.SUSPENDED, action: 'suspend' },
      { source: UserStatus.REVOKED, action: 'suspend' },
      { source: UserStatus.REVOKED, action: 'reactivate' },
      { source: UserStatus.REVOKED, action: 'revoke' },
    ];

    await Promise.all(
      TRANSITIONS_INTERDITES.map(async (cas) => {
        const target = await buildUser({
          status: cas.source,
          emailVerified: cas.source !== UserStatus.INVITED,
        });
        await creerSession(target.id);

        const error = await expectError(
          changeAccountStatus(target.id, cas.action, admin, CONTEXT_ESSAI),
          ConflictError,
        );
        expect(error.statusCode).toBe(409);

        const user = await db.orm.public.User.where({ id: target.id }).first();
        expect(user?.status).toBe(cas.source);
        expect(await sessionsDe(target.id)).toBe(1);
        const audits = await db.orm.public.AuditLog.where({
          resourceId: target.id,
        }).all();
        expect(audits).toHaveLength(0);
      }),
    );
  });

  it('un admin ne peut pas se suspendre ni se révoquer lui-même : 409, aucun effet de bord', async () => {
    const adminRow = await db.orm.public.User.where({ id: admin.id }).first();
    expect(adminRow?.status).toBe(UserStatus.ACTIVE);
    await creerSession(admin.id);

    const erreurs = await Promise.all(
      (['suspend', 'revoke'] as AccountStatusAction[]).map((action) =>
        expectError(
          changeAccountStatus(admin.id, action, admin, CONTEXT_ESSAI),
          ConflictError,
        ),
      ),
    );
    for (const error of erreurs) {
      expect(error.statusCode).toBe(409);
    }

    const adminAfter = await db.orm.public.User.where({
      id: admin.id,
    }).first();
    expect(adminAfter?.status).toBe(UserStatus.ACTIVE);
    expect(await sessionsDe(admin.id)).toBe(1);
    const audits = await db.orm.public.AuditLog.where({
      resourceId: admin.id,
    }).all();
    expect(audits).toHaveLength(0);
  });

  it('404 uniforme sur cible inconnue (anti-IDOR), aucune écriture', async () => {
    const error = await expectError(
      changeAccountStatus('usr_inexistant', 'suspend', admin, CONTEXT_ESSAI),
      NotFoundError,
    );
    expect(error.statusCode).toBe(404);
    expect(error.message).toBe('Ressource introuvable : Compte');
    const audits = await db.orm.public.AuditLog.where({}).all();
    expect(audits).toHaveLength(0);
  });

  it('course simulée : deux suspensions parallèles ⇒ une réussie, une 409, un seul audit', async () => {
    const target = await buildUser({ status: UserStatus.ACTIVE });
    await creerSession(target.id);
    await creerSession(target.id);

    const results = await Promise.allSettled([
      changeAccountStatus(target.id, 'suspend', admin, CONTEXT_ESSAI),
      changeAccountStatus(target.id, 'suspend', admin, CONTEXT_ESSAI),
    ]);

    const réussies = results.filter((r) => r.status === 'fulfilled');
    expect(réussies).toHaveLength(1);
    const refusées = results.filter((r) => r.status === 'rejected');
    expect(refusées).toHaveLength(1);
    const erreur = (refusées[0] as PromiseRejectedResult).reason as Error;
    expect(erreur).toBeInstanceOf(ConflictError);
    expect((erreur as ConflictError).statusCode).toBe(409);

    const user = await db.orm.public.User.where({ id: target.id }).first();
    expect(user?.status).toBe(UserStatus.SUSPENDED);
    expect(await sessionsDe(target.id)).toBe(0);
    expect(
      await auditsPour(ACCESS_AUDIT_ACTIONS.ACCOUNT_SUSPENDED, target.id),
    ).toBe(1);
  });

  it('échec en fin de transaction (FK audit) ⇒ rollback : statut, sessions et audit cohérents', async () => {
    const target = await buildUser({ status: UserStatus.ACTIVE });
    await creerSession(target.id);
    await db.orm.public.User.where({ id: admin.id }).deleteAll().toArray();

    let erreur: unknown = null;
    try {
      await changeAccountStatus(target.id, 'suspend', admin, CONTEXT_ESSAI);
    } catch (error) {
      erreur = error;
    }
    expect(erreur).toBeInstanceOf(Error);
    expect(String((erreur as Error).message).toLowerCase()).toContain(
      'foreign key',
    );

    const user = await db.orm.public.User.where({ id: target.id }).first();
    expect(user?.status).toBe(UserStatus.ACTIVE);
    expect(await sessionsDe(target.id)).toBe(1);
    const audits = await db.orm.public.AuditLog.where({}).all();
    expect(audits).toHaveLength(0);
  });
});

describe('access.service — getResetPasswordTokenState', () => {
  const nowMs = 1_800_000_000_000;
  const clock = new FixedClock(nowMs);

  it('retourne un état invalide sans requête pour un token vide', async () => {
    const verificationWhereSpy = spyOn(db.orm.public.Verification, 'where');

    try {
      await expect(
        getResetPasswordTokenState('  ', { clock }),
      ).resolves.toStrictEqual({ valid: false, expired: false });
      expect(verificationWhereSpy).not.toHaveBeenCalled();
    } finally {
      verificationWhereSpy.mockRestore();
    }
  });

  it('retourne un état invalide pour un token inconnu', async () => {
    const verificationWhereSpy = spyOn(
      db.orm.public.Verification,
      'where',
    ).mockReturnValue({ first: async () => null } as never);

    try {
      await expect(
        getResetPasswordTokenState('token-inconnu', { clock }),
      ).resolves.toStrictEqual({ valid: false, expired: false });
    } finally {
      verificationWhereSpy.mockRestore();
    }
  });

  it('indique un token expiré sans rechercher de compte', async () => {
    const verificationWhereSpy = spyOn(
      db.orm.public.Verification,
      'where',
    ).mockReturnValue({
      first: async () => ({
        value: 'usr-reset-test',
        expiresAt: Temporal.Instant.fromEpochMilliseconds(nowMs - 1),
      }),
    } as never);

    try {
      await expect(
        getResetPasswordTokenState('token-expire', { clock }),
      ).resolves.toStrictEqual({ valid: false, expired: true });
    } finally {
      verificationWhereSpy.mockRestore();
    }
  });

  it('masque l’adresse email pour un token valide', async () => {
    const email = 'reset+test@nutrilink.test';
    const verificationWhereSpy = spyOn(
      db.orm.public.Verification,
      'where',
    ).mockReturnValue({
      first: async () => ({
        value: 'usr-reset-test',
        expiresAt: Temporal.Instant.fromEpochMilliseconds(nowMs + 60_000),
      }),
    } as never);
    const userWhereSpy = spyOn(db.orm.public.User, 'where').mockReturnValue({
      select: () => ({ first: async () => ({ email }) }),
    } as never);

    try {
      await expect(
        getResetPasswordTokenState('token-valide', { clock }),
      ).resolves.toStrictEqual({
        valid: true,
        expired: false,
        maskedEmail: maskEmail(email),
      });
    } finally {
      userWhereSpy.mockRestore();
      verificationWhereSpy.mockRestore();
    }
  });

  it('lève NotFoundError si le token pointe vers un compte absent', async () => {
    const verificationWhereSpy = spyOn(
      db.orm.public.Verification,
      'where',
    ).mockReturnValue({
      first: async () => ({
        value: 'usr-reset-absent',
        expiresAt: Temporal.Instant.fromEpochMilliseconds(nowMs + 60_000),
      }),
    } as never);
    const userWhereSpy = spyOn(db.orm.public.User, 'where').mockReturnValue({
      select: () => ({ first: async () => null }),
    } as never);

    try {
      await expectError(
        getResetPasswordTokenState('token-sans-compte', { clock }),
        NotFoundError,
      );
    } finally {
      userWhereSpy.mockRestore();
      verificationWhereSpy.mockRestore();
    }
  });
});
