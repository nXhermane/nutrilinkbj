import { treaty } from '@elysia/eden';
import type { App } from '@nutrilink/api';

import { env } from './env';

export const api = treaty<App>(`${env.API_URL}/api/v1`, {
  fetch: { credentials: 'include' },
});
