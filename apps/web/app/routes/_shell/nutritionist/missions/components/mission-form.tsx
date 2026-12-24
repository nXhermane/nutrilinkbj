import {
  CreateMissionSchema,
  MISSION_APPLICATIONS_DEFAULT_DEADLINE_HOURS,
  MISSION_FEE_MAX_FCFA,
  MISSION_FEE_MIN_FCFA,
  MISSION_SPECIAL_INSTRUCTIONS_MAX_LENGTH,
  type CreateMissionInput,
  type PatientResponse,
} from '@nutrilink/api/schemas';
import { MissionType, PatientStatus } from '@nutrilink/database/enums';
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
import { Textarea } from '@nutrilink/ui/components/textarea';
import { toast } from '@nutrilink/ui/components/toast';
import { cn } from '@nutrilink/ui/lib/utils';
import { useInfiniteQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarClock,
  CircleAlert,
  FileText,
  Globe2,
  LockKeyhole,
  UserRound,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Controller,
  useForm,
  useWatch,
  type DefaultValues,
} from 'react-hook-form';

import { useDebouncedValue } from '~/hooks/use-debounced-value';
import { getErrorMessage } from '~/lib/error';
import { createTypeboxResolver } from '~/lib/typebox-resolver';
import { PageHeader } from '~/routes/_shell/components/page-header';
import { PseudonymAvatar } from '~/routes/_shell/nutritionist/components/pseudonym-avatar';
import {
  fetchPatients,
  patientsQueryKeys,
} from '~/routes/_shell/nutritionist/patients/patients.queries';

const DEFAULT_SUBMISSION_DEADLINE_DAYS = 10;
const DEFAULT_PICKUP_DAYS = 13;
const DEFAULT_PICKUP_VALIDITY_DAYS = 30;

function addDays(now: number, days: number): string {
  const date = new Date(now);
  date.setDate(date.getDate() + days);
  date.setMinutes(0, 0, 0);
  return date.toISOString();
}

const padDatePart = (part: number) => String(part).padStart(2, '0');

function toDateTimeLocal(value: string): string {
  if (!value) return '';

  const date = new Date(value);

  return `${date.getFullYear()}-${padDatePart(date.getMonth() + 1)}-${padDatePart(date.getDate())}T${padDatePart(date.getHours())}:${padDatePart(date.getMinutes())}`;
}

function toIsoDateTime(value: string): string {
  return value ? new Date(value).toISOString() : '';
}

function handleInvalidMissionForm() {
  toast.add({
    type: 'error',
    title: 'Champs requis manquants',
    description: 'Vérifiez les champs signalés avant de créer la mission.',
  });
  const firstInvalidField = document.querySelector<HTMLElement>(
    '[aria-invalid="true"]',
  );
  firstInvalidField?.scrollIntoView({ block: 'center' });
  firstInvalidField?.focus();
}

