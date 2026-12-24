import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';

import {
  ApplicationStatus,
  MissionStatus,
  UserRole,
} from '@nutrilink/database';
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
import { buildMission } from '../../test/missions-builders';
import { buildPatient } from '../../test/patients-builders';
import { buildNutritionistProfile } from '../../test/profiles-builders';
import { buildReport } from '../../test/reports-builders';
import type {
  ApplicationListResponse,
  ApplicationResponse,
} from './application/application.types';
import {
  MessageListResponse,
  MessageResponse,
  ReviewResponse,
} from './collaboration/collaboration.types';
import { missionsModule } from './missions.routes';
import type {
  MissionListResponse,
  MissionResponse,
  PublicMissionListResponse,
} from './missions.types';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const CHEMIN = '/api/v1/missions';
const HEURE_MS = 60 * 60 * 1000;
const inst = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms);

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
    .use(missionsModule);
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

function socleHttp(patientId: string) {
  const maintenant = Date.now();
  return {
    patientId,
    type: 'PUBLIC',
    submissionDeadline: new Date(maintenant + 7 * 24 * HEURE_MS).toISOString(),
    pickupDate: new Date(maintenant + 10 * 24 * HEURE_MS).toISOString(),
    pickupExpirationDate: new Date(
      maintenant + 40 * 24 * HEURE_MS,
    ).toISOString(),
  };
}

