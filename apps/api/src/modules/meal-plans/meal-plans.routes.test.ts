import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import {
  MissionStatus,
  MissionType,
  PlanStatus,
  PlanVersionStatus,
  UserRole,
} from '@nutrilink/database';
import { Elysia } from 'elysia';

import '../../plugins/file-type.plugin';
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
import type { FileStore } from '../../providers/storage/storage.interface';
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import { buildMealPlan } from '../../test/meal-plans-builders';
import { buildMission } from '../../test/missions-builders';
import { buildPatient } from '../../test/patients-builders';
import { buildNutritionistProfile } from '../../test/profiles-builders';
import { mealPlansModule, mealPlansPublicRoutes } from './meal-plans.routes';
import {
  MAX_FILE_SIZE_BYTES,
  type ListMealPlansResponse,
  type MealPlanResponse,
  type PublicPlanVerificationResponse,
} from './meal-plans.types';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const CHEMIN = `${API_VERSION_PREFIX}/meal-plans`;
const CHEMIN_PUBLIC = `${API_VERSION_PREFIX}/public/verification`;

const JOUR_MS = 24 * 60 * 60 * 1000;
const FIXE_MS = Date.UTC(2026, 10, 5, 10, 0, 0);
const inst = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms);

const tempStorageDirs: string[] = [];

function createTestFileStore(): LocalFileStore {
  const dir = mkdtempSync(path.join(tmpdir(), 'nutrilink-meal-plans-routes-'));
  tempStorageDirs.push(dir);
  return new LocalFileStore(dir);
}

function buildValidPdfBytes(totalSize = 2048): Uint8Array<ArrayBuffer> {
  const header = '%PDF-1.4\n1 0 obj\n<<>>\nendobj\n';
  const footer = '\n%%EOF\n';
  const paddingSize = Math.max(0, totalSize - header.length - footer.length);
  return new TextEncoder().encode(
    `${header}${'A'.repeat(paddingSize)}${footer}`,
  );
}

function makePdfFile(
  bytes: Uint8Array<ArrayBuffer> = buildValidPdfBytes(2048),
  mimeType = 'application/pdf',
  fileName = 'plan.pdf',
): File {
  return new File([bytes], fileName, { type: mimeType });
}

type AppOptions = {
  storage?: FileStore;
  clock?: Clock;
};

let getSessionSpy: ReturnType<typeof spyOn> | null = null;

