import { logAudit as audit } from '../audit/audit.service';
import { AuditFieldPolicy, UpdateAuditMetadata } from '../audit/audit.types';

type PatientAuditedFields = {
  pseudonym: string;
  consentGiven: boolean;
  status: string;
};

export const PATIENT_AUDIT_POLICY = {
  pseudonym: 'name_only',
  consentGiven: 'values',
  status: 'values',
} satisfies AuditFieldPolicy<PatientAuditedFields>;

export const PATIENT_AUDIT_ACTIONS = {
  CREATED: 'patient.created',
  UPDATED: 'patient.updated',
  ARCHIVED: 'patient.archived',
} as const;

export const PATIENT_RESOURCES_TYPE = {
  PATIENT: 'patient',
} as const;

type PatientCreationMetadata = {
  uniqueNumber: string;
  referringNutritionistId: string;
};

export type PatientAuditEvent =
  | {
      action: typeof PATIENT_AUDIT_ACTIONS.CREATED;
      resource: {
        type: typeof PATIENT_RESOURCES_TYPE.PATIENT;
        id: string;
      };
      metadata: PatientCreationMetadata;
    }
  | {
      action: typeof PATIENT_AUDIT_ACTIONS.UPDATED;
      resource: {
        type: typeof PATIENT_RESOURCES_TYPE.PATIENT;
        id: string;
      };
      metadata: UpdateAuditMetadata;
    }
  | {
      action: typeof PATIENT_AUDIT_ACTIONS.ARCHIVED;
      resource: {
        type: typeof PATIENT_RESOURCES_TYPE.PATIENT;
        id: string;
      };
      metadata: PatientCreationMetadata;
    };

export const logAudit = audit<PatientAuditEvent>;
