import { ReportStatus } from '@nutrilink/database/enums';
import { Badge } from '@nutrilink/ui/components/badge';
import { ScrollArea } from '@nutrilink/ui/components/scroll-area';
import { toast } from '@nutrilink/ui/components/toast';
import { cn } from '@nutrilink/ui/lib/utils';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FileText, Lock, Pencil, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { getErrorMessage } from '~/lib/error';
import { formatDate } from '~/lib/format';
import { REPORT_STATUS_META } from '~/lib/ui-meta';
import { useDocumentViewer } from '~/routes/_shell/components/document-viewer';
import { EmptyState } from '~/routes/_shell/components/empty-state';
import { StatusBadge } from '~/routes/_shell/components/status-badge';
import { TooltipIconButton } from '~/routes/_shell/components/tooltip-icon-button';
import { submitNutritionistReport } from '~/routes/_shell/nutritionist/missions/missions.mutations';
import { missionsQueryKeys } from '~/routes/_shell/nutritionist/missions/missions.queries';

import { fetchNutritionistReportAttachmentDocument } from '../../../nutritionist.utils';
import type { PatientOverview } from '../patient-detail.queries';
import { patientDetailQueryKeys } from '../patient-detail.queries';
import { ReportDetailSheet } from './report-detail-sheet';

export function PatientReports({ overview }: { overview: PatientOverview }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { openDocument } = useDocumentViewer();
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [previewingAttachmentId, setPreviewingAttachmentId] = useState<
    string | null
  >(null);
  const submitReport = useMutation({
    mutationFn: submitNutritionistReport,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: patientDetailQueryKeys.overview(overview.patient.id),
        }),
        queryClient.invalidateQueries({
          queryKey: missionsQueryKeys.availableReports(overview.patient.id),
        }),
      ]);
    },
  });
  const selectedReport = overview.reports.find(
    (report) => report.id === selectedReportId,
  );

  const handleSubmitReport = async (reportId: string) => {
    try {
      await submitReport.mutateAsync(reportId);
      toast.add({
        type: 'success',
        title: 'Compte rendu soumis',
        description:
          'Il ne peut désormais plus être modifié et peut être associé à une mission.',
      });
      return true;
    } catch (error) {
      toast.add({
        type: 'error',
        title: 'Soumission impossible',
        description: getErrorMessage(
          error,
          'Le compte rendu a peut-être déjà changé de statut. Rechargez la fiche avant de réessayer.',
        ),
      });
      return false;
    }
  };

  const handlePreviewAttachment = async (
    reportId: string,
    attachmentId: string,
    fileName: string,
  ) => {
    setPreviewingAttachmentId(attachmentId);

    try {
      const documentBlob = await fetchNutritionistReportAttachmentDocument(
        reportId,
        attachmentId,
      );
      openDocument({
        blob: documentBlob,
        fileName,
        mimeType: documentBlob.type,
      });
    } catch (error) {
      toast.add({
        type: 'error',
        title: 'Aperçu impossible',
        description: getErrorMessage(
          error,
          'La pièce jointe n’a pas pu être chargée.',
        ),
      });
    } finally {
      setPreviewingAttachmentId(null);
    }
  };

  if (overview.reports.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title="Aucun compte rendu"
        description="Les comptes rendus de consultation de ce patient apparaîtront ici."
        compact
      />
    );
  }

  return (
    <>
      <ScrollArea className="max-h-[calc(100dvh-10rem)] rounded-xl border bg-card">
        <ul className="p-2">
          {overview.reports.map((report, index) => {
            const mission = overview.missions.find(
              (item) => item.reportId === report.id,
            );
            return (
              <li
                key={report.id}
                className={cn(
                  index === overview.reports.length - 1
                    ? 'rounded-lg px-3 py-3'
                    : 'rounded-lg border-b px-3 py-3',
                  'transition-colors cursor-pointer hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                )}
                aria-label={`Voir le détail du compte rendu du ${formatDate(report.createdAt)}`}
                onClick={() => {
                  setSelectedReportId(report.id);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setSelectedReportId(report.id);
                  }
                }}
                role="button"
                tabIndex={0}
              >
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1 rounded-lg text-left">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-medium">
                        <FileText
                          className="size-4 text-emerald-600"
                          aria-hidden
                        />
                        Compte rendu
                        {mission && (
                          <span className="font-mono text-xs font-normal text-muted-foreground">
                            {mission.missionNumber}
                          </span>
                        )}
                      </span>
                      <StatusBadge
                        label={REPORT_STATUS_META[report.status].label}
                        tone={REPORT_STATUS_META[report.status].tone}
                        dot={false}
                      />
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-sm">
                      <span className="font-medium">Objectifs :</span>{' '}
                      {report.therapeuticObjectives || '-'}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Créé le {formatDate(report.createdAt)} ·{' '}
                      {report.patientAge} ans · {report.weightKg} kg · IMC{' '}
                      {report.bmi.toFixed(1)}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {report.lockedAt && (
                        <Badge variant="outline" className="gap-1">
                          <Lock className="size-3" aria-hidden />
                          Verrouillé le {formatDate(report.lockedAt)}
                        </Badge>
                      )}
                      {report.attachments.length > 0 && (
                        <Badge variant="outline" className="gap-1">
                          <ShieldCheck className="size-3" aria-hidden />
                          {report.attachments.length} pièce
                          {report.attachments.length > 1 ? 's' : ''}
                        </Badge>
                      )}
                    </div>
                  </div>
                  {report.status === ReportStatus.DRAFT && (
                    <TooltipIconButton
                      label="Modifier ce compte rendu"
                      icon={Pencil}
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(
                          `/nutritionist/patients/${encodeURIComponent(overview.patient.id)}/reports/${encodeURIComponent(report.id)}/edit`,
                        );
                      }}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </ScrollArea>
      {selectedReport && (
        <ReportDetailSheet
          key={selectedReport.id}
          report={selectedReport}
          patientPseudonym={overview.patient.pseudonym}
          onClose={() => setSelectedReportId(null)}
          onSubmit={() => handleSubmitReport(selectedReport.id)}
          isSubmitting={submitReport.isPending}
          onEdit={() =>
            navigate(
              `/nutritionist/patients/${encodeURIComponent(overview.patient.id)}/reports/${encodeURIComponent(selectedReport.id)}/edit`,
            )
          }
          onPreviewAttachment={(attachmentId, fileName) =>
            void handlePreviewAttachment(
              selectedReport.id,
              attachmentId,
              fileName,
            )
          }
          previewingAttachmentId={previewingAttachmentId}
        />
      )}
    </>
  );
}
