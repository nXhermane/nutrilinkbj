import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import {
  BudgetTier,
  Gender,
  MissionStatus,
  MissionType,
  ReportStatus,
  UserRole,
} from '@nutrilink/database';

import { db } from '../../lib/db';
import {
  ConflictError,
  ExternalServiceError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../lib/errors';
import { FixedClock } from '../../providers/clock/fixed.provider';
import { LocalFileStore } from '../../providers/storage/local.provider';
import type { FileStore } from '../../providers/storage/storage.interface';

const tempStorageDirs: string[] = [];

function createTestFileStore(): LocalFileStore {
  const dir = mkdtempSync(path.join(tmpdir(), 'nutrilink-reports-service-'));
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
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import { buildMission } from '../../test/missions-builders';
import { buildPatient } from '../../test/patients-builders';
import { buildNutritionistProfile } from '../../test/profiles-builders';
import {
  buildReport,
  buildReportAttachment,
} from '../../test/reports-builders';
import { REPORT_AUDIT_ACTIONS } from './reports.audit';
import {
  attachReport,
  createReport,
  deleteAttachment,
  getAttachmentDocumentStream,
  getFullReport,
  getReportBrief,
  listMyReports,
  submitReport,
  updateReport,
  uploadAttachment,
} from './reports.service';
import type {
  ReportAttachmentResponse,
  ReportDraftInput,
  ReportsAuditContext,
  ReportsDependencies,
} from './reports.types';
import { REPORT_ATTACHMENT_MAX_SIZE_BYTES } from './reports.types';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const FIXE = new Date(Date.UTC(2026, 10, 5, 10, 0, 0));

const CONTEXT_ESSAI: ReportsAuditContext = {
  requestId: 'req-test',
  ipAddress: '203.0.113.20',
  userAgent: 'NutriLink-Test/1.0',
};

const deps = (): ReportsDependencies => ({
  clock: new FixedClock(FIXE),
  storage: createTestFileStore(),
});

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

async function nutritionnisteEquipe() {
  const user = await buildUser({ role: UserRole.NUTRITIONIST });
  const profile = await buildNutritionistProfile({ userId: user.id });
  return { user, profile };
}

function socleDraft(patientId: string): ReportDraftInput {
  return {
    patientId,
    patientAge: 42,
    patientGender: Gender.FEMALE,
    weightKg: 70,
    heightCm: 175,
    dietaryBudgetTier: BudgetTier.MEDIUM,
    therapeuticObjectives: 'Rééquilibrage lipidique',
    clinicalObservations: 'Habitudes alimentaires à revoir',
  };
}

const PIECE_JOINTE = {
  fileName: 'bilan.pdf',
  mimeType: 'application/pdf' as const,
  fileSizeBytes: 2048,
};

/** PDF factice et fictif : en-tête et pied réels, corps rempli de « A ». */
function buildValidPdfBytes(totalSize = 2048): Uint8Array<ArrayBuffer> {
  const header = '%PDF-1.4\n1 0 obj\n<<>>\nendobj\n';
  const footer = '\n%%EOF\n';
  const paddingSize = Math.max(0, totalSize - header.length - footer.length);
  return new TextEncoder().encode(
    `${header}${'A'.repeat(paddingSize)}${footer}`,
  );
}

/**
 * PNG 1×1 synthétique de 70 octets. file-type lit la structure des chunks :
 * la signature seule n'est pas reconnue comme un PNG valide.
 */
const VALID_PNG_BYTES = new Uint8Array(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
    'base64',
  ),
);

function makePdfFile(
  bytes: Uint8Array<ArrayBuffer> = buildValidPdfBytes(),
  fileName = PIECE_JOINTE.fileName,
): File {
  return new File([bytes], fileName, { type: PIECE_JOINTE.mimeType });
}
const indisponible = (): never => {
  throw new Error('Stockage indisponible (simulation)');
};
/** Stockage de test qui simule une panne, pour vérifier les chemins d'erreur. */
function stockageEnEchec(): FileStore {
  return {
    putFile: async () => indisponible(),
    getFileStream: async () => indisponible(),
    getFileMetadata: async () => null,
    deleteFile: async () => indisponible(),
  };
}

/** La clé de stockage n'est plus exposée dans la réponse : on la lit en BDD. */
async function cleStockagePieceJointe(attachmentId: string): Promise<string> {
  const row = await db.orm.public.ReportAttachment.where({
    id: attachmentId,
  }).first();
  if (!row) {
    throw new Error('Pièce jointe de test introuvable');
  }
  return row.storagePath;
}

async function rapportBrouillon() {
  const { user, profile } = await nutritionnisteEquipe();
  const patient = await buildPatient({ referringNutritionistId: profile.id });
  const created = await createReport(
    socleDraft(patient.id),
    user.id,
    CONTEXT_ESSAI,
  );
  return { user, profile, patient, created };
}

async function ajouterPieceJointe(
  reportId: string,
  userId: string,
  storage: LocalFileStore,
  isAnonymized = false,
  fileName = PIECE_JOINTE.fileName,
): Promise<ReportAttachmentResponse> {
  return uploadAttachment(
    reportId,
    { file: makePdfFile(buildValidPdfBytes(), fileName), isAnonymized },
    userId,
    CONTEXT_ESSAI,
    { storage },
  );
}

async function rapportAttacheAvecExecutant(isAnonymized = false) {
  const { user, profile } = await nutritionnisteEquipe();
  const patient = await buildPatient({ referringNutritionistId: profile.id });
  const created = await createReport(
    socleDraft(patient.id),
    user.id,
    CONTEXT_ESSAI,
  );
  // La pièce doit être ajoutée avant la soumission : plus aucune mutation des
  // pièces jointes n'est autorisée une fois le compte rendu soumis.
  const storage = createTestFileStore();
  const attachment = await ajouterPieceJointe(
    created.id,
    user.id,
    storage,
    isAnonymized,
  );
  await submitReport(created.id, user.id, CONTEXT_ESSAI);

  const executor = await nutritionnisteEquipe();
  const mission = await buildMission({
    status: MissionStatus.AWAITING_REPORT,
    prescriberId: profile.id,
    executorId: executor.profile.id,
    patientId: patient.id,
  });
  await attachReport(
    created.id,
    { missionId: mission.id },
    user.id,
    CONTEXT_ESSAI,
    deps(),
  );

  return {
    user,
    profile,
    patient,
    created,
    mission,
    executor,
    attachment,
    storage,
  };
}

describeDatabase('reports.service — cycle de vie (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('créer un brouillon calcule le BMI et pose le prescripteur', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const patient = await buildPatient({ referringNutritionistId: profile.id });

    const report = await createReport(
      socleDraft(patient.id),
      user.id,
      CONTEXT_ESSAI,
    );

    expect(report.status).toBe(ReportStatus.DRAFT);
    expect(report.prescriberId).toBe(profile.id);
    expect(report.patientId).toBe(patient.id);
    expect(report.bmi).toBe(22.86);

    const audit = await db.orm.public.AuditLog.where({
      action: REPORT_AUDIT_ACTIONS.CREATED,
    }).first();
    expect(audit).not.toBeNull();
  });

  it('créer pour un patient non suivu → NotFound', async () => {
    const { user } = await nutritionnisteEquipe();
    const { profile: foreign } = await nutritionnisteEquipe();
    const patient = await buildPatient({ referringNutritionistId: foreign.id });

    await expectError(
      createReport(socleDraft(patient.id), user.id, CONTEXT_ESSAI),
      NotFoundError,
    );
    const cree = await db.orm.public.ConsultationReport.where({
      patientId: patient.id,
    }).first();
    expect(cree).toBeNull();
  });

  it('éditer un brouillon met à jour le BMI', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const patient = await buildPatient({ referringNutritionistId: profile.id });
    const created = await createReport(
      socleDraft(patient.id),
      user.id,
      CONTEXT_ESSAI,
    );

    const edited = await updateReport(
      created.id,
      { ...socleDraft(patient.id), weightKg: 80, heightCm: 175 },
      user.id,
      CONTEXT_ESSAI,
    );

    expect(edited.weightKg).toBe(80);
    expect(edited.bmi).toBe(26.12);
  });

  it('la soumission passe de DRAFT à SUBMITTED, puis bloque', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const patient = await buildPatient({ referringNutritionistId: profile.id });
    const created = await createReport(
      socleDraft(patient.id),
      user.id,
      CONTEXT_ESSAI,
    );

    const submitted = await submitReport(created.id, user.id, CONTEXT_ESSAI);
    expect(submitted.status).toBe(ReportStatus.SUBMITTED);

    await expectError(
      submitReport(created.id, user.id, CONTEXT_ESSAI),
      ConflictError,
    );
    await expectError(
      updateReport(created.id, socleDraft(patient.id), user.id, CONTEXT_ESSAI),
      ConflictError,
    );
  });
});

