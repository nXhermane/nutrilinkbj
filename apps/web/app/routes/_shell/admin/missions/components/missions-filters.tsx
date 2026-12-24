import type { MissionStatus, MissionType } from '@nutrilink/database/enums';
import { Input } from '@nutrilink/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@nutrilink/ui/components/select';
import { Search } from 'lucide-react';

import { MISSION_STATUS_OPTIONS } from '~/lib/ui-meta';

import {
  FilterStatusBar,
  type FilterChip,
} from '../../../components/filter-status-bar';
import type { MissionsFilters } from '../missions.type';

export const FILTER_OPTIONS: {
  value: MissionStatus | 'all';
  label: string;
}[] = [{ value: 'all', label: 'Tous les statuts' }, ...MISSION_STATUS_OPTIONS];

type MissionsFiltersProps = {
  filters: MissionsFilters;
  shown: number;
  total: number;
  onSearchChange: (search: string) => void;
  onStatusChange: (state: MissionStatus | undefined) => void;
  onTypeChange: (type: MissionType | undefined) => void;
  onReset: () => void;
};

export const MissionsFilterBar = ({
  filters,
  shown,
  total,
  onSearchChange,
  onStatusChange,
  onReset,
}: MissionsFiltersProps) => {
  const chips: FilterChip[] = [];

  if (filters.search) {
    chips.push({
      id: 'search',
      label: `Recherche : ${filters.search}`,
      onRemove: () => onSearchChange(''),
    });
  }
  if (filters.status) {
    const statusLabel = MISSION_STATUS_OPTIONS.find(
      (opt) => opt.value === filters.status,
    )?.label;
    chips.push({
      id: 'status',
      label: `Status : ${statusLabel}`,
      onRemove: () => onStatusChange(undefined),
    });
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <Select
        items={FILTER_OPTIONS}
        value={filters.status ?? 'all'}
        onValueChange={(value) =>
          onStatusChange(value === 'all' ? undefined : (value as MissionStatus))
        }
      >
        <SelectTrigger
          className="h-11! w-full sm:w-44"
          aria-label="Filtrer par status"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {FILTER_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div className="relative flex-1">
        <Search
          className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          value={filters.search ?? ''}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Rechercher un n° de mission (MIS-2026-…)"
          className="h-11 pl-9"
          aria-label="Rechercher par numéro de mission"
        />
      </div>

      <FilterStatusBar
        shown={shown}
        total={total}
        label="mission"
        counterClassName="sm:self-center"
        chips={chips}
        onReset={onReset}
      />
    </div>
  );
};
