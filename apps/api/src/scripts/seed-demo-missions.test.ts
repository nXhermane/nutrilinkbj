import { describe, expect, it } from 'bun:test';

import { MissionStatus, MissionType } from '@nutrilink/database';

import { calculateFees } from '../modules/billing/billing.pricing';
import { DEMO_NUTRITIONISTS } from './seed-demo-accounts';
import {
  buildMissionPayment,
  getDemoPlanIdentifiers,
  getDemoPrintIdentifiers,
  getMissionPaymentSplits,
} from './seed-demo-missions';
import {
  DEMO_APPLICATIONS,
  DEMO_DISPUTES,
  DEMO_MESSAGES,
  DEMO_MISSIONS,
  DEMO_PATIENTS,
  DEMO_PAYMENTS,
  DEMO_PLANS,
  DEMO_PRINTS,
  DEMO_REPORTS,
  DEMO_REVIEWS,
} from './seed-demo-missions.fixtures';

const toUserId = (profileId: string): string =>
  profileId.replace('demo-nutritionist-', 'demo-user-nutritionist-');

const getMission = (id: string) => {
  const mission = DEMO_MISSIONS.find((item) => item.id === id);
  if (!mission)
    throw new Error(`Mission introuvable dans les fixtures : ${id}`);
  return mission;
};

describe('seed-demo-missions — couverture des statuts', () => {
  it('couvre les 11 statuts de mission du backend', () => {
    const covered = new Set(DEMO_MISSIONS.map((mission) => mission.status));

    expect([...covered].toSorted()).toEqual(
      Object.values(MissionStatus).toSorted(),
    );
  });

  it('contient au moins une mission publique et une mission privée par état pertinent', () => {
    const privateStatuses = new Set(
      DEMO_MISSIONS.filter(
        (mission) => mission.type === MissionType.PRIVATE,
      ).map((mission) => mission.status),
    );

    for (const status of [
      MissionStatus.AWAITING_REPORT,
      MissionStatus.IN_PROGRESS,
      MissionStatus.AVAILABLE_IN_PHARMACY,
      MissionStatus.PICKED_UP,
    ]) {
      expect(privateStatuses.has(status)).toBe(true);
    }
  });
});

describe('seed-demo-missions — unicité et cohérence', () => {
  it('utilise des numéros de mission et des codes de retrait uniques', () => {
    const missionNumbers = DEMO_MISSIONS.map((item) => item.missionNumber);
    const withdrawalCodes = DEMO_MISSIONS.map((item) => item.withdrawalCode);

    expect(new Set(missionNumbers).size).toBe(missionNumbers.length);
    expect(new Set(withdrawalCodes).size).toBe(withdrawalCodes.length);
  });

  it('utilise des numéros de patient uniques', () => {
    const uniqueNumbers = DEMO_PATIENTS.map((item) => item[1]);

    expect(new Set(uniqueNumbers).size).toBe(uniqueNumbers.length);
  });

  it('respecte l’ordre strict des dates de mission', () => {
    for (const mission of DEMO_MISSIONS) {
      expect(mission.submissionDeadlineHour).toBeGreaterThan(
        mission.createdAtHour,
      );
      expect(mission.pickupDateHour).toBeGreaterThan(
        mission.submissionDeadlineHour,
      );
      expect(mission.pickupExpirationDateHour).toBeGreaterThan(
        mission.pickupDateHour,
      );

      if (mission.applicationsDeadlineHour !== null) {
        expect(mission.applicationsDeadlineHour).toBeGreaterThan(
          mission.createdAtHour,
        );
        expect(mission.submissionDeadlineHour).toBeGreaterThan(
          mission.applicationsDeadlineHour,
        );
      } else {
        expect(mission.type).toBe(MissionType.PRIVATE);
      }
    }
  });

  it('applique les invariants public/privé sur l’exécutant et les honoraires', () => {
    for (const mission of DEMO_MISSIONS) {
      if (mission.type === MissionType.PUBLIC) {
        expect(mission.applicationsDeadlineHour).not.toBeNull();
        if (
          mission.status === MissionStatus.OPEN ||
          mission.status === MissionStatus.APPLICATIONS_RECEIVED ||
          mission.status === MissionStatus.CANCELLED ||
          mission.status === MissionStatus.EXPIRED
        ) {
          expect(mission.executorId).toBeNull();
          expect(mission.fixedFee).toBeNull();
        } else {
          expect(mission.executorId).not.toBeNull();
          expect(mission.fixedFee).not.toBeNull();
        }
      } else {
        expect(mission.applicationsDeadlineHour).toBeNull();
        expect(mission.executorId).toBe(mission.prescriberId);
        expect(mission.fixedFee).not.toBeNull();
      }
    }
  });

  it('n’attache un compte rendu qu’à partir de IN_PROGRESS', () => {
    for (const mission of DEMO_MISSIONS) {
      const hasReport = mission.reportId !== null;
      const beforeReport: MissionStatus[] = [
        MissionStatus.OPEN,
        MissionStatus.APPLICATIONS_RECEIVED,
        MissionStatus.AWAITING_REPORT,
        MissionStatus.CANCELLED,
        MissionStatus.EXPIRED,
      ];
      const pastAwaitingReport = !beforeReport.includes(mission.status);

      if (pastAwaitingReport) {
        expect(hasReport).toBe(true);
      }
      if (hasReport) {
        const report = DEMO_REPORTS.find(
          (item) => item.id === mission.reportId,
        );
        expect(report?.patientId).toBe(mission.patientId);
      }
    }
  });

  it('n’attache de plan qu’aux missions qui l’exigent', () => {
    const statusesWithPlan = new Set<MissionStatus>([
      MissionStatus.PLAN_SUBMITTED,
      MissionStatus.PLAN_VALIDATED,
      MissionStatus.AVAILABLE_IN_PHARMACY,
      MissionStatus.PICKED_UP,
      MissionStatus.IN_DISPUTE,
    ]);
    const plannedMissionIds = new Set<string>(
      DEMO_PLANS.map((plan) => plan.missionId),
    );

    for (const mission of DEMO_MISSIONS) {
      expect(plannedMissionIds.has(mission.id)).toBe(
        statusesWithPlan.has(mission.status),
      );
    }
  });

  it('ne marque comme livré que les plans des missions retirées', () => {
    for (const plan of DEMO_PLANS) {
      const mission = getMission(plan.missionId);
      const isPickedUp = mission.status === MissionStatus.PICKED_UP;

      expect(plan.firstDeliveredAtHour !== null).toBe(isPickedUp);
    }
  });
});

