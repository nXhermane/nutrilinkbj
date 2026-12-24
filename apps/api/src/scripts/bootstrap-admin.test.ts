import { describe, expect, it } from 'bun:test';
import { randomUUID } from 'node:crypto';

import { UserRole, UserStatus } from '@nutrilink/database';
import { hashPassword, verifyPassword } from 'better-auth/crypto';

import { db } from '../lib/db';
import { buildUser } from '../test/builders';
import { isDatabaseAvailable } from '../test/db-availability';
import { cleanupTestDatabase } from '../test/db-cleanup';
import {
  generateAdminPassword,
  isValidEmail,
  buildAdminInDatabase,
  resetAdminPassword,
} from './bootstrap-admin';

describe('bootstrap-admin — fonctions pures', () => {
  describe('isValidEmail', () => {
    it('accepte des emails valides', () => {
      expect(isValidEmail('admin@nutrilink.test')).toBe(true);
      expect(isValidEmail('  admin@nutrilink.test  ')).toBe(true);
    });

    it('rejette des emails invalides', () => {
      expect(isValidEmail('')).toBe(false);
      expect(isValidEmail('pas-un-email')).toBe(false);
      expect(isValidEmail('@nutrilink.test')).toBe(false);
      expect(isValidEmail('admin@')).toBe(false);
    });
  });

  describe('generateAdminPassword', () => {
    it('produit des mots de passe de 32 caractères (24 octets base64url = 32)', () => {
      const pw = generateAdminPassword();
      expect(pw.length).toBe(32);
      expect(typeof pw).toBe('string');
    });

    it('produit des valeurs distinctes', () => {
      const a = generateAdminPassword();
      const b = generateAdminPassword();
      expect(a).not.toBe(b);
    });
  });

  describe('aller-retour hashPassword / verifyPassword (R-05)', () => {
    it('produit un hash que verifyPassword valide', async () => {
      const pw = generateAdminPassword();
      const hash = await hashPassword(pw);
      const ok = await verifyPassword({ hash, password: pw });
      expect(ok).toBe(true);
    });

    it('rejette un mauvais mot de passe', async () => {
      const pw = generateAdminPassword();
      const hash = await hashPassword(pw);
      const ok = await verifyPassword({
        hash,
        password: 'mauvais-mot-de-passe',
      });
      expect(ok).toBe(false);
    });
  });
});

describe('bootstrap-admin — intégration BDD', () => {
  it("refuse d'amorcer si un ADMIN ACTIVE existe déjà", async () => {
    const dbAvailable = await isDatabaseAvailable();
    if (!dbAvailable) {
      console.log(
        '[bootstrap-admin] Base de données injoignable : test BDD ignoré.',
      );
      return;
    }

    try {
      await cleanupTestDatabase();
      await buildUser({
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
        emailVerified: true,
      });

      await expect(
        buildAdminInDatabase(
          'admin-test@nutrilink.local',
          'Test',
          generateAdminPassword(),
        ),
      ).rejects.toThrow('Un administrateur actif existe déjà');
    } finally {
      await cleanupTestDatabase();
    }
  }, 30000);

  it('crée un compte ADMIN et un Account compatible Better Auth', async () => {
    const dbAvailable = await isDatabaseAvailable();
    if (!dbAvailable) {
      console.log(
        '[bootstrap-admin] Base de données injoignable : test BDD ignoré.',
      );
      return;
    }

    try {
      await cleanupTestDatabase();
      const pw = generateAdminPassword();
      const result = await buildAdminInDatabase(
        'admin-creation@nutrilink.local',
        'Admin Créé',
        pw,
      );

      expect(result.userId).toBeDefined();
      expect(result.email).toBe('admin-creation@nutrilink.local');

      const accountRow = await db.orm.public.Account.where({
        userId: result.userId,
      }).first();
      const verified = await verifyPassword({
        hash: accountRow?.password ?? '',
        password: pw,
      }).catch(() => false);
      expect(verified).toBe(true);
    } finally {
      await cleanupTestDatabase();
    }
  }, 30000);

  it("réinitialise le mot de passe d'un admin existant (génération automatique)", async () => {
    const dbAvailable = await isDatabaseAvailable();
    if (!dbAvailable) {
      console.log(
        '[bootstrap-admin] Base de données injoignable : test BDD ignoré.',
      );
      return;
    }

    try {
      await cleanupTestDatabase();
      const existing = await buildUser({
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
        emailVerified: true,
        email: 'admin-reset@nutrilink.local',
      });
      await db.orm.public.Account.create({
        id: randomUUID(),
        accountId: existing.id,
        providerId: 'credential',
        userId: existing.id,
        password: await hashPassword('AncienMotDePasse!'),
        createdAt: Temporal.Instant.fromEpochMilliseconds(Date.now()),
      });

      const result = await resetAdminPassword('admin-reset@nutrilink.local');

      expect(result.userId).toBe(existing.id);
      expect(result.email).toBe('admin-reset@nutrilink.local');
      expect(typeof result.password).toBe('string');
      expect(result.password.length).toBe(32);

      const accountRow = await db.orm.public.Account.where({
        userId: result.userId,
      }).first();
      const verified = await verifyPassword({
        hash: accountRow?.password ?? '',
        password: result.password,
      }).catch(() => false);
      expect(verified).toBe(true);
    } finally {
      await cleanupTestDatabase();
    }
  }, 30000);

  it('réinitialise le mot de passe avec un mot de passe fourni', async () => {
    const dbAvailable = await isDatabaseAvailable();
    if (!dbAvailable) {
      console.log(
        '[bootstrap-admin] Base de données injoignable : test BDD ignoré.',
      );
      return;
    }

    try {
      await cleanupTestDatabase();
      const existing = await buildUser({
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
        emailVerified: true,
        email: 'admin-reset-provided@nutrilink.local',
      });
      await db.orm.public.Account.create({
        id: randomUUID(),
        accountId: existing.id,
        providerId: 'credential',
        userId: existing.id,
        password: await hashPassword('MotInitial123!'),
        createdAt: Temporal.Instant.fromEpochMilliseconds(Date.now()),
      });

      const newPassword = 'MonNouveauMotDePasse123!';
      const result = await resetAdminPassword(
        'admin-reset-provided@nutrilink.local',
        newPassword,
      );

      expect(result.password).toBe(newPassword);

      const accountRow = await db.orm.public.Account.where({
        userId: result.userId,
      }).first();
      const verified = await verifyPassword({
        hash: accountRow?.password ?? '',
        password: newPassword,
      }).catch(() => false);
      expect(verified).toBe(true);
    } finally {
      await cleanupTestDatabase();
    }
  }, 30000);

  it('rejette la réinitialisation pour un utilisateur introuvable', async () => {
    const dbAvailable = await isDatabaseAvailable();
    if (!dbAvailable) {
      console.log(
        '[bootstrap-admin] Base de données injoignable : test BDD ignoré.',
      );
      return;
    }

    try {
      await cleanupTestDatabase();
      await expect(
        resetAdminPassword('inconnu@nutrilink.local'),
      ).rejects.toThrow('Utilisateur introuvable.');
    } finally {
      await cleanupTestDatabase();
    }
  }, 30000);
});
