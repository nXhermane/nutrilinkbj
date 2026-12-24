import { Button } from '@nutrilink/ui/components/button';
import { Spinner } from '@nutrilink/ui/components/spinner';
import { RefreshCw, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { EmptyState } from '~/routes/_shell/components/empty-state';

interface HistoryQueryStateProps {
  isPending: boolean;
  isError: boolean;
  isEmpty: boolean;
  icon: LucideIcon;
  loadingTitle: string;
  errorTitle: string;
  emptyTitle: string;
  emptyDescription: string;
  onRetry: () => void;
  children: ReactNode;
}

export function HistoryQueryState({
  isPending,
  isError,
  isEmpty,
  icon,
  loadingTitle,
  errorTitle,
  emptyTitle,
  emptyDescription,
  onRetry,
  children,
}: HistoryQueryStateProps) {
  if (isPending) {
    return (
      <EmptyState compact iconComponent={<Spinner />} title={loadingTitle} />
    );
  }

  if (isError) {
    return (
      <EmptyState
        compact
        icon={icon}
        title={errorTitle}
        description="Une erreur est survenue. Vérifiez votre connexion et réessayez."
        action={
          <Button
            variant="outline"
            className="gap-2"
            onClick={() => void onRetry()}
          >
            <RefreshCw className="size-4" aria-hidden />
            Réessayer
          </Button>
        }
      />
    );
  }

  if (isEmpty) {
    return (
      <EmptyState
        compact
        icon={icon}
        title={emptyTitle}
        description={emptyDescription}
      />
    );
  }

  return children;
}
