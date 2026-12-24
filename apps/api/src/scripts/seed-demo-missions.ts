/*
 * Les écritures sont volontairement séquentielles : l'ordre respecte les clés
 * étrangères (patients → rapports → missions → plans → paiements → impressions)
 * et évite les conflits de verrouillage sur une même transaction PostgreSQL.
 */
/* eslint-disable eslint/no-await-in-loop */
import {
  ApplicationStatus,
  BudgetTier,
  DisputeStatus,
  Gender,
  MissionStatus,
  MissionType,
  PaymentMethod,
  PaymentStatus,
  PatientStatus,
  PlanStatus,
  PlanVersionStatus,
  ReportStatus,
  ReviewStatus,
  SplitStatus,
  type PaymentRow,
  type RecipientType,
} from '@nutrilink/database';

import type { DbClient } from '../lib/db';
import { calculateFees } from '../modules/billing/billing.pricing';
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

const REFERENCE_NOW = Date.now();
const toInstant = (hourOffset: number): Temporal.Instant =>
  Temporal.Instant.fromEpochMilliseconds(
    REFERENCE_NOW + hourOffset * 3_600_000,
  );
const toNullableInstant = (
  hourOffset: number | null,
): Temporal.Instant | null =>
  hourOffset === null ? null : toInstant(hourOffset);

type DemoPlan = (typeof DEMO_PLANS)[number];
type DemoPayment = (typeof DEMO_PAYMENTS)[number];
type DemoPrint = (typeof DEMO_PRINTS)[number];

function getMission(missionId: string) {
  const mission = DEMO_MISSIONS.find((item) => item.id === missionId);
  if (!mission) throw new Error(`Mission de démo introuvable : ${missionId}`);
  return mission;
}

function getExecutorId(missionId: string): string {
  const executorId = getMission(missionId).executorId;
  if (!executorId) {
    throw new Error(`Exécutant de mission de démo introuvable : ${missionId}`);
  }
  return executorId;
}

function profileToUserId(profileId: string): string {
  return profileId.replace('demo-nutritionist-', 'demo-user-nutritionist-');
}

export function buildMissionPayment(payment: DemoPayment): {
  id: string;
  missionId: string;
  pharmacyId: string;
  pharmacyUserId: string;
  paymentMethod: PaymentMethod;
  receiptReference: string;
  paidAtHour: number;
  status: PaymentStatus;
  totalAmount: number;
  missionFee: number;
  printingFee: number;
  platformFee: number;
  pharmacyFee: number;
  fixedRules: PaymentRow['fixedRules'];
} {
  const mission = getMission(payment[0]);
  if (mission.fixedFee === null) {
    throw new Error(
      `Honoraires de mission de démo introuvables : ${payment[0]}`,
    );
  }
  const fees = calculateFees({
    missionFee: mission.fixedFee,
    isReprint: false,
  });

  return {
    id: `demo-payment-${payment[0].slice(-3)}`,
    missionId: payment[0],
    pharmacyId: payment[1],
    pharmacyUserId: payment[2],
    paymentMethod: PaymentMethod[payment[3]],
    receiptReference: payment[4],
    paidAtHour: payment[5],
    status:
      mission.status === 'IN_DISPUTE'
        ? PaymentStatus.DISPUTED
        : PaymentStatus.PAID,
    ...fees,
    fixedRules: fees.fixedRules as PaymentRow['fixedRules'],
  };
}

export function getMissionPaymentSplits(
  payment: ReturnType<typeof buildMissionPayment>,
): Array<{
  id: string;
  paymentId: string;
  recipientType: RecipientType;
  recipientId: string | null;
  amount: number;
  status: SplitStatus;
  paidAt: Temporal.Instant | null;
}> {
  const isDisputed = getMission(payment.missionId).status === 'IN_DISPUTE';
  const splitStatus = isDisputed ? SplitStatus.DUE : SplitStatus.PAID;
  const paidAt = isDisputed ? null : toInstant(payment.paidAtHour);
  const suffix = payment.id.slice(-3);

  return [
    {
      id: `demo-split-${suffix}-executor`,
      paymentId: payment.id,
      recipientType: 'EXECUTOR',
      recipientId: profileToUserId(getExecutorId(payment.missionId)),
      amount: payment.missionFee,
      status: splitStatus,
      paidAt,
    },
    {
      id: `demo-split-${suffix}-pharmacy`,
      paymentId: payment.id,
      recipientType: 'PHARMACY',
      recipientId: payment.pharmacyId,
      amount: payment.printingFee + payment.pharmacyFee,
      status: splitStatus,
      paidAt,
    },
    {
      id: `demo-split-${suffix}-platform`,
      paymentId: payment.id,
      recipientType: 'PLATFORM',
      recipientId: null,
      amount: payment.platformFee,
      status: splitStatus,
      paidAt,
    },
  ];
}

