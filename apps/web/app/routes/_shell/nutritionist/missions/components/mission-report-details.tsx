import type {
  ReportBriefResponse,
  ReportResponse,
} from '@nutrilink/api/schemas';
import { Button } from '@nutrilink/ui/components/button';
import { ChevronDown, Eye, Loader2 } from 'lucide-react';

import { formatDate } from '~/lib/format';
import {
  MISSION_REPORT_GENDER_LABELS,
  REPORT_BUDGET_LABELS,
  REPORT_STATUS_META,
} from '~/lib/ui-meta';
import { StatusBadge } from '~/routes/_shell/components/status-badge';

export const MissionReportDetails = ({
  report,
  isPrescriber,
  onOpenAttachment,
  openingAttachmentId,
}: {
  report: ReportResponse | ReportBriefResponse;
  isPrescriber: boolean;
  onOpenAttachment: (attachmentId: string, fileName: string) => void;
  openingAttachmentId: string | null;
}) => {
  const reportStatus =
    'status' in report ? REPORT_STATUS_META[report.status] : null;
  const reportSections = [
    { label: 'Objectifs thérapeutiques', value: report.therapeuticObjectives },
    { label: 'Observations cliniques', value: report.clinicalObservations },
    ...(report.allergiesIntolerances.length > 0
      ? [
          {
            label: 'Allergies et intolérances',
            value: report.allergiesIntolerances.join(', '),
          },
        ]
      : []),
    ...(report.associatedPathologies.length > 0
      ? [
          {
            label: 'Pathologies associées',
            value: report.associatedPathologies.join(', '),
          },
        ]
      : []),
    ...(report.culturalRestrictions
      ? [
          {
            label: 'Restrictions culturelles',
            value: report.culturalRestrictions,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-3 rounded-xl border bg-card p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">Synthèse clinique</p>
        {reportStatus && (
          <StatusBadge
            label={reportStatus.label}
            tone={reportStatus.tone}
            dot={false}
          />
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 text-sm sm:gap-3">
        <ReportValue label="Âge" value={`${report.patientAge} ans`} />
        <ReportValue
          label="Genre"
          value={MISSION_REPORT_GENDER_LABELS[report.patientGender]}
        />
        <ReportValue label="Poids" value={`${report.weightKg} kg`} />
        <ReportValue label="Taille" value={`${report.heightCm} cm`} />
        <ReportValue label="IMC" value={report.bmi.toFixed(1)} />
        <ReportValue
          label="Budget alimentaire"
          value={REPORT_BUDGET_LABELS[report.dietaryBudgetTier]}
        />
        <ReportValue label="Créé le" value={formatDate(report.createdAt)} />
        <ReportValue
          label={isPrescriber ? 'Pièces jointes' : 'Pièces anonymisées'}
          value={String(report.attachments.length)}
        />
      </div>
      <div className="space-y-2 border-t pt-3">
        <h3 className="text-sm font-semibold">Informations cliniques</h3>
        <div className="space-y-2">
          {reportSections.map(({ label, value }) => (
            <ReportText key={label} label={label} value={value} />
          ))}
        </div>
      </div>
      {report.attachments.length > 0 && (
        <section
          aria-labelledby="mission-report-attachments-title"
          className="space-y-2 border-t pt-3"
        >
          <h3
            id="mission-report-attachments-title"
            className="text-sm font-semibold"
          >
            {isPrescriber ? 'Pièces jointes' : 'Pièces anonymisées'}
          </h3>
          <ul className="space-y-2">
            {report.attachments.map((attachment) => (
              <li
                key={attachment.id}
                className="flex min-h-11 flex-wrap items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2"
              >
                <span className="min-w-0 flex-1 break-all text-sm">
                  {attachment.fileName}
                </span>
                {isPrescriber && (
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {attachment.isAnonymized
                      ? 'Anonymisée'
                      : 'Prescripteur uniquement'}
                  </span>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 shrink-0 gap-2"
                  aria-label={`Visualiser ${attachment.fileName}`}
                  disabled={openingAttachmentId !== null}
                  onClick={() =>
                    onOpenAttachment(attachment.id, attachment.fileName)
                  }
                >
                  {openingAttachmentId === attachment.id ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <Eye className="size-4" aria-hidden />
                  )}
                  {openingAttachmentId === attachment.id
                    ? 'Chargement…'
                    : 'Visualiser'}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

const ReportValue = ({ label, value }: { label: string; value: string }) => {
  return (
    <div className="min-w-0 rounded-lg bg-muted/40 px-2.5 py-2 sm:px-3">
      <p className="text-xs leading-4 text-muted-foreground">{label}</p>
      <p className="mt-0.5 break-words font-medium leading-snug">{value}</p>
    </div>
  );
};

const ReportText = ({ label, value }: { label: string; value: string }) => {
  return (
    <details className="group min-w-0 rounded-lg bg-muted/30">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 [&::-webkit-details-marker]:hidden">
        <span>{label}</span>
        <ChevronDown
          className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <p className="mx-3 mb-3 max-w-prose whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
        {value}
      </p>
    </details>
  );
};