async function rapportSoumis() {
  const { user, profile } = await nutritionnisteEquipe();
  const patient = await buildPatient({ referringNutritionistId: profile.id });
  const created = await createReport(
    socleDraft(patient.id),
    user.id,
    CONTEXT_ESSAI,
  );
  await submitReport(created.id, user.id, CONTEXT_ESSAI);
  return { user, profile, patient, created };
}

describeDatabase('reports.service — attachement à la mission', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('joindre à une mission AWAITING_REPORT verrouille et démarre la mission', async () => {
    const { user, profile, patient, created } = await rapportSoumis();
    const mission = await buildMission({
      type: MissionType.PRIVATE,
      status: MissionStatus.AWAITING_REPORT,
      prescriberId: profile.id,
      executorId: profile.id,
      patientId: patient.id,
    });

    const locked = await attachReport(
      created.id,
      { missionId: mission.id },
      user.id,
      CONTEXT_ESSAI,
      deps(),
    );
    expect(locked.status).toBe(ReportStatus.LOCKED);
    expect(locked.lockedAt).toBe(
      Temporal.Instant.from(FIXE.toISOString()).toString(),
    );

    const fraiche = await db.orm.public.Mission.where({
      id: mission.id,
    }).first();
    expect(fraiche?.status).toBe(MissionStatus.IN_PROGRESS);
    expect(fraiche?.reportId).toBe(created.id);
  });

  it('joindre à une mission OPEN garde la mission OPEN', async () => {
    const { user, profile, patient, created } = await rapportSoumis();
    const mission = await buildMission({
      type: MissionType.PUBLIC,
      status: MissionStatus.OPEN,
      prescriberId: profile.id,
      patientId: patient.id,
    });

    await attachReport(
      created.id,
      { missionId: mission.id },
      user.id,
      CONTEXT_ESSAI,
      deps(),
    );

    const fraiche = await db.orm.public.Mission.where({
      id: mission.id,
    }).first();
    expect(fraiche?.status).toBe(MissionStatus.OPEN);
    expect(fraiche?.reportId).toBe(created.id);
  });

  it('attacher un brouillon (non soumis) → Conflict, sans effet sur la mission', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const patient = await buildPatient({ referringNutritionistId: profile.id });
    const draft = await createReport(
      socleDraft(patient.id),
      user.id,
      CONTEXT_ESSAI,
    );
    const mission = await buildMission({
      status: MissionStatus.AWAITING_REPORT,
      prescriberId: profile.id,
      executorId: profile.id,
      patientId: patient.id,
    });

    await expectError(
      attachReport(
        draft.id,
        { missionId: mission.id },
        user.id,
        CONTEXT_ESSAI,
        deps(),
      ),
      ConflictError,
    );
    const fraiche = await db.orm.public.Mission.where({
      id: mission.id,
    }).first();
    expect(fraiche?.reportId).toBeNull();
    const row = await db.orm.public.ConsultationReport.where({
      id: draft.id,
    }).first();
    expect(row?.status).toBe(ReportStatus.DRAFT);
  });

  it('attacher vers une mission IN_PROGRESS → Conflict', async () => {
    const { user, patient, created, profile } = await rapportSoumis();
    const mission = await buildMission({
      status: MissionStatus.IN_PROGRESS,
      prescriberId: profile.id,
      executorId: profile.id,
      patientId: patient.id,
    });

    await expectError(
      attachReport(
        created.id,
        { missionId: mission.id },
        user.id,
        CONTEXT_ESSAI,
        deps(),
      ),
      ConflictError,
    );
  });

  it('attacher vers une mission d’un autre prescripteur → NotFound', async () => {
    const { user, created } = await rapportSoumis();
    const autre = await nutritionnisteEquipe();
    const mission = await buildMission({
      status: MissionStatus.AWAITING_REPORT,
      prescriberId: autre.profile.id,
      executorId: autre.profile.id,
    });

    await expectError(
      attachReport(
        created.id,
        { missionId: mission.id },
        user.id,
        CONTEXT_ESSAI,
        deps(),
      ),
      NotFoundError,
    );
  });

  it('un compte rendu déjà attaché ne sert pas une seconde mission', async () => {
    const { user, profile, patient, created } = await rapportSoumis();
    const missionA = await buildMission({
      status: MissionStatus.AWAITING_REPORT,
      prescriberId: profile.id,
      executorId: profile.id,
      patientId: patient.id,
    });
    await attachReport(
      created.id,
      { missionId: missionA.id },
      user.id,
      CONTEXT_ESSAI,
      deps(),
    );

    const missionB = await buildMission({
      status: MissionStatus.AWAITING_REPORT,
      prescriberId: profile.id,
      executorId: profile.id,
      patientId: patient.id,
    });

    await expectError(
      attachReport(
        created.id,
        { missionId: missionB.id },
        user.id,
        CONTEXT_ESSAI,
        deps(),
      ),
      ConflictError,
    );
  });

  it('mission ayant déjà un compte rendu refuse un second attachement', async () => {
    const { user, profile, patient } = await rapportSoumis();
    const occupant = await buildReport({
      prescriberId: profile.id,
      patientId: patient.id,
      status: ReportStatus.LOCKED,
    });
    const mission = await buildMission({
      status: MissionStatus.AWAITING_REPORT,
      prescriberId: profile.id,
      executorId: profile.id,
      patientId: patient.id,
      reportId: occupant.id,
    });

    // rapport soumis distinct, même patient
    const second = await createReport(
      socleDraft(patient.id),
      user.id,
      CONTEXT_ESSAI,
    );
    await submitReport(second.id, user.id, CONTEXT_ESSAI);

    await expectError(
      attachReport(
        second.id,
        { missionId: mission.id },
        user.id,
        CONTEXT_ESSAI,
        deps(),
      ),
      ConflictError,
    );
  });

  it('patient discordant entre rapport et mission → Conflict', async () => {
    const { user, profile, created } = await rapportSoumis();
    const autrePatient = await buildPatient({
      referringNutritionistId: profile.id,
    });
    const mission = await buildMission({
      status: MissionStatus.AWAITING_REPORT,
      prescriberId: profile.id,
      executorId: profile.id,
      patientId: autrePatient.id,
    });

    await expectError(
      attachReport(
        created.id,
        { missionId: mission.id },
        user.id,
        CONTEXT_ESSAI,
        deps(),
      ),
      ConflictError,
    );
  });
});

