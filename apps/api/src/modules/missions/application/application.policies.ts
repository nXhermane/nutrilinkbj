import {
  ApplicationStatus,
  MissionStatus,
  type ApplicationRow,
  type MissionRow,
} from '@nutrilink/database';

export interface CandidatureProfile {
  isVerified: boolean;
  isAvailable: boolean;
  defaultFee: number | null;
}

/** Candidater exige un profil vérifié, disponible et tarifé. */
export function canApplyWithProfile(profile: CandidatureProfile): boolean {
  return (
    profile.isVerified && profile.isAvailable && profile.defaultFee !== null
  );
}

/** On ne retire que sa propre candidature encore soumise. */
export function canWithdrawApplication(
  application: Pick<ApplicationRow, 'nutritionistId' | 'status'>,
  actorProfileId: string,
): boolean {
  return (
    application.nutritionistId === actorProfileId &&
    application.status === ApplicationStatus.SUBMITTED
  );
}

/** Une candidature encore soumise est la seule sélectionnable ou retirable. */
export function canBeSelected(
  application: Pick<ApplicationRow, 'status'>,
): boolean {
  return application.status === ApplicationStatus.SUBMITTED;
}

/** La liste des candidatures est réservée au prescripteur de la mission. */
export function canListApplications(
  mission: Pick<MissionRow, 'prescriberId'>,
  actorProfileId: string,
): boolean {
  return mission.prescriberId === actorProfileId;
}

/** Une candidature sur une mission encore `OPEN` la marque `APPLICATIONS_RECEIVED`. */
export function shouldMarkApplicationsReceived(
  mission: Pick<MissionRow, 'status'>,
): boolean {
  return mission.status === MissionStatus.OPEN;
}
