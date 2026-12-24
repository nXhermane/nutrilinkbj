import { createHash, timingSafeEqual } from 'node:crypto';

import { UnauthorizedError } from '../../lib/errors';

export function requireJobsTickBearer(
  authorization: string | null,
  secret: string | undefined,
): void {
  const token = /^Bearer[ \t]+([^\s]+)$/i.exec(authorization ?? '')?.[1];
  if (!secret || !token) {
    throw new UnauthorizedError('Authentification interne requise');
  }

  const expected = createHash('sha256').update(secret, 'utf8').digest();
  const provided = createHash('sha256').update(token, 'utf8').digest();
  if (!timingSafeEqual(expected, provided)) {
    throw new UnauthorizedError('Authentification interne requise');
  }
}
