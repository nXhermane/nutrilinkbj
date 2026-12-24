import { Elysia } from 'elysia';

import { API_VERSION_PREFIX } from '../lib/api-version';
import { auth } from '../lib/auth';

export const authRoutes = new Elysia({ name: 'auth-routes' })
  .onBeforeHandle(({ path, set }) => {
    if (path.startsWith(`${API_VERSION_PREFIX}/auth/sign-up`)) {
      set.status = 404;
      return { message: 'Not Found' };
    }
  })
  .mount(auth.handler);
