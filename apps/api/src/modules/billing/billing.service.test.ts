import { beforeEach, describe, expect, it } from 'bun:test';

import {
  DisputeStatus,
  MissionStatus,
  PaymentStatus,
  PaymentMethod,
  SplitStatus,
  UserRole,
  RecipientType,
} from '@nutrilink/database';
import { NotificationType } from '@nutrilink/database/enums';

import { db } from '../../lib/db';
import {
  BusinessRuleViolation,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../lib/errors';
import { FixedClock } from '../../providers/clock/fixed.provider';
import {
  buildDispute,
  buildPayment,
  buildRevenueSplit,
} from '../../test/billing-builders';
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import { buildMission } from '../../test/missions-builders';
import {
  buildNutritionistProfile,
  buildPharmacy,
} from '../../test/profiles-builders';
import {
  arbitrateDispute,
  listDistributions,
  listDisputes,
  markDistributionPaid,
  openDispute,
  recordCounterPayment,
} from './billing.service';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const AUDIT_CTX = {
  requestId: 'req-test',
  ipAddress: '203.0.113.20',
  userAgent: 'NutriLink-Test/1.0',
};

const clock = () => new FixedClock(new Date(Date.UTC(2026, 10, 5, 10, 0, 0)));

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

describeDatabase('billing.service — recordCounterPayment', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('enregistre un paiement et crée 3 splits (executor, pharmacy, platform)', async () => {
    const mission = await buildMission({
      fixedFee: 10000,
      status: MissionStatus.AVAILABLE_IN_PHARMACY,
    });
    const pharmacy = await buildPharmacy();
    const user = await buildUser({ role: UserRole.PHARMACY });

    const payment = await recordCounterPayment(
      mission.id,
      pharmacy.id,
      user.id,
      { paymentMethod: PaymentMethod.CASH },
      false,
      AUDIT_CTX,
      { clock: clock() },
    );

    expect(payment.status).toBe(PaymentStatus.PAID);
    expect(payment.isReprint).toBe(false);
    expect(payment.totalAmount).toBeGreaterThan(0);
    expect(payment.missionFee).toBe(10000); // fixedFee
    expect(payment.splits).toBeDefined();
    expect(payment.splits).toHaveLength(3);

    const splitsByType = payment.splits?.reduce(
      (acc, s) => {
        acc[s.recipientType] = s;
        return acc;
      },
      {} as Record<string, (typeof payment.splits)[0]>,
    );

    expect(splitsByType?.[RecipientType.EXECUTOR]).toBeDefined();
    expect(splitsByType?.[RecipientType.PHARMACY]).toBeDefined();
    expect(splitsByType?.[RecipientType.PLATFORM]).toBeDefined();

    // Tous au statut DUE initialement
    expect(payment.splits?.every((s) => s.status === SplitStatus.DUE)).toBe(
      true,
    );
  });

  it('refuse de créer un 2e paiement normal sur même mission', async () => {
    const mission = await buildMission();
    const pharmacy = await buildPharmacy();
    const user = await buildUser({ role: UserRole.PHARMACY });

    // Premier paiement
    const payment1 = await recordCounterPayment(
      mission.id,
      pharmacy.id,
      user.id,
      { paymentMethod: PaymentMethod.CASH },
      false,
      AUDIT_CTX,
      { clock: clock() },
    );

    expect(payment1.status).toBe(PaymentStatus.PAID);

    // Deuxième tentative de paiement normal : devrait retourner le premier
    const payment2 = await recordCounterPayment(
      mission.id,
      pharmacy.id,
      user.id,
      { paymentMethod: PaymentMethod.MOBILE_MONEY },
      false,
      AUDIT_CTX,
      { clock: clock() },
    );

    expect(payment2.id).toBe(payment1.id);
  });

  it('autorise un paiement de réimpression même si un paiement normal existe', async () => {
    const mission = await buildMission();
    const pharmacy = await buildPharmacy();
    const user = await buildUser({ role: UserRole.PHARMACY });

    // Paiement normal
    const payment1 = await recordCounterPayment(
      mission.id,
      pharmacy.id,
      user.id,
      { paymentMethod: PaymentMethod.CASH },
      false,
      AUDIT_CTX,
      { clock: clock() },
    );

    // Paiement de réimpression
    const payment2 = await recordCounterPayment(
      mission.id,
      pharmacy.id,
      user.id,
      { paymentMethod: PaymentMethod.CASH },
      true,
      AUDIT_CTX,
      { clock: clock() },
    );

    expect(payment2.id).not.toBe(payment1.id);
    expect(payment2.isReprint).toBe(true);
  });

  it('lève NotFoundError si mission inexistante', async () => {
    const user = await buildUser({ role: UserRole.PHARMACY });

    await expectError(
      recordCounterPayment(
        'invalid-mission-id',
        'pharm_test',
        user.id,
        { paymentMethod: PaymentMethod.CASH },
        false,
        AUDIT_CTX,
        { clock: clock() },
      ),
      NotFoundError,
    );
  });

  it('horodate le paiement avec clock fourni', async () => {
    const mission = await buildMission();
    const pharmacy = await buildPharmacy();
    const user = await buildUser({ role: UserRole.PHARMACY });
    const testClock = new FixedClock(
      new Date(Date.UTC(2026, 11, 25, 14, 30, 45)),
    );

    const payment = await recordCounterPayment(
      mission.id,
      pharmacy.id,
      user.id,
      { paymentMethod: PaymentMethod.CASH },
      false,
      AUDIT_CTX,
      { clock: testClock },
    );

    expect(payment.paidAt).toBe('2026-12-25T14:30:45Z');
  });

  it('journalise la création du paiement', async () => {
    const mission = await buildMission();
    const pharmacy = await buildPharmacy();
    const user = await buildUser({ role: UserRole.PHARMACY });

    const payment = await recordCounterPayment(
      mission.id,
      pharmacy.id,
      user.id,
      { paymentMethod: PaymentMethod.CASH },
      false,
      AUDIT_CTX,
      { clock: clock() },
    );

    const audit = await db.orm.public.AuditLog.where({
      action: 'billing.payment_recorded',
      resourceId: payment.id,
    }).first();

    expect(audit).toBeDefined();
    expect(audit?.userId).toBe(user.id);
  });

  it('notifie le nutritionniste payé lors de l’enregistrement du paiement', async () => {
    const nutritionistUser = await buildUser({
      role: UserRole.NUTRITIONIST,
    });
    const nutritionistProfile = await buildNutritionistProfile({
      userId: nutritionistUser.id,
    });
    const mission = await buildMission({
      fixedFee: 10000,
      status: MissionStatus.AVAILABLE_IN_PHARMACY,
      executorId: nutritionistProfile.id,
    });
    const pharmacy = await buildPharmacy();
    const cashier = await buildUser({ role: UserRole.PHARMACY });

    const payment = await recordCounterPayment(
      mission.id,
      pharmacy.id,
      cashier.id,
      { paymentMethod: PaymentMethod.CASH },
      false,
      AUDIT_CTX,
      { clock: clock() },
    );

    const notifications = await db.orm.public.Notification.where({
      recipientId: nutritionistUser.id,
      type: NotificationType.PAYMENT_PROCESSED,
    }).all();

    expect(notifications).toHaveLength(1);
    expect(notifications[0]?.targetId).toBe(mission.id);
    expect(notifications[0]?.targetType).toBe('mission');
    expect(notifications[0]?.deduplicationKey).toBe(
      `${NotificationType.PAYMENT_PROCESSED}:${payment.id}:${nutritionistUser.id}`,
    );
    expect(notifications[0]?.title).toBe('Paiement enregistré');
    expect(notifications[0]?.body).toContain(mission.missionNumber);
  });

  it('résout le prescripteur comme destinataire sans exécutant assigné', async () => {
    const nutritionistUser = await buildUser({
      role: UserRole.NUTRITIONIST,
    });
    const nutritionistProfile = await buildNutritionistProfile({
      userId: nutritionistUser.id,
    });
    const mission = await buildMission({
      prescriberId: nutritionistProfile.id,
      executorId: null,
      fixedFee: 10000,
      status: MissionStatus.AVAILABLE_IN_PHARMACY,
    });
    const pharmacy = await buildPharmacy();
    const cashier = await buildUser({ role: UserRole.PHARMACY });

    const payment = await recordCounterPayment(
      mission.id,
      pharmacy.id,
      cashier.id,
      { paymentMethod: PaymentMethod.CASH },
      false,
      AUDIT_CTX,
      { clock: clock() },
    );

    const executorSplit = await db.orm.public.RevenueSplit.where({
      paymentId: payment.id,
      recipientType: RecipientType.EXECUTOR,
    }).first();

    expect(executorSplit?.recipientId).toBe(nutritionistUser.id);
  });

  it('émet une notification distincte pour chaque paiement de réimpression', async () => {
    const nutritionistUser = await buildUser({
      role: UserRole.NUTRITIONIST,
    });
    const nutritionistProfile = await buildNutritionistProfile({
      userId: nutritionistUser.id,
    });
    const mission = await buildMission({
      fixedFee: 10000,
      status: MissionStatus.AVAILABLE_IN_PHARMACY,
      executorId: nutritionistProfile.id,
    });
    const pharmacy = await buildPharmacy();
    const cashier = await buildUser({ role: UserRole.PHARMACY });

    const payment1 = await recordCounterPayment(
      mission.id,
      pharmacy.id,
      cashier.id,
      { paymentMethod: PaymentMethod.CASH },
      false,
      AUDIT_CTX,
      { clock: clock() },
    );
    const payment2 = await recordCounterPayment(
      mission.id,
      pharmacy.id,
      cashier.id,
      { paymentMethod: PaymentMethod.CASH },
      true,
      AUDIT_CTX,
      { clock: clock() },
    );

    const notifications = await db.orm.public.Notification.where({
      recipientId: nutritionistUser.id,
      type: NotificationType.PAYMENT_PROCESSED,
    }).all();

    expect(notifications).toHaveLength(2);
    expect(notifications.map((n) => n.targetId)).toEqual([
      mission.id,
      mission.id,
    ]);
    expect(notifications.map((n) => n.deduplicationKey).toSorted()).toEqual(
      [
        `${NotificationType.PAYMENT_PROCESSED}:${payment1.id}:${nutritionistUser.id}`,
        `${NotificationType.PAYMENT_PROCESSED}:${payment2.id}:${nutritionistUser.id}`,
      ].toSorted(),
    );

    const normal = notifications.find(
      (n) =>
        n.deduplicationKey ===
        `${NotificationType.PAYMENT_PROCESSED}:${payment1.id}:${nutritionistUser.id}`,
    );
    const reprint = notifications.find(
      (n) =>
        n.deduplicationKey ===
        `${NotificationType.PAYMENT_PROCESSED}:${payment2.id}:${nutritionistUser.id}`,
    );
    expect(normal?.title).toBe('Paiement enregistré');
    expect(reprint?.title).toBe('Paiement de réimpression enregistré');
    expect(reprint?.body).toContain('réimpression');
  });
});

