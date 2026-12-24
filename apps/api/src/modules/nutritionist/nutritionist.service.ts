import { getNutritionistMissionMetrics } from '../missions/missions.internal';
import { countActivePatientsForNutritionist } from '../patients/patients.internal';
import { requireNutritionistProfile } from '../profiles/profiles.guards';
import type { NutritionistMetricsResponse } from './nutritionist.types';

export async function getNutritionistMetrics(
  userId: string,
): Promise<NutritionistMetricsResponse> {
  const profile = await requireNutritionistProfile(userId);
  const [activePatients, missionMetrics] = await Promise.all([
    countActivePatientsForNutritionist(profile.id),
    getNutritionistMissionMetrics(profile.id),
  ]);

  return {
    ...missionMetrics,
    activePatients,
  };
}
