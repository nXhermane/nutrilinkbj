import { describe, it, expect } from 'bun:test';

import {
  DisputeStatus,
  MissionStatus,
  PaymentStatus,
  SplitStatus,
} from '@nutrilink/database';

import {
  canArbitrateDispute,
  canDisputePayment,
  canMarkSplitPaid,
  canOpenDispute,
  areAllSplitsPaid,
} from './billing.policies';

describe('billing.policies', () => {
  describe('canMarkSplitPaid', () => {
    it('retourne true si le split est au statut DUE', () => {
      const split = { status: SplitStatus.DUE };
      expect(canMarkSplitPaid(split)).toBe(true);
    });

    it('retourne false si le split est déjà PAID', () => {
      const split = { status: SplitStatus.PAID };
      expect(canMarkSplitPaid(split)).toBe(false);
    });

    it('retourne false si le split est dans un autre statut', () => {
      const split = { status: 'DISPUTED' as unknown as typeof SplitStatus };
      // Note: DISPUTED n'existe pas dans SplitStatus, on teste juste que canMarkSplitPaid refuse les autres statuts
      expect(canMarkSplitPaid(split as any)).toBe(false);
    });
  });

  describe('canArbitrateDispute', () => {
    it('retourne true si le litige est OPEN', () => {
      const dispute = { status: DisputeStatus.OPEN };
      expect(canArbitrateDispute(dispute)).toBe(true);
    });

    it('retourne true si le litige est UNDER_REVIEW', () => {
      const dispute = { status: DisputeStatus.UNDER_REVIEW };
      expect(canArbitrateDispute(dispute)).toBe(true);
    });

    it('retourne false si le litige est RESOLVED', () => {
      const dispute = { status: DisputeStatus.RESOLVED };
      expect(canArbitrateDispute(dispute)).toBe(false);
    });

    it('retourne false si le litige est DISMISSED', () => {
      const dispute = { status: DisputeStatus.DISMISSED };
      expect(canArbitrateDispute(dispute)).toBe(false);
    });
  });

  describe('canOpenDispute', () => {
    it('retourne true si acteur est prescriber et mission en statut valide', () => {
      const mission = {
        status: MissionStatus.IN_PROGRESS,
        prescriberId: 'prescriber-1',
        executorId: 'executor-1',
      };
      const actorProfileId = 'prescriber-1';
      expect(canOpenDispute(mission, actorProfileId)).toBe(true);
    });

    it('retourne true si acteur est executor et mission en statut valide', () => {
      const mission = {
        status: MissionStatus.AVAILABLE_IN_PHARMACY,
        prescriberId: 'prescriber-1',
        executorId: 'executor-1',
      };
      const actorProfileId = 'executor-1';
      expect(canOpenDispute(mission, actorProfileId)).toBe(true);
    });

    it("retourne false si acteur n'est ni prescriber ni executor", () => {
      const mission = {
        status: MissionStatus.IN_PROGRESS,
        prescriberId: 'prescriber-1',
        executorId: 'executor-1',
      };
      const actorProfileId = 'unknown-1';
      expect(canOpenDispute(mission, actorProfileId)).toBe(false);
    });

    it('retourne false si mission est CANCELLED', () => {
      const mission = {
        status: MissionStatus.CANCELLED,
        prescriberId: 'prescriber-1',
        executorId: 'executor-1',
      };
      const actorProfileId = 'prescriber-1';
      expect(canOpenDispute(mission, actorProfileId)).toBe(false);
    });

    it('retourne false si mission est déjà IN_DISPUTE', () => {
      const mission = {
        status: MissionStatus.IN_DISPUTE,
        prescriberId: 'prescriber-1',
        executorId: 'executor-1',
      };
      const actorProfileId = 'prescriber-1';
      expect(canOpenDispute(mission, actorProfileId)).toBe(false);
    });

    it('accepte les statuts valides : IN_PROGRESS, PLAN_SUBMITTED, PLAN_VALIDATED, AVAILABLE_IN_PHARMACY, PICKED_UP', () => {
      const validStatuses = [
        MissionStatus.IN_PROGRESS,
        MissionStatus.PLAN_SUBMITTED,
        MissionStatus.PLAN_VALIDATED,
        MissionStatus.AVAILABLE_IN_PHARMACY,
        MissionStatus.PICKED_UP,
      ];

      validStatuses.forEach((status) => {
        const mission = {
          status,
          prescriberId: 'prescriber-1',
          executorId: 'executor-1',
        };
        expect(canOpenDispute(mission, 'prescriber-1')).toBe(true);
      });
    });
  });

  describe('areAllSplitsPaid', () => {
    it('retourne true si tous les splits sont PAID', () => {
      const splits = [
        { status: SplitStatus.PAID },
        { status: SplitStatus.PAID },
        { status: SplitStatus.PAID },
      ];
      expect(areAllSplitsPaid(splits)).toBe(true);
    });

    it('retourne false si au moins un split est DUE', () => {
      const splits = [
        { status: SplitStatus.PAID },
        { status: SplitStatus.DUE },
        { status: SplitStatus.PAID },
      ];
      expect(areAllSplitsPaid(splits)).toBe(false);
    });

    it('retourne false si le tableau est vide', () => {
      const splits: Array<{ status: SplitStatus }> = [];
      expect(areAllSplitsPaid(splits)).toBe(false);
    });
  });

  describe('canDisputePayment', () => {
    it('retourne true si paiement est PAID', () => {
      const payment = { status: PaymentStatus.PAID };
      expect(canDisputePayment(payment)).toBe(true);
    });

    it('retourne true si paiement est DISTRIBUTED', () => {
      const payment = { status: PaymentStatus.DISTRIBUTED };
      expect(canDisputePayment(payment)).toBe(true);
    });

    it('retourne false si paiement est DISPUTED', () => {
      const payment = { status: PaymentStatus.DISPUTED };
      expect(canDisputePayment(payment)).toBe(false);
    });

    it('retourne false si paiement est REFUNDED', () => {
      const payment = { status: PaymentStatus.REFUNDED };
      expect(canDisputePayment(payment)).toBe(false);
    });
  });
});
