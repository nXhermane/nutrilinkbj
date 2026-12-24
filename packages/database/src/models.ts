// ⚠️ FICHIER GÉNÉRÉ — NE PAS ÉDITER À LA MAIN
// Régénérer avec : pnpm --filter @nutrilink/database generate:models
// Source : src/prisma/contract.json ('domain.namespaces.public.models') + src/prisma/schema/*.prisma (@default/@onUpdate pour l'optionalité en create).

import type { Models } from './prisma/contract.d';

export type AccountRow = Models.public_Account;

export type ApplicationRow = Models.public_Application;

export type AuditLogRow = Models.public_AuditLog;

export type BackupRunRow = Models.public_BackupRun;

export type ConsultationReportRow = Models.public_ConsultationReport;

export type DisputeRow = Models.public_Dispute;

export type InvitationRow = Models.public_Invitation;

export type JobRunRow = Models.public_JobRun;

export type MealPlanRow = Models.public_MealPlan;

export type MealPlanVersionRow = Models.public_MealPlanVersion;

export type MissionRow = Models.public_Mission;

export type MissionMessageRow = Models.public_MissionMessage;

export type NotificationRow = Models.public_Notification;

export type NutritionistProfileRow = Models.public_NutritionistProfile;

export type PatientRow = Models.public_Patient;

export type PatientTransferRow = Models.public_PatientTransfer;

export type PaymentRow = Models.public_Payment;

export type PharmacyRow = Models.public_Pharmacy;

export type PharmacyMemberRow = Models.public_PharmacyMember;

export type PrintLogRow = Models.public_PrintLog;

export type PushTokenRow = Models.public_PushToken;

export type ReportAttachmentRow = Models.public_ReportAttachment;

export type RevenueSplitRow = Models.public_RevenueSplit;

export type ReviewRow = Models.public_Review;

export type SessionRow = Models.public_Session;

export type TwoFactorRow = Models.public_TwoFactor;

export type UserRow = Models.public_User;

export type VerificationRow = Models.public_Verification;
