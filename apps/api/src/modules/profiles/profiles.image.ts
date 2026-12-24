import { createHash } from 'node:crypto';

import { fileTypeFromBuffer } from 'file-type';

import { API_VERSION_PREFIX } from '../../lib/api-version';
import { assertSafeStorageKey } from '../../providers/storage/storage-key';
import {
  PROFILE_IMAGE_TOKEN_PATTERN,
  PROFILE_IMAGE_VERSION_LENGTH,
  type ProfileImageExtension,
  type ProfileImageMimeType,
} from './profiles.types';

const MIME_TO_EXTENSION: Record<ProfileImageMimeType, ProfileImageExtension> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export type ProfileImageType = {
  mimeType: ProfileImageMimeType;
  ext: ProfileImageExtension;
};

export type ProfileImageToken = {
  version: string;
  ext: ProfileImageExtension;
};

export async function detectProfileImageType(
  bytes: Uint8Array,
): Promise<ProfileImageType | null> {
  const detected = await fileTypeFromBuffer(bytes);
  if (!detected) return null;

  const mimeType = detected.mime as ProfileImageMimeType;
  const ext = MIME_TO_EXTENSION[mimeType];
  if (!ext) return null;

  return { mimeType, ext };
}

export function computeProfileImageChecksum(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

export function profileImageVersion(checksumHex: string): string {
  return checksumHex.slice(0, PROFILE_IMAGE_VERSION_LENGTH);
}

export function buildProfileImageStorageKey(
  userId: string,
  ext: ProfileImageExtension,
  version: string,
): string {
  return assertSafeStorageKey(
    `users/${userId}/profile.image.${ext}.v${version}`,
  );
}

export function buildProfileImagePath(
  userId: string,
  version: string,
  ext: ProfileImageExtension,
): string {
  return `${API_VERSION_PREFIX}/profiles/${userId}/image/${version}.${ext}`;
}
const PROFILE_IMAGE_TOKEN_REGEX = new RegExp(PROFILE_IMAGE_TOKEN_PATTERN);

export function parseProfileImageToken(
  token: string,
): ProfileImageToken | null {
  const matched = PROFILE_IMAGE_TOKEN_REGEX.exec(token);
  if (!matched) return null;

  return {
    version: matched[1],
    ext: matched[2] as ProfileImageExtension,
  };
}
