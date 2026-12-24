import { logAudit as audit } from '../audit/audit.service';

export const PHARMACY_AUDIT_ACTIONS = {
  SEARCH_WITHDRAWAL: 'pharmacy.search_withdrawal',
  PRINT_GENERATED: 'pharmacy.print_generated',
  PICKUP_CONFIRMED: 'pharmacy.pickup_confirmed',
} as const;

export const PHARMACY_RESOURCES_TYPE = {
  PRINT_LOG: 'print_log',
  MISSION: 'mission',
  MEAL_PLAN: 'meal_plan',
} as const;

type PrintLogRef = {
  type: typeof PHARMACY_RESOURCES_TYPE.PRINT_LOG;
  id: string;
};

type MissionRef = {
  type: typeof PHARMACY_RESOURCES_TYPE.MISSION;
  id: string;
};

export type PharmacyAuditEvent =
  | {
      action: typeof PHARMACY_AUDIT_ACTIONS.SEARCH_WITHDRAWAL;
      resource: MissionRef;
      metadata: {
        pharmacyId: string;
        withdrawalCode: string;
        found: boolean;
      };
    }
  | {
      action: typeof PHARMACY_AUDIT_ACTIONS.PRINT_GENERATED;
      resource: PrintLogRef;
      metadata: {
        pharmacyId: string;
        mealPlanId: string;
        paymentId: string;
        copyNumber: number;
        appliedWatermark: string;
      };
    }
  | {
      action: typeof PHARMACY_AUDIT_ACTIONS.PICKUP_CONFIRMED;
      resource: PrintLogRef;
      metadata: {
        pharmacyId: string;
        missionId: string;
        mealPlanId: string;
        copyNumber: number;
      };
    };

export const logAudit = audit<PharmacyAuditEvent>;