describeDatabase('billing.service — listDistributions', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('liste tous les splits en ordre chronologique décroissant', async () => {
    const split1 = await buildRevenueSplit({
      amount: 1000,
      status: SplitStatus.DUE,
    });
    const split2 = await buildRevenueSplit({
      amount: 2000,
      status: SplitStatus.PAID,
    });

    const result = await listDistributions({});

    expect(result.revenueSplits).toHaveLength(2);
    expect(result.revenueSplits[0]?.id).toBe(split2.id);
    expect(result.revenueSplits[1]?.id).toBe(split1.id);
  });

  it('filtre par statut', async () => {
    await buildRevenueSplit({ status: SplitStatus.DUE });
    await buildRevenueSplit({ status: SplitStatus.PAID });
    await buildRevenueSplit({ status: SplitStatus.DUE });

    const dueSplits = await listDistributions({ status: SplitStatus.DUE });

    expect(dueSplits.revenueSplits).toHaveLength(2);
    expect(
      dueSplits.revenueSplits.every((s) => s.status === SplitStatus.DUE),
    ).toBe(true);
  });

  it('filtre par type de destinataire', async () => {
    await buildRevenueSplit({ recipientType: RecipientType.EXECUTOR });
    await buildRevenueSplit({ recipientType: RecipientType.PHARMACY });

    const pharmacie = await listDistributions({
      recipientType: RecipientType.PHARMACY,
    });

    expect(pharmacie.revenueSplits).toHaveLength(1);
    expect(pharmacie.revenueSplits[0]?.recipientType).toBe(
      RecipientType.PHARMACY,
    );
  });

  it('pagine les résultats', async () => {
    const payment = await buildPayment();
    const now = Date.now();
    for (let i = 0; i < 55; i++) {
      // eslint-disable-next-line no-await-in-loop
      await buildRevenueSplit({
        paymentId: payment.id,
        amount: 1000 + i,
        createdAt: Temporal.Instant.fromEpochMilliseconds(now + (54 - i) * 100),
      });
    }

    const page1 = await listDistributions({ limit: 20 });

    expect(page1.revenueSplits).toHaveLength(20);
    expect(page1.nextCursor).not.toBeNull();

    const page2 = await listDistributions({
      limit: 20,
      cursor: page1.nextCursor!,
    });

    expect(page2.revenueSplits).toHaveLength(20);
    expect(page2.revenueSplits[0]?.id).not.toBe(page1.revenueSplits[0]?.id);
  });

  it('calcule le montant total des splits au statut DUE', async () => {
    await buildRevenueSplit({ amount: 5000, status: SplitStatus.DUE });
    await buildRevenueSplit({ amount: 3000, status: SplitStatus.DUE });
    await buildRevenueSplit({ amount: 2000, status: SplitStatus.PAID });

    const result = await listDistributions({});

    expect(result.totalDUEAmount).toBe(8000);
  });
});