const instant = (offset: number) =>
  Temporal.Instant.fromEpochMilliseconds(FIXE.getTime() + offset);

describeDatabase('reports.service — lecture prescripteur et exécutant', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('getFullReport par l’auteur, refusé aux tiers', async () => {
    const { user, profile, patient, created } = await setupSoumis();
    const full = await getFullReport(created.id, user.id);
    expect(full.id).toBe(created.id);
    expect(full.prescriberId).toBe(profile.id);
    expect(full.patientId).toBe(patient.id);
    expect(full.status).toBe(ReportStatus.SUBMITTED);

    const { user: tiers } = await nutritionnisteEquipe();
    await expectError(getFullReport(created.id, tiers.id), NotFoundError);
  });

  it('getReportBrief par l’exécutant, sans patientId ni status', async () => {
    const { user, profile, patient, created } = await setupSoumis();
    const executor = await nutritionnisteEquipe();
    const mission = await buildMission({
      status: MissionStatus.AWAITING_REPORT,
      prescriberId: profile.id,
      executorId: executor.profile.id,
      patientId: patient.id,
    });
    await attachReport(
      created.id,
      { missionId: mission.id },
      user.id,
      CONTEXT_ESSAI,
      deps(),
    );

    const brief = (await getReportBrief(
      mission.id,
      executor.user.id,
    )) as Record<string, unknown>;
    expect('patientId' in brief).toBe(false);
    expect('status' in brief).toBe(false);
    expect(brief.therapeuticObjectives).toBe('Rééquilibrage lipidique');
  });

  it('getReportBrief refusé à un non-partie → NotFound', async () => {
    const { user, profile, patient, created } = await setupSoumis();
    const executor = await nutritionnisteEquipe();
    const mission = await buildMission({
      status: MissionStatus.AWAITING_REPORT,
      prescriberId: profile.id,
      executorId: executor.profile.id,
      patientId: patient.id,
    });
    await attachReport(
      created.id,
      { missionId: mission.id },
      user.id,
      CONTEXT_ESSAI,
      deps(),
    );

    const etranger = await nutritionnisteEquipe();
    await expectError(
      getReportBrief(mission.id, etranger.user.id),
      NotFoundError,
    );
  });

  it('listMyReports ne renvoie que les rapports de l’auteur', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const patient = await buildPatient({ referringNutritionistId: profile.id });
    await createReport(socleDraft(patient.id), user.id, CONTEXT_ESSAI);
    await createReport(socleDraft(patient.id), user.id, CONTEXT_ESSAI);

    const { user: autre } = await setupSoumis();
    const list = await listMyReports({}, user.id);
    expect(list.reports).toHaveLength(2);

    const listAutre = await listMyReports({}, autre.id);
    for (const item of listAutre.reports) {
      expect(item.prescriberId).not.toBe(profile.id);
    }
  });

  it('filtre par patient et statut, pagine avec le total et inclut les pièces jointes', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const patient = await buildPatient({ referringNutritionistId: profile.id });
    const autrePatient = await buildPatient({
      referringNutritionistId: profile.id,
    });
    const rapportRecent = await buildReport({
      prescriberId: profile.id,
      patientId: patient.id,
      status: ReportStatus.SUBMITTED,
      createdAt: instant(2_000),
    });
    const rapportAncien = await buildReport({
      prescriberId: profile.id,
      patientId: patient.id,
      status: ReportStatus.SUBMITTED,
      createdAt: instant(1_000),
    });
    await buildReport({
      prescriberId: profile.id,
      patientId: patient.id,
      status: ReportStatus.DRAFT,
    });
    await buildReport({
      prescriberId: profile.id,
      patientId: autrePatient.id,
      status: ReportStatus.SUBMITTED,
    });
    const pieceJointeRecente = await buildReportAttachment({
      reportId: rapportRecent.id,
      createdAt: instant(4_000),
    });
    const pieceJointeAncienne = await buildReportAttachment({
      reportId: rapportRecent.id,
      createdAt: instant(3_000),
    });

    const firstPage = await listMyReports(
      { patientId: patient.id, status: ReportStatus.SUBMITTED, limit: 1 },
      user.id,
    );

    expect(firstPage.reports.map((report) => report.id)).toEqual([
      rapportRecent.id,
    ]);
    expect(firstPage.pagination).toEqual({ limit: 1, total: 2 });
    expect(typeof firstPage.nextCursor).toBe('string');
    expect(
      firstPage.reports[0]?.attachments.map((attachment) => attachment.id),
    ).toEqual([pieceJointeAncienne.id, pieceJointeRecente.id]);

    const secondPage = await listMyReports(
      {
        patientId: patient.id,
        status: ReportStatus.SUBMITTED,
        limit: 1,
        cursor: firstPage.nextCursor as string,
      },
      user.id,
    );

    expect(secondPage.reports.map((report) => report.id)).toEqual([
      rapportAncien.id,
    ]);
    expect(secondPage.nextCursor).toBeNull();
  });

  it('refuse le filtre patient si le patient n’est pas géré par le profil', async () => {
    const { user } = await nutritionnisteEquipe();
    const autreProfil = await nutritionnisteEquipe();
    const patient = await buildPatient({
      referringNutritionistId: autreProfil.profile.id,
    });

    await expectError(
      listMyReports({ patientId: patient.id }, user.id),
      NotFoundError,
    );
  });
});

