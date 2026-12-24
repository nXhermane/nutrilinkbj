import { Bell, Moon, PanelLeft } from 'lucide-react';
import type { LucideIcon } from 'lucide-react/types';

import { appStore$ } from '~/lib/store';

export type CommandAction = {
  id: string;
  label: string;
  keywords?: string[];
  icon?: LucideIcon;
  execute: () => void;
};

export const commonCommandActions: CommandAction[] = [
  {
    id: 'toggle-theme',
    label: 'Basculer le thème',
    keywords: ['apparence', 'clair', 'sombre', 'theme', 'thème'],
    icon: Moon,
    execute: () =>
      appStore$.ui.theme.set((theme) => (theme === 'dark' ? 'light' : 'dark')),
  },
  {
    id: 'toggle-sidebar-variant',
    label: 'Changer le style de la barre latérale',
    keywords: ['apparence', 'sidebar', 'barre latérale', 'émeraude', 'neutre'],
    icon: PanelLeft,
    execute: () =>
      appStore$.preferences.sidebarVariant.set((variant) =>
        variant === 'emeraude' ? 'light' : 'emeraude',
      ),
  },
  {
    id: 'open-notifications',
    label: 'Ouvrir les notifications',
    keywords: ['notifications', 'alertes', 'non lues', 'cloche'],
    icon: Bell,
    execute: () => appStore$.ui.notificationsOpen.set(true),
  },
];
