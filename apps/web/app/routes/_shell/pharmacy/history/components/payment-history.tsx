import { Badge } from '@nutrilink/ui/components/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@nutrilink/ui/components/table';
import { Banknote } from 'lucide-react';

import { formatHistoryDate } from '~/lib/format';
import { PAYMENT_METHOD_LABELS } from '~/lib/ui-meta';
import { MoneyFCFA } from '~/routes/_shell/components/money-fcfa';
import { StatusBadge } from '~/routes/_shell/components/status-badge';

import { PaymentStatusBadge } from '../../components/pharmacy-status-badge';
import type { PharmacyHistoryPaymentsData } from '../history.queries';
import {
  HistoryPagination,
  type CursorPaginationState,
} from './history-pagination';
import { HistoryQueryState } from './history-query-state';

interface PaymentHistoryProps {
  data: PharmacyHistoryPaymentsData | undefined;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  onRetry: () => void;
  pagination: CursorPaginationState;
}

export function PaymentHistory({
  data,
  isPending,
  isError,
  isFetching,
  onRetry,
  pagination,
}: PaymentHistoryProps) {
  const total = data?.pagination.total ?? 0;
  const nextCursor = data?.nextCursor;

  return (
    <HistoryQueryState
      isPending={isPending}
      isError={isError}
      isEmpty={data?.items.length === 0}
      icon={Banknote}
      loadingTitle="Chargement des paiements..."
      errorTitle="Impossible de charger les paiements"
      emptyTitle="Aucun paiement"
      emptyDescription="Aucun paiement encaissé pour le moment."
      onRetry={onRetry}
    >
      <>
        <div
          className="hidden max-h-96 overflow-auto rounded-xl border md:block"
          aria-busy={isFetching}
        >
          <Table aria-label="Historique des paiements">
            <TableHeader>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableHead className="font-semibold">Reçu</TableHead>
                <TableHead className="font-semibold">Mission</TableHead>
                <TableHead className="font-semibold">Montant</TableHead>
                <TableHead className="font-semibold">Méthode</TableHead>
                <TableHead className="font-semibold">Statut</TableHead>
                <TableHead className="text-right font-semibold">Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.items.map((payment) => (
                <TableRow key={payment.id}>
                  <TableCell className="font-mono text-xs">
                    {payment.receiptReference ?? '·'}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {payment.missionNumber}
                  </TableCell>
                  <TableCell>
                    <MoneyFCFA
                      amount={payment.totalAmount}
                      size="sm"
                      animateOnMount={false}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge
                        label={
                          PAYMENT_METHOD_LABELS[payment.paymentMethod].label
                        }
                        tone={PAYMENT_METHOD_LABELS[payment.paymentMethod].tone}
                        dot={false}
                      />
                      {payment.isReprint && (
                        <Badge
                          variant="outline"
                          className="border-amber-200 bg-amber-100 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300"
                        >
                          Duplicata
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <PaymentStatusBadge status={payment.status} />
                  </TableCell>
                  <TableCell className="text-right text-xs text-muted-foreground">
                    {formatHistoryDate(payment.paidAt ?? payment.createdAt)}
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
          label="paiement"
          className="hidden md:flex"
        />

        <div className="space-y-3 md:hidden" aria-busy={isFetching}>
          {data?.items.map((payment) => (
            <div key={payment.id} className="rounded-xl border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-muted-foreground">
                    {payment.receiptReference ?? '·'}
                  </p>
                  <p className="mt-0.5 font-mono text-xs">
                    {payment.missionNumber}
                  </p>
                </div>
                <MoneyFCFA
                  amount={payment.totalAmount}
                  size="sm"
                  animateOnMount={false}
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <StatusBadge
                  label={PAYMENT_METHOD_LABELS[payment.paymentMethod].label}
                  tone={PAYMENT_METHOD_LABELS[payment.paymentMethod].tone}
                  dot={false}
                />
                {payment.isReprint && (
                  <Badge
                    variant="outline"
                    className="border-amber-200 bg-amber-100 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300"
                  >
                    Duplicata
                  </Badge>
                )}
                <PaymentStatusBadge status={payment.status} />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {formatHistoryDate(payment.paidAt ?? payment.createdAt)}
              </p>
            </div>
          ))}
          <HistoryPagination
            pagination={pagination}
            total={total}
            nextCursor={nextCursor}
            isFetching={isFetching}
            label="paiement"
            className="rounded-xl border bg-card md:hidden"
          />
        </div>
      </>
    </HistoryQueryState>
  );
}
