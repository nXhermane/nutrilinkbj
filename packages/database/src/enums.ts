// ⚠️ FICHIER GÉNÉRÉ — NE PAS ÉDITER À LA MAIN
// Régénérer avec : pnpm --filter @nutrilink/database generate:enums
// Source : src/prisma/contract.json ('domain.namespaces.*.enum'), produit par `prisma contract emit`.

export const ApplicationStatus = {
  ACCEPTED: 'ACCEPTED',
  REJECTED: 'REJECTED',
  SUBMITTED: 'SUBMITTED',
  WITHDRAWN: 'WITHDRAWN',
} as const;
export type ApplicationStatus =
  (typeof ApplicationStatus)[keyof typeof ApplicationStatus];

export const BudgetTier = {
  HIGH: 'HIGH',
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  VERY_LOW: 'VERY_LOW',
} as const;
export type BudgetTier = (typeof BudgetTier)[keyof typeof BudgetTier];

export const DisputeReason = {
  OTHER: 'OTHER',
  PAYMENT_CONTESTATION: 'PAYMENT_CONTESTATION',
  QUALITY_ISSUE: 'QUALITY_ISSUE',
  SUBMISSION_DELAY: 'SUBMISSION_DELAY',
  UNSUITABLE_PLAN: 'UNSUITABLE_PLAN',
} as const;
export type DisputeReason = (typeof DisputeReason)[keyof typeof DisputeReason];

export const DisputeStatus = {
  DISMISSED: 'DISMISSED',
  OPEN: 'OPEN',
  RESOLVED: 'RESOLVED',
  UNDER_REVIEW: 'UNDER_REVIEW',
} as const;
export type DisputeStatus = (typeof DisputeStatus)[keyof typeof DisputeStatus];

export const Gender = {
  FEMALE: 'FEMALE',
  MALE: 'MALE',
  OTHER: 'OTHER',
} as const;
export type Gender = (typeof Gender)[keyof typeof Gender];

export const JobResult = {
  FAILURE: 'FAILURE',
  PARTIAL: 'PARTIAL',
  SUCCESS: 'SUCCESS',
} as const;
export type JobResult = (typeof JobResult)[keyof typeof JobResult];

export const MissionStatus = {
  APPLICATIONS_RECEIVED: 'APPLICATIONS_RECEIVED',
  AVAILABLE_IN_PHARMACY: 'AVAILABLE_IN_PHARMACY',
  AWAITING_REPORT: 'AWAITING_REPORT',
  CANCELLED: 'CANCELLED',
  EXPIRED: 'EXPIRED',
  IN_DISPUTE: 'IN_DISPUTE',
  IN_PROGRESS: 'IN_PROGRESS',
  OPEN: 'OPEN',
  PICKED_UP: 'PICKED_UP',
  PLAN_SUBMITTED: 'PLAN_SUBMITTED',
  PLAN_VALIDATED: 'PLAN_VALIDATED',
} as const;
export type MissionStatus = (typeof MissionStatus)[keyof typeof MissionStatus];

export const MissionType = {
  PRIVATE: 'PRIVATE',
  PUBLIC: 'PUBLIC',
} as const;
export type MissionType = (typeof MissionType)[keyof typeof MissionType];

export const NotificationType = {
  ACCOUNT_REVOKED: 'ACCOUNT_REVOKED',
  ACCOUNT_SUSPENDED: 'ACCOUNT_SUSPENDED',
  APPLICATION_ACCEPTED: 'APPLICATION_ACCEPTED',
  APPLICATION_RECEIVED: 'APPLICATION_RECEIVED',
  APPLICATION_REJECTED: 'APPLICATION_REJECTED',
  MISSION_CANCELLED: 'MISSION_CANCELLED',
  MISSION_MESSAGE_RECEIVED: 'MISSION_MESSAGE_RECEIVED',
  MISSION_OPENED: 'MISSION_OPENED',
  PAYMENT_PROCESSED: 'PAYMENT_PROCESSED',
  PICKUP_CONFIRMED: 'PICKUP_CONFIRMED',
  PLAN_AVAILABLE: 'PLAN_AVAILABLE',
  PLAN_REJECTED: 'PLAN_REJECTED',
  PLAN_REVOKED: 'PLAN_REVOKED',
  PLAN_SUBMITTED: 'PLAN_SUBMITTED',
  PLAN_VALIDATED: 'PLAN_VALIDATED',
  REPORT_REQUIRED: 'REPORT_REQUIRED',
} as const;
export type NotificationType =
  (typeof NotificationType)[keyof typeof NotificationType];

