import { describe, expect, it } from 'bun:test';

const baseEnv = {
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/nutrilink',
  BETTER_AUTH_SECRET: '0123456789abcdef0123456789abcdef',
  BETTER_AUTH_URL: 'http://localhost:3000',
  APP_URL: 'http://localhost:5173',
};

const { EnvValidationError, parseEnv } = await import('./env');

describe('parseEnv', () => {
  it('applique les valeurs par défaut', () => {
    const env = parseEnv(baseEnv);

    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(3000);
    expect(env.BETTER_AUTH_URL).toBe('http://localhost:3000');
    expect(env.APP_URL).toBe('http://localhost:5173');
  });

  it('accepte toutes les variables Axiom configurées ensemble', () => {
    const env = parseEnv({
      ...baseEnv,
      AXIOM_TOKEN: 'fake-token',
      AXIOM_DATASET: 'nutrilink-logs',
      AXIOM_TRACES_DATASET: 'nutrilink-traces',
      AXIOM_EDGE: 'eu-central-1.aws.edge.axiom.co',
    });

    expect(env.AXIOM_DATASET).toBe('nutrilink-logs');
    expect(env.AXIOM_TRACES_DATASET).toBe('nutrilink-traces');
    expect(env.AXIOM_EDGE).toBe('eu-central-1.aws.edge.axiom.co');
  });

  it('accepte l’absence de toute configuration Axiom', () => {
    const env = parseEnv(baseEnv);

    expect(env.AXIOM_TOKEN).toBeUndefined();
    expect(env.AXIOM_DATASET).toBeUndefined();
    expect(env.AXIOM_TRACES_DATASET).toBeUndefined();
    expect(env.AXIOM_EDGE).toBeUndefined();
  });

  it('rejette toute configuration Axiom partielle', () => {
    const partialConfigurations = [
      { AXIOM_TOKEN: 'fake-token' },
      { AXIOM_TOKEN: 'fake-token', AXIOM_DATASET: 'nutrilink-logs' },
      {
        AXIOM_TOKEN: 'fake-token',
        AXIOM_DATASET: 'nutrilink-logs',
        AXIOM_TRACES_DATASET: 'nutrilink-traces',
      },
      {
        AXIOM_TOKEN: 'fake-token',
        AXIOM_DATASET: 'nutrilink-logs',
        AXIOM_EDGE: 'eu-central-1.aws.edge.axiom.co',
      },
      {
        AXIOM_TOKEN: 'fake-token',
        AXIOM_TRACES_DATASET: 'nutrilink-traces',
        AXIOM_EDGE: 'eu-central-1.aws.edge.axiom.co',
      },
      {
        AXIOM_DATASET: 'nutrilink-logs',
        AXIOM_TRACES_DATASET: 'nutrilink-traces',
        AXIOM_EDGE: 'eu-central-1.aws.edge.axiom.co',
      },
      { AXIOM_EDGE: 'eu-central-1.aws.edge.axiom.co' },
    ];

    for (const configuration of partialConfigurations) {
      expect(() => parseEnv({ ...baseEnv, ...configuration })).toThrow(
        EnvValidationError,
      );
    }
  });

  it('rejette un AXIOM_EDGE qui contient un protocole ou un chemin', () => {
    for (const edge of [
      'https://eu-central-1.aws.edge.axiom.co',
      'eu-central-1.aws.edge.axiom.co/v1/ingest',
      'edge axiom',
    ]) {
      expect(() =>
        parseEnv({
          ...baseEnv,
          AXIOM_TOKEN: 'fake-token',
          AXIOM_DATASET: 'nutrilink-logs',
          AXIOM_TRACES_DATASET: 'nutrilink-traces',
          AXIOM_EDGE: edge,
        }),
      ).toThrow(EnvValidationError);
    }
  });

  it('convertit le port en nombre', () => {
    const env = parseEnv({ ...baseEnv, PORT: '8080' });

    expect(env.PORT).toBe(8080);
  });

  it('rejette une variable requise absente', () => {
    expect(() => parseEnv({ ...baseEnv, APP_URL: undefined })).toThrow(
      EnvValidationError,
    );
  });

  it('rejette une origine avec un chemin', () => {
    expect(() =>
      parseEnv({ ...baseEnv, APP_URL: 'https://app.nutrilink.com/dashboard' }),
    ).toThrow(EnvValidationError);
  });

  it('rejette une URL de base de données non PostgreSQL', () => {
    expect(() =>
      parseEnv({ ...baseEnv, DATABASE_URL: 'mysql://localhost/nutrilink' }),
    ).toThrow(EnvValidationError);
  });

  it('rejette un couple Google OAuth incomplet', () => {
    expect(() =>
      parseEnv({ ...baseEnv, GOOGLE_CLIENT_ID: 'client-id' }),
    ).toThrow(EnvValidationError);
  });

  it('accepte un domaine de cookie valide', () => {
    const env = parseEnv({ ...baseEnv, COOKIE_DOMAIN: '.nutrilink.com' });

    expect(env.COOKIE_DOMAIN).toBe('.nutrilink.com');
  });

  it('laisse RESEND_API_KEY optionnel (T-005)', () => {
    const env = parseEnv(baseEnv);

    expect(env.RESEND_API_KEY).toBeUndefined();
  });

  it('propage une RESEND_API_KEY fournie', () => {
    const env = parseEnv({ ...baseEnv, RESEND_API_KEY: 're_fake_key' });

    expect(env.RESEND_API_KEY).toBe('re_fake_key');
  });

  it('laisse le secret cron-job.org optionnel pour refuser le tick fermé', () => {
    const env = parseEnv(baseEnv);

    expect(env.CRONJOB_ORG_TICK_SECRET).toBeUndefined();
  });

  it('accepte un secret cron-job.org suffisamment long', () => {
    const secret = 'fake-cron-job-org-tick-secret-1234567890';
    const env = parseEnv({ ...baseEnv, CRONJOB_ORG_TICK_SECRET: secret });

    expect(env.CRONJOB_ORG_TICK_SECRET).toBe(secret);
  });

  it('rejette un secret cron-job.org trop court ou contenant des espaces', () => {
    expect(() =>
      parseEnv({ ...baseEnv, CRONJOB_ORG_TICK_SECRET: 'too-short' }),
    ).toThrow(EnvValidationError);
    expect(() =>
      parseEnv({
        ...baseEnv,
        CRONJOB_ORG_TICK_SECRET: 'fake secret with spaces 1234567890',
      }),
    ).toThrow(EnvValidationError);
  });

  it('n’exige pas BREVO_API_KEY ni SENDER_EMAIL en production quand USE_BREVO=false', () => {
    const env = parseEnv({
      ...baseEnv,
      NODE_ENV: 'production',
      USE_BREVO: 'false',
      RESEND_API_KEY: 're_fake_key',
      S3_BUCKET: 'bucket',
      S3_ACCESS_KEY_ID: 'key',
      S3_SECRET_ACCESS_KEY: 'secret',
    });

    expect(env.BREVO_API_KEY).toBeUndefined();
    expect(env.SENDER_EMAIL).toBeUndefined();
  });

  it('exige BREVO_API_KEY et SENDER_EMAIL en production quand USE_BREVO=true, sans RESEND_API_KEY', () => {
    const prodS3 = {
      ...baseEnv,
      NODE_ENV: 'production',
      USE_BREVO: 'true',
      S3_BUCKET: 'bucket',
      S3_ACCESS_KEY_ID: 'key',
      S3_SECRET_ACCESS_KEY: 'secret',
    };

    expect(() => parseEnv(prodS3)).toThrow(EnvValidationError);

    const env = parseEnv({
      ...prodS3,
      BREVO_API_KEY: 'xkeysib-fake',
      SENDER_EMAIL: 'contact@nutrilink.com',
    });

    expect(env.BREVO_API_KEY).toBe('xkeysib-fake');
    expect(env.SENDER_EMAIL).toBe('contact@nutrilink.com');
  });

  it('rejette une configuration S3 partielle', () => {
    expect(() =>
      parseEnv({
        ...baseEnv,
        S3_BUCKET: 'bucket',
      }),
    ).toThrow(EnvValidationError);
  });

  it('rejette un S3_ENDPOINT invalide ou non HTTPS en production', () => {
    expect(() =>
      parseEnv({
        ...baseEnv,
        S3_ENDPOINT: 'pas-une-url',
      }),
    ).toThrow(EnvValidationError);

    expect(() =>
      parseEnv({
        ...baseEnv,
        NODE_ENV: 'production',
        USE_BREVO: 'false',
        RESEND_API_KEY: 're_fake_key',
        S3_BUCKET: 'bucket',
        S3_ACCESS_KEY_ID: 'key',
        S3_SECRET_ACCESS_KEY: 'secret',
        S3_ENDPOINT: 'http://s3.local:9000',
      }),
    ).toThrow(EnvValidationError);
  });
});
