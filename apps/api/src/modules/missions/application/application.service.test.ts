import { beforeEach, describe, expect, it } from 'bun:test';

import {
  ApplicationStatus,
  MissionStatus,
  MissionType,
  NotificationType,
  UserRole,
} from '@nutrilink/database';

import { db } from '../../../lib/db';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../../lib/errors';
import { FixedClock } from '../../../providers/clock/fixed.provider';
import { buildUser } from '../../../test/builders';
import { isDatabaseAvailable } from '../../../test/db-availability';
import { cleanupTestDatabase } from '../../../test/db-cleanup';
import {
  buildApplication,
  buildMission,
  buildReview,
} from '../../../test/missions-builders';
import { buildNutritionistProfile } from '../../../test/profiles-builders';
import {
  MISSION_AUDIT_ACTIONS,
  MISSION_RESOURCES_TYPE,
} from '../missions.audit';
import type { MissionsAuditContext } from '../missions.types';
import {
  applyToMission,
  listApplications,
  withdrawApplication,
} from './application.service';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const FIXE = new Date(Date.UTC(2026, 10, 5, 10, 0, 0));
const T0 = FIXE.getTime();
const HEURE_MS = 60 * 60 * 1000;
const inst = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms);

const CONTEXT_ESSAI: MissionsAuditContext = {
  requestId: 'req-test',
  ipAddress: '203.0.113.20',
  userAgent: 'NutriLink-Test/1.0',
};

const horloge = () => new FixedClock(FIXE);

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

/** Candidat éligible : vérifié, disponible, tarifé. */
async function candidatEquipe(overrides = {}) {
  const user = await buildUser({ role: UserRole.NUTRITIONIST });
  const profile = await buildNutritionistProfile({
    userId: user.id,
    isVerified: true,
    isAvailable: true,
    defaultFee: 6000,
    ...overrides,
  });
  return { user, profile };
}

async function missionOuverte(prescriberId: string) {
  return buildMission({
    prescriberId,
    applicationsDeadline: inst(T0 + 3 * HEURE_MS),
  });
}

