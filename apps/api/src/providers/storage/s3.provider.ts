import { createHash } from 'node:crypto';

import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  NoSuchKey,
  NotFound,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';

import { recordExternalOperation } from '../../lib/external-operation-tracing';
import { assertSafeStorageKey } from './storage-key';
import type {
  FileMetadata,
  FileStore,
  FileStreamResult,
  PutFileOptions,
} from './storage.interface';

export interface S3StorageConfig {
  endpoint?: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
}

function isS3NotFoundError(error: unknown): boolean {
  if (error instanceof NotFound || error instanceof NoSuchKey) {
    return true;
  }

  if (
    error instanceof S3ServiceException &&
    error.$metadata?.httpStatusCode === 404
  ) {
    return true;
  }

  if (typeof error === 'object' && error !== null && 'name' in error) {
    const name = (error as { name: unknown }).name;
    return name === 'NotFound' || name === 'NoSuchKey';
  }

  return false;
}

function resolveSha256Hex(
  body: Uint8Array,
  providedHex?: string,
): { hex: string; base64: string } {
  const hex = providedHex ?? createHash('sha256').update(body).digest('hex');
  const base64 = Buffer.from(hex, 'hex').toString('base64');
  return { hex, base64 };
}

export class S3FileStore implements FileStore {
  private client: S3Client;
  private bucket: string;

  constructor(config: S3StorageConfig) {
    if (
      !config.bucket ||
      !config.region ||
      !config.accessKeyId ||
      !config.secretAccessKey
    ) {
      throw new Error(
        'Configuration S3 invalide : paramètres requis manquants',
      );
    }

    this.bucket = config.bucket;
    this.client = new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      forcePathStyle: config.forcePathStyle,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  async putFile(options: PutFileOptions): Promise<FileMetadata> {
    const key = assertSafeStorageKey(options.key);
    const { hex, base64 } = resolveSha256Hex(
      options.body,
      options.checksumSha256Hex,
    );

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      Body: options.body,
      ContentType: options.contentType,
      ContentLength: options.body.byteLength,
      ServerSideEncryption: 'AES256',
      ChecksumAlgorithm: 'SHA256',
      ChecksumSHA256: base64,
    });

    await recordExternalOperation('external.storage.put', () =>
      this.client.send(command),
    );

    return {
      sizeBytes: options.body.byteLength,
      contentType: options.contentType,
      checksumSha256: hex,
    };
  }

  async getFileStream(key: string): Promise<FileStreamResult | null> {
    const safeKey = assertSafeStorageKey(key);

    return recordExternalOperation('external.storage.get', async () => {
      try {
        const command = new GetObjectCommand({
          Bucket: this.bucket,
          Key: safeKey,
        });

        const res = await this.client.send(command);
        if (!res.Body) {
          return null;
        }

        return {
          stream: res.Body.transformToWebStream() as ReadableStream<Uint8Array>,
          sizeBytes: res.ContentLength ?? 0,
          contentType: res.ContentType ?? 'application/octet-stream',
          checksumSha256: res.ChecksumSHA256,
        };
      } catch (error: unknown) {
        if (isS3NotFoundError(error)) {
          return null;
        }
        throw error;
      }
    });
  }

  async getFileMetadata(key: string): Promise<FileMetadata | null> {
    const safeKey = assertSafeStorageKey(key);

    return recordExternalOperation('external.storage.head', async () => {
      try {
        const command = new HeadObjectCommand({
          Bucket: this.bucket,
          Key: safeKey,
        });

        const res = await this.client.send(command);

        return {
          sizeBytes: res.ContentLength ?? 0,
          contentType: res.ContentType ?? 'application/octet-stream',
          checksumSha256: res.ChecksumSHA256,
        };
      } catch (error: unknown) {
        if (isS3NotFoundError(error)) {
          return null;
        }
        throw error;
      }
    });
  }

  async deleteFile(key: string): Promise<void> {
    const safeKey = assertSafeStorageKey(key);

    const command = new DeleteObjectCommand({
      Bucket: this.bucket,
      Key: safeKey,
    });

    await recordExternalOperation('external.storage.delete', () =>
      this.client.send(command),
    );
  }
}
