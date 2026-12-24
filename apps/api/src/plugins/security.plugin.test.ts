import { describe, expect, it } from 'bun:test';

import { app } from '../index';
import { getClientIp } from '../utils/get-client-ip';
import { isValidIp } from '../utils/is-valid-ip';
import { sanitizeRequestId, sanitizeUserAgent } from './security.plugin';

describe('Plugins (Security & Observability)', () => {
  it('génère un x-request-id et extrait ip et user-agent par défaut', async () => {
    const response = await app.handle(new Request('http://localhost/health'));

    expect(response.status).toBe(200);

    const requestIdHeader = response.headers.get('x-request-id');
    expect(requestIdHeader).toBeDefined();
    expect(typeof requestIdHeader).toBe('string');
    expect(requestIdHeader?.length).toBeGreaterThan(0);

    const body = (await response.json()) as {
      status: string;
      requestId: string;
      ip: string;
      userAgent: string;
    };

    expect(body.status).toBe('ok');
    expect(body.requestId).toBe(requestIdHeader!);
    expect(body.ip).toBe('127.0.0.1');
    expect(body.userAgent).toBe('unknown');
  });

  it('préserve un x-request-id valide et extrait le user-agent et ip du proxy', async () => {
    const customId = 'req-trace-nutrilink-789';
    const customUa = 'NutriLink-Mobile/1.0 (iOS)';
    const clientIp = '198.51.100.42';

    const response = await app.handle(
      new Request('http://localhost/health', {
        headers: {
          'x-request-id': customId,
          'user-agent': customUa,
          'x-forwarded-for': `${clientIp}, 10.0.0.1`,
        },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('x-request-id')).toBe(customId);

    const body = (await response.json()) as {
      status: string;
      requestId: string;
      ip: string;
      userAgent: string;
    };

    expect(body.requestId).toBe(customId);
    expect(body.userAgent).toBe(customUa);
    expect(body.ip).toBe(clientIp);
  });

  it('priorise cf-connecting-ip sur les autres headers', async () => {
    const cfIp = '203.0.113.195';
    const response = await app.handle(
      new Request('http://localhost/health', {
        headers: {
          'cf-connecting-ip': cfIp,
          'x-forwarded-for': '198.51.100.42, 10.0.0.1',
          'x-real-ip': '192.0.2.1',
        },
      }),
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as { ip: string };
    expect(body.ip).toBe(cfIp);
  });

  it('rejette une IP malformée ou usurpée dans x-forwarded-for et bascule sur 127.0.0.1', async () => {
    const response = await app.handle(
      new Request('http://localhost/health', {
        headers: {
          'x-forwarded-for': 'malicious-spoofed-string, 10.0.0.1',
        },
      }),
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as { ip: string };
    expect(body.ip).toBe('127.0.0.1');
  });

  describe('Validation et assainissement de x-request-id', () => {
    it('régénère un nouvel UUID si le x-request-id contient des caractères malveillants ou invalides', async () => {
      const maliciousPayloads = [
        'invalid id with spaces',
        '<script>alert("xss")</script>',
        'short', // < 8 caractères
        'a'.repeat(129), // > 128 caractères
        'id;DROP TABLE users;',
        'id" OR 1=1 --',
      ];

      const responses = await Promise.all(
        maliciousPayloads.map((badId) =>
          app.handle(
            new Request('http://localhost/health', {
              headers: {
                'x-request-id': badId,
              },
            }),
          ),
        ),
      );

      for (let i = 0; i < responses.length; i++) {
        const requestId = responses[i].headers.get('x-request-id');
        expect(requestId).not.toBe(maliciousPayloads[i]);
        // Doit être un UUID valide généré
        expect(requestId).toMatch(
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
        );
      }
    });

    it('teste les fonctions pures sanitizeRequestId, sanitizeUserAgent, isValidIp et getClientIp', () => {
      expect(sanitizeRequestId(null)).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
      expect(sanitizeRequestId('bad\r\nid')).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
      expect(sanitizeRequestId('valid-uuid-1234-abcd_EFGH')).toBe(
        'valid-uuid-1234-abcd_EFGH',
      );

      expect(sanitizeUserAgent(null)).toBe('unknown');
      expect(sanitizeUserAgent('Mozilla/5.0\r\nInjected-Header: 1')).toBe(
        'Mozilla/5.0Injected-Header: 1',
      );
      expect(sanitizeUserAgent('x'.repeat(600)).length).toBe(512);

      // Tests unitaires de isValidIp
      expect(isValidIp(null)).toBe(false);
      expect(isValidIp('')).toBe(false);
      expect(isValidIp('not-an-ip')).toBe(false);
      expect(isValidIp('999.999.999.999')).toBe(false);
      expect(isValidIp('192.168.1.1')).toBe(true);
      expect(isValidIp('2001:0db8:85a3:0000:0000:8a2e:0370:7334')).toBe(true);
      expect(isValidIp('::1')).toBe(true);

      // Tests unitaires de getClientIp
      const reqEmpty = new Request('http://localhost');
      expect(getClientIp(reqEmpty)).toBe('127.0.0.1');

      const reqCf = new Request('http://localhost', {
        headers: { 'cf-connecting-ip': ' 203.0.113.10 ' },
      });
      expect(getClientIp(reqCf)).toBe('203.0.113.10');

      const reqCfInvalid = new Request('http://localhost', {
        headers: { 'cf-connecting-ip': 'bad-ip' },
      });
      expect(getClientIp(reqCfInvalid)).toBe('127.0.0.1');

      const reqGcp = new Request('http://localhost', {
        headers: { 'x-client-ip': '34.100.50.25' },
      });
      expect(getClientIp(reqGcp)).toBe('34.100.50.25');

      const reqRealIp = new Request('http://localhost', {
        headers: { 'x-real-ip': '198.51.100.1' },
      });
      expect(getClientIp(reqRealIp)).toBe('198.51.100.1');

      const reqXffInvalid = new Request('http://localhost', {
        headers: { 'x-forwarded-for': 'injection-payload' },
      });
      expect(getClientIp(reqXffInvalid)).toBe('127.0.0.1');
    });
  });

  it('applique les headers de sécurité Helmet', async () => {
    const response = await app.handle(new Request('http://localhost/health'));

    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('x-xss-protection')).toBe('1; mode=block');
    expect(response.headers.get('referrer-policy')).toBe(
      'strict-origin-when-cross-origin',
    );
    expect(response.headers.get('content-security-policy')).toBeDefined();
  });

  it('gère les requêtes CORS et restreint aux méthodes autorisées', async () => {
    const preflight = await app.handle(
      new Request('http://localhost/health', {
        method: 'OPTIONS',
        headers: {
          Origin: 'http://localhost:5173',
          'Access-Control-Request-Method': 'POST',
        },
      }),
    );

    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBe(
      'http://localhost:5173',
    );
    expect(preflight.headers.get('access-control-allow-credentials')).toBe(
      'true',
    );

    const allowedMethods = preflight.headers.get(
      'access-control-allow-methods',
    );
    expect(allowedMethods).toContain('GET');
    expect(allowedMethods).toContain('POST');
    expect(allowedMethods).toContain('DELETE');
    expect(allowedMethods).toContain('OPTIONS');
    expect(allowedMethods).toContain('PATCH');
    expect(allowedMethods).toContain('PUT');

    expect(preflight.headers.get('access-control-expose-headers')).toContain(
      'x-request-id',
    );
  });
});
