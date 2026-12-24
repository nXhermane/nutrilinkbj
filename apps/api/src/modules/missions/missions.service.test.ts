import { beforeEach, describe, expect, it } from 'bun:test';

import {
  ApplicationStatus,
  MissionStatus,
  MissionType,
  NotificationType,
  UserRole,
} from '@nutrilink/database';

import { db } from '../../lib/db';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../lib/errors';
import { FixedClock } from '../../providers/clock/fixed.provider';
import { buildUser } from '../../test/builders';
import { isDatabaseAvailable } from '../../test/db-availability';
import { cleanupTestDatabase } from '../../test/db-cleanup';
import {
  buildApplication,
  buildMission,
  buildReview,
} from '../../test/missions-builders';
import { buildPatient } from '../../test/patients-builders';
import { buildNutritionistProfile } from '../../test/profiles-builders';
import { buildReport } from '../../test/reports-builders';
import {
  MISSION_AUDIT_ACTIONS,
  MISSION_RESOURCES_TYPE,
} from './missions.audit';
import {
  cancelMission,
  createMission,
  getMission,
  listMyMissions,
  listPublicMissions,
  selectMissionExecutor,
  getStatusAfterAssignment,
  switchMissionToPrivate,
} from './missions.service';
import type {
  CreateMissionInput,
  MissionsAuditContext,
} from './missions.types';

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

async function nutritionnisteEquipe(overrides = {}) {
  const user = await buildUser({ role: UserRole.NUTRITIONIST });
  const profile = await buildNutritionistProfile({
    userId: user.id,
    ...overrides,
  });
  return { user, profile };
}

function socleInput(patientId: string): CreateMissionInput {
  return {
    patientId,
    type: MissionType.PUBLIC,
    submissionDeadline: new Date(T0 + 7 * 24 * HEURE_MS).toISOString(),
    pickupDate: new Date(T0 + 10 * 24 * HEURE_MS).toISOString(),
    pickupExpirationDate: new Date(T0 + 40 * 24 * HEURE_MS).toISOString(),
  };
}

