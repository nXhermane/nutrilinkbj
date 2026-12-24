import { PatientStatus } from '@nutrilink/database/enums';

import { db, type DbClient } from '../../lib/db';
import {
  BusinessRuleViolation,
  ConflictError,
  NotFoundError,
} from '../../lib/errors';
import { canAccessPatient, canPrescribeForPatient } from './patients.policies';

export async function requireReferringPractitioner(
  patientId: string,
  actorProfileId: string | null,
  client: DbClient = db,
): Promise<void> {
  const row = await client.orm.public.Patient.where({ id: patientId })
    .select('referringNutritionistId')
    .first();

  if (!row || !canAccessPatient(row, actorProfileId)) {
    throw new NotFoundError('Patient');
  }
}

export async function countActivePatientsForNutritionist(
  nutritionistProfileId: string,
  client: DbClient = db,
): Promise<number> {
  const aggregate = await client.orm.public.Patient.where({
    referringNutritionistId: nutritionistProfileId,
    status: PatientStatus.ACTIVE,
  }).aggregate((patient) => ({ total: patient.count() }));

  return aggregate.total;
}

export async function requireEligiblePatientForPrescribing(
  patientId: string,
  actorProfileId: string | null,
  client: DbClient = db,
): Promise<void> {
  const row = await client.orm.public.Patient.where({ id: patientId })
    .select(
      'referringNutritionistId',
      'status',
      'consentGiven',
      'consentRecordedAt',
    )
    .first();

  if (!row || !canAccessPatient(row, actorProfileId)) {
    throw new NotFoundError('Patient');
  }

  if (row.status === PatientStatus.ARCHIVED) {
    throw new ConflictError(
      'Action impossible sur un dossier patient archivé',
      { patientId },
    );
  }

  if (!canPrescribeForPatient(row)) {
    throw new BusinessRuleViolation(
      'Le consentement du patient est requis avant de créer un compte rendu ou une mission',
      { rule: 'PATIENT_CONSENT_REQUIRED' },
    );
  }
}
