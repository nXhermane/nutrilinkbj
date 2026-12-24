import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';

import { UserStatus, UserRole } from '@nutrilink/database';
import { Elysia } from 'elysia';

import { API_VERSION_PREFIX } from '../../lib/api-version';
import { auth } from '../../lib/auth';
import { db } from '../../lib/db';
import { authRoutes } from '../../plugins/auth.plugin';
import {
  errorPlugin,
  type ErrorResponseBody,
} from '../../plugins/error.plugin';
import { securityPlugin } from '../../plugins/security.plugin';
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
import { ACCESS_AUDIT_ACTIONS } from './access.audit';
import { ROLE_PERMISSIONS } from './access.policies';
import {
  adminAccessModule,
  authPublicRoutes,
  invitationPublicRoutes,
  meAccessModule,
} from './access.routes';
import { createInvitation } from './access.service';
import type {
  ActivateInvitationResponse,
  ChangeStatusResponse,
  CreateInvitationResponse,
  InvitationState,
  ListAccountsResponse,
  ListInvitationsResponse,
  MeResponse,
  RevokeInvitationResponse,
} from './access.types';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

declare const Temporal: {
  Instant: {
    fromEpochMilliseconds(epochMilliseconds: number): unknown;
  };
};

class CaptureMailer implements Mailer {
  readonly messages: { to: string; subject: string; html: string }[] = [];

  async send(
    to: string,
    subject: string,
    html: string,
  ): Promise<MailSendResult> {
    this.messages.push({ to, subject, html });
    return { ok: true };
  }
}

let getSessionSpy: ReturnType<typeof spyOn> | null = null;

afterEach(() => {
  getSessionSpy?.mockRestore();
  getSessionSpy = null;
});

