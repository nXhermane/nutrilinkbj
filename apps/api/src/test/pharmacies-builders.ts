import { type PrintLogRow } from '@nutrilink/database';

import { db } from '../lib/db';
import { buildPayment } from './billing-builders';
import { buildUser } from './builders';
import { buildMealPlan } from './meal-plans-builders';
import { buildPharmacy } from './profiles-builders';

const inst = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms);

/**
 * Construit un enregistrement de logs d'impression pour tests.
 */
export type BuildPrintLogInput = {
  id?: string;
  mealPlanId?: string;
  paymentId?: string;
  pharmacyId?: string;
  printedById?: string;
  copyNumber?: number;
  appliedWatermark?: string;
  deliveredToPatient?: boolean;
  deliveredAt?: Temporal.Instant | null;
  createdAt?: Temporal.Instant;
};

export async function buildPrintLog(
  overrides: BuildPrintLogInput = {},
): Promise<PrintLogRow> {
  const mealPlanId = overrides.mealPlanId ?? (await buildMealPlan()).id;
  const paymentId = overrides.paymentId ?? (await buildPayment()).id;
  const pharmacyId = overrides.pharmacyId ?? (await buildPharmacy()).id;
  const printedById = overrides.printedById ?? (await buildUser()).id;
  const now = Date.now();

  const result = await db.orm.public.PrintLog.create({
    id: overrides.id ?? `plog_${crypto.randomUUID()}`,
    mealPlanId,
    paymentId,
    pharmacyId,
    printedById,
    copyNumber: overrides.copyNumber ?? 1,
    appliedWatermark:
      overrides.appliedWatermark ??
      `Exemplaire n°1 - Officine test - Délivré le ${new Date().toLocaleDateString('fr-FR')}`,
    deliveredToPatient: overrides.deliveredToPatient ?? false,
    deliveredAt: overrides.deliveredAt ?? null,
    createdAt: overrides.createdAt ?? inst(now),
  });

  return result as PrintLogRow;
}
