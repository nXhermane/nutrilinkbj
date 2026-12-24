import type {
  MealPlanRow,
  MissionRow,
  PaymentRow,
  PrintLogRow,
} from '@nutrilink/database';

import { API_VERSION_PREFIX } from '../../lib/api-version';
import { toPaymentResponse } from '../billing/billing.mappers';
import type { FeeBreakdown } from '../billing/billing.pricing';
import type {
  ConfirmPickupResponse,
  PharmacyHistoryItem,
  PrintWithdrawalResponse,
  WithdrawalSearchResult,
} from './pharmacies.types';

export function toWithdrawalSearchResult(params: {
  mission: MissionRow;
  mealPlan: MealPlanRow;
  patientPseudonym: string;
  isAvailable: boolean;
  isExpired: boolean;
  amounts: FeeBreakdown;
  lastPayment: PaymentRow | null;
  copiesCount: number;
  latestPrint: Pick<
    PrintLogRow,
    'id' | 'copyNumber' | 'deliveredToPatient' | 'deliveredAt'
  > | null;
}): WithdrawalSearchResult {
  return {
    missionId: params.mission.id,
    missionNumber: params.mission.missionNumber,
    planNumber: params.mealPlan.planNumber,
    patientPseudonym: params.patientPseudonym,
    status: params.mission.status,
    isAvailable: params.isAvailable,
    pickupExpirationDate: params.mission.pickupExpirationDate.toString(),
    isExpired: params.isExpired,
    hasActivePayment:
      params.lastPayment !== null && params.lastPayment.status === 'PAID',
    amounts: {
      missionFee: params.amounts.missionFee,
      printingFee: params.amounts.printingFee,
      platformFee: params.amounts.platformFee,
      pharmacyFee: params.amounts.pharmacyFee,
      totalAmount: params.amounts.totalAmount,
    },
    lastPayment: params.lastPayment
      ? toPaymentResponse(params.lastPayment)
      : null,
    copiesCount: params.copiesCount,
    latestPrint: params.latestPrint
      ? {
          printLogId: params.latestPrint.id,
          copyNumber: params.latestPrint.copyNumber,
          documentUrl: `${API_VERSION_PREFIX}/pharmacy/withdrawals/${params.mission.id}/prints/${params.latestPrint.id}/document`,
          deliveredToPatient: params.latestPrint.deliveredToPatient,
          deliveredAt: params.latestPrint.deliveredAt?.toString() ?? null,
        }
      : null,
  };
}

export function toPrintWithdrawalResponse(params: {
  printLog: PrintLogRow;
  documentUrl: string;
}): PrintWithdrawalResponse {
  return {
    printLogId: params.printLog.id,
    copyNumber: params.printLog.copyNumber,
    appliedWatermark: params.printLog.appliedWatermark,
    documentUrl: params.documentUrl,
    printedAt: params.printLog.createdAt.toString(),
  };
}

export function toConfirmPickupResponse(params: {
  missionId: string;
  deliveredToPatient: boolean;
  deliveredAt: Temporal.Instant;
  copyNumber: number;
}): ConfirmPickupResponse {
  return {
    missionId: params.missionId,
    deliveredToPatient: params.deliveredToPatient,
    deliveredAt: params.deliveredAt.toString(),
    copyNumber: params.copyNumber,
  };
}

export function toPharmacyHistoryItem(params: {
  printLog: PrintLogRow;
  mealPlan: MealPlanRow;
  mission: MissionRow;
  payment: PaymentRow | null;
}): PharmacyHistoryItem {
  return {
    id: params.printLog.id,
    mealPlanId: params.mealPlan.id,
    planNumber: params.mealPlan.planNumber,
    missionId: params.mission.id,
    missionNumber: params.mission.missionNumber,
    copyNumber: params.printLog.copyNumber,
    appliedWatermark: params.printLog.appliedWatermark,
    deliveredToPatient: params.printLog.deliveredToPatient,
    deliveredAt: params.printLog.deliveredAt
      ? params.printLog.deliveredAt.toString()
      : null,
    createdAt: params.printLog.createdAt.toString(),
    payment: params.payment ? toPaymentResponse(params.payment) : null,
  };
}
