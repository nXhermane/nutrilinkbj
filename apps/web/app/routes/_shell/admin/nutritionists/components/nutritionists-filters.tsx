import { Input } from '@nutrilink/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@nutrilink/ui/components/select';
import { Search } from 'lucide-react';

import { NutritionistApprovalState } from '~/lib/ui-meta';

import {
  FilterStatusBar,
  type FilterChip,
} from '../../../components/filter-status-bar';
import type { NutritionistsFilters } from '../nutritionists.types';

export const APPROVAL_FILTER_OPTIONS: {
  value: NutritionistApprovalState | 'all';
  label: string;
}[] = [
  { value: 'all', label: 'Tous les statuts' },
  { value: NutritionistApprovalState.PENDING_APPROVED, label: 'À approuver' },
  { value: NutritionistApprovalState.APPROVED, label: 'Approuvés' },
];

type NutritionistsFiltersProps = {
  filters: NutritionistsFilters;
  shown: number;
  total: number;
  onSearchChange: (search: string) => void;
  onStatusChange: (state: NutritionistApprovalState | undefined) => void;
  onReset: () => void;
};

export const NutritionistsFilterBar = ({
  filters,
  shown,
  total,
  onSearchChange,
  onStatusChange,
  onReset,
}: NutritionistsFiltersProps) => {
  const chips: FilterChip[] = [];

  if (filters.search) {
    chips.push({
      id: 'search',
      label: `Recherche : ${filters.search}`,
      onRemove: () => onSearchChange(''),
    });
  }
  if (filters.isVerified !== undefined) {
    const statusFilter = filters.isVerified
      ? NutritionistApprovalState.APPROVED
      : NutritionistApprovalState.PENDING_APPROVED;
    const statusLabel = APPROVAL_FILTER_OPTIONS.find(
      (opt) => opt.value === statusFilter,
    )?.label;
    chips.push({
      id: 'status',
      label: `Approbation : ${statusLabel}`,
      onRemove: () => onStatusChange(undefined),
    });
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <Select
        items={APPROVAL_FILTER_OPTIONS}
        value={
          filters.isVerified === undefined
            ? 'all'
            : filters.isVerified
              ? NutritionistApprovalState.APPROVED
              : NutritionistApprovalState.PENDING_APPROVED
        }
        onValueChange={(value) =>
          onStatusChange(
            value === 'all' ? undefined : (value as NutritionistApprovalState),
          )
        }
      >
        <SelectTrigger
          className="h-11! w-full sm:w-44"
          aria-label="Filtrer par rôle"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {APPROVAL_FILTER_OPTIONS.map((option) => (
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
          placeholder="Rechercher un nom, un matricule, une ville ou un email…"
          className="h-11 pl-9"
          aria-label="Rechercher un nutritionniste"
        />
      </div>

      <FilterStatusBar
        shown={shown}
        total={total}
        label="nutritionniste"
        counterClassName="sm:self-center"
        chips={chips}
        onReset={onReset}
      />
    </div>
  );
};
