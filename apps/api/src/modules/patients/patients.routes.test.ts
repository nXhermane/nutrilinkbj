import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';

import { PatientStatus, UserRole } from '@nutrilink/database';
import { Elysia } from 'elysia';

import { API_VERSION_PREFIX } from '../../lib/api-version';
import { auth } from '../../lib/auth';
import {
  errorPlugin,
  type ErrorResponseBody,
} from '../../plugins/error.plugin';
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import { buildPatient } from '../../test/patients-builders';
import { buildNutritionistProfile } from '../../test/profiles-builders';
import { patientsModule } from './patients.routes';
import type { PatientListResponse, PatientResponse } from './patients.types';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

let getSessionSpy: ReturnType<typeof spyOn> | null = null;

afterEach(() => {
  getSessionSpy?.mockRestore();
  getSessionSpy = null;
});

function sessionUtilisateur(id: string, role: UserRole): void {
  getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue({
    user: {
      id,
      name: 'Compte de test NutriLink',
      email: `route+${id}@nutrilink.test`,
      emailVerified: true,
      role,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    session: {
      id: 'sess-test',
      userId: id,
      token: 'session-test-factice',
      expiresAt: new Date(Date.now() + 3_600_000),
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  } as never);
}

function construireApp() {
  return new Elysia({ prefix: API_VERSION_PREFIX })
    .use(errorPlugin)
    .use(patientsModule);
}

function requisition(path: string, init?: RequestInit): Promise<Response> {
  return construireApp().handle(new Request(`http://localhost${path}`, init));
}

function requisitionJson(
  path: string,
  method: string,
  body: unknown,
): Promise<Response> {
  return requisition(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const CHEMIN_LISTE = '/api/v1/patients';

describe('patients.routes — contrôle d’accès et validation (sans BDD)', () => {
  it('401 sans session sur GET /api/v1/patients', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await requisition(CHEMIN_LISTE);

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('403 pour un rôle officine sur la création', async () => {
    sessionUtilisateur('usr-routes-pharm1', UserRole.PHARMACY);

    const res = await requisitionJson(CHEMIN_LISTE, 'POST', {
      pseudonym: 'Dossier de test',
    });

    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('422 — pseudonyme trop court', async () => {
    sessionUtilisateur('usr-routes-nutri1', UserRole.NUTRITIONIST);

    const res = await requisitionJson(CHEMIN_LISTE, 'POST', {
      pseudonym: 'ab',
    });

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 — statut inconnu dans la requête de liste', async () => {
    sessionUtilisateur('usr-routes-nutri2', UserRole.NUTRITIONIST);

    const res = await requisition(`${CHEMIN_LISTE}?status=SUPPRIME`);

    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });
});

async function nutritionnisteConnecte() {
  const user = await buildUser({ role: UserRole.NUTRITIONIST });
  const profile = await buildNutritionistProfile({ userId: user.id });
  sessionUtilisateur(user.id, UserRole.NUTRITIONIST);
  return { user, profile };
}

describeDatabase('patients.routes — cycle de vie (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('POST -> 201 avec numéro généré, puis GET fiche et liste', async () => {
    const { profile } = await nutritionnisteConnecte();

    const creation = await requisitionJson(CHEMIN_LISTE, 'POST', {
      pseudonym: 'Dossier HTTP',
      consentGiven: true,
    });
    expect(creation.status).toBe(201);
    const patient = (await creation.json()) as PatientResponse;
    expect(patient.uniqueNumber).toMatch(/^PAT-\d{6}-[2345789]{5}$/);
    expect(patient.referringNutritionistId).toBe(profile.id);
    expect(patient.consentGiven).toBe(true);

    const fiche = await requisition(`${CHEMIN_LISTE}/${patient.id}`);
    expect(fiche.status).toBe(200);

    const liste = (await (
      await requisition(`${CHEMIN_LISTE}?limit=10`)
    ).json()) as PatientListResponse;
    expect(liste.patients.map((i) => i.id)).toContain(patient.id);
  });

  it('PATCH modifie le dossier puis POST /archive clôture — et 409 ensuite', async () => {
    const { profile } = await nutritionnisteConnecte();
    const patient = await buildPatient({
      referringNutritionistId: profile.id,
      pseudonym: 'Pseudonyme initial',
    });

    const patch = await requisitionJson(
      `${CHEMIN_LISTE}/${patient.id}`,
      'PATCH',
      { pseudonym: 'Pseudonyme corrigé' },
    );
    expect(patch.status).toBe(200);
    const modifie = (await patch.json()) as PatientResponse;
    expect(modifie.pseudonym).toBe('Pseudonyme corrigé');

    const archive = await requisition(`${CHEMIN_LISTE}/${patient.id}/archive`, {
      method: 'POST',
    });
    expect(archive.status).toBe(200);
    const archiveBody = (await archive.json()) as PatientResponse;
    expect(archiveBody.status).toBe(PatientStatus.ARCHIVED);

    const reArchive = await requisition(
      `${CHEMIN_LISTE}/${patient.id}/archive`,
      { method: 'POST' },
    );
    expect(reArchive.status).toBe(409);
  });

  it('404 pour le dossier d’un autre praticien, sans fuite', async () => {
    const { profile } = await nutritionnisteConnecte();
    const patient = await buildPatient({
      referringNutritionistId: profile.id,
    });

    const autre = await buildUser({ role: UserRole.NUTRITIONIST });
    await buildNutritionistProfile({ userId: autre.id });
    sessionUtilisateur(autre.id, UserRole.NUTRITIONIST);

    const fiche = await requisition(`${CHEMIN_LISTE}/${patient.id}`);
    expect(fiche.status).toBe(404);
    const body = (await fiche.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('NOT_FOUND');
  });

  it('403 profil incomplet : le service refuse la patientèle', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });
    sessionUtilisateur(user.id, UserRole.NUTRITIONIST);

    const res = await requisitionJson(CHEMIN_LISTE, 'POST', {
      pseudonym: 'Dossier sans profil',
    });
    expect(res.status).toBe(403);
  });
});
