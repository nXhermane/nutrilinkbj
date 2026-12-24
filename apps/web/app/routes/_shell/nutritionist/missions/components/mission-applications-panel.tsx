import { Button } from '@nutrilink/ui/components/button';
import { toast } from '@nutrilink/ui/components/toast';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Handshake } from 'lucide-react';
import { useState } from 'react';

import { getErrorMessage } from '~/lib/error';
import { EmptyState } from '~/routes/_shell/components/empty-state';

import { useMissionDetailActions } from '../hooks/use-mission-detail-actions';
import { missionsQueryOptions } from '../missions.queries';
import { MissionApplicationCard } from './mission-application-card';
import { MissionApplicationSelectionDialog } from './mission-application-selection-dialog';
import { MissionApplicationsDialog } from './mission-applications-dialog';

const APPLICATIONS_PREVIEW_LIMIT = 2;

export const MissionApplicationsPanel = ({
  missionId,
}: {
  missionId: string;
}) => {
  const query = useInfiniteQuery(missionsQueryOptions.applications(missionId));
  const { selectExecutor } = useMissionDetailActions();
  const [selectedApplicationId, setSelectedApplicationId] = useState<
    string | null
  >(null);
  const [isApplicationsDialogOpen, setIsApplicationsDialogOpen] =
    useState(false);
  const applications = query.data?.pages.flatMap((page) => page.items) ?? [];
  const previewApplications = applications.slice(0, APPLICATIONS_PREVIEW_LIMIT);
  const selectedApplication = applications.find(
    (application) => application.id === selectedApplicationId,
  );

  const confirmSelection = () => {
    if (!selectedApplication) return;
    selectExecutor.mutate(
      { missionId, applicationId: selectedApplication.id },
      {
        onSuccess: () => {
          toast.add({
            type: 'success',
            title: 'Exécutant sélectionné',
            description: 'La mission a été mise à jour par le serveur.',
          });
          setIsApplicationsDialogOpen(false);
          setSelectedApplicationId(null);
        },
        onError: (error) => {
          toast.add({
            type: 'error',
            title: 'Sélection impossible',
            description: getErrorMessage(
              error,
              'Le serveur a refusé cette candidature.',
            ),
          });
        },
      },
    );
  };

  return (
    <section aria-label="Candidatures" className="space-y-3">
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
        <Handshake className="size-4.5 text-emerald-600" aria-hidden />
        Candidatures
        {applications.length > 0 && (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
            {applications.length}
          </span>
        )}
      </h2>
      <p className="-mt-1 text-sm text-muted-foreground">
        Comparez les profils, les tarifs proposés et les évaluations avant de
        faire votre choix.
      </p>

      {query.isPending ? (
        <div className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
          Chargement des candidatures…
        </div>
      ) : query.isError && applications.length === 0 ? (
        <EmptyState
          icon={Handshake}
          title="Candidatures indisponibles"
          description={getErrorMessage(
            query.error,
            'Impossible de charger les candidatures.',
          )}
          action={
            <Button variant="outline" onClick={() => void query.refetch()}>
              Réessayer
            </Button>
          }
          compact
        />
      ) : applications.length === 0 ? (
        <EmptyState
          icon={Handshake}
          title="Aucune candidature pour le moment"
          description="Les candidatures reçues pour cette mission apparaîtront ici."
          compact
        />
      ) : (
        <div className="space-y-3">
          <ul className="space-y-3">
            {previewApplications.map((application) => (
              <MissionApplicationCard
                key={application.id}
                application={application}
                isSelecting={selectExecutor.isPending}
                onSelect={setSelectedApplicationId}
              />
            ))}
          </ul>
          {(applications.length > APPLICATIONS_PREVIEW_LIMIT ||
            query.hasNextPage) && (
            <Button
              variant="outline"
              className="min-h-11 w-full"
              onClick={() => setIsApplicationsDialogOpen(true)}
            >
              Voir toutes les candidatures
            </Button>
          )}
        </div>
      )}

      <MissionApplicationsDialog
        applications={applications}
        error={query.error}
        hasNextPage={query.hasNextPage}
        isFetchNextPageError={query.isFetchNextPageError}
        isFetchingNextPage={query.isFetchingNextPage}
        isOpen={isApplicationsDialogOpen}
        isSelecting={selectExecutor.isPending}
        onLoadMore={() => void query.fetchNextPage()}
        onOpenChange={setIsApplicationsDialogOpen}
        onSelect={setSelectedApplicationId}
      />
      <MissionApplicationSelectionDialog
        application={selectedApplication}
        isPending={selectExecutor.isPending}
        onConfirm={confirmSelection}
        onOpenChange={(open) => {
          if (!open && !selectExecutor.isPending) {
            setSelectedApplicationId(null);
          }
        }}
      />
    </section>
  );
};
