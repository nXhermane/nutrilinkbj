import { useValue } from '@legendapp/state/react';
import { cn } from '@nutrilink/ui/lib/utils';
import { PanelLeft, Check, Monitor, Moon, Sun } from 'lucide-react';

import { appStore$ } from '~/lib/store';
import type { SidebarVariant, ThemeMode } from '~/lib/store';

import { SidebarSwatch } from './components/sidebar-swatch';

const themes: {
  value: ThemeMode;
  label: string;
  description: string;
  icon: typeof Sun;
}[] = [
  {
    value: 'light',
    label: 'Clair',
    description: 'Utilise le thème clair.',
    icon: Sun,
  },
  {
    value: 'dark',
    label: 'Sombre',
    description: 'Utilise le thème sombre.',
    icon: Moon,
  },
  {
    value: 'system',
    label: 'Système',
    description: 'Suit le thème configuré sur votre appareil.',
    icon: Monitor,
  },
];

const sidebarVariants: {
  value: SidebarVariant;
  label: string;
  description: string;
}[] = [
  {
    value: 'emeraude',
    label: 'Émeraude',
    description: 'La couleur signature de NutriLink.',
  },
  {
    value: 'light',
    label: 'Neutre',
    description: 'Une barre latérale aux tons neutres.',
  },
];

const SettingsAppearance = () => {
  const theme = useValue(appStore$.ui.theme);
  const sidebarVariant = useValue(appStore$.preferences.sidebarVariant);

  return (
    <section
      aria-labelledby="settings-appearance-title"
      className="rounded-xl border bg-card p-6"
    >
      <h2
        id="settings-appearance-title"
        className="font-display text-base font-semibold"
      >
        Apparence
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Choisissez l’apparence de votre interface. Les changements sont
        appliqués immédiatement.
      </p>

      <fieldset className="mt-5">
        <legend className="text-sm font-medium">Thème de l’interface</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {themes.map(({ value, label, description, icon: Icon }) => {
            const checked = theme === value;

            return (
              <label
                key={value}
                className={cn(
                  'relative flex min-h-28 cursor-pointer flex-col gap-2 rounded-xl border p-4 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring',
                  checked
                    ? 'border-primary/55 bg-primary/5 dark:bg-primary/10'
                    : 'bg-card hover:bg-muted/50',
                )}
              >
                <input
                  className="sr-only"
                  type="radio"
                  name="settings-theme"
                  value={value}
                  checked={checked}
                  onChange={() => appStore$.ui.theme.set(value)}
                />
                <Icon className="size-5 text-muted-foreground" aria-hidden />
                <span className="text-sm font-medium">{label}</span>
                <span className="text-xs text-muted-foreground">
                  {description}
                </span>
                {checked && (
                  <Check
                    className="absolute right-3 top-3 size-4 text-primary"
                    aria-hidden
                  />
                )}
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="mt-6 border-t pt-5">
        <legend className="flex items-center gap-2 text-sm font-medium">
          <PanelLeft className="size-4 text-muted-foreground" aria-hidden />
          Style de la barre latérale
        </legend>
        <p className="mt-1 text-sm text-muted-foreground">
          Choisissez la variante utilisée dans l’espace de travail.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {sidebarVariants.map(({ value, label, description }) => {
            const checked = sidebarVariant === value;

            return (
              <label
                key={value}
                className={cn(
                  'relative flex min-h-24 cursor-pointer flex-col gap-2 rounded-xl border p-4 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring',
                  checked
                    ? 'border-primary/55 bg-primary/5 dark:bg-primary/10'
                    : 'bg-card hover:bg-muted/50',
                )}
              >
                <input
                  className="sr-only"
                  type="radio"
                  name="settings-sidebar-variant"
                  value={value}
                  checked={checked}
                  onChange={() =>
                    appStore$.preferences.sidebarVariant.set(value)
                  }
                />
                <SidebarSwatch variant={value} />
                <span className="text-sm font-medium">{label}</span>
                <span className="text-xs text-muted-foreground">
                  {description}
                </span>
                {checked && (
                  <Check
                    className="absolute right-3 top-3 size-4 text-primary"
                    aria-hidden
                  />
                )}
              </label>
            );
          })}
        </div>
      </fieldset>
    </section>
  );
};

export default SettingsAppearance;
