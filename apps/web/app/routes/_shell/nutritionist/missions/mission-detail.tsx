import { Button } from '@nutrilink/ui/components/button';
import { ArrowLeft, ClipboardList } from 'lucide-react';
import { useNavigate, useParams } from 'react-router';

import { ApiError } from '~/lib/error';
import { EmptyState } from '~/routes/_shell/components/empty-state';
import { PageHeader } from '~/routes/_shell/components/page-header';

import { MissionDetail } from './components/mission-detail';
import { useMissionDetail } from './hooks/use-mission-detail';

export default function MissionDetailRoute() {
  const { id } = useParams();
  const missionId = id ?? '';
  const navigate = useNavigate();
  const { mission, isPending, isError, error, errorMessage, refetch } =
    useMissionDetail(missionId);

  const navigateToMissions = () => navigate('/nutritionist/missions');
  const backButton = (
    <Button
      variant="ghost"
      size="sm"
      className="gap-2"
      onClick={navigateToMissions}
    >
      <ArrowLeft className="size-4" aria-hidden />
      Retour aux missions
    </Button>
  );

  if (!missionId) {
    return (
      <div>
        <PageHeader title="Fiche de mission" back={backButton} />
        <EmptyState
          icon={ClipboardList}
          title="Identifiant de mission manquant"
          description="Ouvrez une mission depuis la liste pour consulter sa fiche."
          action={
            <Button onClick={navigateToMissions}>Voir mes missions</Button>
          }
        />
      </div>
    );
  }

  if (isPending) {
    return (
      <div className="space-y-6">
        {backButton}
        <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
          Chargement de la mission…
        </div>
      </div>
    );
  }

  if (isError || !mission) {
    const errorTitle =
      error instanceof ApiError && error.status === 404
        ? 'Mission introuvable'
        : error instanceof ApiError && error.status === 403
          ? 'Accès refusé'
          : 'Impossible de charger la mission';

    return (
      <div>
        <PageHeader title="Fiche de mission" back={backButton} />
        <EmptyState
          icon={ClipboardList}
          title={errorTitle}
          description={
            errorMessage ?? 'Impossible de charger cette fiche de mission.'
          }
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="outline" onClick={() => void refetch()}>
                Réessayer
              </Button>
              <Button onClick={navigateToMissions}>Voir mes missions</Button>
            </div>
          }
        />
      </div>
    );
  }

  return <MissionDetail mission={mission} />;
}
