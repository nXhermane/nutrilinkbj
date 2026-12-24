import { UserRole } from '@nutrilink/database/enums';
import { Outlet } from 'react-router';

import { requireRole } from '~/lib/auth-middleware';

import { Header } from '../components/header';
import { MobileNav, Sidebar } from '../components/sidebar';
import type { Route } from './+types/admin.layout';
import { adminCommandActions } from './admin.commands';
import { adminNavigation } from './admin.navigation';

export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  requireRole([UserRole.ADMIN]),
];

export default function AdminLayout() {
  return (
    <div className="flex min-h-screen">
      <Sidebar items={adminNavigation} role={UserRole.ADMIN} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header items={adminNavigation} actions={adminCommandActions} />
        <main className="flex-1 px-4 py-6 md:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-7xl">
            <Outlet />
          </div>
        </main>
        <MobileNav role={UserRole.ADMIN} items={adminNavigation} />
      </div>
    </div>
  );
}
