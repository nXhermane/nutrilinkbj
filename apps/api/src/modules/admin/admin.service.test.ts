import { beforeEach, describe, expect, it } from 'bun:test';

import {
  DisputeStatus,
  MissionStatus,
  MissionType,
  PaymentStatus,
  SplitStatus,
  UserRole,
  UserStatus,
} from '@nutrilink/database';

import { db } from '../../lib/db';
import { ValidationError } from '../../lib/errors';
import {
  buildDispute,
  buildPayment,
  buildRevenueSplit,
} from '../../test/billing-builders';
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import { buildMission } from '../../test/missions-builders';
import { buildNutritionistProfile } from '../../test/profiles-builders';
import { getAdminAlerts, getAdminMetrics } from './admin.service';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const inst = (iso: string) => Temporal.Instant.from(iso);

describe('getAdminMetrics — validation de la période', () => {
  it('rejette une date calendaire invalide', async () => {
    await expect(
      getAdminMetrics({ start: '2026-13-01', end: '2026-13-02' }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejette une plage inversée', async () => {
    await expect(
      getAdminMetrics({ start: '2026-10-24', end: '2026-10-22' }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejette une plage de plus de 90 jours', async () => {
    await expect(
      getAdminMetrics({ start: '2026-01-01', end: '2026-04-11' }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});

describeDatabase('getAdminMetrics — agrégats journaliers', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('renvoie un bucket par jour UTC, y compris les jours sans activité', async () => {
    const result = await getAdminMetrics({
      start: '2026-10-22',
      end: '2026-10-24',
    });

    expect(result.daily.map((day) => day.date)).toEqual([
      '2026-10-22',
      '2026-10-23',
      '2026-10-24',
    ]);
    expect(result.daily.every((day) => day.missions === 0)).toBe(true);
    expect(result.daily.every((day) => day.platformFee === 0)).toBe(true);
  });

  it('agrège les missions de tous types et les frais de plateforme payés par jour', async () => {
    await buildMission({
      type: MissionType.PUBLIC,
      createdAt: inst('2026-10-22T08:00:00Z'),
    });
    await buildMission({
      type: MissionType.PRIVATE,
      createdAt: inst('2026-10-23T18:00:00Z'),
    });
    await buildMission({ createdAt: inst('2026-10-25T08:00:00Z') });

    await buildPayment({
      paidAt: inst('2026-10-22T09:00:00Z'),
      platformFee: 1500,
      status: PaymentStatus.PAID,
    });
    await buildPayment({
      paidAt: inst('2026-10-22T20:00:00Z'),
      platformFee: 500,
      status: PaymentStatus.DISTRIBUTED,
    });
    await buildPayment({
      paidAt: inst('2026-10-23T09:00:00Z'),
      platformFee: 2000,
      status: PaymentStatus.PENDING,
    });
    await buildPayment({
      paidAt: inst('2026-10-23T10:00:00Z'),
      platformFee: 3000,
      status: PaymentStatus.REFUNDED,
    });
    await buildPayment({
      paidAt: inst('2026-10-23T11:00:00Z'),
      platformFee: 4000,
      status: PaymentStatus.DISPUTED,
    });
    await buildPayment({
      paidAt: inst('2026-10-25T09:00:00Z'),
      platformFee: 9999,
      status: PaymentStatus.PAID,
    });

    const result = await getAdminMetrics({
      start: '2026-10-22',
      end: '2026-10-24',
    });

    expect(result.daily).toEqual([
      { date: '2026-10-22', platformFee: 2000, missions: 1 },
      { date: '2026-10-23', platformFee: 0, missions: 1 },
      { date: '2026-10-24', platformFee: 0, missions: 0 },
    ]);
    expect(result.totals).toMatchObject({
      platformFee: 2000,
      missions: 2,
      newAccounts: 0,
      newDisputes: 0,
      previousPlatformFee: 0,
    });
  });

  it('inclut le début de plage et exclut le jour suivant la fin', async () => {
    await buildMission({ createdAt: inst('2026-10-22T00:00:00Z') });
    await buildMission({ createdAt: inst('2026-10-25T00:00:00Z') });
    await buildPayment({
      paidAt: inst('2026-10-22T00:00:00Z'),
      platformFee: 1200,
      status: PaymentStatus.PAID,
    });
    await buildPayment({
      paidAt: inst('2026-10-25T00:00:00Z'),
      platformFee: 800,
      status: PaymentStatus.PAID,
    });

    const result = await getAdminMetrics({
      start: '2026-10-22',
      end: '2026-10-24',
    });

    expect(result.totals).toMatchObject({
      platformFee: 1200,
      missions: 1,
      newAccounts: 0,
      newDisputes: 0,
      previousPlatformFee: 0,
    });
  });

  it('ne compte que les nouveaux comptes nutritionnistes et pharmaciens de la plage', async () => {
    await buildUser({
      role: UserRole.NUTRITIONIST,
      createdAt: inst('2026-10-22T08:00:00Z'),
    });
    await buildUser({
      role: UserRole.PHARMACY,
      createdAt: inst('2026-10-23T08:00:00Z'),
    });
    await buildUser({
      role: UserRole.ADMIN,
      createdAt: inst('2026-10-22T09:00:00Z'),
    });
    await buildUser({
      role: UserRole.NUTRITIONIST,
      createdAt: inst('2026-10-25T08:00:00Z'),
    });

    const result = await getAdminMetrics({
      start: '2026-10-22',
      end: '2026-10-24',
    });

    expect(result.totals.newAccounts).toBe(2);
  });

  it('calcule la référence de la période précédente et les stocks instantanés', async () => {
    const periode = { start: '2026-10-22', end: '2026-10-24' };

    await buildPayment({
      paidAt: inst('2026-10-20T09:00:00Z'),
      platformFee: 3000,
      status: PaymentStatus.PAID,
    });
    await buildPayment({
      paidAt: inst('2026-10-22T09:00:00Z'),
      platformFee: 1500,
      status: PaymentStatus.PAID,
    });

    await buildDispute({
      openedAt: inst('2026-10-22T10:00:00Z'),
      status: DisputeStatus.RESOLVED,
    });
    await buildDispute({
      openedAt: inst('2026-10-23T10:00:00Z'),
      status: DisputeStatus.OPEN,
    });
    await buildDispute({
      openedAt: inst('2026-10-21T10:00:00Z'),
      status: DisputeStatus.OPEN,
    });
    await buildDispute({
      openedAt: inst('2026-10-25T10:00:00Z'),
      status: DisputeStatus.OPEN,
    });

    const mission = await buildMission({ status: MissionStatus.CANCELLED });
    const baseline = await getAdminMetrics(periode);

    await db.orm.public.Mission.where({ id: mission.id }).update({
      status: MissionStatus.OPEN,
    });
    await buildUser({ role: UserRole.PHARMACY, status: UserStatus.ACTIVE });
    await buildUser({
      role: UserRole.NUTRITIONIST,
      status: UserStatus.SUSPENDED,
    });

    const result = await getAdminMetrics(periode);

    expect(result.totals.platformFee).toBe(1500);
    expect(result.totals.previousPlatformFee).toBe(3000);
    expect(result.totals.newDisputes).toBe(2);
    expect(result.totals.openMissions).toBe(baseline.totals.openMissions + 1);
    expect(result.totals.activeAccounts).toBe(
      baseline.totals.activeAccounts + 1,
    );
  });
});

describeDatabase(
  'getAdminAlerts — compteurs indépendants de la période',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('ne compte que les profils non vérifiés, les splits dus et les litiges ouverts', async () => {
      await buildRevenueSplit({ status: SplitStatus.DUE });
      await buildRevenueSplit({ status: SplitStatus.DUE });
      await buildRevenueSplit({ status: SplitStatus.PAID });

      await buildDispute({ status: DisputeStatus.OPEN });
      await buildDispute({ status: DisputeStatus.UNDER_REVIEW });
      await buildDispute({ status: DisputeStatus.RESOLVED });
      await buildDispute({ status: DisputeStatus.DISMISSED });

      // Les builders créent des profils de dépendance : on mesure après eux.
      const baseline = await getAdminAlerts();
      expect(baseline.dueSplits).toBe(2);
      expect(baseline.openDisputes).toBe(2);
      expect(baseline.unhandledDisputes).toBe(1);

      const pendingA = await buildUser();
      const pendingB = await buildUser();
      const verified = await buildUser();
      await buildNutritionistProfile({
        userId: pendingA.id,
        isVerified: false,
      });
      await buildNutritionistProfile({
        userId: pendingB.id,
        isVerified: false,
      });
      await buildNutritionistProfile({ userId: verified.id, isVerified: true });

      const result = await getAdminAlerts();

      expect(result.pendingVerifications).toBe(
        baseline.pendingVerifications + 2,
      );
      expect(result.dueSplits).toBe(2);
      expect(result.openDisputes).toBe(2);
      expect(result.unhandledDisputes).toBe(1);
    });
  },
);
