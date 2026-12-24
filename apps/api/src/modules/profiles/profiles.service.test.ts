import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import {
  OnpbSection,
  PharmacyStatus,
  UserRole,
  UserStatus,
} from '@nutrilink/database';

import { db } from '../../lib/db';
import {
  BusinessRuleViolation,
  ConflictError,
  ExternalServiceError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../lib/errors';
import { LocalFileStore } from '../../providers/storage/local.provider';
import type { FileStore } from '../../providers/storage/storage.interface';
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import {
  buildNutritionistProfile,
  buildPharmacy,
  buildPharmacyMember,
} from '../../test/profiles-builders';
import type { UpdateAuditMetadata } from '../audit/audit.types';
import {
  PROFILE_AUDIT_ACTIONS,
  PROFILE_RESOURCES_TYPE,
} from './profiles.audit';
import { buildProfileImageStorageKey } from './profiles.image';
import {
  completeNutritionistProfile,
  completePharmacyProfile,
  getMyProfile,
  getProfileImage,
  updateNutritionistProfile,
  updatePharmacyProfile,
  uploadProfileImage,
} from './profiles.service';
import type {
  CompleteNutritionistProfileInput,
  CompletePharmacyProfileInput,
  ProfileAuditContext,
} from './profiles.types';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const CONTEXT_ESSAI: ProfileAuditContext = {
  requestId: 'req-test',
  ipAddress: '203.0.113.20',
  userAgent: 'NutriLink-Test/1.0',
};

const tempStorageDirs: string[] = [];
const VALID_PNG_BYTES = new Uint8Array(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
    'base64',
  ),
);

function createTestFileStore(): LocalFileStore {
  const dir = mkdtempSync(path.join(tmpdir(), 'nutrilink-profile-service-'));
  tempStorageDirs.push(dir);
  return new LocalFileStore(dir);
}

function makePngFile(bytes: Uint8Array<ArrayBuffer> = VALID_PNG_BYTES): File {
  return new File([bytes], 'avatar.png', { type: 'image/png' });
}

