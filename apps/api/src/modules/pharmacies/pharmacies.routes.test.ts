import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

import '../../test/setup-env';
import path from 'node:path';

import {
  MissionStatus,
  PaymentMethod,
  PaymentStatus,
  PharmacyStatus,
  PlanStatus,
  PlanVersionStatus,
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
import type { Clock } from '../../providers/clock/clock.interface';
import { FixedClock } from '../../providers/clock/fixed.provider';
import { LocalFileStore } from '../../providers/storage/local.provider';

const tempStorageDirs: string[] = [];

function createTestFileStore(): LocalFileStore {
  const dir = mkdtempSync(path.join(tmpdir(), 'nutrilink-pharmacies-routes-'));
  tempStorageDirs.push(dir);
  return new LocalFileStore(dir);
}

afterEach(() => {
  while (tempStorageDirs.length > 0) {
    const dir = tempStorageDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});
import type { FileStore } from '../../providers/storage/storage.interface';
import { buildPayment } from '../../test/billing-builders';
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import {
  buildMealPlan,
  buildMealPlanVersion,
} from '../../test/meal-plans-builders';
import { buildMission } from '../../test/missions-builders';
import { buildPatient } from '../../test/patients-builders';
import { buildPrintLog } from '../../test/pharmacies-builders';
import {
  buildNutritionistProfile,
  buildPharmacy,
  buildPharmacyMember,
} from '../../test/profiles-builders';
import type { PaymentResponse } from '../billing/billing.types';
import { PHARMACY_AUDIT_ACTIONS } from './pharmacies.audit';
import { pharmacyModule } from './pharmacies.routes';
import type {
  ConfirmPickupResponse,
  PharmacyHistoryResponse,
  PharmacyMetricsResponse,
  PharmacyPaymentsResponse,
  PrintWithdrawalResponse,
  WithdrawalSearchResult,
} from './pharmacies.types';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const CHEMIN_SEARCH = `${API_VERSION_PREFIX}/pharmacy/withdrawals/search`;
const CHEMIN_PAYMENT = (missionId: string) =>
  `${API_VERSION_PREFIX}/pharmacy/withdrawals/${missionId}/payment`;
const CHEMIN_PRINT = (missionId: string) =>
  `${API_VERSION_PREFIX}/pharmacy/withdrawals/${missionId}/print`;
const CHEMIN_PICKUP = (missionId: string) =>
  `${API_VERSION_PREFIX}/pharmacy/withdrawals/${missionId}/pickup`;
const CHEMIN_REPRINT = (missionId: string) =>
  `${API_VERSION_PREFIX}/pharmacy/withdrawals/${missionId}/reprint`;
const CHEMIN_HISTORY = `${API_VERSION_PREFIX}/pharmacy/history`;
const CHEMIN_PAYMENTS = `${API_VERSION_PREFIX}/pharmacy/payments`;
const CHEMIN_METRICS = `${API_VERSION_PREFIX}/pharmacy/metrics`;

const FIXE_MS = Date.UTC(2026, 10, 5, 10, 0, 0);

type AppOptions = {
  storage?: FileStore;
  clock?: Clock;
};

let getSessionSpy: ReturnType<typeof spyOn> | null = null;

afterEach(() => {
  getSessionSpy?.mockRestore();
  getSessionSpy = null;
});

function sessionUtilisateur(id: string, role: UserRole): void {
  getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue({
    user: {
      id,
      name: 'Compte de test Officine',
      email: `pharmacie+${id}@nutrilink.test`,
      emailVerified: true,
      role,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    session: {
      id: 'sess-test-pharmacy',
      userId: id,
      token: 'session-test-token',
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

function construireApp(options: AppOptions = {}) {
  const app = new Elysia({ prefix: API_VERSION_PREFIX });
  app.use(providersPlugin({ storage: options.storage, clock: options.clock }));
  return app.use(errorPlugin).use(pharmacyModule);
}

type App = ReturnType<typeof construireApp>;

function requisition(
  app: App,
  _path: string,
  init?: RequestInit,
): Promise<Response> {
  return app.handle(new Request(`http://localhost${_path}`, init));
}

function requisitionJson(
  app: App,
  _path: string,
  method: string,
  body: unknown,
): Promise<Response> {
  return requisition(app, _path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function creerOfficineActive(
  userOverrides: Record<string, unknown> = {},
) {
  const user = await buildUser({ role: UserRole.PHARMACY, ...userOverrides });
  const pharmacy = await buildPharmacy({ status: PharmacyStatus.ACTIVE });
  const member = await buildPharmacyMember({
    pharmacyId: pharmacy.id,
    userId: user.id,
    isActive: true,
  });
  return { user, pharmacy, member };
}

describe('pharmacies.routes — contrôle d’accès et validation (sans BDD)', () => {
  it('401 UNAUTHORIZED sans session sur POST /withdrawals/search', async () => {
    const app = construireApp();
    sessionAbsente();

    const res = await requisitionJson(app, CHEMIN_SEARCH, 'POST', {
      code: 'RETR-1234',
    });

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('401 UNAUTHORIZED sans session sur GET /history', async () => {
    const app = construireApp();
    sessionAbsente();

    const res = await requisition(app, CHEMIN_HISTORY);

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('401 UNAUTHORIZED sans session sur GET /payments', async () => {
    const app = construireApp();
    sessionAbsente();

    const res = await requisition(app, CHEMIN_PAYMENTS);

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('401 UNAUTHORIZED sans session sur GET /metrics', async () => {
    const app = construireApp();
    sessionAbsente();

    const res = await requisition(app, CHEMIN_METRICS);

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('403 FORBIDDEN si session NUTRITIONIST sur route pharmacie', async () => {
    const app = construireApp();
    sessionUtilisateur('usr-nutri-1', UserRole.NUTRITIONIST);

    const res = await requisitionJson(app, CHEMIN_SEARCH, 'POST', {
      code: 'RETR-1234',
    });

    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('403 FORBIDDEN si session ADMIN sur POST /withdrawals/:missionId/print', async () => {
    const app = construireApp();
    sessionUtilisateur('usr-admin-1', UserRole.ADMIN);

    const res = await requisitionJson(
      app,
      CHEMIN_PRINT('mis_test'),
      'POST',
      {},
    );

    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('422 VALIDATION_ERROR si code de retrait trop court (< 4 caractères)', async () => {
    const app = construireApp();
    sessionUtilisateur('usr-pharm-1', UserRole.PHARMACY);

    const res = await requisitionJson(app, CHEMIN_SEARCH, 'POST', {
      code: 'ABC',
    });

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 VALIDATION_ERROR si code de retrait trop long (> 32 caractères)', async () => {
    const app = construireApp();
    sessionUtilisateur('usr-pharm-1', UserRole.PHARMACY);

    const res = await requisitionJson(app, CHEMIN_SEARCH, 'POST', {
      code: 'A'.repeat(33),
    });

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 VALIDATION_ERROR si mode de paiement invalide sur /payment', async () => {
    const app = construireApp();
    sessionUtilisateur('usr-pharm-1', UserRole.PHARMACY);

    const res = await requisitionJson(app, CHEMIN_PAYMENT('mis_123'), 'POST', {
      paymentMethod: 'CHEQUE_INCONNU',
    });

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 VALIDATION_ERROR si query limit hors limites (< 1 ou > 100) sur /history', async () => {
    const app = construireApp();
    sessionUtilisateur('usr-pharm-1', UserRole.PHARMACY);

    const resTropGrand = await requisition(app, `${CHEMIN_HISTORY}?limit=150`);
    expect(resTropGrand.status).toBe(422);

    const resTropPetit = await requisition(app, `${CHEMIN_HISTORY}?limit=0`);
    expect(resTropPetit.status).toBe(422);
  });
});

describeDatabase('pharmacies.routes — intégration BDD', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('403 FORBIDDEN si officine non conventionnée / suspendue', async () => {
    const app = construireApp();
    const user = await buildUser({ role: UserRole.PHARMACY });
    const suspendedPharmacy = await buildPharmacy({
      status: PharmacyStatus.SUSPENDED,
    });
    await buildPharmacyMember({
      pharmacyId: suspendedPharmacy.id,
      userId: user.id,
      isActive: true,
    });
    sessionUtilisateur(user.id, UserRole.PHARMACY);

    const res = await requisitionJson(app, CHEMIN_SEARCH, 'POST', {
      code: 'VALID_CODE',
    });

    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('POST /withdrawals/search : 404 NOT_FOUND si code de retrait introuvable', async () => {
    const app = construireApp();
    const { user } = await creerOfficineActive();
    sessionUtilisateur(user.id, UserRole.PHARMACY);

    const res = await requisitionJson(app, CHEMIN_SEARCH, 'POST', {
      code: 'NON_EXISTENT_CODE',
    });

    expect(res.status).toBe(404);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('NOT_FOUND');
  });

  it('POST /withdrawals/search : 200 succès, retourne WithdrawalSearchResult et trace un audit', async () => {
    const app = construireApp();
    const { user, pharmacy } = await creerOfficineActive();
    sessionUtilisateur(user.id, UserRole.PHARMACY);

    const nutriUser = await buildUser({ role: UserRole.NUTRITIONIST });
    const prescriber = await buildNutritionistProfile({ userId: nutriUser.id });

    const patient = await buildPatient({
      referringNutritionistId: prescriber.id,
      pseudonym: 'Patient X',
    });
    const mission = await buildMission({
      patientId: patient.id,
      prescriberId: prescriber.id,
      status: MissionStatus.AVAILABLE_IN_PHARMACY,
      fixedFee: 6000,
    });
    const mealPlan = await buildMealPlan({
      missionId: mission.id,
      planNumber: 'PLN-2026-0001',
      status: PlanStatus.DELIVERED,
    });

    const res = await requisitionJson(app, CHEMIN_SEARCH, 'POST', {
      code: mission.withdrawalCode,
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as WithdrawalSearchResult;
    expect(body.missionId).toBe(mission.id);
    expect(body.missionNumber).toBe(mission.missionNumber);
    expect(body.planNumber).toBe(mealPlan.planNumber);
    expect(body.patientPseudonym).toBe('Patient X');
    expect(body.isAvailable).toBe(true);
    expect(body.amounts.missionFee).toBe(6000);
    expect(body.amounts.totalAmount).toBeGreaterThan(6000);

    const audit = await db.orm.public.AuditLog.where({
      action: PHARMACY_AUDIT_ACTIONS.SEARCH_WITHDRAWAL,
      userId: user.id,
    }).first();
    expect(audit).not.toBeNull();
    expect(audit?.metadata).toMatchObject({ pharmacyId: pharmacy.id });
  });

  it('POST /withdrawals/:missionId/payment : 200 enregistre le paiement et émet un audit', async () => {
    const app = construireApp();
    const { user, pharmacy } = await creerOfficineActive();
    sessionUtilisateur(user.id, UserRole.PHARMACY);

    const mission = await buildMission({
      status: MissionStatus.AVAILABLE_IN_PHARMACY,
      fixedFee: 8000,
    });
    await buildMealPlan({ missionId: mission.id });

    const res = await requisitionJson(app, CHEMIN_PAYMENT(mission.id), 'POST', {
      paymentMethod: PaymentMethod.CASH,
      receiptReference: 'REC-001',
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as PaymentResponse;
    expect(body.missionId).toBe(mission.id);
    expect(body.pharmacyId).toBe(pharmacy.id);
    expect(body.status).toBe(PaymentStatus.PAID);
    expect(body.paymentMethod).toBe(PaymentMethod.CASH);
    expect(body.receiptReference).toBe('REC-001');

    const paymentEnBdd = await db.orm.public.Payment.where({
      missionId: mission.id,
      status: PaymentStatus.PAID,
    }).first();
    expect(paymentEnBdd).not.toBeNull();
  });

  it('POST /withdrawals/:missionId/payment : 200 idempotent si déjà payé', async () => {
    const app = construireApp();
    const { user, pharmacy } = await creerOfficineActive();
    sessionUtilisateur(user.id, UserRole.PHARMACY);

    const mission = await buildMission({
      status: MissionStatus.AVAILABLE_IN_PHARMACY,
    });
    await buildMealPlan({ missionId: mission.id });
    const existingPayment = await buildPayment({
      missionId: mission.id,
      pharmacyId: pharmacy.id,
      status: PaymentStatus.PAID,
      isReprint: false,
    });

    const res = await requisitionJson(app, CHEMIN_PAYMENT(mission.id), 'POST', {
      paymentMethod: PaymentMethod.CASH,
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as PaymentResponse;
    expect(body.id).toBe(existingPayment.id);
    expect(body.status).toBe(PaymentStatus.PAID);
  });

  it('POST /withdrawals/:missionId/payment : 404 si mission inexistante', async () => {
    const app = construireApp();
    const { user } = await creerOfficineActive();
    sessionUtilisateur(user.id, UserRole.PHARMACY);

    const res = await requisitionJson(
      app,
      CHEMIN_PAYMENT('mis_non_existante'),
      'POST',
      { paymentMethod: PaymentMethod.CASH },
    );

    expect(res.status).toBe(404);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('NOT_FOUND');
  });

  it('POST /withdrawals/:missionId/print : 422 si aucun paiement préalable', async () => {
    const app = construireApp();
    const { user } = await creerOfficineActive();
    sessionUtilisateur(user.id, UserRole.PHARMACY);

    const mission = await buildMission({
      status: MissionStatus.AVAILABLE_IN_PHARMACY,
    });
    await buildMealPlan({ missionId: mission.id });

    const res = await requisitionJson(
      app,
      CHEMIN_PRINT(mission.id),
      'POST',
      {},
    );

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('BUSINESS_RULE_VIOLATION');
  });

  it('POST /withdrawals/:missionId/print : 200 génère le log d’impression et l’URL du document servi par l’API', async () => {
    const storage = createTestFileStore();
    const clock = new FixedClock(new Date(FIXE_MS));
    const app = construireApp({ storage, clock });

    const { user, pharmacy } = await creerOfficineActive();
    sessionUtilisateur(user.id, UserRole.PHARMACY);

    const mission = await buildMission({
      status: MissionStatus.AVAILABLE_IN_PHARMACY,
    });
    const mealPlan = await buildMealPlan({
      missionId: mission.id,
      activeVersionNumber: 1,
    });
    await buildMealPlanVersion({
      mealPlanId: mealPlan.id,
      version: 1,
      status: PlanVersionStatus.WATERMARKED,
    });
    await buildPayment({
      missionId: mission.id,
      pharmacyId: pharmacy.id,
      status: PaymentStatus.PAID,
    });

    const res = await requisitionJson(
      app,
      CHEMIN_PRINT(mission.id),
      'POST',
      {},
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as PrintWithdrawalResponse;
    expect(body.copyNumber).toBe(1);
    expect(body.documentUrl).toContain(
      `${API_VERSION_PREFIX}/pharmacy/withdrawals/${mission.id}/prints/`,
    );
    expect(body.appliedWatermark).toContain(pharmacy.name);

    const printLogInDb = await db.orm.public.PrintLog.where({
      mealPlanId: mealPlan.id,
      copyNumber: 1,
    }).first();
    expect(printLogInDb).not.toBeNull();
  });

  it('POST /withdrawals/:missionId/pickup : 422 si aucun tirage préalable', async () => {
    const app = construireApp();
    const { user } = await creerOfficineActive();
    sessionUtilisateur(user.id, UserRole.PHARMACY);

    const mission = await buildMission({
      status: MissionStatus.AVAILABLE_IN_PHARMACY,
    });
    await buildMealPlan({ missionId: mission.id });

    const res = await requisitionJson(
      app,
      CHEMIN_PICKUP(mission.id),
      'POST',
      {},
    );

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('BUSINESS_RULE_VIOLATION');
  });

  it('POST /withdrawals/:missionId/pickup : 200 confirme la remise et passe la mission à PICKED_UP', async () => {
    const app = construireApp();
    const { user, pharmacy } = await creerOfficineActive();
    sessionUtilisateur(user.id, UserRole.PHARMACY);

    const mission = await buildMission({
      status: MissionStatus.AVAILABLE_IN_PHARMACY,
    });
    const mealPlan = await buildMealPlan({ missionId: mission.id });
    const payment = await buildPayment({
      missionId: mission.id,
      pharmacyId: pharmacy.id,
      status: PaymentStatus.PAID,
    });
    const printLog = await buildPrintLog({
      mealPlanId: mealPlan.id,
      paymentId: payment.id,
      pharmacyId: pharmacy.id,
      copyNumber: 1,
      deliveredToPatient: false,
    });

    const res = await requisitionJson(
      app,
      CHEMIN_PICKUP(mission.id),
      'POST',
      {},
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as ConfirmPickupResponse;
    expect(body.missionId).toBe(mission.id);
    expect(body.deliveredToPatient).toBe(true);

    const updatedPrintLog = await db.orm.public.PrintLog.where({
      id: printLog.id,
    }).first();
    expect(updatedPrintLog?.deliveredToPatient).toBe(true);

    const updatedMission = await db.orm.public.Mission.where({
      id: mission.id,
    }).first();
    expect(updatedMission?.status).toBe(MissionStatus.PICKED_UP);
  });

  it('POST /withdrawals/:missionId/reprint : 422 si pas de tirage antérieur', async () => {
    const app = construireApp();
    const { user, pharmacy } = await creerOfficineActive();
    sessionUtilisateur(user.id, UserRole.PHARMACY);

    const mission = await buildMission({
      status: MissionStatus.AVAILABLE_IN_PHARMACY,
    });
    await buildMealPlan({ missionId: mission.id });
    await buildPayment({
      missionId: mission.id,
      pharmacyId: pharmacy.id,
      status: PaymentStatus.PAID,
    });

    const res = await requisitionJson(app, CHEMIN_REPRINT(mission.id), 'POST', {
      paymentMethod: PaymentMethod.CASH,
    });

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('BUSINESS_RULE_VIOLATION');
  });

  it('POST /withdrawals/:missionId/reprint : 200 enregistre réimpression et incrémente copyNumber', async () => {
    const storage = createTestFileStore();
    const clock = new FixedClock(new Date(FIXE_MS));
    const app = construireApp({ storage, clock });

    const { user, pharmacy } = await creerOfficineActive();
    sessionUtilisateur(user.id, UserRole.PHARMACY);

    const mission = await buildMission({
      status: MissionStatus.PICKED_UP,
    });
    const mealPlan = await buildMealPlan({
      missionId: mission.id,
      activeVersionNumber: 1,
    });
    await buildMealPlanVersion({
      mealPlanId: mealPlan.id,
      version: 1,
      status: PlanVersionStatus.WATERMARKED,
    });
    const payment = await buildPayment({
      missionId: mission.id,
      pharmacyId: pharmacy.id,
      status: PaymentStatus.PAID,
    });
    await buildPrintLog({
      mealPlanId: mealPlan.id,
      paymentId: payment.id,
      pharmacyId: pharmacy.id,
      copyNumber: 1,
      deliveredToPatient: true,
    });

    const res = await requisitionJson(app, CHEMIN_REPRINT(mission.id), 'POST', {
      paymentMethod: PaymentMethod.MOBILE_MONEY,
      receiptReference: 'REC-REPRINT-1',
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as PrintWithdrawalResponse;
    expect(body.copyNumber).toBe(2);
    expect(body.documentUrl).toContain(
      `${API_VERSION_PREFIX}/pharmacy/withdrawals/${mission.id}/prints/`,
    );

    const printLogs = await db.orm.public.PrintLog.where({
      mealPlanId: mealPlan.id,
    }).all();
    expect(printLogs.length).toBe(2);
  });

  it('GET /history : 200 retourne l’historique des impressions de l’officine avec pagination', async () => {
    const app = construireApp();
    const { user, pharmacy } = await creerOfficineActive();
    sessionUtilisateur(user.id, UserRole.PHARMACY);

    const mission = await buildMission({
      status: MissionStatus.PICKED_UP,
    });
    const mealPlan = await buildMealPlan({ missionId: mission.id });
    const payment = await buildPayment({
      missionId: mission.id,
      pharmacyId: pharmacy.id,
      status: PaymentStatus.PAID,
    });
    await buildPrintLog({
      mealPlanId: mealPlan.id,
      paymentId: payment.id,
      pharmacyId: pharmacy.id,
      copyNumber: 1,
      deliveredToPatient: true,
    });

    const res = await requisition(app, `${CHEMIN_HISTORY}?limit=10`);

    expect(res.status).toBe(200);
    const body = (await res.json()) as PharmacyHistoryResponse;
    expect(body.items.length).toBe(1);
    expect(body.pagination).toEqual({ limit: 10, total: 1 });
    expect(body.items[0]?.missionId).toBe(mission.id);
    expect(body.items[0]?.copyNumber).toBe(1);
    expect(body.items[0]?.payment?.status).toBe(PaymentStatus.PAID);
  });

  it('GET /payments : isole l’officine et page tous ses paiements, même sans impression', async () => {
    const app = construireApp();
    const { user, pharmacy } = await creerOfficineActive();
    const otherPharmacy = await buildPharmacy({
      status: PharmacyStatus.ACTIVE,
    });
    sessionUtilisateur(user.id, UserRole.PHARMACY);

    const createdAt = [FIXE_MS + 1, FIXE_MS + 2, FIXE_MS + 3];
    const ownPayments = await Promise.all(
      createdAt.map(async (timestamp) => {
        const mission = await buildMission();
        return buildPayment({
          missionId: mission.id,
          pharmacyId: pharmacy.id,
          createdAt: Temporal.Instant.fromEpochMilliseconds(timestamp),
          paidAt: Temporal.Instant.fromEpochMilliseconds(timestamp),
        });
      }),
    );
    const otherMission = await buildMission();
    await buildPayment({
      missionId: otherMission.id,
      pharmacyId: otherPharmacy.id,
    });

    const firstPageRes = await requisition(app, `${CHEMIN_PAYMENTS}?limit=2`);

    expect(firstPageRes.status).toBe(200);
    const firstPage = (await firstPageRes.json()) as PharmacyPaymentsResponse;
    expect(firstPage.items).toHaveLength(2);
    expect(firstPage.pagination).toEqual({ limit: 2, total: 3 });
    expect(firstPage.nextCursor).not.toBeNull();
    expect(firstPage.items[0]?.missionNumber).toBeTruthy();
    expect(firstPage.items[0]).not.toHaveProperty('pharmacyId');
    expect(firstPage.items[0]).not.toHaveProperty('splits');

    const secondPageRes = await requisition(
      app,
      `${CHEMIN_PAYMENTS}?limit=2&cursor=${encodeURIComponent(firstPage.nextCursor ?? '')}`,
    );

    expect(secondPageRes.status).toBe(200);
    const secondPage = (await secondPageRes.json()) as PharmacyPaymentsResponse;
    expect(secondPage.items).toHaveLength(1);
    expect(secondPage.nextCursor).toBeNull();
    expect(
      [...firstPage.items, ...secondPage.items]
        .map((payment) => payment.id)
        .toSorted(),
    ).toEqual(ownPayments.map((payment) => payment.id).toSorted());
  });

  it('GET /metrics : retourne les agrégats complets de la seule officine active', async () => {
    const app = construireApp();
    const { user, pharmacy } = await creerOfficineActive();
    const otherPharmacy = await buildPharmacy({
      status: PharmacyStatus.ACTIVE,
    });
    sessionUtilisateur(user.id, UserRole.PHARMACY);

    const otherMission = await buildMission();
    const otherPlan = await buildMealPlan({ missionId: otherMission.id });
    const otherPayment = await buildPayment({
      missionId: otherMission.id,
      pharmacyId: otherPharmacy.id,
      totalAmount: 9000,
    });
    await buildPrintLog({
      mealPlanId: otherPlan.id,
      paymentId: otherPayment.id,
      pharmacyId: otherPharmacy.id,
      deliveredToPatient: true,
    });

    const emptyRes = await requisition(app, CHEMIN_METRICS);

    expect(emptyRes.status).toBe(200);
    expect((await emptyRes.json()) as PharmacyMetricsResponse).toEqual({
      totalCollected: 0,
      printCount: 0,
      deliveredCount: 0,
    });

    const ownAmounts = [1000, 2000, 3000];
    await Promise.all(
      ownAmounts.map(async (totalAmount, index) => {
        const mission = await buildMission();
        const mealPlan = await buildMealPlan({ missionId: mission.id });
        const payment = await buildPayment({
          missionId: mission.id,
          pharmacyId: pharmacy.id,
          totalAmount,
        });
        await buildPrintLog({
          mealPlanId: mealPlan.id,
          paymentId: payment.id,
          pharmacyId: pharmacy.id,
          deliveredToPatient: index === 0,
        });
      }),
    );

    const pageRes = await requisition(app, `${CHEMIN_PAYMENTS}?limit=1`);
    expect(pageRes.status).toBe(200);
    expect(
      ((await pageRes.json()) as PharmacyPaymentsResponse).items,
    ).toHaveLength(1);

    const metricsRes = await requisition(app, CHEMIN_METRICS);

    expect(metricsRes.status).toBe(200);
    expect((await metricsRes.json()) as PharmacyMetricsResponse).toEqual({
      totalCollected: 6000,
      printCount: 3,
      deliveredCount: 1,
    });
  });

  it('GET /payments et /metrics : refuse un utilisateur sans officine active', async () => {
    const app = construireApp();
    const user = await buildUser();
    sessionUtilisateur(user.id, UserRole.PHARMACY);

    const paymentsRes = await requisition(app, CHEMIN_PAYMENTS);
    const metricsRes = await requisition(app, CHEMIN_METRICS);

    expect(paymentsRes.status).toBe(403);
    expect(((await paymentsRes.json()) as ErrorResponseBody).error.code).toBe(
      'FORBIDDEN',
    );
    expect(metricsRes.status).toBe(403);
    expect(((await metricsRes.json()) as ErrorResponseBody).error.code).toBe(
      'FORBIDDEN',
    );
  });
});
