import { logAudit as audit } from '../audit/audit.service';

export const MEAL_PLAN_AUDIT_ACTIONS = {
  UPLOADED: 'meal_plan.uploaded',
  VALIDATED: 'meal_plan.validated',
  REJECTED: 'meal_plan.rejected',
  REVOKED: 'meal_plan.revoked',
  DOCUMENT_DOWNLOADED: 'meal_plan.document_downloaded',
} as const;

export const MEAL_PLAN_RESOURCES_TYPE = {
  MEAL_PLAN: 'meal_plan',
  MEAL_PLAN_VERSION: 'meal_plan_version',
} as const;

type MealPlanRef = {
  type: typeof MEAL_PLAN_RESOURCES_TYPE.MEAL_PLAN;
  id: string;
};

type MealPlanVersionRef = {
  type: typeof MEAL_PLAN_RESOURCES_TYPE.MEAL_PLAN_VERSION;
  id: string;
};

export type MealPlanAuditEvent =
  | {
      action: typeof MEAL_PLAN_AUDIT_ACTIONS.UPLOADED;
      resource: MealPlanVersionRef;
      metadata: {
        mealPlanId: string;
        missionId: string;
        version: number;
        planNumber: string;
        sha256Checksum: string;
        fileSizeBytes: number;
        isAutoValidated: boolean;
      };
    }
  | {
      action: typeof MEAL_PLAN_AUDIT_ACTIONS.VALIDATED;
      resource: MealPlanRef;
      metadata: {
        missionId: string;
        planNumber: string;
        version: number;
        availableAt: string | null;
      };
    }
  | {
      action: typeof MEAL_PLAN_AUDIT_ACTIONS.REJECTED;
      resource: MealPlanRef;
      metadata: {
        missionId: string;
        planNumber: string;
        version: number;
        reason: string;
      };
    }
  | {
      action: typeof MEAL_PLAN_AUDIT_ACTIONS.REVOKED;
      resource: MealPlanRef;
      metadata: {
        missionId: string;
        planNumber: string;
        reason: string;
      };
    }
  | {
      action: typeof MEAL_PLAN_AUDIT_ACTIONS.DOCUMENT_DOWNLOADED;
      resource: MealPlanRef;
      metadata: {
        missionId: string;
        planNumber: string;
        version: number;
        storagePath: string;
      };
    };

export const logAudit = audit<MealPlanAuditEvent>;
