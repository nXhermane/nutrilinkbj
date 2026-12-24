import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';

import { UserRole } from '@nutrilink/database';
import { Elysia } from 'elysia';

import { API_VERSION_PREFIX } from '../../lib/api-version';
import { auth } from '../../lib/auth';
import {
  errorPlugin,
  type ErrorResponseBody,
} from '../../plugins/error.plugin';
import { securityPlugin } from '../../plugins/security.plugin';
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import { adminAuditModule } from './audit.routes';
import { logAudit } from './audit.service';
import type { ListAuditLogsResponse } from './audit.types';

const databaseAvailable = await isDatabaseAvailable();
const describeDatabase = databaseAvailable ? describe : describe.skip;
const AUDIT_PATH = `${API_VERSION_PREFIX}/admin/audit`;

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
      id: 'sess-audit-test',
      userId: id,
      token: 'session-audit-test-factice',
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
  return new Elysia({ prefix: API_VERSION_PREFIX })
    .use(errorPlugin)
    .use(securityPlugin)
    .use(adminAuditModule);
}

type App = ReturnType<typeof construireApp>;

function requete(app: App, path: string): Promise<Response> {
  return app.handle(new Request(`http://localhost${path}`));
}

describe('audit.routes — contrôle d’accès et validation', () => {
  it('refuse une session absente', async () => {
    sessionAbsente();

    const res = await requete(construireApp(), AUDIT_PATH);

    expect(res.status).toBe(401);
    expect((await res.json()) as ErrorResponseBody).toMatchObject({
      error: { code: 'UNAUTHORIZED' },
    });
  });

  it('refuse un rôle non administrateur', async () => {
    sessionUtilisateur('usr-audit-nutri', UserRole.NUTRITIONIST);

    const res = await requete(construireApp(), AUDIT_PATH);

    expect(res.status).toBe(403);
    expect((await res.json()) as ErrorResponseBody).toMatchObject({
      error: { code: 'FORBIDDEN' },
    });
  });

  it('valide les bornes des paramètres et le format du curseur', async () => {
    sessionUtilisateur('usr-audit-admin-validation', UserRole.ADMIN);
    const queries = [
      'limit=0',
      'limit=51',
      'limit=abc',
      'search=',
      `search=${'a'.repeat(101)}`,
      'cursor=invalid',
    ];

    for (const query of queries) {
      // eslint-disable-next-line no-await-in-loop
      const res = await requete(construireApp(), `${AUDIT_PATH}?${query}`);

      expect(res.status).toBe(422);
      // eslint-disable-next-line no-await-in-loop
      expect((await res.json()) as ErrorResponseBody).toMatchObject({
        error: { code: 'VALIDATION_ERROR' },
      });
    }
  });
});

describeDatabase('audit.routes — réponse administrateur', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('renvoie les champs de liste filtrés sans metadata ni userAgent', async () => {
    const admin = await buildUser({ role: UserRole.ADMIN });
    sessionUtilisateur(admin.id, UserRole.ADMIN);
    await logAudit(
      {
        action: 'PATIENT_ACCESSED',
        resource: { type: 'Patient', id: 'patient-fictif-001' },
        metadata: { fictitiousDetail: 'must-not-be-returned' },
      },
      {
        userId: admin.id,
        ipAddress: '203.0.113.20',
        userAgent: 'fictitious-test-agent',
      },
    );

    const res = await requete(
      construireApp(),
      `${AUDIT_PATH}?search=patient&limit=1`,
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as ListAuditLogsResponse;
    expect(body).toEqual({
      auditLogs: [
        {
          id: expect.any(String),
          timestamp: expect.any(String),
          action: 'PATIENT_ACCESSED',
          resource: 'Patient',
          resourceId: 'patient-fictif-001',
          author: { id: admin.id, email: admin.email },
          ipAddress: '203.0.113.20',
        },
      ],
      nextCursor: null,
      pagination: { limit: 1, total: 1 },
    });
    expect(JSON.stringify(body)).not.toContain('must-not-be-returned');
    expect(JSON.stringify(body)).not.toContain('fictitious-test-agent');
  });
});
