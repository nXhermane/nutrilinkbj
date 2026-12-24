import { MissionStatus } from '@nutrilink/database/enums';
import { queryOptions } from '@tanstack/react-query';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

const ONGOING_STATUSES: MissionStatus[] = [
  MissionStatus.APPLICATIONS_RECEIVED,
  MissionStatus.AVAILABLE_IN_PHARMACY,
  MissionStatus.AWAITING_REPORT,
  MissionStatus.IN_PROGRESS,
  MissionStatus.OPEN,
  MissionStatus.PLAN_SUBMITTED,
  MissionStatus.PLAN_VALIDATED,
];

const ONGOING_MISSIONS_LIMIT = 6;

export const ongoingMissionsQueryKeys = ['me', 'missions', 'ongoing'] as const;
export const nutritionistMetricsQueryKeys = [
  'nutritionist',
  'overview',
  'metrics',
] as const;

export async function fetchMyMissions() {
  return unwrap(
    await api.missions.get({
      query: { status: ONGOING_STATUSES, limit: ONGOING_MISSIONS_LIMIT },
    }),
  );
}

export const ongoingMissionsQueryOptions = queryOptions({
  queryKey: ongoingMissionsQueryKeys,
  queryFn: () => fetchMyMissions(),
});

export const nutritionistMetricsQueryOptions = queryOptions({
  queryKey: nutritionistMetricsQueryKeys,
  queryFn: async () => unwrap(await api.nutritionist.metrics.get()),
});
