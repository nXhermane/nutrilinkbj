import {
  MissionStatus,
  PharmacyStatus,
  type MissionRow,
  type PaymentRow,
  type PharmacyMemberRow,
  type PharmacyRow,
  type PrintLogRow,
} from '@nutrilink/database';

/**
 * Une officine est éligible pour effectuer des opérations au guichet uniquement
 * si elle est active et que le membre est actif.
 */
export function isPharmacyOperational(
  pharmacy: Pick<PharmacyRow, 'status'>,
  member: Pick<PharmacyMemberRow, 'isActive'>,
): boolean {
  return pharmacy.status === PharmacyStatus.ACTIVE && member.isActive;
}

/**
 * Statuts d'une mission pour laquelle un retrait en officine est autorisé.
 */
const WITHDRAWAL_ELIGIBLE_STATUSES: ReadonlySet<MissionStatus> = new Set([
  MissionStatus.AVAILABLE_IN_PHARMACY,
  MissionStatus.PICKED_UP, // Reste consultable pour duplicata / vérification
]);

export function isMissionEligibleForWithdrawal(
  mission: Pick<MissionRow, 'status'>,
): boolean {
  return WITHDRAWAL_ELIGIBLE_STATUSES.has(mission.status);
}

/**
 * L'impression d'un plan exige la présence d'au moins un paiement au statut `PAID`.
 */
export function canPrintPlan(
  payment: Pick<PaymentRow, 'status'> | null,
): boolean {
  return payment !== null && payment.status === 'PAID';
}

/**
 * La remise physique ne peut être confirmée que si l'exemplaire imprimé n'a pas encore été remis.
 */
export function canConfirmPickup(
  printLog: Pick<PrintLogRow, 'deliveredToPatient'>,
): boolean {
  return !printLog.deliveredToPatient;
}

/**
 * Un duplicata (réimpression) est autorisé si un premier tirage a déjà été réalisé et remis.
 */
export function canReprintPlan(
  existingPrints: Array<Pick<PrintLogRow, 'copyNumber' | 'deliveredToPatient'>>,
): boolean {
  if (existingPrints.length === 0) return false;

  const latestPrint = existingPrints.reduce((latest, printLog) =>
    printLog.copyNumber > latest.copyNumber ? printLog : latest,
  );

  return latestPrint.deliveredToPatient;
}
