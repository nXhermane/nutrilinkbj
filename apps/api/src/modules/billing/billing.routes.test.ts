import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';

import {
  DisputeReason,
  DisputeStatus,
  MissionStatus,
  RecipientType,
  SplitStatus,
  UserRole,
} from '@nutrilink/database';
import { Elysia } from 'elysia';

import { API_VERSION_PREFIX } from '../../lib/api-version';
import { auth } from '../../lib/auth';
import { db } from '../../lib/db';
import {
  errorPlugin,
  type ErrorResponseBody,
} from '../../plugins/error.plugin';
import { providersPlugin } from '../../plugins/providers.plugin';
import { buildDispute, buildRevenueSplit } from '../../test/billing-builders';
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import { buildMission } from '../../test/missions-builders';
import { buildNutritionistProfile } from '../../test/profiles-builders';
import { BILLING_AUDIT_ACTIONS } from './billing.audit';
import {
  adminBillingModule,
  nutritionistDisputesModule,
} from './billing.routes';
import type {
  DisputeResponse,
  ListDistributionsResponse,
  ListDisputesResponse,
  RevenueSplitResponse,
} from './billing.types';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const CHEMIN_DISTRIBUTIONS = `${API_VERSION_PREFIX}/admin/distributions`;
const CHEMIN_DISTRIBUTION_MARK_PAID = (id: string) =>
  `${API_VERSION_PREFIX}/admin/distributions/${id}/mark-paid`;
const CHEMIN_ADMIN_DISPUTES = `${API_VERSION_PREFIX}/admin/disputes`;
const CHEMIN_ADMIN_DISPUTE_ARBITRATE = (id: string) =>
  `${API_VERSION_PREFIX}/admin/disputes/${id}`;
const CHEMIN_OPEN_DISPUTE = (missionId: string) =>
  `${API_VERSION_PREFIX}/disputes/${missionId}`;

let getSessionSpy: ReturnType<typeof spyOn> | null = null;

afterEach(() => {
  getSessionSpy?.mockRestore();
  getSessionSpy = null;
});

