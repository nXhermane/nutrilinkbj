import { beforeEach, describe, expect, it } from 'bun:test';

import { PharmacyStatus, UserRole, UserStatus } from '@nutrilink/database';

import { db } from '../../lib/db';
import {
  BusinessRuleViolation,
  ConflictError,
  NotFoundError,
} from '../../lib/errors';
import { FixedClock } from '../../providers/clock/fixed.provider';
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import {
  buildNutritionistProfile,
  buildPharmacy,
  buildPharmacyMember,
} from '../../test/profiles-builders';
import {
  activatePharmacyProfile,
  approvePharmacyProfile,
  listNutritionistProfiles,
  listPharmacies,
  revokePharmacyProfile,
  suspendPharmacyProfile,
  verifyNutritionistProfile,
} from './profiles.admin.service';
import type { ProfileAdminActor } from './profiles.admin.types';
import {
  PROFILE_AUDIT_ACTIONS,
  PROFILE_RESOURCES_TYPE,
} from './profiles.audit';
import type { ProfileAuditContext } from './profiles.types';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const FIXED_NOW = Temporal.Instant.from('2026-11-21T10:00:00Z');
const CONTEXT_ESSAI: ProfileAuditContext = {
  requestId: 'req-test-admin',
  ipAddress: '203.0.113.20',
  userAgent: 'NutriLink-Test/1.0',
};

function dependances() {
  return { clock: new FixedClock(FIXED_NOW.epochMilliseconds) };
}

function acteur(admin: {
  id: string;
  name?: string | null;
}): ProfileAdminActor {
  return { id: admin.id, name: admin.name ?? null };
}

async function expectError<T extends Error>(
  promise: Promise<unknown>,
  ctor: new (...args: never[]) => T,
): Promise<T> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ctor) return error;
    throw new Error(`erreur attendue ${ctor.name}, reçue : ${String(error)}`, {
      cause: error,
    });
  }
  throw new Error(`${ctor.name} attendue, aucune erreur levée`);
}

function metadataDeAudit(metadata: unknown): Record<string, unknown> {
  return metadata as Record<string, unknown>;
}

async function troisEntreesDatesDistinctes(
  creer: (createdAt: Temporal.Instant) => Promise<unknown>,
): Promise<void> {
  const base = Date.parse('2026-11-20T10:00:00Z');
  await Promise.all(
    [0, 1, 2].map((index) =>
      creer(Temporal.Instant.fromEpochMilliseconds(base + index * 1000)),
    ),
  );
}

const CLES_PROFILS = ['nextCursor', 'pagination', 'profiles'];
const CLES_PHARMACIES = ['nextCursor', 'pagination', 'pharmacies'];

async function creerProfilNutritionniste(
  overrides: Parameters<typeof buildNutritionistProfile>[0] = {},
) {
  const user = await buildUser({ role: UserRole.NUTRITIONIST });
  return buildNutritionistProfile({ userId: user.id, ...overrides });
}

