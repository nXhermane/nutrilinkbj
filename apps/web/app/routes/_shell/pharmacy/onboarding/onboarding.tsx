import { OnpbSection } from '@nutrilink/database/enums';
import { Button } from '@nutrilink/ui/components/button';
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
import { toast } from '@nutrilink/ui/components/toast';
import { Building2, Check, Info } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { redirect, useNavigate } from 'react-router';

import { api } from '~/lib/api';
import { useSession } from '~/lib/auth-client';
import { ApiError, getErrorMessage, unwrap } from '~/lib/error';
import { queryClient } from '~/lib/query-client';
import { createTypeboxResolver } from '~/lib/typebox-resolver';
import { ONPB_SECTION_LABELS } from '~/lib/ui-meta';

import {
  OnboardingLayout,
  OnboardingCard,
} from '../../components/onboarding-primitives';
import { meQueryOptions } from '../pharmacy.queries';
import type { Route } from './+types/onboarding';
import { PharmacyInfoSchema, type PharmacyInfoInput } from './onboarding.type';

export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  async (_, next) => {
    const data = await queryClient.query({
      ...meQueryOptions,
      staleTime: 'static',
    });
    if (data?.complete) {
      throw redirect('/pharmacy');
    }
    return next();
  },
];

const REGIONS = [
  'Littoral',
  'Atlantique',
  'Ouémé',
  'Borgou',
  'Zou',
  'Collines',
  'Donga',
  'Atacora',
  'Alibori',
  'Mono',
  'Couffo',
];

const CURRENT_YEAR = new Date().getFullYear();

