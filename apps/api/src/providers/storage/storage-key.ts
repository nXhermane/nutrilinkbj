const MAX_STORAGE_KEY_LENGTH = 512;
const MAX_PRESIGNED_EXPIRATION_SECONDS = 7 * 24 * 60 * 60; // 7 jours (limite SigV4)
const DEFAULT_PRESIGNED_EXPIRATION_SECONDS = 900;

function isControlCharacter(code: number): boolean {
  return code <= 0x1f || code === 0x7f;
}

function containsControlCharacter(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    if (isControlCharacter(value.charCodeAt(index))) return true;
  }
  return false;
}

/**
 * Valide qu'une clé de stockage respecte un chemin relatif sûr (sans traversée ni caractères de contrôle).
 */
export function assertSafeStorageKey(key: string): string {
  if (!key || key.length > MAX_STORAGE_KEY_LENGTH) {
    throw new Error('Clé de stockage invalide');
  }

  if (
    key.includes('\\') ||
    key.startsWith('/') ||
    key.endsWith('/') ||
    containsControlCharacter(key)
  ) {
    throw new Error('Clé de stockage invalide');
  }

  const segments = key.split('/');
  if (
    segments.some(
      (segment) =>
        segment.length === 0 ||
        segment === '.' ||
        segment === '..' ||
        segment === '.meta',
    )
  ) {
    throw new Error('Clé de stockage invalide');
  }

  return key;
}

/**
 * Valide la durée d'expiration d'une URL présignée dans les bornes SigV4.
 */
export function assertValidPresignedExpiration(
  expiresInSeconds?: number,
): number {
  const effective = expiresInSeconds ?? DEFAULT_PRESIGNED_EXPIRATION_SECONDS;
  if (
    !Number.isInteger(effective) ||
    effective < 1 ||
    effective > MAX_PRESIGNED_EXPIRATION_SECONDS
  ) {
    throw new Error('Durée d’expiration présignée invalide');
  }

  return effective;
}

/**
 * Nettoie un nom de fichier destiné à l'en-tête HTTP Content-Disposition.
 */
export function sanitizeDownloadFilename(filename: string): string {
  const cleaned = [...filename]
    .map((char) => {
      const code = char.charCodeAt(0);
      if (
        isControlCharacter(code) ||
        char === '"' ||
        char === '\\' ||
        char === '/' ||
        char === ';'
      ) {
        return '_';
      }
      return char;
    })
    .join('')
    .trim()
    .slice(0, 180);

  return cleaned.length > 0 ? cleaned : 'document.pdf';
}

export function buildContentDispositionHeader(filename: string): string {
  const safe = sanitizeDownloadFilename(filename);
  const asciiFallback = safe.replace(/[^\x20-\x7e]/g, '_');

  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(safe)}`;
}
