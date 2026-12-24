import { describe, expect, it } from 'bun:test';

import {
  assertSafeStorageKey,
  assertValidPresignedExpiration,
  buildContentDispositionHeader,
  sanitizeDownloadFilename,
} from './storage-key';

describe('assertSafeStorageKey', () => {
  it('accepte une clé relative valide', () => {
    expect(assertSafeStorageKey('meal-plans/mis_1/v1/raw_123.pdf')).toBe(
      'meal-plans/mis_1/v1/raw_123.pdf',
    );
  });

  it('rejette les séquences de traversée et caractères dangereux', () => {
    for (const invalide of [
      '',
      '/meal-plans/a.pdf',
      'meal-plans/a.pdf/',
      'meal-plans//a.pdf',
      'meal-plans/../secret.pdf',
      'meal-plans/./a.pdf',
      'meal-plans\\a.pdf',
      '.meta/secret.json',
      'meal-plans/.meta/a.pdf',
      'meal-plans/a\x00.pdf',
    ]) {
      expect(() => assertSafeStorageKey(invalide)).toThrow(
        'Clé de stockage invalide',
      );
    }
  });
});

describe('assertValidPresignedExpiration', () => {
  it('applique 900s par défaut et valide les bornes SigV4', () => {
    expect(assertValidPresignedExpiration()).toBe(900);
    expect(assertValidPresignedExpiration(60)).toBe(60);
    expect(assertValidPresignedExpiration(604800)).toBe(604800);
    expect(() => assertValidPresignedExpiration(0)).toThrow();
    expect(() => assertValidPresignedExpiration(604801)).toThrow();
    expect(() => assertValidPresignedExpiration(1.5)).toThrow();
  });
});

describe('buildContentDispositionHeader', () => {
  it('nettoie les caractères dangereux et produit un en-tête RFC 6266', () => {
    expect(sanitizeDownloadFilename('plan"\r\n;../evil.pdf')).toBe(
      'plan____.._evil.pdf',
    );
    const header = buildContentDispositionHeader('PLN-2026-12345-v1.pdf');
    expect(header).toBe(
      `attachment; filename="PLN-2026-12345-v1.pdf"; filename*=UTF-8''PLN-2026-12345-v1.pdf`,
    );
  });
});
