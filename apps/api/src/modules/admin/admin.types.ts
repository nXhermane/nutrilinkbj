import { t, type UnwrapSchema } from 'elysia';

export const MAX_METRICS_PERIOD_DAYS = 90;

const DateOnlySchema = t.String({
  pattern: '^\\d{4}-\\d{2}-\\d{2}$',
});

export const AdminMetricsQuerySchema = t.Object({
  start: DateOnlySchema,
  end: DateOnlySchema,
});

const DailyMetricsSchema = t.Object({
  date: DateOnlySchema,
  platformFee: t.Integer({ minimum: 0 }),
  missions: t.Integer({ minimum: 0 }),
});

export const AdminMetricsResponseSchema = t.Object({
  start: DateOnlySchema,
  end: DateOnlySchema,
  daily: t.Array(DailyMetricsSchema),
  totals: t.Object({
    platformFee: t.Integer({ minimum: 0 }),
    missions: t.Integer({ minimum: 0 }),
    newAccounts: t.Integer({ minimum: 0 }),
    newDisputes: t.Integer({ minimum: 0 }),
    previousPlatformFee: t.Integer({ minimum: 0 }),
    activeAccounts: t.Integer({ minimum: 0 }),
    openMissions: t.Integer({ minimum: 0 }),
  }),
});

export const AdminAlertsResponseSchema = t.Object({
  pendingVerifications: t.Integer({ minimum: 0 }),
  dueSplits: t.Integer({ minimum: 0 }),
  openDisputes: t.Integer({ minimum: 0 }),
  unhandledDisputes: t.Integer({ minimum: 0 }),
});

export type AdminMetricsQuery = UnwrapSchema<typeof AdminMetricsQuerySchema>;
export type DailyMetrics = UnwrapSchema<typeof DailyMetricsSchema>;
export type AdminMetricsResponse = UnwrapSchema<
  typeof AdminMetricsResponseSchema
>;
export type AdminAlertsResponse = UnwrapSchema<
  typeof AdminAlertsResponseSchema
>;
