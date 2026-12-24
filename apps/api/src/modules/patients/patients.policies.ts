import { PatientStatus, type PatientRow } from '@nutrilink/database';

/** Une patientèle ne se tient qu'avec un profil nutritionniste complet. */
export function canManagePatientList(
  actorProfileId: string | null,
): actorProfileId is string {
  return actorProfileId !== null;
}

/** Un dossier n'est accessible qu'à son praticien référent. */
export function canAccessPatient(
  patient: Pick<PatientRow, 'referringNutritionistId'>,
  actorProfileId: string | null,
): boolean {
  return (
    actorProfileId !== null &&
    patient.referringNutritionistId === actorProfileId
  );
}

/** Un dossier archivé passe en lecture seule. */
export function canModifyPatient(patient: Pick<PatientRow, 'status'>): boolean {
  return patient.status === PatientStatus.ACTIVE;
}

/** Seuls les dossiers actifs peuvent être archivés. */
export function canArchivePatient(
  patient: Pick<PatientRow, 'status'>,
): boolean {
  return patient.status === PatientStatus.ACTIVE;
}

/**
 * Seul un dossier actif avec un consentement patient recueilli peut faire l'objet
 * d'une prise en charge (compte rendu ou mission).
 */
export function canPrescribeForPatient(
  patient: Pick<PatientRow, 'status' | 'consentGiven' | 'consentRecordedAt'>,
): boolean {
  return (
    patient.status === PatientStatus.ACTIVE &&
    patient.consentGiven &&
    patient.consentRecordedAt !== null
  );
}