function sessionUtilisateur(id: string, role: UserRole): void {
  getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue({
    user: {
      id,
      name: 'Compte de test NutriLink',
      email: `route+${id}@nutrilink.test`,
      emailVerified: true,
      role,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    session: {
      id: 'sess-test',
      userId: id,
      token: 'session-test-factice',
      expiresAt: new Date(Date.now() + 3_600_000),
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  } as never);
}

function construireApp(mailer: Mailer) {
  return new Elysia({ prefix: API_VERSION_PREFIX })
    .use(errorPlugin)
    .use(securityPlugin)
    .decorate('mailer', mailer)
    .decorate('clock', new FixedClock(Date.now()))
    .use(adminAccessModule);
}

function construireAppMe() {
  return new Elysia({ prefix: API_VERSION_PREFIX })
    .use(errorPlugin)
    .use(securityPlugin)
    .use(meAccessModule);
}

function requisitionInvitations(body: unknown): Promise<Response> {
  return construireApp(new CaptureMailer()).handle(
    new Request('http://localhost/api/v1/admin/invitations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

function requeteListeInvitations(query = ''): Promise<Response> {
  const suffixe = query.length > 0 ? `?${query}` : '';
  return construireApp(new CaptureMailer()).handle(
    new Request(`http://localhost/api/v1/admin/invitations${suffixe}`),
  );
}

function requisitionRevoke(invitationId: string): Promise<Response> {
  return construireApp(new CaptureMailer()).handle(
    new Request(
      `http://localhost/api/v1/admin/invitations/${invitationId}/revoke`,
      { method: 'POST' },
    ),
  );
}

describe('access.routes — contrôle d’accès admin (sans BDD)', () => {
  it('401 sans session sur POST /api/v1/admin/invitations', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await requisitionInvitations({
      email: 'cible+test@nutrilink.test',
      role: UserRole.NUTRITIONIST,
    });

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('403 pour un rôle non-ADMIN sur POST /api/v1/admin/invitations', async () => {
    sessionUtilisateur('usr-routage-nutri', UserRole.NUTRITIONIST);

    const res = await requisitionInvitations({
      email: 'cible+test@nutrilink.test',
      role: UserRole.NUTRITIONIST,
    });

    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('401 sans session sur POST /api/v1/admin/invitations/:id/resend', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await construireApp(new CaptureMailer()).handle(
      new Request(
        'http://localhost/api/v1/admin/invitations/invt_inconnue/resend',
        { method: 'POST' },
      ),
    );

    expect(res.status).toBe(401);
  });

  it('422 VALIDATION_ERROR si le corps soumet le rôle ADMIN', async () => {
    sessionUtilisateur('usr-routage-admin', UserRole.ADMIN);

    const res = await requisitionInvitations({
      email: 'cible+test@nutrilink.test',
      role: 'ADMIN',
    });

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 VALIDATION_ERROR si l’email est mal formé', async () => {
    sessionUtilisateur('usr-routage-admin2', UserRole.ADMIN);

    const res = await requisitionInvitations({
      email: 'pas-un-email',
      role: UserRole.PHARMACY,
    });

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });
});

describeDatabase(
  'access.routes — création d’invitation 201 (intégration BDD)',
  () => {
    let mailer: CaptureMailer;
    let adminId: string;

    beforeEach(async () => {
      await cleanupTestDatabase();
      mailer = new CaptureMailer();
      const admin = await buildUser({ role: UserRole.ADMIN });
      adminId = admin.id;
      sessionUtilisateur(adminId, UserRole.ADMIN);
    });

    it('201 { invitationId, emailSent: true } pour un ADMIN avec email libre', async () => {
      const email = `route+${crypto.randomUUID()}@nutrilink.test`;
      const app = construireApp(mailer);

      const res = await app.handle(
        new Request('http://localhost/api/v1/admin/invitations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, role: UserRole.NUTRITIONIST }),
        }),
      );
      const body = (await res.json()) as CreateInvitationResponse;

      expect(res.status).toBe(201);
      expect(body.emailSent).toBe(true);
      expect(typeof body.invitationId).toBe('string');

      const user = await db.orm.public.User.where({ email }).first();
      expect(user?.status).toBe(UserStatus.INVITED);
      expect(user?.emailVerified).toBe(false);
      expect(mailer.messages).toHaveLength(1);
    });

    it('409 CONFLICT (enveloppe enrichie) si l’email a déjà un compte actif', async () => {
      const existing = await buildUser({ status: UserStatus.ACTIVE });
      const app = construireApp(mailer);

      const res = await app.handle(
        new Request('http://localhost/api/v1/admin/invitations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: existing.email,
            role: UserRole.NUTRITIONIST,
          }),
        }),
      );

      expect(res.status).toBe(409);
      const body = (await res.json()) as ErrorResponseBody;
      expect(body.error.code).toBe('CONFLICT');
      expect(body.error.requestId).toEqual(expect.any(String));
    });
  },
);

const MOT_DE_PASSE_ROUTE = 'Activation-Publique-2026!';

function construireAppPublique(clock: FixedClock, mailer: Mailer) {
  const v1 = new Elysia({ prefix: API_VERSION_PREFIX })
    .decorate('mailer', mailer)
    .decorate('clock', clock)
    .use(adminAccessModule)
    .use(invitationPublicRoutes)
    .use(authPublicRoutes);

  return new Elysia()
    .use(errorPlugin)
    .use(securityPlugin)
    .use(v1)
    .use(authRoutes);
}

describe('access.routes — GET état : résolution custom et refus uniforme (sans BDD)', () => {
  it('GET /api/v1/auth/invitation est servi par le module custom, pas absorbé par Better Auth', async () => {
    const app = construireAppPublique(
      new FixedClock(Date.now()),
      new CaptureMailer(),
    );

    const res = await app.handle(
      new Request('http://localhost/api/v1/auth/invitation?token=zz-mal-forme'),
    );

    expect(res.status).toBe(200);
    expect((await res.json()) as InvitationState).toStrictEqual({
      valid: false,
      expired: false,
      used: false,
      revoked: false,
    });
  });

  it('GET sans paramètre token ⇒ 422 VALIDATION_ERROR (validation Elysia, enveloppe enrichie)', async () => {
    const app = construireAppPublique(
      new FixedClock(Date.now()),
      new CaptureMailer(),
    );

    const res = await app.handle(
      new Request('http://localhost/api/v1/auth/invitation'),
    );

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.requestId).toEqual(expect.any(String));
  });

  it('GET /reset-password/verify sans token ⇒ 422 VALIDATION_ERROR', async () => {
    const app = construireAppPublique(
      new FixedClock(Date.now()),
      new CaptureMailer(),
    );

    const res = await app.handle(
      new Request('http://localhost/api/v1/auth/reset-password/verify'),
    );

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('POST /activate — mot de passe faible ⇒ 422 VALIDATION_ERROR avec critères dans details', async () => {
    const app = construireAppPublique(
      new FixedClock(Date.now()),
      new CaptureMailer(),
    );

    const res = await app.handle(
      new Request('http://localhost/api/v1/auth/invitation/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'a'.repeat(64), password: 'court' }),
      }),
    );

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
    const fields = body.error.details?.['fields'] as
      | { path: string; message: string }[]
      | undefined;
    expect(fields?.length).toBeGreaterThan(0);
    expect(fields?.every((field) => field.path === 'password')).toBe(true);
  });

  it('POST /activate — token mal formé ⇒ 404 NOT_FOUND uniforme', async () => {
    const app = construireAppPublique(
      new FixedClock(Date.now()),
      new CaptureMailer(),
    );

    const res = await app.handle(
      new Request('http://localhost/api/v1/auth/invitation/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: 'zz-mal-forme',
          password: MOT_DE_PASSE_ROUTE,
        }),
      }),
    );

    expect(res.status).toBe(404);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('NOT_FOUND');
    expect(body.error.message).toBe('Ressource introuvable : Invitation');
  });
});

