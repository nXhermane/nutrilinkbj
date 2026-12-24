import { afterEach, describe, expect, it, spyOn } from 'bun:test';

import { Elysia } from 'elysia';

import { auth } from '../lib/auth';
import { errorPlugin, type ErrorResponseBody } from '../plugins/error.plugin';
import { authenticate } from './authenticate';

describe('Authenticate Middleware', () => {
  const testApp = new Elysia()
    .use(errorPlugin)
    .use(authenticate)
    .get('/protected', { auth: true }, ({ user, session }) => ({
      message: 'Bienvenue',
      userId: user.id,
      sessionId: session.id,
    }));

  let getSessionSpy: ReturnType<typeof spyOn> | null = null;

  afterEach(() => {
    getSessionSpy?.mockRestore();
    getSessionSpy = null;
  });

  it('lève UnauthorizedError (401) lorsque la session est absente ou invalide', async () => {
    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue(
      null as never,
    );

    const res = await testApp.handle(new Request('http://localhost/protected'));
    expect(res.status).toBe(401);

    const body = (await res.json()) as ErrorResponseBody;
    expect(body).toEqual({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Session invalide ou expirée',
        requestId: expect.any(String),
      },
    });
  });

  it('injecte user et session dans le handler lorsque la session est valide', async () => {
    const mockUser = {
      id: 'usr-123',
      name: 'Dr. Martin',
      email: 'martin@example.com',
      emailVerified: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const mockSession = {
      id: 'sess-abc',
      userId: 'usr-123',
      token: 'token-xyz',
      expiresAt: new Date(Date.now() + 3600000),
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    getSessionSpy = spyOn(auth.api, 'getSession').mockResolvedValue({
      user: mockUser,
      session: mockSession,
    } as never);

    const res = await testApp.handle(
      new Request('http://localhost/protected', {
        headers: {
          authorization: 'Bearer token-xyz',
        },
      }),
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      message: string;
      userId: string;
      sessionId: string;
    };
    expect(body.message).toBe('Bienvenue');
    expect(body.userId).toBe('usr-123');
    expect(body.sessionId).toBe('sess-abc');
  });
});
