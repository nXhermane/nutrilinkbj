import type { MealPlanVersionRow } from '@nutrilink/database';

import type { DbClient } from '../../lib/db';
import { NotFoundError } from '../../lib/errors';
import { decodeCursor } from '../../utils/cursor';
import { escapeLike } from '../../utils/sql';
import type { ExtendedMealPlanRow } from './meal-plans.mappers';
import type { ListMealPlansQuery } from './meal-plans.types';

function mealPlanDetailsQuery(client: DbClient) {
  return client.orm.public.MealPlan.include('mission', (mission) =>
    mission
      .select('missionNumber')
      .include('review', (review) => review.select('overallRating'))
      .include('patient', (patient) => patient.select('pseudonym')),
  ).include('versions', (version) => version.orderBy((v) => v.version.desc()));
}

export async function getMealPlanDetailsById(
  client: DbClient,
  planId: string,
): Promise<MealPlanWithDetails> {
  const plan = await mealPlanDetailsQuery(client).where({ id: planId }).first();
  if (!plan) {
    throw new NotFoundError('Plan alimentaire');
  }
  return plan;
}

export async function getMealPlanDetailsByMissionId(
  client: DbClient,
  missionId: string,
): Promise<MealPlanWithDetails> {
  const plan = await mealPlanDetailsQuery(client).where({ missionId }).first();
  if (!plan) {
    throw new NotFoundError('Plan alimentaire');
  }
  return plan;
}

export type MealPlanWithDetails = Omit<ExtendedMealPlanRow, 'mission'> & {
  mission: ExtendedMealPlanRow['mission'] | null;
  versions: Omit<MealPlanVersionRow, 'mealPlan' | 'uploadedBy'>[];
};

type MealPlanListFilters = Omit<ListMealPlansQuery, 'limit' | 'cursor'> & {
  prescriberId: string;
};

type MealPlanListPage = {
  limit: number;
  cursor: ReturnType<typeof decodeCursor> | null;
};

export async function findMealPlanDetailsPage(
  client: DbClient,
  filters: MealPlanListFilters,
  page: MealPlanListPage,
): Promise<{ rows: MealPlanWithDetails[]; total: number }> {
  let base = mealPlanDetailsQuery(client).where((plan) =>
    plan.mission.some((mission) =>
      mission.prescriberId.eq(filters.prescriberId),
    ),
  );

  if (filters.search) {
    const pattern = `%${escapeLike(filters.search)}%`;
    base = base.where((plan) => plan.planNumber.ilike(pattern));
  }
  if (filters.status) {
    base = base.where({ status: filters.status });
  }
  if (filters.patientId) {
    const patientId = filters.patientId;
    base = base.where((plan) =>
      plan.mission.some((mission) => mission.patientId.eq(patientId)),
    );
  }

  const ordered = base.orderBy([(m) => m.createdAt.desc(), (m) => m.id.desc()]);

  const paginated = page.cursor
    ? ordered.cursor({ createdAt: page.cursor.createdAt, id: page.cursor.id })
    : ordered;

  const [rows, totals] = await Promise.all([
    paginated.limit(page.limit + 1).all(),
    base.aggregate((agg) => ({
      total: agg.count(),
    })),
  ]);

  return { rows, total: totals.total };
}
