import { UpdateNutritionistProfileSchema } from '@nutrilink/api/schemas';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@nutrilink/ui/components/avatar';
import { Button } from '@nutrilink/ui/components/button';
import { Field, FieldError, FieldLabel } from '@nutrilink/ui/components/field';
import { Input } from '@nutrilink/ui/components/input';
import { Switch } from '@nutrilink/ui/components/switch';
import { Textarea } from '@nutrilink/ui/components/textarea';
import { toast } from '@nutrilink/ui/components/toast';
import { useQuery } from '@tanstack/react-query';
import {
  BadgeCheck,
  Clock,
  Mail,
  MapPin,
  Save,
  ShieldAlert,
  Star,
} from 'lucide-react';
import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { ApiError, getErrorMessage } from '~/lib/error';
import {
  formatFcfa,
  formatNumber,
  formatProfileName,
  initials,
} from '~/lib/format';
import { resolveAvatarSrc } from '~/lib/resolve-avatar-src';
import { createTypeboxResolver } from '~/lib/typebox-resolver';
import { QUICK_FEES, SPECIALTY_SUGGESTIONS } from '~/lib/ui-meta';
import { PageHeader } from '~/routes/_shell/components/page-header';
import { TagInput } from '~/routes/_shell/components/tag-input';

import { useNutritionistMutation } from '../hooks/use-nutritionist-mutation';
import { nutritionistProfileQueryOptions } from './profile.queries';
import type { UpdateNutritionistProfileInput } from './profile.types';

const EMPTY_PROFILE: UpdateNutritionistProfileInput = {
  city: '',
  biography: undefined,
  defaultFee: 1000,
  specialties: [],
  isAvailable: false,
};

