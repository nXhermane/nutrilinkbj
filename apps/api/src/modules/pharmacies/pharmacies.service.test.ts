import { beforeEach, describe, expect, it, spyOn } from 'bun:test';

import {
  MissionStatus,
  PaymentMethod,
  PaymentStatus,
  PharmacyStatus,
  PlanStatus,
  UserRole,
} from '@nutrilink/database';
import { NotificationType } from '@nutrilink/database/enums';

import { API_VERSION_PREFIX } from '../../lib/api-version';
import { db } from '../../lib/db';
import {
  BusinessRuleViolation,
  ForbiddenError,
  NotFoundError,
} from '../../lib/errors';
import { FixedClock } from '../../providers/clock/fixed.provider';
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
import { buildPrintLog } from '../../test/pharmacies-builders';
import {
  buildNutritionistProfile,
  buildPharmacy,
  buildPharmacyMember,
} from '../../test/profiles-builders';
import {
  confirmPickup,
  getPharmacyHistory,
  getWithdrawalPrintDocumentStream,
  payWithdrawal,
  printWithdrawal,
  reprintWithdrawal,
  searchWithdrawal,
} from './pharmacies.service';
import type {
  PharmacyDependencies,
  PharmacyAuditContext,
} from './pharmacies.service';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const AUDIT_CTX: PharmacyAuditContext = {
  requestId: 'req-test',
  ipAddress: '203.0.113.20',
  userAgent: 'NutriLink-Test/1.0',
};

const clock = () => new FixedClock(new Date(Date.UTC(2026, 10, 5, 10, 0, 0)));

// Seules les méthodes de l'interface FileStore sont exposées.
const mockStorage: FileStore = {
  async putFile() {
    throw new Error('Stockage non sollicité par ces tests');
  },
  async getFileStream() {
    return null;
  },
  async getFileMetadata() {
    return null;
  },
  async deleteFile() {},
};