export default function OnboardingScreen() {
  const { data, refetch } = useSession();
  const navigate = useNavigate();
  const form = useForm<PharmacyInfoInput>({
    resolver: createTypeboxResolver(PharmacyInfoSchema),
    defaultValues: {
      onpbRegistrationNumber: '',
      name: '',
      city: '',
      region: '',
      address: '',
      phoneNumber: '',
      contactEmail: '',
    },
  });
  const onpbSection = useWatch({
    control: form.control,
    name: 'onpbSection',
  });
  const isOnpbSectionA = onpbSection === OnpbSection.A;

  const onSubmit = async (values: PharmacyInfoInput) => {
    if (values.onpbSection !== OnpbSection.A) return;

    try {
      unwrap(await api.profiles.pharmacy.complete.post(values));
      await refetch({ query: { disableCookieCache: true } });
      await queryClient.refetchQueries({
        queryKey: meQueryOptions.queryKey,
      });
      toast.add({
        type: 'success',
        title: 'Officine configurée',
        description: 'Bienvenue sur NutriLink !',
      });
      navigate('/pharmacy');
    } catch (e) {
      if (e instanceof ApiError) {
        toast.add({
          type: 'error',
          title: `Impossible d\u2019enregistrer la configuration`,
          description: getErrorMessage(e, 'Rechargez la page.'),
        });
        return;
      }
      const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

      toast.add({
        type: 'error',
        title: 'Problème de connexion',
        description: isOffline
          ? 'Vous semblez être hors ligne. Vérifiez votre connexion internet.'
          : 'Impossible de joindre le serveur. Veuillez réessayer plus tard.',
      });
    }
  };
  if (!data) return null;
  return (
    <OnboardingLayout>
      <AnimatePresence mode="wait">
        <OnboardingCard
          icon={Building2}
          eyebrow="Établissement"
          title="Configurez votre officine"
          description="Renseignez vos informations professionnelles et les coordonnées de l'officine."
        >
          <div className="mb-5 rounded-lg bg-muted/50 px-4 py-2.5 text-sm">
            <span className="text-muted-foreground">
              Compte gestionnaire :{' '}
            </span>
            <span className="font-mono">{data.user.email}</span>
          </div>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
            noValidate
            id="pharmacy-info-form"
          >
            <Controller
              control={form.control}
              name="onpbRegistrationNumber"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="onpb-registration-number">
                    Numéro d'inscription à l'ONPB
                  </FieldLabel>
                  <Input
                    {...field}
                    id="onpb-registration-number"
                    placeholder="Ex. 001234"
                    className="font-mono"
                    aria-invalid={fieldState.invalid}
                  />
                  <p className="text-xs text-muted-foreground">
                    Il s'agit du numéro d'inscription à l'Ordre, pas du numéro
                    d'ordre au tableau.
                  </p>
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
            <FieldGroup className="grid gap-4 sm:grid-cols-2">
              <Controller
                control={form.control}
                name="onpbSection"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="onpb-section">
                      Section professionnelle ONPB
                    </FieldLabel>
                    <Select
                      items={Object.entries(ONPB_SECTION_LABELS).map(
                        ([value, label]) => ({
                          value,
                          label: `${value}: ${label}`,
                        }),
                      )}
                      value={field.value}
                      onValueChange={(value) => field.onChange(value)}
                    >
                      <SelectTrigger
                        id="onpb-section"
                        className="h-11! w-full"
                        aria-label="Section professionnelle ONPB"
                        aria-invalid={fieldState.invalid}
                      >
                        <SelectValue placeholder="Sélectionnez une section" />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(ONPB_SECTION_LABELS).map(
                          ([value, label]) => (
                            <SelectItem key={value} value={value}>
                              {value}: {label}
                            </SelectItem>
                          ),
                        )}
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
                name="onpbRegistrationYear"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="onpb-registration-year">
                      Année d'inscription au tableau de l'ONPB
                    </FieldLabel>
                    <Input
                      id="onpb-registration-year"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={CURRENT_YEAR}
                      step={1}
                      value={field.value ?? ''}
                      onChange={(event) =>
                        field.onChange(
                          event.target.value === ''
                            ? undefined
                            : Number(event.target.value),
                        )
                      }
                      onBlur={field.onBlur}
                      name={field.name}
                      ref={field.ref}
                      aria-invalid={fieldState.invalid}
                    />
                    {fieldState.invalid && (
                      <FieldError errors={[fieldState.error]} />
                    )}
                  </Field>
                )}
              />
            </FieldGroup>
            {onpbSection && !isOnpbSectionA && (
              <div
                role="status"
                className="flex items-start gap-3 rounded-lg border bg-muted/40 px-4 py-3.5 text-sm"
              >
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Info className="size-4" aria-hidden />
                </span>
                <div className="space-y-1.5">
                  <p className="font-medium text-foreground">
                    NutriLink s'adresse actuellement aux pharmaciens exerçant en
                    officine (section A de l'ONPB).
                  </p>
                  <p className="text-muted-foreground">
                    Votre section professionnelle ne permet pas actuellement de
                    poursuivre l'inscription en tant que membre d'une pharmacie
                    partenaire.
                  </p>
                  <p className="border-t pt-2 text-xs text-muted-foreground">
                    Cette restriction concerne le périmètre actuel de NutriLink
                    et ne remet pas en cause votre qualification
                    professionnelle.
                  </p>
                </div>
              </div>
            )}
            {isOnpbSectionA && (
              <>
                <FieldGroup className="grid gap-4">
                  <Controller
                    control={form.control}
                    name="name"
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor="name">
                          Nom de l'officine
                        </FieldLabel>
                        <Input
                          {...field}
                          id="name"
                          placeholder="Officine Saint-Michel"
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
                    name="city"
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor="city">Ville</FieldLabel>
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
                  <Controller
                    control={form.control}
                    name="region"
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor="region">Région</FieldLabel>
                        <Select
                          items={REGIONS.map((value) => ({
                            value: value,
                            label: value,
                          }))}
                          value={field.value}
                          onValueChange={(value) => field.onChange(value)}
                        >
                          <SelectTrigger
                            className="h-11! w-full"
                            aria-label="Région"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {REGIONS.map((option) => (
                              <SelectItem key={option} value={option}>
                                {option}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                    )}
                  />
                </FieldGroup>
                <Controller
                  control={form.control}
                  name="address"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="address">Adresse</FieldLabel>
                      <Input
                        {...field}
                        id="address"
                        placeholder="Av. Steinmetz, Cadjehoun"
                        aria-invalid={fieldState.invalid}
                      />
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />
                <FieldGroup className="grid gap-4 sm:grid-cols-2">
                  <Controller
                    control={form.control}
                    name="phoneNumber"
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor="phone-number">
                          Téléphone
                        </FieldLabel>
                        <Input
                          {...field}
                          id="phone-number"
                          placeholder="01 XXXXXXXX"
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
                    name="contactEmail"
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor="email">
                          Email de contact
                        </FieldLabel>
                        <Input
                          {...field}
                          id="email"
                          type="email"
                          placeholder="contact@officine.bj"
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
                    form="pharmacy-info-form"
                    disabled={form.formState.isSubmitting}
                  >
                    <Check className="size-4" aria-hidden /> Finaliser la
                    configuration
                  </Button>
                </Field>
              </>
            )}
          </form>
        </OnboardingCard>
      </AnimatePresence>
    </OnboardingLayout>
  );
}
