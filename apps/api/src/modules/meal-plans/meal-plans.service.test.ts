import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import {
  MissionStatus,
  MissionType,
  NotificationType,
  PlanStatus,
  PlanVersionStatus,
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
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import {
  buildMealPlan,
  buildMealPlanVersion,
} from '../../test/meal-plans-builders';
import { buildMission } from '../../test/missions-builders';
import { buildPatient } from '../../test/patients-builders';
import { buildNutritionistProfile } from '../../test/profiles-builders';
import { generatePlanHmac, verifyPlanHmac } from '../../utils/plan-hmac';
import { MEAL_PLAN_AUDIT_ACTIONS } from './meal-plans.audit';
import type { MealPlanPdfProcessor } from './meal-plans.pdf';
import {
  getMealPlanById,
  getMealPlanByMission,
  getMealPlanDocumentStream,
  listMealPlans,
  rejectMealPlan,
  revokeMealPlan,
  uploadMealPlan,
  validateMealPlan,
  verifyPublicPlan,
} from './meal-plans.service';
import type {
  MealPlansAuditContext,
  MealPlansDependencies,
} from './meal-plans.service';
import { MAX_FILE_SIZE_BYTES } from './meal-plans.types';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const JOUR_MS = 24 * 60 * 60 * 1000;
const FIXE_MS = Date.UTC(2026, 10, 5, 10, 0, 0);
const FIXE = new Date(FIXE_MS);
const inst = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms);

const CONTEXT_ESSAI: MealPlansAuditContext = {
  requestId: 'req-test',
  ipAddress: '203.0.113.20',
  userAgent: 'NutriLink-Test/1.0',
};

const tempStorageDirs: string[] = [];

function createTestFileStore(): LocalFileStore {
  const dir = mkdtempSync(path.join(tmpdir(), 'nutrilink-meal-plans-service-'));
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
  fileName = 'plan.pdf',
): File {
  return new File([bytes], fileName, { type: 'application/pdf' });
}

