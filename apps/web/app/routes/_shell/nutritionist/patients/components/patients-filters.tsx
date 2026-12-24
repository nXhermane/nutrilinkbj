import { PatientStatus } from '@nutrilink/database/enums';
import { Input } from '@nutrilink/ui/components/input';
import { Tabs, TabsList, TabsTrigger } from '@nutrilink/ui/components/tabs';
import { Search } from 'lucide-react';

import { PATIENT_STATUS_FILTER_OPTIONS } from '~/lib/ui-meta';

import {
  FilterStatusBar,
  type FilterChip,
} from '../../../components/filter-status-bar';
import type { PatientsFilters } from '../patients.types';

type PatientsFiltersProps = {
  filters: PatientsFilters;
  counts: { active: number; archived: number; all: number };
  shown: number;
  total: number;
  onSearchChange: (search: string) => void;
  onStatusChange: (status: PatientStatus | undefined) => void;
  onReset: () => void;
};

export function PatientsFilterBar({
  filters,
  counts,
  shown,
  total,
  onSearchChange,
  onStatusChange,
  onReset,
}: PatientsFiltersProps) {
  const scope = filters.status ?? 'all';
  const chips: FilterChip[] = [];

  if (scope !== 'all') {
    const statusLabel = PATIENT_STATUS_FILTER_OPTIONS.find(
      (item) => item.value === scope,
    )?.label;
    if (statusLabel) {
      chips.push({
        id: 'status',
        label: `Statut : ${statusLabel}`,
        onRemove: () => onStatusChange(undefined),
      });
    }
  }
  if (filters.search?.trim()) {
    chips.push({
      id: 'search',
      label: `Recherche : "${filters.search.trim()}"`,
      onRemove: () => onSearchChange(''),
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1">
          <Search
            className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={filters.search ?? ''}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Rechercher par pseudonyme ou numéro (PAT-…)"
            aria-label="Rechercher un patient"
            className="h-11 pl-9"
          />
        </div>
        <FilterStatusBar
          shown={shown}
          total={total}
          label="patient"
          chips={chips}
          onReset={onReset}
          className="w-full md:w-auto"
          counterClassName="w-full md:w-auto md:text-right"
        />
      </div>

      <div className="mb-4">
        <Tabs
          value={scope}
          onValueChange={(value) =>
            onStatusChange(
              value !== 'all' ? (value as PatientStatus) : undefined,
            )
          }
        >
          <TabsList className="h-11 w-full justify-start overflow-x-auto rounded-xl p-1 md:w-auto">
            {PATIENT_STATUS_FILTER_OPTIONS.map((item) => {
              const count =
                item.value === PatientStatus.ACTIVE
                  ? counts.active
                  : item.value === PatientStatus.ARCHIVED
                    ? counts.archived
                    : counts.all;
              return (
                <TabsTrigger
                  key={item.value}
                  value={item.value}
                  className="gap-1.5"
                >
                  {item.label}
                  <span className="rounded-full bg-muted px-1.5 text-[11px] text-muted-foreground">
                    {count}
                  </span>
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>
      </div>
    </div>
  );
}
