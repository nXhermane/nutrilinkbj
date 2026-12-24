import { spawn } from 'node:child_process';
import { createSocket } from 'node:dgram';
import { networkInterfaces } from 'node:os';

const WEB_PORT = 5173;
const API_PORT = process.env.PORT || '3000';

function isUsableIPv4(address) {
  return (
    address &&
    address !== '0.0.0.0' &&
    !address.startsWith('127.') &&
    !address.startsWith('169.254.')
  );
}

function isPrivateIPv4(address) {
  const [first, second] = address.split('.').map(Number);
  return (
    first === 10 ||
    (first === 192 && second === 168) ||
    (first === 172 && second >= 16 && second <= 31)
  );
}

function findInterfaceIPv4() {
  const ignoredInterface =
    /^(docker|br-|veth|virbr|vmnet|vboxnet|tun|tap|wg|tailscale|zt|cni|podman)/i;
  const preferredInterface = /^(wlan|wifi|wi-fi|wlp|wlx|enp|eno|ens|eth|en\d)/i;
  const candidates = Object.entries(networkInterfaces())
    .filter(([name]) => !ignoredInterface.test(name))
    .flatMap(([name, addresses]) =>
      (addresses ?? [])
        .filter(
          ({ family, internal, address }) =>
            (family === 'IPv4' || family === 4) &&
            !internal &&
            isUsableIPv4(address),
        )
        .map(({ address }) => ({
          address,
          score:
            Number(isPrivateIPv4(address)) +
            Number(preferredInterface.test(name)),
        })),
    )
    .toSorted((left, right) => right.score - left.score);

  return candidates[0]?.address;
}

function detectRoutedIPv4() {
  return new Promise((resolve, reject) => {
    const socket = createSocket('udp4');
    let settled = false;

    const finish = (error, address) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      try {
        socket.close();
      } catch {
        // The socket may already be closed after a network error.
      }
      if (error) reject(error);
      else resolve(address);
    };

    const timeout = setTimeout(
      () => finish(new Error('Délai dépassé pour détecter la route réseau.')),
      2000,
    );

    socket.once('error', (error) => finish(error));
    socket.connect(53, '1.1.1.1', () => {
      const { address } = socket.address();
      if (isUsableIPv4(address)) finish(undefined, address);
      else finish(new Error('Aucune adresse IPv4 LAN détectée.'));
    });
  });
}

async function detectLanIPv4() {
  try {
    return await detectRoutedIPv4();
  } catch {
    const address = findInterfaceIPv4();
    if (address) return address;
    throw new Error(
      'Impossible de détecter une adresse IPv4 LAN. Vérifie que le PC est connecté au réseau.',
    );
  }
}

function validateApiPort(port) {
  const parsedPort = Number(port);
  if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
    throw new Error('PORT doit être un entier compris entre 1 et 65535.');
  }
  return String(parsedPort);
}

function launchDevelopmentServers(environment) {
  const child = spawn(
    'pnpm',
    [
      '--filter',
      '@nutrilink/api',
      '--filter',
      '@nutrilink/web',
      '--parallel',
      'dev:host',
    ],
    { env: environment, stdio: 'inherit' },
  );

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill(signal);
      }
    });
  }

  child.once('error', (error) => {
    console.error(`Impossible de démarrer pnpm : ${error.message}`);
    process.exitCode = 1;
  });
  child.once('exit', (code, signal) => {
    process.exitCode = signal ? 1 : (code ?? 1);
  });
}

try {
  const lanIPv4 = await detectLanIPv4();
  const apiPort = validateApiPort(API_PORT);
  const webUrl = `http://${lanIPv4}:${WEB_PORT}`;
  const apiUrl = `http://${lanIPv4}:${apiPort}`;

  console.info(`Frontend : ${webUrl}`);
  console.info(`API      : ${apiUrl}`);
  console.info(
    'Les URL sont injectées dans les processus, sans modifier les fichiers .env.',
  );

  if (process.argv.includes('--print-config')) process.exit(0);

  launchDevelopmentServers({
    ...process.env,
    APP_URL: webUrl,
    BETTER_AUTH_URL: apiUrl,
    PORT: apiPort,
    VITE_API_URL: apiUrl,
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
