const TICK_ENDPOINT_PATH = '/internal/jobs/tick';
const TICK_INTERVAL_MS = 2 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 90 * 1000;

type LocalTickConfiguration = {
  tickSecret: string;
  port: number;
};

type LocalTickFetch = (input: string, init: RequestInit) => Promise<Response>;

type LocalTickDependencies = {
  fetchImpl?: LocalTickFetch;
  now?: () => number;
  wait?: (milliseconds: number, signal: AbortSignal) => Promise<void>;
  log?: (message: string) => void;
};

export function loadLocalTickConfiguration(
  source: Record<string, string | undefined>,
): LocalTickConfiguration {
  const tickSecret = source.CRONJOB_ORG_TICK_SECRET;
  if (!tickSecret || tickSecret.length < 32 || /\s/.test(tickSecret)) {
    throw new Error(
      'CRONJOB_ORG_TICK_SECRET doit être configuré avec au moins 32 caractères sans espace.',
    );
  }

  const port = Number(source.PORT ?? '3000');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT doit être un entier compris entre 1 et 65535.');
  }

  return { tickSecret, port };
}

export function millisecondsUntilNextTick(nowMs: number): number {
  if (!Number.isFinite(nowMs)) {
    throw new Error('L’horloge doit fournir un instant valide.');
  }

  const remainder =
    ((nowMs % TICK_INTERVAL_MS) + TICK_INTERVAL_MS) % TICK_INTERVAL_MS;
  return remainder === 0 ? TICK_INTERVAL_MS : TICK_INTERVAL_MS - remainder;
}

function waitFor(milliseconds: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();

  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, milliseconds);
    signal.addEventListener('abort', finish, { once: true });
  });
}

export async function runLocalTickScheduler(
  { tickSecret, port }: LocalTickConfiguration,
  signal: AbortSignal,
  {
    fetchImpl = fetch,
    now = Date.now,
    wait = waitFor,
    log = console.info,
  }: LocalTickDependencies = {},
): Promise<void> {
  const endpointUrl = `http://127.0.0.1:${port}${TICK_ENDPOINT_PATH}`;
  log(
    'Tick local actif : appel toutes les deux minutes, uniquement vers 127.0.0.1.',
  );

  // eslint-disable no-await-in-loop -- le tick attend chaque créneau et requête pour éviter tout chevauchement
  while (!signal.aborted) {
    await wait(millisecondsUntilNextTick(now()), signal);
    if (signal.aborted) break;

    try {
      const requestSignal = AbortSignal.any([
        signal,
        AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ]);
      const response = await fetchImpl(endpointUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tickSecret}`,
          'Content-Type': 'application/json',
        },
        signal: requestSignal,
      });
      await response.arrayBuffer();
      log(
        response.ok
          ? `Tick local terminé (HTTP ${response.status}).`
          : `Tick local en échec (HTTP ${response.status}) ; nouvel essai au prochain créneau.`,
      );
    } catch {
      if (!signal.aborted) {
        log(
          'Échec de la requête du tick local ; nouvel essai au prochain créneau.',
        );
      }
    }
  }
  // eslint-enable no-await-in-loop
}

async function main(): Promise<void> {
  const configuration = loadLocalTickConfiguration(process.env);
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);

  try {
    await runLocalTickScheduler(configuration, controller.signal);
  } finally {
    process.removeListener('SIGINT', stop);
    process.removeListener('SIGTERM', stop);
  }
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(
      error instanceof Error
        ? `Impossible de démarrer le tick local : ${error.message}`
        : 'Impossible de démarrer le tick local.',
    );
    process.exitCode = 1;
  });
}