describe('seed-demo-missions — facturation et impression', () => {
  it('calcule les montants avec calculateFees et trois répartitions par paiement', () => {
    for (const fixture of DEMO_PAYMENTS) {
      const payment = buildMissionPayment(fixture);
      const expected = calculateFees({
        missionFee: getMission(fixture[0]).fixedFee ?? 0,
        isReprint: false,
      });

      expect(payment.missionFee).toBe(expected.missionFee);
      expect(payment.printingFee).toBe(expected.printingFee);
      expect(payment.platformFee).toBe(expected.platformFee);
      expect(payment.pharmacyFee).toBe(expected.pharmacyFee);
      expect(payment.totalAmount).toBe(expected.totalAmount);

      const splits = getMissionPaymentSplits(payment);
      expect(splits).toHaveLength(3);
      expect(splits.reduce((total, split) => total + split.amount, 0)).toBe(
        payment.totalAmount,
      );
      expect(
        splits
          .map((split) => split.recipientType)
          .toSorted()
          .join(','),
      ).toBe('EXECUTOR,PHARMACY,PLATFORM');
    }
  });

  it('exige un paiement et une impression avant le retrait', () => {
    const paidMissionIds = new Set(DEMO_PAYMENTS.map((item) => item[0]));
    const printedMissionIds = new Set(DEMO_PRINTS.map((item) => item[0]));

    for (const mission of DEMO_MISSIONS) {
      if (
        mission.status === MissionStatus.PICKED_UP ||
        mission.status === MissionStatus.IN_DISPUTE
      ) {
        expect(paidMissionIds.has(mission.id)).toBe(true);
        expect(printedMissionIds.has(mission.id)).toBe(true);
      }
    }

    for (const print of DEMO_PRINTS) {
      const payment = DEMO_PAYMENTS.find((item) => item[0] === print[0]);
      expect(payment).toBeDefined();
      expect(getDemoPrintIdentifiers(print).paymentId).toBe(
        `demo-payment-${print[0].slice(-3)}`,
      );
      // L'impression survient après le paiement (offset horaire plus récent).
      expect(print[3]).toBeGreaterThanOrEqual(payment?.[5] ?? 0);
    }
  });

  it('utilise un chemin de stockage de plan conforme au périmètre de mission', () => {
    for (const plan of DEMO_PLANS) {
      const ids = getDemoPlanIdentifiers(plan);

      expect(ids.storagePath.startsWith(`meal-plans/${plan.missionId}/`)).toBe(
        true,
      );
      expect(ids.storagePath.endsWith('.pdf')).toBe(true);
      expect(ids.checksum).toHaveLength(64);
    }
  });
});

describe('seed-demo-missions — avis, messages et litige', () => {
  it('n’ajoute un avis publié que sur une mission publique retirée', () => {
    for (const review of DEMO_REVIEWS) {
      const mission = getMission(review.missionId);

      expect(mission.type).toBe(MissionType.PUBLIC);
      expect(mission.status).toBe(MissionStatus.PICKED_UP);
      expect(mission.executorId).not.toBeNull();
    }
  });

  it('ne référence que des profils nutritionnistes existants', () => {
    const nutritionistIds = new Set<string>(
      DEMO_NUTRITIONISTS.map((nutritionist) => nutritionist.id),
    );
    const nutritionistUserIds = new Set<string>(
      DEMO_NUTRITIONISTS.map((nutritionist) => nutritionist.userId),
    );
    for (const message of DEMO_MESSAGES) {
      expect(nutritionistIds.has(message[1])).toBe(true);
      expect(nutritionistUserIds.has(toUserId(message[1]))).toBe(true);
    }
    for (const plan of DEMO_PLANS) {
      expect(nutritionistUserIds.has(toUserId(plan.uploadedByProfileId))).toBe(
        true,
      );
    }
  });

  it('ne référence que des candidatures sur des missions existantes', () => {
    const missionIds = new Set(DEMO_MISSIONS.map((mission) => mission.id));

    for (const application of DEMO_APPLICATIONS) {
      expect(missionIds.has(application[1])).toBe(true);
      expect(application[3]).toBeGreaterThan(0);
    }
  });

  it('ouvre un litige sur la seule mission IN_DISPUTE', () => {
    const disputedMissions = DEMO_MISSIONS.filter(
      (mission) => mission.status === MissionStatus.IN_DISPUTE,
    );

    expect(disputedMissions).toHaveLength(1);
    expect(DEMO_DISPUTES).toHaveLength(1);
    expect(DEMO_DISPUTES[0]?.missionId).toBe(disputedMissions[0]?.id);
    expect(DEMO_DISPUTES[0]?.previousMissionStatus).toBe(
      MissionStatus.AVAILABLE_IN_PHARMACY,
    );
  });
});
