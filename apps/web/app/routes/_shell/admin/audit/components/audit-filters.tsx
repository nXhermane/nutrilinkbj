import { Input } from '@nutrilink/ui/components/input';
import { Search } from 'lucide-react';

type AuditSearchBarProps = {
  search: string;
  onSearchChange: (search: string) => void;
};

export const AuditSearchBar = ({
  search,
  onSearchChange,
}: AuditSearchBarProps) => (
  <div className="relative">
    <Search
      className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
      aria-hidden
    />
    <Input
      value={search}
      onChange={(event) => onSearchChange(event.target.value)}
      placeholder="Rechercher une action, ressource, identifiant ou adresse IP"
      className="h-11 pl-9 font-mono"
      aria-label="Rechercher dans le journal d’audit"
    />
  </div>
);
