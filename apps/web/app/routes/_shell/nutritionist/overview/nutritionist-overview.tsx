import { currentDay, currentTime } from '@legendapp/state/helpers/time';
import { useValue } from '@legendapp/state/react';
import { Button } from '@nutrilink/ui/components/button';
import { Label } from '@nutrilink/ui/components/label';
import { Spinner } from '@nutrilink/ui/components/spinner';
import { Switch } from '@nutrilink/ui/components/switch';
import { toast } from '@nutrilink/ui/components/toast';
import { useQuery } from '@tanstack/react-query';
import {
  ClipboardList,
  PackageCheck,
  Plus,
  RefreshCw,
  UserCog,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { getErrorMessage } from '~/lib/error';
import { formatDateLong } from '~/lib/format';
import { MoneyFCFA } from '~/routes/_shell/components/money-fcfa';
import { StatCard } from '~/routes/_shell/components/stat-card';

import { EmptyState } from '../../components/empty-state';
import { PageHeader } from '../../components/page-header';
import { NewPatientDialog } from '../components/new-patient-dialog';
import { useIsVerified } from '../hooks/use-is-verified';
import { useNutritionistMutation } from '../hooks/use-nutritionist-mutation';
import { meQueryOptions } from '../nutritionist.queries';
import { OngoingMissions } from './components/ongoing-missions';
import { RecentActivity } from './components/recent-activity';
import { nutritionistMetricsQueryOptions } from './nutritionist-overview.queries';

const loadingValue = (
  <span className="text-muted-foreground" aria-label="Chargement">
    —
  </span>
);

export default function NutritionistOverviewScreen() {
  const navigate = useNavigate();
  const greeting = useValue(() =>
    currentTime.get().getHours() < 18 ? 'Bonjour' : 'Bonsoir',
  );
  const today = useValue(currentDay);
  const { data, isLoading, refetch } = useQuery(meQueryOptions);
  const {
    data: metrics,
    isError: isMetricsError,
    error: metricsError,
    refetch: refetchMetrics,
  } = useQuery(nutritionistMetricsQueryOptions);
  const profile = data?.nutritionistProfile;
  const isVerified = useIsVerified();
  const [createOpen, setCreateOpen] = useState(false);
  const { updateProfile } = useNutritionistMutation();

  const handleAvailability = (value: boolean) => {
    updateProfile.mutate(
      {
        isAvailable: value,
      },
      {
        onError: (error) => {
          toast.add({
            type: 'error',
            description: getErrorMessage(
              error,
              'Impossible de changer la disponibilité',
            ),
          });
        },
        onSuccess: () => {
          toast.add({
            type: 'success',
            description: value
              ? 'Vous acceptez de nouvelles missions'
              : 'Vous n\u2019acceptez plus de nouvelles missions',
          });
        },
      },
    );
  };
  if (isLoading) {
    return (
      <EmptyState
        iconComponent={<Spinner />}
        title={'Chargement de votre profil...'}
      />
    );
  }
  if (!profile) {
    return (
      <EmptyState
        icon={UserCog}
        title="Impossible de charger votre profil"
        description="Une erreur est survenue lors du chargement. Vérifiez votre connexion et réessayez."
        action={
          <Button variant="outline" className="gap-2" onClick={() => refetch()}>
            <RefreshCw className="size-4" aria-hidden />
            Réessayer
          </Button>
        }
      />
    );
  }
  return (
    <div>
      <PageHeader
        title={
          <>
            {greeting},{' '}
            <span className="whitespace-nowrap">{profile.lastName}</span>
          </>
        }
        description={
          <span suppressHydrationWarning>
            {formatDateLong(today.toISOString())}
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              className="h-11 gap-2"
              disabled={!isVerified}
              onClick={() => navigate('/nutritionist/missions/new')}
            >
              <Plus className="size-4" aria-hidden />
              Nouvelle mission
            </Button>
            <Button
              variant="outline"
              className="h-11 gap-2"
              disabled={!isVerified}
              onClick={() => setCreateOpen(true)}
            >
              <UserPlus className="size-4" aria-hidden />
              Nouveau patient
            </Button>
            <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-2.5 shadow-sm">
              <Switch
                id="availability-switch"
                disabled={!isVerified}
                checked={profile.isAvailable}
                onCheckedChange={handleAvailability}
                aria-label="J’accepte de nouvelles missions"
              />
              <div>
                <Label
                  htmlFor="availability-switch"
                  className="cursor-pointer text-sm font-medium leading-tight"
                >
                  J’accepte de nouvelles missions
                </Label>
                <span className="block text-xs font-normal text-muted-foreground">
                  {profile.isAvailable
                    ? 'Visible sur la place de marché'
                    : 'Retirée de la place de marché'}
                </span>
              </div>
            </div>
          </div>
        }
      />
      <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={ClipboardList}
          label="Missions en cours"
          value={
            metrics ? (
              <span className="tabular-nums">{metrics.ongoingMissions}</span>
            ) : (
              loadingValue
            )
          }
          hint="de la publication à la remise"
        />
        <StatCard
          icon={Users}
          label="Patients actifs"
          value={
            metrics ? (
              <span className="tabular-nums">{metrics.activePatients}</span>
            ) : (
              loadingValue
            )
          }
          hint="sous votre responsabilité"
        />
        <StatCard
          icon={PackageCheck}
          label="Plans validés"
          value={
            metrics ? (
              <span className="tabular-nums">{metrics.validatedPlans}</span>
            ) : (
              loadingValue
            )
          }
          hint="missions exécutées clôturées"
        />
        <StatCard
          icon={Wallet}
          label="Gains estimés"
          value={
            metrics ? (
              <MoneyFCFA amount={metrics.estimatedGains} size="lg" />
            ) : (
              loadingValue
            )
          }
          hint="missions en validation → clôturées"
          tone="positive"
        />
      </div>
      {isMetricsError && (
        <div
          role="alert"
          className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm text-destructive"
        >
          <span>
            {getErrorMessage(
              metricsError,
              'Impossible de charger vos indicateurs.',
            )}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refetchMetrics()}
          >
            <RefreshCw className="size-4" aria-hidden />
            Réessayer
          </Button>
        </div>
      )}
      <div className="mt-8 grid gap-6 lg:grid-cols-5">
        <OngoingMissions isVerified={!!isVerified} />
        <RecentActivity />
      </div>
      <NewPatientDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}
