import { describe, it, expect } from 'bun:test';

import {
  DisputeStatus,
  PaymentMethod,
  PaymentStatus,
  RecipientType,
  SplitStatus,
} from '@nutrilink/database';

import {
  toDisputeResponse,
  toPaymentResponse,
  toRevenueSplitResponse,
} from './billing.mappers';

describe('billing.mappers', () => {
  describe('toRevenueSplitResponse', () => {
    it('mappe correctement une ligne de reversement DUE', () => {
      const now = Date.now();
      const instant = Temporal.Instant.fromEpochMilliseconds(now);

      const row = {
        id: 'split-1',
        paymentId: 'pay-1',
        recipientType: RecipientType.EXECUTOR,
        recipientId: 'user-1',
        amount: 5000,
        status: SplitStatus.DUE,
        paidAt: null,
        transferReference: null,
        processedById: null,
        createdAt: instant,
        // Relations (required by type but not used)
        payment: null,
        processedBy: null,
      } as any;

      const result = toRevenueSplitResponse(row);

      expect(result.id).toBe('split-1');
      expect(result.paymentId).toBe('pay-1');
      expect(result.recipientType).toBe(RecipientType.EXECUTOR);
      expect(result.recipientId).toBe('user-1');
      expect(result.amount).toBe(5000);
      expect(result.status).toBe(SplitStatus.DUE);
      expect(result.paidAt).toBeNull();
      expect(result.transferReference).toBeNull();
      expect(result.processedById).toBeNull();
      expect(result.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    });

    it('formate correctement les dates ISO', () => {
      const instant = Temporal.Instant.from('2026-11-05T15:30:00Z');

      const row = {
        id: 'split-2',
        paymentId: 'pay-2',
        recipientType: RecipientType.PHARMACY,
        recipientId: 'pharm-1',
        amount: 3000,
        status: SplitStatus.PAID,
        paidAt: instant,
        transferReference: 'TRF-12345',
        processedById: 'admin-1',
        createdAt: instant,
        // Relations
        payment: null,
        processedBy: null,
      } as any;

      const result = toRevenueSplitResponse(row);

      expect(result.paidAt).toBe('2026-11-05T15:30:00Z');
      expect(result.createdAt).toBe('2026-11-05T15:30:00Z');
      expect(result.transferReference).toBe('TRF-12345');
    });

    it('mappe les splits PLATFORM (recipientId null)', () => {
      const instant = Temporal.Instant.fromEpochMilliseconds(Date.now());

      const row = {
        id: 'split-3',
        paymentId: 'pay-1',
        recipientType: RecipientType.PLATFORM,
        recipientId: null,
        amount: 2000,
        status: SplitStatus.DUE,
        paidAt: null,
        transferReference: null,
        processedById: null,
        createdAt: instant,
        // Relations
        payment: null,
        processedBy: null,
      } as any;

      const result = toRevenueSplitResponse(row);

      expect(result.recipientType).toBe(RecipientType.PLATFORM);
      expect(result.recipientId).toBeNull();
    });
  });

  describe('toPaymentResponse', () => {
    it('mappe correctement un paiement sans splits', () => {
      const now = Date.now();
      const instant = Temporal.Instant.fromEpochMilliseconds(now);

      const row = {
        id: 'pay-1',
        missionId: 'mis-1',
        pharmacyId: 'pharm-1',
        totalAmount: 10000,
        missionFee: 5000,
        printingFee: 2000,
        platformFee: 2000,
        pharmacyFee: 1000,
        fixedRules: { missionFee: 'fixed' } as Record<string, unknown>,
        status: PaymentStatus.PAID,
        paymentMethod: PaymentMethod.CASH,
        receiptReference: 'RCP-001',
        isReprint: false,
        paidAt: instant,
        createdAt: instant,
        // Relations
        mission: null,
        pharmacy: null,
        printLogs: [],
        splits: [],
      } as any;

      const result = toPaymentResponse(row);

      expect(result.id).toBe('pay-1');
      expect(result.missionId).toBe('mis-1');
      expect(result.pharmacyId).toBe('pharm-1');
      expect(result.totalAmount).toBe(10000);
      expect(result.missionFee).toBe(5000);
      expect(result.printingFee).toBe(2000);
      expect(result.platformFee).toBe(2000);
      expect(result.pharmacyFee).toBe(1000);
      expect(result.status).toBe(PaymentStatus.PAID);
      expect(result.paymentMethod).toBe(PaymentMethod.CASH);
      expect(result.receiptReference).toBe('RCP-001');
      expect(result.isReprint).toBe(false);
      expect(result.paidAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(result.splits).toBeUndefined();
    });

    it('mappe correctement un paiement avec splits', () => {
      const now = Date.now();
      const instant = Temporal.Instant.fromEpochMilliseconds(now);

      const paymentRow = {
        id: 'pay-2',
        missionId: 'mis-2',
        pharmacyId: 'pharm-2',
        totalAmount: 10000,
        missionFee: 5000,
        printingFee: 2000,
        platformFee: 2000,
        pharmacyFee: 1000,
        fixedRules: {} as Record<string, unknown>,
        status: PaymentStatus.PAID,
        paymentMethod: PaymentMethod.MOBILE_MONEY,
        receiptReference: null,
        isReprint: true,
        paidAt: instant,
        createdAt: instant,
        // Relations
        mission: null,
        pharmacy: null,
        printLogs: [],
        splits: [],
      } as any;

      const splits = [
        {
          id: 'split-1',
          paymentId: 'pay-2',
          recipientType: RecipientType.EXECUTOR,
          recipientId: 'user-1',
          amount: 5000,
          status: SplitStatus.PAID,
          paidAt: instant,
          transferReference: 'TRF-001',
          processedById: 'admin-1',
          createdAt: instant,
          // Relations
          payment: null,
          processedBy: null,
        } as any,
      ];

      const result = toPaymentResponse(paymentRow, splits);

      expect(result.splits).toBeDefined();
      expect(result.splits).toHaveLength(1);
      expect(result.splits?.[0]?.id).toBe('split-1');
      expect(result.receiptReference).toBeNull();
      expect(result.isReprint).toBe(true);
    });

    it('formate les dates nulles correctement', () => {
      const instant = Temporal.Instant.fromEpochMilliseconds(Date.now());

      const row = {
        id: 'pay-3',
        missionId: 'mis-3',
        pharmacyId: 'pharm-3',
        totalAmount: 5000,
        missionFee: 5000,
        printingFee: 0,
        platformFee: 0,
        pharmacyFee: 0,
        fixedRules: {} as Record<string, unknown>,
        status: PaymentStatus.PAID,
        paymentMethod: PaymentMethod.CASH,
        receiptReference: null,
        isReprint: false,
        paidAt: null,
        createdAt: instant,
        // Relations
        mission: null,
        pharmacy: null,
        printLogs: [],
        splits: [],
      } as any;

      const result = toPaymentResponse(row);

      expect(result.paidAt).toBeNull();
      expect(result.receiptReference).toBeNull();
    });
  });

  describe('toDisputeResponse', () => {
    it('mappe correctement un litige OPEN', () => {
      const now = Date.now();
      const instant = Temporal.Instant.fromEpochMilliseconds(now);

      const row = {
        id: 'disp-1',
        missionId: 'mis-1',
        openedById: 'user-1',
        arbitratedById: null,
        reason: 'QUALITY_ISSUE',
        description: "Le plan n'était pas conforme",
        status: DisputeStatus.OPEN,
        resolutionSummary: null,
        hasRefundImpact: false,
        openedAt: instant,
        closedAt: null,
        // Relations
        arbitratedBy: null,
        mission: null,
        openedBy: null,
      } as any;

      const result = toDisputeResponse(row);

      expect(result.id).toBe('disp-1');
      expect(result.missionId).toBe('mis-1');
      expect(result.openedById).toBe('user-1');
      expect(result.arbitratedById).toBeNull();
      expect(result.reason).toBe('QUALITY_ISSUE');
      expect(result.description).toBe("Le plan n'était pas conforme");
      expect(result.status).toBe(DisputeStatus.OPEN);
      expect(result.resolutionSummary).toBeNull();
      expect(result.hasRefundImpact).toBe(false);
      expect(result.openedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(result.closedAt).toBeNull();
    });

    it('mappe correctement un litige RESOLVED avec arbitrage', () => {
      const openedAt = Temporal.Instant.from('2026-11-01T10:00:00Z');
      const closedAt = Temporal.Instant.from('2026-11-05T15:30:00Z');

      const row = {
        id: 'disp-2',
        missionId: 'mis-2',
        openedById: 'user-2',
        arbitratedById: 'admin-1',
        reason: 'SUBMISSION_DELAY' as const,
        description: 'Retard à la livraison',
        status: DisputeStatus.RESOLVED,
        resolutionSummary: 'Remboursement partiel accordé',
        hasRefundImpact: true,
        openedAt,
        closedAt,
        // Relations
        arbitratedBy: null,
        mission: null,
        openedBy: null,
      } as any;

      const result = toDisputeResponse(row);

      expect(result.arbitratedById).toBe('admin-1');
      expect(result.status).toBe(DisputeStatus.RESOLVED);
      expect(result.resolutionSummary).toBe('Remboursement partiel accordé');
      expect(result.hasRefundImpact).toBe(true);
      expect(result.closedAt).toBe('2026-11-05T15:30:00Z');
    });
  });
});