describeDatabase('billing.service — markDistributionPaid', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('marque un split DUE comme PAID', async () => {
    const split = await buildRevenueSplit({ status: SplitStatus.DUE });
    const admin = await buildUser({ role: UserRole.ADMIN });

    const result = await markDistributionPaid(
      split.id,
      admin.id,
      { transferReference: 'TRF-123456' },
      AUDIT_CTX,
      { clock: clock() },
    );

    expect(result.status).toBe(SplitStatus.PAID);
    expect(result.transferReference).toBe('TRF-123456');
    expect(result.processedById).toBe(admin.id);
    expect(result.paidAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('refuse de marquer un split déjà PAID', async () => {
    const split = await buildRevenueSplit({ status: SplitStatus.PAID });
    const admin = await buildUser({ role: UserRole.ADMIN });

    await expectError(
      markDistributionPaid(
        split.id,
        admin.id,
        { transferReference: 'TRF-123456' },
        AUDIT_CTX,
        { clock: clock() },
      ),
      ConflictError,
    );
  });

  it('lève NotFoundError si split inexistant', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });

    await expectError(
      markDistributionPaid(
        'invalid-split-id',
        admin.id,
        { transferReference: 'TRF-123456' },
        AUDIT_CTX,
        { clock: clock() },
      ),
      NotFoundError,
    );
  });

  it('marque le paiement comme DISTRIBUTED si tous les splits sont PAID', async () => {
    const payment = await buildPayment({ status: PaymentStatus.PAID });
    await buildRevenueSplit({
      paymentId: payment.id,
      status: SplitStatus.PAID,
    });
    const split2 = await buildRevenueSplit({
      paymentId: payment.id,
      status: SplitStatus.DUE,
    });
    const admin = await buildUser({ role: UserRole.ADMIN });

    // Marquer le deuxième split
    await markDistributionPaid(
      split2.id,
      admin.id,
      { transferReference: 'TRF-789' },
      AUDIT_CTX,
      { clock: clock() },
    );

    const updatedPayment = await db.orm.public.Payment.where({
      id: payment.id,
    }).first();

    expect(updatedPayment?.status).toBe(PaymentStatus.DISTRIBUTED);
  });

  it('journalise le marquage', async () => {
    const split = await buildRevenueSplit({ status: SplitStatus.DUE });
    const admin = await buildUser({ role: UserRole.ADMIN });

    await markDistributionPaid(
      split.id,
      admin.id,
      { transferReference: 'TRF-555' },
      AUDIT_CTX,
      { clock: clock() },
    );

    const audit = await db.orm.public.AuditLog.where({
      action: 'billing.distribution_paid',
      resourceId: split.id,
    }).first();

    expect(audit).toBeDefined();
    expect(audit?.userId).toBe(admin.id);
  });
});

