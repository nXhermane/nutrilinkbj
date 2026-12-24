import { Elysia } from 'elysia';

import { env } from '../../lib/env';
import { providersPlugin } from '../../plugins/providers.plugin';
import { requireJobsTickBearer } from './jobs.auth';
import { runJobsTick } from './jobs.service';
import { JobsTickResponseSchema, type JobsTickResponse } from './jobs.types';

type TickRunner = () => Promise<JobsTickResponse>;

export function createJobsModule(
  tickSecret: string | undefined,
  tickRunner?: TickRunner,
) {
  return new Elysia({ name: 'jobs' }).use(providersPlugin).post(
    '/internal/jobs/tick',
    {
      response: { 200: JobsTickResponseSchema },
    },
    ({ request, clock }) => {
      requireJobsTickBearer(request.headers.get('authorization'), tickSecret);
      const runTick = tickRunner ?? (() => runJobsTick({ clock }));
      return runTick();
    },
  );
}

export const jobsModule = createJobsModule(env.CRONJOB_ORG_TICK_SECRET);
