import Type, { type Static } from 'typebox';
import Value from 'typebox/value';

const EnvSchema = Type.Object({
  DEV: Type.Boolean(),
  PROD: Type.Boolean(),
  BASE_URL: Type.String(),
  VITE_API_URL: Type.String({ minLength: 1 }),
});

type RawEnv = Static<typeof EnvSchema>;

export type Env = {
  DEV: boolean;
  PROD: boolean;
  BASE_URL: string;
  API_URL: string;
};

export class EnvValidationError extends Error {
  readonly issues: readonly string[];
  constructor(issues: readonly string[]) {
    super(
      `Variables d'environnement invalides :\n${issues.map((issue) => `- ${issue}`).join('\n')}`,
    );
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}

export function parseEnv(source: Record<string, unknown>): Env {
  const issues: string[] = [];
  const schemaErrors = [...Value.Errors(EnvSchema, source)];

  const missingPaths = new Set<string>();

  for (const error of schemaErrors) {
    if (error.keyword === 'required') {
      const missingProp =
        (
          error.params as {
            missingProperty?: string;
            requiredProperties?: string[];
          }
        ).missingProperty ??
        (error.params as { requiredProperties?: string[] })
          .requiredProperties?.[0];

      const fullPath = missingProp
        ? `${error.instancePath}/${missingProp}`
        : error.instancePath;
      missingPaths.add(fullPath);
    }
  }

  for (const error of schemaErrors) {
    if (error.keyword === 'required' || missingPaths.has(error.instancePath)) {
      continue;
    }
    const field = error.instancePath.slice(1) || '(racine)';
    issues.push(`${field}: ${error.message}`);
  }

  for (const path of missingPaths) {
    const field = path.slice(1) || '(racine)';
    issues.push(`${field}: valeur requise`);
  }

  assertNoIssues(issues);

  const raw = Value.Parse(EnvSchema, source) as RawEnv;
  const appUrl = parseOrigin('VITE_API_URL', raw.VITE_API_URL, issues);

  assertNoIssues(issues);

  return {
    BASE_URL: raw.BASE_URL,
    DEV: raw.DEV,
    PROD: raw.PROD,
    API_URL: appUrl ?? raw.VITE_API_URL,
  };
}

function parseOrigin(
  name: string,
  value: string,
  issues: string[],
): string | undefined {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    issues.push(`${name}: doit être une URL absolue`);
    return undefined;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    issues.push(`${name}: le protocole doit être http ou https`);
    return undefined;
  }

  if (url.pathname !== '/' || url.search !== '' || url.hash !== '') {
    issues.push(
      `${name}: doit être une origine, sans chemin, query ni fragment`,
    );
    return undefined;
  }

  return url.origin;
}

function assertNoIssues(issues: string[]): void {
  const uniqueIssues = [...new Set(issues)];
  if (uniqueIssues.length > 0) {
    throw new EnvValidationError(uniqueIssues);
  }
}

function loadEnv(): Env {
  try {
    return parseEnv(import.meta.env);
  } catch (error) {
    if (error instanceof EnvValidationError) {
      console.error(`⛔ ${error.message}`);

      if (import.meta.env.DEV && typeof document !== 'undefined') {
        document.body.innerHTML = `
          <div style="padding: 20px; background: #ffdede; color: #b71c1c; font-family: monospace;">
            <h3>${error.name}</h3>
            <pre>${error.message}</pre>
          </div>
        `;
      }
      throw error;
    }
    throw error;
  }
}

export const env = loadEnv();