afterEach(() => {
  while (tempStorageDirs.length > 0) {
    const dir = tempStorageDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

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

function inputNutritionniste(
  overrides: Partial<CompleteNutritionistProfileInput> = {},
): CompleteNutritionistProfileInput {
  return {
    professionalId: `PROF_${crypto.randomUUID()}`,
    firstName: 'Aline',
    lastName: 'Dossou',
    phoneNumber: '0140000000',
    city: 'Cotonou',
    ...overrides,
  };
}

function inputPharmacie(
  overrides: Partial<CompletePharmacyProfileInput> = {},
): CompletePharmacyProfileInput {
  return {
    onpbRegistrationNumber: `ONPB_${crypto.randomUUID()}`,
    onpbSection: OnpbSection.A,
    onpbRegistrationYear: 2015,
    name: 'Officine de test',
    address: '123 Rue de la Santé',
    city: 'Cotonou',
    region: 'Littoral',
    phoneNumber: '0140000000',
    contactEmail: 'contact@officine.test',
    ...overrides,
  };
}

function metadataDeAudit(metadata: unknown): UpdateAuditMetadata {
  return metadata as UpdateAuditMetadata;
}

describeDatabase('profiles.service — getMyProfile (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('user introuvable ⇒ NotFoundError 404', async () => {
    const error = await expectError(
      getMyProfile('usr_inexistant'),
      NotFoundError,
    );
    expect(error.statusCode).toBe(404);
    expect(error.message).toBe('Ressource introuvable : Compte');
  });

  it('NUTRITIONIST sans profil ⇒ complete:false, nutritionistProfile:null', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });

    const result = await getMyProfile(user.id);

    expect(result).toEqual({
      userId: user.id,
      role: UserRole.NUTRITIONIST,
      complete: false,
      nutritionistProfile: null,
      pharmacy: null,
      pharmacyMembership: null,
    });
  });

  it('NUTRITIONIST avec profil ⇒ complete:true et profil mappé', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });
    const profile = await buildNutritionistProfile({ userId: user.id });

    const result = await getMyProfile(user.id);

    expect(result.complete).toBe(true);
    expect(result.nutritionistProfile?.id).toBe(profile.id);
    expect(result.nutritionistProfile?.professionalId).toBe(
      profile.professionalId,
    );
    expect(result.nutritionistProfile?.user?.status).toBe(UserStatus.ACTIVE);
    expect(typeof result.nutritionistProfile?.createdAt).toBe('string');
    expect(result.nutritionistProfile?.createdAt).toContain('T');
    expect(result.pharmacy).toBeNull();
    expect(result.pharmacyMembership).toBeNull();
  });

  it('PHARMACY sans membership ⇒ complete:false, pharmacy et membership nulls', async () => {
    const user = await buildUser({ role: UserRole.PHARMACY });

    const result = await getMyProfile(user.id);

    expect(result.complete).toBe(false);
    expect(result.pharmacy).toBeNull();
    expect(result.pharmacyMembership).toBeNull();
  });

  it('PHARMACY avec membership actif + officine ⇒ complete:true et les deux objets renseignés', async () => {
    const user = await buildUser({ role: UserRole.PHARMACY });
    const pharmacy = await buildPharmacy();
    const membership = await buildPharmacyMember({
      pharmacyId: pharmacy.id,
      userId: user.id,
    });

    const result = await getMyProfile(user.id);

    expect(result.complete).toBe(true);
    expect(result.pharmacy?.id).toBe(pharmacy.id);
    expect(result.pharmacyMembership?.id).toBe(membership.id);
  });

  it('PHARMACY avec membership isActive:false ⇒ complete:false mais les objets restent exposés', async () => {
    const user = await buildUser({ role: UserRole.PHARMACY });
    const pharmacy = await buildPharmacy();
    await buildPharmacyMember({
      pharmacyId: pharmacy.id,
      userId: user.id,
      isActive: false,
    });

    const result = await getMyProfile(user.id);

    expect(result.complete).toBe(false);
    expect(result.pharmacy?.id).toBe(pharmacy.id);
    expect(result.pharmacyMembership?.isActive).toBe(false);
  });

  // Branche « membership sans pharmacie » non couverte : la FK
  // PharmacyMember.pharmacyId (onDelete: Cascade) rend l'orphelin
  // inconstruisable en base.
  it('ADMIN ⇒ complete:true avec tous les champs profil nulls', async () => {
    const user = await buildUser({ role: UserRole.ADMIN });

    const result = await getMyProfile(user.id);

    expect(result.complete).toBe(true);
    expect(result.nutritionistProfile).toBeNull();
    expect(result.pharmacy).toBeNull();
    expect(result.pharmacyMembership).toBeNull();
  });
});

