import { ScrollArea } from '@nutrilink/ui/components/scroll-area';
import {
  Archive,
  CheckCircle2,
  ClipboardList,
  Droplets,
  FileText,
  Lock,
  PackageCheck,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import { useMemo } from 'react';

import { formatDate } from '~/lib/format';
import { EmptyState } from '~/routes/_shell/components/empty-state';

import type { PatientOverview } from '../patient-detail.queries';

type HistoryEvent = {
  id: string;
  at: string;
  label: string;
  icon: LucideIcon;
};

export function PatientHistory({ overview }: { overview: PatientOverview }) {
  const events = useMemo<HistoryEvent[]>(() => {
    const items: HistoryEvent[] = [
      {
        id: 'patient-created',
        at: overview.patient.createdAt,
        label: `Patient ${overview.patient.uniqueNumber} créé`,
        icon: UserPlus,
      },
    ];

    for (const mission of overview.missions) {
      items.push({
        id: `mission-${mission.id}`,
        at: mission.createdAt,
        label: `Mission ${mission.missionNumber} créée`,
        icon: ClipboardList,
      });
      const report = overview.reports.find(
        (item) => item.id === mission.reportId,
      );
      if (report) {
        items.push({
          id: `report-${report.id}`,
          at: report.createdAt,
          label: `Compte rendu créé · mission ${mission.missionNumber}`,
          icon: FileText,
        });
        if (report.lockedAt) {
          items.push({
            id: `report-locked-${report.id}`,
            at: report.lockedAt,
            label: `Compte rendu verrouillé · mission ${mission.missionNumber}`,
            icon: Lock,
          });
        }
      }
      const plan = overview.plans.find((item) => item.missionId === mission.id);
      if (plan) {
        for (const version of plan.versions) {
          items.push({
            id: `plan-${version.id}`,
            at: version.uploadedAt,
            label: `Plan ${plan.planNumber} v${version.version} déposé`,
            icon: Droplets,
          });
        }
        if (plan.activeVersion?.approvedAt) {
          items.push({
            id: `plan-approved-${plan.id}`,
            at: plan.activeVersion.approvedAt,
            label: `Plan ${plan.planNumber} validé`,
            icon: CheckCircle2,
          });
        }
        if (plan.firstDeliveredAt) {
          items.push({
            id: `plan-delivered-${plan.id}`,
            at: plan.firstDeliveredAt,
            label: `Plan ${plan.planNumber} remis au patient`,
            icon: PackageCheck,
          });
        }
      }
      if (mission.pickupCompletedAt) {
        items.push({
          id: `pickup-${mission.id}`,
          at: mission.pickupCompletedAt,
          label: `Retrait confirmé en officine · ${mission.missionNumber}`,
          icon: PackageCheck,
        });
      }
      if (mission.closedAt) {
        items.push({
          id: `mission-closed-${mission.id}`,
          at: mission.closedAt,
          label: `Mission ${mission.missionNumber} clôturée`,
          icon: Archive,
        });
      }
    }

    return items
      .toSorted((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, 20);
  }, [overview]);

  if (events.length === 0) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="Aucun historique"
        description="Les événements du suivi apparaîtront ici."
        compact
      />
    );
  }

  return (
    <ScrollArea className="max-h-[calc(100dvh-10rem)] rounded-xl border bg-card p-4">
      <ol className="space-y-0" aria-label="Historique du patient">
        {events.map((event, index) => {
          const Icon = event.icon;
          return (
            <li key={event.id} className="relative flex gap-3 pb-5 last:pb-0">
              {index < events.length - 1 && (
                <span
                  className="absolute top-8 left-3.5 h-full w-px bg-border"
                  aria-hidden
                />
              )}
              <span className="relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border bg-card text-muted-foreground">
                <Icon className="size-3.5" aria-hidden />
              </span>
              <div className="pt-0.5">
                <p className="text-sm font-medium">{event.label}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDate(event.at)}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </ScrollArea>
  );
}
