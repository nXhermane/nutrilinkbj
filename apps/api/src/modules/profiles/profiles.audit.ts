import { NutritionistProfileRow, PharmacyRow } from '@nutrilink/database';

import { logAudit as audit } from '../audit/audit.service';
import { AuditFieldPolicy, UpdateAuditMetadata } from '../audit/audit.types';

type NutritionistAuditFields = Pick<
  NutritionistProfileRow,
  | 'firstName'
  | 'lastName'
  | 'phoneNumber'
  | 'officeAddress'
  | 'city'
  | 'defaultFee'
>;

export const NUTRITIONIST_AUDIT_POLICY = {
  firstName: 'name_only',
  lastName: 'name_only',
  phoneNumber: 'name_only',
  officeAddress: 'name_only',
  city: 'values',
  defaultFee: 'values',
} satisfies AuditFieldPolicy<NutritionistAuditFields>;

type PharmacyAuditFields = Pick<
  PharmacyRow,
  'name' | 'address' | 'phoneNumber' | 'city' | 'contactEmail' | 'region'
>;

export const PHARMACY_AUDIT_POLICY = {
  name: 'values',
  address: 'name_only',
  city: 'values',
  region: 'values',
  phoneNumber: 'name_only',
  contactEmail: 'name_only',
} satisfies AuditFieldPolicy<PharmacyAuditFields>;

export const PROFILE_AUDIT_ACTIONS = {
  NUTRITIONIST_COMPLETED: 'profile.nutritionist.completed',
  NUTRITIONIST_UPDATED: 'profile.nutritionist.updated',
  NUTRITIONIST_VERIFIED: 'profile.nutritionist.verified',
  PHARMACY_COMPLETED: 'profile.pharmacy.completed',
  PHARMACY_UPDATED: 'profile.pharmacy.updated',
  PHARMACY_APPROVED: 'profile.pharmacy.approved',
  PHARMACY_ACTIVATED: 'profile.pharmacy.activated',
  PHARMACY_SUSPENDED: 'profile.pharmacy.suspended',
  PHARMACY_REVOKED: 'profile.pharmacy.revoked',
  IMAGE_UPDATED: 'profile.image.updated',
} as const;

export const PROFILE_RESOURCES_TYPE = {
  NUTRITIONIST: 'nutritionist',
  PHARMACY: 'pharmacy',
  USER: 'user',
} as const;

type NutritionistCompletionMetadata = {
  professionalId: string;
  city: string;
};

type PharmacyCompletionMetadata = {
  membershipId: string;
  city: string;
  region: string;
};

type NutritionistVerificationMetadata = {
  adminId: string;
  adminName: string | null;
  targetUserId: string;
  professionalId: string;
};

type PharmacyApprovalMetadata = {
  adminId: string;
  adminName: string | null;
};

type PharmacyStatusChangeMetadata = {
  adminId: string;
  adminName: string | null;
  previousStatus: PharmacyRow['status'];
};

export type ProfileImageAuditMetadata = {
  version: string;
  ext: string;
  mimeType: string;
  sizeBytes: number;
};

export type PharmacyStatusAuditAction =
  | typeof PROFILE_AUDIT_ACTIONS.PHARMACY_ACTIVATED
  | typeof PROFILE_AUDIT_ACTIONS.PHARMACY_SUSPENDED
  | typeof PROFILE_AUDIT_ACTIONS.PHARMACY_REVOKED;

export type ProfileAuditEvent =
  | {
      action: typeof PROFILE_AUDIT_ACTIONS.NUTRITIONIST_COMPLETED;
      resource: {
        type: typeof PROFILE_RESOURCES_TYPE.NUTRITIONIST;
        id: string;
      };
      metadata: NutritionistCompletionMetadata;
    }
  | {
      action: typeof PROFILE_AUDIT_ACTIONS.NUTRITIONIST_UPDATED;
      resource: {
        type: typeof PROFILE_RESOURCES_TYPE.NUTRITIONIST;
        id: string;
      };
      metadata: UpdateAuditMetadata;
    }
  | {
      action: typeof PROFILE_AUDIT_ACTIONS.PHARMACY_COMPLETED;
      resource: {
        type: typeof PROFILE_RESOURCES_TYPE.PHARMACY;
        id: string;
      };
      metadata: PharmacyCompletionMetadata;
    }
  | {
      action: typeof PROFILE_AUDIT_ACTIONS.PHARMACY_UPDATED;
      resource: {
        type: typeof PROFILE_RESOURCES_TYPE.PHARMACY;
        id: string;
      };
      metadata: UpdateAuditMetadata;
    }
  | {
      action: typeof PROFILE_AUDIT_ACTIONS.NUTRITIONIST_VERIFIED;
      resource: {
        type: typeof PROFILE_RESOURCES_TYPE.NUTRITIONIST;
        id: string;
      };
      metadata: NutritionistVerificationMetadata;
    }
  | {
      action: typeof PROFILE_AUDIT_ACTIONS.PHARMACY_APPROVED;
      resource: {
        type: typeof PROFILE_RESOURCES_TYPE.PHARMACY;
        id: string;
      };
      metadata: PharmacyApprovalMetadata;
    }
  | {
      action: PharmacyStatusAuditAction;
      resource: {
        type: typeof PROFILE_RESOURCES_TYPE.PHARMACY;
        id: string;
      };
      metadata: PharmacyStatusChangeMetadata;
    }
  | {
      action: typeof PROFILE_AUDIT_ACTIONS.IMAGE_UPDATED;
      resource: {
        type: typeof PROFILE_RESOURCES_TYPE.USER;
        id: string;
      };
      metadata: ProfileImageAuditMetadata;
    };

export const logAudit = audit<ProfileAuditEvent>;