function deps(
  storage: LocalFileStore | FileStore = createTestFileStore(),
  clock = new FixedClock(FIXE),
  pdfProcessor?: MealPlanPdfProcessor,
): MealPlansDependencies {
  return { storage, clock, pdfProcessor };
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

async function nutritionnisteEquipe() {
  const user = await buildUser({ role: UserRole.NUTRITIONIST });
  const profile = await buildNutritionistProfile({ userId: user.id });
  return { user, profile };
}

async function missionPubliqueEnCours(pickupDateMs = FIXE_MS + 3 * JOUR_MS) {
  const prescripteur = await nutritionnisteEquipe();
  const executant = await nutritionnisteEquipe();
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
  const prescripteur = await nutritionnisteEquipe();
  const mission = await buildMission({
    type: MissionType.PRIVATE,
    status: MissionStatus.IN_PROGRESS,
    prescriberId: prescripteur.profile.id,
    executorId: prescripteur.profile.id,
    pickupDate: inst(FIXE_MS + 3 * JOUR_MS),
  });
  return { mission, prescripteur };
}

async function missionPubliqueAvecPlan(
  pickupDateMs: number,
  options: {
    missionStatus?: MissionStatus;
    planStatus?: PlanStatus;
    versionStatus?: PlanVersionStatus;
    watermarkedFilePath?: string | null;
  } = {},
) {
  const prescripteur = await nutritionnisteEquipe();
  const executant = await nutritionnisteEquipe();
  const mission = await buildMission({
    type: MissionType.PUBLIC,
    status: options.missionStatus ?? MissionStatus.PLAN_SUBMITTED,
    prescriberId: prescripteur.profile.id,
    executorId: executant.profile.id,
    pickupDate: inst(pickupDateMs),
  });
  const plan = await buildMealPlan({
    missionId: mission.id,
    status: options.planStatus ?? PlanStatus.UPLOADED,
    activeVersionNumber: 1,
  });
  const version = await buildMealPlanVersion({
    mealPlanId: plan.id,
    version: 1,
    status: options.versionStatus ?? PlanVersionStatus.WATERMARKED,
    uploadedById: executant.user.id,
    ...(options.watermarkedFilePath === undefined
      ? {}
      : { watermarkedFilePath: options.watermarkedFilePath }),
  });
  return { mission, plan, version, prescripteur, executant };
}

async function signerPlan(
  plan: { id: string; planNumber: string; missionId: string },
  mission: { id: string; withdrawalCode: string },
  secret?: string,
): Promise<string> {
  const signature = generatePlanHmac(
    {
      planNumber: plan.planNumber,
      missionId: mission.id,
      withdrawalCode: mission.withdrawalCode,
    },
    secret,
  );

  await db.orm.public.MealPlan.where({ id: plan.id }).update({
    qrHmacSignature: signature,
  });

  return signature;
}

async function deposer(
  missionId: string,
  userId: string,
  storage: LocalFileStore,
  options: {
    bytes?: Uint8Array<ArrayBuffer>;
    clock?: FixedClock;
    pdfProcessor?: MealPlanPdfProcessor;
  } = {},
) {
  const clock = options.clock ?? new FixedClock(FIXE);
  const currentDeps = deps(storage, clock, options.pdfProcessor);
  const bytes = options.bytes ?? buildValidPdfBytes(2048);

  const plan = await uploadMealPlan(
    missionId,
    makePdfFile(bytes),
    userId,
    CONTEXT_ESSAI,
    currentDeps,
  );

  return { plan, bytes };
}

function storeEnEchec(): FileStore {
  return {
    async putFile() {
      throw new Error('S3 indisponible: bucket-secret.example.com');
    },
    async getFileStream() {
      throw new Error('S3 indisponible: bucket-secret.example.com');
    },
    async getFileMetadata() {
      return null;
    },
    async deleteFile() {},
  };
}

async function missionFraiche(id: string) {
  return db.orm.public.Mission.where({ id }).first();
}

async function planFrais(id: string) {
  return db.orm.public.MealPlan.where({ id }).first();
}

async function versionFraiche(mealPlanId: string, version: number) {
  return db.orm.public.MealPlanVersion.where({
    mealPlanId,
    version,
  }).first();
}

async function auditDe(action: string, resourceId: string) {
  return db.orm.public.AuditLog.where({ action, resourceId }).first();
}

async function notificationsDe(type: NotificationType) {
  return db.orm.public.Notification.where({ type }).all();
}

describeDatabase('meal-plans.service — dépôt direct (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('dépose un PDF valide en V1, le stocke en local et soumet la mission', async () => {
    const { mission, executant } = await missionPubliqueEnCours();
    const storage = createTestFileStore();

    const { plan, bytes } = await deposer(
      mission.id,
      executant.user.id,
      storage,
    );
    const expectedSha = createHash('sha256').update(bytes).digest('hex');

    expect(plan.status).toBe(PlanStatus.UPLOADED);
    expect(plan.activeVersionNumber).toBe(1);
    expect(plan.planNumber).toMatch(/^PLN-\d{4}-[2345789]{5}$/);
    expect(plan.qrHmacSignature).toMatch(/^[0-9a-f]{64}$/);
    expect(plan.versions).toHaveLength(1);

    const version = plan.versions[0];
    expect(version?.version).toBe(1);
    expect(version?.status).toBe(PlanVersionStatus.WATERMARKED);
    expect(version?.hasWatermarkedDocument).toBe(false);
    expect(version?.sha256Checksum).toBe(expectedSha);
    expect(version?.fileSizeBytes).toBe(bytes.byteLength);
    expect(version?.uploadedAt).toBe(inst(FIXE_MS).toString());
    expect(version?.approvedAt).toBeNull();

    const dbVersion = await versionFraiche(plan.id, 1);
    expect(dbVersion?.rawFilePath).toMatch(
      new RegExp(`^meal-plans/${mission.id}/v1/raw_[^/]+\\.pdf$`),
    );
    expect(dbVersion?.watermarkedFilePath).toBeNull();
    expect(
      await storage.getFileMetadata(dbVersion!.rawFilePath),
    ).not.toBeNull();

    expect((await missionFraiche(mission.id))?.status).toBe(
      MissionStatus.PLAN_SUBMITTED,
    );

    const audit = await auditDe(MEAL_PLAN_AUDIT_ACTIONS.UPLOADED, version!.id);
    const metadata = audit?.metadata as {
      version?: number;
      isAutoValidated?: boolean;
      planNumber?: string;
    };
    expect(audit?.userId).toBe(executant.user.id);
    expect(metadata.version).toBe(1);
    expect(metadata.isAutoValidated).toBe(false);
    expect(metadata.planNumber).toBe(plan.planNumber);
  });

  it('stocke un fichier filigrané distinct quand un processeur PDF complet est branché', async () => {
    const { mission, executant } = await missionPubliqueEnCours();
    const storage = createTestFileStore();
    const watermarkedBytes = buildValidPdfBytes(3072);
    const watermarkedSha = createHash('sha256')
      .update(watermarkedBytes)
      .digest('hex');

    const customProcessor: MealPlanPdfProcessor = {
      async process(rawBytes) {
        return {
          rawBytes,
          rawSha256Hex: createHash('sha256').update(rawBytes).digest('hex'),
          rawSizeBytes: rawBytes.byteLength,
          watermarkedBytes,
          watermarkedSha256Hex: watermarkedSha,
          watermarkedSizeBytes: watermarkedBytes.byteLength,
          isWatermarked: true,
        };
      },
    };

    const { plan } = await deposer(mission.id, executant.user.id, storage, {
      pdfProcessor: customProcessor,
    });

    expect(plan.versions[0]?.hasWatermarkedDocument).toBe(true);
    expect(plan.versions[0]?.sha256Checksum).toBe(watermarkedSha);
    expect(plan.versions[0]?.fileSizeBytes).toBe(3072);

    const dbVersion = await versionFraiche(plan.id, 1);
    expect(dbVersion?.watermarkedFilePath).toMatch(
      new RegExp(`^meal-plans/${mission.id}/v1/watermarked_[^/]+\\.pdf$`),
    );
    expect(
      await storage.getFileMetadata(dbVersion!.watermarkedFilePath!),
    ).not.toBeNull();
  });

  it('signe le QR code avec un HMAC vérifiable', async () => {
    const { mission, executant } = await missionPubliqueEnCours();
    const { plan } = await deposer(
      mission.id,
      executant.user.id,
      createTestFileStore(),
    );

    expect(
      verifyPlanHmac(
        {
          planNumber: plan.planNumber,
          missionId: mission.id,
          withdrawalCode: mission.withdrawalCode,
        },
        plan.qrHmacSignature,
      ),
    ).toBe(true);
  });

  it('refuse un second dépôt après soumission', async () => {
    const { mission, executant } = await missionPubliqueEnCours();
    const storage = createTestFileStore();
    await deposer(mission.id, executant.user.id, storage);

    await expectError(
      uploadMealPlan(
        mission.id,
        makePdfFile(),
        executant.user.id,
        CONTEXT_ESSAI,
        deps(storage),
      ),
      ConflictError,
    );
  });

  it('refuse un acteur qui n’est pas partie prenante', async () => {
    const { mission } = await missionPubliqueEnCours();
    const tiers = await nutritionnisteEquipe();

    await expectError(
      uploadMealPlan(
        mission.id,
        makePdfFile(),
        tiers.user.id,
        CONTEXT_ESSAI,
        deps(),
      ),
      ForbiddenError,
    );
  });

  it('refuse une mission qui n’est pas en cours', async () => {
    const { mission, executant } = await missionPubliqueEnCours();
    await db.orm.public.Mission.where({ id: mission.id }).update({
      status: MissionStatus.PLAN_SUBMITTED,
    });

    await expectError(
      uploadMealPlan(
        mission.id,
        makePdfFile(),
        executant.user.id,
        CONTEXT_ESSAI,
        deps(),
      ),
      ConflictError,
    );
  });

  it('refuse une mission inconnue', async () => {
    const { executant } = await missionPubliqueEnCours();

    await expectError(
      uploadMealPlan(
        'mtn_absent',
        makePdfFile(),
        executant.user.id,
        CONTEXT_ESSAI,
        deps(),
      ),
      NotFoundError,
    );
  });

  it('refuse un fichier vide, trop petit ou trop volumineux', async () => {
    const { mission, executant } = await missionPubliqueEnCours();

    await expectError(
      uploadMealPlan(
        mission.id,
        makePdfFile(new Uint8Array(0)),
        executant.user.id,
        CONTEXT_ESSAI,
        deps(),
      ),
      ValidationError,
    );

    await expectError(
      uploadMealPlan(
        mission.id,
        makePdfFile(buildValidPdfBytes(512)),
        executant.user.id,
        CONTEXT_ESSAI,
        deps(),
      ),
      ValidationError,
    );

    const oversized = new Uint8Array(MAX_FILE_SIZE_BYTES + 1);
    await expectError(
      uploadMealPlan(
        mission.id,
        makePdfFile(oversized),
        executant.user.id,
        CONTEXT_ESSAI,
        deps(),
      ),
      ValidationError,
    );

    expect(
      await db.orm.public.MealPlan.where({ missionId: mission.id }).first(),
    ).toBeNull();
  });

  it('traduit un échec du stockage en ExternalServiceError sans fuiter les détails internes', async () => {
    const { mission, executant } = await missionPubliqueEnCours();

    const err = await expectError(
      uploadMealPlan(
        mission.id,
        makePdfFile(),
        executant.user.id,
        CONTEXT_ESSAI,
        deps(storeEnEchec()),
      ),
      ExternalServiceError,
    );

    expect(err.details).toBeUndefined();
    expect((await missionFraiche(mission.id))?.status).toBe(
      MissionStatus.IN_PROGRESS,
    );
  });

  it('refuse un compte non nutritionniste ou sans profil', async () => {
    const { mission } = await missionPubliqueEnCours();
    const pharmacie = await buildUser({ role: UserRole.PHARMACY });
    const sansProfil = await buildUser({ role: UserRole.NUTRITIONIST });

    await expectError(
      uploadMealPlan(
        mission.id,
        makePdfFile(),
        pharmacie.id,
        CONTEXT_ESSAI,
        deps(),
      ),
      ForbiddenError,
    );
    await expectError(
      uploadMealPlan(
        mission.id,
        makePdfFile(),
        sansProfil.id,
        CONTEXT_ESSAI,
        deps(),
      ),
      ForbiddenError,
    );
  });
});

