import { Badge } from '@nutrilink/ui/components/badge';
import { Button } from '@nutrilink/ui/components/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@nutrilink/ui/components/table';
import { RotateCcw, ScrollText, SearchX } from 'lucide-react';

import { formatHistoryDate } from '~/lib/format';

import { TableEmptyRow } from '../../../components/table-empty-row';
import { TablePagination } from '../../../components/table-pagination';
import { auditActionLabel, type AuditLog } from '../audit.types';

type AuditTableProps = {
  auditLogs: AuditLog[];
  isPending: boolean;
  isError: boolean;
  errorMessage: string | null;
  searchActive: boolean;
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onResetSearch: () => void;
  onSelect: (log: AuditLog) => void;
};

const COLUMNS = 5;

export const AuditTable = ({
  auditLogs,
  isPending,
  isError,
  errorMessage,
  searchActive,
  page,
  pageCount,
  pageSize,
  total,
  onRetry,
  onPageChange,
  onPageSizeChange,
  onResetSearch,
  onSelect,
}: AuditTableProps) => (
  <div className="overflow-hidden rounded-xl border bg-card">
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50 hover:bg-muted/50">
            <TableHead className="w-36 whitespace-nowrap font-semibold">
              Horodatage
            </TableHead>
            <TableHead className="w-52 font-semibold">Action</TableHead>
            <TableHead className="font-semibold">Ressource</TableHead>
            <TableHead className="hidden font-semibold sm:table-cell">
              Auteur
            </TableHead>
            <TableHead className="hidden text-right font-semibold lg:table-cell">
              IP
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {auditLogs.map((log) => (
            <TableRow
              key={log.id}
              tabIndex={0}
              aria-label={`Ouvrir le détail de ${auditActionLabel(log.action)} sur ${log.resource}`}
              className="cursor-pointer transition-colors hover:bg-muted/40 focus-visible:bg-muted/40"
              onClick={() => onSelect(log)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onSelect(log);
                }
              }}
            >
              <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                {formatHistoryDate(log.timestamp)}
              </TableCell>
              <TableCell>
                <Badge
                  variant="secondary"
                  className="font-mono text-[11px] font-medium"
                >
                  {auditActionLabel(log.action)}
                </Badge>
              </TableCell>
              <TableCell className="max-w-64 font-mono text-xs">
                <ScrollText
                  className="mr-1 inline size-3.5 text-muted-foreground"
                  aria-hidden
                />
                <span>{log.resource}</span>
              </TableCell>
              <TableCell className="hidden max-w-48 truncate text-xs sm:table-cell">
                {log.author?.email ?? 'Système'}
              </TableCell>
              <TableCell className="hidden whitespace-nowrap text-right font-mono text-xs text-muted-foreground lg:table-cell">
                {log.ipAddress}
              </TableCell>
            </TableRow>
          ))}

          {isPending && (
            <TableEmptyRow
              colSpan={COLUMNS}
              message="Chargement du journal d’audit…"
            />
          )}
          {!isPending && isError && (
            <TableEmptyRow
              colSpan={COLUMNS}
              message={
                errorMessage ?? 'Impossible de charger le journal d’audit.'
              }
              action={
                <Button variant="outline" size="sm" onClick={onRetry}>
                  Réessayer
                </Button>
              }
            />
          )}
          {!isPending && !isError && auditLogs.length === 0 && (
            <TableEmptyRow
              colSpan={COLUMNS}
              icon={SearchX}
              message={
                searchActive
                  ? 'Aucune entrée du journal ne correspond à cette recherche.'
                  : 'Aucune entrée dans le journal d’audit.'
              }
              action={
                searchActive ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-2"
                    onClick={onResetSearch}
                  >
                    <RotateCcw className="size-4" aria-hidden />
                    Effacer la recherche
                  </Button>
                ) : undefined
              }
            />
          )}
        </TableBody>
      </Table>
    </div>
    <TablePagination
      page={page}
      pageCount={pageCount}
      pageSize={pageSize}
      total={total}
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
      label="entrée"
    />
  </div>
);
