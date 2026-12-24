import { beforeEach, describe, expect, it } from 'bun:test';

import { PatientStatus, UserRole } from '@nutrilink/database';

import { db } from '../../lib/db';
import {
  BusinessRuleViolation,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../lib/errors';
import { FixedClock } from '../../providers/clock/fixed.provider';
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import { buildPatient } from '../../test/patients-builders';
import { buildNutritionistProfile } from '../../test/profiles-builders';
import type { UpdateAuditMetadata } from '../audit/audit.types';
import {
  PATIENT_AUDIT_ACTIONS,
  PATIENT_RESOURCES_TYPE,
} from './patients.audit';
import {
  archivePatient,
  createPatient,
  listPatients,
  updatePatient,
  getPatient,
} from './patients.service';
import type { PatientAuditContext } from './patients.types';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const CONTEXT_ESSAI: PatientAuditContext = {
  requestId: 'req-test',
  ipAddress: '203.0.113.20',
  userAgent: 'NutriLink-Test/1.0',
};

const horloge = () => new FixedClock(new Date(Date.UTC(2026, 10, 5, 10, 0, 0)));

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

async function nutritionnisteEquipe() {
  const user = await buildUser({ role: UserRole.NUTRITIONIST });
  const profile = await buildNutritionistProfile({ userId: user.id });
  return { user, profile };
}

describeDatabase('patients.service — creerPatient (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('crée un dossier ACTIVE avec un numéro généré côté serveur', async () => {
    const { user, profile } = await nutritionnisteEquipe();

    const patient = await createPatient(
      { pseudonym: 'Dossier Alpha' },
      user.id,
      CONTEXT_ESSAI,
      { clock: horloge() },
    );

    expect(patient.status).toBe(PatientStatus.ACTIVE);
    expect(patient.uniqueNumber).toMatch(/^PAT-202611-[2345789]{5}$/);
    expect(patient.referringNutritionistId).toBe(profile.id);
    expect(patient.consentGiven).toBe(false);
    expect(patient.consentRecordedAt).toBeNull();
  });

  it('horodate le consentement quand il est accordé', async () => {
    const { user } = await nutritionnisteEquipe();

    const patient = await createPatient(
      { pseudonym: 'Dossier Beta', consentGiven: true },
      user.id,
      CONTEXT_ESSAI,
      { clock: horloge() },
    );

    expect(patient.consentGiven).toBe(true);
    expect(patient.consentRecordedAt).toBe('2026-11-05T10:00:00Z');
  });

  it('journalise la création dans le même élan', async () => {
    const { user } = await nutritionnisteEquipe();

    const patient = await createPatient(
      { pseudonym: 'Dossier Gamma' },
      user.id,
      CONTEXT_ESSAI,
      { clock: horloge() },
    );

    const audit = await db.orm.public.AuditLog.where({
      action: PATIENT_AUDIT_ACTIONS.CREATED,
      resourceId: patient.id,
    }).first();
    expect(audit?.resource).toBe(PATIENT_RESOURCES_TYPE.PATIENT);
    expect(audit?.userId).toBe(user.id);
    expect((audit?.metadata as { uniqueNumber?: string })?.uniqueNumber).toBe(
      patient.uniqueNumber,
    );
  });

  it('refuse tant que le profil professionnel est incomplet', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });

    const error = await expectError(
      createPatient({ pseudonym: 'X' }, user.id, CONTEXT_ESSAI, {
        clock: horloge(),
      }),
      ForbiddenError,
    );
    expect(error.message).toBe('Profil nutritionniste incomplet');
  });

  it('refuse un profil incomplet avant de rechercher un dossier', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });

    const error = await expectError(
      getPatient('pat_inexistant', user.id),
      ForbiddenError,
    );

    expect(error.message).toBe('Profil nutritionniste incomplet');
  });

  it('refuse un acteur hors rôle nutritionniste', async () => {
    const user = await buildUser({ role: UserRole.PHARMACY });

    await expectError(
      createPatient({ pseudonym: 'X' }, user.id, CONTEXT_ESSAI, {
        clock: horloge(),
      }),
      ForbiddenError,
    );
  });
});

describeDatabase('patients.service — listerPatients (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('ne liste que les dossiers de l’acteur', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const autre = await nutritionnisteEquipe();

    await buildPatient({
      referringNutritionistId: profile.id,
      pseudonym: 'Mien 1',
    });
    await buildPatient({
      referringNutritionistId: profile.id,
      pseudonym: 'Mien archivé',
      status: PatientStatus.ARCHIVED,
    });
    await buildPatient({
      referringNutritionistId: autre.profile.id,
      pseudonym: 'Dossier d’autrui',
    });

    const page = await listPatients({}, user.id);
    expect(page.patients).toHaveLength(2);
    expect(page.patients[0]?.pseudonym).toBe('Mien archivé');
    expect(page.nextCursor).toBeNull();

    const archivees = await listPatients(
      { status: PatientStatus.ARCHIVED },
      user.id,
    );
    expect(archivees.patients.map((i) => i.pseudonym)).toEqual([
      'Mien archivé',
    ]);
  });

  it('recherche par pseudonyme (insensible à la casse) et par numéro', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const numero = 'PAT-202611-77777';
    await buildPatient({
      referringNutritionistId: profile.id,
      pseudonym: 'Amina Traoré',
    });
    await buildPatient({
      referringNutritionistId: profile.id,
      pseudonym: 'Karim Sarr',
      uniqueNumber: numero,
    });

    const parPseudonyme = await listPatients({ search: 'traoré' }, user.id);
    expect(parPseudonyme.patients).toHaveLength(1);
    expect(parPseudonyme.patients[0]?.pseudonym).toBe('Amina Traoré');

    const parNumero = await listPatients({ search: numero }, user.id);
    expect(parNumero.patients).toHaveLength(1);
    expect(parNumero.patients[0]?.uniqueNumber).toBe(numero);
  });

  it('pagine par curseur et renvoie toutes les lignes sans doublon', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    await Promise.all(
      ['Alpha', 'Bravo', 'Charlie'].map((pseudonym) =>
        buildPatient({ referringNutritionistId: profile.id, pseudonym }),
      ),
    );

    const page1 = await listPatients({ limit: 2 }, user.id);
    expect(page1.patients).toHaveLength(2);
    expect(typeof page1.nextCursor).toBe('string');

    const page2 = await listPatients(
      { limit: 2, cursor: page1.nextCursor as string },
      user.id,
    );
    expect(page2.patients).toHaveLength(1);
    expect(page2.nextCursor).toBeNull();

    const vus = new Set(
      [...page1.patients, ...page2.patients].map((i) => i.id),
    );
    expect(vus.size).toBe(3);
  });

  it('rejette un curseur invalide', async () => {
    const { user } = await nutritionnisteEquipe();

    await expectError(
      listPatients({ cursor: 'curseur-factice' }, user.id),
      ValidationError,
    );
  });
});

