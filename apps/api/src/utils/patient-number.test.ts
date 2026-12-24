import { describe, expect, it } from 'bun:test';

import { buildPatientUniqueNumber } from './patient-number';

describe('buildPatientUniqueNumber', () => {
  it('produit le format PAT-YYYYMM-XXXXX à partir de l’horloge fournie', () => {
    const number = buildPatientUniqueNumber(
      new Date(Date.UTC(2026, 10, 5)),
      () => '23457',
    );
    expect(number).toBe('PAT-202611-23457');
  });

  it('padding le mois et l’année en UTC', () => {
    const number = buildPatientUniqueNumber(
      new Date(Date.UTC(2026, 0, 31, 23, 59)),
      () => '88888',
    );
    expect(number).toBe('PAT-202601-88888');
  });

  it('utilise l’alphabet sans ambiguïté par défaut', () => {
    for (let i = 0; i < 200; i++) {
      const number = buildPatientUniqueNumber(new Date());
      expect(number).toMatch(/^PAT-\d{6}-[2345789]{5}$/);
    }
  });
});
