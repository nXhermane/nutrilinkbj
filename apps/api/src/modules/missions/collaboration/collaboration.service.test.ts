import { describe, it, beforeEach, expect, spyOn } from 'bun:test';

import { MissionStatus, MissionType } from '@nutrilink/database';
import { UserRole } from '@nutrilink/database/enums';

import { db } from '../../../lib/db';
import {
  BusinessRuleViolation,
  ConflictError,
  NotFoundError,
} from '../../../lib/errors';
import { buildUser } from '../../../test/builders';
import { isDatabaseAvailable } from '../../../test/db-availability';
import { cleanupTestDatabase } from '../../../test/db-cleanup';
import {
  buildMessage,
  buildMission,
  buildReview,
} from '../../../test/missions-builders';
import { buildNutritionistProfile } from '../../../test/profiles-builders';
import * as profilesInternal from '../../profiles/profiles.internal';
import {
  MISSION_AUDIT_ACTIONS,
  MISSION_RESOURCES_TYPE,
} from '../missions.audit';
import { MissionsAuditContext } from '../missions.types';
import { markMissionMessagesRead } from './collaboration.realtime.service';
import {
  listMissionMessages,
  postMissionMessage,
  rateMission,
} from './collaboration.service';

const joignable = await isDatabaseAvailable();
const describeDatabase = joignable ? describe : describe.skip;

const CONTEXT_ESSAI: MissionsAuditContext = {
  requestId: 'req-test',
  ipAddress: '203.0.113.20',
  userAgent: 'NutriLink-Test/1.0',
};

const FIXE = new Date(Date.UTC(2026, 10, 5, 10, 0, 0));
const T0 = FIXE.getTime();
const HEURE_MS = 60 * 60 * 1000;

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

const inst = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms);

async function nutritionnisteEquipe(overrides = {}) {
  const user = await buildUser({ role: UserRole.NUTRITIONIST });
  const profile = await buildNutritionistProfile({
    userId: user.id,
    ...overrides,
  });
  return { user, profile };
}

async function deuxParties() {
  const prescripteur = await nutritionnisteEquipe();
  const executant = await nutritionnisteEquipe();
  const mission = await buildMission({
    prescriberId: prescripteur.profile.id,
    executorId: executant.profile.id,
    status: MissionStatus.IN_PROGRESS,
  });
  return { prescripteur, executant, mission };
}