describeDatabase(
  'application.service — applyToMission (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('dépose une candidature au tarif du profil et fige la note', async () => {
      const prescripteur = await candidatEquipe();
      const { user, profile } = await candidatEquipe();
      const mission = await missionOuverte(prescripteur.profile.id);

      const candidature = await applyToMission(
        mission.id,
        { coverNote: 'Disponible cette semaine' },
        user.id,
        CONTEXT_ESSAI,
        { clock: horloge() },
      );

      expect(candidature.missionId).toBe(mission.id);
      expect(candidature.nutritionistId).toBe(profile.id);
      expect(candidature.proposedPrice).toBe(6000);
      expect(candidature.ratingSnapshot).toBe(0);
      expect(candidature.status).toBe(ApplicationStatus.SUBMITTED);
      expect(candidature.coverNote).toBe('Disponible cette semaine');
      expect(candidature.decidedAt).toBeNull();

      const notification = await db.orm.public.Notification.where({
        recipientId: prescripteur.user.id,
        type: NotificationType.APPLICATION_RECEIVED,
      }).first();
      expect(notification?.targetId).toBe(mission.id);
      expect(notification?.targetType).toBe('mission');
      expect(notification?.deduplicationKey).toBe(
        `${NotificationType.APPLICATION_RECEIVED}:${candidature.id}:${prescripteur.user.id}`,
      );
    });

    it('reprend la moyenne des notes exécutées dans la capture figée', async () => {
      const prescripteur = await candidatEquipe();
      const { user, profile } = await candidatEquipe();
      const premiereMission = await missionOuverte(prescripteur.profile.id);
      const secondeMission = await missionOuverte(prescripteur.profile.id);
      await buildReview({
        missionId: premiereMission.id,
        prescriberId: prescripteur.profile.id,
        executorId: profile.id,
        overallRating: 4,
      });
      await buildReview({
        missionId: secondeMission.id,
        prescriberId: prescripteur.profile.id,
        executorId: profile.id,
        overallRating: 3,
      });

      const cible = await missionOuverte(prescripteur.profile.id);
      const candidature = await applyToMission(
        cible.id,
        {},
        user.id,
        CONTEXT_ESSAI,
        {
          clock: horloge(),
        },
      );

      expect(candidature.ratingSnapshot).toBe(3.5);
    });

    it('fait passer la mission OPEN à APPLICATIONS_RECEIVED', async () => {
      const prescripteur = await candidatEquipe();
      const { user } = await candidatEquipe();
      const mission = await missionOuverte(prescripteur.profile.id);

      await applyToMission(mission.id, {}, user.id, CONTEXT_ESSAI, {
        clock: horloge(),
      });

      const fraiche = await db.orm.public.Mission.where({
        id: mission.id,
      }).first();
      expect(fraiche?.status).toBe(MissionStatus.APPLICATIONS_RECEIVED);
    });

    it('laisse intacte une mission ayant déjà reçu des candidatures', async () => {
      const prescripteur = await candidatEquipe();
      const premier = await candidatEquipe();
      const second = await candidatEquipe();
      const mission = await missionOuverte(prescripteur.profile.id);

      await applyToMission(mission.id, {}, premier.user.id, CONTEXT_ESSAI, {
        clock: horloge(),
      });
      await applyToMission(mission.id, {}, second.user.id, CONTEXT_ESSAI, {
        clock: horloge(),
      });

      const fraiche = await db.orm.public.Mission.where({
        id: mission.id,
      }).first();
      expect(fraiche?.status).toBe(MissionStatus.APPLICATIONS_RECEIVED);
      const total = await db.orm.public.Application.where({
        missionId: mission.id,
      }).all();
      expect(total).toHaveLength(2);
    });

    it('journalise la candidature', async () => {
      const prescripteur = await candidatEquipe();
      const { user, profile } = await candidatEquipe();
      const mission = await missionOuverte(prescripteur.profile.id);

      const candidature = await applyToMission(
        mission.id,
        {},
        user.id,
        CONTEXT_ESSAI,
        { clock: horloge() },
      );

      const audit = await db.orm.public.AuditLog.where({
        action: MISSION_AUDIT_ACTIONS.APPLICATION_SUBMITTED,
        resourceId: candidature.id,
      }).first();
      expect(audit?.resource).toBe(MISSION_RESOURCES_TYPE.APPLICATION);
      expect(audit?.userId).toBe(user.id);
      const metadata = audit?.metadata as {
        missionId?: string;
        nutritionistId?: string;
        proposedPrice?: number;
      };
      expect(metadata.missionId).toBe(mission.id);
      expect(metadata.nutritionistId).toBe(profile.id);
      expect(metadata.proposedPrice).toBe(6000);
    });

    it('refuse un profil non vérifié', async () => {
      const prescripteur = await candidatEquipe();
      const { user } = await candidatEquipe({ isVerified: false });
      const mission = await missionOuverte(prescripteur.profile.id);

      await expectError(
        applyToMission(mission.id, {}, user.id, CONTEXT_ESSAI, {
          clock: horloge(),
        }),
        ForbiddenError,
      );
    });

    it('refuse un profil indisponible', async () => {
      const prescripteur = await candidatEquipe();
      const mission = await missionOuverte(prescripteur.profile.id);
      const indisponible = await candidatEquipe({ isAvailable: false });

      await expectError(
        applyToMission(mission.id, {}, indisponible.user.id, CONTEXT_ESSAI, {
          clock: horloge(),
        }),
        ForbiddenError,
      );

      const total = await db.orm.public.Application.where({
        missionId: mission.id,
      }).all();
      expect(total).toHaveLength(0);
    });

    it('refuse de candidater à sa propre mission', async () => {
      const { user, profile } = await candidatEquipe();
      const mission = await missionOuverte(profile.id);

      await expectError(
        applyToMission(mission.id, {}, user.id, CONTEXT_ESSAI, {
          clock: horloge(),
        }),
        ForbiddenError,
      );
    });

    it('404 pour une mission privée ou inexistante', async () => {
      const prescripteur = await candidatEquipe();
      const { user } = await candidatEquipe();
      const privee = await buildMission({
        prescriberId: prescripteur.profile.id,
        type: MissionType.PRIVATE,
      });

      await expectError(
        applyToMission(privee.id, {}, user.id, CONTEXT_ESSAI, {
          clock: horloge(),
        }),
        NotFoundError,
      );
      await expectError(
        applyToMission('mtn_inexistante', {}, user.id, CONTEXT_ESSAI, {
          clock: horloge(),
        }),
        NotFoundError,
      );
    });

    it('409 quand le délai de candidature est dépassé', async () => {
      const prescripteur = await candidatEquipe();
      const { user } = await candidatEquipe();
      const mission = await buildMission({
        prescriberId: prescripteur.profile.id,
        applicationsDeadline: inst(T0 - HEURE_MS),
      });

      await expectError(
        applyToMission(mission.id, {}, user.id, CONTEXT_ESSAI, {
          clock: horloge(),
        }),
        ConflictError,
      );
    });

    it('404 quand la mission a déjà un exécutant', async () => {
      const prescripteur = await candidatEquipe();
      const { user } = await candidatEquipe();
      const mission = await buildMission({
        prescriberId: prescripteur.profile.id,
        executorId: prescripteur.profile.id,
        status: MissionStatus.IN_PROGRESS,
        applicationsDeadline: inst(T0 + 3 * HEURE_MS),
      });

      await expectError(
        applyToMission(mission.id, {}, user.id, CONTEXT_ESSAI, {
          clock: horloge(),
        }),
        NotFoundError,
      );
    });

    it('409 pour une double candidature encore soumise', async () => {
      const prescripteur = await candidatEquipe();
      const { user } = await candidatEquipe();
      const mission = await missionOuverte(prescripteur.profile.id);

      await applyToMission(mission.id, {}, user.id, CONTEXT_ESSAI, {
        clock: horloge(),
      });
      await expectError(
        applyToMission(mission.id, {}, user.id, CONTEXT_ESSAI, {
          clock: horloge(),
        }),
        ConflictError,
      );

      const total = await db.orm.public.Application.where({
        missionId: mission.id,
      }).all();
      expect(total).toHaveLength(1);
    });

    it('relance une candidature retirée sur la même ligne', async () => {
      const prescripteur = await candidatEquipe();
      const { user, profile } = await candidatEquipe();
      const mission = await missionOuverte(prescripteur.profile.id);

      const premiere = await applyToMission(
        mission.id,
        {},
        user.id,
        CONTEXT_ESSAI,
        {
          clock: horloge(),
        },
      );
      await withdrawApplication(
        mission.id,
        premiere.id,
        user.id,
        CONTEXT_ESSAI,
        {
          clock: horloge(),
        },
      );
      const seconde = await applyToMission(
        mission.id,
        { coverNote: 'Je me répresente' },
        user.id,
        CONTEXT_ESSAI,
        { clock: horloge() },
      );

      expect(seconde.id).toBe(premiere.id);
      expect(seconde.status).toBe(ApplicationStatus.SUBMITTED);
      expect(seconde.coverNote).toBe('Je me répresente');
      expect(seconde.decidedAt).toBeNull();
      const total = await db.orm.public.Application.where({
        missionId: mission.id,
        nutritionistId: profile.id,
      }).all();
      expect(total).toHaveLength(1);
    });
  },
);

