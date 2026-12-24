import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';

import { MissionStatus, UserRole } from '@nutrilink/database';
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
import { adminMissionsModule } from './missions.admin.routes';
import type { ListAdminMissionsResponse } from './missions.admin.types';
import type { MissionResponse } from './missions.types';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

let getSessionSpy: ReturnType<typeof spyOn> | null = null;

afterEach(() => {
  getSessionSpy?.mockRestore();
  getSessionSpy = null;
});

function sessionUtilisateur(
  id: string,
  role: UserRole,
  name: string = 'Administrateur de test',
): void {
  getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue({
    user: {
      id,
      name,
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
    .use(adminMissionsModule);
}

function requeteGet(path: string): Promise<Response> {
  return construireApp().handle(new Request(`http://localhost${path}`));
}

const CHEMIN_LISTE = '/api/v1/admin/missions';
const cheminDetail = (id: string) => `${CHEMIN_LISTE}/${id}`;
const CLES_ENVELOPPE = ['missions', 'nextCursor', 'pagination'];

describe('missions.admin.routes — contrôle d’accès (sans BDD)', () => {
  it('401 UNAUTHORIZED sans session sur la liste', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await requeteGet(CHEMIN_LISTE);

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('401 UNAUTHORIZED sans session sur le détail', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await requeteGet(cheminDetail('mtn-cible'));

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('403 FORBIDDEN pour un nutritionniste sur la liste', async () => {
    sessionUtilisateur('usr-route-missions-nutri', UserRole.NUTRITIONIST);

    const res = await requeteGet(CHEMIN_LISTE);

    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('403 FORBIDDEN pour un compte pharmacie sur le détail', async () => {
    sessionUtilisateur('usr-route-missions-pharma', UserRole.PHARMACY);

    const res = await requeteGet(cheminDetail('mtn-cible'));

    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('FORBIDDEN');
  });
});

describeDatabase('missions.admin.routes — intégration BDD', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('GET liste : admin ⇒ 200, enveloppe fermée et défauts limit=20', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    await buildMission({
      createdAt: Temporal.Instant.from('2026-11-20T10:00:00Z'),
    });
    await buildMission({
      createdAt: Temporal.Instant.from('2026-11-19T10:00:00Z'),
    });
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    const res = await requeteGet(CHEMIN_LISTE);

    expect(res.status).toBe(200);
    const body = (await res.json()) as ListAdminMissionsResponse;
    expect(Object.keys(body).toSorted()).toStrictEqual(CLES_ENVELOPPE);
    expect(body.pagination).toStrictEqual({ limit: 20, total: 2 });
    expect(body.nextCursor).toBeNull();
    expect(body.missions).toHaveLength(2);
    expect(JSON.stringify(body)).not.toMatch(/password|secret|token|hash/i);
  });

  it('GET liste : filtre status via query (validation Elysia)', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    const cible = await buildMission({ status: MissionStatus.CANCELLED });
    await buildMission();
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    const res = await requeteGet(`${CHEMIN_LISTE}?status=CANCELLED`);

    expect(res.status).toBe(200);
    const body = (await res.json()) as ListAdminMissionsResponse;
    expect(body.missions.map((m) => m.id)).toStrictEqual([cible.id]);
    expect(body.pagination.total).toBe(1);

    const invalide = await requeteGet(`${CHEMIN_LISTE}?status=INCONNU`);
    expect(invalide.status).toBe(422);
  });

  it('GET liste : 422 VALIDATION_ERROR sur curseur malformé et limit hors bornes', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    const curseur = await requeteGet(`${CHEMIN_LISTE}?cursor=%21%21%21`);
    expect(curseur.status).toBe(422);
    expect(((await curseur.json()) as ErrorResponseBody).error.code).toBe(
      'VALIDATION_ERROR',
    );

    const limiteBasse = await requeteGet(`${CHEMIN_LISTE}?limit=0`);
    expect(limiteBasse.status).toBe(422);

    const limiteHaute = await requeteGet(`${CHEMIN_LISTE}?limit=51`);
    expect(limiteHaute.status).toBe(422);
  });

  it('GET détail : admin ⇒ 200, vue complète (patientId et withdrawalCode visibles)', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    const mission = await buildMission();
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    const res = await requeteGet(cheminDetail(mission.id));

    expect(res.status).toBe(200);
    const body = (await res.json()) as MissionResponse;
    expect(body.id).toBe(mission.id);
    expect(body.patientId).toBe(mission.patientId);
    expect(body.withdrawalCode).toBe(mission.withdrawalCode);
  });

  it('GET détail : mission inexistante ⇒ 404 NOT_FOUND', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    sessionUtilisateur(admin.id, UserRole.ADMIN);

    const res = await requeteGet(cheminDetail('mtn_inexistante'));

    expect(res.status).toBe(404);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('NOT_FOUND');
  });
});
