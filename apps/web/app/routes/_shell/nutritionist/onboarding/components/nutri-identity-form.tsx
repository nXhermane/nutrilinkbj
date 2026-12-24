import { Button } from '@nutrilink/ui/components/button';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@nutrilink/ui/components/field';
import { Input } from '@nutrilink/ui/components/input';
import { ArrowRight, Stethoscope } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';

import { createTypeboxResolver } from '~/lib/typebox-resolver';
import { AvatarPicker } from '~/routes/_shell/components/avatar-picker';
import { OnboardingCard } from '~/routes/_shell/components/onboarding-primitives';

import {
  NutriIdentitySchema,
  type NutriIdentityInput,
} from '../onboarding.type';

type Props = {
  email: string;
  avatar: string | null;
  onAvatarChange: (url: string | null) => void;
  onNext: (values: NutriIdentityInput, imageUrl: string | null) => void;
};

export function NutriIdentityForm({
  avatar,
  email,
  onAvatarChange,
  onNext,
}: Props) {
  const form = useForm<NutriIdentityInput>({
    resolver: createTypeboxResolver(NutriIdentitySchema),
    defaultValues: { firstName: '', lastName: '' },
  });
  return (
    <OnboardingCard
      icon={Stethoscope}
      eyebrow="Profil professionnel · 1/3"
      title="Qui êtes-vous ?"
      description="Ces informations apparaissent sur les missions que vous prescrivez. Votre compte reste relié à l'email professionnel."
    >
      <div className="mb-5 rounded-lg bg-muted/50 px-4 py-2.5 text-sm">
        <span className="text-muted-foreground">Compte : </span>
        <span className="font-mono">{email}</span>
      </div>
      <form
        onSubmit={form.handleSubmit((values) => onNext(values, avatar))}
        className="space-y-4"
        noValidate
        id="identity-form"
      >
        <div className="space-y-2">
          <p className="text-sm font-medium">
            Photo de profil{' '}
            <span className="font-normal text-muted-foreground">
              (facultatif)
            </span>
          </p>
          <AvatarPicker
            value={avatar}
            onChange={onAvatarChange}
            variant="avatar"
            size="lg"
            label="photo de profil"
          />
        </div>

        <FieldGroup className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="lastName"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="last-name">Nom</FieldLabel>
                <Input
                  {...field}
                  id="last-name"
                  placeholder="Nkemi"
                  autoComplete="family-name"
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
            name="firstName"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="first-name">Prénom</FieldLabel>
                <Input
                  {...field}
                  id="first-name"
                  placeholder="Nadia"
                  autoComplete="given-name"
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
        </FieldGroup>
        <Field>
          <Button
            type="submit"
            className="h-11 w-full gap-2 text-base"
            form="identity-form"
            disabled={form.formState.isSubmitting}
          >
            Continuer
            <ArrowRight className="size-4" aria-hidden />
          </Button>
        </Field>
      </form>
    </OnboardingCard>
  );
}
