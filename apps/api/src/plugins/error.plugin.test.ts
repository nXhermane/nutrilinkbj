import { describe, expect, it } from 'bun:test';

import { Elysia, t } from 'elysia';

import {
  BusinessRuleViolation,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../lib/errors';
import { errorPlugin, type ErrorResponseBody } from './error.plugin';

const REQUEST_ID = 'test-req-00000001';

function request(path: string, init?: RequestInit): Request {
  return new Request(`http://localhost${path}`, {
    ...init,
    headers: { ...init?.headers, 'x-request-id': REQUEST_ID },
  });
}

describe('Error Handling & ErrorPlugin', () => {
  const testApp = new Elysia()
    .use(errorPlugin)
    .get('/test/not-found', () => {
      throw new NotFoundError('Mission 123');
    })
    .get('/test/forbidden', () => {
      throw new ForbiddenError('Seul un prescripteur peut créer une mission');
    })
    .get('/test/business-rule', () => {
      throw new BusinessRuleViolation('Solde insuffisant');
    })
    .get('/test/conflict', () => {
      throw new ConflictError('Cette mission a déjà été assignée');
    })
    .get('/test/validation-error', () => {
      throw new ValidationError('Mot de passe non conforme', {
        fields: [{ path: '/password', message: '8 caractères minimum requis' }],
      });
    })
    .get('/test/unhandled', () => {
      throw new Error('Erreur base de données inattendue');
    })
    .post(
      '/test/validation',
      {
        body: t.Object({
          name: t.String({ minLength: 3 }),
        }),
      },
      ({ body }) => ({ success: true, body }),
    );

  it('gère NotFoundError avec code 404 et le format standardisé', async () => {
    const res = await testApp.handle(request('/test/not-found'));
    expect(res.status).toBe(404);

    const body = (await res.json()) as ErrorResponseBody;
    expect(body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Ressource introuvable : Mission 123',
        requestId: REQUEST_ID,
      },
    });
  });

  it('gère ForbiddenError avec code 403 et le message personnalisé ou par défaut', async () => {
    const res = await testApp.handle(request('/test/forbidden'));
    expect(res.status).toBe(403);

    const body = (await res.json()) as ErrorResponseBody;
    expect(body).toEqual({
      error: {
        code: 'FORBIDDEN',
        message: 'Seul un prescripteur peut créer une mission',
        requestId: REQUEST_ID,
      },
    });

    const defaultForbidden = new ForbiddenError();
    expect(defaultForbidden.message).toBe('Accès refusé');
    expect(defaultForbidden.statusCode).toBe(403);
    expect(defaultForbidden.code).toBe('FORBIDDEN');
  });

  it('gère BusinessRuleViolation avec code 422', async () => {
    const res = await testApp.handle(request('/test/business-rule'));
    expect(res.status).toBe(422);

    const body = (await res.json()) as ErrorResponseBody;
    expect(body).toEqual({
      error: {
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Solde insuffisant',
        requestId: REQUEST_ID,
      },
    });
  });

  it('gère ConflictError avec code 409', async () => {
    const res = await testApp.handle(request('/test/conflict'));
    expect(res.status).toBe(409);

    const body = (await res.json()) as ErrorResponseBody;
    expect(body).toEqual({
      error: {
        code: 'CONFLICT',
        message: 'Cette mission a déjà été assignée',
        requestId: REQUEST_ID,
      },
    });
  });

  it('gère les erreurs 404 natives Elysia (route inexistante)', async () => {
    const res = await testApp.handle(request('/route-qui-nexiste-pas'));
    expect(res.status).toBe(404);

    const body = (await res.json()) as ErrorResponseBody;
    expect(body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Ressource introuvable',
        requestId: REQUEST_ID,
      },
    });
  });

  it('gère les erreurs de validation TypeBox avec code 422', async () => {
    const res = await testApp.handle(
      request('/test/validation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'ab' }),
      }),
    );
    expect(res.status).toBe(422);

    const body = (await res.json()) as ErrorResponseBody;
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(typeof body.error.message).toBe('string');
    expect(body.error.requestId).toBe(REQUEST_ID);
  });

  it('renvoie des details non vides quand une ValidationError est levée (OQ-03)', async () => {
    const res = await testApp.handle(request('/test/validation-error'));
    expect(res.status).toBe(422);

    const body = (await res.json()) as ErrorResponseBody;
    expect(body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Mot de passe non conforme',
        details: {
          fields: [
            { path: '/password', message: '8 caractères minimum requis' },
          ],
        },
        requestId: REQUEST_ID,
      },
    });
  });

  it('masque les détails des erreurs inattendues (500) pour la sécurité', async () => {
    const res = await testApp.handle(request('/test/unhandled'));
    expect(res.status).toBe(500);

    const body = (await res.json()) as ErrorResponseBody;
    expect(body).toEqual({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Erreur interne du serveur',
        requestId: REQUEST_ID,
      },
    });
  });

  it('régénère un requestId quand len-tête x-request-id est absent ou invalide', async () => {
    const UUID_REGEX =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

    const absentRes = await testApp.handle(
      new Request('http://localhost/test/not-found'),
    );
    const absentBody = (await absentRes.json()) as ErrorResponseBody;
    expect(absentBody.error.requestId).toMatch(UUID_REGEX);

    const invalideRes = await testApp.handle(
      new Request('http://localhost/test/not-found', {
        headers: { 'x-request-id': 'court' },
      }),
    );
    const invalideBody = (await invalideRes.json()) as ErrorResponseBody;
    expect(invalideBody.error.requestId).not.toBe('court');
    expect(invalideBody.error.requestId).toMatch(UUID_REGEX);
  });
});
