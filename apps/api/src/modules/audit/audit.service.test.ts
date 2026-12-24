import { beforeEach, describe, expect, it, mock } from 'bun:test';

import type { AuditLogRow } from '@nutrilink/database';

import { db } from '../../lib/db';
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import { listAuditLogs, logAudit } from './audit.service';
import type { AuditDbClient } from './audit.service';
import type { AuditContext, AuditEventBase } from './audit.types';

const databaseAvailable = await isDatabaseAvailable();
const describeDatabase = databaseAvailable ? describe : describe.skip;

describe('Audit Module - audit.service', () => {
  const mockCreateResult: AuditLogRow = {
    id: 'audit-cuid-123',
    userId: 'usr-1',
    action: 'TEST_ACTION',
    resource: 'TestResource',
    resourceId: 'res-456',
    ipAddress: '192.168.1.1',
    userAgent: 'NutriLink-Agent/1.0',
    metadata: { key: 'value' },
    timestamp: new Date() as unknown as AuditLogRow['timestamp'],
    user: null,
  };

  it('enregistre une entrée complète avec event et context', async () => {
    const createMock = mock((payload: unknown) =>
      Promise.resolve({ ...mockCreateResult, ...(payload as object) }),
    );

    const mockClient = {
      orm: {
        public: {
          AuditLog: {
            create: createMock,
          },
        },
      },
    } as unknown as AuditDbClient;

    const event: AuditEventBase = {
      action: 'PLAN_CREATED',
      resource: { type: 'MealPlan', id: 'plan-101' },
      metadata: { fee: 50 },
    };

    const context: AuditContext = {
      userId: 'usr-1',
      ipAddress: '10.0.0.1',
      userAgent: 'Mozilla/5.0',
    };

    const result = await logAudit(event, context, mockClient);

    expect(createMock).toHaveBeenCalledTimes(1);
    expect(createMock).toHaveBeenCalledWith({
      userId: 'usr-1',
      action: 'PLAN_CREATED',
      resource: 'MealPlan',
      resourceId: 'plan-101',
      ipAddress: '10.0.0.1',
      userAgent: 'Mozilla/5.0',
      metadata: { fee: 50 },
    });
    expect(result.id).toBe('audit-cuid-123');
    expect(result.action).toBe('PLAN_CREATED');
  });

  it('supporte le client optionnel (utilise db par défaut)', async () => {
    const createMock = mock((payload: unknown) =>
      Promise.resolve({ ...mockCreateResult, ...(payload as object) }),
    );

    const mockClient = {
      orm: {
        public: {
          AuditLog: {
            create: createMock,
          },
        },
      },
    } as unknown as AuditDbClient;

    const event: AuditEventBase = {
      action: 'MISSION_VALIDATED',
      resource: { type: 'Mission', id: 'mission-202' },
    };

    const context: AuditContext = {
      userId: null,
      ipAddress: '127.0.0.1',
    };

    const result = await logAudit(event, context, mockClient);

    expect(createMock).toHaveBeenCalledTimes(1);
    expect(createMock).toHaveBeenCalledWith({
      userId: null,
      action: 'MISSION_VALIDATED',
      resource: 'Mission',
      resourceId: 'mission-202',
      ipAddress: '127.0.0.1',
      userAgent: null,
      metadata: undefined,
    });
    expect(result.action).toBe('MISSION_VALIDATED');
  });

  it('gère correctement les champs optionnels (userId, userAgent, metadata)', async () => {
    const createMock = mock((payload: unknown) =>
      Promise.resolve({ ...mockCreateResult, ...(payload as object) }),
    );

    const mockClient = {
      orm: {
        public: {
          AuditLog: {
            create: createMock,
          },
        },
      },
    } as unknown as AuditDbClient;

    const event: AuditEventBase = {
      action: 'PATIENT_ACCESSED',
      resource: { type: 'Patient', id: 'pat-999' },
    };

    const context: AuditContext = {
      ipAddress: '172.16.0.1',
    };

    await logAudit(event, context, mockClient);

    expect(createMock).toHaveBeenCalledWith({
      userId: null,
      action: 'PATIENT_ACCESSED',
      resource: 'Patient',
      resourceId: 'pat-999',
      ipAddress: '172.16.0.1',
      userAgent: null,
      metadata: undefined,
    });
  });

  it('échoue avec TypeError si le client fourni est invalide (sans orm.public)', async () => {
    const invalidClient = {} as unknown as AuditDbClient;

    const event: AuditEventBase = {
      action: 'TEST',
      resource: { type: 'Test', id: '1' },
    };

    const context: AuditContext = {
      ipAddress: '127.0.0.1',
    };

    await expect(logAudit(event, context, invalidClient)).rejects.toThrow(
      TypeError,
    );
  });
});