describeDatabase(
  'profiles.service — completeNutritionistProfile (intégration BDD)',
  () => {
    let nutri: { id: string };

    beforeEach(async () => {
      await cleanupTestDatabase();
      nutri = await buildUser({ role: UserRole.NUTRITIONIST });
    });

    it('nom : crée le profil avec valeurs par défaut et renvoie la réponse mappée', async () => {
      const input = inputNutritionniste();

      const response = await completeNutritionistProfile(
        nutri.id,
        input,
        CONTEXT_ESSAI,
      );

      expect(response.userId).toBe(nutri.id);
      expect(response.professionalId).toBe(input.professionalId);
      expect(response.isAvailable).toBe(true);
      expect(response.defaultFee).toBe(0);
      expect(response.officeAddress).toBeNull();
      expect(response.specialties).toEqual([]);
      expect(response.biography).toBeNull();
      expect(response.isVerified).toBe(false);
      expect(typeof response.createdAt).toBe('string');

      const row = await db.orm.public.NutritionistProfile.where({
        userId: nutri.id,
      }).first();
      expect(row?.city).toBe('Cotonou');
    });

    it('nom : émet l’audit profile.nutritionist.completed avec metadata', async () => {
      const input = inputNutritionniste({ city: 'Parakou' });

      const response = await completeNutritionistProfile(
        nutri.id,
        input,
        CONTEXT_ESSAI,
      );

      const audit = await db.orm.public.AuditLog.where({
        action: PROFILE_AUDIT_ACTIONS.NUTRITIONIST_COMPLETED,
        resourceId: response.id,
      }).first();
      expect(audit?.userId).toBe(nutri.id);
      expect(audit?.resource).toBe(PROFILE_RESOURCES_TYPE.NUTRITIONIST);
      expect(audit?.ipAddress).toBe(CONTEXT_ESSAI.ipAddress);
      expect(audit?.userAgent).toBe(CONTEXT_ESSAI.userAgent);
      expect(metadataDeAudit(audit?.metadata)).toMatchObject({
        professionalId: input.professionalId,
        city: 'Parakou',
      });
    });

    it('user inconnu ⇒ NotFoundError 404', async () => {
      const error = await expectError(
        completeNutritionistProfile(
          'usr_inexistant',
          inputNutritionniste(),
          CONTEXT_ESSAI,
        ),
        NotFoundError,
      );
      expect(error.message).toBe('Ressource introuvable : Compte');
    });

    it('rôle PHARMACY ⇒ ForbiddenError 403 « Rôle insuffisant pour compléter ce profil »', async () => {
      const pharmacien = await buildUser({ role: UserRole.PHARMACY });

      const error = await expectError(
        completeNutritionistProfile(
          pharmacien.id,
          inputNutritionniste(),
          CONTEXT_ESSAI,
        ),
        ForbiddenError,
      );
      expect(error.statusCode).toBe(403);
      expect(error.message).toBe('Rôle insuffisant pour compléter ce profil');
    });

    it('double complétion par le même user ⇒ 409, aucun second profil, pas d’audit supplémentaire', async () => {
      await completeNutritionistProfile(
        nutri.id,
        inputNutritionniste(),
        CONTEXT_ESSAI,
      );

      const error = await expectError(
        completeNutritionistProfile(
          nutri.id,
          inputNutritionniste(),
          CONTEXT_ESSAI,
        ),
        ConflictError,
      );
      expect(error.statusCode).toBe(409);
      expect(error.message).toBe('Profil nutritionniste déjà existant');

      const profils = await db.orm.public.NutritionistProfile.where({
        userId: nutri.id,
      }).all();
      expect(profils).toHaveLength(1);

      const audits = await db.orm.public.AuditLog.where({
        action: PROFILE_AUDIT_ACTIONS.NUTRITIONIST_COMPLETED,
      }).all();
      expect(audits).toHaveLength(1);
    });

    it('professionalId déjà pris par un autre user ⇒ 409 « Ce numéro professionnel est déjà utilisé »', async () => {
      const autre = await buildUser({ role: UserRole.NUTRITIONIST });
      const input = inputNutritionniste();
      await completeNutritionistProfile(autre.id, input, CONTEXT_ESSAI);

      const error = await expectError(
        completeNutritionistProfile(
          nutri.id,
          inputNutritionniste({ professionalId: input.professionalId }),
          CONTEXT_ESSAI,
        ),
        ConflictError,
      );
      expect(error.message).toBe('Ce numéro professionnel est déjà utilisé');
    });
  },
);