describeDatabase(
  'application.service — withdrawApplication (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('retire sa candidature soumise, horodate et journalise', async () => {
      const prescripteur = await candidatEquipe();
      const { user } = await candidatEquipe();
      const mission = await missionOuverte(prescripteur.profile.id);
      const candidature = await applyToMission(
        mission.id,
        {},
        user.id,
        CONTEXT_ESSAI,
        {
          clock: horloge(),
        },
      );

      const retiree = await withdrawApplication(
        mission.id,
        candidature.id,
        user.id,
        CONTEXT_ESSAI,
        { clock: horloge() },
      );

      expect(retiree.status).toBe(ApplicationStatus.WITHDRAWN);
      expect(retiree.decidedAt).toBe('2026-11-05T10:00:00Z');

      const audit = await db.orm.public.AuditLog.where({
        action: MISSION_AUDIT_ACTIONS.APPLICATION_WITHDRAWN,
        resourceId: candidature.id,
      }).first();
      expect(audit?.resource).toBe(MISSION_RESOURCES_TYPE.APPLICATION);
    });

    it('409 pour une candidature déjà traitée', async () => {
      const prescripteur = await candidatEquipe();
      const { user } = await candidatEquipe();
      const mission = await missionOuverte(prescripteur.profile.id);
      const candidature = await applyToMission(
        mission.id,
        {},
        user.id,
        CONTEXT_ESSAI,
        {
          clock: horloge(),
        },
      );

      await withdrawApplication(
        mission.id,
        candidature.id,
        user.id,
        CONTEXT_ESSAI,
        {
          clock: horloge(),
        },
      );

      await expectError(
        withdrawApplication(
          mission.id,
          candidature.id,
          user.id,
          CONTEXT_ESSAI,
          {
            clock: horloge(),
          },
        ),
        ConflictError,
      );
    });

    it('404 pour la candidature d’un autre', async () => {
      const prescripteur = await candidatEquipe();
      const candidat = await candidatEquipe();
      const curieux = await candidatEquipe();
      const mission = await missionOuverte(prescripteur.profile.id);
      const candidature = await buildApplication({
        missionId: mission.id,
        nutritionistId: candidat.profile.id,
      });

      await expectError(
        withdrawApplication(
          mission.id,
          candidature.id,
          curieux.user.id,
          CONTEXT_ESSAI,
          { clock: horloge() },
        ),
        NotFoundError,
      );
      const fraiche = await db.orm.public.Application.where({
        id: candidature.id,
      }).first();
      expect(fraiche?.status).toBe(ApplicationStatus.SUBMITTED);
    });
  },
);