describeDatabase('billing.service — openDispute', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('crée un litige pour un nutritionniste légitime', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });
    const profile = await buildNutritionistProfile({ userId: user.id });
    const mission = await buildMission({
      prescriberId: profile.id,
      status: MissionStatus.IN_PROGRESS,
    });

    const dispute = await openDispute(
      mission.id,
      user.id,
      {
        reason: 'QUALITY_ISSUE',
        description: 'Le plan fourni était déficient',
      },
      AUDIT_CTX,
    );

    expect(dispute.missionId).toBe(mission.id);
    expect(dispute.openedById).toBe(user.id);
    expect(dispute.reason).toBe('QUALITY_ISSUE');
    expect(dispute.status).toBe(DisputeStatus.OPEN);
    expect(dispute.arbitratedById).toBeNull();
  });

  it('change le statut de mission en IN_DISPUTE', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });
    const profile = await buildNutritionistProfile({ userId: user.id });
    const mission = await buildMission({
      prescriberId: profile.id,
      status: MissionStatus.PLAN_VALIDATED,
    });

    await openDispute(
      mission.id,
      user.id,
      { reason: 'QUALITY_ISSUE', description: 'Problème détecté' },
      AUDIT_CTX,
    );

    const updatedMission = await db.orm.public.Mission.where({
      id: mission.id,
    }).first();

    expect(updatedMission?.status).toBe(MissionStatus.IN_DISPUTE);
  });

  it('marque les paiements PAID comme DISPUTED', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });
    const profile = await buildNutritionistProfile({ userId: user.id });
    const mission = await buildMission({
      prescriberId: profile.id,
      status: MissionStatus.AVAILABLE_IN_PHARMACY,
    });
    const payment = await buildPayment({
      missionId: mission.id,
      status: PaymentStatus.PAID,
    });

    await openDispute(
      mission.id,
      user.id,
      { reason: 'QUALITY_ISSUE', description: 'Problème' },
      AUDIT_CTX,
    );

    const updatedPayment = await db.orm.public.Payment.where({
      id: payment.id,
    }).first();

    expect(updatedPayment?.status).toBe(PaymentStatus.DISPUTED);
  });

  it("lève ForbiddenError si utilisateur n'a pas de profil nutritionniste", async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });
    const mission = await buildMission();

    await expectError(
      openDispute(
        mission.id,
        user.id,
        { reason: 'QUALITY_ISSUE', description: 'X' },
        AUDIT_CTX,
      ),
      ForbiddenError,
    );
  });

  it('lève BusinessRuleViolation si mission en statut non autorisé', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });
    const profile = await buildNutritionistProfile({ userId: user.id });
    const mission = await buildMission({
      prescriberId: profile.id,
      status: MissionStatus.CANCELLED,
    });

    await expectError(
      openDispute(
        mission.id,
        user.id,
        { reason: 'QUALITY_ISSUE', description: 'X' },
        AUDIT_CTX,
      ),
      BusinessRuleViolation,
    );
  });

  it('refuse 2 litiges ouverts simultanément sur même mission', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });
    const profile = await buildNutritionistProfile({ userId: user.id });
    const mission = await buildMission({
      prescriberId: profile.id,
      status: MissionStatus.IN_PROGRESS,
    });

    await openDispute(
      mission.id,
      user.id,
      { reason: 'QUALITY_ISSUE', description: 'Problème 1' },
      AUDIT_CTX,
    );

    // Mission reprise à statut IN_PROGRESS pour deuxième tentative (approx. reset)
    await db.orm.public.Mission.where({ id: mission.id }).update({
      status: MissionStatus.IN_PROGRESS,
    });

    await expectError(
      openDispute(
        mission.id,
        user.id,
        { reason: 'SUBMISSION_DELAY', description: 'Problème 2' },
        AUDIT_CTX,
      ),
      ConflictError,
    );
  });

  it("journalise l'ouverture du litige", async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });
    const profile = await buildNutritionistProfile({ userId: user.id });
    const mission = await buildMission({
      prescriberId: profile.id,
      status: MissionStatus.IN_PROGRESS,
    });

    const dispute = await openDispute(
      mission.id,
      user.id,
      { reason: 'QUALITY_ISSUE', description: 'X' },
      AUDIT_CTX,
    );

    const audit = await db.orm.public.AuditLog.where({
      action: 'billing.dispute_opened',
      resourceId: dispute.id,
    }).first();

    expect(audit).toBeDefined();
    expect(audit?.userId).toBe(user.id);
  });
});

