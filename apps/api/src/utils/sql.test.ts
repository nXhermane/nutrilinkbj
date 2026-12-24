import { describe, expect, it } from 'bun:test';

import { escapeLike } from './sql';

describe('escapeLike', () => {
  it('échappe % en \\%', () => {
    expect(escapeLike('50%')).toBe('50\\%');
  });

  it('échappe _ en \\_', () => {
    expect(escapeLike('user_name')).toBe('user\\_name');
  });

  it('échappe \\ en \\\\', () => {
    expect(escapeLike('path\\to\\file')).toBe('path\\\\to\\\\file');
  });

  it("échappe plusieurs caractères dans l'ordre correct (\\ d'abord)", () => {
    // Ordre critique : \ doit être échappé AVANT % et _
    expect(escapeLike('100\\%_test')).toBe('100\\\\\\%\\_test');
  });

  it('gère une chaîne vide', () => {
    expect(escapeLike('')).toBe('');
  });

  it('gère une chaîne sans caractères spéciaux', () => {
    expect(escapeLike('durand')).toBe('durand');
  });

  it('gère seulement des caractères spéciaux', () => {
    expect(escapeLike('%_\\')).toBe('\\%\\_\\\\');
  });

  it("n'affecte pas les lettres, chiffres, espaces", () => {
    expect(escapeLike('Jean Dupont 123')).toBe('Jean Dupont 123');
  });

  it('échappe % et _ au milieu de la chaîne', () => {
    expect(escapeLike('test%value_name')).toBe('test\\%value\\_name');
  });

  it('préserve les caractères déjà échappés (idempotence partielle sur \\)', () => {
    // Un \ déjà échappé devient \\\\ (double échappement)
    expect(escapeLike('already\\\\escaped')).toBe('already\\\\\\\\escaped');
  });

  it('cas réel: recherche "50% de réduction"', () => {
    expect(escapeLike('50% de réduction')).toBe('50\\% de réduction');
  });

  it('cas réel: recherche "user_name_123"', () => {
    expect(escapeLike('user_name_123')).toBe('user\\_name\\_123');
  });

  it('cas réel: chemin Windows "C:\\Users\\Name"', () => {
    expect(escapeLike('C:\\Users\\Name')).toBe('C:\\\\Users\\\\Name');
  });

  it('combinaison complexe', () => {
    const input = '100%_complete\\path';
    const expected = '100\\%\\_complete\\\\path';
    expect(escapeLike(input)).toBe(expected);
  });
});