afterEach(() => {
  getSessionSpy?.mockRestore();
  getSessionSpy = null;
  while (tempStorageDirs.length > 0) {
    const dir = tempStorageDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

function sessionUtilisateur(id: string, role: UserRole): void {
  getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue({
    user: {
      id,
      name: 'Compte de test NutriLink',
      email: `meal-plan+${id}@nutrilink.test`,
      emailVerified: true,
      role,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    session: {
      id: 'sess-meal-plan',
      token: 'session-test-factice',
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
  return app.use(errorPlugin).use(mealPlansModule).use(mealPlansPublicRoutes);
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

function requisitionUpload(
  app: App,
  _path: string,
  file: File,
): Promise<Response> {
  const form = new FormData();
  form.append('file', file);
  return requisition(app, _path, {
    method: 'POST',
    body: form,
  });
}

async function equipe() {
  const user = await buildUser({ role: UserRole.NUTRITIONIST });
  const profile = await buildNutritionistProfile({ userId: user.id });
  return { user, profile };
}

async function missionPubliqueEnCours(pickupDateMs = FIXE_MS + 3 * JOUR_MS) {
  const prescripteur = await equipe();
  const executant = await equipe();
  const mission = await buildMission({
    type: MissionType.PUBLIC,
    status: MissionStatus.IN_PROGRESS,
    prescriberId: prescripteur.profile.id,
    executorId: executant.profile.id,
    pickupDate: inst(pickupDateMs),
  });
  return { mission, prescripteur, executant };
}

async function missionPriveeEnCours() {
  const prescripteur = await equipe();
  const mission = await buildMission({
    type: MissionType.PRIVATE,
    status: MissionStatus.IN_PROGRESS,
    prescriberId: prescripteur.profile.id,
    executorId: prescripteur.profile.id,
    pickupDate: inst(FIXE_MS + 3 * JOUR_MS),
  });
  return { mission, prescripteur };
}

async function deposerViaHttp(
  app: App,
  missionId: string,
  userId: string,
  bytes: Uint8Array<ArrayBuffer> = buildValidPdfBytes(2048),
) {
  sessionUtilisateur(userId, UserRole.NUTRITIONIST);

  const res = await requisitionUpload(
    app,
    `${CHEMIN}/missions/${missionId}/upload`,
    makePdfFile(bytes),
  );
  expect(res.status).toBe(201);
  const plan = (await res.json()) as MealPlanResponse;

  return { plan, bytes };
}

describe('meal-plans.routes — contrôle d’accès et validation (sans BDD)', () => {
  it('401 sans session', async () => {
    const app = construireApp({ storage: createTestFileStore() });
    sessionAbsente();

    const res = await requisition(app, `${CHEMIN}/missions/mtn_1`);

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('403 pour un rôle officine', async () => {
    const app = construireApp({ storage: createTestFileStore() });
    sessionUtilisateur('usr-meal-plan-pharm', UserRole.PHARMACY);

    const res = await requisition(app, `${CHEMIN}/missions/mtn_1`);

    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('403 pour un rôle officine sur la liste des plans', async () => {
    const app = construireApp({ storage: createTestFileStore() });
    sessionUtilisateur('usr-meal-plan-pharm-list', UserRole.PHARMACY);

    const res = await requisition(app, CHEMIN);

    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('422 pour une limite invalide sur la liste des plans', async () => {
    const app = construireApp({ storage: createTestFileStore() });
    sessionUtilisateur('usr-meal-plan-invalid-limit', UserRole.NUTRITIONIST);

    const res = await requisition(app, `${CHEMIN}?limit=0`);

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('403 — révocation réservée aux administrateurs', async () => {
    const app = construireApp({ storage: createTestFileStore() });
    sessionUtilisateur('usr-meal-plan-nutri-revoke', UserRole.NUTRITIONIST);

    const res = await requisitionJson(app, `${CHEMIN}/mpl_1/revoke`, 'POST', {
      reason: 'Fraude constatée',
    });

    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('422 — type MIME non PDF au téléversement', async () => {
    const app = construireApp({ storage: createTestFileStore() });
    sessionUtilisateur('usr-meal-plan-mime', UserRole.NUTRITIONIST);

    const res = await requisitionUpload(
      app,
      `${CHEMIN}/missions/mtn_1/upload`,
      makePdfFile(
        buildValidPdfBytes(2048),
        'application/x-msdownload',
        'plan.exe',
      ),
    );

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 — octets non PDF avec un type MIME déclaré PDF', async () => {
    const app = construireApp({ storage: createTestFileStore() });
    sessionUtilisateur('usr-meal-plan-magic', UserRole.NUTRITIONIST);

    const html = new TextEncoder().encode(
      `<html><script>alert(1)</script></html>${' '.repeat(1200)}`,
    );

    const res = await requisitionUpload(
      app,
      `${CHEMIN}/missions/mtn_1/upload`,
      makePdfFile(html, 'application/pdf', 'plan.html'),
    );

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 — fichier supérieur à 10 Mo au téléversement', async () => {
    const app = construireApp({ storage: createTestFileStore() });
    sessionUtilisateur('usr-meal-plan-taille', UserRole.NUTRITIONIST);

    const oversized = new Uint8Array(MAX_FILE_SIZE_BYTES + 1);
    const res = await requisitionUpload(
      app,
      `${CHEMIN}/missions/mtn_1/upload`,
      makePdfFile(oversized),
    );

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 — paramètre ?version non numérique au téléchargement', async () => {
    const app = construireApp({ storage: createTestFileStore() });
    sessionUtilisateur('usr-meal-plan-ver', UserRole.NUTRITIONIST);

    const res = await requisition(app, `${CHEMIN}/mpl_1/document?version=abc`);

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 — motif de rejet trop court', async () => {
    const app = construireApp({ storage: createTestFileStore() });
    sessionUtilisateur('usr-meal-plan-rejet', UserRole.NUTRITIONIST);

    const res = await requisitionJson(app, `${CHEMIN}/mpl_1/reject`, 'POST', {
      reason: 'non',
    });

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });
});

describeDatabase('meal-plans.routes — liste (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('liste les plans du prescripteur et valide la réponse HTTP paginée', async () => {
    const { user, profile } = await equipe();
    const patient = await buildPatient({
      referringNutritionistId: profile.id,
    });
    const mission = await buildMission({
      prescriberId: profile.id,
      patientId: patient.id,
    });
    const plan = await buildMealPlan({ missionId: mission.id });
    const app = construireApp();
    sessionUtilisateur(user.id, UserRole.NUTRITIONIST);

    const res = await requisition(
      app,
      `${CHEMIN}?patientId=${patient.id}&limit=1`,
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as ListMealPlansResponse;
    expect(body.mealPlans.map((item) => item.id)).toEqual([plan.id]);
    expect(body.pagination).toEqual({ limit: 1, total: 1 });
    expect(body.nextCursor).toBeNull();
  });
});

describeDatabase(
  'meal-plans.routes — dépôt public de bout en bout (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('upload direct → lecture → streaming document → validation → vérification publique', async () => {
      const { mission, prescripteur, executant } =
        await missionPubliqueEnCours();
      const storage = createTestFileStore();
      const clock = new FixedClock(new Date(FIXE_MS));
      const app = construireApp({ storage, clock });

      const { plan, bytes } = await deposerViaHttp(
        app,
        mission.id,
        executant.user.id,
      );

      expect(plan.status).toBe(PlanStatus.UPLOADED);
      expect(plan.activeVersionNumber).toBe(1);
      expect(plan.planNumber).toMatch(/^PLN-\d{4}-[2345789]{5}$/);
      expect(plan.versions).toHaveLength(1);
      expect(plan.versions[0]?.status).toBe(PlanVersionStatus.WATERMARKED);
      expect(plan.versions[0]?.hasWatermarkedDocument).toBe(false);
      expect(plan.versions[0]?.fileSizeBytes).toBe(bytes.byteLength);

      const missionSoumise = await db.orm.public.Mission.where({
        id: mission.id,
      }).first();
      expect(missionSoumise?.status).toBe(MissionStatus.PLAN_SUBMITTED);

      // Lecture par mission et par identifiant.
      sessionUtilisateur(executant.user.id, UserRole.NUTRITIONIST);
      const parMission = await requisition(
        app,
        `${CHEMIN}/missions/${mission.id}`,
      );
      expect(parMission.status).toBe(200);
      expect(((await parMission.json()) as MealPlanResponse).id).toBe(plan.id);

      const parId = await requisition(app, `${CHEMIN}/${plan.id}`);
      expect(parId.status).toBe(200);

      // Téléchargement direct via le backend (flux binaire PDF).
      const telechargement = await requisition(
        app,
        `${CHEMIN}/${plan.id}/document`,
      );
      expect(telechargement.status).toBe(200);
      expect(telechargement.headers.get('content-type')).toBe(
        'application/pdf',
      );
      expect(telechargement.headers.get('x-content-type-options')).toBe(
        'nosniff',
      );
      expect(telechargement.headers.get('cache-control')).toBe(
        'private, no-store',
      );
      expect(telechargement.headers.get('content-disposition')).toContain(
        `filename="${plan.planNumber}-v1.pdf"`,
      );
      const downloaded = new Uint8Array(await telechargement.arrayBuffer());
      expect(downloaded).toEqual(bytes);

      // Validation par le prescripteur (retrait futur).
      sessionUtilisateur(prescripteur.user.id, UserRole.NUTRITIONIST);
      const validation = await requisition(
        app,
        `${CHEMIN}/${plan.id}/validate`,
        { method: 'POST' },
      );
      expect(validation.status).toBe(200);
      const valide = (await validation.json()) as MealPlanResponse;
      expect(valide.status).toBe(PlanStatus.VALIDATED);
      expect(valide.activeVersion?.status).toBe(PlanVersionStatus.ACCEPTED);

      const missionValidee = await db.orm.public.Mission.where({
        id: mission.id,
      }).first();
      expect(missionValidee?.status).toBe(MissionStatus.PLAN_VALIDATED);

      // Vérification publique sans session.
      getSessionSpy?.mockRestore();
      getSessionSpy = null;
      const verification = await requisition(
        app,
        `${CHEMIN_PUBLIC}/${plan.qrHmacSignature}`,
      );
      expect(verification.status).toBe(200);
      const publique =
        (await verification.json()) as PublicPlanVerificationResponse;
      expect(publique.status).toBe('AUTHENTIC');
      expect(publique.planNumber).toBe(plan.planNumber);
    });

    it('rejette puis accepte un nouveau dépôt V2', async () => {
      const { mission, prescripteur, executant } =
        await missionPubliqueEnCours();
      const storage = createTestFileStore();
      const app = construireApp({ storage });

      const v1 = await deposerViaHttp(app, mission.id, executant.user.id);

      sessionUtilisateur(prescripteur.user.id, UserRole.NUTRITIONIST);
      const rejet = await requisitionJson(
        app,
        `${CHEMIN}/${v1.plan.id}/reject`,
        'POST',
        { reason: 'Plan incomplet' },
      );
      expect(rejet.status).toBe(200);
      const rejete = (await rejet.json()) as MealPlanResponse;
      expect(rejete.versions[0]?.status).toBe(PlanVersionStatus.REJECTED);
      expect(rejete.versions[0]?.rejectionReason).toBe('Plan incomplet');

      // La version rejetée reste consultable par les deux parties tant qu'elle est active.
      const rejetTelechargementPrescripteur = await requisition(
        app,
        `${CHEMIN}/${v1.plan.id}/document?version=1`,
      );
      expect(rejetTelechargementPrescripteur.status).toBe(200);
      await rejetTelechargementPrescripteur.arrayBuffer();

      sessionUtilisateur(executant.user.id, UserRole.NUTRITIONIST);
      const rejetTelechargementExecutant = await requisition(
        app,
        `${CHEMIN}/${v1.plan.id}/document?version=1`,
      );
      expect(rejetTelechargementExecutant.status).toBe(200);
      await rejetTelechargementExecutant.arrayBuffer();

      const missionReouverte = await db.orm.public.Mission.where({
        id: mission.id,
      }).first();
      expect(missionReouverte?.status).toBe(MissionStatus.IN_PROGRESS);

      const v2 = await deposerViaHttp(app, mission.id, executant.user.id);
      expect(v2.plan.activeVersionNumber).toBe(2);
      expect(v2.plan.versions.map((version) => version.version)).toEqual([
        2, 1,
      ]);

      sessionUtilisateur(executant.user.id, UserRole.NUTRITIONIST);
      const ancienneVersionRejetee = await requisition(
        app,
        `${CHEMIN}/${v1.plan.id}/document?version=1`,
      );
      expect(ancienneVersionRejetee.status).toBe(403);
    });

    it('auto-valide le dépôt du prescripteur en mission privée', async () => {
      const { mission, prescripteur } = await missionPriveeEnCours();
      const storage = createTestFileStore();
      const clock = new FixedClock(new Date(FIXE_MS));
      const app = construireApp({ storage, clock });

      const { plan } = await deposerViaHttp(
        app,
        mission.id,
        prescripteur.user.id,
      );

      expect(plan.status).toBe(PlanStatus.VALIDATED);
      expect(plan.availableAt).toBe(inst(FIXE_MS).toString());
      expect(plan.activeVersion?.status).toBe(PlanVersionStatus.ACCEPTED);

      const missionDisponible = await db.orm.public.Mission.where({
        id: mission.id,
      }).first();
      expect(missionDisponible?.status).toBe(
        MissionStatus.AVAILABLE_IN_PHARMACY,
      );
    });

    it('renvoie 404 pour une mission ou un plan inconnu', async () => {
      const { mission, prescripteur, executant } =
        await missionPubliqueEnCours();
      const storage = createTestFileStore();
      const app = construireApp({ storage });
      const { plan } = await deposerViaHttp(app, mission.id, executant.user.id);
      expect(plan.status).toBe(PlanStatus.UPLOADED);

      sessionUtilisateur(prescripteur.user.id, UserRole.NUTRITIONIST);

      const missionInconnue = await requisition(
        app,
        `${CHEMIN}/missions/mtn_absent`,
      );
      const planInconnu = await requisition(app, `${CHEMIN}/mpl_absent`);
      const validationInconnue = await requisition(
        app,
        `${CHEMIN}/mpl_absent/validate`,
        { method: 'POST' },
      );
      const rejetInconnu = await requisitionJson(
        app,
        `${CHEMIN}/mpl_absent/reject`,
        'POST',
        { reason: 'Plan incomplet' },
      );

      expect(missionInconnue.status).toBe(404);
      expect(planInconnu.status).toBe(404);
      expect(validationInconnue.status).toBe(404);
      expect(rejetInconnu.status).toBe(404);

      expect(
        ((await missionInconnue.json()) as ErrorResponseBody).error.code,
      ).toBe('NOT_FOUND');
    });

    it('renvoie 403 quand un tiers demande le plan d’une mission', async () => {
      const { mission, executant } = await missionPubliqueEnCours();
      const tiers = await equipe();
      const storage = createTestFileStore();
      const app = construireApp({ storage });
      const { plan } = await deposerViaHttp(app, mission.id, executant.user.id);

      sessionUtilisateur(tiers.user.id, UserRole.NUTRITIONIST);

      const parMission = await requisition(
        app,
        `${CHEMIN}/missions/${mission.id}`,
      );
      const parId = await requisition(app, `${CHEMIN}/${plan.id}`);
      const telechargement = await requisition(
        app,
        `${CHEMIN}/${plan.id}/document`,
      );

      expect(parMission.status).toBe(403);
      expect(parId.status).toBe(403);
      expect(telechargement.status).toBe(403);
    });

    it('renvoie 409 pour un second dépôt ou une validation prématurée', async () => {
      const { mission, prescripteur, executant } =
        await missionPubliqueEnCours();
      const storage = createTestFileStore();
      const app = construireApp({ storage });
      const { plan } = await deposerViaHttp(app, mission.id, executant.user.id);

      sessionUtilisateur(executant.user.id, UserRole.NUTRITIONIST);
      const secondUpload = await requisitionUpload(
        app,
        `${CHEMIN}/missions/${mission.id}/upload`,
        makePdfFile(),
      );
      expect(secondUpload.status).toBe(409);

      // Retour en cours : la validation est refusée.
      await db.orm.public.Mission.where({ id: mission.id }).update({
        status: MissionStatus.IN_PROGRESS,
      });
      sessionUtilisateur(prescripteur.user.id, UserRole.NUTRITIONIST);
      const validation = await requisition(
        app,
        `${CHEMIN}/${plan.id}/validate`,
        { method: 'POST' },
      );
      expect(validation.status).toBe(409);
      expect(((await validation.json()) as ErrorResponseBody).error.code).toBe(
        'CONFLICT',
      );
    });

    it('renvoie 422 pour un faux PDF (contenu HTML renommé en .pdf)', async () => {
      const { mission, executant } = await missionPubliqueEnCours();
      const storage = createTestFileStore();
      const app = construireApp({ storage });

      sessionUtilisateur(executant.user.id, UserRole.NUTRITIONIST);

      const htmlBytes = new TextEncoder().encode(
        `<html><script>alert(1)</script></html>${' '.repeat(1200)}`,
      );
      const res = await requisitionUpload(
        app,
        `${CHEMIN}/missions/${mission.id}/upload`,
        makePdfFile(htmlBytes),
      );

      expect(res.status).toBe(422);
      expect(((await res.json()) as ErrorResponseBody).error.code).toBe(
        'VALIDATION_ERROR',
      );
    });

    it('révoque en tant qu’administrateur, bloque le téléchargement nutritionniste et autorise l’admin', async () => {
      const { mission, executant } = await missionPubliqueEnCours();
      const storage = createTestFileStore();
      const app = construireApp({ storage });
      const { plan } = await deposerViaHttp(app, mission.id, executant.user.id);
      const admin = await buildUser({ role: UserRole.ADMIN });

      sessionUtilisateur(admin.id, UserRole.ADMIN);
      const revocation = await requisitionJson(
        app,
        `${CHEMIN}/${plan.id}/revoke`,
        'POST',
        { reason: 'Fraude constatée' },
      );
      expect(revocation.status).toBe(200);
      expect(((await revocation.json()) as MealPlanResponse).status).toBe(
        PlanStatus.REVOKED,
      );

      // L'exécutant ne peut plus télécharger un plan révoqué.
      sessionUtilisateur(executant.user.id, UserRole.NUTRITIONIST);
      const blockedDownload = await requisition(
        app,
        `${CHEMIN}/${plan.id}/document`,
      );
      expect(blockedDownload.status).toBe(403);

      // L'administrateur conserve l'accès pour audit.
      sessionUtilisateur(admin.id, UserRole.ADMIN);
      const adminDownload = await requisition(
        app,
        `${CHEMIN}/${plan.id}/document`,
      );
      expect(adminDownload.status).toBe(200);

      getSessionSpy?.mockRestore();
      getSessionSpy = null;
      const verification = await requisition(
        app,
        `${CHEMIN_PUBLIC}/${plan.qrHmacSignature}`,
      );
      expect(verification.status).toBe(200);
      const publique =
        (await verification.json()) as PublicPlanVerificationResponse;
      expect(publique.status).toBe('REVOKED');
      expect(publique.planNumber).toBe(plan.planNumber);
      expect('deliveredAt' in publique).toBe(false);
    });

    it('renvoie UNKNOWN pour un token public inconnu', async () => {
      const app = construireApp({ storage: createTestFileStore() });
      sessionAbsente();

      const res = await requisition(app, `${CHEMIN_PUBLIC}/signature-inconnue`);

      expect(res.status).toBe(200);
      expect((await res.json()) as PublicPlanVerificationResponse).toEqual({
        status: 'UNKNOWN',
      });
    });

    it('sert une version explicitement demandée via ?version', async () => {
      const { mission, executant } = await missionPubliqueEnCours();
      const storage = createTestFileStore();
      const app = construireApp({ storage });
      const { plan, bytes } = await deposerViaHttp(
        app,
        mission.id,
        executant.user.id,
      );

      sessionUtilisateur(executant.user.id, UserRole.NUTRITIONIST);
      const res = await requisition(
        app,
        `${CHEMIN}/${plan.id}/document?version=1`,
      );

      expect(res.status).toBe(200);
      expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes);
    });
  },
);

describeDatabase('meal-plans.routes — horloge fixe (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('utilise l’horloge injectée pour dater le dépôt et la disponibilité', async () => {
    const clock = new FixedClock(new Date(FIXE_MS));
    const storage = createTestFileStore();
    const app = construireApp({ storage, clock });
    const { mission, executant } = await missionPubliqueEnCours();

    const { plan } = await deposerViaHttp(app, mission.id, executant.user.id);
    expect(plan.versions[0]?.uploadedAt).toBe(inst(FIXE_MS).toString());
  });
});
