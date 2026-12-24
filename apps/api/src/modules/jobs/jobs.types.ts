import { JobResult } from '@nutrilink/database/enums';
import { t, UnwrapSchema } from 'elysia';

export const JOB_TASK_NAMES = {
  REMIND_MISSING_REPORTS: 'REMIND_MISSING_REPORTS',
  MAKE_PLANS_AVAILABLE: 'MAKE_PLANS_AVAILABLE',
} as const;

export type JobTaskName = (typeof JOB_TASK_NAMES)[keyof typeof JOB_TASK_NAMES];

export const JobTaskResultSchema = t.Object({
  name: t.Enum(JOB_TASK_NAMES),
  status: t.Enum(JobResult),
  processed: t.Integer({ minimum: 0 }),
  durationMs: t.Integer({ minimum: 0 }),
});

export const JobsTickResponseSchema = t.Union([
  t.Object({ skipped: t.Literal(true) }),
  t.Object({
    skipped: t.Literal(false),
    truncated: t.Boolean(),
    tasks: t.Array(JobTaskResultSchema),
  }),
]);

export type JobTaskResult = UnwrapSchema<typeof JobTaskResultSchema>;

export type JobsTickResponse = UnwrapSchema<typeof JobsTickResponseSchema>;
