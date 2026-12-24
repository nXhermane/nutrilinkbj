import { describe, expect, it } from 'bun:test';

import { app } from '../index';

describe('Auth routes (sign-up interdit)', () => {
  it('renvoie 404 sur /api/v1/auth/sign-up/email', async () => {
    const response = await app.handle(
      new Request('http://localhost/api/v1/auth/sign-up/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'x@y.z', password: 'password123' }),
      }),
    );
    expect(response.status).toBe(404);
  });
});
