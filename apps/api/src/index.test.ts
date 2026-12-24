import { describe, expect, it } from 'bun:test';

import { app } from './index';
import { API_VERSION_PREFIX } from './lib/api-version';

describe('montage de la version API', () => {
  it(`sert ${API_VERSION_PREFIX}/me`, async () => {
    const res = await app.handle(
      new Request(`http://localhost${API_VERSION_PREFIX}/me`),
    );

    expect(res.status).toBe(401);
  });

  it('ne sert pas /me hors version', async () => {
    const res = await app.handle(new Request('http://localhost/me'));

    expect(res.status).toBe(404);
  });

  it('ne double pas le préfixe de version', async () => {
    const res = await app.handle(
      new Request(
        `http://localhost${API_VERSION_PREFIX}${API_VERSION_PREFIX}/me`,
      ),
    );

    expect(res.status).toBe(404);
  });

  it('ne sert pas un module hors version', async () => {
    const res = await app.handle(new Request('http://localhost/missions'));

    expect(res.status).toBe(404);
  });
});
