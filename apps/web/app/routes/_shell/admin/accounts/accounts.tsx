import type { InvitationSummary } from '@nutrilink/api/schemas';
import { Button } from '@nutrilink/ui/components/button';
import { toast } from '@nutrilink/ui/components/toast';
import { UserPlus } from 'lucide-react';
import { useState } from 'react';

import { useSession } from '~/lib/auth-client';
import { getErrorMessage } from '~/lib/error';

import { PageHeader } from '../../components/page-header';
import { AccountDetailSheet } from './components/account-detail-sheet';
import { AccountsFilterBar } from './components/accounts-filters';
import { AccountsTable } from './components/accounts-table';
import { InvitationDetailSheet } from './components/invitation-detail-sheet';
import { InvitationRevokeDialog } from './components/invitation-revoke-dialog';
import { InvitationsTable } from './components/invitations-table';
import { InviteDialog } from './components/invite-dialog';
import { useAccountsList } from './hooks/use-accounts-list';
import { useInvitationActions } from './hooks/use-invitation-actions';
import { useInvitationsList } from './hooks/use-invitations-list';

export default function AccountsScreen() {
  const list = useAccountsList();
  const invitations = useInvitationsList();
  const { resend } = useInvitationActions();
  const { data: session } = useSession();
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    null,
  );
  const [selectedInvitationId, setSelectedInvitationId] = useState<
    string | null
  >(null);
  const [revokeInvitationId, setRevokeInvitationId] = useState<string | null>(
    null,
  );
  const [inviteOpen, setInviteOpen] = useState(false);

  const filtersActive = Boolean(
    list.filters.search || list.filters.role || list.filters.status,
  );
  const currentUserId = session?.user.id;
  const selectedAccount = list.accounts.find(
    (account) => account.id === selectedAccountId,
  );
  const selectedInvitation = invitations.invitations.find(
    (invitation) => invitation.id === selectedInvitationId,
  );
  const revokeInvitation = invitations.invitations.find(
    (invitation) => invitation.id === revokeInvitationId,
  );

  const requestRevoke = (id: string) => {
    setSelectedInvitationId(null);
    setRevokeInvitationId(id);
  };

  const handleResend = (invitation: InvitationSummary) => {
    resend.mutate(invitation.id, {
      onSuccess: ({ emailSent }) => {
        toast.add({
          type: emailSent ? 'success' : 'warning',
          title: emailSent
            ? 'Invitation renvoyée'
            : 'Lien renouvelé, email non envoyé',
          description: emailSent
            ? `Un nouveau lien a été envoyé à ${invitation.email}.`
            : `Le lien de ${invitation.email} a été renouvelé mais l'email n'a pas pu être envoyé.`,
        });
      },
      onError: (error) => {
        toast.add({
          type: 'error',
          title: 'Renvoi impossible',
          description: getErrorMessage(error, 'Le serveur a refusé ce renvoi.'),
        });
      },
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Comptes"
        description="Gestion des accès à la plateforme fermée · invitations, vérifications professionnelles et statuts."
        actions={
          <Button className="h-11 gap-2" onClick={() => setInviteOpen(true)}>
            <UserPlus className="size-4" aria-hidden />
            Inviter un utilisateur
          </Button>
        }
      />

      <AccountsFilterBar
        filters={list.filters}
        shown={list.accounts.length}
        total={list.total}
        onSearchChange={list.setSearch}
        onRoleChange={list.setRole}
        onStatusChange={list.setStatus}
        onReset={list.resetFilters}
      />

      <AccountsTable
        accounts={list.accounts}
        currentUserId={currentUserId}
        selectedAccountId={selectedAccountId}
        onSelectAccount={setSelectedAccountId}
        isPending={list.isPending}
        isError={list.isError}
        errorMessage={list.errorMessage}
        filtersActive={filtersActive}
        page={list.page}
        pageCount={list.pageCount}
        pageSize={list.limit}
        total={list.total}
        onRetry={() => void list.refetch()}
        onPageChange={list.goToPage}
        onPageSizeChange={list.setPageSize}
      />

      <InvitationsTable
        invitations={invitations.invitations}
        isPending={invitations.isPending}
        isError={invitations.isError}
        errorMessage={invitations.errorMessage}
        page={invitations.page}
        pageCount={invitations.pageCount}
        pageSize={invitations.limit}
        total={invitations.total}
        onRetry={() => void invitations.refetch()}
        onPageChange={invitations.goToPage}
        onPageSizeChange={invitations.setPageSize}
        selectedInvitationId={selectedInvitationId}
        onSelectInvitation={(invitation) =>
          setSelectedInvitationId(invitation.id)
        }
        onResend={handleResend}
        isResending={resend.isPending}
        onRevoke={(invitation) => requestRevoke(invitation.id)}
        onInvite={() => setInviteOpen(true)}
      />

      {selectedInvitation && (
        <InvitationDetailSheet
          invitation={selectedInvitation}
          onClose={() => setSelectedInvitationId(null)}
          onResend={handleResend}
          isResending={resend.isPending}
          onRevoke={(invitation) => requestRevoke(invitation.id)}
        />
      )}

      {selectedAccount && (
        <AccountDetailSheet
          account={selectedAccount}
          isSelf={selectedAccount.id === currentUserId}
          onClose={() => setSelectedAccountId(null)}
        />
      )}

      <InviteDialog open={inviteOpen} onOpenChange={setInviteOpen} />

      <InvitationRevokeDialog
        invitation={revokeInvitation ?? null}
        onClose={() => setRevokeInvitationId(null)}
      />
    </div>
  );
}
