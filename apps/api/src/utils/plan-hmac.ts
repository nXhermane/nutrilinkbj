import { createHmac, timingSafeEqual } from 'node:crypto';

import { env } from '../lib/env';

export interface PlanHmacPayload {
  planNumber: string;
  missionId: string;
  withdrawalCode: string;
}

/**
 * Calcule la signature HMAC-SHA256 intégrée au QR code pour garantir
 * l'authenticité physique et numérique du plan alimentaire.
 */
export function generatePlanHmac(
  payload: PlanHmacPayload,
  secret: string = env.BETTER_AUTH_SECRET,
): string {
  const serialized = `${payload.planNumber}:${payload.missionId}:${payload.withdrawalCode}`;
  return createHmac('sha256', secret).update(serialized).digest('hex');
}

/**
 * Vérifie de façon sécurisée (résistante aux attaques temporelles) la signature HMAC.
 */
export function verifyPlanHmac(
  payload: PlanHmacPayload,
  signature: string,
  secret: string = env.BETTER_AUTH_SECRET,
): boolean {
  if (!signature || typeof signature !== 'string') {
    return false;
  }

  const expected = generatePlanHmac(payload, secret);
  const sigBuffer = Buffer.from(signature, 'hex');
  const expectedBuffer = Buffer.from(expected, 'hex');

  if (sigBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(sigBuffer, expectedBuffer);
}