describeDatabase('profiles.admin.service (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('vérifie un nutritionniste existant et journalise l’action admin', async () => {
    const admin = await buildUser({
      role: UserRole.ADMIN,
      name: 'Administrateur de test',
    });
    const cible = await buildUser({ role: UserRole.NUTRITIONIST });
    const profil = await buildNutritionistProfile({ userId: cible.id });

    const response = await verifyNutritionistProfile(
      profil.id,
      acteur(admin),
      CONTEXT_ESSAI,
      dependances(),
    );

    expect(response.isVerified).toBe(true);
    expect(response.verifiedAt).toBe(FIXED_NOW.toString());
    expect(response.verifiedById).toBe(admin.id);
    expect(response.user?.status).toBe(UserStatus.ACTIVE);

    const rangee = await db.orm.public.NutritionistProfile.where({
      id: profil.id,
    }).first();
    expect(rangee?.isVerified).toBe(true);
    expect(rangee?.verifiedAt?.toString()).toBe(FIXED_NOW.toString());
    expect(rangee?.verifiedById).toBe(admin.id);

    const audit = await db.orm.public.AuditLog.where({
      action: PROFILE_AUDIT_ACTIONS.NUTRITIONIST_VERIFIED,
      resourceId: profil.id,
    }).first();
    expect(audit?.userId).toBe(admin.id);
    expect(audit?.resource).toBe(PROFILE_RESOURCES_TYPE.NUTRITIONIST);
    expect(audit?.ipAddress).toBe(CONTEXT_ESSAI.ipAddress);
    expect(metadataDeAudit(audit?.metadata)).toMatchObject({
      adminId: admin.id,
      adminName: 'Administrateur de test',
      targetUserId: cible.id,
      professionalId: profil.professionalId,
    });
  });

  it('id de profil nutritionniste inexistant ⇒ 404 explicite et aucun audit', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });

    const error = await expectError(
      verifyNutritionistProfile(
        'nprof_inexistant',
        acteur(admin),
        CONTEXT_ESSAI,
        dependances(),
      ),
      NotFoundError,
    );

    expect(error.statusCode).toBe(404);
    expect(error.message).toBe('Ressource introuvable : Profil nutritionniste');
    const profils = await db.orm.public.NutritionistProfile.where({
      id: 'nprof_inexistant',
    }).all();
    expect(profils).toHaveLength(0);
    const audits = await db.orm.public.AuditLog.where({
      action: PROFILE_AUDIT_ACTIONS.NUTRITIONIST_VERIFIED,
    }).all();
    expect(audits).toHaveLength(0);
  });

  it('nutritionniste déjà vérifié ⇒ 409, état inchangé et aucun audit', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    const cible = await buildUser({ role: UserRole.NUTRITIONIST });
    const avant = Temporal.Instant.from('2026-01-01T00:00:00Z');
    const profil = await buildNutritionistProfile({
      userId: cible.id,
      isVerified: true,
      verifiedAt: avant,
      verifiedById: admin.id,
    });

    const error = await expectError(
      verifyNutritionistProfile(
        profil.id,
        acteur(admin),
        CONTEXT_ESSAI,
        dependances(),
      ),
      ConflictError,
    );

    expect(error.statusCode).toBe(409);
    expect(error.message).toBe('Profil nutritionniste déjà vérifié');
    const rangee = await db.orm.public.NutritionistProfile.where({
      id: profil.id,
    }).first();
    expect(rangee?.verifiedAt?.toString()).toBe(avant.toString());
    expect(rangee?.verifiedById).toBe(admin.id);
    const audits = await db.orm.public.AuditLog.where({
      action: PROFILE_AUDIT_ACTIONS.NUTRITIONIST_VERIFIED,
    }).all();
    expect(audits).toHaveLength(0);
  });

  it('approuve une officine existante et journalise l’action admin', async () => {
    const admin = await buildUser({
      role: UserRole.ADMIN,
      name: 'Administratrice de test',
    });
    const cible = await buildUser({ role: UserRole.PHARMACY });
    const pharmacie = await buildPharmacy();
    await buildPharmacyMember({
      pharmacyId: pharmacie.id,
      userId: cible.id,
    });

    const response = await approvePharmacyProfile(
      pharmacie.id,
      acteur(admin),
      CONTEXT_ESSAI,
      dependances(),
    );

    expect(response.status).toBe(PharmacyStatus.ACTIVE);
    expect(response.approvedAt).toBe(FIXED_NOW.toString());
    expect(response.approvedById).toBe(admin.id);

    const rangee = await db.orm.public.Pharmacy.where({
      id: pharmacie.id,
    }).first();
    expect(rangee?.status).toBe(PharmacyStatus.ACTIVE);
    expect(rangee?.approvedAt?.toString()).toBe(FIXED_NOW.toString());
    expect(rangee?.approvedById).toBe(admin.id);

    const audit = await db.orm.public.AuditLog.where({
      action: PROFILE_AUDIT_ACTIONS.PHARMACY_APPROVED,
      resourceId: pharmacie.id,
    }).first();
    expect(audit?.userId).toBe(admin.id);
    expect(audit?.resource).toBe(PROFILE_RESOURCES_TYPE.PHARMACY);
    expect(metadataDeAudit(audit?.metadata)).toMatchObject({
      adminId: admin.id,
      adminName: 'Administratrice de test',
    });
    expect(metadataDeAudit(audit?.metadata)).not.toHaveProperty(
      'licenseNumber',
    );
    expect(metadataDeAudit(audit?.metadata)).not.toHaveProperty('targetUserId');
    expect(metadataDeAudit(audit?.metadata)).not.toHaveProperty('membershipId');
  });

  it('id d’officine inexistant ⇒ 404 explicite et aucun audit', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });

    const error = await expectError(
      approvePharmacyProfile(
        'pharm_inexistante',
        acteur(admin),
        CONTEXT_ESSAI,
        dependances(),
      ),
      NotFoundError,
    );

    expect(error.statusCode).toBe(404);
    expect(error.message).toBe('Ressource introuvable : Officine');
    const audits = await db.orm.public.AuditLog.where({
      action: PROFILE_AUDIT_ACTIONS.PHARMACY_APPROVED,
    }).all();
    expect(audits).toHaveLength(0);
  });

  it('officine sans membre actif ⇒ BusinessRuleViolation 422 avec rule', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    const pharmacie = await buildPharmacy();

    const error = await expectError(
      approvePharmacyProfile(
        pharmacie.id,
        acteur(admin),
        CONTEXT_ESSAI,
        dependances(),
      ),
      BusinessRuleViolation,
    );

    expect(error.statusCode).toBe(422);
    expect(error.message).toBe(
      "Aucun membre actif n'est rattaché à cette officine",
    );
    expect(error.details).toMatchObject({
      rule: 'PHARMACY_ACTIVE_MEMBER_REQUIRED',
    });
    const rangee = await db.orm.public.Pharmacy.where({
      id: pharmacie.id,
    }).first();
    expect(rangee?.status).toBe(PharmacyStatus.PENDING);
    expect(rangee?.approvedAt).toBeNull();
    const audits = await db.orm.public.AuditLog.where({
      action: PROFILE_AUDIT_ACTIONS.PHARMACY_APPROVED,
    }).all();
    expect(audits).toHaveLength(0);
  });

  it('membre inactif seulement ⇒ 422 et officine non approuvée', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    const cible = await buildUser({ role: UserRole.PHARMACY });
    const pharmacie = await buildPharmacy();
    await buildPharmacyMember({
      pharmacyId: pharmacie.id,
      userId: cible.id,
      isActive: false,
    });

    const error = await expectError(
      approvePharmacyProfile(
        pharmacie.id,
        acteur(admin),
        CONTEXT_ESSAI,
        dependances(),
      ),
      BusinessRuleViolation,
    );

    expect(error.statusCode).toBe(422);
    const rangee = await db.orm.public.Pharmacy.where({
      id: pharmacie.id,
    }).first();
    expect(rangee?.status).toBe(PharmacyStatus.PENDING);
    expect(rangee?.approvedAt).toBeNull();
  });

  it('officine déjà approuvée ⇒ 409 même sans membre actif, état inchangé et aucun audit', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    const avant = Temporal.Instant.from('2026-01-01T00:00:00Z');
    const pharmacie = await buildPharmacy({
      status: PharmacyStatus.ACTIVE,
      approvedAt: avant,
      approvedById: admin.id,
    });

    const error = await expectError(
      approvePharmacyProfile(
        pharmacie.id,
        acteur(admin),
        CONTEXT_ESSAI,
        dependances(),
      ),
      ConflictError,
    );

    expect(error.statusCode).toBe(409);
    expect(error.message).toBe('Officine déjà approuvée');
    const rangee = await db.orm.public.Pharmacy.where({
      id: pharmacie.id,
    }).first();
    expect(rangee?.approvedAt?.toString()).toBe(avant.toString());
    expect(rangee?.approvedById).toBe(admin.id);
    const audits = await db.orm.public.AuditLog.where({
      action: PROFILE_AUDIT_ACTIONS.PHARMACY_APPROVED,
    }).all();
    expect(audits).toHaveLength(0);
  });

  it('active une officine suspendue et journalise la transition', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    const pharmacie = await buildPharmacy({ status: PharmacyStatus.SUSPENDED });

    const response = await activatePharmacyProfile(
      pharmacie.id,
      acteur(admin),
      CONTEXT_ESSAI,
    );

    expect(response.status).toBe(PharmacyStatus.ACTIVE);
    const audit = await db.orm.public.AuditLog.where({
      action: PROFILE_AUDIT_ACTIONS.PHARMACY_ACTIVATED,
      resourceId: pharmacie.id,
    }).first();
    expect(audit?.userId).toBe(admin.id);
    expect(metadataDeAudit(audit?.metadata)).toMatchObject({
      previousStatus: PharmacyStatus.SUSPENDED,
    });
  });

  it('officine révoquée ⇒ 409, révocation définitive et aucun audit', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    const pharmacie = await buildPharmacy({ status: PharmacyStatus.REVOKED });

    const error = await expectError(
      activatePharmacyProfile(pharmacie.id, acteur(admin), CONTEXT_ESSAI),
      ConflictError,
    );

    expect(error.statusCode).toBe(409);
    const rangee = await db.orm.public.Pharmacy.where({
      id: pharmacie.id,
    }).first();
    expect(rangee?.status).toBe(PharmacyStatus.REVOKED);
    const audits = await db.orm.public.AuditLog.where({
      resourceId: pharmacie.id,
    }).all();
    expect(audits).toHaveLength(0);
  });

  it('suspend une officine active et journalise la transition', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    const pharmacie = await buildPharmacy({ status: PharmacyStatus.ACTIVE });

    const response = await suspendPharmacyProfile(
      pharmacie.id,
      acteur(admin),
      CONTEXT_ESSAI,
    );

    expect(response.status).toBe(PharmacyStatus.SUSPENDED);
    const audit = await db.orm.public.AuditLog.where({
      action: PROFILE_AUDIT_ACTIONS.PHARMACY_SUSPENDED,
      resourceId: pharmacie.id,
    }).first();
    expect(audit?.userId).toBe(admin.id);
    expect(metadataDeAudit(audit?.metadata)).toMatchObject({
      previousStatus: PharmacyStatus.ACTIVE,
    });
  });

  it('révoque une officine active et journalise la transition', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    const pharmacie = await buildPharmacy({ status: PharmacyStatus.ACTIVE });

    const response = await revokePharmacyProfile(
      pharmacie.id,
      acteur(admin),
      CONTEXT_ESSAI,
    );

    expect(response.status).toBe(PharmacyStatus.REVOKED);
    const audit = await db.orm.public.AuditLog.where({
      action: PROFILE_AUDIT_ACTIONS.PHARMACY_REVOKED,
      resourceId: pharmacie.id,
    }).first();
    expect(audit?.userId).toBe(admin.id);
  });

  it('transition interdite ⇒ 409, officine inchangée et aucun audit', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    const pharmacie = await buildPharmacy({ status: PharmacyStatus.PENDING });

    const error = await expectError(
      activatePharmacyProfile(pharmacie.id, acteur(admin), CONTEXT_ESSAI),
      ConflictError,
    );

    expect(error.statusCode).toBe(409);
    const rangee = await db.orm.public.Pharmacy.where({
      id: pharmacie.id,
    }).first();
    expect(rangee?.status).toBe(PharmacyStatus.PENDING);
    const audits = await db.orm.public.AuditLog.where({
      resourceId: pharmacie.id,
    }).all();
    expect(audits).toHaveLength(0);
  });

  it('id d’officine inexistant ⇒ 404 explicite', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });

    const error = await expectError(
      revokePharmacyProfile('pharm_inexistante', acteur(admin), CONTEXT_ESSAI),
      NotFoundError,
    );

    expect(error.statusCode).toBe(404);
  });
});

