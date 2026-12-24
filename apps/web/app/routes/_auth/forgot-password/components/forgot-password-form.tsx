import { Button } from '@nutrilink/ui/components/button';
import { Field, FieldError, FieldLabel } from '@nutrilink/ui/components/field';
import { Input } from '@nutrilink/ui/components/input';
import { toast } from '@nutrilink/ui/components/toast';
import { ArrowRight, KeyRound } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';

import { authClient } from '~/lib/auth-client';
import { createTypeboxResolver } from '~/lib/typebox-resolver';

import {
  ForgotPasswordSchema,
  type ForgotPasswordInput,
} from '../forgot-password.types';

export function ForgotPasswordForm() {
  const form = useForm<ForgotPasswordInput>({
    resolver: createTypeboxResolver(ForgotPasswordSchema),
    defaultValues: { email: '' },
  });
  const navigate = useNavigate();
  const onSubmit = async (values: ForgotPasswordInput) => {
    try {
      const { error } = await authClient.requestPasswordReset({
        email: values.email,
      });

      if (error) {
        toast.add({
          type: 'error',
          title: "Échec de l'envoi",
        });
        return;
      }

      toast.add({
        type: 'success',
        title: 'Lien envoyé',
        description:
          'Si un compte est associé à cet email, vous recevrez un lien de réinitialisation.',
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
          <KeyRound className="size-5" aria-hidden />
        </span>
        <h2 className="font-display text-2xl font-semibold tracking-tight">
          Mot de passe oublié ?
        </h2>
        <p className="text-sm text-muted-foreground">
          Saisissez l'email professionnel associé à votre compte : nous vous
          enverrons un lien sécurisé pour définir un nouveau mot de passe.
        </p>
      </div>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-4"
        id="forget-password-form"
        noValidate
      >
        <Controller
          control={form.control}
          name="email"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="reset-email">Email professionnel</FieldLabel>
              <Input
                {...field}
                id="reset-email"
                type="email"
                placeholder="vous@nutrilink.app"
                autoComplete="email"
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
            form="forget-password-form"
            disabled={form.formState.isSubmitting}
          >
            Envoyer le lien de réinitialisation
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
