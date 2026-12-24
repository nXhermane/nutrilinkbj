import { ReportStatus } from '@nutrilink/database/enums';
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
import { Badge } from '@nutrilink/ui/components/badge';
import { Button } from '@nutrilink/ui/components/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@nutrilink/ui/components/sheet';
import { cn } from '@nutrilink/ui/lib/utils';
import {
  ClipboardList,
  Eye,
  FileText,
  Loader2,
  Paperclip,
  Pencil,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';

import { formatDate } from '~/lib/format';
import {
  REPORT_BUDGET_LABELS,
  REPORT_GENDER_LABELS,
  REPORT_STATUS_META,
} from '~/lib/ui-meta';
import { StatusBadge } from '~/routes/_shell/components/status-badge';

import type { PatientOverview } from '../patient-detail.queries';

type PatientReport = PatientOverview['reports'][number];

export function ReportDetailSheet({
  report,
  patientPseudonym,
  onClose,
  onEdit,
  onSubmit,
  onPreviewAttachment,
  previewingAttachmentId,
  isSubmitting,
}: {
  report: PatientReport;
  patientPseudonym: string;
  onClose: () => void;
  onEdit: () => void;
  onSubmit: () => Promise<boolean>;
  onPreviewAttachment: (attachmentId: string, fileName: string) => void;
  previewingAttachmentId: string | null;
  isSubmitting: boolean;
}) {
  const [isSubmitDialogOpen, setIsSubmitDialogOpen] = useState(false);
  const measures = [
    { label: 'Âge', value: `${report.patientAge} ans` },
    { label: 'Genre', value: REPORT_GENDER_LABELS[report.patientGender] },
    { label: 'Poids', value: `${report.weightKg} kg` },
    { label: 'Taille', value: `${report.heightCm} cm` },
    { label: 'IMC', value: report.bmi.toFixed(1) },
    { label: 'Budget', value: REPORT_BUDGET_LABELS[report.dietaryBudgetTier] },
  ];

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
          'inset-y-2! right-2! h-[calc(100%-1rem)] w-[30rem] rounded-2xl sm:max-w-[30rem]! md:w-[34rem]',
          'max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:h-[88dvh] max-md:w-full! max-md:rounded-b-none max-md:rounded-t-2xl',
        )}
      >
        <SheetHeader className="space-y-1.5 border-b bg-gradient-to-br from-emerald-50/80 to-transparent px-4 py-4 text-left dark:from-emerald-950/40">
          <div className="flex items-start gap-3 pr-6">
            <ClipboardList
              className="mt-0.5 size-5 shrink-0 text-emerald-600"
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              <SheetTitle className="font-display text-base">
                Compte rendu de consultation
              </SheetTitle>
              <SheetDescription className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                <span>Patient {patientPseudonym}</span>
                <span aria-hidden>·</span>
                <span>Rédigé le {formatDate(report.createdAt)}</span>
                {report.lockedAt && (
                  <>
                    <span aria-hidden>·</span>
                    <span>Verrouillé le {formatDate(report.lockedAt)}</span>
                  </>
                )}
              </SheetDescription>
              <StatusBadge
                label={REPORT_STATUS_META[report.status].label}
                tone={REPORT_STATUS_META[report.status].tone}
                dot={false}
                className="mt-2"
              />
            </div>
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
          <section
            aria-labelledby="report-measures-title"
            className="space-y-2"
          >
            <h3
              id="report-measures-title"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Mesures et profil
            </h3>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {measures.map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg bg-muted/50 px-3 py-2 text-center"
                >
                  <dt className="text-[11px] text-muted-foreground">
                    {item.label}
                  </dt>
                  <dd className="font-mono text-sm font-semibold">
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="report-health-title" className="space-y-2">
            <h3
              id="report-health-title"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Profil médical et alimentaire
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {report.allergiesIntolerances.map((allergy) => (
                <Badge
                  key={`allergy-${allergy}`}
                  variant="outline"
                  className="border-rose-200 bg-rose-50 font-normal text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  Allergie ou intolérance · {allergy}
                </Badge>
              ))}
              {report.associatedPathologies.map((pathology) => (
                <Badge
                  key={`pathology-${pathology}`}
                  variant="outline"
                  className="border-amber-200 bg-amber-50 font-normal text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300"
                >
                  {pathology}
                </Badge>
              ))}
              {report.culturalRestrictions && (
                <Badge variant="outline" className="font-normal">
                  {report.culturalRestrictions}
                </Badge>
              )}
              {report.allergiesIntolerances.length === 0 &&
                report.associatedPathologies.length === 0 &&
                !report.culturalRestrictions && (
                  <p className="text-sm text-muted-foreground">
                    Aucun élément médical ou alimentaire renseigné.
                  </p>
                )}
            </div>
          </section>

          <section
            aria-labelledby="report-content-title"
            className="space-y-3 rounded-xl border bg-card p-4"
          >
            <h3
              id="report-content-title"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Compte rendu
            </h3>
            <div>
              <h4 className="text-sm font-semibold">
                Objectifs thérapeutiques
              </h4>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">
                {report.therapeuticObjectives || 'Aucun objectif renseigné.'}
              </p>
            </div>
            <div className="border-t pt-3">
              <h4 className="text-sm font-semibold">
                Contexte de vie et observations
              </h4>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">
                {report.clinicalObservations ||
                  'Aucune observation renseignée.'}
              </p>
            </div>
          </section>

          {report.previousPlanIds.length > 0 && (
            <section
              aria-label="Plans antérieurs sélectionnés"
              className="flex items-center justify-between gap-3 rounded-xl border bg-muted/30 px-3 py-2.5"
            >
              <span className="text-sm">Plans antérieurs sélectionnés</span>
              <Badge variant="secondary">{report.previousPlanIds.length}</Badge>
            </section>
          )}

          {report.attachments.length > 0 && (
            <section
              aria-labelledby="report-attachments-title"
              className="space-y-2"
            >
              <h3
                id="report-attachments-title"
                className="flex items-center gap-2 text-sm font-semibold"
              >
                <Paperclip className="size-4 text-emerald-600" aria-hidden />
                Pièces jointes
                <Badge variant="secondary" className="font-normal">
                  {report.attachments.length}
                </Badge>
              </h3>
              <ul className="space-y-1.5">
                {report.attachments.map((attachment) => (
                  <li
                    key={attachment.id}
                    className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2"
                  >
                    <FileText
                      className="size-4 shrink-0 text-emerald-600"
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1 break-all text-sm">
                      {attachment.fileName}
                    </span>
                    <Badge variant="outline" className="gap-1 font-normal">
                      <ShieldCheck className="size-3" aria-hidden />
                      {attachment.isAnonymized
                        ? 'Anonymisée'
                        : 'Non anonymisée'}
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-11 shrink-0 gap-2"
                      aria-label={`Visualiser ${attachment.fileName}`}
                      disabled={previewingAttachmentId !== null}
                      onClick={() =>
                        onPreviewAttachment(attachment.id, attachment.fileName)
                      }
                    >
                      {previewingAttachmentId === attachment.id ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden />
                      ) : (
                        <Eye className="size-4" aria-hidden />
                      )}
                      {previewingAttachmentId === attachment.id
                        ? 'Chargement…'
                        : 'Visualiser'}
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {report.status === ReportStatus.DRAFT && (
          <SheetFooter className="border-t bg-background/60 px-4 py-3">
            <div className="flex w-full gap-2">
              <Button
                variant="outline"
                className="h-10 flex-1 gap-2"
                onClick={onEdit}
              >
                <Pencil className="size-4" aria-hidden />
                Modifier
              </Button>
              <AlertDialog
                open={isSubmitDialogOpen}
                onOpenChange={setIsSubmitDialogOpen}
              >
                <Button
                  className="h-10 flex-1 gap-2"
                  disabled={isSubmitting}
                  onClick={() => setIsSubmitDialogOpen(true)}
                >
                  <Send className="size-4" aria-hidden />
                  Soumettre
                </Button>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      Soumettre ce compte rendu ?
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      Une fois soumis, ce compte rendu et ses pièces jointes ne
                      pourront plus être modifiés. Il restera disponible pour
                      être associé à une mission.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={isSubmitting}>
                      Annuler
                    </AlertDialogCancel>
                    <AlertDialogAction
                      disabled={isSubmitting}
                      onClick={(event) => {
                        event.preventDefault();
                        void (async () => {
                          if (await onSubmit()) {
                            setIsSubmitDialogOpen(false);
                          }
                        })();
                      }}
                    >
                      Confirmer la soumission
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
