import type {
  MealPlanRow,
  MealPlanVersionRow,
  MissionRow,
} from '@nutrilink/database';
import {
  MissionStatus,
  MissionType,
  PlanStatus,
  PlanVersionStatus,
  UserRole,
} from '@nutrilink/database/enums';

/**
 * Prédicat : l'acteur peut-il déposer un plan alimentaire pour la mission ?
 * - En mission publique : l'acteur doit être l'exécutant sélectionné
 * - En mission privée : l'acteur doit être le prescripteur auto-attribué
 * - La mission doit être au statut IN_PROGRESS
 */
export function canUploadMealPlan(
  mission: Pick<MissionRow, 'type' | 'status' | 'prescriberId' | 'executorId'>,
  actorProfileId: string,
): boolean {
  if (mission.status !== MissionStatus.IN_PROGRESS) {
    return false;
  }

  if (mission.type === MissionType.PUBLIC) {
    return mission.executorId === actorProfileId;
  }

  if (mission.type === MissionType.PRIVATE) {
    return mission.prescriberId === actorProfileId;
  }

  return false;
}

/**
 * Prédicat : le prescripteur peut-il valider le plan alimentaire ?
 * - Réservé au prescripteur d'une mission publique
 * - La mission doit être PLAN_SUBMITTED
 * - Le plan ne doit pas être révoqué
 */
export function canValidateMealPlan(
  mission: Pick<MissionRow, 'type' | 'status' | 'prescriberId'>,
  plan: Pick<MealPlanRow, 'status'>,
  actorProfileId: string,
): boolean {
  if (mission.prescriberId !== actorProfileId) {
    return false;
  }

  if (mission.type !== MissionType.PUBLIC) {
    return false;
  }

  if (mission.status !== MissionStatus.PLAN_SUBMITTED) {
    return false;
  }

  return plan.status !== PlanStatus.REVOKED;
}

/**
 * Prédicat : le prescripteur peut-il rejeter le plan alimentaire ?
 * - Réservé au prescripteur d'une mission publique
 * - La mission doit être PLAN_SUBMITTED
 * - Le plan ne doit pas être révoqué
 */
export function canRejectMealPlan(
  mission: Pick<MissionRow, 'type' | 'status' | 'prescriberId'>,
  plan: Pick<MealPlanRow, 'status'>,
  actorProfileId: string,
): boolean {
  if (mission.prescriberId !== actorProfileId) {
    return false;
  }

  if (mission.type !== MissionType.PUBLIC) {
    return false;
  }

  if (mission.status !== MissionStatus.PLAN_SUBMITTED) {
    return false;
  }

  return plan.status !== PlanStatus.REVOKED;
}

/**
 * Prédicat : l'acteur a-t-il le droit de télécharger le document PDF du plan ?
 * - Un administrateur conserve l'accès pour audit et instruction de litiges
 * - Un plan révoqué reste inaccessible aux parties prenantes
 * - Une version rejetée reste consultable par les parties prenantes tant qu'elle est active
 * - Réservé au prescripteur ou à l'exécutant de la mission
 */
export function canAccessMealPlanDocument(
  mission: Pick<MissionRow, 'prescriberId' | 'executorId'>,
  plan: Pick<MealPlanRow, 'status' | 'activeVersionNumber'>,
  version: Pick<MealPlanVersionRow, 'status' | 'version'>,
  actorProfileId: string | null,
  actorRole?: UserRole,
): boolean {
  if (actorRole === UserRole.ADMIN) {
    return true;
  }

  if (plan.status === PlanStatus.REVOKED) {
    return false;
  }

  if (
    version.status === PlanVersionStatus.REJECTED &&
    version.version !== plan.activeVersionNumber
  ) {
    return false;
  }

  if (!actorProfileId) {
    return false;
  }

  return (
    mission.prescriberId === actorProfileId ||
    mission.executorId === actorProfileId
  );
}

/**
 * Prédicat : l'acteur peut-il révoquer un plan ?
 * - Réservé exclusivement au rôle ADMIN
 */
export function canRevokeMealPlan(
  actorRole: UserRole,
  plan: Pick<MealPlanRow, 'status'>,
): boolean {
  return actorRole === UserRole.ADMIN && plan.status !== PlanStatus.REVOKED;
}