describeDatabase(
  'missions.service — messagerie fermée (intégration BDD)',
  () => {
    beforeEach(async () => {
      await cleanupTestDatabase();
    });

    it('le prescripteur dépose un message signé de son utilisateur', async () => {
      const { prescripteur, executant, mission } = await deuxParties();

      const message = await postMissionMessage(
        mission.id,
        { content: 'Merci de prévoir un suivi hebdomadaire.' },
        prescripteur.user.id,
        CONTEXT_ESSAI,
      );

      expect(message.missionId).toBe(mission.id);
      expect(message.senderId).toBe(prescripteur.user.id);
      expect(message.content).toBe('Merci de prévoir un suivi hebdomadaire.');
      expect(message.isRead).toBe(false);
      expect(message.readAt).toBeNull();

      const rangee = await db.orm.public.MissionMessage.where({
        id: message.id,
      }).first();
      expect(rangee?.senderId).toBe(prescripteur.user.id);

      const audit = await db.orm.public.AuditLog.where({
        action: MISSION_AUDIT_ACTIONS.MESSAGE_SENT,
        resourceId: message.id,
      }).first();
      const metadata = audit?.metadata as {
        missionId?: string;
        senderId?: string;
      };
      expect(audit?.resource).toBe(MISSION_RESOURCES_TYPE.MESSAGE);
      expect(metadata.missionId).toBe(mission.id);
      expect(metadata.senderId).toBe(prescripteur.user.id);

      const notification = await db.orm.public.Notification.where({
        recipientId: executant.user.id,
      }).first();
      expect(notification?.type).toBe('MISSION_MESSAGE_RECEIVED');
      expect(notification?.title).toBe('Nouveau message');
      expect(notification?.body).toBe(
        'Vous avez reçu un nouveau message dans une mission.',
      );
      expect(notification?.targetId).toBe(mission.id);
      expect(notification?.targetType).toBe('mission');
      expect(notification?.isRead).toBe(false);
      expect(notification?.deduplicationKey).toContain(message.id);
    });

    it('conserve le message si aucun utilisateur destinataire ne peut être résolu', async () => {
      const { prescripteur, executant, mission } = await deuxParties();
      const recipientLookup = spyOn(
        profilesInternal,
        'listUserIdsForNutritionistProfiles',
      ).mockResolvedValue([]);

      try {
        const message = await postMissionMessage(
          mission.id,
          { content: 'Message sans compte destinataire.' },
          prescripteur.user.id,
          CONTEXT_ESSAI,
        );

        expect(message.missionId).toBe(mission.id);
        expect(
          await db.orm.public.MissionMessage.where({ id: message.id }).first(),
        ).not.toBeNull();
        expect(
          await db.orm.public.AuditLog.where({
            action: MISSION_AUDIT_ACTIONS.MESSAGE_SENT,
            resourceId: message.id,
          }).first(),
        ).not.toBeNull();
        expect(
          await db.orm.public.Notification.where({
            recipientId: executant.user.id,
          }).first(),
        ).toBeNull();
      } finally {
        recipientLookup.mockRestore();
      }
    });

    it('refuse les messages sur une mission privée', async () => {
      const prescripteur = await nutritionnisteEquipe();
      const mission = await buildMission({
        prescriberId: prescripteur.profile.id,
        type: MissionType.PRIVATE,
      });

      const error = await expectError(
        postMissionMessage(
          mission.id,
          { content: 'Message interdit' },
          prescripteur.user.id,
          CONTEXT_ESSAI,
        ),
        BusinessRuleViolation,
      );

      expect(error.details?.rule).toBe(
        'MESSAGING_NOT_ALLOWED_FOR_PRIVATE_MISSION',
      );
      expect(
        await db.orm.public.MissionMessage.where({
          missionId: mission.id,
        }).first(),
      ).toBeNull();
    });

    it("refuse les messages d'une mission publique sans exécutant retenu", async () => {
      const prescripteur = await nutritionnisteEquipe();
      const mission = await buildMission({
        prescriberId: prescripteur.profile.id,
        type: MissionType.PUBLIC,
        executorId: null,
      });

      const error = await expectError(
        postMissionMessage(
          mission.id,
          { content: 'Message sans exécutant' },
          prescripteur.user.id,
          CONTEXT_ESSAI,
        ),
        BusinessRuleViolation,
      );

      expect(error.details?.rule).toBe(
        'MESSAGING_NOT_ALLOWED_WITHOUT_EXECUTOR',
      );
      expect(
        await db.orm.public.MissionMessage.where({
          missionId: mission.id,
        }).first(),
      ).toBeNull();
    });

    it("l'exécutant retenu écrit dans le même fil", async () => {
      const { executant, mission } = await deuxParties();

      const message = await postMissionMessage(
        mission.id,
        { content: 'Bien reçu, je prépare le plan.' },
        executant.user.id,
        CONTEXT_ESSAI,
      );
      expect(message.senderId).toBe(executant.user.id);
    });

    it('un tiers sans lien avec la mission ne peut ni écrire ni lire', async () => {
      const { mission } = await deuxParties();
      const tiers = await nutritionnisteEquipe();

      await expectError(
        postMissionMessage(
          mission.id,
          { content: 'coucou' },
          tiers.user.id,
          CONTEXT_ESSAI,
        ),
        NotFoundError,
      );
      await expectError(
        listMissionMessages(mission.id, {}, tiers.user.id),
        NotFoundError,
      );
    });

    it('une mission inexistante renvoie une 404 à l’écriture', async () => {
      const { prescripteur } = await deuxParties();
      await expectError(
        postMissionMessage(
          'mtn_absente',
          { content: 'coucou' },
          prescripteur.user.id,
          CONTEXT_ESSAI,
        ),
        NotFoundError,
      );
    });

    it('liste le fil par ordre décroissant, borné à la mission', async () => {
      const { prescripteur, mission } = await deuxParties();
      const autre = await buildMission({
        prescriberId: prescripteur.profile.id,
        executorId: prescripteur.profile.id,
      });
      const ancien = await buildMessage({
        missionId: mission.id,
        senderId: prescripteur.user.id,
        createdAt: inst(T0),
      });
      const recent = await buildMessage({
        missionId: mission.id,
        senderId: prescripteur.user.id,
        createdAt: inst(T0 + HEURE_MS),
      });
      await buildMessage({
        missionId: autre.id,
        senderId: prescripteur.user.id,
      });

      const page = await listMissionMessages(
        mission.id,
        {},
        prescripteur.user.id,
      );
      expect(page.messages).toHaveLength(2);
      expect(page.nextCursor).toBeNull();
      expect(page.messages.map((m) => m.id)).toEqual([recent.id, ancien.id]);
    });

    it('paginature le fil par curseur', async () => {
      const { prescripteur, mission } = await deuxParties();
      await Promise.all(
        [0, 1, 2].map((i) =>
          buildMessage({
            missionId: mission.id,
            senderId: prescripteur.user.id,
            createdAt: inst(T0 + i * HEURE_MS),
          }),
        ),
      );

      const une = await listMissionMessages(
        mission.id,
        { limit: 2 },
        prescripteur.user.id,
      );
      expect(une.messages).toHaveLength(2);
      expect(une.nextCursor).not.toBeNull();

      const suite = await listMissionMessages(
        mission.id,
        { limit: 2, cursor: une.nextCursor! },
        prescripteur.user.id,
      );
      expect(suite.messages).toHaveLength(1);
      expect(suite.nextCursor).toBeNull();

      const ids = new Set(
        [...une.messages, ...suite.messages].map((m) => m.id),
      );
      expect(ids.size).toBe(3);
    });

    it('marque comme lus seulement les messages reçus, et de façon idempotente', async () => {
      const { prescripteur, executant, mission } = await deuxParties();
      const received = await buildMessage({
        missionId: mission.id,
        senderId: prescripteur.user.id,
      });
      const sentByActor = await buildMessage({
        missionId: mission.id,
        senderId: executant.user.id,
      });

      const result = await markMissionMessagesRead(
        mission.id,
        executant.user.id,
        {
          now: () => FIXE,
        },
      );

      expect(result.messageIds).toEqual([received.id]);
      expect(result.readAt).toBe(inst(T0).toString());
      expect(
        (await db.orm.public.MissionMessage.where({ id: received.id }).first())
          ?.isRead,
      ).toBe(true);
      expect(
        (
          await db.orm.public.MissionMessage.where({
            id: sentByActor.id,
          }).first()
        )?.isRead,
      ).toBe(false);

      const repeated = await markMissionMessagesRead(
        mission.id,
        executant.user.id,
        { now: () => new Date(FIXE.getTime() + 60_000) },
      );
      expect(repeated).toEqual({ messageIds: [], readAt: null });
      expect(
        (
          await db.orm.public.MissionMessage.where({ id: received.id }).first()
        )?.readAt?.toString(),
      ).toBe(inst(T0).toString());

      const outsider = await nutritionnisteEquipe();
      await expectError(
        markMissionMessagesRead(mission.id, outsider.user.id, {
          now: () => FIXE,
        }),
        NotFoundError,
      );
    });
  },
);

