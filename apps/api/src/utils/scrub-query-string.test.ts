import { describe, expect, it } from 'bun:test';

import { scrubQueryString } from './scrub-query-string';

describe('logging -  scrubQueryString', () => {
  it('retire la query string', () => {
    expect(scrubQueryString('/api/v1/auth/invitation?token=secret')).toBe(
      '/api/v1/auth/invitation',
    );
  });

  it("laisse l'url sans query intacte", () => {
    expect(scrubQueryString('/health')).toBe('/health');
  });
});
