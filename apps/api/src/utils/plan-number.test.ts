import { describe, expect, it } from 'bun:test';

import { buildPlanNumber } from './plan-number';

const ALPHABET_SANS_AMBIGUITE = /^PLN-\d{4}-[2345789]{5}$/;

describe('buildPlanNumber', () => {
  it("produit le format PLN-YYYY-XXXXX à partir de l'horloge fournie", () => {
    expect(
      buildPlanNumber(new Date(Date.UTC(2026, 10, 5)), () => '23457'),
    ).toBe('PLN-2026-23457');
  });

  it("utilise l'alphabet sans ambiguïté par défaut", () => {
    for (let i = 0; i < 200; i++) {
      expect(buildPlanNumber(new Date())).toMatch(ALPHABET_SANS_AMBIGUITE);
    }
  });

  it("dérive l'année de la date UTC, pas de l'heure locale", () => {
    // 31 décembre 2026 à 23 h 59 UTC : reste 2026 même si le fuseau local
    // bascule déjà sur 2027.
    expect(
      buildPlanNumber(
        new Date(Date.UTC(2026, 11, 31, 23, 59, 59)),
        () => '23457',
      ),
    ).toBe('PLN-2026-23457');
  });

  it('demande exactement cinq caractères au générateur', () => {
    let longueurDemandee = -1;

    const numero = buildPlanNumber(new Date(Date.UTC(2026, 10, 5)), (count) => {
      longueurDemandee = count;
      return '23457';
    });

    expect(longueurDemandee).toBe(5);
    expect(numero.endsWith('23457')).toBe(true);
  });

  it('reflète la valeur du générateur injecté', () => {
    const premier = buildPlanNumber(new Date(Date.UTC(2026, 10, 5)), () => {
      return '23457';
    });
    const second = buildPlanNumber(new Date(Date.UTC(2026, 10, 5)), () => {
      return '34578';
    });

    expect(premier).toBe('PLN-2026-23457');
    expect(second).toBe('PLN-2026-34578');
    expect(premier).not.toBe(second);
  });
});