describeDatabase(
  'access.routes — état et activation HTTP (intégration BDD)',
  () => {
    let mailer: CaptureMailer;
    let clock: FixedClock;
    let app: ReturnType<typeof construireAppPublique>;

    beforeEach(async () => {
      await cleanupTestDatabase();
      mailer = new CaptureMailer();
      clock = new FixedClock(Date.now());
      app = construireAppPublique(clock, mailer);
    });

    async function inviterEnBase(): Promise<{ email: string; token: string }> {
      const adminRow = await buildUser({ role: UserRole.ADMIN });
      const email = `route+${crypto.randomUUID()}@nutrilink.test`;
      await createInvitation(
        { email, role: UserRole.NUTRITIONIST },
        { id: adminRow.id },
        {
          requestId: 'req-routage',
          ipAddress: '203.0.113.22',
          userAgent: 'NutriLink-Test/1.0',
        },
        { mailer, clock },
      );
      const match = mailer.messages.at(-1)?.html.match(/token=([0-9a-f]+)/);
      if (!match?.[1]) throw new Error('Token absent du mail');
      return { email, token: match[1] };
    }

    it('GET avec token valide ⇒ { valid: true, expired: false, used: false, maskedEmail: string }', async () => {
      const { token, email } = await inviterEnBase();

      const res = await app.handle(
        new Request(`http://localhost/api/v1/auth/invitation?token=${token}`),
      );

      expect(res.status).toBe(200);
      expect((await res.json()) as InvitationState).toStrictEqual({
        valid: true,
        expired: false,
        used: false,
        revoked: false,
        maskedEmail: maskEmail(email),
      });
    });

    it('POST /activate valide ⇒ 200, sessionEstablished, set-cookie HttpOnly propagué, compte ACTIVE', async () => {
      const { email, token } = await inviterEnBase();

      const res = await app.handle(
        new Request('http://localhost/api/v1/auth/invitation/activate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, password: MOT_DE_PASSE_ROUTE }),
        }),
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as ActivateInvitationResponse;
      expect(body.sessionEstablished).toBe(true);
      expect(body.email).toBe(email);
      expect(body.role).toBe(UserRole.NUTRITIONIST);
      expect(body.userId).toEqual(expect.any(String));

      const cookies = res.headers.getSetCookie();
      expect(cookies.length).toBeGreaterThan(0);
      expect(
        cookies.some((cookie) =>
          cookie.startsWith('better-auth.session_token='),
        ),
      ).toBe(true);
      expect(cookies.every((cookie) => cookie.includes('HttpOnly'))).toBe(true);

      const user = await db.orm.public.User.where({ email }).first();
      expect(user?.status).toBe(UserStatus.ACTIVE);
      expect(user?.emailVerified).toBe(true);
    });

    it('POST /activate avec invitation consommée ⇒ 404 uniforme', async () => {
      const { token } = await inviterEnBase();
      await app.handle(
        new Request('http://localhost/api/v1/auth/invitation/activate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, password: MOT_DE_PASSE_ROUTE }),
        }),
      );

      const res = await app.handle(
        new Request('http://localhost/api/v1/auth/invitation/activate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, password: MOT_DE_PASSE_ROUTE }),
        }),
      );

      expect(res.status).toBe(404);
      const body = (await res.json()) as ErrorResponseBody;
      expect(body.error.code).toBe('NOT_FOUND');
      expect(body.error.message).toBe('Ressource introuvable : Invitation');
    });
  },
);

const appSansBdd = () => construireApp(new CaptureMailer());