const deps = (): PharmacyDependencies => ({
  clock: clock(),
  storage: mockStorage,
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

async function pharmacyUserSetup() {
  const user = await buildUser({ role: UserRole.PHARMACY });
  const pharmacy = await buildPharmacy({ status: PharmacyStatus.ACTIVE });
  const member = await buildPharmacyMember({
    userId: user.id,
    pharmacyId: pharmacy.id,
    isActive: true,
  });
  return { user, pharmacy, member };
}

describeDatabase('pharmacies.service — searchWithdrawal', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('trouve une mission par code de retrait', async () => {
    const { user } = await pharmacyUserSetup();
    const mission = await buildMission({
      status: MissionStatus.AVAILABLE_IN_PHARMACY,
      fixedFee: 10000,
    });
    const mealPlan = await buildMealPlan({ missionId: mission.id });

    const result = await searchWithdrawal(
      user.id,
      { code: mission.withdrawalCode },
      AUDIT_CTX,
      deps(),
    );

    expect(result.missionId).toBe(mission.id);
    expect(result.missionNumber).toBe(mission.missionNumber);
    expect(result.planNumber).toBe(mealPlan.planNumber);
    expect(result.latestPrint).toBeNull();
  });

  it("détecte l'expiration du retrait", async () => {
    const { user } = await pharmacyUserSetup();
    const currentDeps = deps();
    const now = currentDeps.clock.now().getTime();
    const expirationDate = Temporal.Instant.fromEpochMilliseconds(now - 1000); // expirée
    const mission = await buildMission({
      status: MissionStatus.AVAILABLE_IN_PHARMACY,
      pickupExpirationDate: expirationDate,
    });
    await buildMealPlan({ missionId: mission.id });

    const result = await searchWithdrawal(
      user.id,
      { code: mission.withdrawalCode },
      AUDIT_CTX,
      currentDeps,
    );

    expect(result.isExpired).toBe(true);
    expect(result.isAvailable).toBe(false);
  });

  it('lève NotFoundError si code invalide', async () => {
    const { user } = await pharmacyUserSetup();

    await expectError(
      searchWithdrawal(
        user.id,
        { code: 'INVALID_CODE_12345' },
        AUDIT_CTX,
        deps(),
      ),
      NotFoundError,
    );
  });

  it("lève ForbiddenError si utilisateur n'a pas d'officine active", async () => {
    const user = await buildUser({ role: UserRole.PHARMACY });
    const mission = await buildMission();

    const error = await expectError(
      searchWithdrawal(
        user.id,
        { code: mission.withdrawalCode },
        AUDIT_CTX,
        deps(),
      ),
      ForbiddenError,
    );

    expect(error.message).toBe(
      "L'utilisateur n'est rattaché à aucune officine active",
    );
  });

  it('retourne isAvailable false si statut mission non éligible', async () => {
    const { user } = await pharmacyUserSetup();
    const mission = await buildMission({
      status: MissionStatus.CANCELLED,
    });
    await buildMealPlan({ missionId: mission.id });

    const result = await searchWithdrawal(
      user.id,
      { code: mission.withdrawalCode },
      AUDIT_CTX,
      deps(),
    );

    expect(result.isAvailable).toBe(false);
  });

  it("inclut le dernier paiement s'il existe", async () => {
    const { user } = await pharmacyUserSetup();
    const mission = await buildMission();
    await buildMealPlan({ missionId: mission.id });
    await buildPayment({
      missionId: mission.id,
      status: PaymentStatus.PAID,
    });

    const result = await searchWithdrawal(
      user.id,
      { code: mission.withdrawalCode },
      AUDIT_CTX,
      deps(),
    );

    expect(result.lastPayment).toBeDefined();
    expect(result.hasActivePayment).toBe(true);
  });

  it('retourne le dernier tirage de l’officine active sans exposer un lien de stockage', async () => {
    const { user, pharmacy } = await pharmacyUserSetup();
    const otherPharmacy = await buildPharmacy({
      status: PharmacyStatus.ACTIVE,
    });
    const mission = await buildMission();
    const mealPlan = await buildMealPlan({ missionId: mission.id });

    await buildPrintLog({
      id: 'plog-active-1',
      mealPlanId: mealPlan.id,
      pharmacyId: pharmacy.id,
      copyNumber: 1,
      deliveredToPatient: true,
      deliveredAt: Temporal.Instant.from('2026-11-05T12:00:00Z'),
    });
    await buildPrintLog({
      id: 'plog-active-2',
      mealPlanId: mealPlan.id,
      pharmacyId: pharmacy.id,
      copyNumber: 2,
      deliveredToPatient: false,
    });
    await buildPrintLog({
      id: 'plog-other-3',
      mealPlanId: mealPlan.id,
      pharmacyId: otherPharmacy.id,
      copyNumber: 3,
      deliveredToPatient: true,
    });

    const result = await searchWithdrawal(
      user.id,
      { code: mission.withdrawalCode },
      AUDIT_CTX,
      deps(),
    );

    expect(result.copiesCount).toBe(3);
    expect(result.latestPrint).toEqual({
      printLogId: 'plog-active-2',
      copyNumber: 2,
      documentUrl: `${API_VERSION_PREFIX}/pharmacy/withdrawals/${mission.id}/prints/plog-active-2/document`,
      deliveredToPatient: false,
      deliveredAt: null,
    });
  });

  it('journalise la recherche', async () => {
    const { user } = await pharmacyUserSetup();
    const mission = await buildMission();
    await buildMealPlan({ missionId: mission.id });

    await searchWithdrawal(
      user.id,
      { code: mission.withdrawalCode },
      AUDIT_CTX,
      deps(),
    );

    const audit = await db.orm.public.AuditLog.where({
      action: 'pharmacy.search_withdrawal',
    }).first();

    expect(audit).toBeDefined();
    expect(audit?.userId).toBe(user.id);
  });
});

describeDatabase('pharmacies.service — payWithdrawal', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('enregistre un paiement au guichet', async () => {
    const { user, pharmacy } = await pharmacyUserSetup();
    const mission = await buildMission();

    const payment = await payWithdrawal(
      mission.id,
      user.id,
      { paymentMethod: PaymentMethod.CASH },
      AUDIT_CTX,
      deps(),
    );

    expect(payment.missionId).toBe(mission.id);
    expect(payment.pharmacyId).toBe(pharmacy.id);
    expect(payment.status).toBe(PaymentStatus.PAID);
    expect(payment.isReprint).toBe(false);
  });

  it('crée 3 splits (executor, pharmacy, platform)', async () => {
    const { user } = await pharmacyUserSetup();
    const mission = await buildMission();

    const payment = await payWithdrawal(
      mission.id,
      user.id,
      { paymentMethod: PaymentMethod.MOBILE_MONEY },
      AUDIT_CTX,
      deps(),
    );

    expect(payment.splits).toBeDefined();
    expect(payment.splits).toHaveLength(3);
  });

  it('refuse le paiement initial après expiration sans créer de paiement', async () => {
    const { user } = await pharmacyUserSetup();
    const mission = await buildMission({
      pickupExpirationDate: Temporal.Instant.from('2026-11-05T09:59:59Z'),
    });

    const error = await expectError(
      payWithdrawal(
        mission.id,
        user.id,
        { paymentMethod: PaymentMethod.CASH },
        AUDIT_CTX,
        deps(),
      ),
      BusinessRuleViolation,
    );

    expect(error.message).toBe(
      'La date limite de retrait de ce plan alimentaire est dépassée. Le paiement, les impressions et les réimpressions ne sont plus autorisés.',
    );
    expect(error.details).toEqual({ rule: 'PICKUP_EXPIRED' });
    expect(
      await db.orm.public.Payment.where({ missionId: mission.id }).all(),
    ).toHaveLength(0);
  });

  it('lève ForbiddenError si utilisateur sans officine', async () => {
    const user = await buildUser({ role: UserRole.PHARMACY });
    const mission = await buildMission();

    await expectError(
      payWithdrawal(
        mission.id,
        user.id,
        { paymentMethod: PaymentMethod.CASH },
        AUDIT_CTX,
        deps(),
      ),
      ForbiddenError,
    );
  });
});

