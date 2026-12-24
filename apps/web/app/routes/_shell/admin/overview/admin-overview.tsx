import { Button } from '@nutrilink/ui/components/button';
import { useQuery } from '@tanstack/react-query';

import { getErrorMessage } from '~/lib/error';

import { PageHeader } from '../../components/page-header';
import { adminOverviewQueryOptions } from './admin-overview.queries';
import { ActivityChart } from './components/activity-chart';
import { AlertQueue } from './components/alert-queue';
import { KpiCards } from './components/kpi-cards';
import { PeriodPreset } from './components/period-preset';
import { usePeriodPreset } from './hooks/use-period-preset';

export default function AdminOverview() {
  const { preset, range, ...presetProps } = usePeriodPreset();
  const metricsQuery = useQuery(adminOverviewQueryOptions.metrics(range));
  const alertsQuery = useQuery(adminOverviewQueryOptions.alerts);
  const queryError = metricsQuery.error ?? alertsQuery.error;

  const errorMessage = getErrorMessage(
    queryError,
    'Impossible de charger les indicateurs.',
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vue d’ensemble"
        description="Supervision de la plateforme · comptes, missions, encaissements et points nécessitant une action."
      />
      <PeriodPreset {...presetProps} preset={preset} range={range} />

      {queryError && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          <span>{errorMessage}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void metricsQuery.refetch();
              void alertsQuery.refetch();
            }}
          >
            Réessayer
          </Button>
        </div>
      )}

      <KpiCards
        platformFee={metricsQuery.data?.totals.platformFee}
        previousPlatformFee={metricsQuery.data?.totals.previousPlatformFee}
        missions={metricsQuery.data?.totals.missions}
        openMissions={metricsQuery.data?.totals.openMissions}
        newAccounts={metricsQuery.data?.totals.newAccounts}
        activeAccounts={metricsQuery.data?.totals.activeAccounts}
        newDisputes={metricsQuery.data?.totals.newDisputes}
        unhandledDisputes={alertsQuery.data?.unhandledDisputes}
      />

      {metricsQuery.data ? (
        <ActivityChart daily={metricsQuery.data.daily} range={range} />
      ) : metricsQuery.isPending ? (
        <div className="flex h-[260px] items-center justify-center rounded-xl border bg-card text-sm text-muted-foreground shadow-sm">
          Chargement de l’activité…
        </div>
      ) : null}

      <AlertQueue
        pendingVerifications={alertsQuery.data?.pendingVerifications}
        unhandledDisputes={alertsQuery.data?.unhandledDisputes}
        dueSplits={alertsQuery.data?.dueSplits}
      />
    </div>
  );
}
