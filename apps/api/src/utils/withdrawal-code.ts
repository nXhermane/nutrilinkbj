import { generateRandomCharsFromSalt } from './generate-random-chars-from-salt';

/**
 * Alphabet sans ambiguïté : `0`, `1`, `6`, `9` et les lettres `I`, `L`, `O`
 * exclus (confusion visuelle au comptoir d'officine).
 */
const WITHDRAWAL_CODE_ALPHABET = '234578ABCDEFGHJKMNPQRSTUVWXYZ';
const WITHDRAWAL_CODE_RANDOM_LENGTH = 8;

/** Empreinte de période : année puis mois, encodés dans le même alphabet. */
function periodPrefix(now: Date): string {
  const yearChar =
    WITHDRAWAL_CODE_ALPHABET[
      now.getUTCFullYear() % WITHDRAWAL_CODE_ALPHABET.length
    ];
  const monthChar =
    WITHDRAWAL_CODE_ALPHABET[
      now.getUTCMonth() % WITHDRAWAL_CODE_ALPHABET.length
    ];
  return `${yearChar}${monthChar}`;
}

/**
 * Code de retrait non devinable : deux caractères de période (année, mois) puis
 * huit caractères aléatoires, soit 10 caractères et ~39 bits d'entropie.
 */
export function buildWithdrawalCode(
  now: Date,
  randomChars: (count: number) => string = (count: number) =>
    generateRandomCharsFromSalt(count, WITHDRAWAL_CODE_ALPHABET),
): string {
  return periodPrefix(now) + randomChars(WITHDRAWAL_CODE_RANDOM_LENGTH);
}