describeDatabase('pharmacies.service — printWithdrawal', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it("génère l'URL du document servi par l'API pour impression", async () => {
    const { user } = await pharmacyUserSetup();
    const mission = await buildMission({
      pickupDate: Temporal.Instant.from('2026-11-05T09:00:00Z'),
      pickupExpirationDate: Temporal.Instant.from('2026-11-05T10:00:00Z'),
    });
    const mealPlan = await buildMealPlan({ missionId: mission.id });
    await buildMealPlanVersion({ mealPlanId: mealPlan.id });
    await buildPayment({
      missionId: mission.id,
      status: PaymentStatus.PAID,
    });

    const result = await printWithdrawal(
      mission.id,
      user.id,
      AUDIT_CTX,
      deps(),
    );

    expect(result.documentUrl).toContain(
      `${API_VERSION_PREFIX}/pharmacy/withdrawals/${mission.id}/prints/`,
    );
    expect(result.documentUrl).toMatch(/\/document$/);
    expect(result.copyNumber).toBe(1);
  });

  it('refuse une impression après expiration du retrait', async () => {
    const { user } = await pharmacyUserSetup();
    const mission = await buildMission({
      pickupExpirationDate: Temporal.Instant.from('2026-11-05T09:59:59Z'),
    });
    const mealPlan = await buildMealPlan({ missionId: mission.id });
    await buildMealPlanVersion({ mealPlanId: mealPlan.id });
    await buildPayment({
      missionId: mission.id,
      status: PaymentStatus.PAID,
    });

    const error = await expectError(
      printWithdrawal(mission.id, user.id, AUDIT_CTX, deps()),
      BusinessRuleViolation,
    );

    expect(error.message).toBe(
      'La date limite de retrait de ce plan alimentaire est dépassée. Le paiement, les impressions et les réimpressions ne sont plus autorisés.',
    );
    expect(error.details).toEqual({ rule: 'PICKUP_EXPIRED' });
    expect(
      await db.orm.public.PrintLog.where({ mealPlanId: mealPlan.id }).all(),
    ).toHaveLength(0);
  });

  it("incrémente le numéro d'exemplaire sur réimpression", async () => {
    const { user } = await pharmacyUserSetup();
    const mission = await buildMission();
    const mealPlan = await buildMealPlan({ missionId: mission.id });
    await buildMealPlanVersion({ mealPlanId: mealPlan.id });
    await buildPayment({
      missionId: mission.id,
      status: PaymentStatus.PAID,
    });

    // Première impression
    const print1 = await printWithdrawal(
      mission.id,
      user.id,
      AUDIT_CTX,
      deps(),
    );
    expect(print1.copyNumber).toBe(1);

    // Deuxième impression
    const print2 = await printWithdrawal(
      mission.id,
      user.id,
      AUDIT_CTX,
      deps(),
    );
    expect(print2.copyNumber).toBe(2);
  });

  it('lève BusinessRuleViolation si paiement absent', async () => {
    const { user } = await pharmacyUserSetup();
    const mission = await buildMission();
    await buildMealPlan({ missionId: mission.id });

    await expectError(
      printWithdrawal(mission.id, user.id, AUDIT_CTX, deps()),
      BusinessRuleViolation,
    );
  });

  it('lève BusinessRuleViolation si plan révoqué', async () => {
    const { user } = await pharmacyUserSetup();
    const mission = await buildMission();
    const mealPlan = await buildMealPlan({
      missionId: mission.id,
      status: PlanStatus.REVOKED,
    });
    await buildMealPlanVersion({ mealPlanId: mealPlan.id });
    await buildPayment({
      missionId: mission.id,
      status: PaymentStatus.PAID,
    });

    await expectError(
      printWithdrawal(mission.id, user.id, AUDIT_CTX, deps()),
      BusinessRuleViolation,
    );
  });

  it("journalise l'impression", async () => {
    const { user } = await pharmacyUserSetup();
    const mission = await buildMission();
    const mealPlan = await buildMealPlan({ missionId: mission.id });
    await buildMealPlanVersion({ mealPlanId: mealPlan.id });
    await buildPayment({
      missionId: mission.id,
      status: PaymentStatus.PAID,
    });

    await printWithdrawal(mission.id, user.id, AUDIT_CTX, deps());

    const audit = await db.orm.public.AuditLog.where({
      action: 'pharmacy.print_generated',
    }).first();

    expect(audit).toBeDefined();
  });
});

