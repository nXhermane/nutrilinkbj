import { describe, expect, it } from 'bun:test';

import { decodeCursor, encodeCursor } from './cursor';

describe('encodeCursor / decodeCursor', () => {
  const samplePayload = {
    createdAt: Temporal.Instant.from('2026-11-05T08:30:00Z'),
    id: 'patient-123-abc',
  };

  it('encodeCursor produit une chaîne base64url valide', () => {
    const encoded = encodeCursor(samplePayload);

    expect(typeof encoded).toBe('string');
    expect(encoded.length).toBeGreaterThan(0);
    // base64url : pas de +, /, =
    expect(encoded).not.toMatch(/[+/=]/);
  });

  it('decodeCursor restaure le payload original (round-trip)', () => {
    const encoded = encodeCursor(samplePayload);
    const decoded = decodeCursor(encoded);

    expect(decoded.id).toBe(samplePayload.id);
    expect(decoded.createdAt.equals(samplePayload.createdAt)).toBeTrue();
  });

  it('encodeCursor inclut createdAt en ISO 8601 et id', () => {
    const encoded = encodeCursor(samplePayload);
    const raw = Buffer.from(encoded, 'base64url').toString();
    const parsed = JSON.parse(raw);

    expect(parsed.c).toBe('2026-11-05T08:30:00Z');
    expect(parsed.i).toBe('patient-123-abc');
  });

  it('decodeCursor lève ValidationError sur base64 invalide', () => {
    expect(() => decodeCursor('!!!invalid-base64!!!')).toThrow();
    expect(() => decodeCursor('!!!invalid-base64!!!')).toThrow(
      'Curseur invalide',
    );
  });

  it('decodeCursor lève ValidationError sur JSON invalide', () => {
    const invalidJson = Buffer.from('not json').toString('base64url');
    expect(() => decodeCursor(invalidJson)).toThrow('Curseur invalide');
  });

  it('decodeCursor lève ValidationError si champ c manquant', () => {
    const missingC = Buffer.from(JSON.stringify({ i: 'id' })).toString(
      'base64url',
    );
    expect(() => decodeCursor(missingC)).toThrow('Curseur invalide');
  });

  it('decodeCursor lève ValidationError si champ i manquant', () => {
    const missingI = Buffer.from(
      JSON.stringify({ c: '2026-11-05T08:30:00Z' }),
    ).toString('base64url');
    expect(() => decodeCursor(missingI)).toThrow('Curseur invalide');
  });

  it("decodeCursor lève ValidationError si c n'est pas une chaîne", () => {
    const wrongType = Buffer.from(JSON.stringify({ c: 123, i: 'id' })).toString(
      'base64url',
    );
    expect(() => decodeCursor(wrongType)).toThrow('Curseur invalide');
  });

  it("decodeCursor lève ValidationError si i n'est pas une chaîne", () => {
    const wrongType = Buffer.from(
      JSON.stringify({ c: '2026-11-05T08:30:00Z', i: 456 }),
    ).toString('base64url');
    expect(() => decodeCursor(wrongType)).toThrow('Curseur invalide');
  });

  it('decodeCursor lève ValidationError sur ISO invalide', () => {
    const badIso = Buffer.from(
      JSON.stringify({ c: 'not-a-date', i: 'id' }),
    ).toString('base64url');
    expect(() => decodeCursor(badIso)).toThrow('Curseur invalide');
  });

  it('gère des IDs avec caractères spéciaux', () => {
    const payload = {
      createdAt: Temporal.Instant.from('2026-11-05T08:30:00Z'),
      id: 'patient_123-abc/def+ghi',
    };
    const decoded = decodeCursor(encodeCursor(payload));
    expect(decoded.id).toBe(payload.id);
  });

  it('gère des instants à différentes précisions', () => {
    const payload = {
      createdAt: Temporal.Instant.from('2026-11-05T08:30:00.123456789Z'),
      id: 'id-1',
    };
    const decoded = decodeCursor(encodeCursor(payload));
    expect(decoded.createdAt.equals(payload.createdAt)).toBeTrue();
  });
});
