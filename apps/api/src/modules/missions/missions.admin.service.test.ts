import { beforeEach, describe, expect, it } from 'bun:test';

import { MissionStatus, MissionType } from '@nutrilink/database';

import { NotFoundError, ValidationError } from '../../lib/errors';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import { buildMission } from '../../test/missions-builders';
import { getAdminMission, listAdminMissions } from './missions.admin.service';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const CLES_ENVELOPPE = ['missions', 'nextCursor', 'pagination'];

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

describeDatabase('missions.admin.service (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('liste toutes les missions, triées par createdAt décroissant, vue complète', async () => {
    const ancienne = await buildMission({
      createdAt: Temporal.Instant.from('2026-11-19T10:00:00Z'),
    });
    const recente = await buildMission({
      createdAt: Temporal.Instant.from('2026-11-20T10:00:00Z'),
    });

    const response = await listAdminMissions({});

    expect(Object.keys(response).toSorted()).toStrictEqual(CLES_ENVELOPPE);
    expect(response.pagination).toStrictEqual({ limit: 20, total: 2 });
    expect(response.nextCursor).toBeNull();
    expect(response.missions.map((m) => m.id)).toStrictEqual([
      recente.id,
      ancienne.id,
    ]);
    // Vue complète : aucun champ masqué, y compris patientId et withdrawalCode.
    expect(response.missions[0].patientId).toBe(recente.patientId);
    expect(response.missions[0].withdrawalCode).toBe(recente.withdrawalCode);
  });

  it('filtre par status et par type, total cohérent avec le filtre', async () => {
    const cible = await buildMission({
      type: MissionType.PRIVATE,
      status: MissionStatus.AWAITING_REPORT,
    });
    await buildMission({
      type: MissionType.PUBLIC,
      status: MissionStatus.OPEN,
    });

    const parStatut = await listAdminMissions({
      status: MissionStatus.AWAITING_REPORT,
    });
    expect(parStatut.missions.map((m) => m.id)).toStrictEqual([cible.id]);
    expect(parStatut.pagination.total).toBe(1);

    const parType = await listAdminMissions({ type: MissionType.PRIVATE });
    expect(parType.missions.map((m) => m.id)).toStrictEqual([cible.id]);
    expect(parType.pagination.total).toBe(1);

    const combine = await listAdminMissions({
      type: MissionType.PRIVATE,
      status: MissionStatus.OPEN,
    });
    expect(combine.missions).toHaveLength(0);
    expect(combine.pagination.total).toBe(0);
  });

  it('search sur missionNumber, insensible à la casse', async () => {
    const cible = await buildMission({ missionNumber: 'MIS-ADMIN-UNIQUE' });
    await buildMission({ missionNumber: 'MIS-AUTRE-0001' });

    const response = await listAdminMissions({ search: 'admin-unique' });

    expect(response.missions.map((m) => m.id)).toStrictEqual([cible.id]);
    expect(response.pagination).toStrictEqual({ limit: 20, total: 1 });
  });

  it('pagination curseur : fenêtres disjointes et nextCursor terminal null', async () => {
    const base = Date.parse('2026-11-20T10:00:00Z');
    await Promise.all(
      [0, 1, 2].map((index) =>
        buildMission({
          createdAt: Temporal.Instant.fromEpochMilliseconds(
            base + index * 1000,
          ),
        }),
      ),
    );

    const premier = await listAdminMissions({ limit: 2 });
    expect(premier.missions).toHaveLength(2);
    expect(premier.pagination).toStrictEqual({ limit: 2, total: 3 });
    expect(typeof premier.nextCursor).toBe('string');

    const second = await listAdminMissions({
      limit: 2,
      cursor: premier.nextCursor as string,
    });
    expect(second.missions).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    const idsPremier = premier.missions.map((m) => m.id);
    expect(idsPremier).not.toContain(second.missions[0].id);
  });

  it('curseur malformé ⇒ ValidationError', async () => {
    await expectError(listAdminMissions({ cursor: '!!!' }), ValidationError);
  });

  it('détail admin : mission existante ⇒ vue complète', async () => {
    const mission = await buildMission();

    const response = await getAdminMission(mission.id);

    expect(response.id).toBe(mission.id);
    expect(response.patientId).toBe(mission.patientId);
    expect(response.withdrawalCode).toBe(mission.withdrawalCode);
    expect(response.reportId).toBe(mission.reportId);
  });

  it('détail admin : mission inexistante ⇒ NotFoundError', async () => {
    await expectError(getAdminMission('mtn_inexistante'), NotFoundError);
  });
});
