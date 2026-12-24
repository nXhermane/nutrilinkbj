import type { PatientRow } from '@nutrilink/database';

import { isoOrNull, iso } from '../../utils/dates';
import type { PatientResponse } from './patients.types';

export function toPatientResponse(row: PatientRow): PatientResponse {
  return {
    id: row.id,
    uniqueNumber: row.uniqueNumber,
    pseudonym: row.pseudonym,
    referringNutritionistId: row.referringNutritionistId,
    status: row.status,
    consentGiven: row.consentGiven,
    consentRecordedAt: isoOrNull(row.consentRecordedAt),
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}