describeDatabase(
  'meal-plans.service — validation publique (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('valide un plan dont la date de retrait est future', async () => {
      const { mission, plan, prescripteur } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
      );
      await db.orm.public.NutritionistProfile.where({
        id: prescripteur.profile.id,
      }).update({ totalExecutedMissions: 5 });

      const validated = await validateMealPlan(
        plan.id,
        prescripteur.user.id,
        CONTEXT_ESSAI,
        deps(),
      );

      expect(validated.status).toBe(PlanStatus.VALIDATED);
      expect(validated.availableAt).toBeNull();
      expect(validated.activeVersion?.status).toBe(PlanVersionStatus.ACCEPTED);
      expect(validated.activeVersion?.approvedAt).toBe(
        inst(FIXE_MS).toString(),
      );
      const profile = await db.orm.public.NutritionistProfile.where({
        id: prescripteur.profile.id,
      }).first();
      expect(profile?.totalExecutedMissions).toBe(6);

      expect((await missionFraiche(mission.id))?.status).toBe(
        MissionStatus.PLAN_VALIDATED,
      );

      const version = await versionFraiche(plan.id, 1);
      expect(version?.status).toBe(PlanVersionStatus.ACCEPTED);
      expect(version?.approvedAt?.toString()).toBe(inst(FIXE_MS).toString());

      const audit = await auditDe(MEAL_PLAN_AUDIT_ACTIONS.VALIDATED, plan.id);
      expect(audit?.userId).toBe(prescripteur.user.id);
      const metadata = audit?.metadata as
        | { availableAt?: string | null }
        | undefined;
      expect(metadata?.availableAt).toBeNull();
    });

    it('rend le plan disponible immédiatement si la date de retrait est passée', async () => {
      const { mission, plan, prescripteur } = await missionPubliqueAvecPlan(
        FIXE_MS - JOUR_MS,
      );

      const validated = await validateMealPlan(
        plan.id,
        prescripteur.user.id,
        CONTEXT_ESSAI,
        deps(),
      );

      expect(validated.status).toBe(PlanStatus.AVAILABLE);
      expect(validated.availableAt).toBe(inst(FIXE_MS).toString());
      expect(validated.activeVersion?.status).toBe(PlanVersionStatus.ACCEPTED);

      expect((await missionFraiche(mission.id))?.status).toBe(
        MissionStatus.AVAILABLE_IN_PHARMACY,
      );

      const audit = await auditDe(MEAL_PLAN_AUDIT_ACTIONS.VALIDATED, plan.id);
      const metadata = audit?.metadata as
        | { availableAt?: string | null }
        | undefined;
      expect(metadata?.availableAt).toBe(inst(FIXE_MS).toString());
    });

    it('refuse une double validation', async () => {
      const { plan, prescripteur } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
      );
      await validateMealPlan(
        plan.id,
        prescripteur.user.id,
        CONTEXT_ESSAI,
        deps(),
      );

      await expectError(
        validateMealPlan(plan.id, prescripteur.user.id, CONTEXT_ESSAI, deps()),
        ConflictError,
      );

      const profile = await db.orm.public.NutritionistProfile.where({
        id: prescripteur.profile.id,
      }).first();
      expect(profile?.totalExecutedMissions).toBe(1);
    });

    it('refuse la validation par l’exécutant ou un tiers', async () => {
      const { plan, executant } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
      );
      const tiers = await nutritionnisteEquipe();

      await expectError(
        validateMealPlan(plan.id, executant.user.id, CONTEXT_ESSAI, deps()),
        NotFoundError,
      );
      await expectError(
        validateMealPlan(plan.id, tiers.user.id, CONTEXT_ESSAI, deps()),
        NotFoundError,
      );
    });

    it('refuse la validation d’un plan de mission privée', async () => {
      const { mission, prescripteur } = await missionPriveeEnCours();
      const plan = await buildMealPlan({
        missionId: mission.id,
        status: PlanStatus.VALIDATED,
      });
      await buildMealPlanVersion({
        mealPlanId: plan.id,
        version: 1,
        status: PlanVersionStatus.ACCEPTED,
      });

      await expectError(
        validateMealPlan(plan.id, prescripteur.user.id, CONTEXT_ESSAI, deps()),
        ConflictError,
      );
    });

    it('refuse la validation d’un plan révoqué', async () => {
      const { plan, prescripteur } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
        { planStatus: PlanStatus.REVOKED },
      );

      await expectError(
        validateMealPlan(plan.id, prescripteur.user.id, CONTEXT_ESSAI, deps()),
        ConflictError,
      );
    });

    it('refuse un plan inconnu', async () => {
      const { prescripteur } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
      );

      await expectError(
        validateMealPlan(
          'mpl_absent',
          prescripteur.user.id,
          CONTEXT_ESSAI,
          deps(),
        ),
        NotFoundError,
      );
    });
  },
);

