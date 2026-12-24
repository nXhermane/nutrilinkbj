import { PatientStatus } from '@nutrilink/database';

import { db } from '../lib/db';
import { buildNutritionistProfile } from './profiles-builders';

export type BuildPatientInput = {
  id?: string;
  uniqueNumber?: string;
  pseudonym?: string;
  referringNutritionistId?: string;
  status?: PatientStatus;
  consentGiven?: boolean;
  consentRecordedAt?: Temporal.Instant | null;
};

export async function buildPatient(overrides: BuildPatientInput = {}) {
  const referringNutritionistId =
    overrides.referringNutritionistId ?? (await buildNutritionistProfile()).id;

  return db.orm.public.Patient.create({
    id: overrides.id ?? `pat_${crypto.randomUUID()}`,
    uniqueNumber:
      overrides.uniqueNumber ?? `PAT-TEST-${crypto.randomUUID().slice(0, 8)}`,
    pseudonym: overrides.pseudonym ?? 'Dossier de test',
    referringNutritionistId,
    status: overrides.status ?? PatientStatus.ACTIVE,
    consentGiven: overrides.consentGiven ?? true,
    consentRecordedAt:
      overrides.consentRecordedAt ??
      Temporal.Instant.fromEpochMilliseconds(Date.now()),
  });
}
