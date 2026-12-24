import { generateRandomCharsFromSalt } from './generate-random-chars-from-salt';

const PLAN_NUMBER_ALPHABET = '2345789';
const PLAN_NUMBER_SUFFIX_LENGTH = 5;

/**
 * Référence lisible d'un plan alimentaire : `PLN-YYYY-XXXXX`.
 */
export function buildPlanNumber(
  now: Date,
  randomDigits: (count: number) => string = (count: number) =>
    generateRandomCharsFromSalt(count, PLAN_NUMBER_ALPHABET),
): string {
  return `PLN-${now.getUTCFullYear()}-${randomDigits(PLAN_NUMBER_SUFFIX_LENGTH)}`;
}