describeDatabase(
  'meal-plans.service — rejet et réitération (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('rejette la version active et remet la mission en cours', async () => {
      const { mission, plan, prescripteur } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
      );

      const rejected = await rejectMealPlan(
        plan.id,
        { reason: 'Plan incomplet' },
        prescripteur.user.id,
        CONTEXT_ESSAI,
      );

      expect(rejected.versions[0]?.status).toBe(PlanVersionStatus.REJECTED);
      expect(rejected.versions[0]?.rejectionReason).toBe('Plan incomplet');

      expect((await missionFraiche(mission.id))?.status).toBe(
        MissionStatus.IN_PROGRESS,
      );

      // Le rejet ne change pas le statut du plan lui-même (comportement actuel).
      expect((await planFrais(plan.id))?.status).toBe(PlanStatus.UPLOADED);

      const audit = await auditDe(MEAL_PLAN_AUDIT_ACTIONS.REJECTED, plan.id);
      const metadata = audit?.metadata as {
        reason?: string;
        version?: number;
      };
      expect(audit?.userId).toBe(prescripteur.user.id);
      expect(metadata.reason).toBe('Plan incomplet');
      expect(metadata.version).toBe(1);
    });

    it('permet un dépôt V2 puis une validation V2', async () => {
      const { mission, prescripteur, executant } =
        await missionPubliqueEnCours();
      const storage = createTestFileStore();

      const v1 = await deposer(mission.id, executant.user.id, storage);
      await rejectMealPlan(
        v1.plan.id,
        { reason: 'Plan incomplet' },
        prescripteur.user.id,
        CONTEXT_ESSAI,
      );

      const v2 = await deposer(mission.id, executant.user.id, storage);

      expect(v2.plan.activeVersionNumber).toBe(2);
      expect(v2.plan.versions.map((version) => version.version)).toEqual([
        2, 1,
      ]);
      expect(v2.plan.versions[0]?.status).toBe(PlanVersionStatus.WATERMARKED);
      expect(v2.plan.versions[1]?.status).toBe(PlanVersionStatus.REJECTED);
      expect((await missionFraiche(mission.id))?.status).toBe(
        MissionStatus.PLAN_SUBMITTED,
      );

      const validated = await validateMealPlan(
        v2.plan.id,
        prescripteur.user.id,
        CONTEXT_ESSAI,
        deps(),
      );

      const version2 = validated.versions.find(
        (version) => version.version === 2,
      );
      const version1 = validated.versions.find(
        (version) => version.version === 1,
      );
      expect(version2?.status).toBe(PlanVersionStatus.ACCEPTED);
      expect(version1?.status).toBe(PlanVersionStatus.REJECTED);
      expect((await missionFraiche(mission.id))?.status).toBe(
        MissionStatus.PLAN_VALIDATED,
      );
    });

    it('refuse le rejet d’une mission privée', async () => {
      const { mission, prescripteur } = await missionPriveeEnCours();
      const plan = await buildMealPlan({
        missionId: mission.id,
        status: PlanStatus.VALIDATED,
      });
      await buildMealPlanVersion({
        mealPlanId: plan.id,
        version: 1,
        status: PlanVersionStatus.ACCEPTED,
      });

      await expectError(
        rejectMealPlan(
          plan.id,
          { reason: 'Plan incomplet' },
          prescripteur.user.id,
          CONTEXT_ESSAI,
        ),
        ConflictError,
      );
    });

    it('refuse le rejet par l’exécutant ou un tiers', async () => {
      const { plan, executant } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
      );
      const tiers = await nutritionnisteEquipe();

      await expectError(
        rejectMealPlan(
          plan.id,
          { reason: 'Plan incomplet' },
          executant.user.id,
          CONTEXT_ESSAI,
        ),
        NotFoundError,
      );
      await expectError(
        rejectMealPlan(
          plan.id,
          { reason: 'Plan incomplet' },
          tiers.user.id,
          CONTEXT_ESSAI,
        ),
        NotFoundError,
      );
    });

    it('refuse un plan inconnu', async () => {
      const { prescripteur } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
      );

      await expectError(
        rejectMealPlan(
          'mpl_absent',
          { reason: 'Plan incomplet' },
          prescripteur.user.id,
          CONTEXT_ESSAI,
        ),
        NotFoundError,
      );
    });

    it('refuse le rejet quand la mission n’a pas de plan soumis', async () => {
      const { plan, prescripteur } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
        { missionStatus: MissionStatus.IN_PROGRESS },
      );

      await expectError(
        rejectMealPlan(
          plan.id,
          { reason: 'Plan incomplet' },
          prescripteur.user.id,
          CONTEXT_ESSAI,
        ),
        ConflictError,
      );
    });

    it('refuse le rejet d’un plan révoqué', async () => {
      const { plan, prescripteur } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
        { planStatus: PlanStatus.REVOKED },
      );

      await expectError(
        rejectMealPlan(
          plan.id,
          { reason: 'Plan incomplet' },
          prescripteur.user.id,
          CONTEXT_ESSAI,
        ),
        ConflictError,
      );
    });
  },
);

describeDatabase(
  'meal-plans.service — mission privée auto-validée (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('auto-valide le dépôt du prescripteur d’une mission privée', async () => {
      const { mission, prescripteur } = await missionPriveeEnCours();
      const storage = createTestFileStore();

      const { plan } = await deposer(mission.id, prescripteur.user.id, storage);

      expect(plan.status).toBe(PlanStatus.VALIDATED);
      expect(plan.availableAt).toBe(inst(FIXE_MS).toString());
      expect(plan.activeVersion?.status).toBe(PlanVersionStatus.ACCEPTED);
      expect(plan.activeVersion?.approvedAt).toBe(inst(FIXE_MS).toString());

      expect((await missionFraiche(mission.id))?.status).toBe(
        MissionStatus.AVAILABLE_IN_PHARMACY,
      );

      const audit = await auditDe(
        MEAL_PLAN_AUDIT_ACTIONS.UPLOADED,
        plan.versions[0]?.id ?? '',
      );
      const metadata = audit?.metadata as
        | { isAutoValidated?: boolean }
        | undefined;
      expect(metadata?.isAutoValidated).toBe(true);
    });

    it('refuse ensuite une validation explicite', async () => {
      const { mission, prescripteur } = await missionPriveeEnCours();
      const { plan } = await deposer(
        mission.id,
        prescripteur.user.id,
        createTestFileStore(),
      );

      await expectError(
        validateMealPlan(plan.id, prescripteur.user.id, CONTEXT_ESSAI, deps()),
        ConflictError,
      );
    });

    it('refuse le dépôt par un non-prescripteur', async () => {
      const { mission } = await missionPriveeEnCours();
      const tiers = await nutritionnisteEquipe();

      await expectError(
        uploadMealPlan(
          mission.id,
          makePdfFile(),
          tiers.user.id,
          CONTEXT_ESSAI,
          deps(),
        ),
        ForbiddenError,
      );
    });

    it('produit un numéro et une signature HMAC exploitables', async () => {
      const { mission, prescripteur } = await missionPriveeEnCours();
      const { plan } = await deposer(
        mission.id,
        prescripteur.user.id,
        createTestFileStore(),
      );

      expect(plan.planNumber).toMatch(/^PLN-\d{4}-[2345789]{5}$/);
      expect(
        verifyPlanHmac(
          {
            planNumber: plan.planNumber,
            missionId: mission.id,
            withdrawalCode: mission.withdrawalCode,
          },
          plan.qrHmacSignature,
        ),
      ).toBe(true);
    });
  },
);

