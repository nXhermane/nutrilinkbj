import type {
  AccountStatusAction,
  AccountSummary,
} from '@nutrilink/api/schemas';
import { UserStatus } from '@nutrilink/database/enums';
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
import { Button } from '@nutrilink/ui/components/button';
import { toast } from '@nutrilink/ui/components/toast';
import { useState } from 'react';

import { getErrorMessage } from '~/lib/error';
import { USER_STATUS_META } from '~/lib/ui-meta';

import { useAccountActions } from '../hooks/use-account-actions';

const STATUS_ACTIONS: Record<UserStatus, AccountStatusAction[]> = {
  [UserStatus.ACTIVE]: ['suspend', 'revoke'],
  [UserStatus.SUSPENDED]: ['reactivate', 'revoke'],
  [UserStatus.INVITED]: [],
  [UserStatus.REVOKED]: [],
};

type ConfirmableAction = 'suspend' | 'revoke';

export function AccountActions({ account }: { account: AccountSummary }) {
  const [confirmAction, setConfirmAction] = useState<ConfirmableAction | null>(
    null,
  );
  const { changeStatus } = useAccountActions();
  const isBusy = changeStatus.isPending;

  const runStatus = (action: AccountStatusAction) => {
    changeStatus.mutate(
      { accountId: account.id, action },
      {
        onSuccess: (result) => {
          toast.add({
            type: 'success',
            title: `Compte ${USER_STATUS_META[result.status].label.toLowerCase()}`,
            description: `${account.email} est maintenant ${USER_STATUS_META[result.status].label.toLowerCase()}.`,
          });
        },
        onError: (error) => {
          toast.add({
            type: 'error',
            title: 'Modification de statut impossible',
            description: getErrorMessage(
              error,
              'Le serveur a refusé cette modification.',
            ),
          });
        },
      },
    );
  };

  const startAction = (action: AccountStatusAction) => {
    if (action === 'reactivate') {
      runStatus(action);
      return;
    }
    setConfirmAction(action);
  };

  const statusActions = STATUS_ACTIONS[account.status];

  return (
    <div className="mt-5">
      <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
        Actions d'administration
      </p>
      <div className="mt-3 space-y-2">
        {statusActions.includes('suspend') && (
          <Button
            variant="outline"
            className="h-11 w-full justify-start gap-2 border-amber-200 text-amber-800 hover:bg-amber-50 dark:border-amber-900/60 dark:text-amber-300 dark:hover:bg-amber-950/30"
            disabled={isBusy}
            onClick={() => startAction('suspend')}
          >
            Suspendre le compte
          </Button>
        )}
        {statusActions.includes('reactivate') && (
          <Button
            variant="outline"
            className="h-11 w-full justify-start gap-2"
            disabled={isBusy}
            onClick={() => startAction('reactivate')}
          >
            Réactiver le compte
          </Button>
        )}
        {statusActions.includes('revoke') && (
          <Button
            variant="outline"
            className="h-11 w-full justify-start gap-2 border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/30"
            disabled={isBusy}
            onClick={() => startAction('revoke')}
          >
            Révoquer l'accès
          </Button>
        )}
        {account.status === UserStatus.REVOKED && (
          <p className="rounded-xl border border-dashed bg-muted/30 p-3.5 text-xs leading-relaxed text-muted-foreground">
            Ce compte est révoqué · l'accès est définitivement fermé.
          </p>
        )}
      </div>

      <AlertDialog
        open={confirmAction !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction === 'revoke'
                ? 'Révoquer cet accès ?'
                : 'Suspendre ce compte ?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction === 'revoke'
                ? `L'accès de ${account.email} sera retiré définitivement. Cette action ne peut pas être annulée.`
                : `Le compte ${account.email} ne pourra plus se connecter tant qu'il n'a pas été réactivé.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isBusy}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              disabled={isBusy}
              onClick={() => {
                const action = confirmAction;
                setConfirmAction(null);
                if (action) runStatus(action);
              }}
            >
              Confirmer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
