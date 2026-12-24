import { Button } from '@nutrilink/ui/components/button';
import { Spinner } from '@nutrilink/ui/components/spinner';
import { Banknote, PackageCheck, Printer, RefreshCw } from 'lucide-react';

import { MoneyFCFA } from '~/routes/_shell/components/money-fcfa';
import { StatCard } from '~/routes/_shell/components/stat-card';

import type { PharmacyHistoryMetricsData } from '../history.queries';

interface HistoryMetricsProps {
  data: PharmacyHistoryMetricsData | undefined;
  isError: boolean;
  onRetry: () => void;
}

export function HistoryMetrics({
  data,
  isError,
  onRetry,
}: HistoryMetricsProps) {
  return (
    <section aria-label="Indicateurs de l’historique">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          icon={Banknote}
          label="Total encaissé"
          value={
            data ? (
              <MoneyFCFA
                amount={data.totalCollected}
                size="lg"
                animateOnMount={false}
              />
            ) : isError ? (
              '—'
            ) : (
              <Spinner />
            )
          }
        />
        <StatCard
          icon={Printer}
          label="Impressions"
          value={
            data ? (
              <span className="font-mono tabular-nums">{data.printCount}</span>
            ) : isError ? (
              '—'
            ) : (
              <Spinner />
            )
          }
        />
        <StatCard
          icon={PackageCheck}
          label="Remises confirmées"
          value={
            data ? (
              <span className="font-mono tabular-nums">
                {data.deliveredCount}
              </span>
            ) : isError ? (
              '—'
            ) : (
              <Spinner />
            )
          }
        />
      </div>
      {isError && (
        <div
          className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm"
          role="alert"
        >
          <span>Impossible de charger les indicateurs de l’historique.</span>
          <Button
            type="button"
            variant="outline"
            className="gap-2"
            onClick={() => void onRetry()}
          >
            <RefreshCw className="size-4" aria-hidden />
            Réessayer
          </Button>
        </div>
      )}
    </section>
  );
}
