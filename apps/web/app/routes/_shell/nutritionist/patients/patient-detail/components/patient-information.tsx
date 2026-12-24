import { Badge } from '@nutrilink/ui/components/badge';
import { Button } from '@nutrilink/ui/components/button';
import { ScrollArea } from '@nutrilink/ui/components/scroll-area';
import { toast } from '@nutrilink/ui/components/toast';
import {
  CalendarDays,
  ClipboardList,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';

import { getErrorMessage } from '~/lib/error';
import { formatDate, formatRelative } from '~/lib/format';
import { REPORT_BUDGET_LABELS, REPORT_STATUS_META } from '~/lib/ui-meta';
import { EmptyState } from '~/routes/_shell/components/empty-state';
import {
  MissionStatusBadge,
  StatusBadge,
} from '~/routes/_shell/components/status-badge';

import { PatientStatusBadge } from '../../components/patient-status-badge';
import { usePatientDetailActions } from '../hooks/use-patient-detail-actions';
import type { PatientOverview } from '../patient-detail.queries';

function bmiCategory(bmi: number): string | undefined {
  if (bmi < 18.5) return 'Insuffisance pondérale';
  if (bmi < 25) return 'Corpulence normale';
  if (bmi < 30) return 'Surpoids';
  return 'Obésité';
}

export function PatientInformation({
  overview,
}: {
  overview: PatientOverview;
}) {
  const { patient, reports, missions } = overview;
  const { update } = usePatientDetailActions();
  const latest = reports[0];
  const previous = reports[1];

  const weightDelta =
    latest && previous
      ? Number((latest.weightKg - previous.weightKg).toFixed(1))
      : null;
  const bmiDelta =
    latest && previous ? Number((latest.bmi - previous.bmi).toFixed(1)) : null;

  const recordConsent = () => {
    update.mutate(
      { patientId: patient.id, data: { consentGiven: true } },
      {
        onSuccess: () => {
          toast.add({
            type: 'success',
            title: 'Consentement enregistré',
          });
        },
        onError: (error) => {
          toast.add({
            type: 'error',
            title: 'Enregistrement impossible',
            description: getErrorMessage(
              error,
              'Le serveur a refusé l’enregistrement du consentement.',
            ),
          });
        },
      },
    );
  };

  const measures = latest
    ? [
        { label: 'Âge', value: `${latest.patientAge} ans` },
        { label: 'Poids', value: `${latest.weightKg} kg` },
        { label: 'Taille', value: `${latest.heightCm} cm` },
        {
          label: 'IMC',
          value: latest.bmi.toFixed(1),
          hint: latest.patientAge >= 18 ? bmiCategory(latest.bmi) : undefined,
        },
        {
          label: 'Budget',
          value: REPORT_BUDGET_LABELS[latest.dietaryBudgetTier],
        },
      ]
    : [];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">
            Numéro patient
          </p>
          <p className="mt-1 font-mono text-sm font-semibold">
            {patient.uniqueNumber}
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Statut</p>
          <div className="mt-1.5">
            <PatientStatusBadge status={patient.status} />
          </div>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">
            Consentement
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            {patient.consentGiven ? (
              <Badge className="gap-1 border-transparent bg-emerald-100 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-900/50 dark:text-emerald-300">
                <ShieldCheck className="size-3" aria-hidden />
                Oui · exprès
              </Badge>
            ) : (
              <>
                <Badge variant="outline" className="text-muted-foreground">
                  Non recueilli
                </Badge>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                  disabled={update.isPending}
                  onClick={recordConsent}
                >
                  <ShieldCheck className="size-3" aria-hidden />
                  {update.isPending
                    ? 'Enregistrement…'
                    : 'Recueillir le consentement'}
                </Button>
              </>
            )}
          </div>
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            {patient.consentRecordedAt
              ? `Recueilli le ${formatDate(patient.consentRecordedAt)}.`
              : 'Aucun consentement enregistré.'}
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <CalendarDays className="size-3.5" aria-hidden />
            Créé le
          </p>
          <p className="mt-1 text-sm font-semibold">
            {formatDate(patient.createdAt)}
          </p>
        </div>
      </div>

      <section aria-labelledby="patient-clinical-title">
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <h2
            id="patient-clinical-title"
            className="flex items-center gap-2 text-base font-semibold"
          >
            <Stethoscope className="size-4 text-emerald-600" aria-hidden />
            Synthèse clinique
          </h2>
          {latest && (
            <>
              <StatusBadge
                label={REPORT_STATUS_META[latest.status].label}
                tone={REPORT_STATUS_META[latest.status].tone}
                dot={false}
              />
              <span
                className="text-xs font-normal text-muted-foreground"
                suppressHydrationWarning
              >
                Dernier relevé : {formatRelative(latest.createdAt)}
              </span>
            </>
          )}
        </div>
        {latest ? (
          <div className="space-y-4 rounded-xl border bg-card p-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {measures.map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg bg-muted/50 px-3 py-2 text-center"
                >
                  <p className="text-[11px] text-muted-foreground">
                    {item.label}
                  </p>
                  <p className="font-mono text-sm font-semibold">
                    {item.value}
                  </p>
                  {item.hint && (
                    <p className="mt-0.5 text-[10px] leading-tight text-muted-foreground">
                      {item.hint}
                    </p>
                  )}
                </div>
              ))}
            </div>
            {previous && weightDelta !== null && bmiDelta !== null && (
              <p className="rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                Évolution depuis le compte rendu du{' '}
                {formatDate(previous.createdAt)} : poids {weightDelta} kg · IMC{' '}
                {bmiDelta}
              </p>
            )}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Profil médical
              </p>
              <div className="flex flex-wrap gap-1.5">
                {latest.allergiesIntolerances.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Aucune allergie déclarée
                  </p>
                ) : (
                  latest.allergiesIntolerances.map((allergy) => (
                    <Badge key={allergy} variant="outline">
                      {allergy}
                    </Badge>
                  ))
                )}
              </div>
              {latest.associatedPathologies.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {latest.associatedPathologies.map((pathology) => (
                    <Badge key={pathology} variant="outline">
                      {pathology}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <p className="rounded-xl border border-dashed bg-muted/30 p-4 text-sm text-muted-foreground">
            Aucun compte rendu clinique enregistré pour ce patient.
          </p>
        )}
      </section>

      <section aria-labelledby="patient-missions-title">
        <h2
          id="patient-missions-title"
          className="mb-3 text-base font-semibold"
        >
          Missions du patient
        </h2>
        {missions.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="Aucune mission"
            description="Les missions liées à ce patient apparaîtront ici."
            compact
          />
        ) : (
          <ScrollArea className="max-h-96 rounded-xl border bg-card pr-3">
            <ul className="p-2">
              {missions.map((mission) => (
                <li
                  key={mission.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-3 last:border-b-0"
                >
                  <span className="font-mono text-sm font-semibold">
                    {mission.missionNumber}
                  </span>
                  <MissionStatusBadge status={mission.status} />
                  <span
                    className="text-xs text-muted-foreground"
                    suppressHydrationWarning
                  >
                    Échéance : {formatRelative(mission.submissionDeadline)}
                  </span>
                </li>
              ))}
            </ul>
          </ScrollArea>
        )}
      </section>
    </div>
  );
}
