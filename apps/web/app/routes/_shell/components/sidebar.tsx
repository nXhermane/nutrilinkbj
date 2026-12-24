import { useValue } from '@legendapp/state/react';
import type { UserRole } from '@nutrilink/database/enums';
import { Button } from '@nutrilink/ui/components/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@nutrilink/ui/components/tooltip';
import { cn } from '@nutrilink/ui/lib/utils';
import { ChevronLeft } from 'lucide-react';
import type { LucideIcon } from 'lucide-react/types';
import { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router';

import { BrandLogo } from '~/components/brand-logo';
import { appStore$, type SidebarVariant } from '~/lib/store';
import { ROLE_LABELS } from '~/lib/ui-meta';

export type NavItem = {
  to: string;
  label: string;
  headerTitle?: string;
  icon: LucideIcon;
  end?: boolean;
  soon?: boolean;
  showInSidebar?: boolean;
  showInCommandPalette?: boolean;
};

type Props = {
  items: NavItem[];
  role: UserRole;
};

export function Sidebar({ items, role }: Props) {
  const collapsed = useValue(appStore$.ui.sidebar.collapsed);
  const variant = useValue(appStore$.preferences.sidebarVariant);
  return (
    <aside
      data-app-sidebar
      className={cn(
        'sticky top-0 hidden h-screen shrink-0 flex-col bg-sidebar text-sidebar-foreground transition-all duration-300 md:flex',
        variant === 'light' && 'sidebar-neutral border-r border-sidebar-border',
        collapsed ? 'w-16' : 'w-60',
      )}
    >
      <Brand collapsed={collapsed} variant={variant} />
      <SidebarNav role={role} items={items} collapsed={collapsed} />
      <div className="mt-auto border-t border-sidebar-border p-2">
        <Button
          variant="ghost"
          onClick={() => appStore$.ui.sidebar.collapsed.set(!collapsed)}
          className="mt-2 flex h-9 w-full items-center justify-center gap-2 rounded-lg text-xs text-sidebar-foreground/60 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
          aria-label={
            collapsed
              ? 'Déplier la barre latérale'
              : 'Replier la barre latérale'
          }
        >
          <ChevronLeft
            className={cn(
              'size-4 transition-transform',
              collapsed && 'rotate-180',
            )}
            aria-hidden
          />
          {!collapsed && 'Replier'}
        </Button>
      </div>
    </aside>
  );
}

const baseLinkClass =
  'relative flex h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors';

export function SidebarNav({
  role,
  items,
  collapsed,
}: {
  role: UserRole;
  items: NavItem[];
  collapsed: boolean;
}) {
  return (
    <nav
      aria-label={`Navigation ${ROLE_LABELS[role] ?? ''}`}
      className="flex flex-1 flex-col gap-1 px-2 py-4"
    >
      {items
        .filter((item) => item.showInSidebar !== false)
        .map(({ icon, label, to, end, soon = false }) => {
          const Icon = icon;
          const content = (
            <>
              <Icon className="size-5 shrink-0" aria-hidden />
              {!collapsed && (
                <span className="truncate">
                  {label}
                  {soon && (
                    <span className="sr-only"> (bientôt disponible)</span>
                  )}
                </span>
              )}
            </>
          );

          if (soon) {
            return (
              <span
                key={label}
                aria-disabled="true"
                title={`${label} — bientôt disponible`}
                className={cn(
                  baseLinkClass,
                  'cursor-not-allowed text-sidebar-foreground/40',
                  collapsed && 'justify-center px-0',
                )}
              >
                {content}
              </span>
            );
          }

          const link = (
            <NavLink
              key={label}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  baseLinkClass,
                  isActive
                    ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                    : 'text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground',
                  collapsed && 'justify-center px-0',
                )
              }
            >
              {content}
            </NavLink>
          );

          return collapsed ? (
            <Tooltip key={label}>
              <TooltipTrigger>{link}</TooltipTrigger>
              <TooltipContent side="right" sideOffset={14}>
                {label}
              </TooltipContent>
            </Tooltip>
          ) : (
            link
          );
        })}
    </nav>
  );
}

export function MobileNav({
  role,
  items,
}: {
  role: UserRole;
  items: NavItem[];
}) {
  const open = useValue(appStore$.ui.mobile.navIsOpen);
  const variant = useValue(appStore$.preferences.sidebarVariant);
  const { pathname } = useLocation();

  useEffect(() => {
    appStore$.ui.mobile.navIsOpen.set(false);
  }, [pathname]); // oxlint-disable-line react/exhaustive-effect-dependencies -- pathname est un déclencheur de navigation intentionnel

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={() => appStore$.ui.mobile.navIsOpen.set(false)}
          aria-hidden
        />
      )}
      <aside
        data-app-sidebar
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-sidebar text-sidebar-foreground transition-transform duration-300 md:hidden',
          variant === 'light' &&
            'sidebar-neutral border-r border-sidebar-border',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
        aria-hidden={!open}
      >
        <Brand collapsed={false} variant={variant} />
        <SidebarNav role={role} items={items} collapsed={false} />
      </aside>
    </>
  );
}

function Brand({
  collapsed,
  variant,
}: {
  collapsed: boolean;
  variant: SidebarVariant;
}) {
  return (
    <div
      className={cn(
        'flex items-center gap-2.5 border-b border-sidebar-border px-4 py-4',
        collapsed && 'justify-center px-2',
      )}
    >
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-xl',
          variant === 'light'
            ? 'bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/60'
            : 'bg-emerald-100/10 ring-1 ring-emerald-100/20',
        )}
      >
        <BrandLogo className="size-5" />
      </span>
      {!collapsed && (
        <p className="font-display text-lg font-semibold tracking-tight text-sidebar-foreground">
          NutriLink
        </p>
      )}
    </div>
  );
}
