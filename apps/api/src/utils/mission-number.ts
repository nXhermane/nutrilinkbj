import { generateRandomCharsFromSalt } from './generate-random-chars-from-salt';

const MISSION_NUMBER_ALPHABET = '2345789';
const MISSION_NUMBER_SUFFIX_LENGTH = 5;

/**
 * Référence lisible d'une mission : `MIS-YYYY-XXXXX`.
 */
export function buildMissionNumber(
  now: Date,
  randomDigits: (count: number) => string = (count: number) =>
    generateRandomCharsFromSalt(count, MISSION_NUMBER_ALPHABET),
): string {
  return `MIS-${now.getUTCFullYear()}-${randomDigits(MISSION_NUMBER_SUFFIX_LENGTH)}`;
}