export function MissionForm({
  isVerified,
  isSubmitting,
  initialPatientId,
  initialPatient,
  onSubmit,
  onCancel,
  onOpenPatients,
}: {
  isVerified: boolean | undefined;
  isSubmitting: boolean;
  initialPatientId: string;
  initialPatient?: PatientResponse;
  onSubmit: (values: CreateMissionInput) => void;
  onCancel: () => void;
  onOpenPatients: () => void;
}) {
  const [initialValues] = useState<DefaultValues<CreateMissionInput>>(() => {
    const now = Date.now();
    return {
      patientId: initialPatientId,
      type: MissionType.PUBLIC,
      submissionDeadline: addDays(now, DEFAULT_SUBMISSION_DEADLINE_DAYS),
      pickupDate: addDays(now, DEFAULT_PICKUP_DAYS),
      pickupExpirationDate: addDays(
        now,
        DEFAULT_PICKUP_DAYS + DEFAULT_PICKUP_VALIDITY_DAYS,
      ),
    };
  });
  const form = useForm<CreateMissionInput>({
    resolver: createTypeboxResolver<CreateMissionInput>(CreateMissionSchema),
    defaultValues: initialValues,
  });
  useEffect(() => {
    form.setValue('patientId', initialPatientId);
  }, [form, initialPatientId]);
  const type =
    useWatch({ control: form.control, name: 'type' }) ?? MissionType.PUBLIC;

  const handleSubmit = form.handleSubmit((values) => {
    if (values.type === MissionType.PRIVATE && values.fixedFee === undefined) {
      form.setError('fixedFee', {
        type: 'required',
        message: 'Le tarif est requis pour une mission privée.',
      });
      form.setFocus('fixedFee');
      return;
    }

    const specialInstructions = values.specialInstructions?.trim();
    if (specialInstructions && specialInstructions.length < 3) {
      form.setError('specialInstructions', {
        type: 'minLength',
        message: 'Saisissez au moins 3 caractères ou laissez le champ vide.',
      });
      form.setFocus('specialInstructions');
      return;
    }

    onSubmit({
      patientId: values.patientId,
      type: values.type,
      submissionDeadline: values.submissionDeadline,
      pickupDate: values.pickupDate,
      pickupExpirationDate: values.pickupExpirationDate,
      ...(specialInstructions ? { specialInstructions } : {}),
      ...(values.applicationsDeadline
        ? { applicationsDeadline: values.applicationsDeadline }
        : {}),
      ...(values.type === MissionType.PRIVATE && values.fixedFee !== undefined
        ? { fixedFee: values.fixedFee }
        : {}),
    });
  }, handleInvalidMissionForm);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        back={
          <Button
            variant="ghost"
            size="sm"
            className="gap-2"
            disabled={isSubmitting}
            onClick={onCancel}
          >
            <ArrowLeft className="size-4" aria-hidden />
            Retour aux missions
          </Button>
        }
        title="Nouvelle mission"
        description="Choisissez le patient, le mode de réalisation et les échéances de la mission."
      />

      {isVerified === false && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>Votre profil doit être vérifié avant de créer une mission.</p>
        </div>
      )}

      <form
        className="space-y-6"
        onSubmit={handleSubmit}
        noValidate
        aria-busy={isSubmitting}
      >
        <SectionCard
          icon={UserRound}
          title="Patient et mode de réalisation"
          description="Les missions publiques sont publiées dès leur création. Une mission privée sera réalisée par vous."
        >
          <FieldGroup className="space-y-5">
            <Controller
              control={form.control}
              name="patientId"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="mission-patient-search">
                    Patient concerné
                  </FieldLabel>
                  <PatientPicker
                    value={field.value}
                    initialPatient={initialPatient}
                    onChange={field.onChange}
                    onOpenPatients={onOpenPatients}
                    disabled={isSubmitting}
                    invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />

            <Controller
              control={form.control}
              name="type"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel>Mode de réalisation</FieldLabel>
                  <div
                    role="group"
                    aria-label="Mode de réalisation"
                    className="grid gap-3 sm:grid-cols-2"
                  >
                    <MissionTypeOption
                      selected={field.value === MissionType.PUBLIC}
                      icon={Globe2}
                      title="Mission publique"
                      description="Publiée dès sa création et ouverte aux candidatures. Le tarif sera proposé par les exécutants."
                      disabled={isSubmitting}
                      onClick={() => {
                        field.onChange(MissionType.PUBLIC);
                        form.clearErrors('fixedFee');
                      }}
                    />
                    <MissionTypeOption
                      selected={field.value === MissionType.PRIVATE}
                      icon={LockKeyhole}
                      title="Mission privée"
                      description="Réalisée par vous-même, sans candidature. Un tarif est requis."
                      disabled={isSubmitting}
                      onClick={() => {
                        field.onChange(MissionType.PRIVATE);
                        form.clearErrors('fixedFee');
                        if (form.getValues('fixedFee') === undefined) {
                          form.setValue('fixedFee', 4000);
                        }
                      }}
                    />
                  </div>
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </FieldGroup>
        </SectionCard>

        <SectionCard
          icon={CalendarClock}
          title="Échéances et consignes"
          description="Les échéances doivent respecter l’ordre : livraison, retrait, puis expiration du retrait."
        >
          <FieldGroup className="grid gap-4 sm:grid-cols-2">
            <Controller
              control={form.control}
              name="submissionDeadline"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="mission-submission-deadline">
                    Livraison du plan
                  </FieldLabel>
                  <Input
                    id="mission-submission-deadline"
                    type="datetime-local"
                    value={toDateTimeLocal(field.value ?? '')}
                    onChange={(event) =>
                      field.onChange(toIsoDateTime(event.target.value))
                    }
                    onBlur={field.onBlur}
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
              name="pickupDate"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="mission-pickup-date">
                    Retrait possible en officine
                  </FieldLabel>
                  <Input
                    id="mission-pickup-date"
                    type="datetime-local"
                    value={toDateTimeLocal(field.value ?? '')}
                    onChange={(event) =>
                      field.onChange(toIsoDateTime(event.target.value))
                    }
                    onBlur={field.onBlur}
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
              name="pickupExpirationDate"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="mission-pickup-expiration-date">
                    Expiration du retrait
                  </FieldLabel>
                  <Input
                    id="mission-pickup-expiration-date"
                    type="datetime-local"
                    value={toDateTimeLocal(field.value ?? '')}
                    onChange={(event) =>
                      field.onChange(toIsoDateTime(event.target.value))
                    }
                    onBlur={field.onBlur}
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

            {type === MissionType.PRIVATE && (
              <Controller
                control={form.control}
                name="fixedFee"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="mission-fixed-fee">
                      Tarif de la prestation (FCFA)
                    </FieldLabel>
                    <Input
                      id="mission-fixed-fee"
                      type="number"
                      inputMode="numeric"
                      min={MISSION_FEE_MIN_FCFA}
                      max={MISSION_FEE_MAX_FCFA}
                      step={100}
                      value={field.value ?? ''}
                      onChange={(event) =>
                        field.onChange(
                          event.target.value === ''
                            ? undefined
                            : Number(event.target.value),
                        )
                      }
                      onBlur={field.onBlur}
                      aria-invalid={fieldState.invalid}
                      aria-required="true"
                      disabled={isSubmitting}
                    />
                    <p className="text-xs text-muted-foreground">
                      De {MISSION_FEE_MIN_FCFA.toLocaleString('fr-FR')} à{' '}
                      {MISSION_FEE_MAX_FCFA.toLocaleString('fr-FR')} FCFA.
                    </p>
                    {fieldState.invalid && (
                      <FieldError errors={[fieldState.error]} />
                    )}
                  </Field>
                )}
              />
            )}

            <Controller
              control={form.control}
              name="specialInstructions"
              render={({ field, fieldState }) => (
                <Field
                  data-invalid={fieldState.invalid}
                  className="sm:col-span-2"
                >
                  <FieldLabel htmlFor="mission-special-instructions">
                    Consignes de réalisation{' '}
                    <span className="font-normal text-muted-foreground">
                      (facultatif)
                    </span>
                  </FieldLabel>
                  <Textarea
                    id="mission-special-instructions"
                    rows={4}
                    maxLength={MISSION_SPECIAL_INSTRUCTIONS_MAX_LENGTH}
                    placeholder="Précisions cliniques, pratiques ou logistiques pour l’exécutant…"
                    value={field.value ?? ''}
                    onChange={(event) =>
                      field.onChange(
                        event.target.value === ''
                          ? undefined
                          : event.target.value,
                      )
                    }
                    onBlur={field.onBlur}
                    aria-invalid={fieldState.invalid}
                    disabled={isSubmitting}
                  />
                  <p className="text-xs text-muted-foreground">
                    Maximum {MISSION_SPECIAL_INSTRUCTIONS_MAX_LENGTH}{' '}
                    caractères.
                  </p>
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </FieldGroup>
        </SectionCard>

        <div
          role="note"
          className="rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground"
        >
          {type === MissionType.PUBLIC
            ? `La mission publique sera publiée dès sa création. Les candidatures sont ouvertes pendant ${MISSION_APPLICATIONS_DEFAULT_DEADLINE_HOURS} heures par défaut.`
            : 'La mission privée sera créée en attente du compte rendu de consultation, puis réalisée par vous-même.'}
        </div>

        <div className="flex flex-wrap justify-between gap-3">
          <Button
            type="button"
            variant="ghost"
            className="h-11"
            disabled={isSubmitting}
            onClick={onCancel}
          >
            Annuler
          </Button>
          <Button
            type="submit"
            className="h-11 gap-2"
            disabled={isSubmitting || !isVerified}
          >
            <FileText className="size-4" aria-hidden />
            {isSubmitting
              ? 'Création en cours…'
              : type === MissionType.PUBLIC
                ? 'Publier la mission'
                : 'Créer la mission privée'}
          </Button>
        </div>
      </form>
    </div>
  );
}

