import { rateLimit } from 'elysia-rate-limit';
import type { Options } from 'elysia-rate-limit';

import { API_VERSION_PREFIX } from '../lib/api-version';
import { getClientIp } from '../utils/get-client-ip';

const DEFAULTS = {
  max: 100,
  duration: 60_000,
  headers: true,
  countFailedRequest: false,
} as const;

const rateLimitErrorResponse = new Response(
  JSON.stringify({
    error: {
      code: 'RATE_LIMITED',
      message: 'Trop de requêtes, veuillez réessayer plus tard.',
    },
  }),
  {
    status: 429,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  },
);

type RateLimitConfig = Partial<
  Pick<Options, 'max' | 'duration' | 'headers' | 'countFailedRequest' | 'skip'>
>;

function buildOptions(config: RateLimitConfig): Partial<Options> {
  const max = config.max ?? DEFAULTS.max;

  return {
    duration: config.duration ?? DEFAULTS.duration,
    max: max,
    headers: config.headers ?? DEFAULTS.headers,
    countFailedRequest:
      config.countFailedRequest ?? DEFAULTS.countFailedRequest,
    scoping: 'plugin',
    generator: (request) => getClientIp(request),
    errorResponse: rateLimitErrorResponse,
    skip: config.skip ?? (() => false),
  };
}

export function createRateLimit(config: RateLimitConfig = {}) {
  return rateLimit(buildOptions(config));
}

export function createGlobalRateLimit(
  config: Omit<RateLimitConfig, 'skip'> = {},
) {
  const authPrefix = `${API_VERSION_PREFIX}/auth`;

  return rateLimit({
    ...buildOptions(config),
    scoping: 'global',
    skip: (request) => new URL(request.url).pathname.startsWith(authPrefix),
  });
}

export const globalRateLimit = createGlobalRateLimit();