describeDatabase(
  'profiles.service — completePharmacyProfile (intégration BDD)',
  () => {
    let pharmacien: { id: string };

    beforeEach(async () => {
      await cleanupTestDatabase();
      pharmacien = await buildUser({ role: UserRole.PHARMACY });
    });

    it('nom : crée Pharmacy (PENDING) + membership active et renvoie les deux objets mappés', async () => {
      const input = inputPharmacie();

      const result = await completePharmacyProfile(
        pharmacien.id,
        input,
        CONTEXT_ESSAI,
      );

      expect(result.pharmacy.status).toBe(PharmacyStatus.PENDING);
      expect(result.pharmacy.approvedAt).toBeNull();
      expect(result.membership.pharmacyId).toBe(result.pharmacy.id);
      expect(result.membership.userId).toBe(pharmacien.id);
      expect(result.membership.onpbRegistrationNumber).toBe(
        input.onpbRegistrationNumber,
      );
      expect(result.membership.onpbSection).toBe(input.onpbSection);
      expect(result.membership.onpbRegistrationYear).toBe(
        input.onpbRegistrationYear,
      );
      expect(result.membership.isActive).toBe(true);
      expect(result.pharmacy).not.toHaveProperty('licenseNumber');
    });

    it('nom : émet l’audit profile.pharmacy.completed avec metadata complète', async () => {
      const input = inputPharmacie();

      const result = await completePharmacyProfile(
        pharmacien.id,
        input,
        CONTEXT_ESSAI,
      );

      const audit = await db.orm.public.AuditLog.where({
        action: PROFILE_AUDIT_ACTIONS.PHARMACY_COMPLETED,
        resourceId: result.pharmacy.id,
      }).first();
      expect(audit?.resource).toBe(PROFILE_RESOURCES_TYPE.PHARMACY);
      expect(audit?.userId).toBe(pharmacien.id);
      expect(audit?.ipAddress).toBe(CONTEXT_ESSAI.ipAddress);
      expect(metadataDeAudit(audit?.metadata)).toMatchObject({
        membershipId: result.membership.id,
        city: input.city,
        region: input.region,
      });
      expect(metadataDeAudit(audit?.metadata)).not.toHaveProperty(
        'licenseNumber',
      );
    });

    it('user inconnu ⇒ NotFoundError 404 ; rôle NUTRITIONIST ⇒ 403', async () => {
      await expectError(
        completePharmacyProfile(
          'usr_inexistant',
          inputPharmacie(),
          CONTEXT_ESSAI,
        ),
        NotFoundError,
      );

      const nutri = await buildUser({ role: UserRole.NUTRITIONIST });
      const error = await expectError(
        completePharmacyProfile(nutri.id, inputPharmacie(), CONTEXT_ESSAI),
        ForbiddenError,
      );
      expect(error.message).toBe('Rôle insuffisant pour compléter ce profil');
    });

    for (const section of [OnpbSection.B, OnpbSection.C]) {
      it(`refuse l’adhésion pour la section ${section} sans créer d’officine`, async () => {
        const error = await expectError(
          completePharmacyProfile(
            pharmacien.id,
            inputPharmacie({ onpbSection: section }),
            CONTEXT_ESSAI,
          ),
          BusinessRuleViolation,
        );

        expect(error.statusCode).toBe(422);
        expect(error.details).toMatchObject({
          rule: 'PHARMACIST_SECTION_NOT_SUPPORTED',
        });
        expect(await db.orm.public.Pharmacy.where({}).all()).toHaveLength(0);
        expect(
          await db.orm.public.PharmacyMember.where({
            userId: pharmacien.id,
          }).all(),
        ).toHaveLength(0);
      });
    }

    it('user déjà rattaché ⇒ 409 et la nouvelle Pharmacy n’est pas persistée (transaction annulée)', async () => {
      const existante = await buildPharmacy();
      await buildPharmacyMember({
        pharmacyId: existante.id,
        userId: pharmacien.id,
      });
      const input = inputPharmacie({ name: 'Nouvelle officine de test' });

      const error = await expectError(
        completePharmacyProfile(pharmacien.id, input, CONTEXT_ESSAI),
        ConflictError,
      );
      expect(error.message).toBe('Déjà rattaché à une officine');

      const nouvellesPharmacies = await db.orm.public.Pharmacy.where({
        name: input.name,
      }).all();
      expect(nouvellesPharmacies).toHaveLength(0);

      const audits = await db.orm.public.AuditLog.where({
        action: PROFILE_AUDIT_ACTIONS.PHARMACY_COMPLETED,
      }).all();
      expect(audits).toHaveLength(0);
    });
  },
);

