import { describe, beforeEach, it, expect } from 'bun:test';

import { UserRole, UserStatus } from '@nutrilink/database/enums';

import { db } from '../../lib/db';
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import {
  buildNutritionistProfile,
  buildPharmacy,
  buildPharmacyMember,
} from '../../test/profiles-builders';
import { listVerifiedUserIds } from './profiles.internal';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

describeDatabase(
  'profiles.internal — listVerifiedUserIds (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('entrée vide ⇒ Set vide', async () => {
      const result = await listVerifiedUserIds(db, []);

      expect(result).toBeInstanceOf(Set);
      expect(result.size).toBe(0);
    });

    it('par lot : nutritionniste vérifié et pharmacie approuvée présents, les autres absents', async () => {
      const nutriVerifie = await buildUser({ role: UserRole.NUTRITIONIST });
      const nutriNonVerifie = await buildUser({ role: UserRole.NUTRITIONIST });
      const pharmacienApprouve = await buildUser({ role: UserRole.PHARMACY });
      const pharmacienDesactive = await buildUser({ role: UserRole.PHARMACY });
      const pharmacienEnAttente = await buildUser({ role: UserRole.PHARMACY });
      const sansProfil = await buildUser({ role: UserRole.NUTRITIONIST });
      const admin = await buildUser({ role: UserRole.ADMIN });

      await buildNutritionistProfile({
        userId: nutriVerifie.id,
        isVerified: true,
      });
      await buildNutritionistProfile({
        userId: nutriNonVerifie.id,
        isVerified: false,
      });

      const officineApprouvee = await buildPharmacy({
        approvedAt: Temporal.Instant.fromEpochMilliseconds(Date.now()) as never,
        approvedById: admin.id,
      });
      await buildPharmacyMember({
        pharmacyId: officineApprouvee.id,
        userId: pharmacienApprouve.id,
        isActive: true,
      });
      await buildPharmacyMember({
        pharmacyId: officineApprouvee.id,
        userId: pharmacienDesactive.id,
        isActive: false,
      });

      const officineEnAttente = await buildPharmacy();
      await buildPharmacyMember({
        pharmacyId: officineEnAttente.id,
        userId: pharmacienEnAttente.id,
        isActive: true,
      });

      const result = await listVerifiedUserIds(db, [
        nutriVerifie.id,
        nutriNonVerifie.id,
        pharmacienApprouve.id,
        pharmacienDesactive.id,
        pharmacienEnAttente.id,
        sansProfil.id,
      ]);

      expect(result).toEqual(new Set([nutriVerifie.id, pharmacienApprouve.id]));
    });

    it('approbation incomplète (un seul des deux champs) ⇒ absent', async () => {
      const avecDate = await buildUser({ role: UserRole.PHARMACY });
      const avecAdmin = await buildUser({ role: UserRole.PHARMACY });
      const admin = await buildUser({ role: UserRole.ADMIN });

      const officineDateSeule = await buildPharmacy({
        approvedAt: Temporal.Instant.fromEpochMilliseconds(Date.now()) as never,
        approvedById: null,
      });
      await buildPharmacyMember({
        pharmacyId: officineDateSeule.id,
        userId: avecDate.id,
      });

      const officineAdminSeul = await buildPharmacy({
        approvedAt: null,
        approvedById: admin.id,
      });
      await buildPharmacyMember({
        pharmacyId: officineAdminSeul.id,
        userId: avecAdmin.id,
      });

      const result = await listVerifiedUserIds(db, [avecDate.id, avecAdmin.id]);

      expect(result.size).toBe(0);
    });

    it('rôle sans profil vérifié ⇒ absent du Set', async () => {
      const admin = await buildUser({ role: UserRole.ADMIN });
      const invite = await buildUser({
        role: UserRole.NUTRITIONIST,
        status: UserStatus.INVITED,
      });

      const result = await listVerifiedUserIds(db, [admin.id, invite.id]);

      expect(result.size).toBe(0);
    });
  },
);
