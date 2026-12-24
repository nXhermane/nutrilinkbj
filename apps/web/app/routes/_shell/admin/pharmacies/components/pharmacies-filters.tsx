import type { PharmacyStatus } from '@nutrilink/database/enums';
import { Input } from '@nutrilink/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@nutrilink/ui/components/select';
import { Search } from 'lucide-react';

import {
  PHARMACY_STATUS_FILTER_OPTIONS,
  PHARMACY_STATUS_META,
} from '~/lib/ui-meta';

import {
  FilterStatusBar,
  type FilterChip,
} from '../../../components/filter-status-bar';
import type { PharmaciesFilters } from '../pharmacies.types';

const statusOptions: ReadonlyArray<{
  value: PharmacyStatus | 'all';
  label: string;
}> = [
  { value: 'all', label: 'Tous les statuts' },
  ...PHARMACY_STATUS_FILTER_OPTIONS,
];

const statusLabel = (status: PharmacyStatus) =>
  PHARMACY_STATUS_META[status].label;

type PharmaciesFiltersProps = {
  filters: PharmaciesFilters;
  shown: number;
  total: number;
  onSearchChange: (search: string) => void;
  onStatusChange: (state: PharmacyStatus | undefined) => void;
  onReset: () => void;
};

export const PharmaciesFilterBar = ({
  filters,
  shown,
  total,
  onSearchChange,
  onStatusChange,
  onReset,
}: PharmaciesFiltersProps) => {
  const chips: FilterChip[] = [];

  if (filters.search) {
    chips.push({
      id: 'search',
      label: `Recherche : ${filters.search}`,
      onRemove: () => onSearchChange(''),
    });
  }
  if (filters.status) {
    chips.push({
      id: 'status',
      label: `Statut : ${statusLabel(filters.status)}`,
      onRemove: () => onStatusChange(undefined),
    });
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <Select
        items={statusOptions}
        value={filters.status ?? 'all'}
        onValueChange={(value) =>
          onStatusChange(
            value === 'all' ? undefined : (value as PharmacyStatus),
          )
        }
      >
        <SelectTrigger
          className="h-11! w-full sm:w-44"
          aria-label="Filtrer par status"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {statusOptions.map((option) => (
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
          placeholder="Rechercher une officine, un numéro ou une ville…"
          className="h-11 pl-9"
          aria-label="Rechercher une officine"
        />
      </div>

      <FilterStatusBar
        shown={shown}
        total={total}
        label="officines"
        counterClassName="sm:self-center"
        chips={chips}
        onReset={onReset}
      />
    </div>
  );
};
