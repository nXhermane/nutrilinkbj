import type { InvitationSummary } from '@nutrilink/api/schemas';
import { Badge } from '@nutrilink/ui/components/badge';
import { Button } from '@nutrilink/ui/components/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@nutrilink/ui/components/sheet';
import { cn } from '@nutrilink/ui/lib/utils';
import { MailPlus } from 'lucide-react';

import { formatRelative } from '~/lib/format';
import { USER_ROLE_META } from '~/lib/ui-meta';

import { StatusBadge } from '../../../components/status-badge';
import {
  getInvitationStatus,
  INVITATION_STATUS_META,
} from '../invitations.types';

const INACTIVE_MESSAGES = {
  accepted:
    'Cette invitation a été acceptée · le compte correspondant est actif.',
  revoked:
    "Cette invitation a été révoquée · le lien d'activation n'est plus valide.",
  expired:
    "Cette invitation a expiré · le lien d'activation n'est plus valide.",
} as const;

export function InvitationDetailSheet({
  invitation,
  onClose,
  onResend,
  isResending,
  onRevoke,
}: {
  invitation: InvitationSummary;
  onClose: () => void;
  onResend: (invitation: InvitationSummary) => void;
  isResending: boolean;
  onRevoke: (invitation: InvitationSummary) => void;
}) {
  const status = getInvitationStatus(invitation);
  const statusMeta = INVITATION_STATUS_META[status];
  const role = USER_ROLE_META[invitation.role];

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side="right"
        className={cn(
          'flex flex-col gap-0 overflow-hidden p-0',
          'inset-y-2! right-2! h-[calc(100%-1rem)] w-[26rem] rounded-2xl sm:max-w-[26rem]! md:w-[28rem]',
          'max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:h-[88dvh] max-md:w-full! max-md:rounded-b-none max-md:rounded-t-2xl',
        )}
      >
        <SheetHeader className="space-y-1.5 border-b bg-gradient-to-br from-emerald-50/80 to-transparent px-4 py-4 text-left dark:from-emerald-950/40">
          <SheetTitle className="flex items-center gap-2 font-display text-base">
            <MailPlus className="size-4 text-emerald-600" aria-hidden />
            Invitation
          </SheetTitle>
          <SheetDescription className="truncate text-xs text-muted-foreground">
            {invitation.email}
          </SheetDescription>
          <div className="flex flex-wrap items-center gap-1.5 pr-6">
            <Badge variant="outline" className="gap-1">
              {role.label}
            </Badge>
            <StatusBadge label={statusMeta.label} tone={statusMeta.tone} />
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <dl className="space-y-3 rounded-xl border bg-card p-4 text-sm">
            <div className="flex items-start justify-between gap-4">
              <dt className="shrink-0 text-xs text-muted-foreground">
                Email destinataire
              </dt>
              <dd className="min-w-0 break-all text-right text-sm font-medium">
                {invitation.email}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="shrink-0 text-xs text-muted-foreground">
                Rôle attribué
              </dt>
              <dd className="text-right text-sm font-medium">{role.label}</dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="shrink-0 text-xs text-muted-foreground">
                Envoyée
              </dt>
              <dd className="text-right text-sm font-medium">
                {formatRelative(invitation.createdAt)}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="shrink-0 text-xs text-muted-foreground">Statut</dt>
              <dd className="text-right text-sm font-medium">
                {statusMeta.label}
              </dd>
            </div>
          </dl>

          {status === 'pending' ? (
            <>
              <div className="mt-5">
                <Button
                  variant="outline"
                  className="h-11 w-full gap-2 border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900/60 dark:text-emerald-400 dark:hover:bg-emerald-950/30"
                  disabled={isResending}
                  onClick={() => onResend(invitation)}
                >
                  Renvoyer l'invitation
                </Button>
                <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                  Un nouveau lien sera envoyé à {invitation.email} ; le
                  précédent cessera de fonctionner.
                </p>
              </div>
              <div className="mt-5">
                <Button
                  variant="outline"
                  className="h-11 w-full gap-2 border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/30"
                  disabled={isResending}
                  onClick={() => onRevoke(invitation)}
                >
                  Révoquer l'invitation
                </Button>
                <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                  Le lien d'activation reçu par le destinataire cessera
                  immédiatement de fonctionner.
                </p>
              </div>
            </>
          ) : (
            <p className="mt-5 rounded-xl border border-dashed bg-muted/30 p-3.5 text-xs leading-relaxed text-muted-foreground">
              {INACTIVE_MESSAGES[status]}
            </p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
