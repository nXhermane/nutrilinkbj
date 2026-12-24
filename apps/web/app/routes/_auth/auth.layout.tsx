import type { UserRole } from '@nutrilink/database/enums';
import { Outlet, redirect } from 'react-router';

import { sessionContext } from '~/lib/session-context';
import { ROLE_HOME } from '~/lib/ui-meta';

import type { Route } from './+types/auth.layout';
import { BrandPanel } from './components/brand-panel';

export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  async ({ context }, next) => {
    const session = context.get(sessionContext);
    if (session) {
      throw redirect(ROLE_HOME[session.user.role as UserRole] ?? '/');
    }

    await next();
  },
];

export default function AuthLayout() {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <BrandPanel />
      <div className="dot-grid flex min-w-0 items-center justify-center bg-background px-6 py-10">
        <div className="w-full max-w-sm">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
