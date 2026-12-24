import type {
  ListMessagesQuery,
  ListMissionsQuery,
} from '@nutrilink/api/schemas';
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';

import { api } from '~/lib/api';
import { ApiError, unwrap } from '~/lib/error';

export const missionsQueryKeys = {
  all: ['missions'] as const,
  list: (query: ListMissionsQuery) =>
    [...missionsQueryKeys.all, 'list', query] as const,
  lists: () => [...missionsQueryKeys.all, 'list'] as const,
  detail: (id: string) => [...missionsQueryKeys.all, 'detail', id] as const,
  applications: (id: string) =>
    [...missionsQueryKeys.all, 'applications', id] as const,
  availableReports: (patientId: string) =>
    [...missionsQueryKeys.all, 'available-reports', patientId] as const,
  messages: (id: string) => [...missionsQueryKeys.all, 'messages', id] as const,
  report: (id: string, reportId: string, view: 'prescriber' | 'executor') =>
    [...missionsQueryKeys.all, 'report', id, reportId, view] as const,
  mealPlan: (id: string) =>
    [...missionsQueryKeys.all, 'meal-plan', id] as const,
};

export async function fetchMyMissions(query: ListMissionsQuery) {
  return unwrap(await api.missions.get({ query }));
}

export async function fetchMission(id: string) {
  return unwrap(await api.missions({ id }).get());
}

export async function fetchMissionApplications(
  id: string,
  query: { cursor?: string },
) {
  return unwrap(await api.missions({ id }).applications.get({ query }));
}

export async function fetchMissionMessages(
  id: string,
  query: ListMessagesQuery,
) {
  return unwrap(await api.missions({ id }).messages.get({ query }));
}

async function fetchPatientReports(patientId: string, cursor?: string) {
  return unwrap(
    await api.reports.get({
      query: { patientId, limit: 50, ...(cursor ? { cursor } : {}) },
    }),
  );
}

async function fetchMissionReport(
  id: string,
  reportId: string,
  view: 'prescriber' | 'executor',
) {
  if (view === 'prescriber') {
    return unwrap(await api.reports({ id: reportId }).get());
  }

  return unwrap(await api.reports.mission({ missionId: id }).get());
}

async function fetchMissionMealPlan(id: string) {
  try {
    return unwrap(await api['meal-plans'].missions({ missionId: id }).get());
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export type MissionMealPlanResponse = NonNullable<
  Awaited<ReturnType<typeof fetchMissionMealPlan>>
>;

export const missionsQueryOptions = {
  list: (query: ListMissionsQuery) =>
    queryOptions({
      queryKey: missionsQueryKeys.list(query),
      queryFn: () => fetchMyMissions(query),
    }),
  detail: (id: string) =>
    queryOptions({
      queryKey: missionsQueryKeys.detail(id),
      queryFn: () => fetchMission(id),
    }),
  applications: (id: string) =>
    infiniteQueryOptions({
      queryKey: missionsQueryKeys.applications(id),
      queryFn: ({ pageParam }) =>
        fetchMissionApplications(id, pageParam ? { cursor: pageParam } : {}),
      initialPageParam: null as string | null,
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    }),
  availableReports: (patientId: string) =>
    infiniteQueryOptions({
      queryKey: missionsQueryKeys.availableReports(patientId),
      queryFn: ({ pageParam }) =>
        fetchPatientReports(patientId, pageParam ?? undefined),
      initialPageParam: null as string | null,
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    }),
  messages: (id: string) =>
    infiniteQueryOptions({
      queryKey: missionsQueryKeys.messages(id),
      queryFn: ({ pageParam }) =>
        fetchMissionMessages(id, pageParam ? { cursor: pageParam } : {}),
      initialPageParam: null as string | null,
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    }),
  report: (id: string, reportId: string, view: 'prescriber' | 'executor') =>
    queryOptions({
      queryKey: missionsQueryKeys.report(id, reportId, view),
      queryFn: () => fetchMissionReport(id, reportId, view),
    }),
  mealPlan: (id: string) =>
    queryOptions({
      queryKey: missionsQueryKeys.mealPlan(id),
      queryFn: () => fetchMissionMealPlan(id),
    }),
};
