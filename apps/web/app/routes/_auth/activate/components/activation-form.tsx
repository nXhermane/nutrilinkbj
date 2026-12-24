import type { UserRole } from '@nutrilink/database/enums';
import { Button } from '@nutrilink/ui/components/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@nutrilink/ui/components/field';
import { Input } from '@nutrilink/ui/components/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@nutrilink/ui/components/input-group';
import { toast } from '@nutrilink/ui/components/toast';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';

import { api } from '~/lib/api';
import { ApiError, getErrorMessage, unwrap } from '~/lib/error';
import { createTypeboxResolver } from '~/lib/typebox-resolver';
import { ROLE_HOME } from '~/lib/ui-meta';

import {
  ActivationPasswordSchema,
  type ActivationPasswordInput,
} from '../activate.types';

type Props = {
  maskedEmail?: string;
  token: string;
};

const PASSWORD_MESSAGES: Record<string, string> = {
  '[A-Z]': 'Au moins une majuscule',
  '[0-9]': 'Au moins un chiffre',
  '[^A-Za-z0-9]': 'Au moins un caractère spécial',
};

const formatActivationMessage = (e: {
  keyword: string;
  params: Record<string, unknown>;
  message: string;
}) => {
  if (e.keyword === 'minLength') {
    return '8 caractères minimum';
  }
  if (e.keyword === 'pattern') {
    return PASSWORD_MESSAGES[e.params.pattern as string] ?? e.message;
  }
  return e.message;
};

export function ActivationForm({ maskedEmail, token }: Props) {
  const form = useForm<ActivationPasswordInput>({
    resolver: createTypeboxResolver(ActivationPasswordSchema, {
      rootField: 'confirm',
      formatMessage: formatActivationMessage,
    }),
    defaultValues: { confirm: '', password: '' },
    mode: 'onChange',
    criteriaMode: 'all',
  });
  const navigate = useNavigate();

  const [isVisible, setIsVisible] = useState(false);
  const onSubmit = async (values: ActivationPasswordInput) => {
    try {
      const data = unwrap(
        await api.auth.invitation.activate.post({
          password: values.password,
          token,
        }),
      );

      if (data.sessionEstablished) {
        const user = unwrap(await api.me.get());
        toast.add({
          type: 'success',
          title: 'Activation réussie',
          description: `Bienvenue ${user.name || user.email} !`,
        });
        navigate(ROLE_HOME[user.role as UserRole] ?? '/');
        form.reset();
        return;
      }
      toast.add({
        type: 'success',
        title: 'Activation réussie',
        description: `Veillez vous connecter !`,
      });
      navigate('/auth/sign-in');
      form.reset();
    } catch (e) {
      if (e instanceof ApiError) {
        toast.add({
          type: 'error',
          title: "Échec d'activation",
          description: getErrorMessage(e, ''),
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

  return (
    <div className="space-y-7">
      <div className="space-y-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary/80">
          Accès professionnel
        </p>
        <div className="space-y-1.5">
          <h2 className="font-display text-2xl font-semibold tracking-tight">
            Activez votre compte
          </h2>
          <p className="text-sm text-muted-foreground">
            Choisissez un mot de passe pour finaliser la création de votre
            compte professionnel.
          </p>
        </div>
      </div>

      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-4"
        id="activation-form"
        noValidate
      >
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="masked-email">Adresse email</FieldLabel>
            <Input id="masked-email" disabled value={maskedEmail} />
            <FieldDescription className="text-xs">
              Cette adresse est celle de l’invitation, elle ne peut pas être
              modifiée.
            </FieldDescription>
          </Field>

          <Controller
            control={form.control}
            name="password"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <div className="flex items-baseline justify-between gap-2">
                  <FieldLabel htmlFor="password">Mot de passe</FieldLabel>
                </div>
                <InputGroup>
                  <InputGroupInput
                    {...field}
                    id="password"
                    type={isVisible ? 'text' : 'password'}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    aria-invalid={fieldState.invalid}
                  />
                  <InputGroupAddon
                    align="inline-end"
                    onClick={() => {
                      setIsVisible((prev) => !prev);
                    }}
                    className={'px-2'}
                  >
                    {isVisible ? <EyeOff /> : <Eye />}
                  </InputGroupAddon>
                </InputGroup>
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
        </FieldGroup>

        <Controller
          control={form.control}
          name="confirm"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <div className="flex items-baseline justify-between gap-2">
                <FieldLabel htmlFor="confirm">
                  Confirmer le mot de passe
                </FieldLabel>
              </div>
              <Input
                {...field}
                id="confirm"
                type={isVisible ? 'text' : 'password'}
                placeholder="••••••••"
                aria-invalid={fieldState.invalid}
              />

              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
        <Field>
          <Button
            type="submit"
            className="h-11 w-full gap-2 text-base"
            form="activation-form"
            disabled={form.formState.isSubmitting}
          >
            Activer mon compte
            <ArrowRight className="size-4" aria-hidden />
          </Button>
        </Field>
      </form>
    </div>
  );
}