describeDatabase(
  'pharmacies.service — getWithdrawalPrintDocumentStream',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('refuse le téléchargement du document après expiration', async () => {
      const { user, pharmacy } = await pharmacyUserSetup();
      const mission = await buildMission({
        pickupDate: Temporal.Instant.from('2026-11-05T09:00:00Z'),
        pickupExpirationDate: Temporal.Instant.from('2026-11-05T09:59:59Z'),
      });
      const mealPlan = await buildMealPlan({ missionId: mission.id });
      await buildMealPlanVersion({ mealPlanId: mealPlan.id });
      const payment = await buildPayment({
        missionId: mission.id,
        status: PaymentStatus.PAID,
      });
      const printLog = await buildPrintLog({
        mealPlanId: mealPlan.id,
        paymentId: payment.id,
        pharmacyId: pharmacy.id,
      });

      const error = await expectError(
        getWithdrawalPrintDocumentStream(
          mission.id,
          printLog.id,
          user.id,
          deps(),
        ),
        BusinessRuleViolation,
      );

      expect(error.message).toBe(
        'La date limite de retrait de ce plan alimentaire est dépassée. Le paiement, les impressions et les réimpressions ne sont plus autorisés.',
      );
      expect(error.details).toEqual({ rule: 'PICKUP_EXPIRED' });
    });
  },
);