describeDatabase('missions.service — createMission (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('une mission publique naît OPEN, sans exécutant ni tarif', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const patient = await buildPatient({ referringNutritionistId: profile.id });

    const mission = await createMission(
      socleInput(patient.id),
      user.id,
      CONTEXT_ESSAI,
      { clock: horloge() },
    );

    expect(mission.status).toBe(MissionStatus.OPEN);
    expect(mission.type).toBe(MissionType.PUBLIC);
    expect(mission.prescriberId).toBe(profile.id);
    expect(mission.executorId).toBeNull();
    expect(mission.fixedFee).toBeNull();
    expect(mission.patientId).toBe(patient.id);
  });

  it('façonne le défaut de délai de candidature à +5 h et les numéros côté serveur', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const patient = await buildPatient({ referringNutritionistId: profile.id });

    const mission = await createMission(
      socleInput(patient.id),
      user.id,
      CONTEXT_ESSAI,
      { clock: horloge() },
    );

    expect(mission.applicationsDeadline).toBe('2026-11-05T15:00:00Z');
    expect(mission.missionNumber).toMatch(/^MIS-2026-[2345789]{5}$/);
    expect(mission.withdrawalCode).toMatch(
      /^[2345789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/,
    );

    const rangee = await db.orm.public.Mission.where({
      id: mission.id,
    }).first();
    expect(mission.withdrawalCode).toEqual(rangee?.withdrawalCode ?? null);
  });

  it('respecte un délai de candidature explicite', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const patient = await buildPatient({ referringNutritionistId: profile.id });

    const mission = await createMission(
      {
        ...socleInput(patient.id),
        applicationsDeadline: new Date(T0 + 2 * HEURE_MS).toISOString(),
      },
      user.id,
      CONTEXT_ESSAI,
      { clock: horloge() },
    );

    expect(mission.applicationsDeadline).toBe('2026-11-05T12:00:00Z');
  });

  it('une mission privée naît AWAITING_REPORT, exécutée par son prescripteur', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const patient = await buildPatient({ referringNutritionistId: profile.id });

    const mission = await createMission(
      {
        ...socleInput(patient.id),
        type: MissionType.PRIVATE,
        fixedFee: 7500,
      },
      user.id,
      CONTEXT_ESSAI,
      { clock: horloge() },
    );

    expect(mission.status).toBe(MissionStatus.AWAITING_REPORT);
    expect(mission.executorId).toBe(profile.id);
    expect(mission.fixedFee).toBe(7500);
    expect(mission.applicationsDeadline).toBeNull();
  });

  it('exige un tarif à la création d’une mission privée', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const patient = await buildPatient({ referringNutritionistId: profile.id });

    await expectError(
      createMission(
        { ...socleInput(patient.id), type: MissionType.PRIVATE },
        user.id,
        CONTEXT_ESSAI,
        { clock: horloge() },
      ),
      ValidationError,
    );
  });

  it('404 pour le patient d’un autre praticien', async () => {
    const { user } = await nutritionnisteEquipe();
    const autre = await nutritionnisteEquipe();
    const patient = await buildPatient({
      referringNutritionistId: autre.profile.id,
    });

    await expectError(
      createMission(socleInput(patient.id), user.id, CONTEXT_ESSAI, {
        clock: horloge(),
      }),
      NotFoundError,
    );

    const missions = await db.orm.public.Mission.where({}).all();
    expect(missions).toHaveLength(0);
  });

  it('refuse un profil nutritionniste incomplet', async () => {
    const user = await buildUser({ role: UserRole.NUTRITIONIST });
    const { profile } = await nutritionnisteEquipe();
    const patient = await buildPatient({ referringNutritionistId: profile.id });

    await expectError(
      createMission(socleInput(patient.id), user.id, CONTEXT_ESSAI, {
        clock: horloge(),
      }),
      ForbiddenError,
    );
  });

  it('refuse un acteur hors rôle nutritionniste', async () => {
    const user = await buildUser({ role: UserRole.PHARMACY });
    const { profile } = await nutritionnisteEquipe();
    const patient = await buildPatient({ referringNutritionistId: profile.id });

    await expectError(
      createMission(socleInput(patient.id), user.id, CONTEXT_ESSAI, {
        clock: horloge(),
      }),
      ForbiddenError,
    );
  });

  it('journalise la création dans la transaction', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const patient = await buildPatient({ referringNutritionistId: profile.id });

    const mission = await createMission(
      socleInput(patient.id),
      user.id,
      CONTEXT_ESSAI,
      { clock: horloge() },
    );

    const audit = await db.orm.public.AuditLog.where({
      action: MISSION_AUDIT_ACTIONS.CREATED,
      resourceId: mission.id,
    }).first();
    expect(audit?.resource).toBe(MISSION_RESOURCES_TYPE.MISSION);
    expect(audit?.userId).toBe(user.id);
    expect((audit?.metadata as { missionNumber?: string })?.missionNumber).toBe(
      mission.missionNumber,
    );
  });
});

