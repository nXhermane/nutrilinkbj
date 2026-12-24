import { observable } from '@legendapp/state';
import { ObservablePersistLocalStorage } from '@legendapp/state/persist-plugins/local-storage';
import { synced } from '@legendapp/state/sync';

export type ThemeMode = 'dark' | 'light' | 'system';
export type SidebarVariant = 'emeraude' | 'light';

type UserPreferences = {
  userId: string | null;
  sidebarVariant: SidebarVariant;
};

type UiStore = {
  sidebar: {
    collapsed: boolean;
  };
  theme: ThemeMode;
  notificationsOpen: boolean;
  mobile: {
    navIsOpen: boolean;
  };
};

type AppStore = {
  preferences: UserPreferences;
  ui: UiStore;
};

export const appStore$ = observable<AppStore>({
  preferences: synced({
    persist: {
      name: 'app-preferences',
      plugin: ObservablePersistLocalStorage,
    },
    initial: {
      userId: null,
      sidebarVariant: 'emeraude',
    },
  }),
  ui: {
    sidebar: { collapsed: false },
    theme: 'light',
    notificationsOpen: false,
    mobile: {
      navIsOpen: false,
    },
  },
});

export function syncUserPreferences(userId: string | null) {
  if (appStore$.preferences.userId.peek() === userId) return;

  appStore$.preferences.assign({
    userId,
    sidebarVariant: 'emeraude',
  });
  appStore$.ui.theme.set('light');
}
