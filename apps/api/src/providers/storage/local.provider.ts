import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { assertSafeStorageKey } from './storage-key';
import type {
  FileMetadata,
  FileStore,
  FileStreamResult,
  PutFileOptions,
} from './storage.interface';

export const DEFAULT_LOCAL_STORAGE_DIR = path.resolve(
  import.meta.dir,
  '../../../.dev/local/files',
);

function inferContentType(key: string): string {
  const lower = key.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return 'application/octet-stream';
}

function isEnoent(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === 'ENOENT'
  );
}

/**
 * Stockage local sur disque reproduisant l'arborescence du bucket S3.
 * Réservé aux environnements de développement et de test.
 */
export class LocalFileStore implements FileStore {
  private readonly baseDir: string;
  private readonly metaDir: string;

  constructor(baseDir: string = DEFAULT_LOCAL_STORAGE_DIR) {
    this.baseDir = path.resolve(baseDir);
    this.metaDir = path.resolve(this.baseDir, '.meta');
  }

  get rootDir(): string {
    return this.baseDir;
  }

  private resolveObjectPath(key: string): {
    safeKey: string;
    filePath: string;
    metaPath: string;
  } {
    const safeKey = assertSafeStorageKey(key);
    const filePath = path.resolve(this.baseDir, safeKey);
    const metaPath = path.resolve(this.metaDir, `${safeKey}.json`);

    if (
      !filePath.startsWith(this.baseDir + path.sep) ||
      !metaPath.startsWith(this.metaDir + path.sep)
    ) {
      throw new Error('Chemin de stockage local hors périmètre');
    }

    return { safeKey, filePath, metaPath };
  }

  async putFile(options: PutFileOptions): Promise<FileMetadata> {
    const { filePath, metaPath } = this.resolveObjectPath(options.key);
    const checksumSha256 =
      options.checksumSha256Hex ??
      createHash('sha256').update(options.body).digest('hex');

    const metadata: FileMetadata = {
      sizeBytes: options.body.byteLength,
      contentType: options.contentType,
      checksumSha256,
    };

    await mkdir(path.dirname(filePath), { recursive: true });
    await mkdir(path.dirname(metaPath), { recursive: true });
    await writeFile(filePath, options.body);
    await writeFile(metaPath, JSON.stringify(metadata), 'utf8');

    return metadata;
  }

  async getFileStream(key: string): Promise<FileStreamResult | null> {
    const { filePath } = this.resolveObjectPath(key);
    const metadata = await this.getFileMetadata(key);
    if (!metadata) {
      return null;
    }

    return {
      stream: Bun.file(filePath).stream(),
      ...metadata,
    };
  }

  async getFileMetadata(key: string): Promise<FileMetadata | null> {
    const { safeKey, filePath, metaPath } = this.resolveObjectPath(key);

    let fileStats: Awaited<ReturnType<typeof stat>>;
    try {
      fileStats = await stat(filePath);
    } catch (error) {
      if (isEnoent(error)) {
        return null;
      }
      throw error;
    }

    try {
      const rawMeta = await readFile(metaPath, 'utf8');
      return JSON.parse(rawMeta) as FileMetadata;
    } catch (error) {
      if (!isEnoent(error)) {
        throw error;
      }
    }

    const bytes = await readFile(filePath);
    return {
      sizeBytes: fileStats.size,
      contentType: inferContentType(safeKey),
      checksumSha256: createHash('sha256').update(bytes).digest('hex'),
    };
  }

  async deleteFile(key: string): Promise<void> {
    const { filePath, metaPath } = this.resolveObjectPath(key);
    await rm(filePath, { force: true });
    await rm(metaPath, { force: true });
  }

  /** Helper pour les tests : écrit un fichier et ses métadonnées sur disque. */
  setMockFile(key: string, data: Uint8Array, metadata: FileMetadata): void {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'setMockFile est interdit en environnement de production',
      );
    }

    const { filePath, metaPath } = this.resolveObjectPath(key);
    mkdirSync(path.dirname(filePath), { recursive: true });
    mkdirSync(path.dirname(metaPath), { recursive: true });
    writeFileSync(filePath, data);
    writeFileSync(metaPath, JSON.stringify(metadata), 'utf8');
  }

  /** Vide le répertoire de stockage local configuré (utile en tests). */
  clear(): void {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('clear est interdit en environnement de production');
    }

    rmSync(this.baseDir, { recursive: true, force: true });
  }
}
