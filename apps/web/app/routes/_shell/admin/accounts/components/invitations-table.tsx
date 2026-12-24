import type { InvitationSummary } from '@nutrilink/api/schemas';
import { Button } from '@nutrilink/ui/components/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@nutrilink/ui/components/table';
import { cn } from '@nutrilink/ui/lib/utils';
import { ChevronRight, MailPlus, UserPlus } from 'lucide-react';
import { motion } from 'motion/react';

import { formatRelative } from '~/lib/format';
import { USER_ROLE_META } from '~/lib/ui-meta';
import { TooltipIconButton } from '~/routes/_shell/components/tooltip-icon-button';

import { EmptyState } from '../../../components/empty-state';
import { StatusBadge } from '../../../components/status-badge';
import { TablePagination } from '../../../components/table-pagination';
import {
  getInvitationStatus,
  INVITATION_STATUS_META,
} from '../invitations.types';

type InvitationsTableProps = {
  invitations: InvitationSummary[];
  isPending: boolean;
  isError: boolean;
  errorMessage: string | null;
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  selectedInvitationId: string | null;
  onSelectInvitation: (invitation: InvitationSummary) => void;
  onResend: (invitation: InvitationSummary) => void;
  isResending: boolean;
  onRevoke: (invitation: InvitationSummary) => void;
  onInvite: () => void;
};

export function InvitationsTable({
  invitations,
  isPending,
  isError,
  errorMessage,
  page,
  pageCount,
  pageSize,
  total,
  onRetry,
  onPageChange,
  onPageSizeChange,
  selectedInvitationId,
  onSelectInvitation,
  onResend,
  isResending,
  onRevoke,
  onInvite,
}: InvitationsTableProps) {
  return (
    <section aria-label="Invitations envoyées">
      <h2 className="mb-3 font-display text-lg font-semibold">Invitations</h2>

      {isPending ? (
        <div className="overflow-hidden rounded-xl border bg-card">
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            Chargement des invitations…
          </p>
        </div>
      ) : isError ? (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="flex flex-col items-center gap-3 px-4 py-6 text-center">
            <p className="text-sm text-muted-foreground">
              {errorMessage ?? 'Impossible de charger les invitations.'}
            </p>
            <Button variant="outline" size="sm" onClick={onRetry}>
              Réessayer
            </Button>
          </div>
        </div>
      ) : invitations.length === 0 ? (
        <EmptyState
          compact
          icon={MailPlus}
          title="Aucune invitation envoyée"
          description="La plateforme est fermée · chaque nouvel accès passe par une invitation."
          action={
            <Button variant="outline" className="gap-2" onClick={onInvite}>
              <UserPlus className="size-4" aria-hidden />
              Inviter un utilisateur
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableHead className="font-semibold">Email</TableHead>
                <TableHead className="hidden font-semibold lg:table-cell">
                  Rôle
                </TableHead>
                <TableHead className="font-semibold">Statut</TableHead>
                <TableHead className="hidden font-semibold sm:table-cell">
                  Envoyée
                </TableHead>

                <TableHead className="hidden font-semibold md:table-cell"></TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {invitations.map((invitation, i) => {
                const status = getInvitationStatus(invitation);
                const statusMeta = INVITATION_STATUS_META[status];
                const role = USER_ROLE_META[invitation.role];

                return (
                  <motion.tr
                    key={invitation.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.03 }}
                    className={cn(
                      'cursor-pointer border-b transition-colors hover:bg-muted/40',
                      invitation.id === selectedInvitationId && 'bg-muted/40',
                    )}
                    onClick={() => onSelectInvitation(invitation)}
                    aria-label={`Ouvrir le détail de l'invitation à ${invitation.email}`}
                  >
                    <TableCell className="max-w-36 truncate font-medium sm:max-w-56">
                      {invitation.email}
                    </TableCell>
                    <TableCell className="hidden text-xs text-muted-foreground lg:table-cell">
                      <StatusBadge
                        label={`${role.label}`}
                        tone={role.tone}
                        dot={false}
                      />
                    </TableCell>

                    <TableCell>
                      <StatusBadge
                        label={statusMeta.label}
                        tone={statusMeta.tone}
                        className="shrink-0"
                      />
                    </TableCell>
                    <TableCell className="hidden text-xs text-muted-foreground sm:table-cell">
                      {formatRelative(invitation.createdAt)}
                    </TableCell>
                    <TableCell className="text-right hidden lg:table-cell">
                      {status === 'pending' && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="hidden h-8 shrink-0 text-emerald-700 hover:text-emerald-800 sm:inline-flex dark:text-emerald-400"
                            disabled={isResending}
                            onClick={(event) => {
                              event.stopPropagation();
                              onResend(invitation);
                            }}
                          >
                            Renvoyer
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="hidden h-8 shrink-0 text-rose-700 hover:text-rose-800 sm:inline-flex dark:text-rose-400"
                            disabled={isResending}
                            onClick={(event) => {
                              event.stopPropagation();
                              onRevoke(invitation);
                            }}
                          >
                            Révoquer
                          </Button>
                        </>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <TooltipIconButton
                        icon={ChevronRight}
                        onClick={() => onSelectInvitation(invitation)}
                        label={`Ouvrir le détail de l'invitation à ${invitation.email}`}
                      />
                    </TableCell>
                  </motion.tr>
                );
              })}
            </TableBody>
          </Table>
          <TablePagination
            page={page}
            pageCount={pageCount}
            pageSize={pageSize}
            total={total}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
            label="invitation"
          />
        </div>
      )}
    </section>
  );
}