describeDatabase(
  'profiles.service — updateNutritionistProfile (intégration BDD)',
  () => {
    let nutri: { id: string };

    beforeEach(async () => {
      await cleanupTestDatabase();
      nutri = await buildUser({ role: UserRole.NUTRITIONIST });
    });

    it('user inconnu ⇒ 404 ; rôle PHARMACY ⇒ 403 « Rôle insuffisant »', async () => {
      await expectError(
        updateNutritionistProfile(
          'usr_inexistant',
          { city: 'Parakou' },
          CONTEXT_ESSAI,
        ),
        NotFoundError,
      );

      const pharmacien = await buildUser({ role: UserRole.PHARMACY });
      const error = await expectError(
        updateNutritionistProfile(
          pharmacien.id,
          { city: 'Parakou' },
          CONTEXT_ESSAI,
        ),
        ForbiddenError,
      );
      expect(error.message).toBe('Rôle insuffisant');
    });

    it('NUTRITIONIST sans profil ⇒ NotFoundError « Profil nutritionniste »', async () => {
      const error = await expectError(
        updateNutritionistProfile(nutri.id, { city: 'Parakou' }, CONTEXT_ESSAI),
        NotFoundError,
      );
      expect(error.message).toBe(
        'Ressource introuvable : Profil nutritionniste',
      );
    });

    it('nom : city + defaultFee changés ⇒ row mise à jour, audit updated avec values from/to', async () => {
      await buildNutritionistProfile({
        userId: nutri.id,
        city: 'Cotonou',
        defaultFee: 5000,
      });

      const response = await updateNutritionistProfile(
        nutri.id,
        { city: 'Parakou', defaultFee: 7000 },
        CONTEXT_ESSAI,
      );

      expect(response.city).toBe('Parakou');
      expect(response.defaultFee).toBe(7000);

      const audit = await db.orm.public.AuditLog.where({
        action: PROFILE_AUDIT_ACTIONS.NUTRITIONIST_UPDATED,
      }).first();
      const metadata = metadataDeAudit(audit?.metadata);
      expect(metadata.changedFields).toEqual(
        expect.arrayContaining(['city', 'defaultFee']),
      );
      expect(metadata.values.city).toEqual({ from: 'Cotonou', to: 'Parakou' });
      expect(audit?.ipAddress).toBe(CONTEXT_ESSAI.ipAddress);
    });

    it('firstName seul changé ⇒ changedFields contient firstName mais values vide (policy name_only)', async () => {
      await buildNutritionistProfile({ userId: nutri.id });

      await updateNutritionistProfile(
        nutri.id,
        { firstName: 'Bernadette' },
        CONTEXT_ESSAI,
      );

      const audit = await db.orm.public.AuditLog.where({
        action: PROFILE_AUDIT_ACTIONS.NUTRITIONIST_UPDATED,
      }).first();
      const metadata = metadataDeAudit(audit?.metadata);
      expect(metadata.changedFields).toEqual(['firstName']);
      expect(metadata.values).toEqual({});
    });

    it('no-change ⇒ réponse idempotentique et aucune nouvelle entrée d’audit', async () => {
      const profile = await buildNutritionistProfile({ userId: nutri.id });

      const response = await updateNutritionistProfile(
        nutri.id,
        { city: profile.city },
        CONTEXT_ESSAI,
      );

      expect(response.id).toBe(profile.id);
      const audits = await db.orm.public.AuditLog.where({
        action: PROFILE_AUDIT_ACTIONS.NUTRITIONIST_UPDATED,
      }).all();
      expect(audits).toHaveLength(0);

      const reponseVide = await updateNutritionistProfile(
        nutri.id,
        {},
        CONTEXT_ESSAI,
      );
      expect(reponseVide.id).toBe(profile.id);
    });

    it('biography seule changée (champ hors politique) ⇒ profil mis à jour mais aucune entrée d’audit', async () => {
      await buildNutritionistProfile({ userId: nutri.id });

      const response = await updateNutritionistProfile(
        nutri.id,
        { biography: 'Une biographie suffisamment longue pour le test.' },
        CONTEXT_ESSAI,
      );

      expect(response.biography).toBe(
        'Une biographie suffisamment longue pour le test.',
      );
      const audits = await db.orm.public.AuditLog.where({
        action: PROFILE_AUDIT_ACTIONS.NUTRITIONIST_UPDATED,
      }).all();
      expect(audits).toHaveLength(0);
    });
  },
);

