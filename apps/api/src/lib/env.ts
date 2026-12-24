import { t, type UnwrapSchema } from 'elysia';
import Value from 'typebox/value';

const NODE_ENV_VALUES = ['development', 'test', 'production'] as const;

type NodeEnv = (typeof NODE_ENV_VALUES)[number];

const EnvSchema = t.Object({
  NODE_ENV: t.Optional(
    t.Union([
      t.Literal('development'),
      t.Literal('test'),
      t.Literal('production'),
    ]),
  ),
  PORT: t.Optional(t.String({ pattern: '^[0-9]+$' })),
  DATABASE_URL: t.String({ minLength: 1 }),
  BETTER_AUTH_SECRET: t.String({ minLength: 32 }),
  BETTER_AUTH_URL: t.String({ minLength: 1 }),
  APP_URL: t.String({ minLength: 1 }),
  CRONJOB_ORG_TICK_SECRET: t.Optional(
    t.String({ minLength: 32, pattern: '^[^\\s]+$' }),
  ),
  COOKIE_DOMAIN: t.Optional(t.String({ minLength: 1 })),
  GOOGLE_CLIENT_ID: t.Optional(t.String({ minLength: 1 })),
  GOOGLE_CLIENT_SECRET: t.Optional(t.String({ minLength: 1 })),
  RESEND_API_KEY: t.Optional(t.String({ minLength: 1 })),
  BREVO_API_KEY: t.Optional(t.String({ minLength: 1 })),
  SENDER_EMAIL: t.Optional(t.String({ format: 'email' })),
  USE_BREVO: t.Optional(t.UnionEnum(['false', 'true'])),
  S3_ENDPOINT: t.Optional(t.String({ minLength: 1 })),
  S3_REGION: t.Optional(t.String({ minLength: 1 })),
  S3_BUCKET: t.Optional(t.String({ minLength: 1 })),
  S3_ACCESS_KEY_ID: t.Optional(t.String({ minLength: 1 })),
  S3_SECRET_ACCESS_KEY: t.Optional(t.String({ minLength: 1 })),
  AXIOM_TOKEN: t.Optional(t.String({ minLength: 1 })),
  AXIOM_DATASET: t.Optional(t.String({ minLength: 1 })),
  AXIOM_TRACES_DATASET: t.Optional(t.String({ minLength: 1 })),
  AXIOM_EDGE: t.Optional(t.String({ minLength: 1 })),
});

type RawEnv = UnwrapSchema<typeof EnvSchema>;

export type Env = {
  NODE_ENV: NodeEnv;
  PORT: number;
  DATABASE_URL: string;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  APP_URL: string;
  CRONJOB_ORG_TICK_SECRET?: string;
  COOKIE_DOMAIN?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  RESEND_API_KEY?: string;
  SENDER_EMAIL?: string;
  BREVO_API_KEY?: string;
  USE_BREVO?: 'true' | 'false';
  S3_ENDPOINT?: string;
  S3_REGION?: string;
  S3_BUCKET?: string;
  S3_ACCESS_KEY_ID?: string;
  S3_SECRET_ACCESS_KEY?: string;
  AXIOM_TOKEN?: string;
  AXIOM_DATASET?: string;
  AXIOM_TRACES_DATASET?: string;
  AXIOM_EDGE?: string;
};

export class EnvValidationError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(
      `Variables d'environnement invalides :\n${issues
        .map((issue) => `- ${issue}`)
        .join('\n')}`,
    );
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}

/**
 * Valide et normalise les variables d'environnement du serveur.
 * Fonction pure pour permettre de tester chaque cas sans toucher à process.env.
 */
export function parseEnv(source: Record<string, string | undefined>): Env {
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

  const nodeEnv = raw.NODE_ENV ?? 'development';

  const appUrl = parseOrigin('APP_URL', raw.APP_URL, issues);
  const betterAuthUrl = parseOrigin(
    'BETTER_AUTH_URL',
    raw.BETTER_AUTH_URL,
    issues,
  );

  validateDatabaseUrl(raw.DATABASE_URL, issues);
  validateCookieDomain(raw.COOKIE_DOMAIN, issues);
  validateGoogleCredentials(raw, issues);
  validateAxiomConfiguration(raw, issues);
  validateS3Configuration(raw, nodeEnv, issues);

  if (nodeEnv === 'production') {
    if (!raw.USE_BREVO) {
      issues.push('USE_BREVO: requise en environnement de production');
    } else if (raw.USE_BREVO === 'true') {
      if (!raw.BREVO_API_KEY) {
        issues.push('BREVO_API_KEY: requise en environnement de production');
      }
      if (!raw.SENDER_EMAIL) {
        issues.push('SENDER_EMAIL: requise en environnement de production');
      }
    } else if (!raw.RESEND_API_KEY) {
      issues.push('RESEND_API_KEY: requise en environnement de production');
    }
    if (!raw.S3_BUCKET) {
      issues.push('S3_BUCKET: requis en environnement de production');
    }
    if (!raw.S3_ACCESS_KEY_ID) {
      issues.push('S3_ACCESS_KEY_ID: requis en environnement de production');
    }
    if (!raw.S3_SECRET_ACCESS_KEY) {
      issues.push(
        'S3_SECRET_ACCESS_KEY: requis en environnement de production',
      );
    }
  }

  const port = raw.PORT === undefined ? 3000 : Number(raw.PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    issues.push('PORT: doit être un entier entre 1 et 65535');
  }

  assertNoIssues(issues);

  return {
    NODE_ENV: nodeEnv,
    PORT: port,
    DATABASE_URL: raw.DATABASE_URL,
    BETTER_AUTH_SECRET: raw.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: betterAuthUrl ?? raw.BETTER_AUTH_URL,
    APP_URL: appUrl ?? raw.APP_URL,
    CRONJOB_ORG_TICK_SECRET: raw.CRONJOB_ORG_TICK_SECRET,
    COOKIE_DOMAIN: raw.COOKIE_DOMAIN,
    GOOGLE_CLIENT_ID: raw.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: raw.GOOGLE_CLIENT_SECRET,
    RESEND_API_KEY: raw.RESEND_API_KEY,
    SENDER_EMAIL: raw.SENDER_EMAIL,
    BREVO_API_KEY: raw.BREVO_API_KEY,
    USE_BREVO: raw.USE_BREVO,
    S3_ENDPOINT: raw.S3_ENDPOINT,
    S3_REGION: raw.S3_REGION,
    S3_BUCKET: raw.S3_BUCKET,
    S3_ACCESS_KEY_ID: raw.S3_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY: raw.S3_SECRET_ACCESS_KEY,
    AXIOM_DATASET: raw.AXIOM_DATASET,
    AXIOM_TRACES_DATASET: raw.AXIOM_TRACES_DATASET,
    AXIOM_TOKEN: raw.AXIOM_TOKEN,
    AXIOM_EDGE: raw.AXIOM_EDGE,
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

function validateDatabaseUrl(value: string, issues: string[]): void {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    issues.push('DATABASE_URL: URL PostgreSQL invalide');
    return;
  }

  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    issues.push('DATABASE_URL: le protocole doit être postgres ou postgresql');
  }

  if (!url.hostname) {
    issues.push('DATABASE_URL: un hôte est requis');
  }
}

