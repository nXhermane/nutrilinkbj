import { Alert, AlertDescription } from '@nutrilink/ui/components/alert';
import { AlertTriangle } from 'lucide-react';

export function VerificationBanner() {
  return (
    <Alert className="rounded-none border-x-0 border-t-0 border-b border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200  ">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-center gap-3">
        <AlertTriangle
          className="size-5 shrink-0 text-amber-600 dark:text-amber-400"
          aria-hidden
        />
        <AlertDescription className="text-sm font-medium text-amber-800 dark:text-amber-200">
          Votre profil est en attente de vérification par un administrateur.
          Certaines fonctionnalités sont temporairement restreintes.
        </AlertDescription>
      </div>
    </Alert>
  );
}
