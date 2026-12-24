import type { MissionListResponse } from '@nutrilink/api/schemas';
import { Button } from '@nutrilink/ui/components/button';
import { CircleAlert, ClipboardList, RotateCcw, SearchX } from 'lucide-react';

import { EmptyState } from '../../../components/empty-state';
import { TablePagination } from '../../../components/table-pagination';
import { MissionCard } from './mission-card';

type Mission = MissionListResponse['missions'][number];

type MissionsTableProps = {
  missions: Mission[];
  query: string;
  filtersActive: boolean;
  isPending: boolean;
  isError: boolean;
  errorMessage: string | null;
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
  onRetry: () => void;
  onReset: () => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
};

export function MissionsTable({
  missions,
  query,
  filtersActive,
  isPending,
  isError,
  errorMessage,
  page,
  pageCount,
  pageSize,
  total,
  onRetry,
  onReset,
  onPageChange,
  onPageSizeChange,
}: MissionsTableProps) {
  if (isPending) {
    return (
      <div
        className="grid gap-3 md:grid-cols-2"
        role="status"
        aria-label="Chargement des missions"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="h-56 animate-pulse rounded-xl border bg-muted/30"
          />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <EmptyState
        icon={CircleAlert}
        title="Impossible de charger les missions"
        description={errorMessage ?? 'Une erreur est survenue.'}
        action={
          <Button variant="outline" onClick={onRetry}>
            Réessayer
          </Button>
        }
      />
    );
  }

  if (missions.length === 0) {
    return filtersActive ? (
      <EmptyState
        icon={SearchX}
        title="Aucune mission ne correspond aux filtres"
        description="Ajustez ou réinitialisez les filtres actifs pour retrouver vos missions."
        action={
          <Button onClick={onReset} className="gap-2">
            <RotateCcw className="size-4" aria-hidden />
            Réinitialiser les filtres
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon={ClipboardList}
        title="Aucune mission dans cette liste"
        description="Les missions correspondant à votre sélection apparaîtront ici."
      />
    );
  }

  return (
    <div className="space-y-4">
      <ul className="grid gap-3 md:grid-cols-2">
        {missions.map((mission, index) => (
          <MissionCard
            key={mission.id}
            mission={mission}
            index={index}
            query={query}
          />
        ))}
      </ul>
      <TablePagination
        page={page}
        pageCount={pageCount}
        pageSize={pageSize}
        total={total}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
        label="mission"
        className="rounded-xl border bg-card"
      />
    </div>
  );
}
