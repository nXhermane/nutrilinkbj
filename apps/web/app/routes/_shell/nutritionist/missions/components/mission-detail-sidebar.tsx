import type { MissionResponse } from '@nutrilink/api/schemas';
import { MissionStatus, MissionType } from '@nutrilink/database/enums';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@nutrilink/ui/components/alert-dialog';
import { Button } from '@nutrilink/ui/components/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@nutrilink/ui/components/collapsible';
import { toast } from '@nutrilink/ui/components/toast';
import { ChevronDown } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { getErrorMessage } from '~/lib/error';
import {
  formatDate,
  formatFcfa,
  formatProfileName,
  formatWithdrawalCode,
} from '~/lib/format';
import { CopyableRef } from '~/routes/_shell/components/copiable-ref';
import { MissionStatusBadge } from '~/routes/_shell/components/status-badge';

import { useMissionDetailActions } from '../hooks/use-mission-detail-actions';
import { StateTimeline } from './state-timeline';

function showActionSuccess(title: string) {
  toast.add({
    type: 'success',
    title,
    description: 'La fiche affiche maintenant les données du serveur.',
  });
}

function showActionError(error: unknown) {
  toast.add({
    type: 'error',
    title: 'Action impossible',
    description: getErrorMessage(error, 'Le serveur a refusé cette action.'),
  });
}

export const MissionDetailSidebar = ({
  mission,
  isPrescriber,
  roleLabel,
}: {
  mission: MissionResponse;
  isPrescriber: boolean;
  roleLabel: string;
}) => {
  const { cancel, switchToPrivate } = useMissionDetailActions();
  const [confirmAction, setConfirmAction] = useState<
    'cancel' | 'switch' | null
  >(null);
  const canManageUnassignedMission =
    isPrescriber &&
    (mission.status === MissionStatus.OPEN ||
      mission.status === MissionStatus.APPLICATIONS_RECEIVED);
  const isMutating = cancel.isPending || switchToPrivate.isPending;

  const runConfirmedAction = () => {
    const action = confirmAction;
    setConfirmAction(null);

    if (action === 'cancel') {
      cancel.mutate(
        { missionId: mission.id },
        {
          onSuccess: () => showActionSuccess('Mission annulée'),
          onError: showActionError,
        },
      );
    } else if (action === 'switch') {
      switchToPrivate.mutate(
        { missionId: mission.id, input: {} },
        {
          onSuccess: () => showActionSuccess('Mission passée en privée'),
          onError: showActionError,
        },
      );
    }
  };

  return (
    <aside className="space-y-3 2xl:sticky 2xl:top-4">
      <section className="space-y-4 rounded-xl border bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-semibold">Suivi de la mission</h2>
          <MissionStatusBadge status={mission.status} />
        </div>
        <StateTimeline status={mission.status} type={mission.type} />
        <div className="space-y-3 border-t pt-3 text-sm">
          <DetailRow
            label="Type"
            value={mission.type === MissionType.PUBLIC ? 'Publique' : 'Privée'}
          />
          <DetailRow label="Votre rôle" value={roleLabel} />
          <DetailRow
            label="Tarif"
            value={
              mission.fixedFee === null ? '—' : formatFcfa(mission.fixedFee)
            }
          />
          <DetailRow label="Créée le" value={formatDate(mission.createdAt)} />
        </div>
      </section>

      <SidebarSection title="Échéances">
        <div className="space-y-3 text-sm">
          {mission.applicationsDeadline && (
            <DetailRow
              label="Fin des candidatures"
              value={formatDate(mission.applicationsDeadline)}
            />
          )}
          <DetailRow
            label="Livraison attendue"
            value={formatDate(mission.submissionDeadline)}
          />
          {isPrescriber && (
            <>
              <DetailRow
                label="Retrait prévu"
                value={formatDate(mission.pickupDate)}
              />
              <DetailRow
                label="Expiration du retrait"
                value={formatDate(mission.pickupExpirationDate)}
              />
              {mission.pickupCompletedAt && (
                <DetailRow
                  label="Remise confirmée"
                  value={formatDate(mission.pickupCompletedAt)}
                />
              )}
            </>
          )}
        </div>
      </SidebarSection>

      <SidebarSection title="Participants">
        <div className="space-y-2 text-sm">
          {isPrescriber && mission.patient && (
            <DetailRow label="Patient" value={mission.patient.pseudonym} />
          )}
          {mission.prescriber && (
            <DetailRow
              label="Prescripteur"
              value={formatProfileName(mission.prescriber)}
            />
          )}
          {mission.executor && (
            <DetailRow
              label="Exécutant"
              value={formatProfileName(mission.executor)}
            />
          )}
        </div>
      </SidebarSection>

      {mission.specialInstructions && (
        <SidebarSection title="Consignes">
          <p className="whitespace-pre-wrap text-sm text-muted-foreground">
            {mission.specialInstructions}
          </p>
        </SidebarSection>
      )}

      {isPrescriber && mission.withdrawalCode && (
        <SidebarSection title="Code de retrait">
          <p className="font-mono text-lg font-semibold tracking-wider">
            <CopyableRef
              value={formatWithdrawalCode(mission.withdrawalCode)}
              label={formatWithdrawalCode(mission.withdrawalCode)}
            />
          </p>
        </SidebarSection>
      )}

      {canManageUnassignedMission && (
        <SidebarSection title="Actions" defaultOpen>
          {mission.type === MissionType.PUBLIC && (
            <Button
              variant="outline"
              className="w-full"
              disabled={isMutating}
              onClick={() => setConfirmAction('switch')}
            >
              Passer en mission privée
            </Button>
          )}
          <Button
            variant="outline"
            className="w-full border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/30"
            disabled={isMutating}
            onClick={() => setConfirmAction('cancel')}
          >
            Annuler la mission
          </Button>
        </SidebarSection>
      )}

      <AlertDialog
        open={confirmAction !== null}
        onOpenChange={(open) => {
          if (!open && !isMutating) setConfirmAction(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction === 'cancel'
                ? 'Annuler cette mission ?'
                : 'Passer cette mission en privée ?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction === 'cancel'
                ? 'La mission sera annulée. Cette action est irréversible.'
                : 'Vous deviendrez l’exécutant et les candidatures en attente seront refusées.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isMutating}>Retour</AlertDialogCancel>
            <AlertDialogAction
              disabled={isMutating}
              onClick={runConfirmedAction}
            >
              Confirmer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  );
};

const DetailRow = ({ label, value }: { label: string; value: string }) => {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
};

const SidebarSection = ({
  children,
  defaultOpen = false,
  title,
}: {
  children: ReactNode;
  defaultOpen?: boolean;
  title: string;
}) => {
  return (
    <Collapsible
      defaultOpen={defaultOpen}
      className="overflow-hidden rounded-xl border bg-card shadow-sm"
    >
      <CollapsibleTrigger className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left font-display font-semibold transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
        <span>{title}</span>
        <ChevronDown
          className="size-4 shrink-0 text-muted-foreground"
          aria-hidden
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="border-t px-4 py-4">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
};
