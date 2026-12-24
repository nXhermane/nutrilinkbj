import { Button } from '@nutrilink/ui/components/button';
import { Field, FieldError, FieldLabel } from '@nutrilink/ui/components/field';
import { Textarea } from '@nutrilink/ui/components/textarea';
import { ArrowLeft, Check } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';

import { formatNumber } from '~/lib/format';
import { createTypeboxResolver } from '~/lib/typebox-resolver';
import { OnboardingCard } from '~/routes/_shell/components/onboarding-primitives';

import {
  NutriPresentationSchema,
  type NutriIdentityInput,
  type NutriPresentationInput,
  type NutriProfessionalInput,
} from '../onboarding.type';

type Props = {
  identity: NutriIdentityInput;
  professional: NutriProfessionalInput;
  onBack: () => void;
  onFinish: (v: NutriPresentationInput) => void;
};

export function NutriPresentationForm({
  identity,
  onBack,
  professional,
  onFinish,
}: Props) {
  const form = useForm<NutriPresentationInput>({
    resolver: createTypeboxResolver(NutriPresentationSchema),
    defaultValues: { biography: '', isAvailable: true },
  });
  const finish = (vals: NutriPresentationInput) => {
    onFinish(vals);
  };
  return (
    <OnboardingCard
      icon={Check}
      eyebrow="Profil professionnel · 3/3"
      title="Présentez-vous aux pairs"
      description="Votre biographie est visible dans la place de marché lorsque vous candidatez à une mission."
    >
      <form
        onSubmit={form.handleSubmit(finish)}
        className="space-y-5"
        id="presentation-form"
        noValidate
      >
        <div className="grid gap-2 rounded-xl border bg-muted/40 p-4 text-sm sm:grid-cols-2">
          <p>
            <span className="text-muted-foreground">Nom : </span>
            <span className="font-medium">
              {identity.firstName} {identity.lastName}
            </span>
          </p>
          <p>
            <span className="text-muted-foreground">N° prof. : </span>
            <span className="font-mono">{professional.professionalId}</span>
          </p>
          <p>
            <span className="text-muted-foreground">Ville : </span>
            <span className="font-medium">{professional.city}</span>
          </p>
          <p>
            <span className="text-muted-foreground">Numéro : </span>
            <span className="font-medium">{professional.phoneNumber}</span>
          </p>
          <p>
            <span className="text-muted-foreground">Adresse : </span>
            <span className="font-mono">{professional.officeAddress}</span>
          </p>

          {professional.defaultFee !== undefined && (
            <p>
              <span className="text-muted-foreground">Tarif : </span>
              <span className="font-mono">
                {formatNumber(professional.defaultFee)} FCFA
              </span>
            </p>
          )}
          {professional.specialties && professional.specialties.length > 0 && (
            <p className="sm:col-span-2">
              <span className="text-muted-foreground">Spécialités : </span>
              <span className="font-medium">
                {professional.specialties.join(', ')}
              </span>
            </p>
          )}
        </div>

        <Controller
          control={form.control}
          name="biography"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="biography">Biographie</FieldLabel>
              <Textarea
                {...field}
                id="biography"
                rows={4}
                placeholder="Ex. : Nutritionniste-diététicienne certifiée, spécialisée en prise en charge du diabète de type 2…"
                aria-invalid={fieldState.invalid}
              />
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
            form="presentation-form"
            disabled={form.formState.isSubmitting}
          >
            <Check className="size-4" aria-hidden /> Créer mon profil
          </Button>
        </div>
      </form>
    </OnboardingCard>
  );
}