function PatientPicker({
  value,
  initialPatient,
  onChange,
  onOpenPatients,
  disabled,
  invalid,
}: {
  value: string;
  initialPatient?: PatientResponse;
  onChange: (value: string) => void;
  onOpenPatients: () => void;
  disabled: boolean;
  invalid: boolean;
}) {
  const [search, setSearch] = useState('');
  const [selectedPatient, setSelectedPatient] =
    useState<PatientResponse | null>(null);
  const debouncedSearch = useDebouncedValue(search).trim();
  const patientsQuery = useInfiniteQuery({
    queryKey: [...patientsQueryKeys.all, 'mission-picker', debouncedSearch],
    queryFn: ({ pageParam }) =>
      fetchPatients({
        status: PatientStatus.ACTIVE,
        limit: 50,
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const patients =
    patientsQuery.data?.pages.flatMap((page) => page.patients) ?? [];
  const currentPatient =
    patients.find((patient) => patient.id === value) ??
    (selectedPatient?.id === value ? selectedPatient : null) ??
    (initialPatient?.id === value ? initialPatient : null);

  return (
    <div className="space-y-3">
      <Input
        id="mission-patient-search"
        type="search"
        placeholder="Rechercher par pseudonyme ou numéro de dossier…"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        aria-invalid={invalid}
        aria-describedby="mission-patient-search-help"
        disabled={disabled}
      />
      <p
        id="mission-patient-search-help"
        className="text-xs text-muted-foreground"
      >
        Seuls les patients actifs suivis par votre profil sont proposés.
      </p>

      {currentPatient && (
        <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
          <PseudonymAvatar
            name={currentPatient.pseudonym}
            size="sm"
            className="size-8 text-xs"
          />
          <span className="font-medium">{currentPatient.pseudonym}</span>
          <span className="font-mono text-xs text-muted-foreground">
            {currentPatient.uniqueNumber}
          </span>
          <span className="sr-only">Patient sélectionné</span>
        </div>
      )}

      {patientsQuery.isPending ? (
        <div
          role="status"
          className="rounded-lg border p-3 text-sm text-muted-foreground"
        >
          Chargement des patients actifs…
        </div>
      ) : patientsQuery.isError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/40 p-3 text-sm"
        >
          <span>
            {getErrorMessage(
              patientsQuery.error,
              'Impossible de charger les patients.',
            )}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={patientsQuery.isFetching}
            onClick={() => void patientsQuery.refetch()}
          >
            Réessayer
          </Button>
        </div>
      ) : patients.length === 0 ? (
        <div className="space-y-2 rounded-lg border p-3 text-sm">
          <p className="text-muted-foreground">
            {debouncedSearch
              ? 'Aucun patient actif ne correspond à cette recherche.'
              : 'Aucun patient actif à sélectionner.'}
          </p>
          {!debouncedSearch && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenPatients}
            >
              Voir mes patients
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div
            role="group"
            aria-label="Résultats des patients actifs"
            className="max-h-64 space-y-2 overflow-y-auto rounded-lg border p-2"
          >
            {patients.map((patient) => (
              <button
                key={patient.id}
                type="button"
                className={cn(
                  'flex min-h-11 w-full items-center gap-2 rounded-md border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  patient.id === value
                    ? 'border-primary bg-primary/5'
                    : 'border-transparent hover:bg-muted',
                )}
                aria-pressed={patient.id === value}
                disabled={disabled}
                onClick={() => {
                  setSelectedPatient(patient);
                  onChange(patient.id);
                }}
              >
                <PseudonymAvatar
                  name={patient.pseudonym}
                  size="sm"
                  className="size-8 text-xs"
                />
                <span className="font-medium">{patient.pseudonym}</span>
                <span className="font-mono text-xs text-muted-foreground">
                  {patient.uniqueNumber}
                </span>
              </button>
            ))}
          </div>
          {patientsQuery.hasNextPage && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled || patientsQuery.isFetchingNextPage}
              onClick={() => void patientsQuery.fetchNextPage()}
            >
              {patientsQuery.isFetchingNextPage
                ? 'Chargement…'
                : 'Afficher plus de patients'}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function MissionTypeOption({
  selected,
  icon: Icon,
  title,
  description,
  disabled,
  onClick,
}: {
  selected: boolean;
  icon: LucideIcon;
  title: string;
  description: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex min-h-11 flex-col gap-2 rounded-xl border-2 p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        selected
          ? 'border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/30'
          : 'border-border hover:border-emerald-300',
      )}
    >
      <Icon
        className={cn(
          'size-5',
          selected ? 'text-emerald-600' : 'text-muted-foreground',
        )}
        aria-hidden
      />
      <span className="font-semibold">{title}</span>
      <span className="text-xs text-muted-foreground">{description}</span>
    </button>
  );
}

function SectionCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start gap-3 space-y-0">
        <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div className="space-y-1">
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