const listIds = (resultat: Awaited<ReturnType<typeof listPharmacies>>) =>
  resultat.pharmacies.map((p) => p.id);

describeDatabase('profiles.admin.service — listes admin', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('enveloppe {profiles, nextCursor, pagination}, mapping et limit=20 par défaut', async () => {
    const profil = await creerProfilNutritionniste({
      firstName: 'Claire',
      professionalId: 'PROF_LISTE_UNIQUE',
      isVerified: true,
      verifiedAt: Temporal.Instant.from('2026-11-20T10:00:00Z'),
      specialties: ['Nutrition'],
      createdAt: Temporal.Instant.from('2026-11-20T10:00:00Z'),
    });
    await creerProfilNutritionniste({
      createdAt: Temporal.Instant.from('2026-11-19T10:00:00Z'),
    });
    const resultat = await listNutritionistProfiles({});
    expect(Object.keys(resultat).toSorted()).toStrictEqual(CLES_PROFILS);
    expect(resultat.pagination).toStrictEqual({ limit: 20, total: 2 });
    expect(resultat.nextCursor).toBeNull();
    const cible = resultat.profiles.find((p) => p.id === profil.id);
    expect(cible).toMatchObject({
      professionalId: 'PROF_LISTE_UNIQUE',
      isVerified: true,
      verifiedAt: '2026-11-20T10:00:00Z',
      createdAt: '2026-11-20T10:00:00Z',
      specialties: ['Nutrition'],
    });
    expect(cible?.user?.status).toBe(UserStatus.ACTIVE);
  });

  it('isVerified=true et search insensible à la casse sur prénom, nom, professionnel et ville', async () => {
    const cible = await creerProfilNutritionniste({
      firstName: 'Keira',
      lastName: 'Sollune',
      professionalId: 'PROF_KEIRA_UNIQUE',
      city: 'Porto-Novo',
      isVerified: true,
    });
    await creerProfilNutritionniste({
      firstName: 'Autre',
      lastName: 'Personne',
      city: 'Cotonou',
      isVerified: false,
    });
    const resultats = await Promise.all(
      ['SOLLUNE', 'keira', 'PROF_KEIRA', 'porto'].map((search) =>
        listNutritionistProfiles({ search }),
      ),
    );

    for (const resultat of resultats) {
      expect(resultat.profiles.map((p) => p.id)).toStrictEqual([cible.id]);
      expect(resultat.pagination).toStrictEqual({ limit: 20, total: 1 });
    }
    const verifies = await listNutritionistProfiles({ isVerified: true });
    expect(verifies.profiles.map((p) => p.id)).toStrictEqual([cible.id]);
    const sansResultat = await listNutritionistProfiles({
      search: 'inexistant-xyz',
    });
    expect(sansResultat.profiles).toHaveLength(0);
    expect(sansResultat.nextCursor).toBeNull();
    expect(sansResultat.pagination.total).toBe(0);
  });

  it('pagination par curseur : fenêtres disjointes, total stable, curseur invalide', async () => {
    await troisEntreesDatesDistinctes((createdAt) =>
      creerProfilNutritionniste({ createdAt }),
    );
    const premier = await listNutritionistProfiles({ limit: 2 });
    const second = await listNutritionistProfiles({
      limit: 2,
      cursor: premier.nextCursor as string,
    });
    expect(premier.pagination).toStrictEqual({ limit: 2, total: 3 });
    expect(second.pagination).toStrictEqual({ limit: 2, total: 3 });
    expect(premier.profiles).toHaveLength(2);
    expect(typeof premier.nextCursor).toBe('string');
    expect(second.profiles).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    const ids = [...premier.profiles, ...second.profiles].map((p) => p.id);
    expect(new Set(ids).size).toBe(3);
    await expect(
      listNutritionistProfiles({ cursor: 'not-base64-!!!' }),
    ).rejects.toThrow('Curseur invalide');
  });

  it('enveloppe {pharmacies, nextCursor, pagination}, mapping et limit=20 par défaut', async () => {
    const officine = await buildPharmacy({
      name: 'Officine Liste Unique',
      contactEmail: 'unique@liste.test',
      approvedAt: Temporal.Instant.from('2026-11-20T10:00:00Z'),
      createdAt: Temporal.Instant.from('2026-11-20T10:00:00Z'),
    });
    await buildPharmacy({
      createdAt: Temporal.Instant.from('2026-11-19T10:00:00Z'),
    });
    const resultat = await listPharmacies({});
    expect(Object.keys(resultat).toSorted()).toStrictEqual(CLES_PHARMACIES);
    expect(resultat.pagination).toStrictEqual({ limit: 20, total: 2 });
    expect(resultat.nextCursor).toBeNull();
    const cible = resultat.pharmacies.find((p) => p.id === officine.id);
    expect(cible).toMatchObject({
      name: 'Officine Liste Unique',
      contactEmail: 'unique@liste.test',
      approvedAt: '2026-11-20T10:00:00Z',
      createdAt: '2026-11-20T10:00:00Z',
    });
  });

  it('search insensible à la casse sur nom, email, téléphone et ville', async () => {
    const cible = await buildPharmacy({
      name: 'Pharmacie Sollune',
      contactEmail: 'contact.sollune@officine.test',
      phoneNumber: '0199000000',
      city: 'Porto-Novo',
    });
    await buildPharmacy({ name: 'Autre Officine', city: 'Cotonou' });
    const resultats = await Promise.all(
      ['SOLLUNE', 'CONTACT.SOLLUNE', '0199000000', 'porto'].map((search) =>
        listPharmacies({ search }),
      ),
    );
    for (const resultat of resultats) {
      expect(resultat.pharmacies.map((p) => p.id)).toStrictEqual([cible.id]);
      expect(resultat.pagination).toStrictEqual({ limit: 20, total: 1 });
    }
    const sansResultat = await listPharmacies({ search: 'inexistant-xyz' });
    expect(sansResultat.pharmacies).toHaveLength(0);
    expect(sansResultat.pagination.total).toBe(0);
  });

  it('pagination par curseur : fenêtres disjointes, total stable, curseur invalide', async () => {
    await troisEntreesDatesDistinctes((createdAt) =>
      buildPharmacy({ createdAt }),
    );
    const premier = await listPharmacies({ limit: 2 });
    const second = await listPharmacies({
      limit: 2,
      cursor: premier.nextCursor as string,
    });
    expect(premier.pagination).toStrictEqual({ limit: 2, total: 3 });
    expect(second.pagination).toStrictEqual({ limit: 2, total: 3 });
    expect(premier.pharmacies).toHaveLength(2);
    expect(typeof premier.nextCursor).toBe('string');
    expect(second.pharmacies).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    const ids = [...premier.pharmacies, ...second.pharmacies].map((p) => p.id);
    expect(new Set(ids).size).toBe(3);
    await expect(listPharmacies({ cursor: 'not-base64-!!!' })).rejects.toThrow(
      'Curseur invalide',
    );
  });

  it('filtre par status (ACTIVE, PENDING, sans filtre)', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    const approuvee = await buildPharmacy({
      status: PharmacyStatus.ACTIVE,
      approvedAt: Temporal.Instant.from('2026-11-20T10:00:00Z'),
      approvedById: admin.id,
    });
    const enAttente = await buildPharmacy();

    const actives = await listPharmacies({ status: PharmacyStatus.ACTIVE });
    expect(listIds(actives)).toStrictEqual([approuvee.id]);
    expect(actives.pagination.total).toBe(1);

    const enAttenteListe = await listPharmacies({
      status: PharmacyStatus.PENDING,
    });
    expect(listIds(enAttenteListe)).toStrictEqual([enAttente.id]);
    expect(enAttenteListe.pagination.total).toBe(1);

    const toutes = await listPharmacies({});
    expect(toutes.pagination.total).toBe(2);
  });
});
