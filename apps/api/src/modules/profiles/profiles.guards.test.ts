import { beforeEach, describe, expect, it } from 'bun:test';

import { PharmacyStatus, UserRole } from '@nutrilink/database';

import { ForbiddenError, NotFoundError } from '../../lib/errors';
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import {
  buildNutritionistProfile,
  buildPharmacy,
  buildPharmacyMember,
} from '../../test/profiles-builders';
import {
  requireActivePharmacy,
  requireNutritionistProfile,
} from './profiles.guards';

const databaseAvailable = await isDatabaseAvailable();
const describeDatabase = databaseAvailable ? describe : describe.skip;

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

describeDatabase('profiles.guards (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('refuse un rôle non nutritionniste avec le message fourni', async () => {
    const user = await buildUser({ role: UserRole.ADMIN });

    const error = await expectError(
      requireNutritionistProfile(user.id, 'Accès nutritionniste requis'),
      ForbiddenError,
    );

    expect(error.message).toBe('Accès nutritionniste requis');
  });

  it('refuse un nutritionniste sans profil complet', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });

    const error = await expectError(
      requireNutritionistProfile(user.id),
      ForbiddenError,
    );

    expect(error.message).toBe('Profil nutritionniste incomplet');
  });

  it('renvoie le profil complet du nutritionniste', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });
    const profile = await buildNutritionistProfile({ userId: user.id });

    const result = await requireNutritionistProfile(user.id);

    expect(result.id).toBe(profile.id);
  });

  it('conserve NotFoundError pour un compte inexistant', async () => {
    const error = await expectError(
      requireNutritionistProfile('usr_inexistant'),
      NotFoundError,
    );

    expect(error.message).toBe('Ressource introuvable : Compte');
  });

  it('refuse un utilisateur sans rattachement à une officine active', async () => {
    const user = await buildUser({ role: UserRole.PHARMACY });

    const error = await expectError(
      requireActivePharmacy(user.id),
      ForbiddenError,
    );

    expect(error.message).toBe(
      "L'utilisateur n'est rattaché à aucune officine active",
    );
  });

  it('refuse une officine non active', async () => {
    const user = await buildUser({ role: UserRole.PHARMACY });
    const pharmacy = await buildPharmacy({ status: PharmacyStatus.PENDING });
    await buildPharmacyMember({ pharmacyId: pharmacy.id, userId: user.id });

    const error = await expectError(
      requireActivePharmacy(user.id),
      ForbiddenError,
    );

    expect(error.message).toBe(
      "L'officine n'est pas conventionnée ou n'est plus active",
    );
  });

  it('renvoie le membre actif et son officine active', async () => {
    const user = await buildUser({ role: UserRole.PHARMACY });
    const pharmacy = await buildPharmacy({ status: PharmacyStatus.ACTIVE });
    const member = await buildPharmacyMember({
      pharmacyId: pharmacy.id,
      userId: user.id,
    });

    const result = await requireActivePharmacy(user.id);

    expect(result.pharmacy.id).toBe(pharmacy.id);
    expect(result.pharmacy.status).toBe(PharmacyStatus.ACTIVE);
    expect(result.member.id).toBe(member.id);
    expect(result.member.isActive).toBe(true);
  });
});
