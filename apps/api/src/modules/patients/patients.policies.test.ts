import { describe, expect, it } from 'bun:test';

import { PatientStatus } from '@nutrilink/database';

import {
  canArchivePatient,
  canAccessPatient,
  canModifyPatient,
  canManagePatientList,
  canPrescribeForPatient,
} from './patients.policies';

describe('canTenirPatientele', () => {
  it('autorise un nutritionniste au profil complet', () => {
    expect(canManagePatientList('nprof_1')).toBe(true);
  });

  it('refuse tant que le profil professionnel est absent', () => {
    expect(canManagePatientList(null)).toBe(false);
  });
});

describe('canGererPatient', () => {
  it('autorise le praticien référent', () => {
    expect(
      canAccessPatient({ referringNutritionistId: 'nprof_1' }, 'nprof_1'),
    ).toBe(true);
  });

  it('refuse tout autre profil', () => {
    expect(
      canAccessPatient({ referringNutritionistId: 'nprof_1' }, 'nprof_2'),
    ).toBe(false);
  });

  it('refuse un acteur sans profil', () => {
    expect(canAccessPatient({ referringNutritionistId: 'nprof_1' }, null)).toBe(
      false,
    );
  });
});

describe('canModifierPatient', () => {
  it('autorise la modification d’un dossier actif', () => {
    expect(canModifyPatient({ status: PatientStatus.ACTIVE })).toBe(true);
  });

  it('refuse la modification d’un dossier archivé', () => {
    expect(canModifyPatient({ status: PatientStatus.ARCHIVED })).toBe(false);
  });
});

describe('canArchiverPatient', () => {
  it('autorise l’archivage d’un dossier actif', () => {
    expect(canArchivePatient({ status: PatientStatus.ACTIVE })).toBe(true);
  });

  it('refuse l’archivage d’un dossier déjà archivé', () => {
    expect(canArchivePatient({ status: PatientStatus.ARCHIVED })).toBe(false);
  });
});

describe('canPrescribeForPatient', () => {
  const consentRecordedAt =
    Temporal.Instant.fromEpochMilliseconds(1_730_000_000_000);

  it('autorise un dossier actif avec consentement enregistré', () => {
    expect(
      canPrescribeForPatient({
        status: PatientStatus.ACTIVE,
        consentGiven: true,
        consentRecordedAt,
      }),
    ).toBe(true);
  });

  it('refuse un dossier archivé même avec consentement', () => {
    expect(
      canPrescribeForPatient({
        status: PatientStatus.ARCHIVED,
        consentGiven: true,
        consentRecordedAt,
      }),
    ).toBe(false);
  });

  it('refuse si le consentement n’a pas été donné', () => {
    expect(
      canPrescribeForPatient({
        status: PatientStatus.ACTIVE,
        consentGiven: false,
        consentRecordedAt: null,
      }),
    ).toBe(false);
  });

  it('refuse si consentGiven est vrai mais consentRecordedAt est null', () => {
    expect(
      canPrescribeForPatient({
        status: PatientStatus.ACTIVE,
        consentGiven: true,
        consentRecordedAt: null,
      }),
    ).toBe(false);
  });
});