describe('missions.routes — contrôle d’accès et validation (sans BDD)', () => {
  it('401 sans session', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await requisition(CHEMIN);
    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('403 pour un rôle officine', async () => {
    sessionUtilisateur('usr-routes-mtn-pharm', UserRole.PHARMACY);

    const res = await requisition(`${CHEMIN}/public`);
    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('422 — type de mission inconnu à la création', async () => {
    sessionUtilisateur('usr-routes-mtn-nutri1', UserRole.NUTRITIONIST);

    const res = await requisitionJson(CHEMIN, 'POST', {
      ...socleHttp('pat_1'),
      type: 'SEMI_PUBLIQUE',
    });
    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 — champs obligatoires manquants', async () => {
    sessionUtilisateur('usr-routes-mtn-nutri2', UserRole.NUTRITIONIST);

    const res = await requisitionJson(CHEMIN, 'POST', { patientId: 'pat_1' });
    expect(res.status).toBe(422);
  });

  it('422 — statut inconnu dans la requête de liste', async () => {
    sessionUtilisateur('usr-routes-mtn-nutri3', UserRole.NUTRITIONIST);

    const res = await requisition(`${CHEMIN}?status=ACCOMPLIE`);
    expect(res.status).toBe(422);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('422 — limite hors bornes', async () => {
    sessionUtilisateur('usr-routes-mtn-nutri4', UserRole.NUTRITIONIST);

    const res = await requisition(`${CHEMIN}?limit=500`);
    expect(res.status).toBe(422);
  });

  it('422 — note de couverture trop courte', async () => {
    sessionUtilisateur('usr-routes-mtn-nutri5', UserRole.NUTRITIONIST);

    const res = await requisitionJson(`${CHEMIN}/mtn_1/applications`, 'POST', {
      coverNote: 'ab',
    });
    expect(res.status).toBe(422);
  });
});

async function nutritionnisteConnecte(overrides = {}) {
  const user = await buildUser({ role: UserRole.NUTRITIONIST });
  const profile = await buildNutritionistProfile({
    userId: user.id,
    isVerified: true,
    ...overrides,
  });
  sessionUtilisateur(user.id, UserRole.NUTRITIONIST);
  return { user, profile };
}

describeDatabase(
  'missions.routes — cycle de vie et candidatures (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('POST -> 201 mission OPEN, GET fiche et liste, puis annulation', async () => {
      const { profile } = await nutritionnisteConnecte();
      const patient = await buildPatient({
        referringNutritionistId: profile.id,
      });

      const creation = await requisitionJson(
        CHEMIN,
        'POST',
        socleHttp(patient.id),
      );
      expect(creation.status).toBe(201);
      const mission = (await creation.json()) as MissionResponse;
      expect(mission.status).toBe(MissionStatus.OPEN);
      expect(mission.patientId).toBe(patient.id);
      expect(mission.missionNumber).toMatch(/^MIS-\d{4}-[2345789]{5}$/);

      const fiche = await requisition(`${CHEMIN}/${mission.id}`);
      expect(fiche.status).toBe(200);
      expect(
        ((await fiche.clone().json()) as MissionResponse).review,
      ).toBeNull();

      const liste = (await (
        await requisition(`${CHEMIN}?limit=10`)
      ).json()) as MissionListResponse;
      expect(liste.missions.map((i) => i.id)).toContain(mission.id);

      const annulation = await requisition(`${CHEMIN}/${mission.id}/cancel`, {
        method: 'POST',
      });
      expect(annulation.status).toBe(200);
      const annulee = (await annulation.json()) as MissionResponse;
      expect(annulee.status).toBe(MissionStatus.CANCELLED);

      const reAnnulation = await requisition(`${CHEMIN}/${mission.id}/cancel`, {
        method: 'POST',
      });
      expect(reAnnulation.status).toBe(409);
    });

    it('mission privée sans tarif -> 422 du service', async () => {
      const { profile } = await nutritionnisteConnecte();
      const patient = await buildPatient({
        referringNutritionistId: profile.id,
      });

      const res = await requisitionJson(CHEMIN, 'POST', {
        ...socleHttp(patient.id),
        type: 'PRIVATE',
      });
      expect(res.status).toBe(422);
      const body = (await res.json()) as ErrorResponseBody;
      expect(body.error.code).toBe('VALIDATION_ERROR');
    });

    it('candidature d’un pair : 201, liste au prescripteur puis retrait', async () => {
      const prescripteur = await nutritionnisteConnecte();
      const mission = await buildMission({
        prescriberId: prescripteur.profile.id,
        applicationsDeadline: inst(Date.now() + 3 * HEURE_MS),
      });

      const candidat = await nutritionnisteConnecte({ defaultFee: 6500 });
      const depot = await requisitionJson(
        `${CHEMIN}/${mission.id}/applications`,
        'POST',
        { coverNote: 'Disponible dès lundi' },
      );
      expect(depot.status).toBe(201);
      const candidature = (await depot.json()) as ApplicationResponse;
      expect(candidature.nutritionistId).toBe(candidat.profile.id);
      expect(candidature.proposedPrice).toBe(6500);
      expect(candidature.status).toBe(ApplicationStatus.SUBMITTED);

      const reDepot = await requisitionJson(
        `${CHEMIN}/${mission.id}/applications`,
        'POST',
        {},
      );
      expect(reDepot.status).toBe(409);

      sessionUtilisateur(prescripteur.user.id, UserRole.NUTRITIONIST);
      const liste = (await (
        await requisition(`${CHEMIN}/${mission.id}/applications`)
      ).json()) as ApplicationListResponse;
      expect(liste.items.map((i) => i.id)).toContain(candidature.id);

      sessionUtilisateur(candidat.user.id, UserRole.NUTRITIONIST);
      const retrait = await requisition(
        `${CHEMIN}/${mission.id}/applications/${candidature.id}`,
        { method: 'DELETE' },
      );
      expect(retrait.status).toBe(200);
      const retiree = (await retrait.json()) as ApplicationResponse;
      expect(retiree.status).toBe(ApplicationStatus.WITHDRAWN);

      const reRetrait = await requisition(
        `${CHEMIN}/${mission.id}/applications/${candidature.id}`,
        { method: 'DELETE' },
      );
      expect(reRetrait.status).toBe(409);
    });

    it('GET /public anonymise la vue exécutant', async () => {
      const prescripteur = await nutritionnisteConnecte();
      const patient = await buildPatient({
        referringNutritionistId: prescripteur.profile.id,
      });
      const rapport = await buildReport({
        prescriberId: prescripteur.profile.id,
        patientId: patient.id,
      });
      const mission = await buildMission({
        prescriberId: prescripteur.profile.id,
        patientId: patient.id,
        reportId: rapport.id,
        applicationsDeadline: inst(Date.now() + 3 * HEURE_MS),
      });

      await nutritionnisteConnecte();
      const page = (await (
        await requisition(`${CHEMIN}/public`)
      ).json()) as PublicMissionListResponse;

      expect(page.missions.map((i) => i.id)).toContain(mission.id);
      const vue = page.missions.find((i) => i.id === mission.id);
      expect(vue?.hasApplied).toBe(false);
      expect(vue?.patientId).toBeNull();
      expect(vue?.patient).toBeNull();
      expect(vue?.withdrawalCode).toBeNull();
      expect(vue?.reportId).toBe(rapport.id);
    });

    it('404 sur la mission d’un tiers, sur ses candidatures comme sur son annulation', async () => {
      const prescripteur = await nutritionnisteConnecte();
      const mission = await buildMission({
        prescriberId: prescripteur.profile.id,
        applicationsDeadline: inst(Date.now() + 3 * HEURE_MS),
      });

      await nutritionnisteConnecte();
      const fiche = await requisition(`${CHEMIN}/${mission.id}`);
      expect(fiche.status).toBe(404);

      const candidatures = await requisition(
        `${CHEMIN}/${mission.id}/applications`,
      );
      expect(candidatures.status).toBe(404);

      const annulation = await requisition(`${CHEMIN}/${mission.id}/cancel`, {
        method: 'POST',
      });
      expect(annulation.status).toBe(404);
    });
  },
);

async function contexteCandidatures() {
  const prescripteur = await nutritionnisteConnecte();
  const mission = await buildMission({
    prescriberId: prescripteur.profile.id,
    applicationsDeadline: inst(Date.now() + 3 * HEURE_MS),
  });
  const candidat = await nutritionnisteConnecte({ defaultFee: 6000 });
  const depot = await requisitionJson(
    `${CHEMIN}/${mission.id}/applications`,
    'POST',
    {},
  );
  const candidature = (await depot.json()) as ApplicationResponse;
  return { prescripteur, mission, candidat, candidature };
}

describeDatabase(
  'missions.routes — sélection et bascule en privée (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('POST /:id/select — le prescripteur retient un candidat', async () => {
      const { prescripteur, mission, candidat, candidature } =
        await contexteCandidatures();

      sessionUtilisateur(prescripteur.user.id, UserRole.NUTRITIONIST);
      const selection = await requisitionJson(
        `${CHEMIN}/${mission.id}/select`,
        'POST',
        { applicationId: candidature.id },
      );
      expect(selection.status).toBe(200);
      const attribuee = (await selection.json()) as MissionResponse;
      expect(attribuee.status).toBe(MissionStatus.AWAITING_REPORT);
      expect(attribuee.executorId).toBe(candidat.profile.id);
      expect(attribuee.fixedFee).toBe(6000);

      const reSelection = await requisitionJson(
        `${CHEMIN}/${mission.id}/select`,
        'POST',
        { applicationId: candidature.id },
      );
      expect(reSelection.status).toBe(409);
    });

    it('POST /:id/select — 404 pour le candidat comme pour un tiers', async () => {
      const { mission, candidature } = await contexteCandidatures();

      // La session encore ouverte est celle du candidat.
      const refusCandidat = await requisitionJson(
        `${CHEMIN}/${mission.id}/select`,
        'POST',
        { applicationId: candidature.id },
      );
      expect(refusCandidat.status).toBe(404);

      await nutritionnisteConnecte();
      const refusTiers = await requisitionJson(
        `${CHEMIN}/${mission.id}/select`,
        'POST',
        { applicationId: candidature.id },
      );
      expect(refusTiers.status).toBe(404);
    });

    it('POST /:id/select — 422 sans applicationId', async () => {
      const { prescripteur, mission } = await contexteCandidatures();
      sessionUtilisateur(prescripteur.user.id, UserRole.NUTRITIONIST);

      const res = await requisitionJson(
        `${CHEMIN}/${mission.id}/select`,
        'POST',
        {
          applicationId: '',
        },
      );
      expect(res.status).toBe(422);
      const body = (await res.json()) as ErrorResponseBody;
      expect(body.error.code).toBe('VALIDATION_ERROR');
    });

    it('POST /:id/switch-to-private — bascule, tarif saisi et candidature refusée', async () => {
      const { prescripteur, mission, candidature } =
        await contexteCandidatures();

      sessionUtilisateur(prescripteur.user.id, UserRole.NUTRITIONIST);
      const bascule = await requisitionJson(
        `${CHEMIN}/${mission.id}/switch-to-private`,
        'POST',
        { fixedFee: 4500 },
      );
      expect(bascule.status).toBe(200);
      const privee = (await bascule.json()) as MissionResponse;
      expect(privee.type).toBe('PRIVATE');
      expect(privee.status).toBe(MissionStatus.AWAITING_REPORT);
      expect(privee.executorId).toBe(prescripteur.profile.id);
      expect(privee.fixedFee).toBe(4500);
      expect(privee.applicationsDeadline).toBeNull();

      sessionUtilisateur(prescripteur.user.id, UserRole.NUTRITIONIST);
      const liste = (await (
        await requisition(`${CHEMIN}/${mission.id}/applications`)
      ).json()) as ApplicationListResponse;
      expect(liste.items.find((i) => i.id === candidature.id)?.status).toBe(
        ApplicationStatus.REJECTED,
      );

      const apresBascule = await requisitionJson(
        `${CHEMIN}/${mission.id}/switch-to-private`,
        'POST',
        {},
      );
      expect(apresBascule.status).toBe(409);
    });

    it('POST /:id/switch-to-private — tarif hors bornes rejeté', async () => {
      const { prescripteur, mission } = await contexteCandidatures();
      sessionUtilisateur(prescripteur.user.id, UserRole.NUTRITIONIST);

      const res = await requisitionJson(
        `${CHEMIN}/${mission.id}/switch-to-private`,
        'POST',
        { fixedFee: 50 },
      );
      expect(res.status).toBe(422);
    });
  },
);

