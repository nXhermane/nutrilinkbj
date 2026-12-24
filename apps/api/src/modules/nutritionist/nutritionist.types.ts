import { t, type UnwrapSchema } from 'elysia';

export const NutritionistMetricsResponseSchema = t.Object({
  ongoingMissions: t.Integer({ minimum: 0 }),
  activePatients: t.Integer({ minimum: 0 }),
  validatedPlans: t.Integer({ minimum: 0 }),
  estimatedGains: t.Integer({ minimum: 0 }),
});

export type NutritionistMetricsResponse = UnwrapSchema<
  typeof NutritionistMetricsResponseSchema
>;