export function getDemoPlanIdentifiers(plan: DemoPlan): {
  planId: string;
  versionId: string;
  storagePath: string;
  checksum: string;
} {
  const suffix = plan.missionId.slice(-3);
  return {
    planId: `demo-plan-${suffix}`,
    versionId: `demo-plan-version-${suffix}-1`,
    storagePath: `meal-plans/${plan.missionId}/plan-v1.pdf`,
    checksum: `demo-checksum-${suffix}`.padEnd(64, '0').slice(0, 64),
  };
}

export function getDemoPrintIdentifiers(print: DemoPrint): {
  id: string;
  paymentId: string;
  planId: string;
} {
  const suffix = print[0].slice(-3);
  return {
    id: `demo-print-${suffix}`,
    paymentId: `demo-payment-${suffix}`,
    planId: `demo-plan-${suffix}`,
  };
}

export async function seedDemoMissions(tx: DbClient): Promise<number> {
  for (const [
    id,
    uniqueNumber,
    pseudonym,
    referringNutritionistId,
    createdAtHour,
  ] of DEMO_PATIENTS) {
    const data = {
      id,
      uniqueNumber,
      pseudonym,
      referringNutritionistId,
      status: PatientStatus.ACTIVE,
      consentGiven: true,
      consentRecordedAt: toInstant(createdAtHour),
      createdAt: toInstant(createdAtHour),
      updatedAt: toInstant(createdAtHour),
    };
    await tx.orm.public.Patient.upsert({ create: data, update: data });
  }

  for (const report of DEMO_REPORTS) {
    const data = {
      id: report.id,
      patientId: report.patientId,
      prescriberId: report.prescriberId,
      status: ReportStatus.SUBMITTED,
      patientAge: report.age,
      patientGender: Gender[report.gender],
      weightKg: report.weightKg,
      heightCm: report.heightCm,
      bmi: report.bmi,
      allergiesIntolerances: [...report.allergies],
      associatedPathologies: [...report.pathologies],
      dietaryBudgetTier: BudgetTier[report.budget],
      culturalRestrictions: report.culturalRestrictions,
      therapeuticObjectives: report.objectives,
      clinicalObservations: report.observations,
      previousPlanIds: [] as string[],
      lockedAt: toNullableInstant(report.lockedAtHour),
      createdAt: toInstant(report.createdAtHour),
      updatedAt: toInstant(report.createdAtHour),
    };
    await tx.orm.public.ConsultationReport.upsert({
      create: data,
      update: data,
    });

    if (report.attachment) {
      const attachmentId = `demo-attachment-${report.id.slice(-3)}`;
      const attachment = {
        id: attachmentId,
        reportId: report.id,
        fileName: 'compte-rendu-anonymise.pdf',
        storagePath: `reports/${report.id}/compte-rendu-anonymise.pdf`,
        mimeType: 'application/pdf',
        fileSizeBytes: 1024,
        isAnonymized: true,
        createdAt: toInstant(report.createdAtHour),
      };
      await tx.orm.public.ReportAttachment.upsert({
        create: attachment,
        update: attachment,
      });
    }
  }

  for (const mission of DEMO_MISSIONS) {
    const data = {
      id: mission.id,
      missionNumber: mission.missionNumber,
      patientId: mission.patientId,
      prescriberId: mission.prescriberId,
      executorId: mission.executorId,
      reportId: mission.reportId,
      type: MissionType[mission.type],
      status: MissionStatus[mission.status],
      fixedFee: mission.fixedFee,
      withdrawalCode: mission.withdrawalCode,
      specialInstructions: mission.specialInstructions,
      applicationsDeadline: toNullableInstant(mission.applicationsDeadlineHour),
      submissionDeadline: toInstant(mission.submissionDeadlineHour),
      pickupDate: toInstant(mission.pickupDateHour),
      pickupExpirationDate: toInstant(mission.pickupExpirationDateHour),
      assignedAt: toNullableInstant(mission.assignedAtHour),
      pickupCompletedAt: toNullableInstant(mission.pickupCompletedAtHour),
      closedAt: toNullableInstant(mission.closedAtHour),
      createdAt: toInstant(mission.createdAtHour),
      updatedAt: toInstant(mission.createdAtHour),
    };
    await tx.orm.public.Mission.upsert({ create: data, update: data });
  }

  for (const application of DEMO_APPLICATIONS) {
    const data = {
      id: application[0],
      missionId: application[1],
      nutritionistId: application[2],
      proposedPrice: application[3],
      ratingSnapshot: '4.50',
      status: ApplicationStatus[application[4]],
      coverNote: `Candidature fictive pour la mission ${application[1]}.`,
      createdAt: toInstant(application[5]),
      decidedAt: toNullableInstant(application[6]),
    };
    await tx.orm.public.Application.upsert({ create: data, update: data });
  }

  for (const plan of DEMO_PLANS) {
    const ids = getDemoPlanIdentifiers(plan);
    const mealPlan = {
      id: ids.planId,
      planNumber: `PLAN-DEMO-${plan.missionId.slice(-3)}`,
      missionId: plan.missionId,
      status: PlanStatus[plan.status],
      qrHmacSignature: `demo-hmac-${plan.missionId.slice(-3)}`,
      activeVersionNumber: 1,
      availableAt: toNullableInstant(plan.availableAtHour),
      firstDeliveredAt: toNullableInstant(plan.firstDeliveredAtHour),
      createdAt: toInstant(plan.uploadedAtHour),
      updatedAt: toInstant(plan.uploadedAtHour),
    };
    await tx.orm.public.MealPlan.upsert({
      create: mealPlan,
      update: mealPlan,
    });

    const version = {
      id: ids.versionId,
      mealPlanId: ids.planId,
      version: 1,
      rawFilePath: `meal-plans/${plan.missionId}/plan-v1.pdf`,
      watermarkedFilePath: ids.storagePath,
      sha256Checksum: ids.checksum,
      fileSizeBytes: 2048,
      status: PlanVersionStatus[plan.versionStatus],
      rejectionReason: null,
      uploadedAt: toInstant(plan.uploadedAtHour),
      uploadedById: profileToUserId(plan.uploadedByProfileId),
      approvedAt: toNullableInstant(plan.approvedAtHour),
    };
    await tx.orm.public.MealPlanVersion.upsert({
      create: version,
      update: version,
    });
  }

  for (const fixture of DEMO_PAYMENTS) {
    const payment = buildMissionPayment(fixture);
    const paymentData = {
      id: payment.id,
      missionId: payment.missionId,
      pharmacyId: payment.pharmacyId,
      totalAmount: payment.totalAmount,
      missionFee: payment.missionFee,
      printingFee: payment.printingFee,
      platformFee: payment.platformFee,
      pharmacyFee: payment.pharmacyFee,
      fixedRules: payment.fixedRules,
      status: payment.status,
      paymentMethod: payment.paymentMethod,
      receiptReference: payment.receiptReference,
      isReprint: false,
      paidAt: toInstant(payment.paidAtHour),
      createdAt: toInstant(payment.paidAtHour),
    };
    await tx.orm.public.Payment.upsert({
      create: paymentData,
      update: paymentData,
    });

    for (const split of getMissionPaymentSplits(payment)) {
      const splitData = {
        id: split.id,
        paymentId: split.paymentId,
        recipientType: split.recipientType,
        recipientId: split.recipientId,
        amount: split.amount,
        status: split.status,
        paidAt: split.paidAt,
        transferReference: split.paidAt
          ? `TRF-DEMO-${split.id.slice(-9)}`
          : null,
        createdAt: toInstant(payment.paidAtHour),
      };
      await tx.orm.public.RevenueSplit.upsert({
        create: splitData,
        update: splitData,
      });
    }
  }

  for (const print of DEMO_PRINTS) {
    const ids = getDemoPrintIdentifiers(print);
    const data = {
      id: ids.id,
      mealPlanId: ids.planId,
      paymentId: ids.paymentId,
      pharmacyId: print[2],
      printedById: print[1],
      copyNumber: 1,
      appliedWatermark: 'Exemplaire n°1 - Officine de démonstration',
      deliveredToPatient: print[4] !== null,
      deliveredAt: toNullableInstant(print[4]),
      createdAt: toInstant(print[3]),
    };
    await tx.orm.public.PrintLog.upsert({ create: data, update: data });
  }

  for (const review of DEMO_REVIEWS) {
    const data = {
      id: `demo-review-${review.missionId.slice(-3)}`,
      missionId: review.missionId,
      prescriberId: getMission(review.missionId).prescriberId,
      executorId: getExecutorId(review.missionId),
      overallRating: review.overallRating,
      accuracyRating: review.accuracyRating,
      budgetComplianceRating: review.budgetComplianceRating,
      clarityRating: review.clarityRating,
      deadlineRating: review.deadlineRating,
      comment: review.comment,
      status: ReviewStatus.PUBLISHED,
      createdAt: toInstant(review.createdAtHour),
    };
    await tx.orm.public.Review.upsert({ create: data, update: data });
  }

  for (const message of DEMO_MESSAGES) {
    const data = {
      id: `demo-message-${message[0].slice(-3)}`,
      missionId: message[0],
      senderId: profileToUserId(message[1]),
      content: message[2],
      isRead: message[4],
      readAt: message[4] ? toInstant(message[3]) : null,
      createdAt: toInstant(message[3]),
    };
    await tx.orm.public.MissionMessage.upsert({ create: data, update: data });
  }

  for (const dispute of DEMO_DISPUTES) {
    const data = {
      id: `demo-dispute-${dispute.missionId.slice(-3)}`,
      missionId: dispute.missionId,
      openedById: profileToUserId(dispute.openedByProfileId),
      arbitratedById: null,
      reason: dispute.reason,
      description: dispute.description,
      status: DisputeStatus[dispute.status],
      previousMissionStatus: MissionStatus[dispute.previousMissionStatus],
      resolutionSummary: null,
      hasRefundImpact: false,
      openedAt: toInstant(dispute.openedAtHour),
      closedAt: null,
    };
    await tx.orm.public.Dispute.upsert({ create: data, update: data });
  }

  return DEMO_MISSIONS.length;
}
