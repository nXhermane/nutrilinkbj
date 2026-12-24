import { UserRole } from '@nutrilink/database/enums';
import { Outlet, redirect } from 'react-router';

import { requireRole } from '~/lib/auth-middleware';
import { queryClient } from '~/lib/query-client';

import { Header } from '../components/header';
import { MobileNav, Sidebar } from '../components/sidebar';
import type { Route } from './+types/nutritionist.layout';
import { VerificationBanner } from './components/verification-banner';
import { useIsVerified } from './hooks/use-is-verified';
import { nutritionistCommandActions } from './nutritionist.commands';
import { nutritionistNavigation } from './nutritionist.navigation';
import { meQueryOptions } from './nutritionist.queries';

export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  requireRole([UserRole.NUTRITIONIST]),
  async (_, next) => {
    const data = await queryClient.query({
      ...meQueryOptions,
      staleTime: 'static',
    });
    if (!data?.complete) {
      throw redirect('/nutritionist/onboarding');
    }
    return next();
  },
];

export default function NutritionistLayout() {
  const isVerified = useIsVerified();

  return (
    <div className="flex min-h-screen">
      <Sidebar items={nutritionistNavigation} role={UserRole.NUTRITIONIST} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          items={nutritionistNavigation}
          actions={nutritionistCommandActions}
        />
        {isVerified !== true && <VerificationBanner />}
        <main className="flex-1 px-4 py-6 md:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-7xl">
            <Outlet />
          </div>
        </main>
        <MobileNav
          role={UserRole.NUTRITIONIST}
          items={nutritionistNavigation}
        />
      </div>
    </div>
  );
}