function validateCookieDomain(
  value: string | undefined,
  issues: string[],
): void {
  if (value === undefined) return;

  const domain = value.startsWith('.') ? value.slice(1) : value;

  if (
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(
      domain,
    )
  ) {
    issues.push(
      'COOKIE_DOMAIN: doit être un domaine valide, sans protocole ni chemin (ex. .nutrilink.com)',
    );
  }
}

function validateGoogleCredentials(raw: RawEnv, issues: string[]): void {
  const hasClientId = raw.GOOGLE_CLIENT_ID !== undefined;
  const hasClientSecret = raw.GOOGLE_CLIENT_SECRET !== undefined;

  if (hasClientId !== hasClientSecret) {
    issues.push(
      'GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET doivent être définis ensemble',
    );
  }
}

function validateAxiomConfiguration(raw: RawEnv, issues: string[]): void {
  const hasToken = raw.AXIOM_TOKEN !== undefined;
  const hasLogsDataset = raw.AXIOM_DATASET !== undefined;
  const hasTracesDataset = raw.AXIOM_TRACES_DATASET !== undefined;
  const hasEdge = raw.AXIOM_EDGE !== undefined;
  const hasAnyConfiguration =
    hasToken || hasLogsDataset || hasTracesDataset || hasEdge;
  const hasCompleteConfiguration =
    hasToken && hasLogsDataset && hasTracesDataset && hasEdge;

  if (hasAnyConfiguration && !hasCompleteConfiguration) {
    issues.push(
      'AXIOM_TOKEN, AXIOM_DATASET, AXIOM_TRACES_DATASET et AXIOM_EDGE doivent être définis ensemble',
    );
  }

  if (raw.AXIOM_EDGE !== undefined) {
    validateAxiomEdge(raw.AXIOM_EDGE, issues);
  }
}

function validateAxiomEdge(value: string, issues: string[]): void {
  const domainPattern =
    /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))*$/i;

  if (!domainPattern.test(value)) {
    issues.push(
      'AXIOM_EDGE: doit être un domaine sans protocole ni chemin (ex. eu-central-1.aws.edge.axiom.co)',
    );
  }
}

function validateS3Configuration(
  raw: RawEnv,
  nodeEnv: NodeEnv,
  issues: string[],
): void {
  const hasBucket = raw.S3_BUCKET !== undefined;
  const hasKeyId = raw.S3_ACCESS_KEY_ID !== undefined;
  const hasSecret = raw.S3_SECRET_ACCESS_KEY !== undefined;

  if (
    (hasBucket || hasKeyId || hasSecret) &&
    !(hasBucket && hasKeyId && hasSecret)
  ) {
    issues.push(
      'S3_BUCKET, S3_ACCESS_KEY_ID et S3_SECRET_ACCESS_KEY doivent être définis ensemble',
    );
  }

  if (raw.S3_ENDPOINT !== undefined) {
    let url: URL;
    try {
      url = new URL(raw.S3_ENDPOINT);
    } catch {
      issues.push('S3_ENDPOINT: doit être une URL absolue');
      return;
    }

    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      issues.push('S3_ENDPOINT: le protocole doit être http ou https');
    } else if (nodeEnv === 'production' && url.protocol !== 'https:') {
      issues.push('S3_ENDPOINT: le protocole doit être https en production');
    }
  }
}

function assertNoIssues(issues: string[]): void {
  const uniqueIssues = [...new Set(issues)];

  if (uniqueIssues.length > 0) {
    throw new EnvValidationError(uniqueIssues);
  }
}

function loadEnv(): Env {
  try {
    return parseEnv(process.env);
  } catch (error) {
    if (error instanceof EnvValidationError) {
      console.error(`⛔ ${error.message}`);
      process.exit(1);
    }

    throw error;
  }
}

export const env = loadEnv();