describeDatabase(
  'profiles.service — updatePharmacyProfile (intégration BDD)',
  () => {
    let pharmacien: { id: string };
    let pharmacy: { id: string };

    beforeEach(async () => {
      await cleanupTestDatabase();
      pharmacien = await buildUser({ role: UserRole.PHARMACY });
      pharmacy = await buildPharmacy();
      await buildPharmacyMember({
        pharmacyId: pharmacy.id,
        userId: pharmacien.id,
      });
    });

    it('user inconnu ⇒ 404 ; rôle NUTRITIONIST ⇒ 403 « Rôle insuffisant »', async () => {
      await expectError(
        updatePharmacyProfile(
          'usr_inexistant',
          { city: 'Parakou' },
          CONTEXT_ESSAI,
        ),
        NotFoundError,
      );

      const nutri = await buildUser({ role: UserRole.NUTRITIONIST });
      const error = await expectError(
        updatePharmacyProfile(nutri.id, { city: 'Parakou' }, CONTEXT_ESSAI),
        ForbiddenError,
      );
      expect(error.message).toBe('Rôle insuffisant');
    });

    it('PHARMACY sans membership ⇒ ForbiddenError « Non rattaché à une officine active »', async () => {
      const orphelin = await buildUser({ role: UserRole.PHARMACY });

      const error = await expectError(
        updatePharmacyProfile(orphelin.id, { city: 'Parakou' }, CONTEXT_ESSAI),
        ForbiddenError,
      );
      expect(error.message).toBe('Non rattaché à une officine active');
    });

    it('membership isActive:false ⇒ 403 même message', async () => {
      await cleanupTestDatabase();
      const inactif = await buildUser({ role: UserRole.PHARMACY });
      const pharmacieInactive = await buildPharmacy();
      await buildPharmacyMember({
        pharmacyId: pharmacieInactive.id,
        userId: inactif.id,
        isActive: false,
      });

      await expectError(
        updatePharmacyProfile(inactif.id, { city: 'Parakou' }, CONTEXT_ESSAI),
        ForbiddenError,
      );
    });

    it('nom : city (values) + phoneNumber (name_only) ⇒ audit changedFields avec les deux, values avec city seulement', async () => {
      const response = await updatePharmacyProfile(
        pharmacien.id,
        { city: 'Abomey-Calavi', phoneNumber: '0150000000' },
        CONTEXT_ESSAI,
      );

      expect(response.city).toBe('Abomey-Calavi');
      expect(response.phoneNumber).toBe('0150000000');

      const audit = await db.orm.public.AuditLog.where({
        action: PROFILE_AUDIT_ACTIONS.PHARMACY_UPDATED,
        resourceId: pharmacy.id,
      }).first();
      const metadata = metadataDeAudit(audit?.metadata);
      expect(metadata.changedFields).toEqual(
        expect.arrayContaining(['city', 'phoneNumber']),
      );
      expect(metadata.values.city).toEqual({
        from: 'Cotonou',
        to: 'Abomey-Calavi',
      });
      expect(metadata.values.phoneNumber).toBeUndefined();
    });

    it('no-change ⇒ pas d’audit, réponse identique', async () => {
      const response = await updatePharmacyProfile(
        pharmacien.id,
        { city: 'Cotonou' },
        CONTEXT_ESSAI,
      );

      expect(response.id).toBe(pharmacy.id);
      const audits = await db.orm.public.AuditLog.where({
        action: PROFILE_AUDIT_ACTIONS.PHARMACY_UPDATED,
      }).all();
      expect(audits).toHaveLength(0);
    });

    it('isolation : le membre de la pharmacie A ne modifie que A, jamais B', async () => {
      const pharmacieB = await buildPharmacy({ city: 'Porto-Novo' });
      const membreB = await buildUser({ role: UserRole.PHARMACY });
      await buildPharmacyMember({
        pharmacyId: pharmacieB.id,
        userId: membreB.id,
      });

      await updatePharmacyProfile(
        pharmacien.id,
        { city: 'Parakou' },
        CONTEXT_ESSAI,
      );

      const a = await db.orm.public.Pharmacy.where({ id: pharmacy.id }).first();
      const b = await db.orm.public.Pharmacy.where({
        id: pharmacieB.id,
      }).first();
      expect(a?.city).toBe('Parakou');
      expect(b?.city).toBe('Porto-Novo');
    });
  },
);