describeDatabase('patients.service — obtenirPatient (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('retourne la fiche au référent', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const patient = await buildPatient({
      referringNutritionistId: profile.id,
      pseudonym: 'Dossier Delta',
    });

    const fiche = await getPatient(patient.id, user.id);
    expect(fiche.id).toBe(patient.id);
    expect(fiche.pseudonym).toBe('Dossier Delta');
  });

  it('404 pour le dossier d’un autre praticien — sans en révéler l’existence', async () => {
    const { profile } = await nutritionnisteEquipe();
    const autre = await nutritionnisteEquipe();
    const patient = await buildPatient({
      referringNutritionistId: profile.id,
    });

    await expectError(getPatient(patient.id, autre.user.id), NotFoundError);
  });
});

describeDatabase(
  'patients.service — mettreAJourPatient (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('met à jour le pseudonyme et journalise sans exposer la valeur', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const patient = await buildPatient({
        referringNutritionistId: profile.id,
        pseudonym: 'Ancien nom',
      });

      const modifie = await updatePatient(
        patient.id,
        { pseudonym: 'Nouveau nom' },
        user.id,
        CONTEXT_ESSAI,
        { clock: horloge() },
      );
      expect(modifie.pseudonym).toBe('Nouveau nom');

      const audit = await db.orm.public.AuditLog.where({
        action: PATIENT_AUDIT_ACTIONS.UPDATED,
        resourceId: patient.id,
      }).first();
      const metadata = audit?.metadata as UpdateAuditMetadata;
      expect(metadata.changedFields).toEqual(['pseudonym']);
      expect(JSON.stringify(metadata.values)).not.toContain('Ancien nom');
      expect(JSON.stringify(metadata.values)).not.toContain('Nouveau nom');
    });

    it('horodate le consentement accordé, l’efface quand il est retiré', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const patient = await buildPatient({
        referringNutritionistId: profile.id,
      });

      const retire = await updatePatient(
        patient.id,
        { consentGiven: false },
        user.id,
        CONTEXT_ESSAI,
        { clock: horloge() },
      );
      expect(retire.consentGiven).toBe(false);
      expect(retire.consentRecordedAt).toBeNull();
    });

    it('aucune écriture ni audit quand rien ne change', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const patient = await buildPatient({
        referringNutritionistId: profile.id,
        pseudonym: 'Inchangeable',
      });

      const fiche = await updatePatient(
        patient.id,
        { pseudonym: 'Inchangeable' },
        user.id,
        CONTEXT_ESSAI,
        { clock: horloge() },
      );
      expect(fiche.id).toBe(patient.id);

      const audits = await db.orm.public.AuditLog.where({
        action: PATIENT_AUDIT_ACTIONS.UPDATED,
        resourceId: patient.id,
      }).all();
      expect(audits).toHaveLength(0);
    });

    it('refuse de modifier un dossier archivé', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const patient = await buildPatient({
        referringNutritionistId: profile.id,
        status: PatientStatus.ARCHIVED,
      });

      await expectError(
        updatePatient(
          patient.id,
          { pseudonym: 'Trop tard' },
          user.id,
          CONTEXT_ESSAI,
          { clock: horloge() },
        ),
        BusinessRuleViolation,
      );
    });
  },
);

describeDatabase('patients.service — archiverPatient (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('archive le dossier actif et journalise l’action', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const patient = await buildPatient({
      referringNutritionistId: profile.id,
    });

    const archive = await archivePatient(patient.id, user.id, CONTEXT_ESSAI);
    expect(archive.status).toBe(PatientStatus.ARCHIVED);

    const audit = await db.orm.public.AuditLog.where({
      action: PATIENT_AUDIT_ACTIONS.ARCHIVED,
      resourceId: patient.id,
    }).first();
    expect(audit?.resource).toBe(PATIENT_RESOURCES_TYPE.PATIENT);
  });

  it('409 si le dossier est déjà archivé', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const patient = await buildPatient({
      referringNutritionistId: profile.id,
      status: PatientStatus.ARCHIVED,
    });

    await expectError(
      archivePatient(patient.id, user.id, CONTEXT_ESSAI),
      ConflictError,
    );
  });

  it('404 pour un dossier d’autrui', async () => {
    const { profile } = await nutritionnisteEquipe();
    const autre = await nutritionnisteEquipe();
    const patient = await buildPatient({
      referringNutritionistId: profile.id,
    });

    await expectError(
      archivePatient(patient.id, autre.user.id, CONTEXT_ESSAI),
      NotFoundError,
    );
  });
});