describeDatabase(
  'missions.service — listerMesMissions (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('mélange missions prescrites et exécutées, sans celles d’autrui', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const autre = await nutritionnisteEquipe();
      const patient = await buildPatient({
        referringNutritionistId: profile.id,
      });

      const prescrite = await buildMission({
        prescriberId: profile.id,
        patientId: patient.id,
      });
      const executee = await buildMission({
        prescriberId: autre.profile.id,
        executorId: profile.id,
        patientId: (
          await buildPatient({ referringNutritionistId: autre.profile.id })
        ).id,
        status: MissionStatus.IN_PROGRESS,
        type: MissionType.PRIVATE,
      });
      await buildMission({ prescriberId: autre.profile.id });

      const page = await listMyMissions({}, user.id);
      expect(new Set(page.missions.map((i) => i.id))).toEqual(
        new Set([prescrite.id, executee.id]),
      );
      expect(page.nextCursor).toBeNull();
    });

    it('filtre par statut', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      await buildMission({
        prescriberId: profile.id,
        status: MissionStatus.OPEN,
      });
      await buildMission({
        prescriberId: profile.id,
        status: MissionStatus.CANCELLED,
      });

      const annulees = await listMyMissions(
        { status: MissionStatus.CANCELLED },
        user.id,
      );
      expect(annulees.missions).toHaveLength(1);
      expect(annulees.missions[0]?.status).toBe(MissionStatus.CANCELLED);
    });

    it('filtre les missions par patient géré et met à jour le total', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const patient = await buildPatient({
        referringNutritionistId: profile.id,
      });
      const autreProfil = await nutritionnisteEquipe();
      const autrePatient = await buildPatient({
        referringNutritionistId: autreProfil.profile.id,
      });
      const missionPatient = await buildMission({
        prescriberId: profile.id,
        patientId: patient.id,
      });
      await buildMission({
        prescriberId: profile.id,
        patientId: autrePatient.id,
      });

      const result = await listMyMissions({ patientId: patient.id }, user.id);

      expect(result.missions.map((mission) => mission.id)).toEqual([
        missionPatient.id,
      ]);
      expect(result.pagination.total).toBe(1);
    });

    it('refuse le filtre patient si le patient n’est pas géré par le profil', async () => {
      const { user } = await nutritionnisteEquipe();
      const autreProfil = await nutritionnisteEquipe();
      const patient = await buildPatient({
        referringNutritionistId: autreProfil.profile.id,
      });

      await expectError(
        listMyMissions({ patientId: patient.id }, user.id),
        NotFoundError,
      );
    });

    it('anonymise les lignes où l’acteur est exécutant', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const autre = await nutritionnisteEquipe();
      await buildMission({
        prescriberId: autre.profile.id,
        executorId: profile.id,
        status: MissionStatus.IN_PROGRESS,
      });

      const page = await listMyMissions({}, user.id);
      expect(page.missions[0]?.patientId).toBeNull();
      expect(page.missions[0]?.withdrawalCode).toBeNull();
    });

    it('paginature par curseur sans doublon', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      await Promise.all(
        ['Alpha', 'Bravo', 'Charlie'].map((number) =>
          buildMission({
            prescriberId: profile.id,
            missionNumber: `MIS-TEST-${number}`,
            createdAt: inst(T0),
          }),
        ),
      );

      const page1 = await listMyMissions({ limit: 2 }, user.id);
      expect(page1.missions).toHaveLength(2);
      expect(typeof page1.nextCursor).toBe('string');

      const page2 = await listMyMissions(
        { limit: 2, cursor: page1.nextCursor as string },
        user.id,
      );
      expect(page2.missions).toHaveLength(1);
      expect(page2.nextCursor).toBeNull();

      const vus = new Set(
        [...page1.missions, ...page2.missions].map((i) => i.id),
      );
      expect(vus.size).toBe(3);
    });

    it('rejette un curseur invalide', async () => {
      const { user } = await nutritionnisteEquipe();

      await expectError(
        listMyMissions({ cursor: 'curseur-factice' }, user.id),
        ValidationError,
      );
    });
  },
);

