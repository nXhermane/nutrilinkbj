import { Button } from '@nutrilink/ui/components/button';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@nutrilink/ui/components/field';
import { Input } from '@nutrilink/ui/components/input';
import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';

import { formatNumber } from '~/lib/format';
import { createTypeboxResolver } from '~/lib/typebox-resolver';
import { QUICK_FEES, SPECIALTY_SUGGESTIONS } from '~/lib/ui-meta';
import { OnboardingCard } from '~/routes/_shell/components/onboarding-primitives';
import { TagInput } from '~/routes/_shell/components/tag-input';

import {
  NutriProfessionalSchema,
  type NutriProfessionalInput,
} from '../onboarding.type';

type Props = {
  values: NutriProfessionalInput | null;
  onBack: () => void;
  onNext: (v: NutriProfessionalInput) => void;
};

export function NutriProfessionalForm({ onBack, onNext, values }: Props) {
  const form = useForm<NutriProfessionalInput>({
    resolver: createTypeboxResolver(NutriProfessionalSchema),
    defaultValues: {
      professionalId: values?.professionalId ?? undefined,
      city: values?.city ?? undefined,
      specialties: values?.specialties ?? [],
      defaultFee: values?.defaultFee ?? undefined,
      officeAddress: values?.officeAddress ?? undefined,
      phoneNumber: values?.phoneNumber ?? undefined,
    },
  });

  return (
    <OnboardingCard
      icon={Sparkles}
      eyebrow="Profil professionnel · 2/3"
      title="Votre pratique"
      description="Numéro professionnel, ville d'exercice, spécialités et tarif indicatif d'une mission."
    >
      <form
        onSubmit={form.handleSubmit(onNext)}
        className="space-y-5"
        id="professional-form"
        noValidate
      >
        <FieldGroup className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="professionalId"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="professional-id">
                  Numéro professionnel
                </FieldLabel>
                <Input
                  {...field}
                  id="professional-id"
                  placeholder="NUT-BJ-2024-0000"
                  className="font-mono"
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="city"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="city">Ville d'exercice</FieldLabel>
                <Input
                  {...field}
                  id="city"
                  placeholder="Cotonou"
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
        </FieldGroup>
        <FieldGroup className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="phoneNumber"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="phone-number">
                  Numéro de téléphone{' '}
                  <span className="text-muted-foreground text-xs">(+229)</span>
                </FieldLabel>
                <Input
                  {...field}
                  id="phone-number"
                  placeholder="01XXXXXXXX"
                  className="font-mono"
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="officeAddress"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="office-address">
                  Address d'exercice{' '}
                  <span className="text-muted-foreground text-xs">
                    (Optionnel)
                  </span>
                </FieldLabel>
                <Input
                  {...field}
                  id="office-address"
                  placeholder="CHU-MEL"
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
        </FieldGroup>
        <Controller
          control={form.control}
          name="specialties"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="specialties">Spécialités</FieldLabel>
              <TagInput
                {...field}
                values={field.value as string[]}
                onChange={field.onChange}
                placeholder="Ajouter une spécialité…"
                suggestions={SPECIALTY_SUGGESTIONS}
              />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="defaultFee"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="default-fee">
                Tarif indicatif d'une mission (FCFA)
              </FieldLabel>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  {...field}
                  id="default-fee"
                  type="text"
                  className="h-11 w-40 font-mono"
                  min={1000}
                  max={50000}
                  step={100}
                  inputMode="numeric"
                  onChange={(e) =>
                    e.target.value.trim() === ''
                      ? field.onChange(undefined)
                      : field.onChange(Number(e.target.value))
                  }
                  aria-invalid={fieldState.invalid}
                />
                {QUICK_FEES.map((fee) => (
                  <Button
                    key={fee}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="font-mono"
                    onClick={() => field.onChange(fee)}
                  >
                    {formatNumber(fee)} F
                  </Button>
                ))}
              </div>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
        <div className="flex justify-between">
          <Button
            type="button"
            variant="ghost"
            onClick={onBack}
            className="gap-2"
          >
            <ArrowLeft className="size-4" aria-hidden /> Retour
          </Button>
          <Button
            type="submit"
            className="h-11 gap-2 text-base"
            form="professional-form"
            disabled={form.formState.isSubmitting}
          >
            Continuer
            <ArrowRight className="size-4" aria-hidden />
          </Button>
        </div>
      </form>
    </OnboardingCard>
  );
}
