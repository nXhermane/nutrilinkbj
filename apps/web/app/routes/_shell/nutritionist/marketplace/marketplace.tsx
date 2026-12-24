import { Badge } from '@nutrilink/ui/components/badge';
import { Button } from '@nutrilink/ui/components/button';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlert, Store } from 'lucide-react';

import { EmptyState } from '../../components/empty-state';
import { PageHeader } from '../../components/page-header';
import { TablePagination } from '../../components/table-pagination';
import { meQueryOptions } from '../nutritionist.queries';
import { MarketplaceCard } from './components/marketplace-card';
import { useMarketplaceList } from './hooks/use-marketplace-list';

export function meta() {
  return [{ title: 'Place de marché — NutriLink' }];
}

export default function MarketplaceScreen() {
  const profileQuery = useQuery(meQueryOptions);
  const profile = profileQuery.data?.nutritionistProfile ?? null;
  const list = useMarketplaceList();

  return (
    <div>
      <PageHeader
        title="Place de marché"
        description="Les missions publiques ouvertes aux candidatures. Votre tarif par défaut est proposé automatiquement."
        actions={
          <Badge variant="outline" className="gap-1.5 px-3 py-1.5 font-normal">
            <Store className="size-3.5" aria-hidden />
            {list.total} mission{list.total > 1 ? 's' : ''} ouverte
            {list.total > 1 ? 's' : ''}
          </Badge>
        }
      />

      {profile && !profile.isVerified && (
        <div
          className="mb-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3.5 dark:border-amber-900/60 dark:bg-amber-950/30"
          role="note"
        >
          <ShieldAlert
            className="mt-0.5 size-5 shrink-0 text-amber-600"
            aria-hidden
          />
          <p className="text-sm text-amber-900 dark:text-amber-200">
            Vous pouvez consulter les annonces, mais votre profil doit être
            vérifié avant de pouvoir candidater.
          </p>
        </div>
      )}

      {profileQuery.isError && (
        <section
          className="mb-5 rounded-xl border border-destructive/30 bg-card p-4"
          role="alert"
        >
          <p className="text-sm text-destructive">
            L’état de votre profil n’a pas pu être vérifié. Les candidatures
            restent désactivées.
          </p>
          <Button
            type="button"
            variant="outline"
            className="mt-3"
            onClick={() => void profileQuery.refetch()}
          >
            Réessayer
          </Button>
        </section>
      )}

      {list.isPending && (
        <div
          className="rounded-xl border bg-card p-6 text-sm text-muted-foreground"
          role="status"
        >
          Chargement des missions ouvertes…
        </div>
      )}

      {list.isError && (
        <section
          className="rounded-xl border bg-card p-6"
          role="alert"
          aria-labelledby="marketplace-error-title"
        >
          <h2 id="marketplace-error-title" className="font-semibold">
            Missions indisponibles
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {list.errorMessage}
          </p>
          <Button
            type="button"
            variant="outline"
            className="mt-4"
            onClick={() => void list.refetch()}
          >
            Réessayer
          </Button>
        </section>
      )}

      {!list.isPending && !list.isError && list.missions.length === 0 && (
        <EmptyState
          icon={Store}
          title="Aucune mission ouverte pour le moment"
          description="Revenez plus tard · les nouvelles missions notifient les nutritionnistes disponibles."
        />
      )}

      {!list.isPending && !list.isError && list.missions.length > 0 && (
        <div className="space-y-4">
          <ul className="grid gap-4 lg:grid-cols-2">
            {list.missions.map((mission, index) => (
              <MarketplaceCard
                key={mission.id}
                mission={mission}
                profile={profile}
                profilePending={profileQuery.isPending || profileQuery.isError}
                index={index}
              />
            ))}
          </ul>
          <TablePagination
            page={list.page}
            pageCount={list.pageCount}
            pageSize={list.limit}
            total={list.total}
            onPageChange={list.goToPage}
            onPageSizeChange={list.setPageSize}
            label="annonce"
            className="rounded-xl border bg-card"
          />
        </div>
      )}
    </div>
  );
}