describe('access.routes — GET /accounts : contrôle d’accès et validation (sans BDD)', () => {
  it('401 sans session sur GET /api/v1/admin/accounts', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await appSansBdd().handle(
      new Request('http://localhost/api/v1/admin/accounts'),
    );

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('403 pour tout rôle non-ADMIN (NUTRITIONIST, PHARMACY) sur GET /api/v1/admin/accounts', async () => {
    sessionUtilisateur('usr-liste-nutri', UserRole.NUTRITIONIST);
    const resNutritionist = await appSansBdd().handle(
      new Request('http://localhost/api/v1/admin/accounts'),
    );
    const corpsNutritionist =
      (await resNutritionist.json()) as ErrorResponseBody;

    sessionUtilisateur('usr-liste-pharma', UserRole.PHARMACY);
    const resPharmacie = await appSansBdd().handle(
      new Request('http://localhost/api/v1/admin/accounts'),
    );
    const corpsPharmacie = (await resPharmacie.json()) as ErrorResponseBody;

    expect(resNutritionist.status).toBe(403);
    expect(corpsNutritionist.error.code).toBe('FORBIDDEN');
    expect(resPharmacie.status).toBe(403);
    expect(corpsPharmacie.error.code).toBe('FORBIDDEN');
  });

  it('422 VALIDATION_ERROR sur query hors bornes (limit=0, limit=51, limit=abc, search=vide, search=trop long, role=invalide, status=invalide)', async () => {
    sessionUtilisateur('usr-liste-admin-validation', UserRole.ADMIN);

    const horsBornes = [
      'limit=0',
      'limit=51',
      'limit=abc',
      'search=',
      `search=${'a'.repeat(101)}`,
      'role=INVALIDE',
      'status=INVALIDE',
    ];
    const responses = await Promise.all(
      horsBornes.map((query) =>
        appSansBdd().handle(
          new Request(`http://localhost/api/v1/admin/accounts?${query}`),
        ),
      ),
    );
    const corps = (await Promise.all(
      responses.map((res) => res.json()),
    )) as ErrorResponseBody[];

    for (let i = 0; i < horsBornes.length; i += 1) {
      expect(responses[i].status).toBe(422);
      const body = corps[i];
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(body.error.requestId).toEqual(expect.any(String));
      const fields = body.error.details?.['fields'] as
        | { path: string; message: string }[]
        | undefined;
      expect(fields?.length).toBeGreaterThan(0);
      expect(
        fields?.every((field) =>
          /^((cursor|limit|search|role|status))$/.test(field.path),
        ),
      ).toBe(true);
    }
  });
});

describe('access.routes — invitations admin : contrôle d’accès et validation (sans BDD)', () => {
  it('401 sans session sur GET /api/v1/admin/invitations', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await requeteListeInvitations();

    expect(res.status).toBe(401);
    expect((await res.json()) as ErrorResponseBody).toMatchObject({
      error: { code: 'UNAUTHORIZED' },
    });
  });

  it('403 pour tout rôle non-ADMIN sur GET /api/v1/admin/invitations', async () => {
    sessionUtilisateur('usr-invitations-nutri', UserRole.NUTRITIONIST);
    const resNutritionist = await requeteListeInvitations();

    sessionUtilisateur('usr-invitations-pharma', UserRole.PHARMACY);
    const resPharmacie = await requeteListeInvitations();

    expect(resNutritionist.status).toBe(403);
    expect((await resNutritionist.json()) as ErrorResponseBody).toMatchObject({
      error: { code: 'FORBIDDEN' },
    });
    expect(resPharmacie.status).toBe(403);
    expect((await resPharmacie.json()) as ErrorResponseBody).toMatchObject({
      error: { code: 'FORBIDDEN' },
    });
  });

  it('422 VALIDATION_ERROR sur limit hors bornes sur GET /api/v1/admin/invitations', async () => {
    sessionUtilisateur('usr-invitations-validation', UserRole.ADMIN);

    const horsBornes = ['limit=0', 'limit=51', 'limit=abc'];
    const responses = await Promise.all(
      horsBornes.map((query) => requeteListeInvitations(query)),
    );
    const corps = (await Promise.all(
      responses.map((res) => res.json()),
    )) as ErrorResponseBody[];

    for (let i = 0; i < horsBornes.length; i += 1) {
      expect(responses[i].status).toBe(422);
      expect(corps[i].error.code).toBe('VALIDATION_ERROR');
      expect(corps[i].error.requestId).toEqual(expect.any(String));
      const fields = corps[i].error.details?.['fields'] as
        | { path: string }[]
        | undefined;
      expect(
        fields?.every((field) => /^(limit|cursor)$/.test(field.path)),
      ).toBe(true);
    }
  });

  it('401 sans session sur POST /api/v1/admin/invitations/:id/revoke', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await requisitionRevoke('inv_quelconque');

    expect(res.status).toBe(401);
    expect((await res.json()) as ErrorResponseBody).toMatchObject({
      error: { code: 'UNAUTHORIZED' },
    });
  });

  it('403 pour tout rôle non-ADMIN sur POST /api/v1/admin/invitations/:id/revoke', async () => {
    sessionUtilisateur('usr-revoke-nutri', UserRole.NUTRITIONIST);
    const resNutritionist = await requisitionRevoke('inv_quelconque');

    sessionUtilisateur('usr-revoke-pharma', UserRole.PHARMACY);
    const resPharmacie = await requisitionRevoke('inv_quelconque');

    expect(resNutritionist.status).toBe(403);
    expect((await resNutritionist.json()) as ErrorResponseBody).toMatchObject({
      error: { code: 'FORBIDDEN' },
    });
    expect(resPharmacie.status).toBe(403);
    expect((await resPharmacie.json()) as ErrorResponseBody).toMatchObject({
      error: { code: 'FORBIDDEN' },
    });
  });
});

