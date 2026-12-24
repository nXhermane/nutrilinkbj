import { Button } from '@nutrilink/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@nutrilink/ui/components/dialog';

import { getErrorMessage } from '~/lib/error';

import {
  MissionApplicationCard,
  type MissionApplication,
} from './mission-application-card';

export function MissionApplicationsDialog({
  applications,
  error,
  hasNextPage,
  isFetchNextPageError,
  isFetchingNextPage,
  isOpen,
  isSelecting,
  onLoadMore,
  onOpenChange,
  onSelect,
}: {
  applications: MissionApplication[];
  error: unknown;
  hasNextPage: boolean;
  isFetchNextPageError: boolean;
  isFetchingNextPage: boolean;
  isOpen: boolean;
  isSelecting: boolean;
  onLoadMore: () => void;
  onOpenChange: (open: boolean) => void;
  onSelect: (applicationId: string) => void;
}) {
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(90dvh,52rem)] max-h-[calc(100dvh-1rem)] w-[95vw] max-w-5xl flex-col gap-0 overflow-hidden p-0 sm:w-[90vw] sm:max-w-5xl">
        <DialogHeader className="shrink-0 border-b px-4 py-4 pr-12 sm:px-6 sm:py-5">
          <DialogTitle>Toutes les candidatures</DialogTitle>
          <DialogDescription>
            {applications.length} candidature
            {applications.length === 1 ? '' : 's'} chargée
            {applications.length === 1 ? '' : 's'} pour cette mission.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          <ul className="space-y-3">
            {applications.map((application) => (
              <MissionApplicationCard
                key={application.id}
                application={application}
                isSelecting={isSelecting}
                onSelect={onSelect}
              />
            ))}
          </ul>
        </div>
        <div className="shrink-0 border-t bg-background p-4 sm:px-6">
          {hasNextPage ? (
            <div className="space-y-2">
              <Button
                variant="outline"
                className="min-h-11 w-full"
                disabled={isFetchingNextPage}
                onClick={onLoadMore}
              >
                {isFetchingNextPage
                  ? 'Chargement…'
                  : isFetchNextPageError
                    ? 'Réessayer de charger'
                    : 'Afficher les candidatures suivantes'}
              </Button>
              {isFetchNextPageError && (
                <p
                  className="text-center text-sm text-destructive"
                  role="alert"
                >
                  {getErrorMessage(
                    error,
                    'Impossible de charger les candidatures suivantes.',
                  )}
                </p>
              )}
            </div>
          ) : (
            <p className="text-center text-sm text-muted-foreground">
              Toutes les candidatures disponibles sont affichées.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