describeDatabase('billing.service — arbitrateDispute', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('arbitre un litige OPEN et le marque RESOLVED', async () => {
    const dispute = await buildDispute({ status: DisputeStatus.OPEN });
    const admin = await buildUser({ role: UserRole.ADMIN });

    const result = await arbitrateDispute(
      dispute.id,
      admin.id,
      {
        status: DisputeStatus.RESOLVED,
        resolutionSummary: 'Remboursement partiel approuvé',
        hasRefundImpact: true,
      },
      AUDIT_CTX,
      { clock: clock() },
    );

    expect(result.status).toBe(DisputeStatus.RESOLVED);
    expect(result.resolutionSummary).toBe('Remboursement partiel approuvé');
    expect(result.hasRefundImpact).toBe(true);
    expect(result.arbitratedById).toBe(admin.id);
    expect(result.closedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('marque paiements DISPUTED comme REFUNDED si hasRefundImpact', async () => {
    const mission = await buildMission();
    const payment = await buildPayment({
      missionId: mission.id,
      status: PaymentStatus.DISPUTED,
    });
    const dispute = await buildDispute({
      missionId: mission.id,
      status: DisputeStatus.OPEN,
    });
    const admin = await buildUser({ role: UserRole.ADMIN });

    await arbitrateDispute(
      dispute.id,
      admin.id,
      {
        status: DisputeStatus.RESOLVED,
        resolutionSummary: 'Remboursement complet',
        hasRefundImpact: true,
      },
      AUDIT_CTX,
      { clock: clock() },
    );

    const updatedPayment = await db.orm.public.Payment.where({
      id: payment.id,
    }).first();

    expect(updatedPayment?.status).toBe(PaymentStatus.REFUNDED);
  });

  it('marque paiements DISPUTED comme PAID si pas de refund', async () => {
    const mission = await buildMission();
    const payment = await buildPayment({
      missionId: mission.id,
      status: PaymentStatus.DISPUTED,
    });
    const dispute = await buildDispute({
      missionId: mission.id,
      status: DisputeStatus.OPEN,
    });
    const admin = await buildUser({ role: UserRole.ADMIN });

    await arbitrateDispute(
      dispute.id,
      admin.id,
      {
        status: DisputeStatus.DISMISSED,
        resolutionSummary: 'Réclamation rejetée',
        hasRefundImpact: false,
      },
      AUDIT_CTX,
      { clock: clock() },
    );

    const updatedPayment = await db.orm.public.Payment.where({
      id: payment.id,
    }).first();

    expect(updatedPayment?.status).toBe(PaymentStatus.PAID);
  });

  it('rétablit mission en PICKED_UP si pickupCompletedAt existe', async () => {
    const now = Temporal.Instant.fromEpochMilliseconds(Date.now());
    const mission = await buildMission({
      status: MissionStatus.IN_DISPUTE,
      pickupCompletedAt: now,
    });
    const dispute = await buildDispute({
      missionId: mission.id,
      previousMissionStatus: MissionStatus.PICKED_UP,
      status: DisputeStatus.OPEN,
    });
    const admin = await buildUser({ role: UserRole.ADMIN });

    await arbitrateDispute(
      dispute.id,
      admin.id,
      {
        status: DisputeStatus.RESOLVED,
        resolutionSummary: 'Résolu',
        hasRefundImpact: false,
      },
      AUDIT_CTX,
      { clock: clock() },
    );

    const updatedMission = await db.orm.public.Mission.where({
      id: mission.id,
    }).first();

    expect(updatedMission?.status).toBe(MissionStatus.PICKED_UP);
  });

  it('lève NotFoundError si litige inexistant', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });

    await expectError(
      arbitrateDispute(
        'invalid-dispute-id',
        admin.id,
        {
          status: DisputeStatus.RESOLVED,
          resolutionSummary: 'X',
          hasRefundImpact: false,
        },
        AUDIT_CTX,
        { clock: clock() },
      ),
      NotFoundError,
    );
  });

  it("refuse d'arbitrer un litige déjà fermé", async () => {
    const dispute = await buildDispute({ status: DisputeStatus.RESOLVED });
    const admin = await buildUser({ role: UserRole.ADMIN });

    await expectError(
      arbitrateDispute(
        dispute.id,
        admin.id,
        {
          status: DisputeStatus.DISMISSED,
          resolutionSummary: 'X',
          hasRefundImpact: false,
        },
        AUDIT_CTX,
        { clock: clock() },
      ),
      ConflictError,
    );
  });

  it("journalise l'arbitrage", async () => {
    const dispute = await buildDispute({ status: DisputeStatus.OPEN });
    const admin = await buildUser({ role: UserRole.ADMIN });

    const result = await arbitrateDispute(
      dispute.id,
      admin.id,
      {
        status: DisputeStatus.RESOLVED,
        resolutionSummary: 'X',
        hasRefundImpact: true,
      },
      AUDIT_CTX,
      { clock: clock() },
    );

    const audit = await db.orm.public.AuditLog.where({
      action: 'billing.dispute_arbitrated',
      resourceId: result.id,
    }).first();

    expect(audit).toBeDefined();
    expect(audit?.userId).toBe(admin.id);
  });
});

