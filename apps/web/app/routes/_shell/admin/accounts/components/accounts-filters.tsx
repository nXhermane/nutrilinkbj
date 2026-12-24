import type { UserRole, UserStatus } from '@nutrilink/database/enums';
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
  ROLE_OPTIONS,
  STATUS_OPTIONS,
  USER_ROLE_META,
  USER_STATUS_META,
} from '~/lib/ui-meta';

import {
  FilterStatusBar,
  type FilterChip,
} from '../../../components/filter-status-bar';
import type { AccountsFilters } from '../accounts.types';

const roleOptions: ReadonlyArray<{ value: UserRole | 'all'; label: string }> = [
  { value: 'all', label: 'Tous les rôles' },
  ...ROLE_OPTIONS,
];

const statusOptions: ReadonlyArray<{
  value: UserStatus | 'all';
  label: string;
}> = [{ value: 'all', label: 'Tous les statuts' }, ...STATUS_OPTIONS];

const roleLabel = (role: UserRole) =>
  `${USER_ROLE_META[role].emoji} ${USER_ROLE_META[role].label}`;

const statusLabel = (status: UserStatus) => USER_STATUS_META[status].label;

type AccountsFiltersProps = {
  filters: AccountsFilters;
  shown: number;
  total: number;
  onSearchChange: (search: string) => void;
  onRoleChange: (role: UserRole | undefined) => void;
  onStatusChange: (status: UserStatus | undefined) => void;
  onReset: () => void;
};

export const AccountsFilterBar = ({
  filters,
  shown,
  total,
  onSearchChange,
  onRoleChange,
  onStatusChange,
  onReset,
}: AccountsFiltersProps) => {
  const chips: FilterChip[] = [];

  if (filters.search) {
    chips.push({
      id: 'search',
      label: `Recherche : ${filters.search}`,
      onRemove: () => onSearchChange(''),
    });
  }
  if (filters.role) {
    chips.push({
      id: 'role',
      label: `Rôle : ${roleLabel(filters.role)}`,
      onRemove: () => onRoleChange(undefined),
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
        items={roleOptions}
        value={filters.role ?? 'all'}
        onValueChange={(value) =>
          onRoleChange(value === 'all' ? undefined : (value as UserRole))
        }
      >
        <SelectTrigger
          className="h-11! w-full sm:w-44"
          aria-label="Filtrer par rôle"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {roleOptions.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        items={statusOptions}
        value={filters.status ?? 'all'}
        onValueChange={(value) =>
          onStatusChange(value === 'all' ? undefined : (value as UserStatus))
        }
      >
        <SelectTrigger
          className="h-11! w-full sm:w-44"
          aria-label="Filtrer par statut"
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
          placeholder="Rechercher un email ou un nom"
          className="h-11 pl-9"
          aria-label="Rechercher un compte"
        />
      </div>

      <FilterStatusBar
        shown={shown}
        total={total}
        label="compte"
        counterClassName="sm:self-center"
        chips={chips}
        onReset={onReset}
      />
    </div>
  );
};
