import type { AccountSummary } from '@nutrilink/api/schemas';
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
import { ChevronRight, SearchX, User, UsersRound } from 'lucide-react';
import { motion } from 'motion/react';

import { formatRelative } from '~/lib/format';
import { USER_ROLE_META } from '~/lib/ui-meta';

import {
  StatusBadge,
  UserStatusBadge,
  VerifiedBadge,
} from '../../../components/status-badge';
import { TableEmptyRow } from '../../../components/table-empty-row';
import { TablePagination } from '../../../components/table-pagination';
import { TooltipIconButton } from '../../../components/tooltip-icon-button';

const COLUMNS = 7;

type AccountsTableProps = {
  accounts: AccountSummary[];
  currentUserId: string | undefined;
  selectedAccountId: string | null;
  onSelectAccount: (accountId: string) => void;
  isPending: boolean;
  isError: boolean;
  errorMessage: string | null;
  filtersActive: boolean;
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
};

export const AccountsTable = ({
  accounts,
  currentUserId,
  selectedAccountId,
  onSelectAccount,
  isPending,
  isError,
  errorMessage,
  filtersActive,
  page,
  pageCount,
  pageSize,
  total,
  onRetry,
  onPageChange,
  onPageSizeChange,
}: AccountsTableProps) => {
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50 hover:bg-muted/50">
            <TableHead className="font-semibold">Email</TableHead>
            <TableHead className="hidden font-semibold sm:table-cell">
              Rôle
            </TableHead>
            <TableHead className="font-semibold">Statut</TableHead>
            <TableHead className="hidden font-semibold lg:table-cell">
              Vérifié
            </TableHead>
            <TableHead className="hidden font-semibold md:table-cell">
              Dernière connexion
            </TableHead>
            <TableHead className="hidden font-semibold md:table-cell">
              Créé
            </TableHead>
            <TableHead className="w-12" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {accounts.map((account, i) => {
            const role = USER_ROLE_META[account.role] ?? {
              label: 'User',
              emoji: '⚙️',
              icon: User,
              home: '/',
              tone: 'neutral',
            };

            return (
              <motion.tr
                key={account.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
                className={cn(
                  'cursor-pointer border-b transition-colors hover:bg-muted/40',
                  account.id === selectedAccountId && 'bg-muted/40',
                )}
                onClick={() => onSelectAccount(account.id)}
                aria-label={`Ouvrir le détail du compte ${account.email}`}
              >
                <TableCell className="max-w-36 truncate font-medium sm:max-w-56">
                  {account.email}
                  {account.id === currentUserId && (
                    <span className="ml-2 text-xs text-muted-foreground">
                      (vous)
                    </span>
                  )}
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  <StatusBadge
                    label={`${role.label}`}
                    tone={role.tone}
                    dot={false}
                  />
                </TableCell>
                <TableCell>
                  <UserStatusBadge status={account.status} />
                </TableCell>
                <TableCell className="hidden lg:table-cell">
                  <VerifiedBadge
                    role={account.role}
                    verified={account.verified}
                  />
                </TableCell>
                <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
                  {account.lastLoginAt
                    ? formatRelative(account.lastLoginAt)
                    : '·'}
                </TableCell>
                <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
                  {formatRelative(account.createdAt)}
                </TableCell>
                <TableCell className="text-right">
                  <TooltipIconButton
                    label={`Ouvrir le détail du compte ${account.email}`}
                    icon={ChevronRight}
                    onClick={() => onSelectAccount(account.id)}
                  />
                </TableCell>
              </motion.tr>
            );
          })}

          {isPending && (
            <TableEmptyRow
              colSpan={COLUMNS}
              message="Chargement des comptes…"
            />
          )}
          {!isPending && isError && (
            <TableEmptyRow
              colSpan={COLUMNS}
              message={errorMessage ?? 'Impossible de charger les comptes.'}
              action={
                <Button variant="outline" size="sm" onClick={onRetry}>
                  Réessayer
                </Button>
              }
            />
          )}
          {!isPending && !isError && accounts.length === 0 && (
            <TableEmptyRow
              colSpan={COLUMNS}
              icon={filtersActive ? SearchX : UsersRound}
              message={
                filtersActive
                  ? 'Aucun compte ne correspond aux filtres.'
                  : 'Aucun compte enregistré.'
              }
            />
          )}
        </TableBody>
      </Table>

      <TablePagination
        page={page}
        pageCount={pageCount}
        pageSize={pageSize}
        total={total}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
        label="compte"
      />
    </div>
  );
};