export const OnpbSection = {
  A: 'A',
  B: 'B',
  C: 'C',
} as const;
export type OnpbSection = (typeof OnpbSection)[keyof typeof OnpbSection];

export const PatientStatus = {
  ACTIVE: 'ACTIVE',
  ARCHIVED: 'ARCHIVED',
} as const;
export type PatientStatus = (typeof PatientStatus)[keyof typeof PatientStatus];

export const PaymentMethod = {
  CARD: 'CARD',
  CASH: 'CASH',
  MOBILE_MONEY: 'MOBILE_MONEY',
} as const;
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];

export const PaymentStatus = {
  DISPUTED: 'DISPUTED',
  DISTRIBUTED: 'DISTRIBUTED',
  PAID: 'PAID',
  PENDING: 'PENDING',
  REFUNDED: 'REFUNDED',
} as const;
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const PharmacyStatus = {
  ACTIVE: 'ACTIVE',
  PENDING: 'PENDING',
  REVOKED: 'REVOKED',
  SUSPENDED: 'SUSPENDED',
} as const;
export type PharmacyStatus =
  (typeof PharmacyStatus)[keyof typeof PharmacyStatus];

export const PlanStatus = {
  AVAILABLE: 'AVAILABLE',
  DELIVERED: 'DELIVERED',
  REVOKED: 'REVOKED',
  UPLOADED: 'UPLOADED',
  VALIDATED: 'VALIDATED',
  WATERMARKED: 'WATERMARKED',
} as const;
export type PlanStatus = (typeof PlanStatus)[keyof typeof PlanStatus];

export const PlanVersionStatus = {
  ACCEPTED: 'ACCEPTED',
  PROCESSING: 'PROCESSING',
  REJECTED: 'REJECTED',
  WATERMARKED: 'WATERMARKED',
} as const;
export type PlanVersionStatus =
  (typeof PlanVersionStatus)[keyof typeof PlanVersionStatus];

export const PushStatus = {
  FAILED: 'FAILED',
  PENDING: 'PENDING',
  SENT: 'SENT',
} as const;
export type PushStatus = (typeof PushStatus)[keyof typeof PushStatus];

export const RecipientType = {
  EXECUTOR: 'EXECUTOR',
  PHARMACY: 'PHARMACY',
  PLATFORM: 'PLATFORM',
} as const;
export type RecipientType = (typeof RecipientType)[keyof typeof RecipientType];

export const ReportStatus = {
  DRAFT: 'DRAFT',
  LOCKED: 'LOCKED',
  SUBMITTED: 'SUBMITTED',
} as const;
export type ReportStatus = (typeof ReportStatus)[keyof typeof ReportStatus];

export const ReviewStatus = {
  DISPUTED: 'DISPUTED',
  MODERATED: 'MODERATED',
  PUBLISHED: 'PUBLISHED',
} as const;
export type ReviewStatus = (typeof ReviewStatus)[keyof typeof ReviewStatus];

export const SplitStatus = {
  DUE: 'DUE',
  PAID: 'PAID',
} as const;
export type SplitStatus = (typeof SplitStatus)[keyof typeof SplitStatus];

export const TransferStatus = {
  ACCEPTED: 'ACCEPTED',
  COMPLETED: 'COMPLETED',
  PENDING: 'PENDING',
  REJECTED: 'REJECTED',
} as const;
export type TransferStatus =
  (typeof TransferStatus)[keyof typeof TransferStatus];

export const UserRole = {
  ADMIN: 'ADMIN',
  NUTRITIONIST: 'NUTRITIONIST',
  PHARMACY: 'PHARMACY',
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const UserStatus = {
  ACTIVE: 'ACTIVE',
  INVITED: 'INVITED',
  REVOKED: 'REVOKED',
  SUSPENDED: 'SUSPENDED',
} as const;
export type UserStatus = (typeof UserStatus)[keyof typeof UserStatus];
