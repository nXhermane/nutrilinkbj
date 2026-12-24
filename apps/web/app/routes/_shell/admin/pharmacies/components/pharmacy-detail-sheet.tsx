import type { PharmacyResponse } from '@nutrilink/api/schemas';
import { PharmacyStatus } from '@nutrilink/database/enums';
import { Button } from '@nutrilink/ui/components/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@nutrilink/ui/components/sheet';
import { toast } from '@nutrilink/ui/components/toast';
import { cn } from '@nutrilink/ui/lib/utils';
import {
  Building2,
  CalendarDays,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
} from 'lucide-react';

import { getErrorMessage } from '~/lib/error';
import { formatDate } from '~/lib/format';
import { Detail } from '~/routes/_shell/components/sheet-detail';

import { PharmacyStatusBadge } from '../../../components/status-badge';
import { usePharmacyActions } from '../hooks/use-pharmacy-action';

export function PharmacyDetailSheet({
  pharmacy,
  onClose,
}: {
  pharmacy: PharmacyResponse;
  onClose: () => void;
}) {
  const { approve, activate, suspend, revoke } = usePharmacyActions();

  const runApproved = () => {
    approve.mutate(pharmacy.id, {
      onSuccess: () => {
        toast.add({
          type: 'success',
          title: 'Officine approuvée',
          description: `L'officine de ${pharmacy.name} est désormais approuvée.`,
        });
      },
      onError: (error) => {
        toast.add({
          type: 'error',
          title: 'Approbation impossible',
          description: getErrorMessage(
            error,
            'Le serveur a refusé cette approbation.',
          ),
        });
      },
    });
  };

  const runActivated = () => {
    activate.mutate(pharmacy.id, {
      onSuccess: () => {
        toast.add({
          type: 'success',
          title: 'Officine réactivée',
          description: `L'accès comptoir de ${pharmacy.name} est de nouveau actif.`,
        });
      },
      onError: (error) => {
        toast.add({
          type: 'error',
          title: 'Réactivation impossible',
          description: getErrorMessage(
            error,
            'Le serveur a refusé cette réactivation.',
          ),
        });
      },
    });
  };

  const runSuspended = () => {
    suspend.mutate(pharmacy.id, {
      onSuccess: () => {
        toast.add({
          type: 'success',
          title: 'Officine suspendue',
          description: `Les encaissements de ${pharmacy.name} sont suspendus.`,
        });
      },
      onError: (error) => {
        toast.add({
          type: 'error',
          title: 'Suspension impossible',
          description: getErrorMessage(
            error,
            'Le serveur a refusé cette suspension.',
          ),
        });
      },
    });
  };

  const runRevoked = () => {
    revoke.mutate(pharmacy.id, {
      onSuccess: () => {
        toast.add({
          type: 'success',
          title: 'Officine révoquée',
          description: `Le partenariat avec ${pharmacy.name} est terminé.`,
        });
      },
      onError: (error) => {
        toast.add({
          type: 'error',
          title: 'Révocation impossible',
          description: getErrorMessage(
            error,
            'Le serveur a refusé cette révocation.',
          ),
        });
      },
    });
  };

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side="right"
        className={cn(
          'flex flex-col gap-0 overflow-hidden p-0',
          'inset-y-2! right-2! h-[calc(100%-1rem)] w-[26rem] rounded-2xl sm:max-w-[26rem]! md:w-[28rem]',
          'max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:h-[88dvh] max-md:w-full! max-md:rounded-b-none max-md:rounded-t-2xl',
        )}
      >
        <SheetHeader className="space-y-1.5 border-b bg-gradient-to-br from-emerald-50/80 to-transparent px-4 py-4 text-left dark:from-emerald-950/40">
          <div className="flex items-start gap-3 pr-6">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              <Building2 className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <SheetTitle className="truncate font-display text-base">
                {pharmacy.name}
              </SheetTitle>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pr-6">
            <PharmacyStatusBadge status={pharmacy.status} />
          </div>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
            Informations de l'officine
          </p>
          <dl className="mt-3 space-y-3 rounded-xl border bg-card p-4 text-sm">
            <Detail icon={MapPin} label="Localisation">
              {[pharmacy.city, pharmacy.region].filter(Boolean).join(' · ') ||
                '·'}
            </Detail>
            <Detail icon={Phone} label="Téléphone">
              <span className="font-mono text-xs">{pharmacy.phoneNumber}</span>
            </Detail>
            <Detail icon={Mail} label="Email">
              <span className="break-all">{pharmacy.contactEmail}</span>
            </Detail>
            <Detail icon={CalendarDays} label="Adhésion">
              {pharmacy.status === PharmacyStatus.PENDING
                ? 'Demande en attente'
                : pharmacy.approvedAt
                  ? `Approuvée le ${formatDate(pharmacy.approvedAt)}`
                  : 'Non approuvée'}
            </Detail>
            <Detail icon={ShieldCheck} label="Comptoir">
              {pharmacy.status === PharmacyStatus.ACTIVE
                ? 'Encaissements autorisés'
                : pharmacy.status === PharmacyStatus.SUSPENDED
                  ? 'Encaissements suspendus'
                  : pharmacy.status === PharmacyStatus.REVOKED
                    ? 'Accès comptoir fermé'
                    : 'En attente d’approbation'}
            </Detail>
          </dl>

          <p className="mt-5 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
            Actions
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {pharmacy.status === PharmacyStatus.PENDING && (
              <Button className="h-11 col-span-2" onClick={runApproved}>
                <ShieldCheck className="size-4" aria-hidden />
                Approuver l’officine
              </Button>
            )}
            {pharmacy.status === PharmacyStatus.ACTIVE && (
              <>
                <Button
                  variant="outline"
                  className="h-11 border-amber-200 text-amber-800 hover:bg-amber-50 dark:border-amber-900/60 dark:text-amber-300 dark:hover:bg-amber-950/30"
                  onClick={runSuspended}
                >
                  Suspendre
                </Button>
                <Button
                  variant="outline"
                  className="h-11 border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/30"
                  onClick={runRevoked}
                >
                  Révoquer
                </Button>
              </>
            )}
            {pharmacy.status === PharmacyStatus.SUSPENDED && (
              <>
                <Button className="h-11" onClick={runActivated}>
                  Réactiver
                </Button>
                <Button
                  variant="outline"
                  className="h-11 border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/30"
                  onClick={runRevoked}
                >
                  Révoquer
                </Button>
              </>
            )}
            {pharmacy.status === PharmacyStatus.REVOKED && (
              <p className="col-span-2 rounded-xl border border-dashed bg-muted/30 p-3.5 text-xs leading-relaxed text-muted-foreground">
                Le partenariat est terminé · l'accès comptoir de cette officine
                est fermé définitivement.
              </p>
            )}
          </div>
          {pharmacy.status !== PharmacyStatus.REVOKED && (
            <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
              La suspension est réversible ; la révocation met fin
              définitivement au partenariat et ferme l'accès comptoir des
              comptes rattachés.
            </p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
