import { generateRandomCharsFromSalt } from './generate-random-chars-from-salt';

const PATIENT_NUMBER_SALT = '2345789';
const PATIENT_NUMBER_SUFFIX_LENGTH = 5;

/**
 * Numéro pérenne du dossier patient : `PAT-YYYYMM-XXXXX`.
 */
export function buildPatientUniqueNumber(
  now: Date,
  randomDigits: (count: number) => string = (count: number) =>
    generateRandomCharsFromSalt(count, PATIENT_NUMBER_SALT),
): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `PAT-${year}${month}-${randomDigits(PATIENT_NUMBER_SUFFIX_LENGTH)}`;
}
