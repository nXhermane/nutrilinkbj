import {
  REPORT_CLINICAL_OBSERVATIONS_MAX_LENGTH,
  REPORT_CULTURAL_RESTRICTIONS_MAX_LENGTH,
  REPORT_THERAPEUTIC_OBJECTIVES_MAX_LENGTH,
  ReportDraftSchema,
  type ReportAttachmentResponse,
  type ReportDraftInput,
} from '@nutrilink/api/schemas';
import { Button } from '@nutrilink/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@nutrilink/ui/components/card';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@nutrilink/ui/components/field';
import { Input } from '@nutrilink/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@nutrilink/ui/components/select';
import { Textarea } from '@nutrilink/ui/components/textarea';
import { toast } from '@nutrilink/ui/components/toast';
import {
  ArrowLeft,
  ClipboardList,
  FileText,
  HeartPulse,
  LockKeyhole,
  Loader2,
  Stethoscope,
  Target,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';
import {
  Controller,
  useForm,
  useWatch,
  type DefaultValues,
} from 'react-hook-form';

import { createTypeboxResolver } from '~/lib/typebox-resolver';
import { REPORT_BUDGET_OPTIONS, REPORT_GENDER_OPTIONS } from '~/lib/ui-meta';
import { PageHeader } from '~/routes/_shell/components/page-header';
import { TagInput } from '~/routes/_shell/components/tag-input';

import type { PatientOverview } from '../patient-detail.queries';
import {
  ReportAttachmentsField,
  type PendingReportAttachment,
} from './report-attachments-field';

export type { PendingReportAttachment } from './report-attachments-field';

const ALLERGY_SUGGESTIONS = [
  'Arachide',
  'Lactose',
  'Gluten',
  'Œuf',
  'Poisson',
  'Fruits de mer',
  'Soja',
];

const PATHOLOGY_SUGGESTIONS = [
  'Diabète type 2',
  'Hypertension',
  'Anémie ferriprive',
  'Pré-diabète',
  'Obésité',
  'Dyslipidémie',
  'Arthrose',
];

function handleInvalidReportForm() {
  toast.add({
    type: 'error',
    title: 'Champs requis manquants',
    description: 'Vérifiez les champs signalés avant d’enregistrer.',
  });
  const firstInvalidField = document.querySelector<HTMLElement>(
    '[aria-invalid="true"]',
  );
  firstInvalidField?.scrollIntoView({ block: 'center' });
  firstInvalidField?.focus();
}

function notifyUnreviewedAttachments() {
  toast.add({
    type: 'error',
    title: 'Vérification requise',
    description: 'Prévisualisez et vérifiez chaque fichier avant l’envoi.',
  });
}

export const ReportForm = ({
  overview,
  initialValues,
  isSubmitting,
  onSubmit,
  onSubmitAndAttach,
  attachments,
  onUploadAttachments,
  onDeleteAttachment,
  onCancel,
  title,
  submitLabel,
  attachSubmitLabel,
  backBtn,
}: {
  overview: Pick<PatientOverview, 'patient'> &
    Partial<Pick<PatientOverview, 'plans'>>;
  initialValues: DefaultValues<ReportDraftInput>;
  isSubmitting: boolean;
  onSubmit: (
    values: ReportDraftInput,
    attachments: PendingReportAttachment[],
  ) => void;
  onSubmitAndAttach?: (
    values: ReportDraftInput,
    attachments: PendingReportAttachment[],
  ) => void;
  attachments?: ReportAttachmentResponse[];
  onUploadAttachments?: (
    attachments: PendingReportAttachment[],
  ) => Promise<string[]>;
  onDeleteAttachment?: (attachmentId: string) => void;
  onCancel: () => void;
  title: string;
  submitLabel: string;
  attachSubmitLabel?: string;
  backBtn?: () => React.ReactElement;
}) => {
  const patientId = overview.patient.id;
  const previousPlans = overview.plans ?? [];
  const hasPreviousPlansContext = overview.plans !== undefined;
  const [pendingAttachments, setPendingAttachments] = useState<
    PendingReportAttachment[]
  >([]);
  const form = useForm<ReportDraftInput>({
    resolver: createTypeboxResolver<ReportDraftInput>(ReportDraftSchema),
    defaultValues: initialValues,
  });

  const weightKg = useWatch({ control: form.control, name: 'weightKg' });
  const heightCm = useWatch({ control: form.control, name: 'heightCm' });
  const therapeuticObjectives =
    useWatch({ control: form.control, name: 'therapeuticObjectives' }) ?? '';
  const clinicalObservations =
    useWatch({ control: form.control, name: 'clinicalObservations' }) ?? '';
  const culturalRestrictions =
    useWatch({ control: form.control, name: 'culturalRestrictions' }) ?? '';

  const bmiPreview = calculateBmiPreview(weightKg, heightCm);

  const hasUnreviewedAttachments = pendingAttachments.some(
    (attachment) => !attachment.isReviewed,
  );

  const handleSubmit = (values: ReportDraftInput) => {
    if (hasUnreviewedAttachments) {
      notifyUnreviewedAttachments();
      return;
    }

    return onSubmit(
      {
        ...values,
        patientId,
        allergiesIntolerances: values.allergiesIntolerances ?? [],
        associatedPathologies: values.associatedPathologies ?? [],
        culturalRestrictions: values.culturalRestrictions?.trim() || undefined,
        therapeuticObjectives: values.therapeuticObjectives.trim(),
        clinicalObservations: values.clinicalObservations.trim(),
        previousPlanIds: values.previousPlanIds ?? [],
      },
      pendingAttachments,
    );
  };

  const handleSubmitAndAttach = (values: ReportDraftInput) => {
    if (hasUnreviewedAttachments) {
      notifyUnreviewedAttachments();
      return;
    }

    onSubmitAndAttach?.(
      {
        ...values,
        patientId,
        allergiesIntolerances: values.allergiesIntolerances ?? [],
        associatedPathologies: values.associatedPathologies ?? [],
        culturalRestrictions: values.culturalRestrictions?.trim() || undefined,
        therapeuticObjectives: values.therapeuticObjectives.trim(),
        clinicalObservations: values.clinicalObservations.trim(),
        previousPlanIds: values.previousPlanIds ?? [],
      },
      pendingAttachments,
    );
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        back={
          backBtn ? (
            backBtn()
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="gap-2"
              disabled={isSubmitting}
              onClick={onCancel}
            >
              <ArrowLeft className="size-4" aria-hidden />
              Retour au patient
            </Button>
          )
        }
        title={title}
        description={`Consultation documentée pour ${overview.patient.pseudonym} : ces informations guideront la conception du plan.`}
      />

      <form
        className="space-y-6"
        onSubmit={form.handleSubmit(handleSubmit, handleInvalidReportForm)}
        noValidate
      >
        <input type="hidden" {...form.register('patientId')} />

        <SectionCard
          icon={Stethoscope}
          title="Données de consultation"
          description="Mesures relevées pendant la consultation ; l’IMC est calculé à titre indicatif."
        >
          <FieldGroup className="grid gap-4 sm:grid-cols-2">
            <Controller
              control={form.control}
              name="patientAge"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="report-patient-age">
                    Âge (ans)
                  </FieldLabel>
                  <Input
                    {...field}
                    id="report-patient-age"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={130}
                    step={1}
                    value={Number.isFinite(field.value) ? field.value : ''}
                    onChange={(event) =>
                      field.onChange(
                        event.target.value === ''
                          ? Number.NaN
                          : Number(event.target.value),
                      )
                    }
                    aria-invalid={fieldState.invalid}
                    aria-required="true"
                    disabled={isSubmitting}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />

            <Controller
              control={form.control}
              name="patientGender"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="report-patient-gender">Sexe</FieldLabel>
                  <Select
                    value={field.value ?? ''}
                    onValueChange={(value) => {
                      if (value) field.onChange(value);
                    }}
                    disabled={isSubmitting}
                    items={REPORT_GENDER_OPTIONS}
                  >
                    <SelectTrigger
                      id="report-patient-gender"
                      className="h-11! w-full"
                      aria-invalid={fieldState.invalid}
                      aria-required="true"
                    >
                      <SelectValue placeholder="Sélectionnez…" />
                    </SelectTrigger>
                    <SelectContent>
                      {REPORT_GENDER_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />

            <Controller
              control={form.control}
              name="weightKg"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="report-weight">Poids (kg)</FieldLabel>
                  <Input
                    {...field}
                    id="report-weight"
                    type="number"
                    inputMode="decimal"
                    min={1}
                    max={500}
                    step="0.1"
                    value={Number.isFinite(field.value) ? field.value : ''}
                    onChange={(event) =>
                      field.onChange(
                        event.target.value === ''
                          ? Number.NaN
                          : Number(event.target.value),
                      )
                    }
                    aria-invalid={fieldState.invalid}
                    aria-required="true"
                    disabled={isSubmitting}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />

            <Controller
              control={form.control}
              name="heightCm"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="report-height">Taille (cm)</FieldLabel>
                  <Input
                    {...field}
                    id="report-height"
                    type="number"
                    inputMode="numeric"
                    min={30}
                    max={272}
                    step={1}
                    value={Number.isFinite(field.value) ? field.value : ''}
                    onChange={(event) =>
                      field.onChange(
                        event.target.value === ''
                          ? Number.NaN
                          : Number(event.target.value),
                      )
                    }
                    aria-invalid={fieldState.invalid}
                    aria-required="true"
                    disabled={isSubmitting}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </FieldGroup>

          <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/40 px-4 py-3">
            <span className="text-sm text-muted-foreground">
              IMC calculé en direct à titre indicatif
            </span>
            <span className="rounded-full bg-emerald-100 px-3 py-1 font-mono text-sm font-bold tabular-nums text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
              {bmiPreview ?? '·'}
            </span>
          </div>
        </SectionCard>

        <SectionCard
          icon={HeartPulse}
          title="Antécédents"
          description="Contexte médical du patient transmis anonymement à l’exécutant éventuel."
        >
          <Controller
            control={form.control}
            name="allergiesIntolerances"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="report-allergies">
                  Allergies et intolérances{' '}
                  <span className="text-muted-foreground">(facultatif)</span>
                </FieldLabel>
                <TagInput
                  id="report-allergies"
                  values={field.value ?? []}
                  onChange={field.onChange}
                  placeholder="Ajouter une allergie…"
                  suggestions={ALLERGY_SUGGESTIONS}
                  ariaInvalid={fieldState.invalid}
                  disabled={isSubmitting}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />

          <Controller
            control={form.control}
            name="associatedPathologies"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="report-pathologies">
                  Pathologies associées{' '}
                  <span className="text-muted-foreground">(facultatif)</span>
                </FieldLabel>
                <TagInput
                  id="report-pathologies"
                  values={field.value ?? []}
                  onChange={field.onChange}
                  placeholder="Ajouter une pathologie…"
                  suggestions={PATHOLOGY_SUGGESTIONS}
                  ariaInvalid={fieldState.invalid}
                  disabled={isSubmitting}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
        </SectionCard>

        <SectionCard
          icon={Target}
          title="Objectifs et budget"
          description="Ces informations guideront l’élaboration du plan alimentaire."
        >
          <Controller
            control={form.control}
            name="therapeuticObjectives"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <div className="flex items-center justify-between gap-3">
                  <FieldLabel htmlFor="report-objectives">
                    Objectifs thérapeutiques
                  </FieldLabel>
                  <CharacterCounter
                    value={therapeuticObjectives}
                    max={REPORT_THERAPEUTIC_OBJECTIVES_MAX_LENGTH}
                  />
                </div>
                <Textarea
                  {...field}
                  id="report-objectives"
                  rows={4}
                  maxLength={REPORT_THERAPEUTIC_OBJECTIVES_MAX_LENGTH}
                  placeholder="Ex. : perte pondérale progressive et stabilisation glycémique…"
                  aria-invalid={fieldState.invalid}
                  aria-required="true"
                  disabled={isSubmitting}
                  onBlur={(event) => {
                    field.onChange(event.target.value.trim());
                    field.onBlur();
                  }}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />

          <Controller
            control={form.control}
            name="dietaryBudgetTier"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="report-budget">
                  Budget alimentaire
                </FieldLabel>
                <Select
                  value={field.value ?? ''}
                  onValueChange={(value) => {
                    if (value) field.onChange(value);
                  }}
                  disabled={isSubmitting}
                  items={REPORT_BUDGET_OPTIONS}
                >
                  <SelectTrigger
                    id="report-budget"
                    className="h-11! w-full"
                    aria-invalid={fieldState.invalid}
                    aria-required="true"
                  >
                    <SelectValue placeholder="Sélectionnez le niveau de budget…" />
                  </SelectTrigger>
                  <SelectContent>
                    {REPORT_BUDGET_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
        </SectionCard>

        <SectionCard
          icon={ClipboardList}
          title="Contexte de vie"
          description="Restrictions et observations recueillies pendant la consultation."
        >
          <Controller
            control={form.control}
            name="culturalRestrictions"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <div className="flex items-center justify-between gap-3">
                  <FieldLabel htmlFor="report-restrictions">
                    Restrictions culturelles ou religieuses{' '}
                    <span className="text-muted-foreground">(facultatif)</span>
                  </FieldLabel>
                  <CharacterCounter
                    value={culturalRestrictions}
                    max={REPORT_CULTURAL_RESTRICTIONS_MAX_LENGTH}
                  />
                </div>
                <Textarea
                  {...field}
                  id="report-restrictions"
                  rows={2}
                  maxLength={REPORT_CULTURAL_RESTRICTIONS_MAX_LENGTH}
                  placeholder="Ex. : halal, végétarien, carême…"
                  value={field.value ?? ''}
                  aria-invalid={fieldState.invalid}
                  disabled={isSubmitting}
                  onBlur={(event) => {
                    field.onChange(event.target.value.trim() || undefined);
                    field.onBlur();
                  }}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />

          <Controller
            control={form.control}
            name="clinicalObservations"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <div className="flex items-center justify-between gap-3">
                  <FieldLabel htmlFor="report-observations">
                    Observations cliniques
                  </FieldLabel>
                  <CharacterCounter
                    value={clinicalObservations}
                    max={REPORT_CLINICAL_OBSERVATIONS_MAX_LENGTH}
                  />
                </div>
                <Textarea
                  {...field}
                  id="report-observations"
                  rows={6}
                  maxLength={REPORT_CLINICAL_OBSERVATIONS_MAX_LENGTH}
                  placeholder="Lieu de vie, équipement de cuisine, accès aux aliments, rythme des repas, activité…"
                  aria-invalid={fieldState.invalid}
                  aria-required="true"
                  disabled={isSubmitting}
                  onBlur={(event) => {
                    field.onChange(event.target.value.trim());
                    field.onBlur();
                  }}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
        </SectionCard>

        {hasPreviousPlansContext && (
          <SectionCard
            icon={FileText}
            title="Plans antérieurs liés"
            description="Sélectionnez les plans antérieurs de ce patient utiles au contexte de la consultation."
          >
            <Controller
              control={form.control}
              name="previousPlanIds"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  {previousPlans.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Aucun plan antérieur
                    </p>
                  ) : (
                    <div
                      role="group"
                      aria-label="Plans antérieurs à joindre au compte rendu"
                      className="flex flex-wrap gap-2"
                    >
                      {previousPlans.map((plan) => {
                        const selected = (field.value ?? []).includes(plan.id);
                        return (
                          <Button
                            key={plan.id}
                            type="button"
                            variant={selected ? 'default' : 'outline'}
                            size="sm"
                            className="min-h-11 rounded-full"
                            aria-pressed={selected}
                            disabled={isSubmitting}
                            onClick={() =>
                              field.onChange(
                                selected
                                  ? (field.value ?? []).filter(
                                      (id) => id !== plan.id,
                                    )
                                  : [...(field.value ?? []), plan.id],
                              )
                            }
                          >
                            {plan.planNumber}
                          </Button>
                        );
                      })}
                    </div>
                  )}
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </SectionCard>
        )}

        <ReportAttachmentsField
          attachments={attachments}
          pendingAttachments={pendingAttachments}
          setPendingAttachments={setPendingAttachments}
          isSubmitting={isSubmitting}
          onUploadAttachments={onUploadAttachments}
          onDeleteAttachment={onDeleteAttachment}
        />

        <div className="flex flex-wrap items-center justify-end gap-3 border-t pt-5">
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Annuler
          </Button>
          <Button
            type="submit"
            variant={onSubmitAndAttach ? 'outline' : 'default'}
            className="h-11 gap-2"
            disabled={isSubmitting || hasUnreviewedAttachments}
          >
            {isSubmitting && (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            )}
            {!onUploadAttachments && pendingAttachments.length > 0
              ? `${submitLabel} et téléverser les fichiers`
              : submitLabel}
          </Button>
          {onSubmitAndAttach && (
            <Button
              type="button"
              className="h-11 gap-2"
              disabled={
                isSubmitting ||
                hasUnreviewedAttachments ||
                (Boolean(onUploadAttachments) && pendingAttachments.length > 0)
              }
              onClick={form.handleSubmit(
                handleSubmitAndAttach,
                handleInvalidReportForm,
              )}
            >
              {isSubmitting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <LockKeyhole className="size-4" aria-hidden />
              )}
              {!onUploadAttachments && pendingAttachments.length > 0
                ? 'Créer, téléverser et associer'
                : (attachSubmitLabel ?? 'Enregistrer, soumettre et associer')}
            </Button>
          )}
        </div>
        {onSubmitAndAttach &&
          onUploadAttachments &&
          pendingAttachments.length > 0 && (
            <p className="text-right text-sm text-muted-foreground">
              Téléversez les fichiers vérifiés avant de soumettre et associer le
              compte rendu.
            </p>
          )}
      </form>
    </div>
  );
};

const SectionCard = ({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  children: React.ReactNode;
}) => {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Icon className="size-4 text-emerald-600" aria-hidden />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">{children}</CardContent>
    </Card>
  );
};

const CharacterCounter = ({ value, max }: { value: string; max: number }) => {
  return (
    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
      {value.length}/{max}
    </span>
  );
};

function calculateBmiPreview(
  weightKg: number | undefined,
  heightCm: number | undefined,
): string | null {
  if (
    typeof weightKg !== 'number' ||
    !Number.isFinite(weightKg) ||
    weightKg <= 0 ||
    typeof heightCm !== 'number' ||
    !Number.isFinite(heightCm) ||
    heightCm <= 0
  ) {
    return null;
  }

  return (weightKg / (heightCm / 100) ** 2).toFixed(1);
}
