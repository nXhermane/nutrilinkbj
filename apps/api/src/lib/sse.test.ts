import { describe, expect, it } from 'bun:test';

import { watchSseEvents } from './sse';

describe('watchSseEvents', () => {
  it('émets un heartbeat initial puis les événements du polling', async () => {
    const controller = new AbortController();
    const events = watchSseEvents(
      async function* () {
        yield { id: 'event-1' };
        controller.abort();
      },
      controller.signal,
      {
        pollIntervalMs: 0,
        heartbeatIntervalMs: 1_000,
        maxDurationMs: 1_000,
      },
    );

    expect(await events.next()).toEqual({
      done: false,
      value: { type: 'heartbeat' },
    });
    expect(await events.next()).toEqual({
      done: false,
      value: { type: 'event', data: { id: 'event-1' } },
    });
    expect(await events.next()).toEqual({ done: true, value: undefined });
  });

  it('termine immédiatement si la session est déjà expirée', async () => {
    let polled = false;
    const events = watchSseEvents(
      async function* () {
        polled = true;
        yield { id: 'event-0' };
      },
      new AbortController().signal,
      {
        pollIntervalMs: 0,
        heartbeatIntervalMs: 1_000,
        maxDurationMs: 1_000,
        sessionExpiresAt: Date.now() - 1,
      },
    );

    expect(await events.next()).toEqual({ done: true, value: undefined });
    expect(polled).toBe(false);
  });

  it('interrompt l’attente lorsque le client ferme le flux', async () => {
    const controller = new AbortController();
    const events = watchSseEvents(
      async function* () {
        yield { id: 'unexpected' };
      },
      controller.signal,
      {
        pollIntervalMs: 60_000,
        heartbeatIntervalMs: 1_000,
        maxDurationMs: 60_000,
      },
    );

    expect((await events.next()).value).toEqual({ type: 'heartbeat' });
    controller.abort();
    expect(await events.next()).toEqual({ done: true, value: undefined });
  });
});
