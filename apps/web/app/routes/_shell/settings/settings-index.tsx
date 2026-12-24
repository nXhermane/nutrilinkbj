import { redirect } from 'react-router';

import type { Route } from './+types/settings-index';

export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  async () => {
    throw redirect('/settings/profile');
  },
];