async function createAuditLog(input: {
  id?: string;
  userId?: string | null;
  action: string;
  resource: string;
  resourceId: string;
  ipAddress?: string;
  timestamp?: Temporal.Instant;
}) {
  return db.orm.public.AuditLog.create({
    ...(input.id ? { id: input.id } : {}),
    userId: input.userId ?? null,
    action: input.action,
    resource: input.resource,
    resourceId: input.resourceId,
    ipAddress: input.ipAddress ?? '203.0.113.10',
    userAgent: 'test-agent',
    metadata: { fictitious: true },
    ...(input.timestamp ? { timestamp: input.timestamp } : {}),
  });
}

describeDatabase('Audit Module - listAuditLogs (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('recherche sans casse dans action, ressource, identifiants, auteur et adresse IP', async () => {
    const author = await buildUser();
    await createAuditLog({
      id: 'audit-resource',
      userId: author.id,
      action: 'PATIENT_UPDATED',
      resource: 'ClinicalRecord',
      resourceId: 'patient-001',
    });
    await createAuditLog({
      id: 'audit-resource-id',
      action: 'RESOURCE_CHANGED',
      resource: 'Account',
      resourceId: 'patient-002',
    });
    await createAuditLog({
      id: 'audit-action-prefix',
      action: 'PATIENT_UPDATED_EXTRA',
      resource: 'Patient',
      resourceId: 'patient-003',
      ipAddress: '198.51.100.42',
    });
    await createAuditLog({
      id: 'audit-action-only',
      action: 'INVOICE_RECONCILED',
      resource: 'Invoice',
      resourceId: 'invoice-001',
    });

    const byResource = await listAuditLogs({ search: 'cLiNiCaLrEcOrD' });
    const byResourceId = await listAuditLogs({ search: 'PATIENT-002' });
    const byAuthorId = await listAuditLogs({ search: author.id });
    const byAction = await listAuditLogs({ search: 'reconciled' });
    const byIpAddress = await listAuditLogs({ search: '198.51.100.42' });

    expect(byResource.auditLogs.map((entry) => entry.id)).toEqual([
      'audit-resource',
    ]);
    expect(byResourceId.auditLogs.map((entry) => entry.id)).toEqual([
      'audit-resource-id',
    ]);
    expect(byAuthorId.auditLogs.map((entry) => entry.id)).toEqual([
      'audit-resource',
    ]);
    expect(byAction.auditLogs.map((entry) => entry.id)).toEqual([
      'audit-action-only',
    ]);
    expect(byIpAddress.auditLogs.map((entry) => entry.id)).toEqual([
      'audit-action-prefix',
    ]);
  });

  it('ordonne les horodatages identiques par identifiant décroissant et reprend après le curseur', async () => {
    const timestamp = Temporal.Instant.from('2026-11-30T12:00:00Z');
    for (const id of ['audit-a', 'audit-b', 'audit-c']) {
      // eslint-disable-next-line no-await-in-loop
      await createAuditLog({
        id,
        action: 'TEST_ACTION',
        resource: 'TestResource',
        resourceId: id,
        timestamp,
      });
    }

    const firstPage = await listAuditLogs({ limit: 2 });
    const secondPage = await listAuditLogs({
      limit: 2,
      cursor: firstPage.nextCursor ?? undefined,
    });

    expect(firstPage.auditLogs.map((entry) => entry.id)).toEqual([
      'audit-c',
      'audit-b',
    ]);
    expect(firstPage.nextCursor).not.toBeNull();
    expect(firstPage.pagination).toEqual({ limit: 2, total: 3 });
    expect(secondPage.auditLogs.map((entry) => entry.id)).toEqual(['audit-a']);
    expect(secondPage.nextCursor).toBeNull();
  });

  it('renvoie uniquement les champs du tableau et un auteur nul pour un événement système', async () => {
    await createAuditLog({
      id: 'audit-system',
      action: 'SYSTEM_TASK',
      resource: 'Job',
      resourceId: 'job-001',
    });

    const result = await listAuditLogs({});

    expect(result.auditLogs[0]).toEqual({
      id: 'audit-system',
      timestamp: expect.any(String),
      action: 'SYSTEM_TASK',
      resource: 'Job',
      resourceId: 'job-001',
      author: null,
      ipAddress: '203.0.113.10',
    });
  });

  it('renvoie un total filtré et une page vide sans curseur lorsqu’aucune entrée ne correspond', async () => {
    await createAuditLog({
      action: 'USER_UPDATED',
      resource: 'User',
      resourceId: 'user-001',
    });

    const noMatches = await listAuditLogs({ search: 'USER_DELETED' });
    const filtered = await listAuditLogs({ search: 'USER_UPDATED' });

    expect(noMatches).toEqual({
      auditLogs: [],
      nextCursor: null,
      pagination: { limit: 20, total: 0 },
    });
    expect(filtered.pagination.total).toBe(1);
  });
});
