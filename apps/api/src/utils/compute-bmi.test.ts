import { describe, expect, it } from 'bun:test';

import { computeBmi } from './compute-bmi';

describe('computeBmi', () => {
  it('calcule l’IMC à partir du poids en kg et de la taille en cm', () => {
    expect(computeBmi(70, 175)).toBe(22.86);
  });

  it('arrondit à deux décimales', () => {
    expect(computeBmi(80.3, 168.5)).toBe(28.28);
  });

  it('renvoie 0 pour un poids nul', () => {
    expect(computeBmi(0, 170)).toBe(0);
  });

  it('rejecte une taille nulle ou négative', () => {
    expect(() => computeBmi(70, 0)).toThrow(RangeError);
    expect(() => computeBmi(70, -10)).toThrow(RangeError);
  });

  it('rejecte un poids négatif', () => {
    expect(() => computeBmi(-5, 170)).toThrow(RangeError);
  });

  it('rejecte une valeur non finie', () => {
    expect(() => computeBmi(Number.NaN, 170)).toThrow(RangeError);
    expect(() => computeBmi(70, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
