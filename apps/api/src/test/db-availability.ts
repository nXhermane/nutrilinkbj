import { db } from '../lib/db';

const DELAI_SONDE_MS = 4_000;

const ERREUR_CONNECTIVITE =
  /ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|EHOSTUNREACH|ENETDOWN|EAI_[A-Z]+|connect (?:EPERM|EACCES)|timeout de la sonde/i;

function errorTexts(error: unknown, depth = 0): string[] {
  if (depth > 4 || error == null) return [];

  const base =
    error instanceof Error
      ? [error.message, error.name, error.stack ?? '']
      : [String(error)];

  if (typeof error !== 'object') {
    return base;
  }

  const candidats = error as {
    code?: unknown;
    why?: unknown;
    cause?: unknown;
  };

  const extra = [
    typeof candidats.code === 'string' ? candidats.code : '',
    typeof candidats.why === 'string' ? candidats.why : '',
    ...errorTexts(candidats.cause, depth + 1),
  ].filter((texte) => texte.length > 0);

  return [...base, ...extra];
}

function isConnectivityError(error: unknown): boolean {
  return errorTexts(error)
    .join('\n')
    .split('\n')
    .some((ligne) => ERREUR_CONNECTIVITE.test(ligne));
}

function errorSummary(error: unknown): string {
  return error instanceof Error
    ? `${error.name}: ${error.message}`
    : String(error);
}

export async function isDatabaseAvailable(): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      db.orm.public.User.where({ id: 'sonde-connectivite' }).first(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('timeout de la sonde de connectivité')),
          DELAI_SONDE_MS,
        );
      }),
    ]);
    return true;
  } catch (error) {
    if (isConnectivityError(error)) {
      if (process.env.CI) {
        throw new Error(
          `[CI FATAL] La base de données PostgreSQL est injoignable en environnement CI (${errorSummary(error)}). Les tests d'intégration ne doivent pas être ignorés en CI.`,
          { cause: error },
        );
      }
      console.warn(
        `[integration] Base de données injoignable (${errorSummary(error)}). Tests BDD ignorés en local.`,
      );
      return false;
    }
    console.warn(
      `[integration] Erreur de sonde non liée à la connectivité (${errorSummary(error)}). Les tests BDD vont s'exécuter.`,
    );
    return true;
  } finally {
    clearTimeout(timer);
  }
}
