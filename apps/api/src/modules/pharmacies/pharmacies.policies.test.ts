import { describe, it, expect } from 'bun:test';

import { MissionStatus, PharmacyStatus } from '@nutrilink/database';
import { PaymentStatus } from '@nutrilink/database/enums';

import {
  canConfirmPickup,
  canPrintPlan,
  canReprintPlan,
  isMissionEligibleForWithdrawal,
  isPharmacyOperational,
} from './pharmacies.policies';

describe('pharmacies.policies', () => {
  describe('isPharmacyOperational', () => {
    it('retourne true si officine ACTIVE et membre isActive', () => {
      const pharmacy = { status: PharmacyStatus.ACTIVE };
      const member = { isActive: true };

      expect(isPharmacyOperational(pharmacy, member)).toBe(true);
    });

    it('retourne false si officine PENDING', () => {
      const pharmacy = { status: PharmacyStatus.PENDING };
      const member = { isActive: true };

      expect(isPharmacyOperational(pharmacy, member)).toBe(false);
    });

    it('retourne false si officine SUSPENDED', () => {
      const pharmacy = { status: PharmacyStatus.SUSPENDED };
      const member = { isActive: true };

      expect(isPharmacyOperational(pharmacy, member)).toBe(false);
    });

    it('retourne false si membre isActive false', () => {
      const pharmacy = { status: PharmacyStatus.ACTIVE };
      const member = { isActive: false };

      expect(isPharmacyOperational(pharmacy, member)).toBe(false);
    });
  });

  describe('isMissionEligibleForWithdrawal', () => {
    it('retourne true si mission AVAILABLE_IN_PHARMACY', () => {
      const mission = { status: MissionStatus.AVAILABLE_IN_PHARMACY };
      expect(isMissionEligibleForWithdrawal(mission)).toBe(true);
    });

    it('retourne true si mission PICKED_UP (consultable pour duplicata)', () => {
      const mission = { status: MissionStatus.PICKED_UP };
      expect(isMissionEligibleForWithdrawal(mission)).toBe(true);
    });

    it('retourne false si mission IN_PROGRESS', () => {
      const mission = { status: MissionStatus.IN_PROGRESS };
      expect(isMissionEligibleForWithdrawal(mission)).toBe(false);
    });

    it('retourne false si mission CANCELLED', () => {
      const mission = { status: MissionStatus.CANCELLED };
      expect(isMissionEligibleForWithdrawal(mission)).toBe(false);
    });

    it('retourne false si mission IN_DISPUTE', () => {
      const mission = { status: MissionStatus.IN_DISPUTE };
      expect(isMissionEligibleForWithdrawal(mission)).toBe(false);
    });
  });

  describe('canPrintPlan', () => {
    it('retourne true si paiement PAID', () => {
      const payment = { status: PaymentStatus.PAID };
      expect(canPrintPlan(payment)).toBe(true);
    });

    it('retourne false si paiement null', () => {
      expect(canPrintPlan(null)).toBe(false);
    });

    it('retourne false si paiement DISPUTED', () => {
      const payment = { status: PaymentStatus.DISPUTED };
      expect(canPrintPlan(payment)).toBe(false);
    });

    it('retourne false si paiement REFUNDED', () => {
      const payment = { status: PaymentStatus.REFUNDED };
      expect(canPrintPlan(payment)).toBe(false);
    });

    it('retourne false si paiement DISTRIBUTED', () => {
      const payment = { status: PaymentStatus.DISTRIBUTED };
      expect(canPrintPlan(payment)).toBe(false);
    });
  });

  describe('canConfirmPickup', () => {
    it('retourne true si exemplaire non encore remis', () => {
      const printLog = { deliveredToPatient: false };
      expect(canConfirmPickup(printLog)).toBe(true);
    });

    it('retourne false si exemplaire déjà remis', () => {
      const printLog = { deliveredToPatient: true };
      expect(canConfirmPickup(printLog)).toBe(false);
    });
  });

  describe('canReprintPlan', () => {
    it('retourne false si aucun tirage précédent', () => {
      expect(canReprintPlan([])).toBe(false);
    });

    it('retourne false si le dernier exemplaire n’a pas été remis', () => {
      const existingPrints = [
        { copyNumber: 2, deliveredToPatient: false },
        { copyNumber: 1, deliveredToPatient: true },
      ];

      expect(canReprintPlan(existingPrints)).toBe(false);
    });

    it('retourne true si le dernier exemplaire a été remis', () => {
      const existingPrints = [
        { copyNumber: 2, deliveredToPatient: true },
        { copyNumber: 1, deliveredToPatient: false },
      ];

      expect(canReprintPlan(existingPrints)).toBe(true);
    });
  });
});
