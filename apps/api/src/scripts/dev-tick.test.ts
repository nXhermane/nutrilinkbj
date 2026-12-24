import { describe, expect, it } from 'bun:test';

import {
  loadLocalTickConfiguration,
  millisecondsUntilNextTick,
  runLocalTickScheduler,
} from './dev-tick';

const TICK_SECRET = 'fake-local-tick-secret-1234567890-abcd';

describe('dev-tick', () => {
  it('requires a valid local tick secret and port', () => {
    expect(() => loadLocalTickConfiguration({})).toThrow(
      'CRONJOB_ORG_TICK_SECRET',
    );
    expect(() =>
      loadLocalTickConfiguration({
        CRONJOB_ORG_TICK_SECRET: TICK_SECRET,
        PORT: '70000',
      }),
    ).toThrow('PORT');
    expect(
      loadLocalTickConfiguration({ CRONJOB_ORG_TICK_SECRET: TICK_SECRET }),
    ).toEqual({ tickSecret: TICK_SECRET, port: 3000 });
  });

  it('schedules the next call on a two-minute boundary, never immediately', () => {
    expect(millisecondsUntilNextTick(0)).toBe(120_000);
    expect(millisecondsUntilNextTick(1)).toBe(119_999);
    expect(millisecondsUntilNextTick(60_000)).toBe(60_000);
    expect(millisecondsUntilNextTick(120_000)).toBe(120_000);
    expect(millisecondsUntilNextTick(120_001)).toBe(119_999);
  });

  it('calls only the local endpoint with the Bearer secret and continues after HTTP errors', async () => {
    const controller = new AbortController();
    const requests: { url: string; init: RequestInit }[] = [];
    const logs: string[] = [];
    const delays: number[] = [];
    let now = 60_000;

    await runLocalTickScheduler(
      { tickSecret: TICK_SECRET, port: 3000 },
      controller.signal,
      {
        fetchImpl: async (input, init) => {
          requests.push({ url: String(input), init: init ?? {} });
          if (requests.length === 1) return new Response(null, { status: 503 });
          controller.abort();
          return new Response(null, { status: 204 });
        },
        now: () => now,
        wait: async (milliseconds) => {
          delays.push(milliseconds);
          now += milliseconds;
        },
        log: (message) => logs.push(message),
      },
    );

    expect(delays).toEqual([60_000, 120_000]);
    expect(requests).toHaveLength(2);
    expect(requests.map(({ url }) => url)).toEqual([
      'http://127.0.0.1:3000/internal/jobs/tick',
      'http://127.0.0.1:3000/internal/jobs/tick',
    ]);
    expect(requests[0]?.init.method).toBe('POST');
    expect(new Headers(requests[0]?.init.headers).get('authorization')).toBe(
      `Bearer ${TICK_SECRET}`,
    );
    expect(logs.some((message) => message.includes('HTTP 503'))).toBe(true);
    expect(logs.join('\n')).not.toContain(TICK_SECRET);
  });
});
