import type { CreateInvitationInput } from '@nutrilink/api/schemas';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export async function createInvitation(input: CreateInvitationInput) {
  return unwrap(await api.admin.invitations.post(input));
}

export async function resendInvitation(invitationId: string) {
  return unwrap(
    await api.admin.invitations({ id: invitationId }).resend.post(),
  );
}

export async function revokeInvitation(invitationId: string) {
  return unwrap(
    await api.admin.invitations({ id: invitationId }).revoke.post(),
  );
}
