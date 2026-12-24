import { and, MissionRow, or } from '@nutrilink/database';
import { MissionStatus, MissionType } from '@nutrilink/database/enums';

import { db, DbClient } from '../../lib/db';
import { NotFoundError } from '../../lib/errors';
import { canViewMission } from './missions.policies';
import {
  ONGOING_MISSION_STATUSES,
  VALIDATED_MISSION_STATUSES,
} from './missions.types';

export interface MissingReportMission {
  id: string;
  missionNumber: string;
  prescriber: { userId: string } | null;
  executor: { userId: string } | null;
}

export interface DuePlanAvailabilityMission {
  id: string;
  missionNumber: string;
  executor: { userId: string } | null;
}

export async function listMissionsAwaitingReport(
  client: DbClient,
): Promise<MissingReportMission[]> {
  const rows = await client.orm.public.Mission.where((mission) =>
    and(
      mission.status.eq(MissionStatus.AWAITING_REPORT),
      mission.reportId.isNull(),
    ),
  )
    .include('prescriber', (prescriber) => prescriber.select('userId'))
    .include('executor', (executor) => executor.select('userId'))
    .select('id', 'missionNumber')
    .orderBy((mission) => mission.id.asc())
    .all();

  return rows as MissingReportMission[];
}

export async function listDuePlanAvailabilityMissions(
  client: DbClient,
  now: Temporal.Instant,
): Promise<DuePlanAvailabilityMission[]> {
  const rows = await client.orm.public.Mission.where((mission) =>
    and(
      mission.type.eq(MissionType.PUBLIC),
      mission.status.eq(MissionStatus.PLAN_VALIDATED),
      mission.pickupDate.lte(now),
    ),
  )
    .include('executor', (executor) => executor.select('userId'))
    .select('id', 'missionNumber')
    .orderBy((mission) => mission.pickupDate.asc())
    .all();

  return rows as DuePlanAvailabilityMission[];
}

export async function requireMission(
  missionId: string,
  actorProfileId: string,
  client: DbClient = db,
): Promise<MissionRow> {
  const row = await client.orm.public.Mission.where({ id: missionId }).first();
  if (!row || !canViewMission(row, actorProfileId)) {
    throw new NotFoundError('Mission');
  }
  return row as MissionRow;
}

export async function getNutritionistMissionMetrics(
  nutritionistProfileId: string,
  client: DbClient = db,
): Promise<{
  ongoingMissions: number;
  validatedPlans: number;
  estimatedGains: number;
}> {
  const [ongoing, executed] = await Promise.all([
    client.orm.public.Mission.where((mission) =>
      or(
        mission.prescriberId.eq(nutritionistProfileId),
        mission.executorId.eq(nutritionistProfileId),
      ),
    )
      .where((mission) => mission.status.in(ONGOING_MISSION_STATUSES))
      .aggregate((mission) => ({ total: mission.count() })),
    client.orm.public.Mission.where({ executorId: nutritionistProfileId })
      .where((mission) => mission.status.in(VALIDATED_MISSION_STATUSES))
      .aggregate((mission) => ({
        validatedPlans: mission.count(),
        estimatedGains: mission.sum('fixedFee'),
      })),
  ]);

  return {
    ongoingMissions: ongoing.total,
    validatedPlans: executed.validatedPlans,
    estimatedGains: executed.estimatedGains ?? 0,
  };
}
