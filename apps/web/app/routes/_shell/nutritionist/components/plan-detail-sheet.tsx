import type {
  MealPlanResponse,
  MealPlanVersionResponse,
} from '@nutrilink/api/schemas';
import { PlanStatus, PlanVersionStatus } from '@nutrilink/database/enums';
import { Badge } from '@nutrilink/ui/components/badge';
import { Button } from '@nutrilink/ui/components/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@nutrilink/ui/components/sheet';
import { toast } from '@nutrilink/ui/components/toast';
import { cn } from '@nutrilink/ui/lib/utils';
import {
  ArrowUpRight,
  Ban,
  CalendarDays,
  Eye,
  FileText,
  Loader2,
  Star,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { getErrorMessage } from '~/lib/error';
import { formatDate, formatPlanNote } from '~/lib/format';
import { useDocumentViewer } from '~/routes/_shell/components/document-viewer';
import { fetchNutritionistMealPlanDocument } from '~/routes/_shell/nutritionist/nutritionist.utils';

import { PlanStatusBadge } from './plan-status-badge';
import { PseudonymAvatar } from './pseudonym-avatar';

export function PlanDetailSheet({
  onClose,
  plan,
}: {
  plan: MealPlanResponse;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { openDocument } = useDocumentViewer();
  const [previewingVersion, setPreviewingVersion] = useState<number | null>(
    null,
  );
  const canPreviewPlan = plan.status !== PlanStatus.REVOKED;

  const previewVersion = async (version: number) => {
    if (!canPreviewPlan) return;
    setPreviewingVersion(version);
    try {
      const documentBlob = await fetchNutritionistMealPlanDocument(
        plan.id,
        version,
      );
      openDocument({
        blob: documentBlob,
        fileName: `Plan ${plan.planNumber} · version ${version}`,
        mimeType: 'application/pdf',
      });
    } catch (error) {
      toast.add({
        type: 'error',
        title: 'Aperçu impossible',
        description: getErrorMessage(
          error,
          'Le document du plan alimentaire n’a pas pu être chargé.',
        ),
      });
    } finally {
      setPreviewingVersion(null);
    }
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
          <SheetTitle className="flex flex-wrap items-center gap-2 font-display text-base">
            <FileText className="size-4 text-emerald-600" aria-hidden />
            <span className="font-mono">{plan.planNumber}</span>
            <PlanStatusBadge status={plan.status} />
          </SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground">
            Plan alimentaire · version active v{plan.activeVersionNumber}
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
          <section aria-label="Document">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
              Document
            </p>
            <div className="mt-3 rounded-xl border bg-card p-4">
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <FileText className="size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {plan.planNumber}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Version actuelle : v{plan.activeVersionNumber} ·{' '}
                    {formatDate(
                      plan.activeVersion?.uploadedAt ?? plan.createdAt,
                    )}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                className="mt-3 h-11 w-full gap-2"
                disabled={
                  !plan.activeVersion ||
                  !canPreviewPlan ||
                  previewingVersion !== null
                }
                onClick={() => void previewVersion(plan.activeVersionNumber)}
              >
                {previewingVersion === plan.activeVersionNumber ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Eye className="size-4" aria-hidden />
                )}
                {previewingVersion === plan.activeVersionNumber
                  ? 'Chargement du plan…'
                  : 'Voir le plan'}
              </Button>
            </div>
          </section>

          {plan.mission.rating && (
            <section aria-label="Note plateforme">
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2.5 dark:border-amber-900/50 dark:bg-amber-950/20">
                <span className="flex items-center gap-1 text-sm font-semibold">
                  <Star
                    className="size-3.5 fill-amber-400 text-amber-400"
                    aria-hidden
                  />
                  {formatPlanNote(plan.mission.rating)}/5
                </span>
              </div>
            </section>
          )}

          <section aria-label="Mission associée">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
              Mission associée
            </p>
            <div className="mt-3 space-y-2.5 rounded-xl border bg-card p-4 text-sm">
              {plan.patient && (
                <div className="flex items-center gap-2.5">
                  <PseudonymAvatar
                    name={plan.patient.pseudonym}
                    size="sm"
                    className="size-7 text-[10px]"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      Patient {plan.patient.pseudonym}
                    </p>
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between gap-3 border-t pt-2.5">
                <span className="font-mono text-sm font-semibold">
                  {plan.mission?.missionNumber ?? plan.missionId}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 gap-1.5"
                  onClick={() =>
                    plan.mission &&
                    navigate(`/nutritionist/missions/${plan.missionId}`)
                  }
                  disabled={!plan.mission}
                >
                  <ArrowUpRight className="size-3.5" aria-hidden />
                  Ouvrir la mission
                </Button>
              </div>
            </div>
          </section>

          <section aria-label="Dates clés">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
              Dates clés
            </p>
            <dl className="mt-3 space-y-2.5 rounded-xl border bg-card p-4 text-sm">
              <DateRow
                icon={CalendarDays}
                label="Disponible dès"
                value={formatDate(plan.availableAt)}
              />
              <DateRow
                icon={CalendarDays}
                label="Première remise"
                value={
                  plan.firstDeliveredAt
                    ? formatDate(plan.firstDeliveredAt)
                    : '·'
                }
              />
            </dl>
          </section>

          <section aria-label="Historique des versions">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
              Historique des versions ({plan.versions.length})
            </p>
            <ul className="mt-3 space-y-2">
              {plan.versions.toReversed().map((ver) => (
                <VersionRow
                  key={ver.version}
                  version={ver}
                  canPreview={
                    canPreviewPlan &&
                    (ver.status !== PlanVersionStatus.REJECTED ||
                      ver.version === plan.activeVersionNumber)
                  }
                  isLoading={previewingVersion === ver.version}
                  isPreviewing={previewingVersion !== null}
                  onPreview={() => void previewVersion(ver.version)}
                />
              ))}
            </ul>
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function DateRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
        <Icon className="size-3.5" aria-hidden />
        {label}
      </dt>
      <dd className="text-sm font-medium">{value}</dd>
    </div>
  );
}

function VersionRow({
  version,
  canPreview,
  isLoading,
  isPreviewing,
  onPreview,
}: {
  version: MealPlanVersionResponse;
  canPreview: boolean;
  isLoading: boolean;
  isPreviewing: boolean;
  onPreview: () => void;
}) {
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-xs">
      <span className="font-mono text-sm font-semibold">
        v{version.version}
      </span>
      <Badge
        variant="outline"
        className={cn(
          'font-normal',
          version.status === PlanVersionStatus.ACCEPTED &&
            'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300',
          version.status === PlanVersionStatus.REJECTED &&
            'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300',
          version.status === PlanVersionStatus.WATERMARKED &&
            'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300',
        )}
      >
        {version.status === PlanVersionStatus.ACCEPTED
          ? 'Acceptée'
          : version.status === PlanVersionStatus.REJECTED
            ? 'Refusée'
            : version.status === PlanVersionStatus.WATERMARKED
              ? 'Marquée'
              : 'En traitement'}
      </Badge>
      <span className="text-muted-foreground">
        {formatDate(version.uploadedAt)}
      </span>
      {version.rejectionReason && (
        <span className="flex w-full items-center gap-1 text-rose-700 dark:text-rose-300">
          <Ban className="size-3 shrink-0" aria-hidden />
          <span className="min-w-0 truncate">{version.rejectionReason}</span>
        </span>
      )}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="ml-auto h-7 shrink-0 gap-1 px-2 text-[11px]"
        disabled={!canPreview || isPreviewing}
        onClick={onPreview}
        aria-label={`Voir la version ${version.version}`}
      >
        {isLoading ? (
          <Loader2 className="size-3 animate-spin" aria-hidden />
        ) : (
          <Eye className="size-3" aria-hidden />
        )}{' '}
        {isLoading ? 'Chargement…' : 'Voir'}
      </Button>
    </li>
  );
}
