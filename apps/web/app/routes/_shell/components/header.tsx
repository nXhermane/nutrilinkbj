import { Button } from '@nutrilink/ui/components/button';
import { Menu, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

import { ThemeToggle } from '~/components/theme-toggle';
import { appStore$ } from '~/lib/store';

import type { CommandAction } from '../commands';
import { getActiveNavItem } from '../utils/get-active-nav-item';
import { CommandPalette } from './command-palette';
import { NotificationToggle } from './notifications-toggle';
import type { NavItem } from './sidebar';
import { UserMenu } from './user-menu';

type Props = {
  items: NavItem[];
  actions: CommandAction[];
  fallbackTitle?: string;
};

export function Header({ items, actions, fallbackTitle = 'NutriLink' }: Props) {
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const activeItem = getActiveNavItem(items, pathname);
  const title = activeItem?.headerTitle ?? activeItem?.label ?? fallbackTitle;
  const commands = [
    ...items
      .filter((item) => !item.soon && item.showInCommandPalette !== false)
      .map(({ to, label, icon }) => ({
        id: to,
        label,
        keywords: to.split(/[/_-]+/).filter(Boolean),
        icon,
        onSelect: () => navigate(to),
      })),
    ...actions.map(({ id, label, keywords, icon, execute }) => ({
      id: `action:${id}`,
      label,
      keywords,
      icon,
      onSelect: execute,
    })),
  ];

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        (!event.metaKey && !event.ctrlKey) ||
        event.altKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== 'k'
      ) {
        return;
      }

      event.preventDefault();
      setCommandPaletteOpen(true);
    }

    window.addEventListener('keydown', handleKeyDown);

    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur md:px-6">
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        onClick={() => appStore$.ui.mobile.navIsOpen.set(true)}
        aria-label="Ouvrir la navigation"
      >
        <Menu className="size-5" />
      </Button>
      <h2 className="min-w-0 truncate text-sm font-semibold text-muted-foreground">
        {title}
      </h2>
      <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-1.5">
        <Button
          variant="ghost"
          size="sm"
          className="h-10 w-10 shrink-0 px-0 md:h-8 md:w-auto md:gap-2 md:px-2.5"
          onClick={() => setCommandPaletteOpen(true)}
          aria-label="Ouvrir la palette de commandes"
          aria-keyshortcuts="Control+K Meta+K"
        >
          <Search className="size-4" />
          <span className="hidden md:inline">Rechercher</span>
        </Button>
        <ThemeToggle />
        <NotificationToggle />
        <UserMenu />
      </div>
      <CommandPalette
        commands={commands}
        open={commandPaletteOpen}
        onOpenChange={setCommandPaletteOpen}
      />
    </header>
  );
}
