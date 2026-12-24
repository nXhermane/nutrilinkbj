import { describe, expect, it } from 'bun:test';

import { detectChanges } from './detecte-changes';

describe('utils - detectChanges', () => {
  it('détecte un champ modifié', () => {
    const before = { name: 'Alice', age: 30 };
    const patch = { name: 'Bob' };
    const result = detectChanges(before, patch);
    expect(result).toEqual({
      name: { from: 'Alice', to: 'Bob' },
    });
  });

  it('ignore un champ inchangé', () => {
    const before = { name: 'Alice', age: 30 };
    const patch = { name: 'Alice', age: 30 };
    const result = detectChanges(before, patch);
    expect(result).toEqual({});
  });

  it('ignore un champ à undefined dans le patch', () => {
    const before = { name: 'Alice', age: 30 };
    const patch = { name: undefined, age: 31 };
    const result = detectChanges(before, patch);
    expect(result).toEqual({
      age: { from: 30, to: 31 },
    });
  });

  it('ignore un champ absent du patch', () => {
    const before = { name: 'Alice', age: 30 };
    const patch = {};
    const result = detectChanges(before, patch);
    expect(result).toEqual({});
  });

  it('détecte plusieurs champs modifiés', () => {
    const before = { name: 'Alice', age: 30, city: 'Paris' };
    const patch = { name: 'Bob', city: 'Lyon' };
    const result = detectChanges(before, patch);
    expect(result).toEqual({
      name: { from: 'Alice', to: 'Bob' },
      city: { from: 'Paris', to: 'Lyon' },
    });
  });

  it("détecte tous les champs d'un patch sur un before vide", () => {
    const before = {};
    const patch = { name: 'Alice', age: 30 };
    const result = detectChanges(before, patch);
    expect(result).toEqual({
      name: { from: undefined, to: 'Alice' },
      age: { from: undefined, to: 30 },
    });
  });

  it('retourne un objet vide pour un patch vide', () => {
    const before = { name: 'Alice' };
    const result = detectChanges(before, {});
    expect(result).toEqual({});
  });

  it('compare correctement les tableaux par valeur (JSON.stringify)', () => {
    const before = { tags: ['a', 'b'] };
    const patch = { tags: ['a', 'b'] };
    const result = detectChanges(before, patch);
    expect(result).toEqual({});
  });

  it('détecte une modification de tableau', () => {
    const before = { tags: ['a', 'b'] };
    const patch = { tags: ['a', 'c'] };
    const result = detectChanges(before, patch);
    expect(result).toEqual({
      tags: { from: ['a', 'b'], to: ['a', 'c'] },
    });
  });
});
