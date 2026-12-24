import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@nutrilink/ui/components/alert-dialog';
import { AlertTriangle } from 'lucide-react';

import { formatFcfa } from '~/lib/format';

import {
  ApplicationNutritionistSummary,
  type MissionApplication,
} from './mission-application-card';

export function MissionApplicationSelectionDialog({
  application,
  isPending,
  onConfirm,
  onOpenChange,
}: {
  application: MissionApplication | undefined;
  isPending: boolean;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <AlertDialog open={application !== undefined} onOpenChange={onOpenChange}>
      <AlertDialogContent className="w-[92vw] data-[size=default]:max-w-md data-[size=default]:sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle>Confirmer la sélection ?</AlertDialogTitle>
          <AlertDialogDescription>
            Vérifiez le candidat et le tarif avant de confirmer son choix pour
            cette mission.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {application && (
          <div className="mt-4 space-y-3">
            <div className="rounded-xl border bg-card p-4">
              <ApplicationNutritionistSummary
                nutritionist={application.nutritionist}
              />
              <div className="mt-4 border-t pt-3">
                <p className="text-xs text-muted-foreground">
                  Tarif fixé pour la mission
                </p>
                <p className="mt-1 text-lg font-semibold text-foreground">
                  {formatFcfa(application.proposedPrice)}
                </p>
              </div>
            </div>
            <div className="flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <p>
                Les autres candidatures encore soumises seront refusées
                automatiquement.
              </p>
            </div>
          </div>
        )}
        <AlertDialogFooter className="mt-5">
          <AlertDialogCancel disabled={isPending}>Annuler</AlertDialogCancel>
          <AlertDialogAction
            disabled={!application || isPending}
            onClick={onConfirm}
          >
            {isPending ? 'Sélection en cours…' : 'Confirmer le choix'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
