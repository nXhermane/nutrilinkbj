import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@nutrilink/ui/components/table';
import { Printer } from 'lucide-react';

import { formatHistoryDate } from '~/lib/format';
import { StatusBadge } from '~/routes/_shell/components/status-badge';

import type { PharmacyHistoryPrintsData } from '../history.queries';
import {
  HistoryPagination,
  type CursorPaginationState,
} from './history-pagination';
import { HistoryQueryState } from './history-query-state';

interface PrintHistoryProps {
  data: PharmacyHistoryPrintsData | undefined;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  onRetry: () => void;
  pagination: CursorPaginationState;
}

export function PrintHistory({
  data,
  isPending,
  isError,
  isFetching,
  onRetry,
  pagination,
}: PrintHistoryProps) {
  const total = data?.pagination.total ?? 0;
  const nextCursor = data?.nextCursor;

  return (
    <HistoryQueryState
      isPending={isPending}
      isError={isError}
      isEmpty={data?.items.length === 0}
      icon={Printer}
      loadingTitle="Chargement des impressions..."
      errorTitle="Impossible de charger les impressions"
      emptyTitle="Aucune impression"
      emptyDescription="Aucun exemplaire imprimé pour le moment."
      onRetry={onRetry}
    >
      <>
        <div
          className="hidden max-h-96 overflow-auto rounded-xl border md:block"
          aria-busy={isFetching}
        >
          <Table aria-label="Historique des impressions">
            <TableHeader>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableHead className="font-semibold">Plan</TableHead>
                <TableHead className="font-semibold">Exemplaire</TableHead>
                <TableHead className="font-semibold">
                  Filigrane appliqué
                </TableHead>
                <TableHead className="font-semibold">Remise</TableHead>
                <TableHead className="text-right font-semibold">Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.items.map((print) => (
                <TableRow key={print.id}>
                  <TableCell className="font-mono text-xs">
                    {print.planNumber}
                  </TableCell>
                  <TableCell className="font-mono text-xs font-semibold">
                    Exemplaire n°{print.copyNumber}
                  </TableCell>
                  <TableCell className="max-w-[260px] truncate text-xs text-muted-foreground">
                    {print.appliedWatermark}
                  </TableCell>
                  <TableCell>
                    {print.deliveredToPatient ? (
                      <StatusBadge label="Remis" tone="positive" />
                    ) : (
                      <StatusBadge label="En attente" tone="warning" />
                    )}
                  </TableCell>
                  <TableCell className="text-right text-xs text-muted-foreground">
                    {formatHistoryDate(print.deliveredAt ?? print.createdAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <HistoryPagination
          pagination={pagination}
          total={total}
          nextCursor={nextCursor}
          isFetching={isFetching}
          label="exemplaire"
          className="hidden md:flex"
        />

        <div className="space-y-3 md:hidden" aria-busy={isFetching}>
          {data?.items.map((print) => (
            <div key={print.id} className="rounded-xl border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-xs">{print.planNumber}</p>
                  <p className="mt-0.5 font-mono text-xs font-semibold">
                    Exemplaire n°{print.copyNumber}
                  </p>
                </div>
                {print.deliveredToPatient ? (
                  <StatusBadge label="Remis" tone="positive" />
                ) : (
                  <StatusBadge label="En attente" tone="warning" />
                )}
              </div>
              <p className="mt-2 break-words text-xs text-muted-foreground">
                {print.appliedWatermark}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                {print.deliveredAt
                  ? `Remis le ${formatHistoryDate(print.deliveredAt)}`
                  : `Imprimé le ${formatHistoryDate(print.createdAt)}`}
              </p>
            </div>
          ))}
          <HistoryPagination
            pagination={pagination}
            total={total}
            nextCursor={nextCursor}
            isFetching={isFetching}
            label="exemplaire"
            className="rounded-xl border bg-card md:hidden"
          />
        </div>
      </>
    </HistoryQueryState>
  );
}
