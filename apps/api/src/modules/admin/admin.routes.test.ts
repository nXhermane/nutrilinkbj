import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';

import { UserRole } from '@nutrilink/database';
import { Elysia } from 'elysia';

import { API_VERSION_PREFIX } from '../../lib/api-version';
import { auth } from '../../lib/auth';
import {
  errorPlugin,
  type ErrorResponseBody,
} from '../../plugins/error.plugin';
import { providersPlugin } from '../../plugins/providers.plugin';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import { adminModule } from './admin.routes';
import type { AdminAlertsResponse, AdminMetricsResponse } from './admin.types';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const CHEMIN_METRICS = `${API_VERSION_PREFIX}/admin/metrics?start=2026-10-22&end=2026-10-24`;
const CHEMIN_ALERTS = `${API_VERSION_PREFIX}/admin/alerts`;

let getSessionSpy: ReturnType<typeof spyOn> | null = null;

afterEach(() => {
  getSessionSpy?.mockRestore();
  getSessionSpy = null;
});

function sessionUtilisateur(id: string, role: UserRole): void {
  getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue({
    user: {
      id,
      name: 'Utilisateur Test Admin',
      email: `admin+${id}@nutrilink.test`,
      emailVerified: true,
      role,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    session: {
      id: 'sess-admin-test',
      userId: id,
      token: 'session-admin-token',
      expiresAt: new Date(Date.now() + 3_600_000),
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  } as never);
}

function sessionAbsente(): void {
  getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
    null as never,
  );
}

function construireApp() {
  const app = new Elysia({ prefix: API_VERSION_PREFIX });
  app.use(providersPlugin());
  return app.use(errorPlugin).use(adminModule);
}

type App = ReturnType<typeof construireApp>;

function requisition(app: App, path: string): Promise<Response> {
  return app.handle(new Request(`http://localhost${path}`));
}

describe('admin.routes — contrôle d’accès (sans BDD)', () => {
  it('401 sans session sur GET /admin/metrics', async () => {
    const app = construireApp();
    sessionAbsente();

    const res = await requisition(app, CHEMIN_METRICS);

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('401 sans session sur GET /admin/alerts', async () => {
    const app = construireApp();
    sessionAbsente();

    const res = await requisition(app, CHEMIN_ALERTS);

    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('403 pour un nutritionniste sur les deux routes admin', async () => {
    const app = construireApp();
    sessionUtilisateur('usr-nutri-admin', UserRole.NUTRITIONIST);

    const metrics = await requisition(app, CHEMIN_METRICS);
    const alerts = await requisition(app, CHEMIN_ALERTS);

    expect(metrics.status).toBe(403);
    expect(alerts.status).toBe(403);
  });

  it('422 pour un format de date invalide', async () => {
    const app = construireApp();
    sessionUtilisateur('usr-admin-metrics', UserRole.ADMIN);

    const res = await requisition(
      app,
      `${API_VERSION_PREFIX}/admin/metrics?start=22-10-2026&end=2026-10-24`,
    );

    expect(res.status).toBe(422);
  });
});

describeDatabase('admin.routes — réponses', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('renvoie les agrégats journaliers pour un ADMIN', async () => {
    const app = construireApp();
    sessionUtilisateur('usr-admin-metrics', UserRole.ADMIN);

    const res = await requisition(app, CHEMIN_METRICS);

    expect(res.status).toBe(200);
    const body = (await res.json()) as AdminMetricsResponse;
    expect(body.start).toBe('2026-10-22');
    expect(body.end).toBe('2026-10-24');
    expect(body.daily.map((day) => day.date)).toEqual([
      '2026-10-22',
      '2026-10-23',
      '2026-10-24',
    ]);
    expect(body.totals).toEqual({
      platformFee: 0,
      missions: 0,
      newAccounts: 0,
      newDisputes: 0,
      previousPlatformFee: 0,
      activeAccounts: 0,
      openMissions: 0,
    });
  });

  it('renvoie les compteurs d’alertes pour un ADMIN', async () => {
    const app = construireApp();
    sessionUtilisateur('usr-admin-alerts', UserRole.ADMIN);

    const res = await requisition(app, CHEMIN_ALERTS);

    expect(res.status).toBe(200);
    const body = (await res.json()) as AdminAlertsResponse;
    expect(body).toEqual({
      pendingVerifications: 0,
      dueSplits: 0,
      openDisputes: 0,
      unhandledDisputes: 0,
    });
  });
});
