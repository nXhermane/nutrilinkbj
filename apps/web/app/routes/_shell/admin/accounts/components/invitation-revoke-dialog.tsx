import type { InvitationSummary } from '@nutrilink/api/schemas';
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
import { toast } from '@nutrilink/ui/components/toast';

import { getErrorMessage } from '~/lib/error';

import { useInvitationActions } from '../hooks/use-invitation-actions';

export function InvitationRevokeDialog({
  invitation,
  onClose,
}: {
  invitation: InvitationSummary | null;
  onClose: () => void;
}) {
  const { revoke } = useInvitationActions();

  const runRevoke = () => {
    if (!invitation) return;
    const target = invitation;

    revoke.mutate(target.id, {
      onSuccess: () => {
        onClose();
        toast.add({
          type: 'success',
          title: 'Invitation révoquée',
          description: `Le lien de ${target.email} n'est plus valide.`,
        });
      },
      onError: (error) => {
        toast.add({
          type: 'error',
          title: 'Révocation impossible',
          description: getErrorMessage(
            error,
            'Le serveur a refusé cette révocation.',
          ),
        });
      },
    });
  };

  return (
    <AlertDialog
      open={invitation !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Révoquer cette invitation ?</AlertDialogTitle>
          <AlertDialogDescription>
            {invitation
              ? `L'invitation de ${invitation.email} sera révoquée définitivement. Le lien d'activation ne fonctionnera plus ; il faudra créer une nouvelle invitation.`
              : null}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={revoke.isPending}>
            Annuler
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={revoke.isPending}
            className="bg-rose-700 text-white hover:bg-rose-800"
            onClick={runRevoke}
          >
            Révoquer définitivement
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