export default function NutritionistProfile() {
  const profileQuery = useQuery(nutritionistProfileQueryOptions);
  const profile = profileQuery.data;
  const { updateProfile } = useNutritionistMutation();
  const form = useForm<UpdateNutritionistProfileInput>({
    resolver: createTypeboxResolver(UpdateNutritionistProfileSchema),
    defaultValues: EMPTY_PROFILE,
  });
  const biography =
    useWatch({ control: form.control, name: 'biography' }) ?? '';
  const defaultFee = useWatch({ control: form.control, name: 'defaultFee' });
  const specialties =
    useWatch({ control: form.control, name: 'specialties' }) ?? [];
  const isAvailable = useWatch({ control: form.control, name: 'isAvailable' });

  useEffect(() => {
    if (!profile) return;
    form.reset({
      city: profile.city,
      biography: profile.biography ?? undefined,
      defaultFee: profile.defaultFee,
      specialties: [...profile.specialties],
      isAvailable: profile.isAvailable,
    });
  }, [form, profile]);

  const onSubmit = form.handleSubmit(async (values) => {
    if (!profile) return;

    try {
      const updatedProfile = await updateProfile.mutateAsync(values);
      form.reset({
        city: updatedProfile.city,
        biography: updatedProfile.biography ?? undefined,
        defaultFee: updatedProfile.defaultFee,
        specialties: [...updatedProfile.specialties],
        isAvailable: updatedProfile.isAvailable,
      });
      toast.add({ type: 'success', title: 'Profil mis à jour' });
    } catch (error) {
      toast.add({
        type: 'error',
        title: 'Impossible de mettre à jour le profil',
        description: getErrorMessage(
          error,
          error instanceof ApiError
            ? 'Vérifiez les informations saisies puis réessayez.'
            : 'Vérifiez votre connexion puis réessayez.',
        ),
      });
    }
  });

  if (profileQuery.isPending) {
    return (
      <p
        className="py-12 text-center text-sm text-muted-foreground"
        role="status"
      >
        Chargement du profil…
      </p>
    );
  }

  if (profileQuery.isError) {
    return (
      <section
        className="rounded-xl border bg-card p-6 text-center"
        role="alert"
      >
        <h1 className="text-lg font-semibold">Profil indisponible</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {getErrorMessage(
            profileQuery.error,
            'Impossible de charger votre profil.',
          )}
        </p>
        <Button className="mt-4" onClick={() => void profileQuery.refetch()}>
          Réessayer
        </Button>
      </section>
    );
  }

  if (!profile) {
    return (
      <section
        className="rounded-xl border bg-card p-6 text-center"
        role="alert"
      >
        <h1 className="text-lg font-semibold">Profil introuvable</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Aucun profil nutritionniste n’est associé à ce compte.
        </p>
      </section>
    );
  }

  const cityError = form.formState.errors.city;
  const biographyError = form.formState.errors.biography;
  const feeError = form.formState.errors.defaultFee;
  const specialtiesError = form.formState.errors.specialties;
  const isSaving = updateProfile.isPending || form.formState.isSubmitting;
  const imageSrc = profile.user?.image
    ? resolveAvatarSrc(profile.user.image)
    : undefined;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Mon profil"
        description="Votre présentation professionnelle est visible par les autres nutritionnistes et l’administration, jamais par les patients."
        actions={
          <Button
            type="submit"
            form="nutritionist-profile-form"
            className="h-11 w-full gap-2 md:w-auto"
            disabled={isSaving || !form.formState.isDirty}
          >
            <Save className="size-4" aria-hidden />
            Enregistrer
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <aside className="min-w-0 space-y-4">
          <section
            className="rounded-xl border bg-card p-4 shadow-sm sm:p-6"
            aria-label="Identité professionnelle"
          >
            <div className="flex items-start gap-4">
              <Avatar className="size-14 ring-1 ring-border">
                {imageSrc && (
                  <AvatarImage
                    src={imageSrc}
                    alt={`Photo de profil · ${profile.lastName}`}
                  />
                )}
                <AvatarFallback className="bg-emerald-100 text-xs font-semibold text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                  {initials(profile.firstName, profile.lastName)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <h2 className="font-display text-xl font-semibold leading-tight">
                  {formatProfileName(profile)}
                </h2>
                <p className="mt-1 flex items-center gap-1.5 text-sm">
                  {profile.isVerified ? (
                    <>
                      <BadgeCheck
                        className="size-4 text-emerald-600"
                        aria-hidden
                      />
                      <span className="font-medium text-emerald-700">
                        Profil vérifié
                      </span>
                    </>
                  ) : (
                    <>
                      <Clock className="size-4 text-amber-600" aria-hidden />
                      <span className="font-medium text-amber-800">
                        En attente de vérification
                      </span>
                    </>
                  )}
                </p>
              </div>
            </div>

            {!profile.isVerified && (
              <div
                className="mt-5 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
                role="note"
              >
                <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <p>
                  Votre profil professionnel sera vérifié par l’administration.
                </p>
              </div>
            )}

            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted-foreground">Matricule</dt>
                <dd className="min-w-0 break-all text-right font-mono font-medium">
                  {profile.professionalId}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="flex items-center gap-1.5 text-muted-foreground">
                  <MapPin className="size-3.5" aria-hidden /> Ville
                </dt>
                <dd className="min-w-0 break-words text-right font-medium">
                  {profile.city}
                </dd>
              </div>
              <div className="flex min-w-0 items-center justify-between gap-3">
                <dt className="flex items-center gap-1.5 text-muted-foreground">
                  <Mail className="size-3.5" aria-hidden /> Email
                </dt>
                <dd className="min-w-0 truncate text-right font-medium">
                  {profile.user?.email ?? '—'}
                </dd>
              </div>
            </dl>

            <div className="mt-5 grid grid-cols-2 gap-2 text-center sm:gap-3">
              <div className="min-w-0 rounded-lg border bg-muted/30 px-2 py-3 sm:px-3">
                <p className="flex items-center justify-center gap-1.5 text-lg font-semibold tabular-nums">
                  <Star
                    className="size-4 fill-amber-400 text-amber-400"
                    aria-hidden
                  />
                  {profile.rating > 0 ? profile.rating.toFixed(1) : '—'}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Note moyenne
                </p>
              </div>
              <div className="min-w-0 rounded-lg border bg-muted/30 px-2 py-3 sm:px-3">
                <p className="flex items-center justify-center gap-1.5 text-lg font-semibold tabular-nums">
                  <BadgeCheck className="size-4 text-emerald-600" aria-hidden />
                  {profile.totalExecutedMissions}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Missions exécutées
                </p>
              </div>
            </div>

            {profile.specialties.length > 0 && (
              <div className="mt-5 border-t pt-4">
                <h3 className="mb-2 text-xs font-medium text-muted-foreground">
                  Expertises déclarées
                </h3>
                <ul
                  className="flex flex-wrap gap-1.5"
                  aria-label="Expertises déclarées"
                >
                  {profile.specialties.map((specialty) => (
                    <li
                      key={specialty}
                      className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-300"
                    >
                      {specialty}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section
            className="flex min-w-0 items-center justify-between gap-3 rounded-xl border bg-card p-4 shadow-sm sm:gap-4"
            aria-label="Disponibilité"
          >
            <div className="min-w-0">
              <h2 className="text-sm font-medium">Disponibilité</h2>
              <p className="text-xs text-muted-foreground">
                Accepter de nouvelles missions
              </p>
            </div>
            <Switch
              checked={isAvailable}
              onCheckedChange={(checked) =>
                form.setValue('isAvailable', checked === true, {
                  shouldDirty: true,
                })
              }
              disabled={isSaving}
              aria-label="Disponible pour de nouvelles missions"
              className="shrink-0"
            />
          </section>
        </aside>

        <section className="min-w-0" aria-label="Modifier mon profil">
          <form
            id="nutritionist-profile-form"
            onSubmit={onSubmit}
            className="space-y-6"
            noValidate
          >
            <section className="rounded-xl border bg-card p-4 shadow-sm sm:p-6">
              <h2 className="text-base font-semibold md:text-lg">
                Tarif public
              </h2>
              <p className="mb-4 mt-0.5 text-sm text-muted-foreground">
                Tarif proposé par défaut pour les missions publiques, en FCFA.
              </p>
              <Field data-invalid={Boolean(feeError)}>
                <FieldLabel htmlFor="profile-default-fee">
                  Tarif par mission (FCFA)
                </FieldLabel>
                <Input
                  id="profile-default-fee"
                  type="number"
                  inputMode="numeric"
                  min={1000}
                  step={100}
                  className="h-11 w-full max-w-xs font-mono"
                  aria-invalid={Boolean(feeError)}
                  disabled={isSaving}
                  {...form.register('defaultFee', { valueAsNumber: true })}
                />
                {feeError && <FieldError errors={[feeError]} />}
                <p className="text-xs text-muted-foreground">
                  Montant entier, minimum 1 000 FCFA.
                </p>
              </Field>
              <div className="mt-3 flex flex-wrap gap-2">
                {QUICK_FEES.map((fee) => (
                  <Button
                    key={fee}
                    type="button"
                    variant={fee === defaultFee ? 'default' : 'outline'}
                    size="sm"
                    className="min-h-11 font-mono"
                    disabled={isSaving}
                    onClick={() =>
                      form.setValue('defaultFee', fee, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                  >
                    {formatNumber(fee)} FCFA
                  </Button>
                ))}
              </div>
            </section>

            <section className="rounded-xl border bg-card p-4 shadow-sm sm:p-6">
              <h2 className="text-base font-semibold md:text-lg">Expertises</h2>
              <p className="mb-4 mt-0.5 text-sm text-muted-foreground">
                Sélectionnez jusqu’à 8 domaines d’expertise.
              </p>
              <Field data-invalid={Boolean(specialtiesError)}>
                <FieldLabel htmlFor="profile-specialties">
                  Expertises déclarées
                </FieldLabel>
                <TagInput
                  id="profile-specialties"
                  values={specialties}
                  onChange={(values) =>
                    form.setValue('specialties', values, {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                  placeholder="Ajouter une expertise…"
                  ariaLabel="Ajouter une expertise"
                  ariaInvalid={Boolean(specialtiesError)}
                  suggestions={SPECIALTY_SUGGESTIONS}
                  disabled={isSaving}
                />
                {specialtiesError && <FieldError errors={[specialtiesError]} />}
              </Field>
            </section>

            <section className="rounded-xl border bg-card p-4 shadow-sm sm:p-6">
              <h2 className="text-base font-semibold md:text-lg">
                Localisation et présentation
              </h2>
              <p className="mb-4 mt-0.5 text-sm text-muted-foreground">
                Informations professionnelles partagées avec vos pairs et
                l’administration.
              </p>
              <div className="space-y-5">
                <Field data-invalid={Boolean(cityError)}>
                  <FieldLabel htmlFor="profile-city">Ville</FieldLabel>
                  <Input
                    id="profile-city"
                    autoComplete="address-level2"
                    placeholder="ex. Cotonou"
                    className="h-11 w-full max-w-xs"
                    aria-invalid={Boolean(cityError)}
                    disabled={isSaving}
                    {...form.register('city')}
                  />
                  {cityError && <FieldError errors={[cityError]} />}
                </Field>

                <Field data-invalid={Boolean(biographyError)}>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <FieldLabel htmlFor="profile-biography">
                      Bio professionnelle
                    </FieldLabel>
                    <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                      {300 - biography.length} caractères restants
                    </span>
                  </div>
                  <Textarea
                    id="profile-biography"
                    rows={4}
                    maxLength={300}
                    className="w-full min-w-0"
                    placeholder="Votre parcours, vos spécialités, votre approche…"
                    aria-invalid={Boolean(biographyError)}
                    disabled={isSaving}
                    {...form.register('biography', {
                      setValueAs: (value: string) =>
                        value === '' ? undefined : value,
                    })}
                  />
                  {biographyError && <FieldError errors={[biographyError]} />}
                  <p className="text-xs text-muted-foreground">
                    Si vous rédigez une biographie, elle doit contenir au moins
                    30 caractères.
                  </p>
                </Field>
              </div>
            </section>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="submit"
                className="h-11 w-full sm:min-w-44 sm:w-auto"
                disabled={isSaving || !form.formState.isDirty}
              >
                {isSaving ? 'Enregistrement…' : 'Enregistrer les modifications'}
              </Button>
            </div>
            <p className="sr-only" aria-live="polite">
              Tarif actuel : {formatFcfa(profile.defaultFee)}
            </p>
          </form>
        </section>
      </div>
    </div>
  );
}