describe('profiles.service — validation de la photo de profil (sans BDD)', () => {
  const storage = {
    putFile: async () => {
      throw new Error('storage non attendu dans ces tests');
    },
  } as unknown as FileStore;

  it('fichier vide ⇒ ValidationError', async () => {
    const error = await expectError(
      uploadProfileImage(
        'usr_test',
        makePngFile(new Uint8Array(0)),
        CONTEXT_ESSAI,
        {
          storage,
        },
      ),
      ValidationError,
    );

    expect(error.details).toEqual({ file: 'empty_file' });
  });

  it('fichier supérieur à 2 Mo ⇒ ValidationError', async () => {
    const oversized = new Uint8Array(2 * 1024 * 1024 + 1);

    const error = await expectError(
      uploadProfileImage('usr_test', makePngFile(oversized), CONTEXT_ESSAI, {
        storage,
      }),
      ValidationError,
    );

    expect(error.details).toEqual({ file: 'file_too_large' });
  });

  it('octets SVG (même déguisés en PNG) ⇒ ValidationError', async () => {
    const svg = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
    );

    const error = await expectError(
      uploadProfileImage('usr_test', makePngFile(svg), CONTEXT_ESSAI, {
        storage,
      }),
      ValidationError,
    );

    expect(error.details).toEqual({ file: 'invalid_file_type' });
  });

  it('jeton mal formé ⇒ NotFoundError', async () => {
    const error = await expectError(
      getProfileImage('usr_test', '../secret.png', { storage }),
      NotFoundError,
    );

    expect(error.statusCode).toBe(404);
  });
});

