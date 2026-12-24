import {
  DisputeStatus,
  MissionStatus,
  PaymentStatus,
  SplitStatus,
  type DisputeRow,
  type MissionRow,
  type PaymentRow,
  type RevenueSplitRow,
} from '@nutrilink/database';

/**
 * Une mission peut faire l'objet d'un litige uniquement lorsqu'elle est active,
 * validée, en pharmacie, ou retirée (pas si elle est annulée ou déjà en litige).
 */
export function canOpenDispute(
  mission: Pick<MissionRow, 'status' | 'prescriberId' | 'executorId'>,
  actorProfileId: string,
): boolean {
  const isParticipant =
    mission.prescriberId === actorProfileId ||
    mission.executorId === actorProfileId;
  if (!isParticipant) return false;

  const validStatuses: ReadonlySet<MissionStatus> = new Set([
    MissionStatus.IN_PROGRESS,
    MissionStatus.PLAN_SUBMITTED,
    MissionStatus.PLAN_VALIDATED,
    MissionStatus.AVAILABLE_IN_PHARMACY,
    MissionStatus.PICKED_UP,
  ]);

  return validStatuses.has(mission.status);
}

/**
 * Seul un litige en cours (OPEN ou UNDER_REVIEW) peut être arbitré par un admin.
 */
export function canArbitrateDispute(
  dispute: Pick<DisputeRow, 'status'>,
): boolean {
  return (
    dispute.status === DisputeStatus.OPEN ||
    dispute.status === DisputeStatus.UNDER_REVIEW
  );
}

/**
 * Seule une ligne de répartition en attente (`DUE`) peut être marquée comme versée (`PAID`).
 */
export function canMarkSplitPaid(
  split: Pick<RevenueSplitRow, 'status'>,
): boolean {
  return split.status === SplitStatus.DUE;
}

/**
 * Détermine si tous les splits d'un paiement sont soldés afin de clôturer le paiement à `DISTRIBUTED`.
 */
export function areAllSplitsPaid(
  splits: Array<Pick<RevenueSplitRow, 'status'>>,
): boolean {
  if (splits.length === 0) return false;
  return splits.every((s) => s.status === SplitStatus.PAID);
}

/**
 * Un paiement peut être contesté seulement s'il est payé ou déjà réparti.
 */
export function canDisputePayment(
  payment: Pick<PaymentRow, 'status'>,
): boolean {
  return (
    payment.status === PaymentStatus.PAID ||
    payment.status === PaymentStatus.DISTRIBUTED
  );
}
