import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';

import {
  MissionStatus,
  MissionType,
  PatientStatus,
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
import { nutritionistModule } from './nutritionist.routes';
import type { NutritionistMetricsResponse } from './nutritionist.types';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const CHEMIN_METRICS = `${API_VERSION_PREFIX}/nutritionist/metrics`;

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
      email: `metrics+${id}@nutrilink.test`,
      emailVerified: true,
      role,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    session: {
      id: 'sess-metrics-test',
      userId: id,
      token: 'session-metrics-factice',
      expiresAt: new Date(Date.now() + 3_600_000),
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  } as never);
}

function construireApp() {
  return new Elysia({ prefix: API_VERSION_PREFIX })
    .use(errorPlugin)
    .use(nutritionistModule);
}

function requisition(path: string): Promise<Response> {
  return construireApp().handle(new Request(`http://localhost${path}`));
}

describe('nutritionist.routes — contrôle d’accès', () => {
  it('401 sans session sur GET /nutritionist/metrics', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await requisition(CHEMIN_METRICS);

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('403 pour un rôle officine', async () => {
    sessionUtilisateur('usr-metrics-pharmacy', UserRole.PHARMACY);

    const res = await requisition(CHEMIN_METRICS);

    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });
});

describeDatabase('nutritionist.routes — agrégats', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('renvoie les KPI de son profil, sans dépendre des listes paginées', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });
    const profile = await buildNutritionistProfile({ userId: user.id });
    const otherUser = await buildUser({ role: UserRole.NUTRITIONIST });
    const otherProfile = await buildNutritionistProfile({
      userId: otherUser.id,
    });
    const patient = await buildPatient({
      referringNutritionistId: otherProfile.id,
    });
    const patientDuProfil = await buildPatient({
      referringNutritionistId: profile.id,
      status: PatientStatus.ACTIVE,
    });
    await buildPatient({
      referringNutritionistId: profile.id,
      status: PatientStatus.ARCHIVED,
    });

    await buildMission({
      patientId: patientDuProfil.id,
      prescriberId: profile.id,
      status: MissionStatus.OPEN,
    });
    await buildMission({
      patientId: patientDuProfil.id,
      prescriberId: profile.id,
      executorId: profile.id,
      status: MissionStatus.IN_PROGRESS,
    });
    await buildMission({
      patientId: patient.id,
      prescriberId: otherProfile.id,
      executorId: profile.id,
      status: MissionStatus.IN_PROGRESS,
    });
    await buildMission({
      patientId: patient.id,
      prescriberId: otherProfile.id,
      executorId: profile.id,
      status: MissionStatus.PLAN_VALIDATED,
      fixedFee: 12_000,
    });
    await buildMission({
      patientId: patient.id,
      prescriberId: otherProfile.id,
      executorId: profile.id,
      type: MissionType.PRIVATE,
      status: MissionStatus.AVAILABLE_IN_PHARMACY,
      fixedFee: 8_000,
    });
    await buildMission({
      patientId: patient.id,
      prescriberId: otherProfile.id,
      executorId: profile.id,
      status: MissionStatus.PICKED_UP,
      fixedFee: 4_000,
    });
    await buildMission({
      patientId: patient.id,
      prescriberId: otherProfile.id,
      executorId: profile.id,
      status: MissionStatus.PLAN_SUBMITTED,
      fixedFee: 99_000,
    });
    await buildMission({
      patientId: patient.id,
      prescriberId: otherProfile.id,
      status: MissionStatus.OPEN,
    });

    sessionUtilisateur(user.id, UserRole.NUTRITIONIST);

    const res = await requisition(CHEMIN_METRICS);

    expect(res.status).toBe(200);
    const body = (await res.json()) as NutritionistMetricsResponse;
    expect(body).toEqual({
      ongoingMissions: 6,
      activePatients: 1,
      validatedPlans: 3,
      estimatedGains: 24_000,
    });
  });

  it('renvoie des valeurs nulles lorsqu’aucune donnée ne correspond au profil', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });
    await buildNutritionistProfile({ userId: user.id });
    sessionUtilisateur(user.id, UserRole.NUTRITIONIST);

    const res = await requisition(CHEMIN_METRICS);

    expect(res.status).toBe(200);
    const body = (await res.json()) as NutritionistMetricsResponse;
    expect(body).toEqual({
      ongoingMissions: 0,
      activePatients: 0,
      validatedPlans: 0,
      estimatedGains: 0,
    });
  });
});
