import { describe, expect, it } from 'bun:test';

import { buildMissionNumber } from './mission-number';

describe('buildMissionNumber', () => {
  it("produit le format MIS-YYYY-XXXXX à partir de l'horloge fournie", () => {
    expect(
      buildMissionNumber(new Date(Date.UTC(2026, 10, 5)), () => '23457'),
    ).toBe('MIS-2026-23457');
  });

  it("utilise l'alphabet sans ambiguïté par défaut", () => {
    for (let i = 0; i < 200; i++) {
      expect(buildMissionNumber(new Date())).toMatch(
        /^MIS-\d{4}-[2345789]{5}$/,
      );
    }
  });
});