describeDatabase('pharmacies.service — confirmPickup', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('confirme la remise et met à jour statuts', async () => {
    const { user, pharmacy } = await pharmacyUserSetup();
    const mission = await buildMission({
      status: MissionStatus.AVAILABLE_IN_PHARMACY,
    });
    const mealPlan = await buildMealPlan({
      missionId: mission.id,
      status: PlanStatus.UPLOADED,
    });
    await buildMealPlanVersion({ mealPlanId: mealPlan.id });
    const payment = await buildPayment({
      missionId: mission.id,
      status: PaymentStatus.PAID,
    });
    await buildPrintLog({
      mealPlanId: mealPlan.id,
      paymentId: payment.id,
      pharmacyId: pharmacy.id,
      deliveredToPatient: false,
    });

    const result = await confirmPickup(mission.id, user.id, AUDIT_CTX, deps());

    expect(result.deliveredToPatient).toBe(true);
    expect(result.copyNumber).toBe(1);

    const updatedMission = await db.orm.public.Mission.where({
      id: mission.id,
    }).first();
    expect(updatedMission?.status).toBe(MissionStatus.PICKED_UP);

    const updatedMealPlan = await db.orm.public.MealPlan.where({
      id: mealPlan.id,
    }).first();
    expect(updatedMealPlan?.status).toBe(PlanStatus.DELIVERED);
  });

  it("refuse de confirmer si pas d'impression préalable", async () => {
    const { user } = await pharmacyUserSetup();
    const mission = await buildMission();
    await buildMealPlan({ missionId: mission.id });

    await expectError(
      confirmPickup(mission.id, user.id, AUDIT_CTX, deps()),
      BusinessRuleViolation,
    );
  });

  it('retourne le statut actuel si déjà remis', async () => {
    const { user, pharmacy } = await pharmacyUserSetup();
    const mission = await buildMission();
    const mealPlan = await buildMealPlan({ missionId: mission.id });
    await buildMealPlanVersion({ mealPlanId: mealPlan.id });
    const payment = await buildPayment({
      missionId: mission.id,
      status: PaymentStatus.PAID,
    });
    const currentDeps = deps();
    const now = Temporal.Instant.fromEpochMilliseconds(
      currentDeps.clock.now().getTime(),
    );
    await buildPrintLog({
      mealPlanId: mealPlan.id,
      paymentId: payment.id,
      pharmacyId: pharmacy.id,
      deliveredToPatient: true,
      deliveredAt: now,
    });

    const result = await confirmPickup(
      mission.id,
      user.id,
      AUDIT_CTX,
      currentDeps,
    );

    expect(result.deliveredToPatient).toBe(true);
  });

  it('journalise la confirmation', async () => {
    const { user, pharmacy } = await pharmacyUserSetup();
    const mission = await buildMission();
    const mealPlan = await buildMealPlan({ missionId: mission.id });
    await buildMealPlanVersion({ mealPlanId: mealPlan.id });
    const payment = await buildPayment({
      missionId: mission.id,
      status: PaymentStatus.PAID,
    });
    await buildPrintLog({
      mealPlanId: mealPlan.id,
      paymentId: payment.id,
      pharmacyId: pharmacy.id,
    });

    await confirmPickup(mission.id, user.id, AUDIT_CTX, deps());

    const audit = await db.orm.public.AuditLog.where({
      action: 'pharmacy.pickup_confirmed',
    }).first();

    expect(audit).toBeDefined();
  });

  it('notifie le prescripteur lors de la confirmation du retrait', async () => {
    const { user, pharmacy } = await pharmacyUserSetup();
    const prescriberUser = await buildUser({ role: UserRole.NUTRITIONIST });
    const prescriberProfile = await buildNutritionistProfile({
      userId: prescriberUser.id,
    });
    const mission = await buildMission({
      prescriberId: prescriberProfile.id,
      status: MissionStatus.AVAILABLE_IN_PHARMACY,
    });
    const mealPlan = await buildMealPlan({
      missionId: mission.id,
      status: PlanStatus.UPLOADED,
    });
    await buildMealPlanVersion({ mealPlanId: mealPlan.id });
    const payment = await buildPayment({
      missionId: mission.id,
      status: PaymentStatus.PAID,
    });
    await buildPrintLog({
      mealPlanId: mealPlan.id,
      paymentId: payment.id,
      pharmacyId: pharmacy.id,
      deliveredToPatient: false,
    });

    await confirmPickup(mission.id, user.id, AUDIT_CTX, deps());

    const notifications = await db.orm.public.Notification.where({
      recipientId: prescriberUser.id,
      type: NotificationType.PICKUP_CONFIRMED,
    }).all();

    expect(notifications).toHaveLength(1);
    expect(notifications[0]?.targetId).toBe(mission.id);
    expect(notifications[0]?.targetType).toBe('mission');
    expect(notifications[0]?.deduplicationKey).toBe(
      `${NotificationType.PICKUP_CONFIRMED}:${mission.id}:${prescriberUser.id}`,
    );
    expect(notifications[0]?.title).toBe('Plan retiré');
    expect(notifications[0]?.body).toContain(mission.missionNumber);
    expect(notifications[0]?.body).not.toContain(mission.withdrawalCode);
  });

  it('ne notifie pas si le retrait était déjà confirmé', async () => {
    const { user, pharmacy } = await pharmacyUserSetup();
    const prescriberUser = await buildUser({ role: UserRole.NUTRITIONIST });
    const prescriberProfile = await buildNutritionistProfile({
      userId: prescriberUser.id,
    });
    const mission = await buildMission({
      prescriberId: prescriberProfile.id,
      status: MissionStatus.AVAILABLE_IN_PHARMACY,
    });
    const mealPlan = await buildMealPlan({
      missionId: mission.id,
      status: PlanStatus.UPLOADED,
    });
    await buildMealPlanVersion({ mealPlanId: mealPlan.id });
    const payment = await buildPayment({
      missionId: mission.id,
      status: PaymentStatus.PAID,
    });
    const currentDeps = deps();
    await buildPrintLog({
      mealPlanId: mealPlan.id,
      paymentId: payment.id,
      pharmacyId: pharmacy.id,
      deliveredToPatient: true,
      deliveredAt: Temporal.Instant.fromEpochMilliseconds(
        currentDeps.clock.now().getTime(),
      ),
    });

    await confirmPickup(mission.id, user.id, AUDIT_CTX, currentDeps);

    const notifications = await db.orm.public.Notification.where({
      type: NotificationType.PICKUP_CONFIRMED,
    }).all();

    expect(notifications).toHaveLength(0);
  });
});