describeDatabase(
  'missions.service — listerMissionsPubliques (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('ne montre que les missions publiques encore ouvertes, jamais les siennes', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const autre = await nutritionnisteEquipe();

      const ouverte = await buildMission({
        prescriberId: autre.profile.id,
        applicationsDeadline: inst(T0 + HEURE_MS),
      });
      await buildMission({
        prescriberId: autre.profile.id,
        applicationsDeadline: inst(T0 - HEURE_MS),
      });
      await buildMission({
        prescriberId: autre.profile.id,
        type: MissionType.PRIVATE,
      });
      await buildMission({
        prescriberId: autre.profile.id,
        status: MissionStatus.IN_PROGRESS,
        executorId: autre.profile.id,
      });
      await buildMission({
        prescriberId: autre.profile.id,
        status: MissionStatus.CANCELLED,
      });
      const sienne = await buildMission({
        prescriberId: profile.id,
        applicationsDeadline: inst(T0 + HEURE_MS),
      });

      const page = await listPublicMissions({}, user.id, { clock: horloge() });
      const ids = page.missions.map((i) => i.id);
      expect(ids).toEqual([ouverte.id]);
      expect(ids).not.toContain(sienne.id);
      expect(page.missions[0]?.patientId).toBeNull();
      expect(page.missions[0]?.withdrawalCode).toBeNull();
    });

    it('inclut les missions ayant déjà reçu des candidatures', async () => {
      const { user } = await nutritionnisteEquipe();
      const autre = await nutritionnisteEquipe();
      await buildMission({
        prescriberId: autre.profile.id,
        status: MissionStatus.APPLICATIONS_RECEIVED,
        applicationsDeadline: inst(T0 + HEURE_MS),
      });

      const page = await listPublicMissions({}, user.id, { clock: horloge() });
      expect(page.missions).toHaveLength(1);
      expect(page.missions[0]?.status).toBe(
        MissionStatus.APPLICATIONS_RECEIVED,
      );
    });

    it('indique les candidatures en cours du nutritionniste connecté', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const prescripteur = await nutritionnisteEquipe();
      const autreCandidat = await nutritionnisteEquipe();
      const candidate = await buildMission({
        prescriberId: prescripteur.profile.id,
        applicationsDeadline: inst(T0 + HEURE_MS),
      });
      const candidateParUnAutre = await buildMission({
        prescriberId: prescripteur.profile.id,
        applicationsDeadline: inst(T0 + HEURE_MS),
      });
      const retiree = await buildMission({
        prescriberId: prescripteur.profile.id,
        applicationsDeadline: inst(T0 + HEURE_MS),
      });

      await buildApplication({
        missionId: candidate.id,
        nutritionistId: profile.id,
      });
      await buildApplication({
        missionId: candidate.id,
        nutritionistId: autreCandidat.profile.id,
      });
      await buildApplication({
        missionId: candidateParUnAutre.id,
        nutritionistId: autreCandidat.profile.id,
      });
      await buildApplication({
        missionId: retiree.id,
        nutritionistId: profile.id,
        status: ApplicationStatus.WITHDRAWN,
      });

      const page = await listPublicMissions({}, user.id, { clock: horloge() });
      const missionById = new Map(
        page.missions.map((mission) => [mission.id, mission]),
      );

      expect(missionById.get(candidate.id)?.hasApplied).toBe(true);
      expect(missionById.get(candidateParUnAutre.id)?.hasApplied).toBe(false);
      expect(missionById.get(retiree.id)?.hasApplied).toBe(false);
      expect(
        page.missions.every((mission) => !('applications' in mission)),
      ).toBe(true);
    });
  },
);

describeDatabase('missions.service — getMission (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('rend toute la fiche au prescripteur', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const mission = await buildMission({ prescriberId: profile.id });

    const fiche = await getMission(mission.id, user.id);
    expect(fiche.id).toBe(mission.id);
    expect(fiche.patientId).toBe(mission.patientId);
    expect(fiche.withdrawalCode).toBe(mission.withdrawalCode);
    expect(fiche.review).toBeNull();
  });

  it('embarque la review existante dans la fiche du prescripteur', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const executant = await nutritionnisteEquipe();
    const mission = await buildMission({
      prescriberId: profile.id,
      executorId: executant.profile.id,
    });
    await buildReview({
      missionId: mission.id,
      prescriberId: profile.id,
      executorId: executant.profile.id,
      overallRating: 4,
      comment: 'Retour fictif de test.',
    });

    const fiche = await getMission(mission.id, user.id);

    expect(fiche.review).toMatchObject({
      missionId: mission.id,
      overallRating: 4,
      comment: 'Retour fictif de test.',
    });
  });

  it('vue exécutant : masque patient/code, garde le compte rendu', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const autre = await nutritionnisteEquipe();
    const patient = await buildPatient({
      referringNutritionistId: autre.profile.id,
    });
    const rapport = await buildReport({
      prescriberId: autre.profile.id,
      patientId: patient.id,
    });
    const mission = await buildMission({
      prescriberId: autre.profile.id,
      patientId: patient.id,
      reportId: rapport.id,
      executorId: profile.id,
      status: MissionStatus.IN_PROGRESS,
    });

    const fiche = await getMission(mission.id, user.id);
    expect(fiche.id).toBe(mission.id);
    expect(fiche.patientId).toBeNull();
    expect(fiche.reportId).toBe(rapport.id);
    expect(fiche.withdrawalCode).toBeNull();
    expect(fiche.review).toBeNull();
    expect(fiche.submissionDeadline).not.toBeNull();
  });

  it('404 pour un tiers — sans en révéler l’existence', async () => {
    const { user } = await nutritionnisteEquipe();
    const autre = await nutritionnisteEquipe();
    const mission = await buildMission({ prescriberId: autre.profile.id });

    await expectError(getMission(mission.id, user.id), NotFoundError);
    await expectError(getMission('mtn_inexistante', user.id), NotFoundError);
  });
});

