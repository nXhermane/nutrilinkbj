import { afterEach, describe, expect, it } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { DEFAULT_LOCAL_STORAGE_DIR, LocalFileStore } from './local.provider';

const tempDirs: string[] = [];

function createTempStore(): LocalFileStore {
  const dir = mkdtempSync(path.join(tmpdir(), 'nutrilink-local-store-'));
  tempDirs.push(dir);
  return new LocalFileStore(dir);
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('LocalFileStore', () => {
  it('résout le répertoire par défaut vers .dev/local/files à la racine du serveur', () => {
    expect(
      DEFAULT_LOCAL_STORAGE_DIR.endsWith('/apps/api/.dev/local/files'),
    ).toBe(true);
  });

  it('écrit, lit en flux, inspecte les métadonnées et supprime un objet', async () => {
    const store = createTempStore();
    const key = 'meal-plans/mis_1/v1/raw_abc.pdf';
    const body = new TextEncoder().encode('%PDF-1.4\ncontenu-test\n%%EOF');
    const expectedSha = createHash('sha256').update(body).digest('hex');

    const meta = await store.putFile({
      key,
      body,
      contentType: 'application/pdf',
      checksumSha256Hex: expectedSha,
    });

    expect(meta).toEqual({
      sizeBytes: body.byteLength,
      contentType: 'application/pdf',
      checksumSha256: expectedSha,
    });

    const head = await store.getFileMetadata(key);
    expect(head).toEqual(meta);

    const streamResult = await store.getFileStream(key);
    expect(streamResult).not.toBeNull();
    const streamedBytes = new Uint8Array(
      await new Response(streamResult?.stream).arrayBuffer(),
    );
    expect(streamedBytes).toEqual(body);

    await store.deleteFile(key);
    expect(await store.getFileMetadata(key)).toBeNull();
    expect(await store.getFileStream(key)).toBeNull();
  });

  it('rejette toute tentative de traversée de chemin', () => {
    const store = createTempStore();

    expect(
      store.putFile({
        key: '../outside.pdf',
        body: new Uint8Array([1, 2, 3]),
        contentType: 'application/pdf',
      }),
    ).rejects.toThrow('Clé de stockage invalide');

    expect(store.getFileStream('meal-plans/../secret.pdf')).rejects.toThrow(
      'Clé de stockage invalide',
    );
  });
});
