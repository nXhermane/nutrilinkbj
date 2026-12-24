import type { MissionResponse } from '@nutrilink/api/schemas';
import { PlanStatus } from '@nutrilink/database/enums';
import { Button } from '@nutrilink/ui/components/button';
import { toast } from '@nutrilink/ui/components/toast';
import { useQuery } from '@tanstack/react-query';
import { Droplets, Eye, Loader2, PackageCheck } from 'lucide-react';
import { useState } from 'react';

import { getErrorMessage } from '~/lib/error';
import { formatDate } from '~/lib/format';
import { PLAN_STATUS_META } from '~/lib/ui-meta';
import { useDocumentViewer } from '~/routes/_shell/components/document-viewer';
import { EmptyState } from '~/routes/_shell/components/empty-state';
import { StatusBadge } from '~/routes/_shell/components/status-badge';
import { fetchNutritionistMealPlanDocument } from '~/routes/_shell/nutritionist/nutritionist.utils';

import { missionsQueryOptions } from '../missions.queries';
import { MissionPlanActions } from './mission-plan-actions';

export const MissionPlanSection = ({
  mission,
  isPrescriber,
}: {
  mission: MissionResponse;
  isPrescriber: boolean;
}) => {
  const query = useQuery(missionsQueryOptions.mealPlan(mission.id));
  const plan = query.data;
  const { openDocument } = useDocumentViewer();
  const [reviewedPlanKey, setReviewedPlanKey] = useState<string | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [isActionPending, setIsActionPending] = useState(false);
  const activePlanKey = plan ? `${plan.id}:${plan.activeVersionNumber}` : null;
  const isActivePlanReviewed =
    activePlanKey !== null && reviewedPlanKey === activePlanKey;
  const canPreviewPlan =
    Boolean(plan?.activeVersion) && plan?.status !== PlanStatus.REVOKED;

  const previewSubmittedPlan = async () => {
    if (!plan || !activePlanKey) return;
    setIsPreviewLoading(true);
    try {
      const documentBlob = await fetchNutritionistMealPlanDocument(
        plan.id,
        plan.activeVersionNumber,
      );
      openDocument({
        blob: documentBlob,
        fileName: `Plan ${plan.planNumber} · version ${plan.activeVersionNumber}`,
        mimeType: 'application/pdf',
        onReady: () => setReviewedPlanKey(activePlanKey),
      });
    } catch (error) {
      toast.add({
        type: 'error',
        title: 'Aperçu impossible',
        description: getErrorMessage(
          error,
          'Le document du plan alimentaire n’a pas pu être chargé.',
        ),
      });
    } finally {
      setIsPreviewLoading(false);
    }
  };

  return (
    <section aria-label="Plan alimentaire" className="space-y-3">
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
        <Droplets className="size-4.5 text-emerald-600" aria-hidden />
        Plan alimentaire
      </h2>

      {query.isPending ? (
        <div className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
          Chargement du plan…
        </div>
      ) : query.isError ? (
        <EmptyState
          icon={Droplets}
          title="Plan indisponible"
          description={getErrorMessage(
            query.error,
            'Impossible de charger le plan alimentaire.',
          )}
          action={
            <Button variant="outline" onClick={() => void query.refetch()}>
              Réessayer
            </Button>
          }
          compact
        />
      ) : !plan ? (
        <EmptyState
          icon={Droplets}
          title="Aucun plan déposé"
          description="Le plan alimentaire associé à cette mission apparaîtra ici."
          compact
        />
      ) : (
        <div className="space-y-3 rounded-xl border bg-card p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 font-semibold">
              <Droplets className="size-4 text-emerald-600" aria-hidden />
              {plan.planNumber}
            </p>
            <StatusBadge
              label={PLAN_STATUS_META[plan.status].label}
              tone={PLAN_STATUS_META[plan.status].tone}
              dot={false}
            />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground">
            <span>Déposé le {formatDate(plan.createdAt)}</span>
            <span>
              Version {plan.activeVersionNumber} sur {plan.versions.length}
            </span>
            {plan.activeVersion && (
              <span>
                Document PDF ·{' '}
                {Math.ceil(
                  plan.activeVersion.fileSizeBytes / 1024,
                ).toLocaleString('fr-FR')}{' '}
                Ko
              </span>
            )}
            {plan.availableAt && (
              <span>Disponible le {formatDate(plan.availableAt)}</span>
            )}
            {plan.firstDeliveredAt && (
              <span className="flex items-center gap-1">
                <PackageCheck className="size-3.5" aria-hidden />
                Remis le {formatDate(plan.firstDeliveredAt)}
              </span>
            )}
          </div>
          {plan.activeVersion?.rejectionReason && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-950/30 dark:text-rose-200">
              Motif du dernier refus : {plan.activeVersion.rejectionReason}
            </p>
          )}
          {canPreviewPlan && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11 w-full justify-center gap-2 sm:w-auto"
              disabled={isActionPending || isPreviewLoading}
              onClick={() => void previewSubmittedPlan()}
            >
              {isPreviewLoading ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Eye className="size-4" aria-hidden />
              )}
              {isPreviewLoading ? 'Chargement du plan…' : 'Visualiser le plan'}
            </Button>
          )}
        </div>
      )}

      {!query.isPending && !query.isError && (
        <MissionPlanActions
          mission={mission}
          plan={plan ?? null}
          isPrescriber={isPrescriber}
          isActivePlanReviewed={isActivePlanReviewed}
          onActionPendingChange={setIsActionPending}
        />
      )}
    </section>
  );
};
