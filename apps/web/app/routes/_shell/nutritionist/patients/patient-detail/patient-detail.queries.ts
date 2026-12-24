import { queryOptions } from '@tanstack/react-query';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

import { fetchPatient, patientsQueryKeys } from '../patients.queries';

const OVERVIEW_LIMIT = 50;

export const patientDetailQueryKeys = {
  detail: patientsQueryKeys.detail,
  overview: (id: string) =>
    [...patientDetailQueryKeys.detail(id), 'overview'] as const,
};

async function fetchPatientOverview(id: string) {
  const [patient, reports, missions, plans] = await Promise.all([
    fetchPatient(id),
    unwrap(
      await api.reports.get({
        query: { limit: OVERVIEW_LIMIT, patientId: id },
      }),
    ),
    unwrap(
      await api.missions.get({
        query: { limit: OVERVIEW_LIMIT, patientId: id },
      }),
    ),
    unwrap(
      await api['meal-plans'].get({
        query: { limit: OVERVIEW_LIMIT, patientId: id },
      }),
    ),
  ]);

  return {
    patient,
    reports: reports.reports ?? [],
    missions: missions.missions ?? [],
    plans: plans.mealPlans ?? [],
  };
}

export type PatientOverview = Awaited<ReturnType<typeof fetchPatientOverview>>;

export const patientDetailQueryOptions = {
  overview: (id: string) =>
    queryOptions({
      queryKey: patientDetailQueryKeys.overview(id),
      queryFn: () => fetchPatientOverview(id),
    }),
};
