import { describe, expect, it } from 'bun:test';

import { generatePlanHmac, verifyPlanHmac } from './plan-hmac';

const SECRET = 'secret-de-test-nutrilink-0123456789abcdef';

const payload = {
  planNumber: 'PLN-2026-23457',
  missionId: 'mis_1',
  withdrawalCode: '2H4K7P9MBQ',
};

describe('generatePlanHmac', () => {
  it('produit une signature hexadécimale minuscule de 64 caractères', () => {
    expect(generatePlanHmac(payload, SECRET)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('est déterministe pour un même payload et un même secret', () => {
    expect(generatePlanHmac(payload, SECRET)).toBe(
      generatePlanHmac(payload, SECRET),
    );
  });

  it('utilise le secret applicatif par défaut', () => {
    const signature = generatePlanHmac(payload);

    expect(signature).toMatch(/^[0-9a-f]{64}$/);
    expect(signature).toBe(generatePlanHmac(payload));
  });

  it('change dès que le numéro de plan change', () => {
    expect(generatePlanHmac(payload, SECRET)).not.toBe(
      generatePlanHmac({ ...payload, planNumber: 'PLN-2026-34578' }, SECRET),
    );
  });

  it('change dès que la mission change', () => {
    expect(generatePlanHmac(payload, SECRET)).not.toBe(
      generatePlanHmac({ ...payload, missionId: 'mis_2' }, SECRET),
    );
  });

  it('change dès que le code de retrait change', () => {
    expect(generatePlanHmac(payload, SECRET)).not.toBe(
      generatePlanHmac({ ...payload, withdrawalCode: '2H4K7P9MBR' }, SECRET),
    );
  });

  it('change dès que le secret change', () => {
    expect(generatePlanHmac(payload, SECRET)).not.toBe(
      generatePlanHmac(payload, `${SECRET}-autre`),
    );
  });

  it('produit des signatures distinctes pour 200 plans distincts', () => {
    const signatures = new Set<string>();

    for (let i = 0; i < 200; i++) {
      signatures.add(
        generatePlanHmac({ ...payload, planNumber: `PLN-2026-${i}` }, SECRET),
      );
    }

    expect(signatures.size).toBe(200);
  });
});

describe('verifyPlanHmac', () => {
  it('accepte une signature valide', () => {
    const signature = generatePlanHmac(payload, SECRET);

    expect(verifyPlanHmac(payload, signature, SECRET)).toBe(true);
  });

  it('accepte une signature générée avec le secret par défaut', () => {
    expect(verifyPlanHmac(payload, generatePlanHmac(payload))).toBe(true);
  });

  it('refuse un payload différent', () => {
    const signature = generatePlanHmac(payload, SECRET);

    expect(
      verifyPlanHmac({ ...payload, missionId: 'mis_2' }, signature, SECRET),
    ).toBe(false);
  });

  it('refuse un secret différent', () => {
    const signature = generatePlanHmac(payload, SECRET);

    expect(verifyPlanHmac(payload, signature, `${SECRET}-autre`)).toBe(false);
  });

  it('refuse une signature vide', () => {
    expect(verifyPlanHmac(payload, '', SECRET)).toBe(false);
  });

  it('refuse une signature de mauvaise longueur sans lever d’erreur', () => {
    expect(verifyPlanHmac(payload, 'abcd', SECRET)).toBe(false);
    expect(verifyPlanHmac(payload, 'a'.repeat(128), SECRET)).toBe(false);
  });

  it('refuse une signature malformée sans lever d’erreur', () => {
    expect(verifyPlanHmac(payload, 'z'.repeat(64), SECRET)).toBe(false);
    expect(verifyPlanHmac(payload, 'pas-un-hexadecimal', SECRET)).toBe(false);
  });
});
