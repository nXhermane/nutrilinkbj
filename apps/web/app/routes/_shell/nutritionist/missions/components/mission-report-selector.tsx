import type { ReportResponse } from '@nutrilink/api/schemas';
import { ReportStatus } from '@nutrilink/database/enums';
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@nutrilink/ui/components/alert';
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@nutrilink/ui/components/dialog';
import { toast } from '@nutrilink/ui/components/toast';
import { cn } from '@nutrilink/ui/lib/utils';
import { useInfiniteQuery } from '@tanstack/react-query';
import { FileText, Loader2, LockKeyhole, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { getErrorMessage } from '~/lib/error';
import { formatDate } from '~/lib/format';
import { REPORT_STATUS_META } from '~/lib/ui-meta';
import { CopyableRef } from '~/routes/_shell/components/copiable-ref';
import { EmptyState } from '~/routes/_shell/components/empty-state';
import { StatusBadge } from '~/routes/_shell/components/status-badge';

import { useMissionDetailActions } from '../hooks/use-mission-detail-actions';
import { missionsQueryOptions } from '../missions.queries';

export function MissionReportSelector({
  missionId,
  missionNumber,
  patientId,
  open,
  onOpenChange,
}: {
  missionId: string;
  missionNumber: string;
  patientId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const actions = useMissionDetailActions();
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [reportToAttach, setReportToAttach] = useState<ReportResponse | null>(
    null,
  );
  const reportsQuery = useInfiniteQuery({
    ...missionsQueryOptions.availableReports(patientId),
    enabled: open && Boolean(patientId),
  });
  const reports =
    reportsQuery.data?.pages.flatMap((page) => page.reports) ?? [];
  const availableReports = reports.filter(
    (report) =>
      report.status !== ReportStatus.LOCKED && report.lockedAt === null,
  );
  const drafts = availableReports.filter(
    (report) => report.status === ReportStatus.DRAFT,
  );
  const submittedReports = availableReports.filter(
    (report) => report.status === ReportStatus.SUBMITTED,
  );
  const selectedReport = submittedReports.find(
    (report) => report.id === selectedReportId,
  );

  const closeSelector = () => {
    onOpenChange(false);
    setSelectedReportId(null);
  };

  const attachReport = () => {
    if (!reportToAttach) return;

    actions.attachReport.mutate(
      { missionId, reportId: reportToAttach.id },
      {
        onSuccess: () => {
          toast.add({
            type: 'success',
            title: 'Compte rendu associé',
            description: 'Le compte rendu est maintenant verrouillé.',
          });
          setReportToAttach(null);
          closeSelector();
        },
        onError: (error) =>
          toast.add({
            type: 'error',
            title: 'Association impossible',
            description: getErrorMessage(
              error,
              'Le serveur a refusé l’association du compte rendu.',
            ),
          }),
      },
    );
  };

  const goToNewReport = () => {
    navigate(
      `/nutritionist/patients/${encodeURIComponent(patientId)}/new-report?missionId=${encodeURIComponent(missionId)}`,
    );
  };

  const goToEditReport = (reportId: string) => {
    navigate(
      `/nutritionist/patients/${encodeURIComponent(patientId)}/reports/${encodeURIComponent(reportId)}/edit?missionId=${encodeURIComponent(missionId)}`,
    );
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) closeSelector();
          else onOpenChange(true);
        }}
      >
        <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Choisir un compte rendu</DialogTitle>
            <DialogDescription>
              Sélectionnez un compte rendu ou modifiez un brouillon avant de
              l’associer à la mission{' '}
              <CopyableRef value={missionNumber} label={missionNumber} /> .
            </DialogDescription>
          </DialogHeader>

          <Alert>
            <LockKeyhole aria-hidden />
            <AlertTitle>L’association est définitive</AlertTitle>
            <AlertDescription>
              Un compte rendu associé sera verrouillé et ne pourra plus être
              modifié. Vérifiez son contenu avant de confirmer.
            </AlertDescription>
          </Alert>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
            {reportsQuery.isPending ? (
              <p className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Chargement des comptes rendus…
              </p>
            ) : reportsQuery.isError && reports.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="Comptes rendus indisponibles"
                description={getErrorMessage(
                  reportsQuery.error,
                  'Impossible de charger les comptes rendus de ce patient.',
                )}
                action={
                  <Button
                    variant="outline"
                    onClick={() => void reportsQuery.refetch()}
                  >
                    Réessayer
                  </Button>
                }
                compact
              />
            ) : (
              <>
                {drafts.length > 0 && (
                  <section aria-labelledby="mission-report-drafts-title">
                    <h3
                      id="mission-report-drafts-title"
                      className="mb-2 text-sm font-semibold"
                    >
                      Brouillons à finaliser
                    </h3>
                    <ul className="space-y-2">
                      {drafts.map((report) => (
                        <li
                          key={report.id}
                          className="flex flex-col gap-3 rounded-lg border bg-card p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <FileText
                                className="size-4 text-emerald-600"
                                aria-hidden
                              />
                              <span className="font-medium">Brouillon</span>
                              <StatusBadge
                                label={REPORT_STATUS_META[report.status].label}
                                tone={REPORT_STATUS_META[report.status].tone}
                                dot={false}
                              />
                            </div>
                            <p className="line-clamp-2 text-sm text-muted-foreground">
                              {report.therapeuticObjectives}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Créé le {formatDate(report.createdAt)}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            className="min-h-11 w-full gap-2 sm:w-auto"
                            onClick={() => goToEditReport(report.id)}
                          >
                            <Pencil className="size-4" aria-hidden />
                            Modifier avant de l'associer
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {submittedReports.length > 0 && (
                  <section aria-labelledby="mission-report-submitted-title">
                    <h3
                      id="mission-report-submitted-title"
                      className="mb-2 text-sm font-semibold"
                    >
                      Comptes rendus soumis
                    </h3>
                    <ul className="space-y-2">
                      {submittedReports.map((report) => {
                        const selected = report.id === selectedReportId;
                        return (
                          <li key={report.id}>
                            <button
                              type="button"
                              className={cn(
                                'min-h-11 w-full rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                                selected
                                  ? 'border-primary bg-primary/5'
                                  : 'bg-card hover:bg-muted/40',
                              )}
                              aria-pressed={selected}
                              aria-label={`Sélectionner le compte rendu du ${formatDate(report.createdAt)}`}
                              onClick={() => setSelectedReportId(report.id)}
                            >
                              <span className="flex flex-wrap items-start justify-between gap-2 sm:items-center">
                                <span className="flex min-w-0 items-start gap-2 font-medium">
                                  <FileText
                                    className="mt-0.5 size-4 shrink-0 text-emerald-600"
                                    aria-hidden
                                  />
                                  <span>
                                    Compte rendu ·{' '}
                                    {formatDate(report.createdAt)}
                                  </span>
                                </span>
                                <StatusBadge
                                  label={
                                    REPORT_STATUS_META[report.status].label
                                  }
                                  tone={REPORT_STATUS_META[report.status].tone}
                                  dot={false}
                                />
                              </span>
                              <span className="mt-1 block line-clamp-2 text-sm text-muted-foreground">
                                {report.therapeuticObjectives}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                )}

                {availableReports.length === 0 && !reportsQuery.hasNextPage && (
                  <EmptyState
                    icon={FileText}
                    title="Aucun compte rendu disponible"
                    description="Créez un brouillon ou soumettez un compte rendu existant pour l’associer à cette mission."
                    compact
                  />
                )}

                {reportsQuery.isError && (
                  <Alert variant="destructive">
                    <AlertTitle>Chargement incomplet</AlertTitle>
                    <AlertDescription>
                      Une page de comptes rendus n’a pas pu être chargée.
                      Réessayez avant de poursuivre.
                    </AlertDescription>
                  </Alert>
                )}
              </>
            )}
          </div>

          <div className="flex flex-col gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="outline"
              className="min-h-11 w-full gap-2 sm:w-auto"
              onClick={goToNewReport}
            >
              <Plus className="size-4" aria-hidden />
              Créer un compte rendu
            </Button>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:justify-end">
              {reportsQuery.hasNextPage && (
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11 w-full sm:w-auto"
                  disabled={reportsQuery.isFetchingNextPage}
                  onClick={() => void reportsQuery.fetchNextPage()}
                >
                  {reportsQuery.isFetchingNextPage && (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  )}
                  Charger plus
                </Button>
              )}
              <Button
                type="button"
                className="min-h-11 w-full gap-2 sm:w-auto"
                disabled={!selectedReport || actions.attachReport.isPending}
                onClick={() => setReportToAttach(selectedReport ?? null)}
              >
                <LockKeyhole className="size-4" aria-hidden />
                Associer et verrouiller
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={reportToAttach !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !actions.attachReport.isPending) {
            setReportToAttach(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Verrouiller et associer ce compte rendu ?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {reportToAttach
                ? `Le compte rendu du ${formatDate(reportToAttach.createdAt)} sera associé à la mission ${missionNumber}. Il sera verrouillé définitivement et ne pourra plus être modifié.`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actions.attachReport.isPending}>
              Annuler
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={actions.attachReport.isPending}
              onClick={(event) => {
                event.preventDefault();
                attachReport();
              }}
            >
              {actions.attachReport.isPending && (
                <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
              )}
              Confirmer le verrouillage
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
