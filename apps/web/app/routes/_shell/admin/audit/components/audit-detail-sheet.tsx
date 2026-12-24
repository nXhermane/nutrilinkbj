import { Badge } from '@nutrilink/ui/components/badge';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@nutrilink/ui/components/sheet';
import { cn } from '@nutrilink/ui/lib/utils';
import { ScrollText } from 'lucide-react';

import { formatHistoryDate } from '~/lib/format';
import { CopyableRef } from '~/routes/_shell/components/copiable-ref';

import { auditActionLabel, type AuditLog } from '../audit.types';

type AuditDetailSheetProps = {
  log: AuditLog | null;
  onClose: () => void;
};

export const AuditDetailSheet = ({ log, onClose }: AuditDetailSheetProps) => (
  <Sheet open={log !== null} onOpenChange={(open) => !open && onClose()}>
    <SheetContent
      side="right"
      className={cn(
        'flex flex-col gap-0 overflow-hidden p-0',
        'inset-y-2! right-2! h-[calc(100%-1rem)] w-[26rem] rounded-2xl sm:max-w-[26rem]! md:w-[28rem]',
        'max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:h-[88dvh] max-md:w-full! max-md:rounded-b-none max-md:rounded-t-2xl',
      )}
    >
      {log && (
        <>
          <SheetHeader className="space-y-1.5 border-b bg-muted/30 px-4 py-4 text-left">
            <SheetTitle className="flex items-center gap-2 text-base">
              <ScrollText className="size-4 text-primary" aria-hidden />
              Événement d’audit
            </SheetTitle>
            <SheetDescription>
              Traçabilité append-only · entrée immuable.
            </SheetDescription>
            <Badge variant="secondary" className="w-fit font-mono text-xs">
              {auditActionLabel(log.action)}
            </Badge>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
            <dl className="space-y-3 rounded-xl border bg-card p-4 text-sm">
              <AuditDetailRow
                label="Horodatage"
                value={formatHistoryDate(log.timestamp)}
                mono
              />
              <AuditDetailRow
                label="Action"
                value={auditActionLabel(log.action)}
              />
              <AuditDetailRow label="Ressource" value={log.resource} />
              <AuditDetailRow
                label="Identifiant ressource"
                value={log.resourceId}
                mono
                copyable
              />
              <AuditDetailRow
                label="Auteur"
                value={log.author?.email ?? 'Système'}
              />
              <AuditDetailRow label="Adresse IP" value={log.ipAddress} mono />
            </dl>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
              Les entrées du journal d’audit ne peuvent être ni modifiées ni
              supprimées.
            </p>
          </div>
        </>
      )}
    </SheetContent>
  </Sheet>
);

const AuditDetailRow = ({
  label,
  value,
  mono = false,
  copyable = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
  copyable?: boolean;
}) => (
  <div className="flex items-start justify-between gap-4">
    <dt className="shrink-0 text-xs text-muted-foreground">{label}</dt>
    <dd
      className={`min-w-0 break-all text-right text-sm font-medium ${mono ? 'font-mono text-xs' : ''}`}
    >
      {copyable ? <CopyableRef value={value} label={label} /> : value}
    </dd>
  </div>
);
