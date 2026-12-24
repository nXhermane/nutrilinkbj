import { describe, expect, it } from 'bun:test';

import { buildWithdrawalCode } from './withdrawal-code';

const ALPHABET_SANS_AMBIGUITÉ = /^[234578ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/;

describe('buildWithdrawalCode', () => {
  it('produit 10 caractères dont les deux premiers viennent de la période', () => {
    const code = buildWithdrawalCode(
      new Date(Date.UTC(2026, 0, 15)),
      () => '2345789A',
    );
    expect(code).toHaveLength(10);
    expect(code.endsWith('2345789A')).toBe(true);
  });

  it("n'émet jamais un caractère ambigu", () => {
    for (let i = 0; i < 300; i++) {
      expect(buildWithdrawalCode(new Date())).toMatch(ALPHABET_SANS_AMBIGUITÉ);
    }
  });

  it('varie le préfixe selon le mois', () => {
    const janvier = buildWithdrawalCode(
      new Date(Date.UTC(2026, 0, 1)),
      () => 'AAAAAAAA',
    );
    const février = buildWithdrawalCode(
      new Date(Date.UTC(2026, 1, 1)),
      () => 'AAAAAAAA',
    );
    expect(janvier).not.toBe(février);
  });
});
