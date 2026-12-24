import { env } from '../../lib/env';
import { LocalFileStore } from './local.provider';
import { S3FileStore } from './s3.provider';
import type { FileStore } from './storage.interface';

function createS3StoreFromEnv(): FileStore {
  const {
    S3_ENDPOINT,
    S3_REGION,
    S3_BUCKET,
    S3_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY,
  } = env;

  if (!S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) {
    throw new Error(
      'Configuration S3 incomplète (S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY requis)',
    );
  }

  return new S3FileStore({
    endpoint: S3_ENDPOINT,
    region: S3_REGION ?? 'auto',
    bucket: S3_BUCKET,
    accessKeyId: S3_ACCESS_KEY_ID,
    secretAccessKey: S3_SECRET_ACCESS_KEY,
  });
}

export function createDefaultFileStore(): FileStore {
  const hasAnyS3Config = Boolean(
    env.S3_BUCKET || env.S3_ACCESS_KEY_ID || env.S3_SECRET_ACCESS_KEY,
  );
  const hasFullS3Config = Boolean(
    env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY,
  );

  if (hasAnyS3Config && !hasFullS3Config) {
    throw new Error(
      'Configuration S3 partielle détectée : S3_BUCKET, S3_ACCESS_KEY_ID et S3_SECRET_ACCESS_KEY doivent être définis ensemble',
    );
  }

  if (env.NODE_ENV === 'production') {
    return createS3StoreFromEnv();
  }

  return new LocalFileStore();
}