async function missionNotable(
  statut: MissionStatus = MissionStatus.PLAN_VALIDATED,
) {
  const prescripteur = await nutritionnisteEquipe();
  const executant = await nutritionnisteEquipe();
  const mission = await buildMission({
    prescriberId: prescripteur.profile.id,
    executorId: executant.profile.id,
    type: MissionType.PUBLIC,
    status: statut,
  });
  return { prescripteur, executant, mission };
}

describeDatabase(
  'missions.service — notation de mission (intégration BDD)',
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

    it('le prescripteur évalue l’exécutant d’une mission publique validée', async () => {
      const { prescripteur, executant, mission } = await missionNotable();

      const review = await rateMission(
        mission.id,
        { ...noteComplete, comment: 'Excellent suivi.' },
        prescripteur.user.id,
        CONTEXT_ESSAI,
      );

      expect(review.missionId).toBe(mission.id);
      expect(review.prescriberId).toBe(prescripteur.profile.id);
      expect(review.executorId).toBe(executant.profile.id);
      expect(review.overallRating).toBe(5);
      expect(review.clarityRating).toBe(3);
      expect(review.deadlineRating).toBe(5);
      expect(review.comment).toBe('Excellent suivi.');
      expect(review.status).toBe('PUBLISHED');

      const rangee = await db.orm.public.Review.where({
        missionId: mission.id,
      }).first();
      expect(rangee?.budgetComplianceRating).toBe(4);

      const audit = await db.orm.public.AuditLog.where({
        action: MISSION_AUDIT_ACTIONS.RATED,
        resourceId: review.id,
      }).first();
      const metadata = audit?.metadata as {
        missionId?: string;
        executorId?: string;
        overallRating?: number;
      };
      expect(audit?.resource).toBe(MISSION_RESOURCES_TYPE.REVIEW);
      expect(metadata.missionId).toBe(mission.id);
      expect(metadata.executorId).toBe(executant.profile.id);
      expect(metadata.overallRating).toBe(5);
    });

    it('note une mission disponible en officine', async () => {
      const { prescripteur, mission } = await missionNotable(
        MissionStatus.AVAILABLE_IN_PHARMACY,
      );
      const review = await rateMission(
        mission.id,
        noteComplete,
        prescripteur.user.id,
        CONTEXT_ESSAI,
      );
      expect(review.missionId).toBe(mission.id);
      expect(review.comment).toBeNull();
    });

    it('note une mission retirée', async () => {
      const { prescripteur, mission } = await missionNotable(
        MissionStatus.PICKED_UP,
      );
      const review = await rateMission(
        mission.id,
        noteComplete,
        prescripteur.user.id,
        CONTEXT_ESSAI,
      );
      expect(review.missionId).toBe(mission.id);
    });

    it('refuse la notation d’une mission privée', async () => {
      const prescripteur = await nutritionnisteEquipe();
      const mission = await buildMission({
        prescriberId: prescripteur.profile.id,
        type: MissionType.PRIVATE,
        status: MissionStatus.IN_PROGRESS,
      });

      await expectError(
        rateMission(
          mission.id,
          noteComplete,
          prescripteur.user.id,
          CONTEXT_ESSAI,
        ),
        ConflictError,
      );
    });

    it('refuse la notation avant validation du plan', async () => {
      const { prescripteur, mission } = await missionNotable(
        MissionStatus.AWAITING_REPORT,
      );
      await expectError(
        rateMission(
          mission.id,
          noteComplete,
          prescripteur.user.id,
          CONTEXT_ESSAI,
        ),
        ConflictError,
      );
    });

    it('refuse une seconde évaluation — une seule note par mission', async () => {
      const { prescripteur, mission } = await missionNotable();
      await rateMission(
        mission.id,
        noteComplete,
        prescripteur.user.id,
        CONTEXT_ESSAI,
      );

      await expectError(
        rateMission(
          mission.id,
          noteComplete,
          prescripteur.user.id,
          CONTEXT_ESSAI,
        ),
        ConflictError,
      );
      const rangees = await db.orm.public.Review.where({
        missionId: mission.id,
      }).all();
      expect(rangees).toHaveLength(1);
    });

    it('respecte l’unicité face à une évaluation déjà posée', async () => {
      const { prescripteur, executant, mission } = await missionNotable();
      await buildReview({
        missionId: mission.id,
        prescriberId: prescripteur.profile.id,
        executorId: executant.profile.id,
      });

      await expectError(
        rateMission(
          mission.id,
          noteComplete,
          prescripteur.user.id,
          CONTEXT_ESSAI,
        ),
        ConflictError,
      );
    });

    it('l’exécutant comme le tiers reçoivent une 404, sans fuite', async () => {
      const { executant, mission } = await missionNotable();
      await expectError(
        rateMission(mission.id, noteComplete, executant.user.id, CONTEXT_ESSAI),
        NotFoundError,
      );
      const tiers = await nutritionnisteEquipe();
      await expectError(
        rateMission(mission.id, noteComplete, tiers.user.id, CONTEXT_ESSAI),
        NotFoundError,
      );
    });
  },
);