describeDatabase('profiles.service — photo de profil (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('upload : version dérivée du SHA-256, chemin API et clé storage versionnée', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });
    const storage = createTestFileStore();

    const result = await uploadProfileImage(
      user.id,
      makePngFile(),
      CONTEXT_ESSAI,
      { storage },
    );

    const version = createHash('sha256')
      .update(VALID_PNG_BYTES)
      .digest('hex')
      .slice(0, 16);
    expect(result.imageUrl).toBe(
      `/api/v1/profiles/${user.id}/image/${version}.png`,
    );
    expect(result.imageUrl).not.toContain('users/');
    expect(result.imageUrl).not.toContain('http');

    const rangee = await db.orm.public.User.where({ id: user.id }).first();
    expect(rangee?.image).toBe(result.imageUrl);

    const metadata = await storage.getFileMetadata(
      buildProfileImageStorageKey(user.id, 'png', version),
    );
    expect(metadata?.contentType).toBe('image/png');
    expect(metadata?.sizeBytes).toBe(VALID_PNG_BYTES.byteLength);
    expect(metadata?.checksumSha256).toBe(
      createHash('sha256').update(VALID_PNG_BYTES).digest('hex'),
    );

    const audit = await db.orm.public.AuditLog.where({
      action: PROFILE_AUDIT_ACTIONS.IMAGE_UPDATED,
      resourceId: user.id,
    }).first();
    expect(audit).not.toBeNull();
    expect(metadataDeAudit(audit?.metadata)).toMatchObject({
      version,
      ext: 'png',
      mimeType: 'image/png',
      sizeBytes: VALID_PNG_BYTES.byteLength,
    });
  });

  it('getProfileImage : lit les octets du propriétaire et sa métadonnée', async () => {
    const user = await buildUser({ role: UserRole.PHARMACY });
    const storage = createTestFileStore();
    const uploaded = await uploadProfileImage(
      user.id,
      makePngFile(),
      CONTEXT_ESSAI,
      { storage },
    );
    const token = uploaded.imageUrl.split('/').pop();
    if (!token) throw new Error('jeton image manquant');

    const result = await getProfileImage(user.id, token, { storage });
    const bytes = new Uint8Array(
      await new Response(result.stream).arrayBuffer(),
    );

    expect(result.contentType).toBe('image/png');
    expect(result.sizeBytes).toBe(VALID_PNG_BYTES.byteLength);
    expect(bytes).toEqual(VALID_PNG_BYTES);
  });

  it('getProfileImage : un userId different du proprietaire ne lit pas la photo', async () => {
    const proprietaire = await buildUser({ role: UserRole.NUTRITIONIST });
    const autre = await buildUser({ role: UserRole.NUTRITIONIST });
    const storage = createTestFileStore();
    const uploaded = await uploadProfileImage(
      proprietaire.id,
      makePngFile(),
      CONTEXT_ESSAI,
      { storage },
    );
    const token = uploaded.imageUrl.split('/').pop();
    if (!token) throw new Error('jeton image manquant');

    const error = await expectError(
      getProfileImage(autre.id, token, { storage }),
      NotFoundError,
    );

    expect(error.statusCode).toBe(404);
  });

  it('getProfileImage : version inconnue ⇒ NotFoundError', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });
    const storage = createTestFileStore();

    const error = await expectError(
      getProfileImage(user.id, '0123456789abcdef.png', { storage }),
      NotFoundError,
    );

    expect(error.statusCode).toBe(404);
  });

  it('upload : échec BDD ⇒ compensation storage et NotFoundError', async () => {
    const storage = createTestFileStore();
    const spy = spyOn(storage, 'putFile');

    const error = await expectError(
      uploadProfileImage('usr_inexistant', makePngFile(), CONTEXT_ESSAI, {
        storage,
      }),
      NotFoundError,
    );

    expect(error.statusCode).toBe(404);
    const version = createHash('sha256')
      .update(VALID_PNG_BYTES)
      .digest('hex')
      .slice(0, 16);
    expect(
      await storage.getFileMetadata(
        buildProfileImageStorageKey('usr_inexistant', 'png', version),
      ),
    ).toBeNull();
    spy.mockRestore();
  });

  it('upload : échec storage ⇒ ExternalServiceError et aucun audit', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });
    const storage = createTestFileStore();
    const spy = spyOn(storage, 'putFile').mockRejectedValue(
      new Error('panne storage'),
    );

    const error = await expectError(
      uploadProfileImage(user.id, makePngFile(), CONTEXT_ESSAI, { storage }),
      ExternalServiceError,
    );

    expect(error.statusCode).toBe(502);
    const audits = await db.orm.public.AuditLog.where({
      action: PROFILE_AUDIT_ACTIONS.IMAGE_UPDATED,
      resourceId: user.id,
    }).all();
    expect(audits).toHaveLength(0);
    spy.mockRestore();
  });
});
