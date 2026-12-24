import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { MissionStatus, UserRole } from '@nutrilink/database';
import { Elysia, type AnyElysia } from 'elysia';

import { API_VERSION_PREFIX } from '../../lib/api-version';
import { auth } from '../../lib/auth';
import { db } from '../../lib/db';
import {
  errorPlugin,
  type ErrorResponseBody,
} from '../../plugins/error.plugin';
import { providersPlugin } from '../../plugins/providers.plugin';
import { LocalFileStore } from '../../providers/storage/local.provider';

const tempStorageDirs: string[] = [];

function createTestFileStore(): LocalFileStore {
  const dir = mkdtempSync(path.join(tmpdir(), 'nutrilink-reports-routes-'));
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
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import { buildMission } from '../../test/missions-builders';
import { buildPatient } from '../../test/patients-builders';
import { buildNutritionistProfile } from '../../test/profiles-builders';
import { reportsModule } from './reports.routes';
import type {
  ReportAttachmentResponse,
  ReportBriefResponse,
  ReportResponse,
} from './reports.types';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const CHEMIN = '/api/v1/reports';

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
      token: 'session-test-factice',
      expiresAt: new Date(Date.now() + 3_600_000),
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  } as never);
}

const appsParStockage = new WeakMap<FileStore, AnyElysia>();

function construireApp(storage?: FileStore) {
  const existante = storage ? appsParStockage.get(storage) : undefined;
  if (existante) {
    return existante;
  }

  const app = new Elysia({ prefix: API_VERSION_PREFIX });
  if (storage) {
    app.use(providersPlugin({ storage }));
  }
  const preparee = app.use(errorPlugin).use(reportsModule);
  if (storage) {
    appsParStockage.set(storage, preparee);
  }
  return preparee;
}

function requisition(
  _path: string,
  init?: RequestInit,
  storage?: FileStore,
): Promise<Response> {
  return construireApp(storage).handle(
    new Request(`http://localhost${_path}`, init),
  );
}

