import { useValue } from '@legendapp/state/react';
import { Button } from '@nutrilink/ui/components/button';
import { Moon, Sun } from 'lucide-react';

import { appStore$ } from '~/lib/store';
export function ThemeToggle() {
  const theme = useValue(appStore$.ui.theme);
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() =>
        appStore$.ui.theme.set((prev) => (prev === 'dark' ? 'light' : 'dark'))
      }
      className={'hover:bg-accent/60 hover:dark:bg-accent/60'}
      aria-label={
        theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'
      }
    >
      <Sun className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
      <Moon className="absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
    </Button>
  );
}