describeDatabase(
  'application.service — listApplications (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('liste les candidatures au seul prescripteur de la mission', async () => {
      const prescripteur = await candidatEquipe();
      const premier = await candidatEquipe();
      const second = await candidatEquipe();
      const mission = await missionOuverte(prescripteur.profile.id);
      await buildApplication({
        missionId: mission.id,
        nutritionistId: premier.profile.id,
        proposedPrice: 5000,
        createdAt: inst(T0),
      });
      await buildApplication({
        missionId: mission.id,
        nutritionistId: second.profile.id,
        proposedPrice: 7000,
        createdAt: inst(T0 + HEURE_MS),
      });

      const page = await listApplications(mission.id, {}, prescripteur.user.id);
      expect(page.items).toHaveLength(2);
      expect(page.items[0]?.proposedPrice).toBe(7000);
      expect(new Set(page.items.map((i) => i.nutritionistId))).toEqual(
        new Set([premier.profile.id, second.profile.id]),
      );
      expect(page.nextCursor).toBeNull();
    });

    it('inclut le profil professionnel du candidat sans ses coordonnées', async () => {
      const prescripteur = await candidatEquipe();
      const candidatUser = await buildUser({
        role: UserRole.NUTRITIONIST,
        image: 'https://example.test/avatar.png',
      });
      const candidatProfile = await buildNutritionistProfile({
        userId: candidatUser.id,
        firstName: 'Nadia',
        lastName: 'Koné',
        biography: 'Spécialisée en nutrition sportive.',
        totalExecutedMissions: 12,
      });
      const mission = await missionOuverte(prescripteur.profile.id);
      await buildApplication({
        missionId: mission.id,
        nutritionistId: candidatProfile.id,
      });

      const page = await listApplications(mission.id, {}, prescripteur.user.id);

      expect(page.items[0]).toMatchObject({
        nutritionist: {
          firstName: 'Nadia',
          lastName: 'Koné',
          biography: 'Spécialisée en nutrition sportive.',
          totalExecutedMissions: 12,
          image: 'https://example.test/avatar.png',
        },
      });
      expect(JSON.stringify(page)).not.toContain('0140000000');
    });

    it('expose le nom professionnel mais pas les coordonnées des candidats', async () => {
      const prescripteur = await candidatEquipe();
      const candidat = await candidatEquipe();
      const mission = await missionOuverte(prescripteur.profile.id);
      await buildApplication({
        missionId: mission.id,
        nutritionistId: candidat.profile.id,
      });

      const page = await listApplications(mission.id, {}, prescripteur.user.id);
      const brut = JSON.stringify(page);
      expect(brut).toContain('Alice');
      expect(brut).toContain('Dupont');
      expect(brut).not.toContain('0140000000');
    });

    it('404 pour un candidat qui consulte la liste d’autrui', async () => {
      const prescripteur = await candidatEquipe();
      const candidat = await candidatEquipe();
      const mission = await missionOuverte(prescripteur.profile.id);
      await buildApplication({
        missionId: mission.id,
        nutritionistId: candidat.profile.id,
      });

      await expectError(
        listApplications(mission.id, {}, candidat.user.id),
        NotFoundError,
      );
    });

    it('paginature par curseur', async () => {
      const prescripteur = await candidatEquipe();
      const mission = await missionOuverte(prescripteur.profile.id);
      await Promise.all(
        ['Alpha', 'Bravo', 'Charlie'].map(async (professionalId) => {
          const candidat = await candidatEquipe({ professionalId });
          return buildApplication({
            missionId: mission.id,
            nutritionistId: candidat.profile.id,
            createdAt: inst(T0),
          });
        }),
      );

      const page1 = await listApplications(
        mission.id,
        { limit: 2 },
        prescripteur.user.id,
      );
      expect(page1.items).toHaveLength(2);
      expect(typeof page1.nextCursor).toBe('string');

      const page2 = await listApplications(
        mission.id,
        { limit: 2, cursor: page1.nextCursor as string },
        prescripteur.user.id,
      );
      expect(page2.items).toHaveLength(1);
      expect(page2.nextCursor).toBeNull();
    });
  },
);