describeDatabase('meal-plans.service — lecture (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('sert le plan et ses versions au prescripteur', async () => {
    const { mission, plan, prescripteur } = await missionPubliqueAvecPlan(
      FIXE_MS + 3 * JOUR_MS,
    );
    await buildMealPlanVersion({ mealPlanId: plan.id, version: 2 });
    await db.orm.public.MealPlan.where({ id: plan.id }).update({
      activeVersionNumber: 2,
    });

    const result = await getMealPlanByMission(mission.id, prescripteur.user.id);

    expect(result.id).toBe(plan.id);
    expect(result.activeVersionNumber).toBe(2);
    expect(result.versions.map((version) => version.version)).toEqual([2, 1]);
    expect(result.activeVersion?.version).toBe(2);
  });

  it('sert le plan à l’exécutant', async () => {
    const { mission, plan, executant } = await missionPubliqueAvecPlan(
      FIXE_MS + 3 * JOUR_MS,
    );

    const result = await getMealPlanByMission(mission.id, executant.user.id);

    expect(result.id).toBe(plan.id);
  });

  it('refuse la lecture à un tiers', async () => {
    const { mission } = await missionPubliqueAvecPlan(FIXE_MS + 3 * JOUR_MS);
    const tiers = await nutritionnisteEquipe();

    await expectError(
      getMealPlanByMission(mission.id, tiers.user.id),
      ForbiddenError,
    );
  });

  it('renvoie NotFound pour une mission sans plan', async () => {
    const { mission, executant } = await missionPubliqueEnCours();

    await expectError(
      getMealPlanByMission(mission.id, executant.user.id),
      NotFoundError,
    );
  });

  it('renvoie NotFound pour un plan inconnu', async () => {
    const { prescripteur } = await missionPubliqueAvecPlan(
      FIXE_MS + 3 * JOUR_MS,
    );

    await expectError(
      getMealPlanById('mpl_absent', prescripteur.user.id),
      NotFoundError,
    );
  });

  it('refuse getMealPlanById à un tiers', async () => {
    const { plan } = await missionPubliqueAvecPlan(FIXE_MS + 3 * JOUR_MS);
    const tiers = await nutritionnisteEquipe();

    await expectError(getMealPlanById(plan.id, tiers.user.id), ForbiddenError);
  });
});

describeDatabase(
  'meal-plans.service — téléchargement direct (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('streame le document PDF pour le prescripteur et l’audite', async () => {
      const { plan, version, prescripteur } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
      );
      const storage = createTestFileStore();
      const pdfBytes = buildValidPdfBytes(2048);
      const key = version.watermarkedFilePath ?? version.rawFilePath;
      await storage.putFile({
        key,
        body: pdfBytes,
        contentType: 'application/pdf',
      });

      const result = await getMealPlanDocumentStream(
        plan.id,
        { userId: prescripteur.user.id, role: UserRole.NUTRITIONIST },
        CONTEXT_ESSAI,
        deps(storage),
      );

      expect(result.version).toBe(1);
      expect(result.contentType).toBe('application/pdf');
      expect(result.sizeBytes).toBe(pdfBytes.byteLength);
      expect(
        new Uint8Array(await new Response(result.stream).arrayBuffer()),
      ).toEqual(pdfBytes);

      const audit = await auditDe(
        MEAL_PLAN_AUDIT_ACTIONS.DOCUMENT_DOWNLOADED,
        plan.id,
      );
      expect(audit?.userId).toBe(prescripteur.user.id);
      const metadata = audit?.metadata as { storagePath?: string } | undefined;
      expect(metadata?.storagePath).toBe(key);
    });

    it('autorise l’exécutant à télécharger', async () => {
      const { plan, version, executant } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
      );
      const storage = createTestFileStore();
      await storage.putFile({
        key: version.watermarkedFilePath ?? version.rawFilePath,
        body: buildValidPdfBytes(2048),
        contentType: 'application/pdf',
      });

      const result = await getMealPlanDocumentStream(
        plan.id,
        { userId: executant.user.id, role: UserRole.NUTRITIONIST },
        CONTEXT_ESSAI,
        deps(storage),
      );

      expect(result.version).toBe(1);
    });

    it('refuse le téléchargement d’un plan révoqué à un nutritionniste', async () => {
      const { plan, version, prescripteur } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
        { planStatus: PlanStatus.REVOKED },
      );
      const storage = createTestFileStore();
      await storage.putFile({
        key: version.watermarkedFilePath ?? version.rawFilePath,
        body: buildValidPdfBytes(2048),
        contentType: 'application/pdf',
      });

      await expectError(
        getMealPlanDocumentStream(
          plan.id,
          { userId: prescripteur.user.id, role: UserRole.NUTRITIONIST },
          CONTEXT_ESSAI,
          deps(storage),
        ),
        ForbiddenError,
      );

      const admin = await buildUser({ role: UserRole.ADMIN });
      const adminStream = await getMealPlanDocumentStream(
        plan.id,
        { userId: admin.id, role: UserRole.ADMIN },
        CONTEXT_ESSAI,
        deps(storage),
      );
      expect(adminStream.version).toBe(1);
    });

    it('refuse le téléchargement à un tiers sans audit', async () => {
      const { plan } = await missionPubliqueAvecPlan(FIXE_MS + 3 * JOUR_MS);
      const tiers = await nutritionnisteEquipe();

      await expectError(
        getMealPlanDocumentStream(
          plan.id,
          { userId: tiers.user.id, role: UserRole.NUTRITIONIST },
          CONTEXT_ESSAI,
          deps(),
        ),
        ForbiddenError,
      );

      expect(
        await db.orm.public.AuditLog.where({
          action: MEAL_PLAN_AUDIT_ACTIONS.DOCUMENT_DOWNLOADED,
        }).first(),
      ).toBeNull();
    });

    it('renvoie NotFound pour un plan inconnu', async () => {
      const { prescripteur } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
      );

      await expectError(
        getMealPlanDocumentStream(
          'mpl_absent',
          { userId: prescripteur.user.id, role: UserRole.NUTRITIONIST },
          CONTEXT_ESSAI,
          deps(),
        ),
        NotFoundError,
      );
    });

    it('renvoie NotFound pour une version inconnue', async () => {
      const { plan, prescripteur } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
      );

      await expectError(
        getMealPlanDocumentStream(
          plan.id,
          { userId: prescripteur.user.id, role: UserRole.NUTRITIONIST },
          CONTEXT_ESSAI,
          deps(),
          98,
        ),
        NotFoundError,
      );
    });

    it('sert la version demandée quand elle diffère de la version active', async () => {
      const { plan, prescripteur } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
      );
      const storage = createTestFileStore();
      const rawV1 = 'meal-plans/mis_1/v1/raw_v1.pdf';
      const wmV1 = 'meal-plans/mis_1/v1/wm_v1.pdf';
      const wmV2 = 'meal-plans/mis_1/v2/wm_v2.pdf';
      const bytesV1 = buildValidPdfBytes(2048);
      const bytesV2 = buildValidPdfBytes(3072);
      await storage.putFile({
        key: wmV1,
        body: bytesV1,
        contentType: 'application/pdf',
      });
      await storage.putFile({
        key: wmV2,
        body: bytesV2,
        contentType: 'application/pdf',
      });
      await db.orm.public.MealPlanVersion.where({
        mealPlanId: plan.id,
        version: 1,
      }).update({ rawFilePath: rawV1, watermarkedFilePath: wmV1 });
      await buildMealPlanVersion({
        mealPlanId: plan.id,
        version: 2,
        watermarkedFilePath: wmV2,
      });
      await db.orm.public.MealPlan.where({ id: plan.id }).update({
        activeVersionNumber: 2,
      });

      const active = await getMealPlanDocumentStream(
        plan.id,
        { userId: prescripteur.user.id, role: UserRole.NUTRITIONIST },
        CONTEXT_ESSAI,
        deps(storage),
      );
      const ancienne = await getMealPlanDocumentStream(
        plan.id,
        { userId: prescripteur.user.id, role: UserRole.NUTRITIONIST },
        CONTEXT_ESSAI,
        deps(storage),
        1,
      );

      expect(active.version).toBe(2);
      expect(ancienne.version).toBe(1);
      expect(
        new Uint8Array(await new Response(ancienne.stream).arrayBuffer()),
      ).toEqual(bytesV1);
    });

    it('se replie sur le fichier brut quand le filigrané est absent', async () => {
      const { plan, version, prescripteur } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
        { watermarkedFilePath: null },
      );
      const storage = createTestFileStore();
      const rawBytes = buildValidPdfBytes(2048);
      await storage.putFile({
        key: version.rawFilePath,
        body: rawBytes,
        contentType: 'application/pdf',
      });

      const result = await getMealPlanDocumentStream(
        plan.id,
        { userId: prescripteur.user.id, role: UserRole.NUTRITIONIST },
        CONTEXT_ESSAI,
        deps(storage),
      );

      expect(
        new Uint8Array(await new Response(result.stream).arrayBuffer()),
      ).toEqual(rawBytes);
    });

    it('traduit un échec du stockage en ExternalServiceError', async () => {
      const { plan, prescripteur } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
      );

      await expectError(
        getMealPlanDocumentStream(
          plan.id,
          { userId: prescripteur.user.id, role: UserRole.NUTRITIONIST },
          CONTEXT_ESSAI,
          deps(storeEnEchec()),
        ),
        ExternalServiceError,
      );
    });
  },
);

