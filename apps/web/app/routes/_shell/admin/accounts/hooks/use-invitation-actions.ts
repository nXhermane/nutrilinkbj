import { useMutation, useQueryClient } from '@tanstack/react-query';

import { accountsQueryKeys } from '../accounts.queries';
import {
  createInvitation,
  resendInvitation,
  revokeInvitation,
} from '../invitations.mutations';
import { invitationsQueryKeys } from '../invitations.queries';

export function useInvitationActions() {
  const queryClient = useQueryClient();
  const invalidateInvitations = () => {
    queryClient.invalidateQueries({ queryKey: invitationsQueryKeys.all });
    queryClient.invalidateQueries({ queryKey: accountsQueryKeys.all });
  };

  const create = useMutation({
    mutationFn: createInvitation,
    onSettled: invalidateInvitations,
  });

  const resend = useMutation({
    mutationFn: resendInvitation,
    onSettled: invalidateInvitations,
  });

  const revoke = useMutation({
    mutationFn: revokeInvitation,
    onSettled: invalidateInvitations,
  });

  return { create, resend, revoke };
}
