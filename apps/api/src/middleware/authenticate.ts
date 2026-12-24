import { Elysia } from 'elysia';

import { auth } from '../lib/auth';
import { UnauthorizedError } from '../lib/errors';

export const authenticate = new Elysia({ name: 'authenticate' }).macro({
  auth: {
    async derive({ request: { headers } }) {
      const session = await auth.api.getSession({ headers });
      if (!session) {
        throw new UnauthorizedError('Session invalide ou expirée');
      }
      return {
        user: session.user,
        session: session.session,
      };
    },
  },
});