describeDatabase(
  'meal-plans.service — révocation et vérification publique (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('révoque un plan en tant qu’administrateur', async () => {
      const { plan } = await missionPubliqueAvecPlan(FIXE_MS + 3 * JOUR_MS);
      const admin = await buildUser({ role: UserRole.ADMIN });

      const revoked = await revokeMealPlan(
        plan.id,
        { reason: 'Fraude constatée' },
        { id: admin.id, role: UserRole.ADMIN },
        CONTEXT_ESSAI,
      );

      expect(revoked.status).toBe(PlanStatus.REVOKED);
      expect((await planFrais(plan.id))?.status).toBe(PlanStatus.REVOKED);

      const audit = await auditDe(MEAL_PLAN_AUDIT_ACTIONS.REVOKED, plan.id);
      const metadata = audit?.metadata as { reason?: string };
      expect(audit?.userId).toBe(admin.id);
      expect(metadata.reason).toBe('Fraude constatée');
    });

    it('refuse la révocation par un nutritionniste sans audit', async () => {
      const { plan, prescripteur } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
      );

      await expectError(
        revokeMealPlan(
          plan.id,
          { reason: 'Fraude constatée' },
          { id: prescripteur.user.id, role: UserRole.NUTRITIONIST },
          CONTEXT_ESSAI,
        ),
        ForbiddenError,
      );

      expect((await planFrais(plan.id))?.status).toBe(PlanStatus.UPLOADED);
      expect(
        await db.orm.public.AuditLog.where({
          action: MEAL_PLAN_AUDIT_ACTIONS.REVOKED,
        }).first(),
      ).toBeNull();
    });

    it('refuse une seconde révocation et ne duplique pas l’audit', async () => {
      const { plan } = await missionPubliqueAvecPlan(FIXE_MS + 3 * JOUR_MS);
      const admin = await buildUser({ role: UserRole.ADMIN });
      const acteur = { id: admin.id, role: UserRole.ADMIN };

      await revokeMealPlan(
        plan.id,
        { reason: 'Fraude constatée' },
        acteur,
        CONTEXT_ESSAI,
      );

      await expectError(
        revokeMealPlan(
          plan.id,
          { reason: 'Seconde révocation' },
          acteur,
          CONTEXT_ESSAI,
        ),
        ConflictError,
      );

      const audits = await db.orm.public.AuditLog.where({
        action: MEAL_PLAN_AUDIT_ACTIONS.REVOKED,
        resourceId: plan.id,
      }).all();
      expect(audits).toHaveLength(1);
    });

    it('renvoie NotFound pour un plan inconnu', async () => {
      const admin = await buildUser({ role: UserRole.ADMIN });

      await expectError(
        revokeMealPlan(
          'mpl_absent',
          { reason: 'Fraude constatée' },
          { id: admin.id, role: UserRole.ADMIN },
          CONTEXT_ESSAI,
        ),
        NotFoundError,
      );
    });

    it('vérifie un token inconnu comme UNKNOWN', async () => {
      const result = await verifyPublicPlan('signature-inconnue');

      expect(result).toEqual({ status: 'UNKNOWN' });
    });

    it('vérifie un token hexadécimal inconnu comme UNKNOWN', async () => {
      expect(await verifyPublicPlan('a'.repeat(64))).toEqual({
        status: 'UNKNOWN',
      });
    });

    it('vérifie un plan non livré comme AUTHENTIC sans date', async () => {
      const { mission, plan } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
      );
      const signature = await signerPlan(plan, mission);

      const result = await verifyPublicPlan(signature);

      expect(result.status).toBe('AUTHENTIC');
      expect(result.planNumber).toBe(plan.planNumber);
      expect(result.deliveredAt).toBeNull();
    });

    it('vérifie un plan livré comme AUTHENTIC avec la date de livraison', async () => {
      const { mission, plan } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
      );
      const signature = await signerPlan(plan, mission);
      await db.orm.public.MealPlan.where({ id: plan.id }).update({
        status: PlanStatus.DELIVERED,
        firstDeliveredAt: inst(FIXE_MS + 2 * JOUR_MS),
      });

      const result = await verifyPublicPlan(signature);

      expect(result.status).toBe('AUTHENTIC');
      expect(result.deliveredAt).toBe(inst(FIXE_MS + 2 * JOUR_MS).toString());
    });

    it('vérifie un plan révoqué comme REVOKED sans date de livraison', async () => {
      const { mission, plan } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
      );
      const signature = await signerPlan(plan, mission);
      await db.orm.public.MealPlan.where({ id: plan.id }).update({
        status: PlanStatus.REVOKED,
        firstDeliveredAt: inst(FIXE_MS + 2 * JOUR_MS),
      });

      const result = await verifyPublicPlan(signature);

      expect(result).toEqual({
        status: 'REVOKED',
        planNumber: plan.planNumber,
        issuedAt: plan.createdAt.toString(),
      });
      expect('deliveredAt' in result).toBe(false);
    });

    it('refuse une signature enregistrée mais calculée avec un ancien secret', async () => {
      const { mission, plan } = await missionPubliqueAvecPlan(
        FIXE_MS + 3 * JOUR_MS,
      );

      const ancienneSignature = await signerPlan(
        plan,
        mission,
        'ancien-secret-0123456789abcdef',
      );

      expect(await verifyPublicPlan(ancienneSignature)).toEqual({
        status: 'UNKNOWN',
      });

      const signatureCourante = await signerPlan(plan, mission);
      expect((await verifyPublicPlan(signatureCourante)).status).toBe(
        'AUTHENTIC',
      );
    });
  },
);