describeDatabase('access.routes — GET /accounts HTTP (intégration BDD)', () => {
  let adminId: string;

  beforeEach(async () => {
    await cleanupTestDatabase();
    const admin = await buildUser({ role: UserRole.ADMIN });
    adminId = admin.id;
    sessionUtilisateur(adminId, UserRole.ADMIN);
    await buildUser({ status: UserStatus.INVITED, emailVerified: false });
  });

  it('200 ADMIN sans query — enveloppe { accounts, nextCursor, pagination } et liste fermée de champs', async () => {
    const app = construireApp(new CaptureMailer());

    const res = await app.handle(
      new Request('http://localhost/api/v1/admin/accounts'),
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as ListAccountsResponse;
    expect(body.pagination).toStrictEqual({ limit: 20, total: 2 });
    expect(body.nextCursor).toBeNull();
    expect(Object.keys(body).toSorted()).toStrictEqual([
      'accounts',
      'nextCursor',
      'pagination',
    ]);
    expect(body.accounts).toHaveLength(2);
    for (const compte of body.accounts) {
      expect(Object.keys(compte).toSorted()).toStrictEqual(
        [
          'id',
          'email',
          'name',
          'role',
          'status',
          'lastLoginAt',
          'createdAt',
          'verified',
        ].toSorted(),
      );
    }
    expect(JSON.stringify(body)).not.toMatch(/password|secret|token|hash/i);
  });

  it('200 ADMIN avec limit puis nextCursor — la fenêtre suivante est bien renvoyée', async () => {
    const app = construireApp(new CaptureMailer());

    const resPremier = await app.handle(
      new Request('http://localhost/api/v1/admin/accounts?limit=1'),
    );
    expect(resPremier.status).toBe(200);
    const premier = (await resPremier.json()) as ListAccountsResponse;
    expect(premier.pagination).toStrictEqual({ limit: 1, total: 2 });
    expect(premier.accounts).toHaveLength(1);
    expect(typeof premier.nextCursor).toBe('string');

    const resSecond = await app.handle(
      new Request(
        `http://localhost/api/v1/admin/accounts?limit=1&cursor=${premier.nextCursor}`,
      ),
    );
    expect(resSecond.status).toBe(200);
    const second = (await resSecond.json()) as ListAccountsResponse;
    expect(second.accounts).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    expect(second.accounts[0].id).not.toBe(premier.accounts[0].id);
  });

  it('200 ADMIN avec search — filtrage insensible à la casse et total cohérent', async () => {
    await buildUser({
      name: 'Keira Sollune',
      email: 'keira.sollune@nutrilink.test',
    });

    const res = await construireApp(new CaptureMailer()).handle(
      new Request('http://localhost/api/v1/admin/accounts?search=SOLLUNE'),
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as ListAccountsResponse;
    expect(body.accounts).toHaveLength(1);
    expect(body.accounts[0].name).toBe('Keira Sollune');
    expect(body.pagination).toStrictEqual({ limit: 20, total: 1 });
    expect(body.nextCursor).toBeNull();
  });

  it('200 ADMIN avec role et status — filtres combinés appliqués', async () => {
    await buildUser({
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
    await buildUser({
      role: UserRole.PHARMACY,
      status: UserStatus.ACTIVE,
      name: 'Filtre Pharma Actif',
    });

    const res = await construireApp(new CaptureMailer()).handle(
      new Request(
        'http://localhost/api/v1/admin/accounts?role=NUTRITIONIST&status=ACTIVE',
      ),
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as ListAccountsResponse;
    expect(body.accounts).toHaveLength(1);
    expect(body.accounts[0].role).toBe(UserRole.NUTRITIONIST);
    expect(body.accounts[0].status).toBe(UserStatus.ACTIVE);
    expect(body.pagination).toStrictEqual({ limit: 20, total: 1 });
  });

  it('200 ADMIN — champ verified exposé pour les profils vérifiés, sans fuite de données de profil', async () => {
    const nutriVerifie = await buildUser({ role: UserRole.NUTRITIONIST });
    const nutriNonVerifie = await buildUser({ role: UserRole.NUTRITIONIST });
    const pharmacienApprouve = await buildUser({ role: UserRole.PHARMACY });

    await buildNutritionistProfile({
      userId: nutriVerifie.id,
      firstName: 'AliceFictiveRouteVerified',
      isVerified: true,
    });
    await buildNutritionistProfile({
      userId: nutriNonVerifie.id,
      isVerified: false,
    });
    const officine = await buildPharmacy({
      approvedAt: Temporal.Instant.fromEpochMilliseconds(Date.now()) as never,
      approvedById: adminId,
    });
    await buildPharmacyMember({
      pharmacyId: officine.id,
      userId: pharmacienApprouve.id,
      isActive: true,
    });

    const res = await construireApp(new CaptureMailer()).handle(
      new Request('http://localhost/api/v1/admin/accounts'),
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as ListAccountsResponse;
    const parId = new Map(
      body.accounts.map((compte) => [compte.id, compte] as const),
    );

    expect(parId.get(nutriVerifie.id)?.verified).toBe(true);
    expect(parId.get(pharmacienApprouve.id)?.verified).toBe(true);
    expect(parId.get(nutriNonVerifie.id)?.verified).toBe(false);
    expect(JSON.stringify(body)).not.toContain('AliceFictiveRouteVerified');
    expect(JSON.stringify(body)).not.toContain('professionalId');
  });

  it('422 VALIDATION_ERROR sur cursor malformé propagé par le service', async () => {
    const res = await construireApp(new CaptureMailer()).handle(
      new Request('http://localhost/api/v1/admin/accounts?cursor=%21%21%21'),
    );

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.message).toBe('Curseur invalide');
  });
});

describeDatabase(
  'access.routes — invitations admin HTTP (intégration BDD)',
  () => {
    const CHAMPS_INVITATION = [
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

    let adminId: string;

    beforeEach(async () => {
      await cleanupTestDatabase();
      const admin = await buildUser({ role: UserRole.ADMIN });
      adminId = admin.id;
      sessionUtilisateur(adminId, UserRole.ADMIN);
    });

    it('200 ADMIN : enveloppe fermée, états dérivés et aucune donnée sensible', async () => {
      const maintenant = Date.now();
      const valide = await buildInvitation({
        invitedById: adminId,
        expiresAt: Temporal.Instant.fromEpochMilliseconds(
          maintenant + 3_600_000,
        ) as never,
      });
      const revoquee = await buildInvitation({
        invitedById: adminId,
        expiresAt: Temporal.Instant.fromEpochMilliseconds(
          maintenant - 1000,
        ) as never,
        revokedAt: Temporal.Instant.fromEpochMilliseconds(maintenant) as never,
      });

      const res = await requeteListeInvitations();

      expect(res.status).toBe(200);
      const body = (await res.json()) as ListInvitationsResponse;
      expect(Object.keys(body).toSorted()).toStrictEqual([
        'invitations',
        'nextCursor',
        'pagination',
      ]);
      expect(body.pagination).toStrictEqual({ limit: 20, total: 2 });
      expect(body.nextCursor).toBeNull();
      expect(body.invitations).toHaveLength(2);
      for (const invitation of body.invitations) {
        expect(Object.keys(invitation).toSorted()).toStrictEqual(
          CHAMPS_INVITATION,
        );
      }
      expect(JSON.stringify(body)).not.toMatch(/token|hash|password/i);

      const parId = new Map(
        body.invitations.map((invitation) => [invitation.id, invitation]),
      );
      expect(parId.get(valide.id)).toMatchObject({
        valid: true,
        expired: false,
        used: false,
        revoked: false,
        revokedAt: null,
      });
      expect(parId.get(revoquee.id)).toMatchObject({
        valid: false,
        expired: false,
        used: false,
        revoked: true,
      });
    });

    it('200 ADMIN avec limit puis nextCursor — fenêtres disjointes', async () => {
      const maintenant = Date.now();
      await Promise.all([
        buildInvitation({
          invitedById: adminId,
          createdAt: Temporal.Instant.fromEpochMilliseconds(
            maintenant,
          ) as never,
        }),
        buildInvitation({
          invitedById: adminId,
          createdAt: Temporal.Instant.fromEpochMilliseconds(
            maintenant + 1000,
          ) as never,
        }),
      ]);

      const premier = await requeteListeInvitations('limit=1');
      expect(premier.status).toBe(200);
      const corpsPremier = (await premier.json()) as ListInvitationsResponse;
      expect(corpsPremier.invitations).toHaveLength(1);
      expect(corpsPremier.pagination).toStrictEqual({ limit: 1, total: 2 });
      expect(typeof corpsPremier.nextCursor).toBe('string');

      const second = await requeteListeInvitations(
        `limit=1&cursor=${corpsPremier.nextCursor}`,
      );
      expect(second.status).toBe(200);
      const corpsSecond = (await second.json()) as ListInvitationsResponse;
      expect(corpsSecond.invitations).toHaveLength(1);
      expect(corpsSecond.nextCursor).toBeNull();
      expect(corpsSecond.invitations[0].id).not.toBe(
        corpsPremier.invitations[0].id,
      );
    });

    it('200 ADMIN : revoke écrit revokedAt, audite et refuse une seconde révocation', async () => {
      const invitation = await buildInvitation({ invitedById: adminId });

      const res = await requisitionRevoke(invitation.id);

      expect(res.status).toBe(200);
      const body = (await res.json()) as RevokeInvitationResponse;
      expect(body.invitationId).toBe(invitation.id);
      expect(typeof body.revokedAt).toBe('string');
      expect(Date.parse(body.revokedAt)).not.toBeNaN();

      const ligne = await db.orm.public.Invitation.where({
        id: invitation.id,
      }).first();
      expect(ligne?.revokedAt).not.toBeNull();
      expect(ligne?.usedAt).toBeNull();

      const audit = await db.orm.public.AuditLog.where({
        action: ACCESS_AUDIT_ACTIONS.ACCOUNT_INVITATION_REVOKED,
        resourceId: invitation.id,
      }).first();
      expect(audit?.userId).toBe(adminId);
      expect(audit?.resource).toBe('invitation');

      const second = await requisitionRevoke(invitation.id);
      expect(second.status).toBe(409);
      const corpsSecond = (await second.json()) as ErrorResponseBody;
      expect(corpsSecond.error.code).toBe('CONFLICT');
      expect(corpsSecond.error.message).toContain('déjà été révoquée');
    });

    it('404 NOT_FOUND sur revoke d’un identifiant inconnu', async () => {
      const res = await requisitionRevoke('inv_inconnue_route');

      expect(res.status).toBe(404);
      expect((await res.json()) as ErrorResponseBody).toMatchObject({
        error: { code: 'NOT_FOUND' },
      });
    });
  },
);

function requisitionStatut(id: string, body: unknown): Promise<Response> {
  return construireApp(new CaptureMailer()).handle(
    new Request(`http://localhost/api/v1/admin/accounts/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

describe('access.routes — PATCH /comptes/:id/status : contrôle d’accès et validation (sans BDD)', () => {
  it('401 sans session sur PATCH /api/v1/admin/comptes/:id/status', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await requisitionStatut('usr_quelconque', {
      action: 'suspend',
    });

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('403 pour un rôle non-ADMIN (NUTRITIONIST, PHARMACY) sur la transition de statut', async () => {
    sessionUtilisateur('usr-statut-nutri', UserRole.NUTRITIONIST);
    const resNutri = await requisitionStatut('usr_quelconque', {
      action: 'suspend',
    });

    sessionUtilisateur('usr-statut-pharma', UserRole.PHARMACY);
    const resPharma = await requisitionStatut('usr_quelconque', {
      action: 'revoke',
    });

    expect(resNutri.status).toBe(403);
    expect((await resNutri.json()) as ErrorResponseBody).toMatchObject({
      error: { code: 'FORBIDDEN' },
    });
    expect(resPharma.status).toBe(403);
  });

  it('422 VALIDATION_ERROR si le corps ne porte pas une action de la liste fermée (absente, inconnue, ou mauvais type)', async () => {
    sessionUtilisateur('usr-statut-admin-validation', UserRole.ADMIN);

    const corpsInvalides: unknown[] = [
      {},
      { action: 'delete' },
      { action: 'INVITED' },
      { action: 42 },
    ];
    const responses = await Promise.all(
      corpsInvalides.map((body) => requisitionStatut('usr_quelconque', body)),
    );
    const corps = (await Promise.all(
      responses.map((res) => res.json()),
    )) as ErrorResponseBody[];

    for (let i = 0; i < corpsInvalides.length; i += 1) {
      expect(responses[i].status).toBe(422);
      expect(corps[i].error.code).toBe('VALIDATION_ERROR');
      expect(corps[i].error.requestId).toEqual(expect.any(String));
    }
  });
});

describeDatabase(
  'access.routes — PATCH /accounts/:id/status HTTP (intégration BDD)',
  () => {
    let adminId: string;

    beforeEach(async () => {
      await cleanupTestDatabase();
      const admin = await buildUser({ role: UserRole.ADMIN });
      adminId = admin.id;
      sessionUtilisateur(adminId, UserRole.ADMIN);
    });

    it('200 ADMIN : { userId, status: SUSPENDED } et effet réel en base', async () => {
      const target = await buildUser({ status: UserStatus.ACTIVE });
      await db.orm.public.Session.create({
        id: `sess_${crypto.randomUUID()}`,
        token: crypto.randomUUID().replaceAll('-', ''),
        expiresAt: Temporal.Instant.fromEpochMilliseconds(
          Date.now() + 3_600_000,
        ) as never,
        createdAt: Temporal.Instant.fromEpochMilliseconds(Date.now()) as never,
        userId: target.id,
      });

      const res = await requisitionStatut(target.id, { action: 'suspend' });

      expect(res.status).toBe(200);
      const body = (await res.json()) as ChangeStatusResponse;
      expect(body).toStrictEqual({
        userId: target.id,
        status: 'SUSPENDED',
      });

      const user = await db.orm.public.User.where({ id: target.id }).first();
      expect(user?.status).toBe(UserStatus.SUSPENDED);
      const sessions = await db.orm.public.Session.where({
        userId: target.id,
      }).all();
      expect(sessions).toHaveLength(0);
      const audit = await db.orm.public.AuditLog.where({
        action: ACCESS_AUDIT_ACTIONS.ACCOUNT_SUSPENDED,
        resourceId: target.id,
      }).first();
      expect(audit?.userId).toBe(adminId);
    });

    it('404 NOT_FOUND uniforme sur cible inconnue (anti-IDOR)', async () => {
      const res = await requisitionStatut('usr_inconnu-route', {
        action: 'suspend',
      });

      expect(res.status).toBe(404);
      const body = (await res.json()) as ErrorResponseBody;
      expect(body.error.code).toBe('NOT_FOUND');
      expect(body.error.message).toBe('Ressource introuvable : Compte');
      expect(JSON.stringify(body)).not.toMatch(/suspend|active|revoked/i);
    });

    it('409 CONFLICT (enveloppe enrichie) sur transition interdite', async () => {
      const revoked = await buildUser({ status: UserStatus.REVOKED });

      const res = await requisitionStatut(revoked.id, { action: 'reactivate' });

      expect(res.status).toBe(409);
      const body = (await res.json()) as ErrorResponseBody;
      expect(body.error.code).toBe('CONFLICT');
      expect(body.error.requestId).toEqual(expect.any(String));
    });
  },
);

const CHAMPS_ME = [
  'id',
  'email',
  'name',
  'role',
  'status',
  'twoFactorEnabled',
  'lastLoginAt',
  'permissions',
];

describe('access.routes — GET /api/v1/me (sans BDD)', () => {
  it('401 sans session', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await construireAppMe().handle(
      new Request('http://localhost/api/v1/me'),
    );

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
    expect(body.error.requestId).toEqual(expect.any(String));
  });
});

describeDatabase('access.routes — GET /api/v1/me (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  const casRoles: [UserRole, string[]][] = [
    [UserRole.ADMIN, [...ROLE_PERMISSIONS[UserRole.ADMIN]]],
    [UserRole.NUTRITIONIST, []],
    [UserRole.PHARMACY, []],
  ];

  for (const [role, permissions] of casRoles) {
    it(`200 pour ${role} — liste fermée de champs et permissions effectives`, async () => {
      const user = await buildUser({
        role,
        status: UserStatus.ACTIVE,
        lastLoginAt: Temporal.Instant.fromEpochMilliseconds(
          Date.now(),
        ) as never,
      });
      sessionUtilisateur(user.id, role);

      const res = await construireAppMe().handle(
        new Request('http://localhost/api/v1/me'),
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as MeResponse;

      expect(Object.keys(body).toSorted()).toStrictEqual(
        [...CHAMPS_ME].toSorted(),
      );
      expect(body).toMatchObject({
        id: user.id,
        email: user.email,
        role,
        status: UserStatus.ACTIVE,
        permissions,
      });
      expect(body.lastLoginAt).toEqual(expect.any(String));
      expect(JSON.stringify(body)).not.toMatch(/password|secret|token|hash/i);
    });
  }

  it('lastLoginAt reste null si le compte ne s’est jamais connecté', async () => {
    const user = await buildUser({
      role: UserRole.NUTRITIONIST,
      status: UserStatus.ACTIVE,
      lastLoginAt: null,
    });
    sessionUtilisateur(user.id, UserRole.NUTRITIONIST);

    const res = await construireAppMe().handle(
      new Request('http://localhost/api/v1/me'),
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as MeResponse;
    expect(body.lastLoginAt).toBeNull();
  });

  it('404 uniforme si le compte de la session n’existe plus', async () => {
    sessionUtilisateur('usr_absent_me', UserRole.ADMIN);

    const res = await construireAppMe().handle(
      new Request('http://localhost/api/v1/me'),
    );

    expect(res.status).toBe(404);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('NOT_FOUND');
    expect(body.error.message).toBe('Ressource introuvable : Compte');
  });
});
