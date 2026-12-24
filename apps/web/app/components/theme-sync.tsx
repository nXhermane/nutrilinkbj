import { useObserve, useValue } from '@legendapp/state/react';
import { useTheme } from 'next-themes';
import { useEffect } from 'react';

import { appStore$, type ThemeMode } from '~/lib/store';

export function ThemeSync() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const sidebarVariant = useValue(appStore$.preferences.sidebarVariant);

  useObserve(() => {
    const storeTheme = appStore$.ui.theme.get();
    if (storeTheme && storeTheme !== theme) {
      setTheme(storeTheme);
    }
  });

  useEffect(() => {
    if (theme && theme !== appStore$.ui.theme.peek()) {
      appStore$.ui.theme.set(theme as ThemeMode);
    }
  }, [theme]);

  useEffect(() => {
    if (!resolvedTheme) return;

    const frame = window.requestAnimationFrame(() => {
      const sidebar = document.querySelector<HTMLElement>('[data-app-sidebar]');
      const color = getComputedStyle(sidebar ?? document.documentElement)
        .getPropertyValue('--sidebar')
        .trim();
      const themeColor = document.querySelector<HTMLMetaElement>(
        'meta[name="theme-color"]',
      );

      if (themeColor && color) {
        themeColor.content = color;
      }
    });

    return () => window.cancelAnimationFrame(frame);
    // oxlint-disable react/exhaustive-effect-dependencies
  }, [resolvedTheme, sidebarVariant]);

  return null;
}