describeDatabase(
  'meal-plans.service — journalisation des mutations (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('journalise chaque mutation avec l’acteur et le contexte HDS', async () => {
      const { mission, prescripteur, executant } =
        await missionPubliqueEnCours();
      const storage = createTestFileStore();
      const admin = await buildUser({ role: UserRole.ADMIN });

      const { plan } = await deposer(mission.id, executant.user.id, storage);
      await validateMealPlan(
        plan.id,
        prescripteur.user.id,
        CONTEXT_ESSAI,
        deps(),
      );
      await getMealPlanDocumentStream(
        plan.id,
        { userId: prescripteur.user.id, role: UserRole.NUTRITIONIST },
        CONTEXT_ESSAI,
        deps(storage),
      );
      await revokeMealPlan(
        plan.id,
        { reason: 'Fraude constatée' },
        { id: admin.id, role: UserRole.ADMIN },
        CONTEXT_ESSAI,
      );

      const attendus: Array<{
        action: string;
        userId: string;
        resourceId: string;
      }> = [
        {
          action: MEAL_PLAN_AUDIT_ACTIONS.UPLOADED,
          userId: executant.user.id,
          resourceId: plan.versions[0]?.id ?? '',
        },
        {
          action: MEAL_PLAN_AUDIT_ACTIONS.VALIDATED,
          userId: prescripteur.user.id,
          resourceId: plan.id,
        },
        {
          action: MEAL_PLAN_AUDIT_ACTIONS.DOCUMENT_DOWNLOADED,
          userId: prescripteur.user.id,
          resourceId: plan.id,
        },
        {
          action: MEAL_PLAN_AUDIT_ACTIONS.REVOKED,
          userId: admin.id,
          resourceId: plan.id,
        },
      ];

      const resultats = await Promise.all(
        attendus.map(async (attendu) => ({
          attendu,
          audit: await auditDe(attendu.action, attendu.resourceId),
        })),
      );

      for (const { attendu, audit } of resultats) {
        expect(audit).not.toBeNull();
        expect(audit?.userId).toBe(attendu.userId);
        expect(audit?.ipAddress).toBe(CONTEXT_ESSAI.ipAddress);
        expect(audit?.userAgent).toBe(CONTEXT_ESSAI.userAgent);
        expect(audit?.resource).toBeDefined();
      }
    });
  },
);

describeDatabase(
  'meal-plans.service — notifications in-app (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('notifie le prescripteur lors d’un dépôt en mission publique', async () => {
      const { mission, prescripteur, executant } =
        await missionPubliqueEnCours();
      const storage = createTestFileStore();

      const { plan } = await deposer(mission.id, executant.user.id, storage);

      const notifications = await notificationsDe(
        NotificationType.PLAN_SUBMITTED,
      );
      expect(notifications).toHaveLength(1);
      expect(notifications[0]?.recipientId).toBe(prescripteur.user.id);
      expect(notifications[0]?.targetId).toBe(mission.id);
      expect(notifications[0]?.targetType).toBe('mission');
      expect(notifications[0]?.deduplicationKey).toBe(
        `${NotificationType.PLAN_SUBMITTED}:${plan.id}:${prescripteur.user.id}`,
      );
    });

    it('émet une seule notification lors d’un dépôt en mission privée', async () => {
      const { mission, prescripteur } = await missionPriveeEnCours();
      const storage = createTestFileStore();

      await deposer(mission.id, prescripteur.user.id, storage);

      const notifications = await notificationsDe(
        NotificationType.PLAN_SUBMITTED,
      );
      expect(notifications).toHaveLength(1);
      expect(notifications[0]?.recipientId).toBe(prescripteur.user.id);
    });

    it('notifie l’exécutant lors de la validation du plan', async () => {
      const { mission, plan, prescripteur, executant } =
        await missionPubliqueAvecPlan(FIXE_MS + 3 * JOUR_MS);

      await validateMealPlan(
        plan.id,
        prescripteur.user.id,
        CONTEXT_ESSAI,
        deps(),
      );

      const notifications = await notificationsDe(
        NotificationType.PLAN_VALIDATED,
      );
      expect(notifications).toHaveLength(1);
      expect(notifications[0]?.recipientId).toBe(executant.user.id);
      expect(notifications[0]?.targetId).toBe(mission.id);
      expect(notifications[0]?.targetType).toBe('mission');
      expect(notifications[0]?.deduplicationKey).toBe(
        `${NotificationType.PLAN_VALIDATED}:${plan.id}:${executant.user.id}`,
      );
    });

    it('notifie l’exécutant lors du rejet sans exposer le motif', async () => {
      const { mission, plan, prescripteur, executant } =
        await missionPubliqueAvecPlan(FIXE_MS + 3 * JOUR_MS);
      const motif = 'MotifConfidentielNeDoitPasApparaitre';

      await rejectMealPlan(
        plan.id,
        { reason: motif },
        prescripteur.user.id,
        CONTEXT_ESSAI,
      );

      const notifications = await notificationsDe(
        NotificationType.PLAN_REJECTED,
      );
      expect(notifications).toHaveLength(1);
      expect(notifications[0]?.recipientId).toBe(executant.user.id);
      expect(notifications[0]?.targetId).toBe(mission.id);
      expect(notifications[0]?.targetType).toBe('mission');
      expect(notifications[0]?.deduplicationKey).toBe(
        `${NotificationType.PLAN_REJECTED}:${plan.id}:${executant.user.id}`,
      );
      expect(notifications[0]?.body).not.toContain(motif);
    });

    it('notifie le prescripteur et l’exécutant lors d’une révocation publique', async () => {
      const { mission, plan, prescripteur, executant } =
        await missionPubliqueAvecPlan(FIXE_MS + 3 * JOUR_MS);
      const admin = await buildUser({ role: UserRole.ADMIN });

      await revokeMealPlan(
        plan.id,
        { reason: 'Fraude constatée' },
        { id: admin.id, role: UserRole.ADMIN },
        CONTEXT_ESSAI,
      );

      const notifications = await notificationsDe(
        NotificationType.PLAN_REVOKED,
      );
      expect(notifications).toHaveLength(2);
      expect(
        notifications
          .map((notification) => notification.recipientId)
          .toSorted(),
      ).toEqual([prescripteur.user.id, executant.user.id].toSorted());
      expect(
        notifications.every(
          (notification) => notification.targetId === mission.id,
        ),
      ).toBe(true);
      expect(
        notifications.every(
          (notification) =>
            notification.targetType === 'mission' &&
            notification.deduplicationKey ===
              `${NotificationType.PLAN_REVOKED}:${plan.id}:${notification.recipientId}`,
        ),
      ).toBe(true);
    });

    it('déduplique les destinataires lors d’une révocation privée', async () => {
      const { mission, prescripteur } = await missionPriveeEnCours();
      const plan = await buildMealPlan({
        missionId: mission.id,
        status: PlanStatus.UPLOADED,
        activeVersionNumber: 1,
      });
      await buildMealPlanVersion({
        mealPlanId: plan.id,
        version: 1,
        status: PlanVersionStatus.WATERMARKED,
        uploadedById: prescripteur.user.id,
      });
      const admin = await buildUser({ role: UserRole.ADMIN });

      await revokeMealPlan(
        plan.id,
        { reason: 'Fraude constatée' },
        { id: admin.id, role: UserRole.ADMIN },
        CONTEXT_ESSAI,
      );

      const notifications = await notificationsDe(
        NotificationType.PLAN_REVOKED,
      );
      expect(notifications).toHaveLength(1);
      expect(notifications[0]?.recipientId).toBe(prescripteur.user.id);
    });

    it('ne notifie que le prescripteur si la mission révoquée n’a pas d’exécutant', async () => {
      const prescripteur = await nutritionnisteEquipe();
      const mission = await buildMission({
        type: MissionType.PUBLIC,
        status: MissionStatus.IN_PROGRESS,
        prescriberId: prescripteur.profile.id,
        executorId: null,
        pickupDate: inst(FIXE_MS + 3 * JOUR_MS),
      });
      const plan = await buildMealPlan({
        missionId: mission.id,
        status: PlanStatus.UPLOADED,
        activeVersionNumber: 1,
      });
      await buildMealPlanVersion({
        mealPlanId: plan.id,
        version: 1,
        status: PlanVersionStatus.WATERMARKED,
        uploadedById: prescripteur.user.id,
      });
      const admin = await buildUser({ role: UserRole.ADMIN });

      await revokeMealPlan(
        plan.id,
        { reason: 'Fraude constatée' },
        { id: admin.id, role: UserRole.ADMIN },
        CONTEXT_ESSAI,
      );

      const notifications = await notificationsDe(
        NotificationType.PLAN_REVOKED,
      );
      expect(notifications).toHaveLength(1);
      expect(notifications[0]?.recipientId).toBe(prescripteur.user.id);
    });
  },
);

