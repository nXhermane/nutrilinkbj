import { UserRole } from '@nutrilink/database/enums';
import { Outlet, redirect } from 'react-router';

import { requireRole } from '~/lib/auth-middleware';
import { queryClient } from '~/lib/query-client';

import { Header } from '../components/header';
import { MobileNav, Sidebar } from '../components/sidebar';
import type { Route } from './+types/pharmacy.layout';
import { ApprobationBanner } from './components/approbation-banner';
import { useIsApproved } from './hooks/use-is-approved';
import { pharmacyCommandActions } from './pharmacy.commands';
import { pharmacyNavigation } from './pharmacy.navigation';
import { meQueryOptions } from './pharmacy.queries';

export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  requireRole([UserRole.PHARMACY]),
  async (_, next) => {
    const data = await queryClient.query({
      ...meQueryOptions,
      staleTime: 'static',
    });
    if (!data?.complete) {
      throw redirect('/pharmacy/onboarding');
    }
    return next();
  },
];

export default function PharmacyLayout() {
  const isApproved = useIsApproved();
  return (
    <div className="flex min-h-screen">
      <Sidebar items={pharmacyNavigation} role={UserRole.PHARMACY} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header items={pharmacyNavigation} actions={pharmacyCommandActions} />
        {isApproved !== true && <ApprobationBanner />}
        <main className="flex-1 px-4 py-6 md:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-7xl">
            <Outlet />
          </div>
        </main>
        <MobileNav role={UserRole.PHARMACY} items={pharmacyNavigation} />
      </div>
    </div>
  );
}
