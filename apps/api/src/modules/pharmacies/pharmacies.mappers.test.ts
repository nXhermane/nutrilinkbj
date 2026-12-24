import { describe, it, expect } from 'bun:test';

import { MissionStatus, PaymentStatus, PlanStatus } from '@nutrilink/database';

import { API_VERSION_PREFIX } from '../../lib/api-version';
import type { FeeBreakdown } from '../billing/billing.pricing';
import {
  toConfirmPickupResponse,
  toPharmacyHistoryItem,
  toPrintWithdrawalResponse,
  toWithdrawalSearchResult,
} from './pharmacies.mappers';

describe('pharmacies.mappers', () => {
  describe('toWithdrawalSearchResult', () => {
    it('mappe une recherche de retrait standard', () => {
      const mission = {
        id: 'mis-1',
        missionNumber: 'MIS-001',
        status: MissionStatus.AVAILABLE_IN_PHARMACY,
        pickupExpirationDate: Temporal.Instant.from('2026-12-05T23:59:59Z'),
      };

      const mealPlan = {
        id: 'mpl-1',
        planNumber: 'PLN-001',
        status: PlanStatus.UPLOADED,
      };

      const amounts: FeeBreakdown = {
        // @todo: add missing required fields
        missionFee: 5000,
        printingFee: 2000,
        platformFee: 2000,
        pharmacyFee: 1000,
        totalAmount: 10000,
        fixedRules: {} as any,
      };

      const result = toWithdrawalSearchResult({
        mission: mission as any,
        mealPlan: mealPlan as any,
        patientPseudonym: 'Patient Alpha',
        isAvailable: true,
        isExpired: false,
        amounts,
        lastPayment: null,
        copiesCount: 0,
        latestPrint: null,
      });

      expect(result.missionId).toBe('mis-1');
      expect(result.missionNumber).toBe('MIS-001');
      expect(result.planNumber).toBe('PLN-001');
      expect(result.patientPseudonym).toBe('Patient Alpha');
      expect(result.status).toBe(MissionStatus.AVAILABLE_IN_PHARMACY);
      expect(result.isAvailable).toBe(true);
      expect(result.isExpired).toBe(false);
      expect(result.amounts.missionFee).toBe(5000);
      expect(result.amounts.totalAmount).toBe(10000);
      expect(result.lastPayment).toBeNull();
      expect(result.copiesCount).toBe(0);
      expect(result.latestPrint).toBeNull();
    });

    it('inclut les métadonnées du dernier tirage et son URL protégée', () => {
      const printLog = {
        id: 'plog-5',
        copyNumber: 2,
        deliveredToPatient: true,
        deliveredAt: Temporal.Instant.from('2026-11-05T14:45:00Z'),
      };

      const result = toWithdrawalSearchResult({
        mission: {
          id: 'mis-5',
          missionNumber: 'MIS-005',
          status: MissionStatus.AVAILABLE_IN_PHARMACY,
          pickupExpirationDate: Temporal.Instant.from('2026-12-05T23:59:59Z'),
        } as any,
        mealPlan: {
          planNumber: 'PLN-005',
          status: PlanStatus.UPLOADED,
        } as any,
        patientPseudonym: 'Patient Gamma',
        isAvailable: true,
        isExpired: false,
        amounts: {
          missionFee: 5000,
          printingFee: 2000,
          platformFee: 2000,
          pharmacyFee: 1000,
          totalAmount: 10000,
          fixedRules: {} as any,
        },
        lastPayment: null,
        copiesCount: 2,
        latestPrint: printLog as any,
      });

      expect(result.latestPrint).toEqual({
        printLogId: 'plog-5',
        copyNumber: 2,
        documentUrl: `${API_VERSION_PREFIX}/pharmacy/withdrawals/mis-5/prints/plog-5/document`,
        deliveredToPatient: true,
        deliveredAt: '2026-11-05T14:45:00Z',
      });
      expect(result.latestPrint?.documentUrl).not.toContain(
        'storage.example.com',
      );
    });

    it('anonymise le patient en pseudonyme', () => {
      const mission = {
        id: 'mis-2',
        missionNumber: 'MIS-002',
        status: MissionStatus.PICKED_UP,
        pickupExpirationDate: Temporal.Instant.fromEpochMilliseconds(
          Date.now(),
        ),
      };

      const mealPlan = {
        id: 'mpl-2',
        planNumber: 'PLN-002',
        status: PlanStatus.DELIVERED,
      };

      const amounts: FeeBreakdown = {
        // @todo: add missing required fields
        missionFee: 10000,
        printingFee: 2000,
        platformFee: 2000,
        pharmacyFee: 1000,
        totalAmount: 15000,
        fixedRules: {} as any,
      };

      const result = toWithdrawalSearchResult({
        mission: mission as any,
        mealPlan: mealPlan as any,
        patientPseudonym: 'Anonyme',
        isAvailable: false,
        isExpired: false,
        amounts,
        lastPayment: null,
        copiesCount: 1,
        latestPrint: null,
      });

      expect(result.patientPseudonym).toBe('Anonyme');
    });

    it('inclut le dernier paiement si présent', () => {
      const mission = {
        id: 'mis-3',
        missionNumber: 'MIS-003',
        status: MissionStatus.AVAILABLE_IN_PHARMACY,
        pickupExpirationDate: Temporal.Instant.fromEpochMilliseconds(
          Date.now(),
        ),
      };

      const mealPlan = {
        id: 'mpl-3',
        planNumber: 'PLN-003',
        status: PlanStatus.UPLOADED,
      };

      const amounts: FeeBreakdown = {
        // @todo: add missing required fields
        missionFee: 5000,
        printingFee: 2000,
        platformFee: 2000,
        pharmacyFee: 1000,
        totalAmount: 10000,
        fixedRules: {} as any,
      };

      const lastPayment = {
        id: 'pay-1',
        missionId: 'mis-3',
        pharmacyId: 'pharm-1',
        totalAmount: 10000,
        missionFee: 5000,
        printingFee: 2000,
        platformFee: 2000,
        pharmacyFee: 1000,
        status: PaymentStatus.PAID,
        paymentMethod: 'CASH',
        receiptReference: 'RCP-001',
        isReprint: false,
        paidAt: Temporal.Instant.fromEpochMilliseconds(Date.now()),
        createdAt: Temporal.Instant.fromEpochMilliseconds(Date.now()),
        fixedRules: {} as any,
      };

      const result = toWithdrawalSearchResult({
        mission: mission as any,
        mealPlan: mealPlan as any,
        patientPseudonym: 'Patient Beta',
        isAvailable: true,
        isExpired: false,
        amounts,
        lastPayment: lastPayment as any,
        copiesCount: 0,
        latestPrint: null,
      });

      expect(result.hasActivePayment).toBe(true);
      expect(result.lastPayment?.id).toBe('pay-1');
    });

    it('formate les dates au format ISO', () => {
      const expirationDate = Temporal.Instant.from('2026-12-31T23:59:59Z');

      const mission = {
        id: 'mis-4',
        missionNumber: 'MIS-004',
        status: MissionStatus.AVAILABLE_IN_PHARMACY,
        pickupExpirationDate: expirationDate,
      };

      const mealPlan = {
        id: 'mpl-4',
        planNumber: 'PLN-004',
        status: PlanStatus.UPLOADED,
      };

      const amounts: FeeBreakdown = {
        // @todo: add missing required fields
        missionFee: 5000,
        printingFee: 2000,
        platformFee: 2000,
        pharmacyFee: 1000,
        totalAmount: 10000,
        fixedRules: {} as any,
      };

      const result = toWithdrawalSearchResult({
        mission: mission as any,
        mealPlan: mealPlan as any,
        patientPseudonym: 'X',
        isAvailable: true,
        isExpired: false,
        amounts,
        lastPayment: null,
        copiesCount: 0,
        latestPrint: null,
      });

      expect(result.pickupExpirationDate).toBe('2026-12-31T23:59:59Z');
    });
  });

  describe('toPrintWithdrawalResponse', () => {
    it("mappe un log d'impression", () => {
      const instant = Temporal.Instant.from('2026-11-05T10:30:00Z');

      const printLog = {
        id: 'plog-1',
        mealPlanId: 'mpl-1',
        paymentId: 'pay-1',
        pharmacyId: 'pharm-1',
        printedById: 'user-1',
        copyNumber: 1,
        appliedWatermark:
          'Exemplaire n°1 - Officine Test - Délivré le 05/11/2026',
        deliveredToPatient: false,
        deliveredAt: null,
        createdAt: instant,
      };

      const documentUrl = `${API_VERSION_PREFIX}/pharmacy/withdrawals/mis-1/prints/plog-1/document`;

      const result = toPrintWithdrawalResponse({
        printLog: printLog as any,
        documentUrl,
      });

      expect(result.printLogId).toBe('plog-1');
      expect(result.copyNumber).toBe(1);
      expect(result.appliedWatermark).toBe(
        'Exemplaire n°1 - Officine Test - Délivré le 05/11/2026',
      );
      expect(result.documentUrl).toBe(documentUrl);
      expect(result.documentUrl.startsWith('/')).toBe(true);
      expect(result.documentUrl).not.toContain('storage.example.com');
      expect(result.printedAt).toBe('2026-11-05T10:30:00Z');
    });

    it("inclut le numéro d'exemplaire", () => {
      const instant = Temporal.Instant.fromEpochMilliseconds(Date.now());

      const printLog = {
        id: 'plog-2',
        mealPlanId: 'mpl-2',
        paymentId: 'pay-2',
        pharmacyId: 'pharm-2',
        printedById: 'user-2',
        copyNumber: 3,
        appliedWatermark: 'Exemplaire n°3',
        deliveredToPatient: false,
        deliveredAt: null,
        createdAt: instant,
      };

      const documentUrl = `${API_VERSION_PREFIX}/pharmacy/withdrawals/mis-2/prints/plog-2/document`;

      const result = toPrintWithdrawalResponse({
        printLog: printLog as any,
        documentUrl,
      });

      expect(result.documentUrl).toBe(documentUrl);
      expect(result.copyNumber).toBe(3);
    });
  });

  describe('toConfirmPickupResponse', () => {
    it('mappe une confirmation de remise', () => {
      const deliveredAt = Temporal.Instant.from('2026-11-05T14:45:00Z');

      const result = toConfirmPickupResponse({
        missionId: 'mis-1',
        deliveredToPatient: true,
        deliveredAt,
        copyNumber: 1,
      });

      expect(result.missionId).toBe('mis-1');
      expect(result.deliveredToPatient).toBe(true);
      expect(result.deliveredAt).toBe('2026-11-05T14:45:00Z');
      expect(result.copyNumber).toBe(1);
    });

    it('formate la date de remise au format ISO', () => {
      const deliveredAt = Temporal.Instant.from('2026-11-15T16:20:30Z');

      const result = toConfirmPickupResponse({
        missionId: 'mis-2',
        deliveredToPatient: true,
        deliveredAt,
        copyNumber: 2,
      });

      expect(result.deliveredAt).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/,
      );
      expect(result.deliveredAt).toBe('2026-11-15T16:20:30Z');
    });
  });

  describe('toPharmacyHistoryItem', () => {
    it("mappe un historique d'impression", () => {
      const now = Temporal.Instant.fromEpochMilliseconds(Date.now());

      const printLog = {
        id: 'plog-1',
        mealPlanId: 'mpl-1',
        paymentId: 'pay-1',
        pharmacyId: 'pharm-1',
        printedById: 'user-1',
        copyNumber: 1,
        appliedWatermark: 'Exemplaire n°1',
        deliveredToPatient: true,
        deliveredAt: now,
        createdAt: now,
      };

      const mealPlan = {
        id: 'mpl-1',
        planNumber: 'PLN-001',
        missionId: 'mis-1',
        status: PlanStatus.DELIVERED,
        qrHmacSignature: 'abc123',
        activeVersionNumber: 1,
        availableAt: null,
        firstDeliveredAt: now,
        createdAt: now,
        updatedAt: now,
      };

      const mission = {
        id: 'mis-1',
        missionNumber: 'MIS-001',
        missionType: 'PUBLIC',
        status: MissionStatus.PICKED_UP,
        createdAt: now,
        updatedAt: now,
      };

      const result = toPharmacyHistoryItem({
        printLog: printLog as any,
        mealPlan: mealPlan as any,
        mission: mission as any,
        payment: null,
      });

      expect(result.id).toBe('plog-1');
      expect(result.mealPlanId).toBe('mpl-1');
      expect(result.planNumber).toBe('PLN-001');
      expect(result.missionId).toBe('mis-1');
      expect(result.missionNumber).toBe('MIS-001');
      expect(result.copyNumber).toBe(1);
      expect(result.deliveredToPatient).toBe(true);
      expect(result.payment).toBeNull();
    });

    it('inclut le paiement si présent', () => {
      const now = Temporal.Instant.fromEpochMilliseconds(Date.now());

      const printLog = {
        id: 'plog-2',
        mealPlanId: 'mpl-2',
        paymentId: 'pay-2',
        pharmacyId: 'pharm-2',
        printedById: 'user-2',
        copyNumber: 1,
        appliedWatermark: 'X',
        deliveredToPatient: false,
        deliveredAt: null,
        createdAt: now,
      };

      const mealPlan = {
        id: 'mpl-2',
        planNumber: 'PLN-002',
        missionId: 'mis-2',
        status: PlanStatus.UPLOADED,
        qrHmacSignature: 'xyz',
        activeVersionNumber: 1,
        availableAt: null,
        firstDeliveredAt: null,
        createdAt: now,
        updatedAt: now,
      };

      const mission = {
        id: 'mis-2',
        missionNumber: 'MIS-002',
        missionType: 'PUBLIC',
        status: MissionStatus.AVAILABLE_IN_PHARMACY,
        createdAt: now,
        updatedAt: now,
      };

      const payment = {
        id: 'pay-2',
        missionId: 'mis-2',
        pharmacyId: 'pharm-2',
        totalAmount: 10000,
        missionFee: 5000,
        printingFee: 2000,
        platformFee: 2000,
        pharmacyFee: 1000,
        status: PaymentStatus.PAID,
        paymentMethod: 'CASH',
        receiptReference: null,
        isReprint: false,
        paidAt: now,
        createdAt: now,
        fixedRules: {} as any,
      };

      const result = toPharmacyHistoryItem({
        printLog: printLog as any,
        mealPlan: mealPlan as any,
        mission: mission as any,
        payment: payment as any,
      });

      expect(result.payment).toBeDefined();
      expect(result.payment?.id).toBe('pay-2');
    });

    it('formate les dates correctement', () => {
      const now = Temporal.Instant.from('2026-11-05T12:00:00Z');

      const printLog = {
        id: 'plog-3',
        mealPlanId: 'mpl-3',
        paymentId: 'pay-3',
        pharmacyId: 'pharm-3',
        printedById: 'user-3',
        copyNumber: 1,
        appliedWatermark: 'X',
        deliveredToPatient: true,
        deliveredAt: now,
        createdAt: now,
      };

      const mealPlan = {
        id: 'mpl-3',
        planNumber: 'PLN-003',
        missionId: 'mis-3',
        status: PlanStatus.DELIVERED,
        qrHmacSignature: 'xyz',
        activeVersionNumber: 1,
        availableAt: null,
        firstDeliveredAt: now,
        createdAt: now,
        updatedAt: now,
      };

      const mission = {
        id: 'mis-3',
        missionNumber: 'MIS-003',
        missionType: 'PUBLIC',
        status: MissionStatus.PICKED_UP,
        createdAt: now,
        updatedAt: now,
      };

      const result = toPharmacyHistoryItem({
        printLog: printLog as any,
        mealPlan: mealPlan as any,
        mission: mission as any,
        payment: null,
      });

      expect(result.createdAt).toBe('2026-11-05T12:00:00Z');
      expect(result.deliveredAt).toBe('2026-11-05T12:00:00Z');
    });
  });
});
