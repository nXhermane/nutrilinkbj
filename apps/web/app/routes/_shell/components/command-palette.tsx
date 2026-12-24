import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@nutrilink/ui/components/command';
import type { LucideIcon } from 'lucide-react';

export type CommandPaletteCommand = {
  id: string;
  label: string;
  keywords?: string[];
  icon?: LucideIcon;
  onSelect: () => void;
};

type Props = {
  commands: CommandPaletteCommand[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function CommandPalette({ commands, open, onOpenChange }: Props) {
  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Palette de commandes"
      description="Recherchez une page ou une action disponible."
    >
      <Command>
        <CommandInput
          placeholder="Rechercher une page ou une action..."
          aria-label="Rechercher une commande"
        />
        <CommandList>
          <CommandEmpty>Aucune commande trouvée.</CommandEmpty>
          {commands.length > 0 && (
            <CommandGroup heading="Commandes">
              {commands.map(({ id, label, keywords, icon: Icon, onSelect }) => (
                <CommandItem
                  key={id}
                  value={label}
                  keywords={keywords}
                  onSelect={() => {
                    onSelect();
                    onOpenChange(false);
                  }}
                >
                  {Icon && <Icon aria-hidden="true" />}
                  <span>{label}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
