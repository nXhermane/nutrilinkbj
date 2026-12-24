export interface WatchSseEventsOptions {
  pollIntervalMs: number;
  heartbeatIntervalMs: number;
  maxDurationMs: number;
  sessionExpiresAt?: number;
}

export type SseStreamEvent<T> =
  | { type: 'heartbeat' }
  | { type: 'event'; data: T };

function waitForPollingInterval(
  milliseconds: number,
  signal: AbortSignal,
): Promise<void> {
  if (signal.aborted) return Promise.resolve();

  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout>;
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };

    timer = setTimeout(finish, milliseconds);
    signal.addEventListener('abort', finish, { once: true });
    if (signal.aborted) finish();
  });
}

/** Shared transport loop; event lookup and cursor ownership remain in each domain. */
export async function* watchSseEvents<T>(
  poll: () => AsyncIterable<T>,
  signal: AbortSignal,
  options: WatchSseEventsOptions,
): AsyncGenerator<SseStreamEvent<T>> {
  const startedAt = Date.now();
  const deadline = Math.min(
    startedAt + options.maxDurationMs,
    options.sessionExpiresAt ?? Number.POSITIVE_INFINITY,
  );
  let lastHeartbeatAt = startedAt;

  if (signal.aborted || Date.now() >= deadline) return;
  yield { type: 'heartbeat' };

  while (!signal.aborted && Date.now() < deadline) {
    // eslint-disable-next-line no-await-in-loop -- attente interrompue par la fermeture du flux
    await waitForPollingInterval(
      Math.min(options.pollIntervalMs, deadline - Date.now()),
      signal,
    );
    if (signal.aborted || Date.now() >= deadline) return;

    // eslint-disable-next-line no-await-in-loop -- chaque polling reste séquentiel
    for await (const event of poll()) {
      if (signal.aborted || Date.now() >= deadline) return;
      yield { type: 'event', data: event };
    }

    const now = Date.now();
    if (now - lastHeartbeatAt >= options.heartbeatIntervalMs) {
      lastHeartbeatAt = now;
      yield { type: 'heartbeat' };
    }
  }
}
