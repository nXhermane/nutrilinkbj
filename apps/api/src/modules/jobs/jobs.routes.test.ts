import { describe, expect, it } from 'bun:test';

import { Elysia } from 'elysia';

import {
  errorPlugin,
  type ErrorResponseBody,
} from '../../plugins/error.plugin';
import { createJobsModule } from './jobs.routes';

const TICK_SECRET = 'fake-cron-job-org-tick-secret-1234567890';
const AUTHORIZED_TICK_RESPONSE = {
  skipped: false as const,
  truncated: false,
  tasks: [],
};

function buildApp(
  secret: string | undefined,
  runTick = async () => AUTHORIZED_TICK_RESPONSE,
) {
  return new Elysia().use(errorPlugin).use(createJobsModule(secret, runTick));
}

type App = ReturnType<typeof buildApp>;

function tickRequest(app: App, authorization?: string): Promise<Response> {
  return app.handle(
    new Request('http://localhost/internal/jobs/tick', {
      method: 'POST',
      headers: authorization ? { authorization } : undefined,
    }),
  );
}

describe('jobs.routes — authentification du tick interne', () => {
  it('refuse les requêtes sans secret serveur, même avec un Bearer fourni', async () => {
    const response = await tickRequest(
      buildApp(undefined),
      `Bearer ${TICK_SECRET}`,
    );
    const body = (await response.json()) as ErrorResponseBody;

    expect(response.status).toBe(401);
    expect(body.error.code).toBe('UNAUTHORIZED');
    expect(JSON.stringify(body)).not.toContain(TICK_SECRET);
  });

  it('refuse un en-tête absent, mal formé ou un Bearer invalide', async () => {
    const app = buildApp(TICK_SECRET);

    for (const authorization of [
      undefined,
      'Basic invalid',
      'Bearer invalid',
    ]) {
      // eslint-disable-next-line no-await-in-loop
      const response = await tickRequest(app, authorization);

      expect(response.status).toBe(401);
      // eslint-disable-next-line no-await-in-loop
      expect(await response.text()).not.toContain(TICK_SECRET);
    }
  });

  it('autorise le Bearer configuré et exécute le tick une seule fois', async () => {
    let tickCalls = 0;
    const app = buildApp(TICK_SECRET, async () => {
      tickCalls += 1;
      return AUTHORIZED_TICK_RESPONSE;
    });

    const response = await tickRequest(app, `Bearer ${TICK_SECRET}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(AUTHORIZED_TICK_RESPONSE);
    expect(tickCalls).toBe(1);
  });
});
