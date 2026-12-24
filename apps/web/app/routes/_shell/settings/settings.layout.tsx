import { UserRole } from '@nutrilink/database/enums';
import { cn } from '@nutrilink/ui/lib/utils';
import { Info, Palette, Settings, UserRound } from 'lucide-react';
import { Link, NavLink, Outlet, redirect } from 'react-router';

import { api } from '~/lib/api';
import { useSession } from '~/lib/auth-client';
import { requireRole } from '~/lib/auth-middleware';
import { unwrap } from '~/lib/error';
import { sessionContext } from '~/lib/session-context';
import { adminCommandActions } from '~/routes/_shell/admin/admin.commands';
import { adminNavigation } from '~/routes/_shell/admin/admin.navigation';
import type { CommandAction } from '~/routes/_shell/commands';
import { Header } from '~/routes/_shell/components/header';
import { MobileNav, Sidebar } from '~/routes/_shell/components/sidebar';
import type { NavItem } from '~/routes/_shell/components/sidebar';
import { nutritionistCommandActions } from '~/routes/_shell/nutritionist/nutritionist.commands';
import { nutritionistNavigation } from '~/routes/_shell/nutritionist/nutritionist.navigation';
import { pharmacyCommandActions } from '~/routes/_shell/pharmacy/pharmacy.commands';
import { pharmacyNavigation } from '~/routes/_shell/pharmacy/pharmacy.navigation';

import type { Route } from './+types/settings.layout';

const sections = [
  { id: 'profile', label: 'Profil', icon: UserRound, to: '/settings/profile' },
  {
    id: 'appearance',
    label: 'Apparence',
    icon: Palette,
    to: '/settings/appearance',
  },
  { id: 'about', label: 'À propos', icon: Info, to: '/settings/about' },
] as const;

const settingsNavItem: NavItem = {
  to: '/settings',
  label: 'Paramètres',
  icon: Settings,
  end: true,
};

const settingsSectionNavigation: NavItem[] = sections.map(
  ({ label, icon, to }) => ({
    to,
    label,
    headerTitle: label,
    icon,
    end: true,
    showInSidebar: false,
  }),
);

const navigationByRole: Record<UserRole, NavItem[]> = {
  [UserRole.ADMIN]: [
    ...adminNavigation,
    settingsNavItem,
    ...settingsSectionNavigation,
  ],
  [UserRole.NUTRITIONIST]: [
    ...nutritionistNavigation,
    settingsNavItem,
    ...settingsSectionNavigation,
  ],
  [UserRole.PHARMACY]: [
    ...pharmacyNavigation,
    settingsNavItem,
    ...settingsSectionNavigation,
  ],
};

const commandActionsByRole: Record<UserRole, CommandAction[]> = {
  [UserRole.ADMIN]: adminCommandActions,
  [UserRole.NUTRITIONIST]: nutritionistCommandActions,
  [UserRole.PHARMACY]: pharmacyCommandActions,
};

export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  requireRole([UserRole.ADMIN, UserRole.NUTRITIONIST, UserRole.PHARMACY]),
  async ({ context }, next) => {
    const session = context.get(sessionContext);
    const role = session?.user.role as UserRole | undefined;

    if (role === UserRole.NUTRITIONIST || role === UserRole.PHARMACY) {
      const profile = unwrap(await api.profiles.me.get());
      if (!profile.complete) {
        throw redirect(
          role === UserRole.NUTRITIONIST
            ? '/nutritionist/onboarding'
            : '/pharmacy/onboarding',
        );
      }
    }

    return next();
  },
];

export function meta() {
  return [{ title: 'Paramètres — NutriLink' }];
}

export default function SettingsPage() {
  const { data: session, isPending: sessionPending } = useSession();

  if (!session) {
    return (
      <div className="p-6" role="status" aria-live="polite">
        {sessionPending ? (
          'Chargement de la session…'
        ) : (
          <>
            Session indisponible.{' '}
            <Link className="underline underline-offset-4" to="/auth/sign-in">
              Se reconnecter
            </Link>
          </>
        )}
      </div>
    );
  }

  const role = session.user.role as UserRole;
  const navigation = navigationByRole[role];

  return (
    <div className="flex min-h-screen">
      <Sidebar items={navigation} role={role} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          items={navigation}
          actions={commandActionsByRole[role]}
          fallbackTitle="Paramètres"
        />
        <main className="flex-1 px-4 py-6 md:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-7xl space-y-6">
            <header>
              <h1 className="font-header text-3xl">Paramètres</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Gérez les informations de votre profil et les préférences de
                votre interface.
              </p>
            </header>

            <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[192px_minmax(0,1fr)]">
              <nav
                aria-label="Sections des paramètres"
                className="min-w-0 lg:sticky lg:top-20"
              >
                <ul className="grid grid-cols-3 gap-1 rounded-xl border bg-muted/40 p-1 lg:flex lg:flex-col lg:gap-2 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0">
                  {sections.map(({ id, label, icon: Icon, to }) => {
                    return (
                      <li key={id} className="min-w-0">
                        <NavLink
                          to={to}
                          className={({ isActive }) =>
                            cn(
                              'flex h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-lg border-b-2 border-transparent px-1 text-center text-sm leading-tight font-medium sm:px-2 lg:flex-row lg:justify-start lg:gap-2 lg:rounded-lg lg:border-b-0 lg:border-s-2 lg:px-3 lg:leading-normal',
                              isActive
                                ? 'border-b-primary bg-background text-foreground shadow-sm lg:border-s-primary lg:bg-muted lg:shadow-none'
                                : 'text-muted-foreground hover:bg-background/70 hover:text-foreground lg:hover:bg-muted/60',
                            )
                          }
                        >
                          <Icon className="size-4 shrink-0" aria-hidden />
                          <span className="whitespace-nowrap">{label}</span>
                        </NavLink>
                      </li>
                    );
                  })}
                </ul>
              </nav>

              <div className="min-w-0" aria-live="polite">
                <Outlet />
              </div>
            </div>
          </div>
        </main>
        <MobileNav role={role} items={navigation} />
      </div>
    </div>
  );
}