describeDatabase('pharmacies.service — reprintWithdrawal', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('refuse réimpression si pas de premier tirage', async () => {
    const { user } = await pharmacyUserSetup();
    const mission = await buildMission();
    await buildMealPlan({ missionId: mission.id });

    const error = await expectError(
      reprintWithdrawal(
        mission.id,
        user.id,
        { paymentMethod: PaymentMethod.CASH },
        AUDIT_CTX,
        deps(),
      ),
      BusinessRuleViolation,
    );

    expect(error.statusCode).toBe(422);
    expect(error.details).toEqual({ rule: 'INITIAL_PRINT_REQUIRED' });
  });

  it('refuse la réimpression avant paiement si le dernier exemplaire n’a pas été remis', async () => {
    const { user, pharmacy } = await pharmacyUserSetup();
    const mission = await buildMission();
    const mealPlan = await buildMealPlan({ missionId: mission.id });
    const initialPayment = await buildPayment({
      missionId: mission.id,
      status: PaymentStatus.PAID,
    });
    await buildPrintLog({
      mealPlanId: mealPlan.id,
      paymentId: initialPayment.id,
      pharmacyId: pharmacy.id,
      deliveredToPatient: false,
    });

    const paymentIdsBefore = new Set(
      (await db.orm.public.Payment.where({ missionId: mission.id }).all()).map(
        (payment) => payment.id,
      ),
    );
    const splitIdsBefore = new Set(
      (await db.orm.public.RevenueSplit.all()).map((split) => split.id),
    );

    const error = await expectError(
      reprintWithdrawal(
        mission.id,
        user.id,
        { paymentMethod: PaymentMethod.CASH },
        AUDIT_CTX,
        deps(),
      ),
      BusinessRuleViolation,
    );

    const paymentIdsAfter = new Set(
      (await db.orm.public.Payment.where({ missionId: mission.id }).all()).map(
        (payment) => payment.id,
      ),
    );
    const splitIdsAfter = new Set(
      (await db.orm.public.RevenueSplit.all()).map((split) => split.id),
    );

    expect(
      [...paymentIdsAfter].filter((id) => !paymentIdsBefore.has(id)),
    ).toEqual([]);
    expect([...splitIdsAfter].filter((id) => !splitIdsBefore.has(id))).toEqual(
      [],
    );
    expect(error.statusCode).toBe(422);
    expect(error.code).toBe('BUSINESS_RULE_VIOLATION');
    expect(error.details).toEqual({ rule: 'PREVIOUS_PRINT_NOT_DELIVERED' });
  });

  it('crée un paiement de réimpression si le premier exemplaire a été remis', async () => {
    const { user, pharmacy } = await pharmacyUserSetup();
    const mission = await buildMission();
    const mealPlan = await buildMealPlan({ missionId: mission.id });
    await buildMealPlanVersion({ mealPlanId: mealPlan.id });
    const payment1 = await buildPayment({
      missionId: mission.id,
      status: PaymentStatus.PAID,
    });
    await buildPrintLog({
      mealPlanId: mealPlan.id,
      paymentId: payment1.id,
      pharmacyId: pharmacy.id,
      deliveredToPatient: true,
    });

    const result = await reprintWithdrawal(
      mission.id,
      user.id,
      { paymentMethod: PaymentMethod.CASH },
      AUDIT_CTX,
      deps(),
    );

    const payments = await db.orm.public.Payment.where({
      missionId: mission.id,
    }).all();
    const reprintPayment = payments.find((payment) => payment.isReprint);
    const splits = reprintPayment
      ? await db.orm.public.RevenueSplit.where({
          paymentId: reprintPayment.id,
        }).all()
      : [];

    expect(result.copyNumber).toBe(2);
    expect(payments).toHaveLength(2);
    expect(reprintPayment).toBeDefined();
    expect(splits).toHaveLength(3);
  });

  it('refuse une réimpression après expiration sans créer de paiement', async () => {
    const { user, pharmacy } = await pharmacyUserSetup();
    const mission = await buildMission({
      pickupExpirationDate: Temporal.Instant.from('2026-11-05T09:59:59Z'),
    });
    const mealPlan = await buildMealPlan({ missionId: mission.id });
    await buildMealPlanVersion({ mealPlanId: mealPlan.id });
    const payment = await buildPayment({
      missionId: mission.id,
      status: PaymentStatus.PAID,
    });
    await buildPrintLog({
      mealPlanId: mealPlan.id,
      paymentId: payment.id,
      pharmacyId: pharmacy.id,
      deliveredToPatient: true,
    });

    const error = await expectError(
      reprintWithdrawal(
        mission.id,
        user.id,
        { paymentMethod: PaymentMethod.CASH },
        AUDIT_CTX,
        deps(),
      ),
      BusinessRuleViolation,
    );

    expect(error.message).toBe(
      'La date limite de retrait de ce plan alimentaire est dépassée. Le paiement, les impressions et les réimpressions ne sont plus autorisés.',
    );
    expect(error.details).toEqual({ rule: 'PICKUP_EXPIRED' });
    expect(
      await db.orm.public.Payment.where({ missionId: mission.id }).all(),
    ).toHaveLength(1);
  });

  it('annule le paiement et ses répartitions si la création du tirage échoue', async () => {
    const { user, pharmacy } = await pharmacyUserSetup();
    const mission = await buildMission();
    const mealPlan = await buildMealPlan({ missionId: mission.id });
    await buildMealPlanVersion({ mealPlanId: mealPlan.id });
    const initialPayment = await buildPayment({
      missionId: mission.id,
      status: PaymentStatus.PAID,
    });
    await buildPrintLog({
      mealPlanId: mealPlan.id,
      paymentId: initialPayment.id,
      pharmacyId: pharmacy.id,
      deliveredToPatient: true,
    });

    const paymentIdsBefore = new Set(
      (await db.orm.public.Payment.where({ missionId: mission.id }).all()).map(
        (payment) => payment.id,
      ),
    );
    const splitIdsBefore = new Set(
      (await db.orm.public.RevenueSplit.all()).map((split) => split.id),
    );
    const originalTransaction = db.transaction.bind(db);
    const transactionSpy = spyOn(db, 'transaction').mockImplementation(
      (callback) =>
        originalTransaction(async (tx) => {
          const printLogCreateSpy = spyOn(
            tx.orm.public.PrintLog,
            'create',
          ).mockRejectedValue(
            new Error('Échec simulé de création du PrintLog'),
          );

          try {
            return await callback(tx);
          } finally {
            printLogCreateSpy.mockRestore();
          }
        }),
    );

    try {
      const error = await expectError(
        reprintWithdrawal(
          mission.id,
          user.id,
          { paymentMethod: PaymentMethod.CASH },
          AUDIT_CTX,
          deps(),
        ),
        Error,
      );
      expect(error.message).toBe('Échec simulé de création du PrintLog');
    } finally {
      transactionSpy.mockRestore();
    }

    const paymentIdsAfter = new Set(
      (await db.orm.public.Payment.where({ missionId: mission.id }).all()).map(
        (payment) => payment.id,
      ),
    );
    const splitIdsAfter = new Set(
      (await db.orm.public.RevenueSplit.all()).map((split) => split.id),
    );

    expect(
      [...paymentIdsAfter].filter((id) => !paymentIdsBefore.has(id)),
    ).toEqual([]);
    expect([...splitIdsAfter].filter((id) => !splitIdsBefore.has(id))).toEqual(
      [],
    );
  });

  it("lève ForbiddenError si pas d'officine active", async () => {
    const user = await buildUser({ role: UserRole.PHARMACY });
    const mission = await buildMission();

    await expectError(
      reprintWithdrawal(
        mission.id,
        user.id,
        { paymentMethod: PaymentMethod.CASH },
        AUDIT_CTX,
        deps(),
      ),
      ForbiddenError,
    );
  });
});