describeDatabase(
  'meal-plans.service — liste des plans (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('filtre, pagine et renvoie les versions dans l’ordre décroissant', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const patient = await buildPatient({
        referringNutritionistId: profile.id,
      });
      const missionAlpha = await buildMission({
        prescriberId: profile.id,
        patientId: patient.id,
      });
      const missionBeta = await buildMission({
        prescriberId: profile.id,
        patientId: patient.id,
      });
      const missionAlphaRevoked = await buildMission({
        prescriberId: profile.id,
        patientId: patient.id,
      });
      const missionAutrePatient = await buildMission({
        prescriberId: profile.id,
      });
      const planAlpha = await buildMealPlan({
        missionId: missionAlpha.id,
        planNumber: 'PLN-LIST-ALPHA',
        status: PlanStatus.UPLOADED,
        activeVersionNumber: 2,
        createdAt: inst(FIXE_MS),
      });
      const planBeta = await buildMealPlan({
        missionId: missionBeta.id,
        planNumber: 'PLN-LIST-BETA',
        status: PlanStatus.UPLOADED,
        createdAt: inst(FIXE_MS + 1_000),
      });
      await buildMealPlan({
        missionId: missionAutrePatient.id,
        planNumber: 'PLN-LIST-OTHER-PATIENT',
        status: PlanStatus.UPLOADED,
      });
      await buildMealPlan({
        missionId: missionAlphaRevoked.id,
        planNumber: 'PLN-LIST-REVOKED',
        status: PlanStatus.REVOKED,
      });
      await buildMealPlanVersion({
        mealPlanId: planAlpha.id,
        version: 1,
        uploadedById: user.id,
      });
      await buildMealPlanVersion({
        mealPlanId: planAlpha.id,
        version: 2,
        uploadedById: user.id,
      });

      const firstPage = await listMealPlans(
        {
          patientId: patient.id,
          status: PlanStatus.UPLOADED,
          search: 'PLN-LIST',
          limit: 1,
        },
        user.id,
      );

      expect(firstPage.mealPlans.map((plan) => plan.id)).toEqual([planBeta.id]);
      expect(firstPage.pagination).toEqual({ limit: 1, total: 2 });
      expect(typeof firstPage.nextCursor).toBe('string');

      const secondPage = await listMealPlans(
        {
          patientId: patient.id,
          status: PlanStatus.UPLOADED,
          search: 'PLN-LIST',
          limit: 1,
          cursor: firstPage.nextCursor as string,
        },
        user.id,
      );

      expect(secondPage.mealPlans.map((plan) => plan.id)).toEqual([
        planAlpha.id,
      ]);
      expect(
        secondPage.mealPlans[0]?.versions.map((version) => version.version),
      ).toEqual([2, 1]);
      expect(secondPage.nextCursor).toBeNull();
    });

    it('n’inclut pas les plans prescrits par un autre profil, même si l’acteur est exécutant', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const autre = await nutritionnisteEquipe();
      const mission = await buildMission({
        type: MissionType.PUBLIC,
        status: MissionStatus.IN_PROGRESS,
        prescriberId: autre.profile.id,
        executorId: profile.id,
      });
      await buildMealPlan({ missionId: mission.id });

      const result = await listMealPlans({}, user.id);

      expect(result.mealPlans).toHaveLength(0);
      expect(result.pagination.total).toBe(0);
    });

    it('refuse le filtre patient si le patient n’est pas géré par le profil', async () => {
      const { user } = await nutritionnisteEquipe();
      const autre = await nutritionnisteEquipe();
      const patient = await buildPatient({
        referringNutritionistId: autre.profile.id,
      });

      await expectError(
        listMealPlans({ patientId: patient.id }, user.id),
        NotFoundError,
      );
    });
  },
);
