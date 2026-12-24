import { toast } from '@nutrilink/ui/components/toast';
import React, { useEffect } from 'react';

interface ComingSoonProviderProps {
  children: React.ReactNode;
}

export function ComingSoonProvider({ children }: ComingSoonProviderProps) {
  useEffect(() => {
    const handleGlobalClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement).closest('[data-soon]');
      if (target) {
        e.preventDefault();
        e.stopPropagation();

        const featureName = target.getAttribute('data-soon');
        toast.add({
          title: 'Bientôt disponible',
          description:
            featureName !== 'true'
              ? `La fonctionnalité "${featureName}" est en cours de développement.`
              : 'Cette fonctionnalité arrive très prochainement !',
        });
      }
    };

    document.addEventListener('click', handleGlobalClick, true);
    return () => document.removeEventListener('click', handleGlobalClick, true);
  }, []);

  return <>{children}</>;
}