describeDatabase('pharmacies.service — getPharmacyHistory', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it("liste l'historique d'impression de l'officine", async () => {
    const { user, pharmacy } = await pharmacyUserSetup();
    const mission1 = await buildMission();
    const mealPlan1 = await buildMealPlan({ missionId: mission1.id });
    const payment1 = await buildPayment({ missionId: mission1.id });
    await buildPrintLog({
      mealPlanId: mealPlan1.id,
      paymentId: payment1.id,
      pharmacyId: pharmacy.id,
    });

    const history = await getPharmacyHistory(user.id, {});

    expect(history.items).toHaveLength(1);
    expect(history.items[0]?.planNumber).toBe(mealPlan1.planNumber);
  });

  it('pagine les résultats', async () => {
    const { user, pharmacy } = await pharmacyUserSetup();

    const createHistoryEntry = async () => {
      const mission = await buildMission();
      const mealPlan = await buildMealPlan({ missionId: mission.id });
      const payment = await buildPayment({ missionId: mission.id });
      return buildPrintLog({
        mealPlanId: mealPlan.id,
        paymentId: payment.id,
        pharmacyId: pharmacy.id,
      });
    };

    await Promise.all([
      createHistoryEntry(),
      createHistoryEntry(),
      createHistoryEntry(),
    ]);

    const page1 = await getPharmacyHistory(user.id, { limit: 2 });

    expect(page1.items).toHaveLength(2);
    expect(page1.pagination).toEqual({ limit: 2, total: 3 });
    expect(page1.nextCursor).not.toBeNull();
  });

  it('charge les relations de chaque entrée sans requêtes séparées', async () => {
    const { user, pharmacy } = await pharmacyUserSetup();

    const createHistoryEntry = async () => {
      const mission = await buildMission();
      const mealPlan = await buildMealPlan({ missionId: mission.id });
      const payment = await buildPayment({ missionId: mission.id });
      return buildPrintLog({
        mealPlanId: mealPlan.id,
        paymentId: payment.id,
        pharmacyId: pharmacy.id,
      });
    };

    await Promise.all([
      createHistoryEntry(),
      createHistoryEntry(),
      createHistoryEntry(),
    ]);

    const mealPlanWhereSpy = spyOn(db.orm.public.MealPlan, 'where');
    const missionWhereSpy = spyOn(db.orm.public.Mission, 'where');
    const paymentWhereSpy = spyOn(db.orm.public.Payment, 'where');

    try {
      const history = await getPharmacyHistory(user.id, { limit: 3 });

      expect(history.items).toHaveLength(3);
      expect(mealPlanWhereSpy).not.toHaveBeenCalled();
      expect(missionWhereSpy).not.toHaveBeenCalled();
      expect(paymentWhereSpy).not.toHaveBeenCalled();
    } finally {
      mealPlanWhereSpy.mockRestore();
      missionWhereSpy.mockRestore();
      paymentWhereSpy.mockRestore();
    }
  });

  it('retourne items vides si aucun historique', async () => {
    const { user } = await pharmacyUserSetup();

    const history = await getPharmacyHistory(user.id, {});

    expect(history.items).toHaveLength(0);
    expect(history.nextCursor).toBeNull();
  });
});
