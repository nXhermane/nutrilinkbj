import { ScrollArea } from '@nutrilink/ui/components/scroll-area';
import { Droplets, Eye, PackageCheck } from 'lucide-react';
import { useState } from 'react';

import { formatDate } from '~/lib/format';
import { EmptyState } from '~/routes/_shell/components/empty-state';

import { PlanDetailSheet } from '../../../components/plan-detail-sheet';
import { PlanStatusBadge } from '../../../components/plan-status-badge';
import type { PatientOverview } from '../patient-detail.queries';

export function PatientPlans({ overview }: { overview: PatientOverview }) {
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const selectedPlan = overview.plans.find(
    (plan) => plan.id === selectedPlanId,
  );

  if (overview.plans.length === 0) {
    return (
      <EmptyState
        icon={Droplets}
        title="Aucun plan alimentaire"
        description="Les plans déposés dans le cadre des missions de ce patient apparaîtront ici."
        compact
      />
    );
  }

  return (
    <>
      <ScrollArea className="max-h-[calc(100dvh-10rem)] rounded-xl border bg-card">
        <ul className="p-2">
          {overview.plans.map((plan, index) => {
            const mission = overview.missions.find(
              (item) => item.id === plan.missionId,
            );
            return (
              <li
                key={plan.id}
                className={
                  index === overview.plans.length - 1
                    ? 'rounded-lg'
                    : 'rounded-lg border-b'
                }
              >
                <div className="flex flex-wrap items-start gap-2">
                  <button
                    type="button"
                    aria-label={`Ouvrir les détails du plan ${plan.planNumber}`}
                    className="min-w-0 flex-1 cursor-pointer rounded-lg px-3 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => setSelectedPlanId(plan.id)}
                  >
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-medium">
                        <Droplets
                          className="size-4 text-emerald-600"
                          aria-hidden
                        />
                        <span className="font-mono">{plan.planNumber}</span>
                        {mission && (
                          <span className="text-xs font-normal text-muted-foreground">
                            mission {mission.missionNumber}
                          </span>
                        )}
                      </span>
                      <Eye
                        className="size-4 text-muted-foreground"
                        aria-hidden
                      />
                    </span>
                    <span className="mt-1.5 block text-xs text-muted-foreground">
                      Déposé le {formatDate(plan.createdAt)} · version{' '}
                      {plan.activeVersionNumber} sur {plan.versions.length}
                    </span>
                    <span className="mt-2 flex flex-wrap gap-1.5 text-xs text-muted-foreground">
                      {plan.availableAt && (
                        <span className="rounded-md bg-muted/50 px-2 py-1">
                          Disponible le {formatDate(plan.availableAt)}
                        </span>
                      )}
                      {plan.firstDeliveredAt && (
                        <span className="flex items-center gap-1 rounded-md bg-muted/50 px-2 py-1">
                          <PackageCheck className="size-3" aria-hidden />
                          Remis le {formatDate(plan.firstDeliveredAt)}
                        </span>
                      )}
                    </span>
                  </button>
                  <span className="shrink-0 px-3 pt-3">
                    <PlanStatusBadge status={plan.status} dot={false} />
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      </ScrollArea>
      {selectedPlan && (
        <PlanDetailSheet
          plan={selectedPlan}
          onClose={() => setSelectedPlanId(null)}
        />
      )}
    </>
  );
}
