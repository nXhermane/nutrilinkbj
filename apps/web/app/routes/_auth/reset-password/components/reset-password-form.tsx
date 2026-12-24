import { Button } from '@nutrilink/ui/components/button';
import { Field, FieldError, FieldLabel } from '@nutrilink/ui/components/field';
import { Input } from '@nutrilink/ui/components/input';
import {
  InputGroup,
  InputGroupButton,
  InputGroupInput,
} from '@nutrilink/ui/components/input-group';
import { toast } from '@nutrilink/ui/components/toast';
import { ArrowRight, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';

import { authClient } from '~/lib/auth-client';
import { createTypeboxResolver } from '~/lib/typebox-resolver';

import {
  ResetPasswordSchema,
  type ResetPasswordInput,
} from '../reset-password.types';

type Props = {
  email?: string;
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

export function ResetPasswordForm({ email, token }: Props) {
  const navigate = useNavigate();
  const form = useForm<ResetPasswordInput>({
    resolver: createTypeboxResolver(ResetPasswordSchema, {
      rootField: 'confirm',
      formatMessage: formatActivationMessage,
    }),
    defaultValues: { confirm: '', password: '' },
    mode: 'onChange',
    criteriaMode: 'all',
  });
  const [isVisible, setIsVisible] = useState<boolean>(false);

  const onSubmit = async (values: ResetPasswordInput) => {
    try {
      const { error } = await authClient.resetPassword({
        newPassword: values.password,
        token,
      });

      if (error) {
        toast.add({
          type: 'error',
          title: 'Échec de la réinitialisation',
        });
        return;
      }

      toast.add({
        type: 'success',
        title: 'Mot de passe réinitialisé',
        description:
          'Votre nouveau mot de passe a bien été enregistré. Vous pouvez maintenant vous connecter.',
      });

      form.reset();
      navigate('/auth/sign-in');
    } catch {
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
      <div className="space-y-1.5">
        <span className="mb-3 flex size-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
          <CheckCircle2 className="size-5" aria-hidden />
        </span>
        <h2 className="font-display text-2xl font-semibold tracking-tight">
          Nouveau mot de passe
        </h2>
        <p className="text-sm text-muted-foreground">
          Choisissez un mot de passe fort pour{' '}
          <strong className="font-medium text-foreground">
            {email || 'votre compte'}
          </strong>
          .
        </p>
      </div>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-4"
        id="reset-password-form"
        noValidate
      >
        <Controller
          control={form.control}
          name="password"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <div className="flex items-baseline justify-between gap-2">
                <FieldLabel htmlFor="new-password">
                  Nouveau mot de passe
                </FieldLabel>
              </div>
              <InputGroup>
                <InputGroupInput
                  {...field}
                  id="new-password"
                  type={isVisible ? 'text' : 'password'}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  aria-invalid={fieldState.invalid}
                />
                <InputGroupButton
                  aria-label={
                    isVisible
                      ? 'Masquer les mots de passe'
                      : 'Afficher les mots de passe'
                  }
                  aria-pressed={isVisible}
                  onClick={() => {
                    setIsVisible((prev) => !prev);
                  }}
                  className="px-2"
                >
                  {isVisible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                </InputGroupButton>
              </InputGroup>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />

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
                autoComplete="new-password"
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
            form="reset-password-form"
            disabled={form.formState.isSubmitting}
          >
            Mettre à jour le mot de passe
            <ArrowRight className="size-4" aria-hidden />
          </Button>
        </Field>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        <Link
          to="/auth/sign-in"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Retour à la connexion
        </Link>
      </p>
    </div>
  );
}
