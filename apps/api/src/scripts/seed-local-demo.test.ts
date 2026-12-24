import { describe, expect, it } from 'bun:test';

import { OnpbSection, PharmacyStatus } from '@nutrilink/database';

import {
  assertLocalDatabaseUrl,
  DEMO_ADMIN,
  DEMO_NUTRITIONISTS,
  DEMO_PHARMACIES,
  DEMO_PHARMACY_MEMBERS,
} from './seed-local-demo';

describe('seed-local-demo — garde de base locale', () => {
  it('accepte les URLs PostgreSQL locales', () => {
    expect(() =>
      assertLocalDatabaseUrl(
        'postgresql://postgres:postgres@localhost:5432/nutrilink',
      ),
    ).not.toThrow();
    expect(() =>
      assertLocalDatabaseUrl(
        'postgresql://postgres:postgres@127.0.0.1:5432/nutrilink',
      ),
    ).not.toThrow();
  });

  it('rejette une URL PostgreSQL distante', () => {
    expect(() =>
      assertLocalDatabaseUrl('postgresql://user:password@db.example.com/demo'),
    ).toThrow('réservé à une base PostgreSQL locale');
  });
});

describe('seed-local-demo — cohérence du jeu de données', () => {
  it('fournit les données professionnelles ONPB pour chaque membre', () => {
    for (const member of DEMO_PHARMACY_MEMBERS) {
      expect(typeof member.onpbRegistrationNumber).toBe('string');
      expect(member.onpbRegistrationNumber.length).toBeGreaterThan(0);
      expect(member.onpbSection).toBe(OnpbSection.A);
      expect(Number.isInteger(member.onpbRegistrationYear)).toBe(true);
      expect(member.onpbRegistrationYear).toBeLessThanOrEqual(
        new Date().getFullYear(),
      );
    }
  });

  it('ne stocke pas de numéro de licence sur les officines', () => {
    for (const pharmacy of DEMO_PHARMACIES) {
      expect(pharmacy).not.toHaveProperty('licenseNumber');
    }
  });

  it('donne un compte distinct à chaque membre, sans collision avec les autres rôles', () => {
    const memberUserIds = DEMO_PHARMACY_MEMBERS.map((member) => member.userId);
    const otherUserIds = new Set<string>([
      DEMO_ADMIN.id,
      ...DEMO_NUTRITIONISTS.map((nutritionist) => nutritionist.userId),
    ]);

    expect(new Set(memberUserIds).size).toBe(memberUserIds.length);
    expect(memberUserIds.filter((id) => otherUserIds.has(id))).toEqual([]);
  });

  it('couvre tous les statuts d’officine', () => {
    const statuses = DEMO_PHARMACIES.map((pharmacy) => pharmacy.status);

    expect([...new Set(statuses)].toSorted()).toEqual(
      [
        PharmacyStatus.ACTIVE,
        PharmacyStatus.PENDING,
        PharmacyStatus.REVOKED,
        PharmacyStatus.SUSPENDED,
      ].toSorted(),
    );
  });

  it('réutilise les villes du jeu nutritionniste', () => {
    const nutritionistCities = new Set(
      DEMO_NUTRITIONISTS.map((nutritionist) => nutritionist.city),
    );

    for (const pharmacy of DEMO_PHARMACIES) {
      expect(nutritionistCities.has(pharmacy.city)).toBe(true);
    }
  });

  it('rattache chaque membre à une officine du jeu', () => {
    const pharmacyIds = new Set(DEMO_PHARMACIES.map((pharmacy) => pharmacy.id));

    for (const member of DEMO_PHARMACY_MEMBERS) {
      expect(pharmacyIds.has(member.pharmacyId)).toBe(true);
    }
  });

  it('fournit au moins un membre actif par officine et un membre inactif', () => {
    for (const pharmacy of DEMO_PHARMACIES) {
      const activeMembers = DEMO_PHARMACY_MEMBERS.filter(
        (member) =>
          member.pharmacyId === pharmacy.id && member.isActive === true,
      );

      expect(activeMembers.length).toBeGreaterThan(0);
    }

    expect(
      DEMO_PHARMACY_MEMBERS.some((member) => member.isActive === false),
    ).toBe(true);
  });

  it('n’utilise que des adresses e-mail fictives', () => {
    const emails = [
      DEMO_ADMIN.email,
      ...DEMO_NUTRITIONISTS.map((nutritionist) => nutritionist.email),
      ...DEMO_PHARMACY_MEMBERS.map((member) => member.email),
    ];

    for (const email of emails) {
      expect(email.endsWith('@nutrilink.test')).toBe(true);
    }
  });
});