async function missionEntreParties(
  statut: MissionStatus = MissionStatus.PLAN_VALIDATED,
) {
  const prescripteur = await nutritionnisteConnecte();
  const executant = await nutritionnisteConnecte();
  const mission = await buildMission({
    prescriberId: prescripteur.profile.id,
    executorId: executant.profile.id,
    status: statut,
  });
  return { prescripteur, executant, mission };
}

describeDatabase(
  'missions.routes — messagerie et notation (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    const noteComplete = {
      overallRating: 5,
      accuracyRating: 4,
      budgetComplianceRating: 4,
      clarityRating: 3,
      deadlineRating: 5,
    };

    it('POST /:id/messages — écriture puis lecture du fil', async () => {
      const { prescripteur, mission } = await missionEntreParties();
      sessionUtilisateur(prescripteur.user.id, UserRole.NUTRITIONIST);

      const depot = await requisitionJson(
        `${CHEMIN}/${mission.id}/messages`,
        'POST',
        { content: 'Merci de prévoir un suivi hebdomadaire.' },
      );
      expect(depot.status).toBe(201);
      const message = (await depot.json()) as MessageResponse;
      expect(message.senderId).toBe(prescripteur.user.id);
      expect(message.isRead).toBe(false);

      const liste = await requisition(`${CHEMIN}/${mission.id}/messages`);
      expect(liste.status).toBe(200);
      const fil = (await liste.json()) as MessageListResponse;
      expect(fil.messages.map((m) => m.id)).toContain(message.id);
    });

    it('POST /:id/messages — 404 pour un tiers', async () => {
      const { mission } = await missionEntreParties();
      await nutritionnisteConnecte();

      const depot = await requisitionJson(
        `${CHEMIN}/${mission.id}/messages`,
        'POST',
        { content: 'coucou' },
      );
      expect(depot.status).toBe(404);

      const liste = await requisition(`${CHEMIN}/${mission.id}/messages`);
      expect(liste.status).toBe(404);
    });

    it('POST /:id/messages — 422 pour un contenu vide', async () => {
      const { prescripteur, mission } = await missionEntreParties();
      sessionUtilisateur(prescripteur.user.id, UserRole.NUTRITIONIST);

      const res = await requisitionJson(
        `${CHEMIN}/${mission.id}/messages`,
        'POST',
        { content: '' },
      );
      expect(res.status).toBe(422);
      const body = (await res.json()) as ErrorResponseBody;
      expect(body.error.code).toBe('VALIDATION_ERROR');
    });

    it('POST /:id/rating — le prescripteur note, 201 et statut PUBLISHED', async () => {
      const { prescripteur, executant, mission } = await missionEntreParties();
      sessionUtilisateur(prescripteur.user.id, UserRole.NUTRITIONIST);

      const res = await requisitionJson(
        `${CHEMIN}/${mission.id}/rating`,
        'POST',
        { ...noteComplete, comment: 'Excellent suivi.' },
      );
      expect(res.status).toBe(201);
      const review = (await res.json()) as ReviewResponse;
      expect(review.executorId).toBe(executant.profile.id);
      expect(review.overallRating).toBe(5);
      expect(review.status).toBe('PUBLISHED');
    });

    it('POST /:id/rating — 404 pour l’exécutant comme pour un tiers', async () => {
      const { mission } = await missionEntreParties();

      // La session encore ouverte est celle de l’exécutant.
      const refusExecutant = await requisitionJson(
        `${CHEMIN}/${mission.id}/rating`,
        'POST',
        noteComplete,
      );
      expect(refusExecutant.status).toBe(404);

      await nutritionnisteConnecte();
      const refusTiers = await requisitionJson(
        `${CHEMIN}/${mission.id}/rating`,
        'POST',
        noteComplete,
      );
      expect(refusTiers.status).toBe(404);
    });

    it('POST /:id/rating — 409 sur une mission privée', async () => {
      const prescripteur = await nutritionnisteConnecte();
      const mission = await buildMission({
        prescriberId: prescripteur.profile.id,
        type: 'PRIVATE',
        status: MissionStatus.IN_PROGRESS,
      });
      sessionUtilisateur(prescripteur.user.id, UserRole.NUTRITIONIST);

      const res = await requisitionJson(
        `${CHEMIN}/${mission.id}/rating`,
        'POST',
        noteComplete,
      );
      expect(res.status).toBe(409);
    });

    it('POST /:id/rating — 409 avant la validation du plan', async () => {
      const { prescripteur, mission } = await missionEntreParties(
        MissionStatus.AWAITING_REPORT,
      );
      sessionUtilisateur(prescripteur.user.id, UserRole.NUTRITIONIST);

      const res = await requisitionJson(
        `${CHEMIN}/${mission.id}/rating`,
        'POST',
        noteComplete,
      );
      expect(res.status).toBe(409);
    });

    it('POST /:id/rating — 409 pour une seconde notation', async () => {
      const { prescripteur, mission } = await missionEntreParties();
      sessionUtilisateur(prescripteur.user.id, UserRole.NUTRITIONIST);

      const premier = await requisitionJson(
        `${CHEMIN}/${mission.id}/rating`,
        'POST',
        noteComplete,
      );
      expect(premier.status).toBe(201);

      const second = await requisitionJson(
        `${CHEMIN}/${mission.id}/rating`,
        'POST',
        noteComplete,
      );
      expect(second.status).toBe(409);
    });

    it('POST /:id/rating — 422 pour une note hors bornes', async () => {
      const { prescripteur, mission } = await missionEntreParties();
      sessionUtilisateur(prescripteur.user.id, UserRole.NUTRITIONIST);

      const res = await requisitionJson(
        `${CHEMIN}/${mission.id}/rating`,
        'POST',
        { ...noteComplete, overallRating: 6 },
      );
      expect(res.status).toBe(422);
    });
  },
);
