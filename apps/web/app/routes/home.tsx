import { redirect } from 'react-router';

import type { Route } from './+types/home';

export function meta() {
  return [{ title: 'NutriLink' }];
}
// rediriger vers la page d'authentification en attendant la landing page
export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  async () => {
    throw redirect('/auth/sign-in');
  },
];
