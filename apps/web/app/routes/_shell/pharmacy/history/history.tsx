import { Button } from '@nutrilink/ui/components/button';
import { Spinner } from '@nutrilink/ui/components/spinner';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@nutrilink/ui/components/tabs';
import { useQuery } from '@tanstack/react-query';
import { Banknote, RefreshCw } from 'lucide-react';
import { useState } from 'react';

import { EmptyState } from '~/routes/_shell/components/empty-state';
import { PageHeader } from '~/routes/_shell/components/page-header';

import { useIsApproved } from '../hooks/use-is-approved';
import { meQueryOptions } from '../pharmacy.queries';
import { HistoryMetrics } from './components/history-metrics';
import { useCursorPagination } from './components/history-pagination';
import { PaymentHistory } from './components/payment-history';
import { PrintHistory } from './components/print-history';
import { pharmacyHistoryOptions } from './history.queries';

export default function PharmacyHistory() {
  const {
    data: profile,
    isError: profileError,
    isPending: profilePending,
    refetch: refetchProfile,
  } = useQuery(meQueryOptions);
  const isApproved = useIsApproved();
  const [tab, setTab] = useState<'payments' | 'prints'>('payments');
  const paymentsPagination = useCursorPagination();
  const printsPagination = useCursorPagination();
  const queryEnabled = isApproved === true;

  const paymentsQuery = useQuery({
    ...pharmacyHistoryOptions.payments(
      paymentsPagination.pageSize,
      paymentsPagination.cursor,
    ),
    enabled: queryEnabled,
  });
  const printsQuery = useQuery({
    ...pharmacyHistoryOptions.prints(
      printsPagination.pageSize,
      printsPagination.cursor,
    ),
    enabled: queryEnabled,
  });
  const metricsQuery = useQuery({
    ...pharmacyHistoryOptions.metrics(),
    enabled: queryEnabled,
  });

  const pageHeader = (
    <PageHeader
      title="Historique"
      description={`Opérations enregistrées au comptoir de ${profile?.pharmacy?.name ?? 'votre officine'} · paiements et exemplaires imprimés.`}
    />
  );

  if (profilePending) {
    return (
      <div>
        {pageHeader}
        <EmptyState
          iconComponent={<Spinner />}
          title="Chargement de l’historique..."
        />
      </div>
    );
  }

  if (profileError) {
    return (
      <div>
        {pageHeader}
        <EmptyState
          icon={Banknote}
          title="Impossible de charger votre officine"
          description="Vérifiez votre connexion et réessayez."
          action={
            <Button
              variant="outline"
              className="gap-2"
              onClick={() => void refetchProfile()}
            >
              <RefreshCw className="size-4" aria-hidden />
              Réessayer
            </Button>
          }
        />
      </div>
    );
  }

  if (!isApproved) {
    return (
      <div>
        {pageHeader}
        <EmptyState
          icon={Banknote}
          title="Historique indisponible"
          description="L’historique sera accessible après l’approbation de votre officine."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {pageHeader}
      <HistoryMetrics
        data={metricsQuery.data}
        isError={metricsQuery.isError}
        onRetry={() => void metricsQuery.refetch()}
      />
      <Tabs
        value={tab}
        onValueChange={(value) => {
          if (value === 'payments' || value === 'prints') setTab(value);
        }}
      >
        <TabsList aria-label="Historique pharmacie">
          <TabsTrigger value="payments">Paiements</TabsTrigger>
          <TabsTrigger value="prints">Impressions</TabsTrigger>
        </TabsList>
        <TabsContent value="payments" className="mt-4">
          <PaymentHistory
            data={paymentsQuery.data}
            isPending={paymentsQuery.isPending}
            isError={paymentsQuery.isError}
            isFetching={paymentsQuery.isFetching}
            onRetry={() => void paymentsQuery.refetch()}
            pagination={paymentsPagination}
          />
        </TabsContent>
        <TabsContent value="prints" className="mt-4">
          <PrintHistory
            data={printsQuery.data}
            isPending={printsQuery.isPending}
            isError={printsQuery.isError}
            isFetching={printsQuery.isFetching}
            onRetry={() => void printsQuery.refetch()}
            pagination={printsPagination}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
