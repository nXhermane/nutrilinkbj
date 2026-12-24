import { db } from '../lib/db';

/**
 * Nettoie la base de données de test en supprimant toutes les données.
 * L'ordre des suppressions est critique : il faut supprimer les tables avec des contraintes
 * de clés étrangères AVANT de supprimer les tables qu'elles référencent.
 */
export async function cleanupTestDatabase(): Promise<void> {
  try {
    await db.orm.public.PrintLog.where({}).deleteAll().toArray();
    await db.orm.public.ReportAttachment.where({}).deleteAll().toArray();
    await db.orm.public.AuditLog.where({}).deleteAll().toArray();
    await db.orm.public.JobRun.where({}).deleteAll().toArray();
    await db.orm.public.Dispute.where({}).deleteAll().toArray();
    await db.orm.public.RevenueSplit.where({}).deleteAll().toArray();
    await db.orm.public.Payment.where({}).deleteAll().toArray();
    await db.orm.public.MealPlanVersion.where({}).deleteAll().toArray();
    await db.orm.public.MealPlan.where({}).deleteAll().toArray();
    await db.orm.public.Application.where({}).deleteAll().toArray();
    await db.orm.public.MissionMessage.where({}).deleteAll().toArray();
    await db.orm.public.Review.where({}).deleteAll().toArray();
    await db.orm.public.Mission.where({}).deleteAll().toArray();
    await db.orm.public.ConsultationReport.where({}).deleteAll().toArray();
    await db.orm.public.PatientTransfer.where({}).deleteAll().toArray();
    await db.orm.public.Patient.where({}).deleteAll().toArray();
    await db.orm.public.PharmacyMember.where({}).deleteAll().toArray();
    await db.orm.public.Pharmacy.where({}).deleteAll().toArray();
    await db.orm.public.NutritionistProfile.where({}).deleteAll().toArray();
    await db.orm.public.Invitation.where({}).deleteAll().toArray();
    await db.orm.public.TwoFactor.where({}).deleteAll().toArray();
    await db.orm.public.Account.where({}).deleteAll().toArray();
    await db.orm.public.Session.where({}).deleteAll().toArray();
    await db.orm.public.Verification.where({}).deleteAll().toArray();
    await db.orm.public.Notification.where({}).deleteAll().toArray();
    await db.orm.public.User.where({}).deleteAll().toArray();
  } catch (error) {
    console.error('Erreur lors du nettoyage de la base de données :', error);
    throw error;
  }
}