describeDatabase('missions.service — cancelMission (intégration BDD)', () => {
  beforeEach(async () => {
    await cleanupTestDatabase();
  });

  it('annule une mission ouverte et journalise l’action', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const mission = await buildMission({
      prescriberId: profile.id,
      status: MissionStatus.APPLICATIONS_RECEIVED,
    });

    const annulee = await cancelMission(mission.id, user.id, CONTEXT_ESSAI, {
      clock: horloge(),
    });
    expect(annulee.status).toBe(MissionStatus.CANCELLED);

    const audit = await db.orm.public.AuditLog.where({
      action: MISSION_AUDIT_ACTIONS.CANCELLED,
      resourceId: mission.id,
    }).first();
    expect(audit?.resource).toBe(MISSION_RESOURCES_TYPE.MISSION);
    expect(
      (audit?.metadata as { previousStatus?: string })?.previousStatus,
    ).toBe(MissionStatus.APPLICATIONS_RECEIVED);

    const notification = await db.orm.public.Notification.where({
      recipientId: user.id,
      type: NotificationType.MISSION_CANCELLED,
    }).first();
    expect(notification?.targetId).toBe(mission.id);
    expect(notification?.targetType).toBe('mission');
    expect(notification?.deduplicationKey).toBe(
      `${NotificationType.MISSION_CANCELLED}:${mission.id}:${user.id}`,
    );
  });

  it('409 dès qu’un exécutant a été retenu', async () => {
    const { user, profile } = await nutritionnisteEquipe();
    const mission = await buildMission({
      prescriberId: profile.id,
      status: MissionStatus.AWAITING_REPORT,
      executorId: profile.id,
    });

    await expectError(
      cancelMission(mission.id, user.id, CONTEXT_ESSAI, { clock: horloge() }),
      ConflictError,
    );
    const fraiche = await db.orm.public.Mission.where({
      id: mission.id,
    }).first();
    expect(fraiche?.status).toBe(MissionStatus.AWAITING_REPORT);
  });

  it('404 pour la mission d’un autre', async () => {
    const { user } = await nutritionnisteEquipe();
    const autre = await nutritionnisteEquipe();
    const mission = await buildMission({ prescriberId: autre.profile.id });

    await expectError(
      cancelMission(mission.id, user.id, CONTEXT_ESSAI, { clock: horloge() }),
      NotFoundError,
    );
    const fraiche = await db.orm.public.Mission.where({
      id: mission.id,
    }).first();
    expect(fraiche?.status).toBe(MissionStatus.OPEN);
  });
});

describe('statutApresAttribution (pur)', () => {
  it('attend le compte rendu quand aucun n’est attaché', () => {
    expect(getStatusAfterAssignment({ reportId: null })).toBe(
      MissionStatus.AWAITING_REPORT,
    );
  });

  it('démarre dès que le compte rendu est déjà posé', () => {
    expect(getStatusAfterAssignment({ reportId: 'cr_1' })).toBe(
      MissionStatus.IN_PROGRESS,
    );
  });
});

async function candidatAvecCandidature(
  missionId: string,
  proposedPrice: number,
) {
  const { user, profile } = await nutritionnisteEquipe({
    isVerified: true,
    defaultFee: proposedPrice,
  });
  const application = await buildApplication({
    missionId,
    nutritionistId: profile.id,
    proposedPrice,
  });
  return { user, profile, application };
}

