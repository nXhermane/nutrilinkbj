/**
 * IMC (indice de masse corporelle) = poids (kg) / taille (m)², arrondi à deux
 * décimales. La taille est saisie en centimètres ; le poids en kilogrammes.
 */
export function computeBmi(weightKg: number, heightCm: number): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(heightCm)) {
    throw new RangeError(
      'Le poids et la taille doivent être des nombres finis',
    );
  }
  if (heightCm <= 0) {
    throw new RangeError('La taille doit être strictement positive');
  }
  if (weightKg < 0) {
    throw new RangeError('Le poids ne peut pas être négatif');
  }

  const heightM = heightCm / 100;
  return Number((weightKg / (heightM * heightM)).toFixed(2));
}
