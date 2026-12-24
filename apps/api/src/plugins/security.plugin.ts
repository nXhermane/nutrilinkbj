import { compress } from '@elysia/compress';
import { cors } from '@elysia/cors';
import { Elysia } from 'elysia';

import { env } from '../lib/env';
import { getClientIp } from '../utils/get-client-ip';
import { helmet } from './helmet.plugin';
import { globalRateLimit } from './rate-limit.plugin';

export const securityPlugin = new Elysia({ name: 'security' })
  .derive('global', ({ request, set }) => {
    const rawRequestId = request.headers.get('x-request-id');
    const requestId = sanitizeRequestId(rawRequestId);
    set.headers['x-request-id'] = requestId;

    const ip = getClientIp(request);
    const userAgent = sanitizeUserAgent(request.headers.get('user-agent'));

    return { requestId, ip, userAgent };
  })
  .use(helmet())
  .use(
    cors({
      origin: env.APP_URL,
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS', 'PUT'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-request-id'],
      exposeHeaders: ['x-request-id'],
    }),
  );

if (env.NODE_ENV === 'production') {
  securityPlugin.use(compress()).use(globalRateLimit);
}

const SAFE_REQUEST_ID_REGEX = /^[a-zA-Z0-9_-]{8,128}$/;

export function sanitizeRequestId(rawId: string | null): string {
  if (rawId && SAFE_REQUEST_ID_REGEX.test(rawId)) {
    return rawId;
  }
  return crypto.randomUUID();
}

export function sanitizeUserAgent(rawUserAgent: string | null): string {
  if (!rawUserAgent) return 'unknown';
  const cleaned = rawUserAgent.replace(/[^\x20-\x7E\t]/g, '').slice(0, 512);
  return cleaned.length > 0 ? cleaned : 'unknown';
}
