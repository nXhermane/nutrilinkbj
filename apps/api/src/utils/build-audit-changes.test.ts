import { describe, expect, it } from 'bun:test';

import type { AuditFieldPolicy } from '../modules/audit/audit.types';
import { buildAuditChanges } from './build-audit-changes';
import type { DetectedChanges } from './detecte-changes';

interface TestEntity {
  city?: string;
  firstName?: string;
  lastName?: string;
  biography?: string | null;
  notes?: number;
  defaultFee?: number;
  phoneNumber?: string;
}

describe('utils - buildAuditChanges', () => {
  it('inclut un champ en mode values dans values avec from/to', () => {
    const changes: DetectedChanges<TestEntity> = {
      city: { from: 'Paris', to: 'Lyon' },
    };
    const policy: AuditFieldPolicy<TestEntity> = { city: 'values' };
    const result = buildAuditChanges(changes, policy);
    expect(result).toEqual({
      changedFields: ['city'],
      values: { city: { from: 'Paris', to: 'Lyon' } },
    });
  });

  it('inclut un champ en mode name_only dans changedFields mais pas dans values', () => {
    const changes: DetectedChanges<TestEntity> = {
      firstName: { from: 'Alice', to: 'Bob' },
    };
    const policy: AuditFieldPolicy<TestEntity> = { firstName: 'name_only' };
    const result = buildAuditChanges(changes, policy);
    expect(result).toEqual({
      changedFields: ['firstName'],
      values: {},
    });
  });

  it('ignore un champ absent de la politique', () => {
    const changes: DetectedChanges<TestEntity> = {
      biography: { from: null, to: 'Une belle biographie' },
    };
    const policy: AuditFieldPolicy<TestEntity> = { city: 'values' };
    const result = buildAuditChanges(changes, policy);
    expect(result).toBeNull();
  });

  it("retourne null si aucun champ audité n'est présent", () => {
    const changes: DetectedChanges<TestEntity> = {
      biography: { from: null, to: 'texte' },
      notes: { from: 1, to: 2 },
    };
    const policy: AuditFieldPolicy<TestEntity> = {};
    const result = buildAuditChanges(changes, policy);
    expect(result).toBeNull();
  });

  it('retourne null si les changements sont vides', () => {
    const policy: AuditFieldPolicy<TestEntity> = { city: 'values' };
    const result = buildAuditChanges({}, policy);
    expect(result).toBeNull();
  });

  it('gère un seul champ audité', () => {
    const changes: DetectedChanges<TestEntity> = {
      city: { from: 'Paris', to: 'Lyon' },
      biography: { from: null, to: 'texte' },
    };
    const policy: AuditFieldPolicy<TestEntity> = { city: 'values' };
    const result = buildAuditChanges(changes, policy);
    expect(result).toEqual({
      changedFields: ['city'],
      values: { city: { from: 'Paris', to: 'Lyon' } },
    });
  });

  it('values ne contient que les champs en mode values', () => {
    const changes: DetectedChanges<TestEntity> = {
      firstName: { from: 'Alice', to: 'Bob' },
      city: { from: 'Paris', to: 'Lyon' },
    };
    const policy: AuditFieldPolicy<TestEntity> = {
      firstName: 'name_only',
      city: 'values',
    };
    const result = buildAuditChanges(changes, policy);
    expect(result).toEqual({
      changedFields: ['firstName', 'city'],
      values: { city: { from: 'Paris', to: 'Lyon' } },
    });
  });

  it('mélange values et name_only avec plusieurs champs', () => {
    const changes: DetectedChanges<TestEntity> = {
      firstName: { from: 'Alice', to: 'Bob' },
      lastName: { from: 'Dupont', to: 'Durand' },
      city: { from: 'Paris', to: 'Lyon' },
      defaultFee: { from: 5000, to: 6000 },
      phoneNumber: { from: '0123456789', to: '0198765432' },
    };
    const policy: AuditFieldPolicy<TestEntity> = {
      firstName: 'name_only',
      lastName: 'name_only',
      city: 'values',
      defaultFee: 'values',
      phoneNumber: 'name_only',
    };
    const result = buildAuditChanges(changes, policy);
    expect(result).toEqual({
      changedFields: [
        'firstName',
        'lastName',
        'city',
        'defaultFee',
        'phoneNumber',
      ],
      values: {
        city: { from: 'Paris', to: 'Lyon' },
        defaultFee: { from: 5000, to: 6000 },
      },
    });
  });
});
