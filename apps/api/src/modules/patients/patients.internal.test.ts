import { describe, expect, it, beforeEach } from 'bun:test';

import { UserRole } from '@nutrilink/database';
import { PatientStatus } from '@nutrilink/database/enums';

import {
  BusinessRuleViolation,
  ConflictError,
  NotFoundError,
} from '../../lib/errors';
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import { buildPatient } from '../../test/patients-builders';
import { buildNutritionistProfile } from '../../test/profiles-builders';
import {
  requireEligiblePatientForPrescribing,
  requireReferringPractitioner,
} from './patients.internal';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;
async function nutritionnisteEquipe() {
  const user = await buildUser({ role: UserRole.NUTRITIONIST });
  const profile = await buildNutritionistProfile({ userId: user.id });
  return { user, profile };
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

describeDatabase('patients.internal — (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  describe('requireReferringPractitioner', () => {
    it('laisse passer le praticien référent même si le dossier est archivé ou sans consentement', async () => {
      const { profile } = await nutritionnisteEquipe();
      const patient = await buildPatient({
        referringNutritionistId: profile.id,
        status: PatientStatus.ARCHIVED,
        consentGiven: false,
        consentRecordedAt: null,
      });

      expect(
        requireReferringPractitioner(patient.id, profile.id),
      ).resolves.toBeUndefined();
    });

    it('rejette avec NotFoundError pour un autre praticien ou un patient inexistant', async () => {
      const { profile: referentProfile } = await nutritionnisteEquipe();
      const { profile: tiersProfile } = await nutritionnisteEquipe();
      const patient = await buildPatient({
        referringNutritionistId: referentProfile.id,
      });

      await expectError(
        requireReferringPractitioner(patient.id, tiersProfile.id),
        NotFoundError,
      );
      await expectError(
        requireReferringPractitioner('pat_inexistant', referentProfile.id),
        NotFoundError,
      );
      await expectError(
        requireReferringPractitioner(patient.id, null),
        NotFoundError,
      );
    });
  });

  describe('requireEligiblePatientForPrescribing', () => {
    const consentRecordedAt =
      Temporal.Instant.fromEpochMilliseconds(1_730_000_000_000);

    it('laisse passer un dossier actif avec consentement pour son praticien référent', async () => {
      const { profile } = await nutritionnisteEquipe();
      const patient = await buildPatient({
        referringNutritionistId: profile.id,
        status: PatientStatus.ACTIVE,
        consentGiven: true,
        consentRecordedAt,
      });

      expect(
        requireEligiblePatientForPrescribing(patient.id, profile.id),
      ).resolves.toBeUndefined();
    });

    it('rejette avec NotFoundError si le patient n’existe pas ou appartient à un confrère', async () => {
      const { profile: referent } = await nutritionnisteEquipe();
      const { profile: tiers } = await nutritionnisteEquipe();
      const patient = await buildPatient({
        referringNutritionistId: referent.id,
        status: PatientStatus.ARCHIVED,
        consentGiven: false,
      });

      await expectError(
        requireEligiblePatientForPrescribing(patient.id, tiers.id),
        NotFoundError,
      );
      await expectError(
        requireEligiblePatientForPrescribing('pat_inexistant', referent.id),
        NotFoundError,
      );
    });

    it('rejette avec ConflictError si le dossier patient est archivé', async () => {
      const { profile } = await nutritionnisteEquipe();
      const patient = await buildPatient({
        referringNutritionistId: profile.id,
        status: PatientStatus.ARCHIVED,
        consentGiven: true,
        consentRecordedAt,
      });

      await expectError(
        requireEligiblePatientForPrescribing(patient.id, profile.id),
        ConflictError,
      );
    });

    it('rejette avec BusinessRuleViolation si le consentement patient manque', async () => {
      const { profile } = await nutritionnisteEquipe();
      const patient = await buildPatient({
        referringNutritionistId: profile.id,
        status: PatientStatus.ACTIVE,
        consentGiven: false,
        consentRecordedAt: null,
      });

      const err = await expectError(
        requireEligiblePatientForPrescribing(patient.id, profile.id),
        BusinessRuleViolation,
      );
      expect(err.details?.rule).toBe('PATIENT_CONSENT_REQUIRED');
    });
  });
});