describeDatabase('billing.service — listDisputes', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('liste tous les litiges en ordre décroissant par date', async () => {
    await buildDispute();
    const dispute2 = await buildDispute();

    const result = await listDisputes({});

    expect(result.disputes.length).toBeGreaterThanOrEqual(2);
    expect(result.disputes[0]?.id).toBe(dispute2.id);
  });

  it('filtre par statut', async () => {
    await buildDispute({ status: DisputeStatus.OPEN });
    await buildDispute({ status: DisputeStatus.RESOLVED });

    const open = await listDisputes({ status: DisputeStatus.OPEN });

    expect(open.disputes).toHaveLength(1);
    expect(open.disputes[0]?.status).toBe(DisputeStatus.OPEN);
  });

  it('filtre par missionId', async () => {
    const mission1 = await buildMission();
    const mission2 = await buildMission();
    await buildDispute({ missionId: mission1.id });
    await buildDispute({ missionId: mission2.id });

    const disputes = await listDisputes({ missionId: mission1.id });

    expect(disputes.disputes).toHaveLength(1);
    expect(disputes.disputes[0]?.missionId).toBe(mission1.id);
  });

  it('pagine correctement', async () => {
    const mission = await buildMission();
    const now = Date.now();
    for (let i = 0; i < 55; i++) {
      // eslint-disable-next-line no-await-in-loop
      await buildDispute({
        missionId: mission.id,
        openedAt: Temporal.Instant.fromEpochMilliseconds(now + (54 - i) * 100),
      });
    }

    const page1 = await listDisputes({ limit: 20 });

    expect(page1.disputes).toHaveLength(20);
    expect(page1.nextCursor).not.toBeNull();
  });
});
