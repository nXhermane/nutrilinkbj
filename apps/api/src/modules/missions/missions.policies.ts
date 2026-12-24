import {
  MissionStatus,
  MissionType,
  type MissionRow,
} from '@nutrilink/database';

import { isBefore } from '../../utils/clock-instant';
import { MissionView } from './missions.types';

/** Une mission ne se prescrit qu'avec un profil nutritionniste complet. */
export function canPrescribeMission(
  actorProfileId: string | null,
): actorProfileId is string {
  return actorProfileId !== null;
}

/** Le prescripteur est le seul acteur de sa mission. */
export function isMissionPrescriber(
  mission: Pick<MissionRow, 'prescriberId'>,
  actorProfileId: string,
): boolean {
  return mission.prescriberId === actorProfileId;
}

/** Annulation permise tant qu'aucun exécutant n'a été retenu. */
export function canCancelMission(
  mission: Pick<MissionRow, 'prescriberId' | 'status'>,
  actorProfileId: string,
): boolean {
  return (
    isMissionPrescriber(mission, actorProfileId) &&
    (mission.status === MissionStatus.OPEN ||
      mission.status === MissionStatus.APPLICATIONS_RECEIVED)
  );
}

/** Le donneur d'ordre voit la mission entière, patient compris. */
export function canViewAsPrescriber(
  mission: Pick<MissionRow, 'prescriberId'>,
  actorProfileId: string,
): boolean {
  return isMissionPrescriber(mission, actorProfileId);
}

/** L'exécutant retenu voit une projection fermée, sans donnée patient. */
export function canViewAsExecutor(
  mission: Pick<MissionRow, 'executorId'>,
  actorProfileId: string,
): boolean {
  return mission.executorId === actorProfileId;
}

/** Une mission est visible par son acteur légitime (prescripteur ou exécutant). */
export function canViewMission(
  mission: Pick<MissionRow, 'prescriberId' | 'executorId'>,
  actorProfileId: string,
): boolean {
  return (
    canViewAsPrescriber(mission, actorProfileId) ||
    canViewAsExecutor(mission, actorProfileId)
  );
}

/** Quelle projection appliquer à la lecture d'une mission. */
export function missionViewFor(
  mission: Pick<MissionRow, 'prescriberId'>,
  actorProfileId: string,
): MissionView {
  return canViewAsPrescriber(mission, actorProfileId)
    ? 'prescriber'
    : 'executor';
}

/** Statuts qu'une mission publique peut occuper avant l'attribution. */
export function isAwaitingExecutor(
  mission: Pick<MissionRow, 'status'>,
): boolean {
  return (
    mission.status === MissionStatus.OPEN ||
    mission.status === MissionStatus.APPLICATIONS_RECEIVED
  );
}

/** La sélection d'un exécutant se joue avant toute attribution. */
export function canSelectExecutor(
  mission: Pick<MissionRow, 'prescriberId' | 'status'>,
  actorProfileId: string,
): boolean {
  return (
    isMissionPrescriber(mission, actorProfileId) && isAwaitingExecutor(mission)
  );
}

/** Bascule en privée : mission publique encore en attente de candidature. */
export function canSwitchToPrivate(
  mission: Pick<MissionRow, 'prescriberId' | 'status' | 'type'>,
  actorProfileId: string,
): boolean {
  return (
    mission.type === MissionType.PUBLIC &&
    canSelectExecutor(mission, actorProfileId)
  );
}

/** Publique, non attribuée, dans le délai de candidature et non présidée par l'acteur. */
export function isCandidatable(
  mission: Pick<
    MissionRow,
    'type' | 'status' | 'applicationsDeadline' | 'prescriberId'
  >,
  actorProfileId: string,
  now: Temporal.Instant,
): boolean {
  if (mission.type !== MissionType.PUBLIC) return false;
  if (!isAwaitingExecutor(mission)) return false;
  if (mission.prescriberId === actorProfileId) return false;
  if (mission.applicationsDeadline === null) return false;
  return Temporal.Instant.compare(mission.applicationsDeadline, now) > 0;
}

const MISSION_RATABLE_STATUSES: ReadonlySet<MissionStatus> = new Set([
  MissionStatus.PLAN_VALIDATED,
  MissionStatus.AVAILABLE_IN_PHARMACY,
  MissionStatus.PICKED_UP,
]);

/** Statuts où une mission peut encore recevoir un compte rendu. */
const MISSION_REPORT_ATTACHABLE_STATUSES: ReadonlySet<MissionStatus> = new Set([
  MissionStatus.OPEN,
  MissionStatus.APPLICATIONS_RECEIVED,
  MissionStatus.AWAITING_REPORT,
]);

/**
 * Un compte rendu ne s'attache qu'à une mission dont l'auteur est le
 * prescripteur, et seulement avant le démarrage effectif (`IN_PROGRESS`).
 */
export function canAttachReport(
  mission: Pick<MissionRow, 'prescriberId' | 'status'>,
  actorProfileId: string,
): boolean {
  return (
    isMissionPrescriber(mission, actorProfileId) &&
    MISSION_REPORT_ATTACHABLE_STATUSES.has(mission.status)
  );
}

/** Mission publique, dotée d'un exécutant et dont le plan est validé : on peut le noter. */
export function isMissionRatable(
  mission: Pick<MissionRow, 'type' | 'executorId' | 'status'>,
): boolean {
  return (
    mission.type === MissionType.PUBLIC &&
    mission.executorId !== null &&
    MISSION_RATABLE_STATUSES.has(mission.status)
  );
}

export function checkMissionDateCoherencies(
  missionDates: {
    submissionDeadline: Temporal.Instant;
    pickupDate: Temporal.Instant;
    pickupExpirationDate: Temporal.Instant;
    applicationsDeadline: Temporal.Instant | null;
  },
  now: Temporal.Instant,
): boolean {
  const {
    applicationsDeadline,
    submissionDeadline,
    pickupDate,
    pickupExpirationDate,
  } = missionDates;

  const timeline = [
    now,
    ...(applicationsDeadline ? [applicationsDeadline] : []),
    submissionDeadline,
    pickupDate,
    pickupExpirationDate,
  ];

  for (let i = 0; i < timeline.length - 1; i++) {
    if (!isBefore(timeline[i], timeline[i + 1])) {
      return false;
    }
  }

  return true;
}

/** La messagerie est réservée aux missions publiques avec un exécutant retenu. */
export function canPostMessageInMission(
  mission: Pick<MissionRow, 'type' | 'executorId'>,
) {
  return mission.type === MissionType.PUBLIC && mission.executorId !== null;
}