describeDatabase(
  'missions.service — selectMissionExecutor (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('retient le candidat, scelle le tarif et horodate l’attribution', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const mission = await buildMission({
        prescriberId: profile.id,
        applicationsDeadline: inst(T0 + HEURE_MS),
      });
      const autre = await buildMission({ prescriberId: profile.id });
      const retenu = await candidatAvecCandidature(mission.id, 6000);
      const ecarte = await candidatAvecCandidature(mission.id, 9000);

      const attribuee = await selectMissionExecutor(
        mission.id,
        { applicationId: retenu.application.id },
        user.id,
        CONTEXT_ESSAI,
        { clock: horloge() },
      );

      expect(attribuee.executorId).toBe(retenu.profile.id);
      expect(attribuee.fixedFee).toBe(6000);
      expect(attribuee.status).toBe(MissionStatus.AWAITING_REPORT);
      expect(attribuee.assignedAt).toBe('2026-11-05T10:00:00Z');

      const retenue = await db.orm.public.Application.where({
        id: retenu.application.id,
      }).first();
      expect(retenue?.status).toBe(ApplicationStatus.ACCEPTED);
      expect(retenue?.decidedAt?.toString()).toBe('2026-11-05T10:00:00Z');

      const rejetee = await db.orm.public.Application.where({
        id: ecarte.application.id,
      }).first();
      expect(rejetee?.status).toBe(ApplicationStatus.REJECTED);

      const notificationRetenue = await db.orm.public.Notification.where({
        recipientId: retenu.user.id,
        type: NotificationType.APPLICATION_ACCEPTED,
      }).first();
      expect(notificationRetenue?.targetId).toBe(mission.id);
      expect(notificationRetenue?.targetType).toBe('mission');
      expect(notificationRetenue?.deduplicationKey).toBe(
        `${NotificationType.APPLICATION_ACCEPTED}:${retenu.application.id}:${retenu.user.id}`,
      );

      const notificationRejetee = await db.orm.public.Notification.where({
        recipientId: ecarte.user.id,
        type: NotificationType.APPLICATION_REJECTED,
      }).first();
      expect(notificationRejetee?.targetId).toBe(mission.id);
      expect(notificationRejetee?.targetType).toBe('mission');
      expect(notificationRejetee?.deduplicationKey).toBe(
        `${NotificationType.APPLICATION_REJECTED}:${mission.id}:${ecarte.user.id}`,
      );

      const voisine = await db.orm.public.Application.where({
        missionId: autre.id,
      }).all();
      expect(voisine).toHaveLength(0);
    });

    it('journalise la sélection avec le nombre de candidatures refusées', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const mission = await buildMission({ prescriberId: profile.id });
      const retenu = await candidatAvecCandidature(mission.id, 5000);
      await candidatAvecCandidature(mission.id, 7000);
      await candidatAvecCandidature(mission.id, 8000);

      await selectMissionExecutor(
        mission.id,
        { applicationId: retenu.application.id },
        user.id,
        CONTEXT_ESSAI,
        { clock: horloge() },
      );

      const audit = await db.orm.public.AuditLog.where({
        action: MISSION_AUDIT_ACTIONS.EXECUTOR_SELECTED,
        resourceId: mission.id,
      }).first();
      const metadata = audit?.metadata as {
        applicationId?: string;
        executorId?: string;
        fixedFee?: number;
        rejectedApplications?: number;
      };
      expect(audit?.resource).toBe(MISSION_RESOURCES_TYPE.MISSION);
      expect(metadata.applicationId).toBe(retenu.application.id);
      expect(metadata.executorId).toBe(retenu.profile.id);
      expect(metadata.fixedFee).toBe(5000);
      expect(metadata.rejectedApplications).toBe(2);
    });

    it('refuse un acteur qui ne préside pas la mission', async () => {
      const prescripteur = await nutritionnisteEquipe();
      const mission = await buildMission({
        prescriberId: prescripteur.profile.id,
      });
      const candidat = await candidatAvecCandidature(mission.id, 6000);

      await expectError(
        selectMissionExecutor(
          mission.id,
          { applicationId: candidat.application.id },
          candidat.user.id,
          CONTEXT_ESSAI,
          { clock: horloge() },
        ),
        NotFoundError,
      );
    });

    it('404 pour une candidature d’une autre mission', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const mission = await buildMission({ prescriberId: profile.id });
      const etrangere = await buildMission({ prescriberId: profile.id });
      const candidat = await candidatAvecCandidature(etrangere.id, 6000);

      await expectError(
        selectMissionExecutor(
          mission.id,
          { applicationId: candidat.application.id },
          user.id,
          CONTEXT_ESSAI,
          { clock: horloge() },
        ),
        NotFoundError,
      );
    });

    it('409 quand la mission a déjà un exécutant', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const mission = await buildMission({
        prescriberId: profile.id,
        executorId: profile.id,
        status: MissionStatus.IN_PROGRESS,
      });
      const candidature = await buildApplication({ missionId: mission.id });

      await expectError(
        selectMissionExecutor(
          mission.id,
          { applicationId: candidature.id },
          user.id,
          CONTEXT_ESSAI,
          { clock: horloge() },
        ),
        ConflictError,
      );
    });

    it('409 pour une candidature déjà traitée', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const mission = await buildMission({ prescriberId: profile.id });
      const candidature = await buildApplication({
        missionId: mission.id,
        status: ApplicationStatus.WITHDRAWN,
      });

      await expectError(
        selectMissionExecutor(
          mission.id,
          { applicationId: candidature.id },
          user.id,
          CONTEXT_ESSAI,
          { clock: horloge() },
        ),
        ConflictError,
      );
      const fraiche = await db.orm.public.Mission.where({
        id: mission.id,
      }).first();
      expect(fraiche?.status).toBe(MissionStatus.OPEN);
    });
  },
);

