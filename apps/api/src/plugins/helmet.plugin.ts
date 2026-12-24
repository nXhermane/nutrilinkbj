/**
 * Elysia 2 rewrite of elysiajs-helmet.
 *
 * Based on the original implementation by Abdelrahman Shaheen (aashahin):
 * https://github.com/aashahin/elysiajs-helmet/blob/master/src/index.ts
 *
 * The original work is licensed under the MIT License:
 *
 * Copyright (c) Abdelrahman Shaheen
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import { Elysia, HTTPHeaders } from 'elysia';

export interface ReportToConfig {
  group: string;

  maxAge: number;

  endpoints: Array<{
    url: string;
    priority?: number;
    weight?: number;
  }>;

  includeSubdomains?: boolean;
}

export interface CSPConfig {
  defaultSrc?: string[];
  scriptSrc?: string[];
  styleSrc?: string[];
  imgSrc?: string[];
  fontSrc?: string[];
  connectSrc?: string[];
  frameSrc?: string[];
  objectSrc?: string[];
  baseUri?: string[];

  reportUri?: string;

  useNonce?: boolean;

  reportOnly?: boolean;
}

export interface HSTSConfig {
  maxAge?: number;
  includeSubDomains?: boolean;
  preload?: boolean;
}

export interface SecurityConfig {
  csp?: CSPConfig;
  frameOptions?: 'DENY' | 'SAMEORIGIN' | 'ALLOW-FROM';
  xssProtection?: boolean;
  dnsPrefetch?: boolean;
  referrerPolicy?:
    | 'no-referrer'
    | 'no-referrer-when-downgrade'
    | 'origin'
    | 'origin-when-cross-origin'
    | 'same-origin'
    | 'strict-origin'
    | 'strict-origin-when-cross-origin'
    | 'unsafe-url';
  permissionsPolicy?: Record<string, string[]>;
  hsts?: HSTSConfig;
  corp?: 'same-origin' | 'same-site' | 'cross-origin';
  coop?: 'unsafe-none' | 'same-origin-allow-popups' | 'same-origin';
  reportTo?: ReportToConfig[];
  customHeaders?: Record<string, string>;
}

export const permission = {
  SELF: "'self'",
  UNSAFE_INLINE: "'unsafe-inline'",
  HTTPS: 'https:',
  DATA: 'data:',
  NONE: "'none'",
  BLOB: 'blob:',
} as const;

const DEFAULT_CSP_CONFIG: CSPConfig = {
  defaultSrc: [permission.SELF],
  scriptSrc: [permission.SELF, permission.UNSAFE_INLINE],
  styleSrc: [permission.SELF, permission.UNSAFE_INLINE],
  imgSrc: [permission.SELF, permission.DATA, permission.BLOB],
  fontSrc: [permission.SELF],
  connectSrc: [permission.SELF],
  frameSrc: [permission.SELF],
  objectSrc: [permission.NONE],
  baseUri: [permission.SELF],
};

const DEFAULT_SECURITY_CONFIG: SecurityConfig = {
  csp: DEFAULT_CSP_CONFIG,
  frameOptions: 'DENY',
  xssProtection: true,
  dnsPrefetch: false,
  referrerPolicy: 'strict-origin-when-cross-origin',
  permissionsPolicy: {
    camera: [],
    microphone: [],
    geolocation: [],
    'interest-cohort': [],
  },
  hsts: {
    maxAge: 15552000,
    includeSubDomains: true,
    preload: true,
  },
  corp: 'same-origin',
  coop: 'same-origin',
};

const KEBAB_REGEX = /[A-Z]/g;
const kebabCache = new Map<string, string>();

function toKebabCase(str: string): string {
  let result = kebabCache.get(str);
  if (result === undefined) {
    result = str.replace(KEBAB_REGEX, (m) => '-' + m.toLowerCase());
    kebabCache.set(str, result);
  }
  return result;
}

function validateConfig(config: Partial<SecurityConfig>): void {
  if (config.hsts?.maxAge !== undefined && config.hsts.maxAge < 0) {
    throw new Error('HSTS maxAge must be a positive number');
  }

  if (config.reportTo) {
    for (const report of config.reportTo) {
      if (report.maxAge < 0) {
        throw new Error('Report-To maxAge must be a positive number');
      }
      if (!report.endpoints.length) {
        throw new Error('Report-To must have at least one endpoint');
      }
    }
  }
}

function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i++)
    binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function buildCSPString(csp: CSPConfig, nonce?: string): string {
  const parts: string[] = [];

  for (const [key, value] of Object.entries(csp)) {
    if (key === 'useNonce' || key === 'reportOnly') continue;

    if (key === 'reportUri') {
      if (typeof value === 'string' && value) parts.push(`report-uri ${value}`);
      continue;
    }

    const values = value as string[] | undefined;
    if (!values?.length) continue;

    if (csp.useNonce && nonce && (key === 'scriptSrc' || key === 'styleSrc')) {
      parts.push(`${toKebabCase(key)} ${values.join(' ')} 'nonce-${nonce}'`);
    } else {
      parts.push(`${toKebabCase(key)} ${values.join(' ')}`);
    }
  }

  return parts.join('; ');
}

function buildPermissionsPolicyString(
  policies: Record<string, string[]>,
): string {
  const parts: string[] = [];

  for (const [key, values] of Object.entries(policies)) {
    parts.push(
      values.length === 0 ? `${key}=()` : `${key}=(${values.join(' ')})`,
    );
  }

  return parts.join(', ');
}

function buildReportToString(reports: ReportToConfig[]): string {
  return JSON.stringify(
    reports.map(({ group, maxAge, endpoints, includeSubdomains }) => ({
      group,
      max_age: maxAge,
      endpoints,
      include_subdomains: includeSubdomains,
    })),
  );
}

export function helmet(config: Partial<SecurityConfig> = {}) {
  validateConfig(config);

  const finalConfig: SecurityConfig = {
    ...DEFAULT_SECURITY_CONFIG,
    ...config,
    csp: config.csp
      ? { ...DEFAULT_CSP_CONFIG, ...config.csp }
      : DEFAULT_CSP_CONFIG,
    permissionsPolicy: config.permissionsPolicy
      ? {
          ...DEFAULT_SECURITY_CONFIG.permissionsPolicy,
          ...config.permissionsPolicy,
        }
      : DEFAULT_SECURITY_CONFIG.permissionsPolicy,
    hsts: config.hsts
      ? { ...DEFAULT_SECURITY_CONFIG.hsts, ...config.hsts }
      : DEFAULT_SECURITY_CONFIG.hsts,
  };

  const staticHeaders: Record<string, string> = {};

  if (finalConfig.frameOptions) {
    staticHeaders['X-Frame-Options'] = finalConfig.frameOptions;
  }

  if (finalConfig.xssProtection) {
    staticHeaders['X-XSS-Protection'] = '1; mode=block';
  }

  staticHeaders['X-Content-Type-Options'] = 'nosniff';

  if (finalConfig.referrerPolicy) {
    staticHeaders['Referrer-Policy'] = finalConfig.referrerPolicy;
  }

  if (finalConfig.dnsPrefetch !== undefined) {
    staticHeaders['X-DNS-Prefetch-Control'] = finalConfig.dnsPrefetch
      ? 'on'
      : 'off';
  }

  if (finalConfig.corp) {
    staticHeaders['Cross-Origin-Resource-Policy'] = finalConfig.corp;
  }

  if (finalConfig.coop) {
    staticHeaders['Cross-Origin-Opener-Policy'] = finalConfig.coop;
  }

  if (finalConfig.reportTo) {
    staticHeaders['Report-To'] = buildReportToString(finalConfig.reportTo);
  }

  if (finalConfig.permissionsPolicy) {
    staticHeaders['Permissions-Policy'] = buildPermissionsPolicyString(
      finalConfig.permissionsPolicy,
    );
  }

  const csp = finalConfig.csp;
  const useNonce = !!csp?.useNonce;
  const cspHeaderName = csp?.reportOnly
    ? 'Content-Security-Policy-Report-Only'
    : 'Content-Security-Policy';

  if (csp && !useNonce) {
    staticHeaders[cspHeaderName] = buildCSPString(csp);
  }

  const isProduction = process.env.NODE_ENV === 'production';

  if (isProduction && finalConfig.hsts) {
    const { maxAge, includeSubDomains, preload } = finalConfig.hsts;
    staticHeaders['Strict-Transport-Security'] =
      `max-age=${maxAge}` +
      (includeSubDomains ? '; includeSubDomains' : '') +
      (preload ? '; preload' : '');
  }

  if (finalConfig.customHeaders) {
    Object.assign(staticHeaders, finalConfig.customHeaders);
  }

  const staticEntries = Object.entries(staticHeaders);

  const nonces = new WeakMap<Request, string>();

  const applyNonceHeaders = (headers: HTTPHeaders, nonce: string) => {
    headers[cspHeaderName] = buildCSPString(csp!, nonce);
    headers['X-Nonce'] = nonce;
  };

  return new Elysia({ name: 'elysia-helmet' })
    .onRequest(({ request, set }) => {
      for (const [name, value] of staticEntries) {
        set.headers[name] = value;
      }

      if (useNonce) {
        const nonce = generateNonce();
        nonces.set(request, nonce);
        applyNonceHeaders(set.headers, nonce);
      }
    })
    .derive(({ request }) => ({
      nonce: useNonce ? nonces.get(request) : undefined,
    }))
    .as('global');
}
