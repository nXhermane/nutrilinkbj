import type { InvitationSummary } from '@nutrilink/api/schemas';

import type { BadgeTone } from '~/lib/ui-meta';

export type InvitationViewStatus =
  | 'pending'
  | 'accepted'
  | 'revoked'
  | 'expired';

export const INVITATION_STATUS_META: Record<
  InvitationViewStatus,
  { label: string; tone: BadgeTone }
> = {
  accepted: { label: 'Acceptée', tone: 'positive' },
  revoked: { label: 'Révoquée', tone: 'muted' },
  expired: { label: 'Expirée', tone: 'muted' },
  pending: { label: 'En attente', tone: 'info' },
};

export function getInvitationStatus(
  invitation: Pick<InvitationSummary, 'used' | 'revoked' | 'expired'>,
): InvitationViewStatus {
  if (invitation.used) return 'accepted';
  if (invitation.revoked) return 'revoked';
  if (invitation.expired) return 'expired';
  return 'pending';
}