function sessionUtilisateur(id: string, role: UserRole): void {
  getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue({
    user: {
      id,
      name: 'Utilisateur Test Billing',
      email: `billing+${id}@nutrilink.test`,
      emailVerified: true,
      role,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    session: {
      id: 'sess-billing-test',
      userId: id,
      token: 'session-billing-token',
      expiresAt: new Date(Date.now() + 3_600_000),
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  } as never);
}

function sessionAbsente(): void {
  getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
    null as never,
  );
}

function construireApp() {
  const app = new Elysia({ prefix: API_VERSION_PREFIX });
  app.use(providersPlugin());
  return app
    .use(errorPlugin)
    .use(adminBillingModule)
    .use(nutritionistDisputesModule);
}

type App = ReturnType<typeof construireApp>;

function requisition(
  app: App,
  path: string,
  init?: RequestInit,
): Promise<Response> {
  return app.handle(new Request(`http://localhost${path}`, init));
}

function requisitionJson(
  app: App,
  path: string,
  method: string,
  body: unknown,
): Promise<Response> {
  return requisition(app, path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('billing.routes — contrôle d’accès et validation (sans BDD)', () => {
  it('401 UNAUTHORIZED sans session sur GET /admin/distributions', async () => {
    const app = construireApp();
    sessionAbsente();

    const res = await requisition(app, CHEMIN_DISTRIBUTIONS);

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('401 UNAUTHORIZED sans session sur POST /disputes/:missionId', async () => {
    const app = construireApp();
    sessionAbsente();

    const res = await requisitionJson(
      app,
      CHEMIN_OPEN_DISPUTE('mis_123'),
      'POST',
      {
        reason: DisputeReason.QUALITY_ISSUE,
        description: 'Explication détaillée du litige.',
      },
    );

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('403 FORBIDDEN si session NUTRITIONIST sur route ADMIN (/admin/distributions)', async () => {
    const app = construireApp();
    sessionUtilisateur('usr-nutri-billing', UserRole.NUTRITIONIST);

    const res = await requisition(app, CHEMIN_DISTRIBUTIONS);

    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('403 FORBIDDEN si session ADMIN sur route NUTRITIONIST (/disputes/:missionId)', async () => {
    const app = construireApp();
    sessionUtilisateur('usr-admin-billing', UserRole.ADMIN);

    const res = await requisitionJson(
      app,
      CHEMIN_OPEN_DISPUTE('mis_123'),
      'POST',
      {
        reason: DisputeReason.QUALITY_ISSUE,
        description: 'Explication détaillée du litige.',
      },
    );

    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('422 VALIDATION_ERROR si transferReference trop court sur mark-paid', async () => {
    const app = construireApp();
    sessionUtilisateur('usr-admin-billing', UserRole.ADMIN);

    const res = await requisitionJson(
      app,
      CHEMIN_DISTRIBUTION_MARK_PAID('spl_123'),
      'POST',
      { transferReference: 'A' },
    );

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 VALIDATION_ERROR si resolutionSummary trop court sur arbitrage litige', async () => {
    const app = construireApp();
    sessionUtilisateur('usr-admin-billing', UserRole.ADMIN);

    const res = await requisitionJson(
      app,
      CHEMIN_ADMIN_DISPUTE_ARBITRATE('dsp_123'),
      'PATCH',
      {
        status: DisputeStatus.RESOLVED,
        resolutionSummary: 'X',
        hasRefundImpact: false,
      },
    );

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 VALIDATION_ERROR si description de litige trop courte (< 10 caractères)', async () => {
    const app = construireApp();
    sessionUtilisateur('usr-nutri-billing', UserRole.NUTRITIONIST);

    const res = await requisitionJson(
      app,
      CHEMIN_OPEN_DISPUTE('mis_123'),
      'POST',
      {
        reason: DisputeReason.QUALITY_ISSUE,
        description: 'Court',
      },
    );

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 VALIDATION_ERROR si limit hors borne (> 100) sur /admin/distributions', async () => {
    const app = construireApp();
    sessionUtilisateur('usr-admin-billing', UserRole.ADMIN);

    const res = await requisition(app, `${CHEMIN_DISTRIBUTIONS}?limit=101`);

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });
});

describeDatabase('billing.routes — intégration BDD', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('GET /admin/distributions : 200 liste paginée avec filtrage par statut', async () => {
    const app = construireApp();
    const admin = await buildUser({ role: UserRole.ADMIN });
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    await buildRevenueSplit({ status: SplitStatus.DUE, amount: 2500 });
    await buildRevenueSplit({ status: SplitStatus.PAID, amount: 5000 });

    const res = await requisition(app, `${CHEMIN_DISTRIBUTIONS}?status=DUE`);

    expect(res.status).toBe(200);
    const body = (await res.json()) as ListDistributionsResponse;
    expect(body.revenueSplits.length).toBeGreaterThanOrEqual(1);
    expect(
      body.revenueSplits.every((item) => item.status === SplitStatus.DUE),
    ).toBe(true);
  });

  it('POST /admin/distributions/:id/mark-paid : 200 marque le split payé et émet un audit', async () => {
    const app = construireApp();
    const admin = await buildUser({ role: UserRole.ADMIN });
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    const split = await buildRevenueSplit({
      status: SplitStatus.DUE,
      recipientType: RecipientType.EXECUTOR,
    });

    const res = await requisitionJson(
      app,
      CHEMIN_DISTRIBUTION_MARK_PAID(split.id),
      'POST',
      { transferReference: 'TRF-123456' },
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as RevenueSplitResponse;
    expect(body.id).toBe(split.id);
    expect(body.status).toBe(SplitStatus.PAID);
    expect(body.transferReference).toBe('TRF-123456');

    const splitEnBdd = await db.orm.public.RevenueSplit.where({
      id: split.id,
    }).first();
    expect(splitEnBdd?.status).toBe(SplitStatus.PAID);
    expect(splitEnBdd?.transferReference).toBe('TRF-123456');

    const audit = await db.orm.public.AuditLog.where({
      action: BILLING_AUDIT_ACTIONS.DISTRIBUTION_PAID,
      resourceId: split.id,
      userId: admin.id,
    }).first();
    expect(audit).not.toBeNull();
  });

  it('POST /admin/distributions/:id/mark-paid : 404 si split inexistant', async () => {
    const app = construireApp();
    const admin = await buildUser({ role: UserRole.ADMIN });
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    const res = await requisitionJson(
      app,
      CHEMIN_DISTRIBUTION_MARK_PAID('spl_non_existant'),
      'POST',
      { transferReference: 'TRF-123456' },
    );

    expect(res.status).toBe(404);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('NOT_FOUND');
  });

  it('POST /admin/distributions/:id/mark-paid : 409 CONFLICT si split déjà payé', async () => {
    const app = construireApp();
    const admin = await buildUser({ role: UserRole.ADMIN });
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    const split = await buildRevenueSplit({
      status: SplitStatus.PAID,
    });

    const res = await requisitionJson(
      app,
      CHEMIN_DISTRIBUTION_MARK_PAID(split.id),
      'POST',
      { transferReference: 'TRF-RETRY' },
    );

    expect(res.status).toBe(409);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('CONFLICT');
  });

  it('GET /admin/disputes : 200 liste des litiges paginés', async () => {
    const app = construireApp();
    const admin = await buildUser({ role: UserRole.ADMIN });
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    await buildDispute({ status: DisputeStatus.OPEN });
    await buildDispute({ status: DisputeStatus.RESOLVED });

    const res = await requisition(app, CHEMIN_ADMIN_DISPUTES);

    expect(res.status).toBe(200);
    const body = (await res.json()) as ListDisputesResponse;
    expect(body.disputes.length).toBeGreaterThanOrEqual(2);
  });

  it('PATCH /admin/disputes/:id : 200 arbitre un litige et émet un audit', async () => {
    const app = construireApp();
    const admin = await buildUser({ role: UserRole.ADMIN });
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    const dispute = await buildDispute({
      status: DisputeStatus.OPEN,
    });

    const res = await requisitionJson(
      app,
      CHEMIN_ADMIN_DISPUTE_ARBITRATE(dispute.id),
      'PATCH',
      {
        status: DisputeStatus.RESOLVED,
        resolutionSummary: 'Remboursement partiel validé par l’administration',
        hasRefundImpact: true,
      },
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as DisputeResponse;
    expect(body.id).toBe(dispute.id);
    expect(body.status).toBe(DisputeStatus.RESOLVED);
    expect(body.resolutionSummary).toBe(
      'Remboursement partiel validé par l’administration',
    );
    expect(body.arbitratedById).toBe(admin.id);

    const disputeEnBdd = await db.orm.public.Dispute.where({
      id: dispute.id,
    }).first();
    expect(disputeEnBdd?.status).toBe(DisputeStatus.RESOLVED);

    const audit = await db.orm.public.AuditLog.where({
      action: BILLING_AUDIT_ACTIONS.DISPUTE_ARBITRATED,
      resourceId: dispute.id,
      userId: admin.id,
    }).first();
    expect(audit).not.toBeNull();
  });

  it('PATCH /admin/disputes/:id : 409 si litige déjà résolu', async () => {
    const app = construireApp();
    const admin = await buildUser({ role: UserRole.ADMIN });
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    const dispute = await buildDispute({
      status: DisputeStatus.RESOLVED,
    });

    const res = await requisitionJson(
      app,
      CHEMIN_ADMIN_DISPUTE_ARBITRATE(dispute.id),
      'PATCH',
      {
        status: DisputeStatus.RESOLVED,
        resolutionSummary: 'Tentative de ré-arbitrage',
        hasRefundImpact: false,
      },
    );

    expect(res.status).toBe(409);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('CONFLICT');
  });

  it('POST /disputes/:missionId : 200 ouverture de litige par le nutritionniste prescripteur', async () => {
    const app = construireApp();
    const prescriberUser = await buildUser({ role: UserRole.NUTRITIONIST });
    const prescriber = await buildNutritionistProfile({
      userId: prescriberUser.id,
    });

    const mission = await buildMission({
      prescriberId: prescriber.id,
      status: MissionStatus.IN_PROGRESS,
    });

    sessionUtilisateur(prescriberUser.id, UserRole.NUTRITIONIST);

    const res = await requisitionJson(
      app,
      CHEMIN_OPEN_DISPUTE(mission.id),
      'POST',
      {
        reason: DisputeReason.QUALITY_ISSUE,
        description:
          'Le plan livré ne respecte pas les contraintes allergiques du patient.',
      },
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as DisputeResponse;
    expect(body.missionId).toBe(mission.id);
    expect(body.status).toBe(DisputeStatus.OPEN);
    expect(body.reason).toBe(DisputeReason.QUALITY_ISSUE);

    const disputeEnBdd = await db.orm.public.Dispute.where({
      missionId: mission.id,
    }).first();
    expect(disputeEnBdd).not.toBeNull();

    const audit = await db.orm.public.AuditLog.where({
      action: BILLING_AUDIT_ACTIONS.DISPUTE_OPENED,
      resourceId: disputeEnBdd?.id,
      userId: prescriberUser.id,
    }).first();
    expect(audit).not.toBeNull();
  });

  it('POST /disputes/:missionId : 422 si un nutritionniste non participant tente d’ouvrir le litige', async () => {
    const app = construireApp();
    const prescriberUser = await buildUser({ role: UserRole.NUTRITIONIST });
    const prescriber = await buildNutritionistProfile({
      userId: prescriberUser.id,
    });

    const otherNutriUser = await buildUser({ role: UserRole.NUTRITIONIST });
    await buildNutritionistProfile({
      userId: otherNutriUser.id,
    });

    const mission = await buildMission({
      prescriberId: prescriber.id,
      status: MissionStatus.IN_PROGRESS,
    });

    sessionUtilisateur(otherNutriUser.id, UserRole.NUTRITIONIST);

    const res = await requisitionJson(
      app,
      CHEMIN_OPEN_DISPUTE(mission.id),
      'POST',
      {
        reason: DisputeReason.QUALITY_ISSUE,
        description: 'Tentative illégitime par un tiers nutritionniste.',
      },
    );

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('BUSINESS_RULE_VIOLATION');
  });

  it('POST /disputes/:missionId : 422 si mission dans un statut non éligible (CANCELLED)', async () => {
    const app = construireApp();
    const prescriberUser = await buildUser({ role: UserRole.NUTRITIONIST });
    const prescriber = await buildNutritionistProfile({
      userId: prescriberUser.id,
    });

    const mission = await buildMission({
      prescriberId: prescriber.id,
      status: MissionStatus.CANCELLED,
    });

    sessionUtilisateur(prescriberUser.id, UserRole.NUTRITIONIST);

    const res = await requisitionJson(
      app,
      CHEMIN_OPEN_DISPUTE(mission.id),
      'POST',
      {
        reason: DisputeReason.SUBMISSION_DELAY,
        description: 'La mission est annulée mais tentative d’ouvrir litige.',
      },
    );

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('BUSINESS_RULE_VIOLATION');
  });

  it('POST /disputes/:missionId : 409 si un litige est déjà ouvert sur la mission', async () => {
    const app = construireApp();
    const prescriberUser = await buildUser({ role: UserRole.NUTRITIONIST });
    const prescriber = await buildNutritionistProfile({
      userId: prescriberUser.id,
    });

    const mission = await buildMission({
      prescriberId: prescriber.id,
      status: MissionStatus.IN_PROGRESS,
    });

    await buildDispute({
      missionId: mission.id,
      status: DisputeStatus.OPEN,
    });

    sessionUtilisateur(prescriberUser.id, UserRole.NUTRITIONIST);

    const res = await requisitionJson(
      app,
      CHEMIN_OPEN_DISPUTE(mission.id),
      'POST',
      {
        reason: DisputeReason.QUALITY_ISSUE,
        description: 'Second litige sur la même mission non autorisé.',
      },
    );

    expect(res.status).toBe(409);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('CONFLICT');
  });
});
