import type { MissionStatus } from '@nutrilink/database/enums';
import { Input } from '@nutrilink/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@nutrilink/ui/components/select';
import { Tabs, TabsList, TabsTrigger } from '@nutrilink/ui/components/tabs';
import { Search } from 'lucide-react';

import { MISSION_STATUS_FILTER_OPTIONS } from '~/lib/ui-meta';

import {
  FilterStatusBar,
  type FilterChip,
} from '../../../components/filter-status-bar';
import type { MissionsFilters } from '../missions.type';

type MissionsFiltersProps = {
  filters: MissionsFilters;
  shown: number;
  total: number;
  onSearchChange: (search: string) => void;
  onStatusChange: (state: MissionStatus | undefined) => void;
  onExecutedChange: (executed: boolean | undefined) => void;
  onClosedChange: (closed: boolean | undefined) => void;
  onReset: () => void;
};

export const MissionsFilterBar = ({
  filters,
  shown,
  total,
  onSearchChange,
  onStatusChange,
  onClosedChange,
  onExecutedChange,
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
    const statusLabel = MISSION_STATUS_FILTER_OPTIONS.find(
      (opt) => opt.value === filters.status,
    )?.label;
    chips.push({
      id: 'status',
      label: `Status : ${statusLabel}`,
      onRemove: () => onStatusChange(undefined),
    });
  }

  return (
    <div className="gap-2 flex flex-col">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Select
          items={MISSION_STATUS_FILTER_OPTIONS}
          value={(filters.status as MissionStatus | 'all') ?? 'all'}
          onValueChange={(value) =>
            onStatusChange(
              value === 'all' ? undefined : (value as MissionStatus),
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
            {MISSION_STATUS_FILTER_OPTIONS.map((option) => (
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
            className="h-11 pl-9"
            placeholder="Rechercher un n° de mission ou un pseudo patient…"
            aria-label="Rechercher une mission"
          />
        </div>

        <FilterStatusBar
          shown={shown}
          total={total}
          label="mission"
          counterClassName="w-full md:w-auto md:text-right"
          className="w-full md:w-auto"
          chips={chips}
          onReset={onReset}
        />
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={filters.executed ? 'executed' : 'prescribed'}
          onValueChange={(v) => onExecutedChange(v === 'executed')}
        >
          <TabsList>
            <TabsTrigger value="prescribed">Prescrites par moi</TabsTrigger>
            <TabsTrigger value="executed">Exécutées par moi</TabsTrigger>
          </TabsList>
        </Tabs>
        <Tabs
          value={
            filters.closed === undefined
              ? 'all'
              : filters.closed
                ? 'closed'
                : 'active'
          }
          onValueChange={(v) =>
            onClosedChange(v === 'all' ? undefined : v === 'closed')
          }
        >
          <TabsList>
            <TabsTrigger value="active">En cours</TabsTrigger>
            <TabsTrigger value="closed">Clôturées</TabsTrigger>
            <TabsTrigger value="all">Toutes</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
    </div>
  );
};