describeDatabase('reports.service — pièces jointes (brouillon)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('téléverse une pièce sur un brouillon et l’écrit dans le stockage', async () => {
    const { user, created } = await rapportBrouillon();
    const storage = createTestFileStore();

    const attachment = await ajouterPieceJointe(created.id, user.id, storage);
    const key = await cleStockagePieceJointe(attachment.id);

    expect(key).toMatch(
      new RegExp(`^reports/${created.id}/attachments/[^/]+\\.pdf$`),
    );
    const metadata = await storage.getFileMetadata(key);
    expect(metadata?.sizeBytes).toBe(PIECE_JOINTE.fileSizeBytes);
    expect(metadata?.contentType).toBe(PIECE_JOINTE.mimeType);
  });

  it('déduit le type de la pièce des octets et non de son nom', async () => {
    const { user, created } = await rapportBrouillon();
    const storage = createTestFileStore();

    const pdfSansExtension = await uploadAttachment(
      created.id,
      { file: makePdfFile(buildValidPdfBytes(), 'bilan-sans-extension') },
      user.id,
      CONTEXT_ESSAI,
      { storage },
    );

    const pngNommePdf = await uploadAttachment(
      created.id,
      {
        file: new File([VALID_PNG_BYTES], 'photo.pdf', {
          type: 'application/pdf',
        }),
      },
      user.id,
      CONTEXT_ESSAI,
      { storage },
    );

    expect(pdfSansExtension.mimeType).toBe('application/pdf');
    expect(
      (await cleStockagePieceJointe(pdfSansExtension.id)).endsWith('.pdf'),
    ).toBe(true);
    expect(pngNommePdf.mimeType).toBe('image/png');
    const keyPng = await cleStockagePieceJointe(pngNommePdf.id);
    expect(keyPng.endsWith('.png')).toBe(true);
    expect((await storage.getFileMetadata(keyPng))?.contentType).toBe(
      'image/png',
    );
  });

  it('refuse le téléversement sur un compte rendu non brouillon', async () => {
    const { user, created } = await setupSoumis();
    const storage = createTestFileStore();

    await expectError(
      uploadAttachment(
        created.id,
        { file: makePdfFile() },
        user.id,
        CONTEXT_ESSAI,
        { storage },
      ),
      ConflictError,
    );
    expect(
      await db.orm.public.ReportAttachment.where({
        reportId: created.id,
      }).first(),
    ).toBeNull();
  });

  it('refuse le téléversement sur un compte rendu inconnu', async () => {
    const { user } = await nutritionnisteEquipe();

    await expectError(
      uploadAttachment(
        'rpt_absent',
        { file: makePdfFile() },
        user.id,
        CONTEXT_ESSAI,
        { storage: createTestFileStore() },
      ),
      NotFoundError,
    );
  });

  it('enregistre la pièce téléversée et l’expose en lecture', async () => {
    const { user, created } = await rapportBrouillon();
    const storage = createTestFileStore();

    const attachment = await ajouterPieceJointe(created.id, user.id, storage);

    expect(attachment.reportId).toBe(created.id);
    expect(attachment.fileName).toBe(PIECE_JOINTE.fileName);
    expect(attachment.mimeType).toBe(PIECE_JOINTE.mimeType);
    expect(attachment.fileSizeBytes).toBe(PIECE_JOINTE.fileSizeBytes);
    expect(attachment.isAnonymized).toBe(false);
    expect(typeof attachment.createdAt).toBe('string');
    expect('storagePath' in attachment).toBe(false);

    const audit = await db.orm.public.AuditLog.where({
      action: REPORT_AUDIT_ACTIONS.ATTACHMENT_ADDED,
    }).first();
    expect(audit).not.toBeNull();

    const full = await getFullReport(created.id, user.id);
    expect(full.attachments).toHaveLength(1);
    expect(full.attachments[0]?.id).toBe(attachment.id);
  });

  it('persiste isAnonymized quand la pièce est déclarée anonymisée', async () => {
    const { user, created } = await rapportBrouillon();
    const storage = createTestFileStore();

    const attachment = await ajouterPieceJointe(
      created.id,
      user.id,
      storage,
      true,
    );

    expect(attachment.isAnonymized).toBe(true);
    const row = await db.orm.public.ReportAttachment.where({
      id: attachment.id,
    }).first();
    expect(row?.isAnonymized).toBe(true);
  });

  it('refuse un fichier dont les octets ne correspondent à aucun type autorisé', async () => {
    const { user, created } = await rapportBrouillon();
    const storage = createTestFileStore();
    const html = new TextEncoder().encode('<html><body>Faux PDF</body></html>');

    await expectError(
      uploadAttachment(
        created.id,
        {
          file: new File([html], 'bilan.pdf', { type: 'application/pdf' }),
        },
        user.id,
        CONTEXT_ESSAI,
        { storage },
      ),
      ValidationError,
    );
    expect(
      await db.orm.public.ReportAttachment.where({
        reportId: created.id,
      }).first(),
    ).toBeNull();
    expect(readdirSync(storage.rootDir)).toEqual([]);
  });

  it('traduit un échec du stockage en ExternalServiceError', async () => {
    const { user, created } = await rapportBrouillon();

    await expectError(
      uploadAttachment(
        created.id,
        { file: makePdfFile() },
        user.id,
        CONTEXT_ESSAI,
        { storage: stockageEnEchec() },
      ),
      ExternalServiceError,
    );
    expect(
      await db.orm.public.ReportAttachment.where({
        reportId: created.id,
      }).first(),
    ).toBeNull();
  });

  it('refuse un fichier vide sans l’enregistrer', async () => {
    const { user, created } = await rapportBrouillon();
    const storage = createTestFileStore();

    await expectError(
      uploadAttachment(
        created.id,
        { file: makePdfFile(new Uint8Array(0)) },
        user.id,
        CONTEXT_ESSAI,
        { storage },
      ),
      ValidationError,
    );
    expect(
      await db.orm.public.ReportAttachment.where({
        reportId: created.id,
      }).first(),
    ).toBeNull();
    expect(readdirSync(storage.rootDir)).toEqual([]);
  });

  it('refuse un fichier trop volumineux sans l’écrire dans le stockage', async () => {
    const { user, created } = await rapportBrouillon();
    const storage = createTestFileStore();
    const oversized = new Uint8Array(REPORT_ATTACHMENT_MAX_SIZE_BYTES + 1);
    oversized.set(new TextEncoder().encode('%PDF-1.4'));

    await expectError(
      uploadAttachment(
        created.id,
        { file: new File([oversized], 'geante.pdf') },
        user.id,
        CONTEXT_ESSAI,
        { storage },
      ),
      ValidationError,
    );
    expect(
      await db.orm.public.ReportAttachment.where({
        reportId: created.id,
      }).first(),
    ).toBeNull();
    expect(readdirSync(storage.rootDir)).toEqual([]);
  });

  it('supprime le fichier écrit en compensation si la transaction échoue', async () => {
    const { user, created } = await rapportBrouillon();
    const storage = createTestFileStore();
    const transactionSpy = spyOn(db, 'transaction').mockImplementationOnce(
      () => {
        throw new Error('panne simulée de la transaction');
      },
    );

    try {
      await expectError(
        uploadAttachment(
          created.id,
          { file: makePdfFile() },
          user.id,
          CONTEXT_ESSAI,
          { storage },
        ),
        Error,
      );
    } finally {
      transactionSpy.mockRestore();
    }

    expect(
      await db.orm.public.ReportAttachment.where({
        reportId: created.id,
      }).first(),
    ).toBeNull();
    expect(
      readdirSync(
        path.join(storage.rootDir, 'reports', created.id, 'attachments'),
      ),
    ).toEqual([]);
  });

  it('refuse le téléversement par un praticien qui n’est pas l’auteur', async () => {
    const { created } = await rapportBrouillon();
    const autre = await nutritionnisteEquipe();

    await expectError(
      uploadAttachment(
        created.id,
        { file: makePdfFile() },
        autre.user.id,
        CONTEXT_ESSAI,
        { storage: createTestFileStore() },
      ),
      NotFoundError,
    );
    expect(
      await db.orm.public.ReportAttachment.where({
        reportId: created.id,
      }).first(),
    ).toBeNull();
  });

  it('supprime une pièce jointe du brouillon et du stockage', async () => {
    const { user, created } = await rapportBrouillon();
    const storage = createTestFileStore();
    const attachment = await ajouterPieceJointe(created.id, user.id, storage);
    const key = await cleStockagePieceJointe(attachment.id);

    await deleteAttachment(created.id, attachment.id, user.id, CONTEXT_ESSAI, {
      storage,
    });

    expect(
      await db.orm.public.ReportAttachment.where({ id: attachment.id }).first(),
    ).toBeNull();
    expect(await storage.getFileMetadata(key)).toBeNull();

    const audit = await db.orm.public.AuditLog.where({
      action: REPORT_AUDIT_ACTIONS.ATTACHMENT_DELETED,
    }).first();
    expect(audit).not.toBeNull();
  });

  it('ne supprime pas la pièce jointe si le stockage échoue', async () => {
    const { user, created } = await rapportBrouillon();
    const storage = createTestFileStore();
    const attachment = await ajouterPieceJointe(created.id, user.id, storage);

    await expectError(
      deleteAttachment(created.id, attachment.id, user.id, CONTEXT_ESSAI, {
        storage: stockageEnEchec(),
      }),
      ExternalServiceError,
    );
    expect(
      await db.orm.public.ReportAttachment.where({ id: attachment.id }).first(),
    ).not.toBeNull();
  });

  it('refuse de supprimer une pièce jointe inconnue', async () => {
    const { user, created } = await rapportBrouillon();

    await expectError(
      deleteAttachment(created.id, 'att_inconnue', user.id, CONTEXT_ESSAI, {
        storage: createTestFileStore(),
      }),
      NotFoundError,
    );
  });

  it('refuse de supprimer une pièce jointe d’un autre compte rendu', async () => {
    const { user, profile, patient, created } = await rapportBrouillon();
    const autre = await buildReport({
      prescriberId: profile.id,
      patientId: patient.id,
    });
    const attachment = await buildReportAttachment({
      reportId: autre.id,
    });

    await expectError(
      deleteAttachment(created.id, attachment.id, user.id, CONTEXT_ESSAI, {
        storage: createTestFileStore(),
      }),
      NotFoundError,
    );
  });

  it('refuse de supprimer une pièce jointe d’un compte rendu non brouillon', async () => {
    const { user, created } = await setupSoumis();
    const attachment = await buildReportAttachment({
      reportId: created.id,
    });

    await expectError(
      deleteAttachment(created.id, attachment.id, user.id, CONTEXT_ESSAI, {
        storage: createTestFileStore(),
      }),
      ConflictError,
    );
  });

  it('sert le flux du document à l’auteur', async () => {
    const { user, created } = await rapportBrouillon();
    const storage = createTestFileStore();
    const attachment = await ajouterPieceJointe(created.id, user.id, storage);

    const result = await getAttachmentDocumentStream(
      created.id,
      attachment.id,
      user.id,
      { storage },
    );

    expect(result.filename).toBe(PIECE_JOINTE.fileName);
    expect(result.contentType).toBe(PIECE_JOINTE.mimeType);
    expect(result.sizeBytes).toBe(PIECE_JOINTE.fileSizeBytes);
    const body = new Uint8Array(
      await new Response(result.stream).arrayBuffer(),
    );
    expect(body.byteLength).toBe(PIECE_JOINTE.fileSizeBytes);
    expect(new TextDecoder().decode(body.subarray(0, 5))).toBe('%PDF-');
  });

  it('autorise l’exécutant à lire le flux d’une pièce anonymisée', async () => {
    const { created, executor, attachment, storage } =
      await rapportAttacheAvecExecutant(true);

    const result = await getAttachmentDocumentStream(
      created.id,
      attachment.id,
      executor.user.id,
      { storage },
    );

    expect(result.filename).toBe(PIECE_JOINTE.fileName);
    const body = await new Response(result.stream).arrayBuffer();
    expect(body.byteLength).toBe(PIECE_JOINTE.fileSizeBytes);
  });

  it('refuse à l’exécutant une pièce non anonymisée', async () => {
    const { created, executor, attachment, storage } =
      await rapportAttacheAvecExecutant();

    await expectError(
      getAttachmentDocumentStream(created.id, attachment.id, executor.user.id, {
        storage,
      }),
      ForbiddenError,
    );
  });

  it('refuse la lecture du flux à un praticien non partie', async () => {
    const { user, created } = await rapportBrouillon();
    const tiers = await nutritionnisteEquipe();
    const storage = createTestFileStore();
    const attachment = await ajouterPieceJointe(
      created.id,
      user.id,
      storage,
      true,
    );

    await expectError(
      getAttachmentDocumentStream(created.id, attachment.id, tiers.user.id, {
        storage,
      }),
      ForbiddenError,
    );
  });

  it('renvoie NotFound pour un compte rendu, une pièce ou un fichier inconnu', async () => {
    const { user, created } = await rapportBrouillon();
    const storage = createTestFileStore();
    const attachment = await buildReportAttachment({
      reportId: created.id,
    });

    await expectError(
      getAttachmentDocumentStream('rpt_absent', attachment.id, user.id, {
        storage,
      }),
      NotFoundError,
    );
    await expectError(
      getAttachmentDocumentStream(created.id, 'att_absente', user.id, {
        storage,
      }),
      NotFoundError,
    );
    // La ligne DB existe mais aucun fichier n'a été écrit dans le stockage.
    await expectError(
      getAttachmentDocumentStream(created.id, attachment.id, user.id, {
        storage,
      }),
      NotFoundError,
    );
  });

  it('ne sert à l’exécutant que les pièces anonymisées dans le brief', async () => {
    const { created, mission, executor } = await rapportAttacheAvecExecutant();
    const anonyme = await buildReportAttachment({
      reportId: created.id,
      isAnonymized: true,
    });
    const identifiable = await buildReportAttachment({
      reportId: created.id,
      isAnonymized: false,
    });

    const brief = await getReportBrief(mission.id, executor.user.id);

    expect(brief.attachments.map((att) => att.id)).toEqual([anonyme.id]);
    expect(brief.attachments.some((att) => att.id === identifiable.id)).toBe(
      false,
    );
  });
});

async function setupSoumis() {
  const { user, profile } = await nutritionnisteEquipe();
  const patient = await buildPatient({ referringNutritionistId: profile.id });
  const created = await createReport(
    socleDraft(patient.id),
    user.id,
    CONTEXT_ESSAI,
  );
  await submitReport(created.id, user.id, CONTEXT_ESSAI);
  return { user, profile, patient, created };
}
