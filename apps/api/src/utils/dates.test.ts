import { describe, expect, it } from 'bun:test';

import { iso, isoOrNull } from './dates';

describe('utils - dates', () => {
  describe('iso', () => {
    it('formate un Temporal.Instant en chaîne ISO 8601', () => {
      const instant = Temporal.Instant.from('2025-06-15T10:30:00Z');
      const result = iso(instant);
      expect(result).toBe('2025-06-15T10:30:00Z');
      expect(typeof result).toBe('string');
      expect(result.length).toBeGreaterThan(0);
    });

    it('gère les instants avec des composantes sub-second', () => {
      const instant = Temporal.Instant.from('2025-01-01T00:00:00.123456789Z');
      const result = iso(instant);
      expect(result).toBe('2025-01-01T00:00:00.123456789Z');
    });
  });

  describe('isoOrNull', () => {
    it('formate un Temporal.Instant valide', () => {
      const instant = Temporal.Instant.from('2025-06-15T10:30:00Z');
      const result = isoOrNull(instant);
      expect(result).toBe('2025-06-15T10:30:00Z');
    });

    it('retourne null pour null', () => {
      const result = isoOrNull(null);
      expect(result).toBeNull();
    });

    it('retourne null pour undefined', () => {
      const result = isoOrNull(undefined);
      expect(result).toBeNull();
    });
  });
});
