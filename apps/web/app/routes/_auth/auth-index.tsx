import { redirect } from 'react-router';

import type { Route } from './+types/auth-index';

export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  async () => {
    throw redirect('/auth/sign-in');
  },
];