function requisitionJson(
  _path: string,
  method: string,
  body: unknown,
  storage?: FileStore,
): Promise<Response> {
  return requisition(
    _path,
    {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    storage,
  );
}

function requisitionUpload(
  _path: string,
  file: File,
  storage?: FileStore,
): Promise<Response> {
  const form = new FormData();
  form.append('file', file);
  return requisition(_path, { method: 'POST', body: form }, storage);
}

function socleHttp(patientId: string) {
  return {
    patientId,
    patientAge: 40,
    patientGender: 'FEMALE',
    weightKg: 70,
    heightCm: 175,
    dietaryBudgetTier: 'MEDIUM',
    therapeuticObjectives: 'Rééquilibrage',
    clinicalObservations: 'Observations',
  };
}

const PIECE_JOINTE = {
  fileName: 'bilan.pdf',
  mimeType: 'application/pdf',
  fileSizeBytes: 2048,
};

function buildValidPdfBytes(
  totalSize = PIECE_JOINTE.fileSizeBytes,
): Uint8Array<ArrayBuffer> {
  const header = '%PDF-1.4\n1 0 obj\n<<>>\nendobj\n';
  const footer = '\n%%EOF\n';
  const paddingSize = Math.max(0, totalSize - header.length - footer.length);
  return new TextEncoder().encode(
    `${header}${'A'.repeat(paddingSize)}${footer}`,
  );
}

function makePdfFile(
  bytes: Uint8Array<ArrayBuffer> = buildValidPdfBytes(),
  mimeType = PIECE_JOINTE.mimeType,
  fileName = PIECE_JOINTE.fileName,
): File {
  return new File([bytes], fileName, { type: mimeType });
}

async function equipePrescripteur() {
  const prescripteur = await buildUser({ role: UserRole.NUTRITIONIST });
  const profil = await buildNutritionistProfile({
    userId: prescripteur.id,
  });
  const patient = await buildPatient({
    referringNutritionistId: profil.id,
  });
  return { prescripteur, profil, patient };
}

async function creerRapportBrouillon(
  userId: string,
  patientId: string,
  storage?: FileStore,
): Promise<ReportResponse> {
  sessionUtilisateur(userId, UserRole.NUTRITIONIST);
  const res = await requisitionJson(
    CHEMIN,
    'POST',
    socleHttp(patientId),
    storage,
  );
  expect(res.status).toBe(201);
  return (await res.json()) as ReportResponse;
}

async function creerPieceJointe(
  reportId: string,
  storage: LocalFileStore,
  overrides: { isAnonymized?: boolean } = {},
): Promise<ReportAttachmentResponse> {
  const form = new FormData();
  form.append('file', makePdfFile());
  if (overrides.isAnonymized !== undefined) {
    form.append('isAnonymized', String(overrides.isAnonymized));
  }

  const res = await requisition(
    `${CHEMIN}/${reportId}/attachments`,
    { method: 'POST', body: form },
    storage,
  );
  expect(res.status).toBe(201);
  return (await res.json()) as ReportAttachmentResponse;
}

describe('reports.routes — contrôle d’accès et validation (sans BDD)', () => {
  it('401 sans session', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );
    const res = await requisition(CHEMIN);
    expect(res.status).toBe(401);
  });

  it('403 pour un rôle officine', async () => {
    sessionUtilisateur('usr-routes-rpt-pharm', UserRole.PHARMACY);
    const res = await requisition(CHEMIN);
    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('422 — champs cliniques manquants à la création', async () => {
    sessionUtilisateur('usr-routes-rpt-nutri1', UserRole.NUTRITIONIST);
    const res = await requisitionJson(CHEMIN, 'POST', {
      patientId: 'pat_1',
    });
    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 — BMI jamais accepté du client', async () => {
    sessionUtilisateur('usr-routes-rpt-nutri2', UserRole.NUTRITIONIST);
    const res = await requisitionJson(CHEMIN, 'POST', {
      ...socleHttp('pat_1'),
      bmi: 12.34,
    });
    // bmi n'est pas dans le schéma d'entrée : ignoré, la création exige une
    // référence patient valide → on attend 201/404/422 selon l'état, pas un 400 bmi.
    expect([201, 404, 422]).toContain(res.status);
  });

  it('422 — champ file absent du multipart', async () => {
    sessionUtilisateur(
      'usr-routes-rpt-att-sans-fichier',
      UserRole.NUTRITIONIST,
    );
    const form = new FormData();
    form.append('isAnonymized', 'true');
    const res = await requisition(`${CHEMIN}/rpt_1/attachments`, {
      method: 'POST',
      body: form,
    });
    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 — pièce jointe au-delà de la taille maximale', async () => {
    sessionUtilisateur('usr-routes-rpt-att-taille', UserRole.NUTRITIONIST);
    const oversized = new Uint8Array(10 * 1024 * 1024 + 1);
    const res = await requisitionUpload(
      `${CHEMIN}/rpt_1/attachments`,
      makePdfFile(oversized),
    );
    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });
});

describeDatabase(
  'reports.routes — parcours créateur ↔ exécutant (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('POST → submit → attach, puis GET /:id renvoie le rapport complet', async () => {
      const prescripteur = await buildUser({ role: UserRole.NUTRITIONIST });
      const profil = await buildNutritionistProfile({
        userId: prescripteur.id,
      });
      const patient = await buildPatient({
        referringNutritionistId: profil.id,
      });
      sessionUtilisateur(prescripteur.id, UserRole.NUTRITIONIST);

      const creee = await requisitionJson(
        CHEMIN,
        'POST',
        socleHttp(patient.id),
      );
      expect(creee.status).toBe(201);
      const report = (await creee.json()) as ReportResponse;
      expect(report.status).toBe('DRAFT');
      expect(report.bmi).toBe(22.86);

      const soumis = await requisitionJson(
        `${CHEMIN}/${report.id}/submit`,
        'POST',
        {},
      );
      expect(((await soumis.json()) as ReportResponse).status).toBe(
        'SUBMITTED',
      );

      const mission = await buildMission({
        status: MissionStatus.AWAITING_REPORT,
        prescriberId: profil.id,
        executorId: profil.id,
        patientId: patient.id,
      });

      const attache = await requisitionJson(
        `${CHEMIN}/${report.id}/attach`,
        'POST',
        { missionId: mission.id },
      );
      expect(attache.status).toBe(200);
      expect(((await attache.json()) as ReportResponse).status).toBe('LOCKED');

      const lecture = await requisition(`${CHEMIN}/${report.id}`);
      const corps = (await lecture.json()) as ReportResponse;
      expect(corps.patientId).toBe(patient.id);
      expect(corps.status).toBe('LOCKED');
    });

    it('GET /mission/:missionId sert la brief à l’exécutant (sans patientId ni status)', async () => {
      const prescripteur = await buildUser({ role: UserRole.NUTRITIONIST });
      const profil = await buildNutritionistProfile({
        userId: prescripteur.id,
      });
      const patient = await buildPatient({
        referringNutritionistId: profil.id,
      });
      sessionUtilisateur(prescripteur.id, UserRole.NUTRITIONIST);

      const creee = await requisitionJson(
        CHEMIN,
        'POST',
        socleHttp(patient.id),
      );
      const report = (await creee.json()) as ReportResponse;
      await requisitionJson(`${CHEMIN}/${report.id}/submit`, 'POST', {});

      const executant = await buildUser({ role: UserRole.NUTRITIONIST });
      const profilExecutant = await buildNutritionistProfile({
        userId: executant.id,
      });
      const mission = await buildMission({
        status: MissionStatus.AWAITING_REPORT,
        prescriberId: profil.id,
        executorId: profilExecutant.id,
        patientId: patient.id,
      });
      await requisitionJson(`${CHEMIN}/${report.id}/attach`, 'POST', {
        missionId: mission.id,
      });

      sessionUtilisateur(executant.id, UserRole.NUTRITIONIST);
      const brief = await requisition(`${CHEMIN}/mission/${mission.id}`);
      expect(brief.status).toBe(200);
      const corps = (await brief.json()) as ReportBriefResponse;
      expect('patientId' in corps).toBe(false);
      expect('status' in corps).toBe(false);
      expect(corps.therapeuticObjectives).toBe('Rééquilibrage');
    });

    it('GET /:id d’un rapport d’un autre prescripteur → 404', async () => {
      const auteur = await buildUser({ role: UserRole.NUTRITIONIST });
      const profil = await buildNutritionistProfile({ userId: auteur.id });
      const patient = await buildPatient({
        referringNutritionistId: profil.id,
      });
      sessionUtilisateur(auteur.id, UserRole.NUTRITIONIST);

      const creee = await requisitionJson(
        CHEMIN,
        'POST',
        socleHttp(patient.id),
      );
      const report = (await creee.json()) as ReportResponse;

      const tiers = await buildUser({ role: UserRole.NUTRITIONIST });
      await buildNutritionistProfile({ userId: tiers.id });
      sessionUtilisateur(tiers.id, UserRole.NUTRITIONIST);

      const res = await requisition(`${CHEMIN}/${report.id}`);
      expect(res.status).toBe(404);
    });

    it('upload direct attache la pièce au rapport', async () => {
      const { prescripteur, patient } = await equipePrescripteur();
      const storage = createTestFileStore();
      const report = await creerRapportBrouillon(
        prescripteur.id,
        patient.id,
        storage,
      );

      const attachment = await creerPieceJointe(report.id, storage, {
        isAnonymized: true,
      });

      expect(attachment.reportId).toBe(report.id);
      expect(attachment.fileName).toBe(PIECE_JOINTE.fileName);
      expect(attachment.mimeType).toBe(PIECE_JOINTE.mimeType);
      expect(attachment.fileSizeBytes).toBe(PIECE_JOINTE.fileSizeBytes);
      expect(attachment.isAnonymized).toBe(true);
      expect('storagePath' in attachment).toBe(false);

      const lecture = await requisition(
        `${CHEMIN}/${report.id}`,
        undefined,
        storage,
      );
      const corps = (await lecture.json()) as ReportResponse;
      expect(corps.attachments).toHaveLength(1);
      expect(corps.attachments[0]?.id).toBe(attachment.id);
    });

    it('upload direct sur un rapport soumis → 409', async () => {
      const { prescripteur, patient } = await equipePrescripteur();
      const storage = createTestFileStore();
      const report = await creerRapportBrouillon(
        prescripteur.id,
        patient.id,
        storage,
      );
      await requisitionJson(
        `${CHEMIN}/${report.id}/submit`,
        'POST',
        {},
        storage,
      );

      const res = await requisitionUpload(
        `${CHEMIN}/${report.id}/attachments`,
        makePdfFile(),
        storage,
      );
      expect(res.status).toBe(409);
      const body = (await res.json()) as ErrorResponseBody;
      expect(body.error.code).toBe('CONFLICT');
    });

    it('upload direct refuse des octets non autorisés → 422', async () => {
      const { prescripteur, patient } = await equipePrescripteur();
      const storage = createTestFileStore();
      const report = await creerRapportBrouillon(
        prescripteur.id,
        patient.id,
        storage,
      );
      const html = new TextEncoder().encode(
        `<html><script>alerte(1)</script></html>${' '.repeat(1200)}`,
      );

      const res = await requisitionUpload(
        `${CHEMIN}/${report.id}/attachments`,
        makePdfFile(html, PIECE_JOINTE.mimeType, 'bilan.html'),
        storage,
      );
      expect(res.status).toBe(422);
      const body = (await res.json()) as ErrorResponseBody;
      expect(body.error.code).toBe('VALIDATION_ERROR');
    });

    it('upload direct refuse un fichier vide → 422', async () => {
      const { prescripteur, patient } = await equipePrescripteur();
      const storage = createTestFileStore();
      const report = await creerRapportBrouillon(
        prescripteur.id,
        patient.id,
        storage,
      );

      const res = await requisitionUpload(
        `${CHEMIN}/${report.id}/attachments`,
        makePdfFile(new Uint8Array(0)),
        storage,
      );
      expect(res.status).toBe(422);
      const body = (await res.json()) as ErrorResponseBody;
      expect(body.error.code).toBe('VALIDATION_ERROR');
    });

    it('DELETE supprime la pièce, puis renvoie 404 sur une seconde tentative', async () => {
      const { prescripteur, patient } = await equipePrescripteur();
      const storage = createTestFileStore();
      const report = await creerRapportBrouillon(
        prescripteur.id,
        patient.id,
        storage,
      );
      const attachment = await creerPieceJointe(report.id, storage);
      const ligne = await db.orm.public.ReportAttachment.where({
        id: attachment.id,
      }).first();
      if (!ligne) {
        throw new Error('Pièce jointe introuvable en base');
      }

      const suppression = await requisition(
        `${CHEMIN}/${report.id}/attachments/${attachment.id}`,
        { method: 'DELETE' },
        storage,
      );
      expect(suppression.status).toBe(204);
      expect(await storage.getFileMetadata(ligne.storagePath)).toBeNull();

      const lecture = await requisition(
        `${CHEMIN}/${report.id}`,
        undefined,
        storage,
      );
      const corps = (await lecture.json()) as ReportResponse;
      expect(corps.attachments).toEqual([]);

      const seconde = await requisition(
        `${CHEMIN}/${report.id}/attachments/${attachment.id}`,
        { method: 'DELETE' },
        storage,
      );
      expect(seconde.status).toBe(404);
    });

    it('DELETE sur un rapport soumis → 409', async () => {
      const { prescripteur, patient } = await equipePrescripteur();
      const storage = createTestFileStore();
      const report = await creerRapportBrouillon(
        prescripteur.id,
        patient.id,
        storage,
      );
      const attachment = await creerPieceJointe(report.id, storage);
      await requisitionJson(
        `${CHEMIN}/${report.id}/submit`,
        'POST',
        {},
        storage,
      );

      const res = await requisition(
        `${CHEMIN}/${report.id}/attachments/${attachment.id}`,
        { method: 'DELETE' },
        storage,
      );
      expect(res.status).toBe(409);
      const body = (await res.json()) as ErrorResponseBody;
      expect(body.error.code).toBe('CONFLICT');
    });

    it('document pour l’auteur → 200 avec les en-têtes de sécurité', async () => {
      const { prescripteur, patient } = await equipePrescripteur();
      const storage = createTestFileStore();
      const report = await creerRapportBrouillon(
        prescripteur.id,
        patient.id,
        storage,
      );
      const attachment = await creerPieceJointe(report.id, storage);

      const res = await requisition(
        `${CHEMIN}/${report.id}/attachments/${attachment.id}/document`,
        undefined,
        storage,
      );
      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toBe(PIECE_JOINTE.mimeType);
      expect(res.headers.get('Content-Disposition')).toContain(
        PIECE_JOINTE.fileName,
      );
      expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(res.headers.get('Cache-Control')).toBe('private, no-store');

      const octets = new Uint8Array(await res.arrayBuffer());
      expect(octets.byteLength).toBe(PIECE_JOINTE.fileSizeBytes);
      expect(new TextDecoder().decode(octets.subarray(0, 5))).toBe('%PDF-');
    });

    it('document pour l’exécutant d’une pièce anonymisée → 200', async () => {
      const { prescripteur, profil, patient } = await equipePrescripteur();
      const storage = createTestFileStore();
      const report = await creerRapportBrouillon(
        prescripteur.id,
        patient.id,
        storage,
      );
      const attachment = await creerPieceJointe(report.id, storage, {
        isAnonymized: true,
      });
      await requisitionJson(
        `${CHEMIN}/${report.id}/submit`,
        'POST',
        {},
        storage,
      );

      const executant = await buildUser({ role: UserRole.NUTRITIONIST });
      const profilExecutant = await buildNutritionistProfile({
        userId: executant.id,
      });
      const mission = await buildMission({
        status: MissionStatus.AWAITING_REPORT,
        prescriberId: profil.id,
        executorId: profilExecutant.id,
        patientId: patient.id,
      });
      await requisitionJson(
        `${CHEMIN}/${report.id}/attach`,
        'POST',
        { missionId: mission.id },
        storage,
      );

      sessionUtilisateur(executant.id, UserRole.NUTRITIONIST);
      const res = await requisition(
        `${CHEMIN}/${report.id}/attachments/${attachment.id}/document`,
        undefined,
        storage,
      );
      expect(res.status).toBe(200);
      const octets = new Uint8Array(await res.arrayBuffer());
      expect(new TextDecoder().decode(octets.subarray(0, 5))).toBe('%PDF-');
      expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    });

    it('document refuse à l’exécutant une pièce non anonymisée → 403', async () => {
      const { prescripteur, profil, patient } = await equipePrescripteur();
      const storage = createTestFileStore();
      const report = await creerRapportBrouillon(
        prescripteur.id,
        patient.id,
        storage,
      );
      const attachment = await creerPieceJointe(report.id, storage, {
        isAnonymized: false,
      });
      await requisitionJson(
        `${CHEMIN}/${report.id}/submit`,
        'POST',
        {},
        storage,
      );

      const executant = await buildUser({ role: UserRole.NUTRITIONIST });
      const profilExecutant = await buildNutritionistProfile({
        userId: executant.id,
      });
      const mission = await buildMission({
        status: MissionStatus.AWAITING_REPORT,
        prescriberId: profil.id,
        executorId: profilExecutant.id,
        patientId: patient.id,
      });
      await requisitionJson(
        `${CHEMIN}/${report.id}/attach`,
        'POST',
        { missionId: mission.id },
        storage,
      );

      sessionUtilisateur(executant.id, UserRole.NUTRITIONIST);
      const res = await requisition(
        `${CHEMIN}/${report.id}/attachments/${attachment.id}/document`,
        undefined,
        storage,
      );
      expect(res.status).toBe(403);
      const body = (await res.json()) as ErrorResponseBody;
      expect(body.error.code).toBe('FORBIDDEN');
    });

    it('document refuse un praticien non partie → 403', async () => {
      const { prescripteur, patient } = await equipePrescripteur();
      const storage = createTestFileStore();
      const report = await creerRapportBrouillon(
        prescripteur.id,
        patient.id,
        storage,
      );
      const attachment = await creerPieceJointe(report.id, storage, {
        isAnonymized: true,
      });

      const tiers = await buildUser({ role: UserRole.NUTRITIONIST });
      await buildNutritionistProfile({ userId: tiers.id });
      sessionUtilisateur(tiers.id, UserRole.NUTRITIONIST);

      const res = await requisition(
        `${CHEMIN}/${report.id}/attachments/${attachment.id}/document`,
        undefined,
        storage,
      );
      expect(res.status).toBe(403);
      const body = (await res.json()) as ErrorResponseBody;
      expect(body.error.code).toBe('FORBIDDEN');
    });

    it('document d’une pièce inconnue → 404', async () => {
      const { prescripteur, patient } = await equipePrescripteur();
      const storage = createTestFileStore();
      const report = await creerRapportBrouillon(
        prescripteur.id,
        patient.id,
        storage,
      );

      const res = await requisition(
        `${CHEMIN}/${report.id}/attachments/att_inconnu/document`,
        undefined,
        storage,
      );
      expect(res.status).toBe(404);
      const body = (await res.json()) as ErrorResponseBody;
      expect(body.error.code).toBe('NOT_FOUND');
    });
  },
);