describeDatabase(
  'missions.service — switchMissionToPrivate (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('auto-attribue la mission à son prescripteur et libère la place publique', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const mission = await buildMission({
        prescriberId: profile.id,
        applicationsDeadline: inst(T0 + HEURE_MS),
      });

      const privee = await switchMissionToPrivate(
        mission.id,
        { fixedFee: 4000 },
        user.id,
        CONTEXT_ESSAI,
        { clock: horloge() },
      );

      expect(privee.type).toBe(MissionType.PRIVATE);
      expect(privee.status).toBe(MissionStatus.AWAITING_REPORT);
      expect(privee.executorId).toBe(profile.id);
      expect(privee.fixedFee).toBe(4000);
      expect(privee.applicationsDeadline).toBeNull();
      expect(privee.assignedAt).toBe('2026-11-05T10:00:00Z');
    });

    it('accepte une bascule sans tarif : modifiable jusqu’à la remise', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const mission = await buildMission({ prescriberId: profile.id });

      const privee = await switchMissionToPrivate(
        mission.id,
        {},
        user.id,
        CONTEXT_ESSAI,
        { clock: horloge() },
      );
      expect(privee.fixedFee).toBeNull();
    });

    it('refuse les candidatures encore soumises', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const mission = await buildMission({ prescriberId: profile.id });
      const candidat = await candidatAvecCandidature(mission.id, 6000);

      await switchMissionToPrivate(mission.id, {}, user.id, CONTEXT_ESSAI, {
        clock: horloge(),
      });

      const fraiche = await db.orm.public.Application.where({
        id: candidat.application.id,
      }).first();
      expect(fraiche?.status).toBe(ApplicationStatus.REJECTED);

      const audit = await db.orm.public.AuditLog.where({
        action: MISSION_AUDIT_ACTIONS.SWITCHED_PRIVATE,
        resourceId: mission.id,
      }).first();
      expect(
        (audit?.metadata as { rejectedApplications?: number })
          ?.rejectedApplications,
      ).toBe(1);
    });

    it('409 pour une mission déjà privée ou déjà attribuée', async () => {
      const { user, profile } = await nutritionnisteEquipe();
      const privee = await buildMission({
        prescriberId: profile.id,
        type: MissionType.PRIVATE,
      });
      await expectError(
        switchMissionToPrivate(privee.id, {}, user.id, CONTEXT_ESSAI, {
          clock: horloge(),
        }),
        ConflictError,
      );

      const attribuee = await buildMission({
        prescriberId: profile.id,
        executorId: profile.id,
        status: MissionStatus.IN_PROGRESS,
      });
      await expectError(
        switchMissionToPrivate(attribuee.id, {}, user.id, CONTEXT_ESSAI, {
          clock: horloge(),
        }),
        ConflictError,
      );
    });

    it('404 pour la mission d’un autre', async () => {
      const prescripteur = await nutritionnisteEquipe();
      const curieux = await nutritionnisteEquipe();
      const mission = await buildMission({
        prescriberId: prescripteur.profile.id,
      });

      await expectError(
        switchMissionToPrivate(mission.id, {}, curieux.user.id, CONTEXT_ESSAI, {
          clock: horloge(),
        }),
        NotFoundError,
      );
      const fraiche = await db.orm.public.Mission.where({
        id: mission.id,
      }).first();
      expect(fraiche?.type).toBe(MissionType.PUBLIC);
    });
  },
);
