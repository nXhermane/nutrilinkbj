import { typeboxResolver } from '@hookform/resolvers/typebox';
import type { UserRole } from '@nutrilink/database/enums';
import { Button } from '@nutrilink/ui/components/button';
import { Checkbox } from '@nutrilink/ui/components/checkbox';
import {
  Field,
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
import { Link, useNavigate, useSearchParams } from 'react-router';

import { authClient } from '~/lib/auth-client';
import { ROLE_HOME } from '~/lib/ui-meta';

import { LoginSchema, type LoginInput } from '../sign-in.types';

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'Email ou mot de passe incorrect.',
  EMAIL_NOT_VERIFIED:
    'Veuillez vérifier votre adresse email avant de vous connecter.',
  USER_NOT_FOUND: 'Aucun compte associé à cet email.',
  TOO_MANY_REQUESTS: 'Trop de tentatives. Veuillez réessayer plus tard.',
};

function getAuthErrorMessage(error: { code?: string; message?: string }) {
  if (error.code && AUTH_ERROR_MESSAGES[error.code]) {
    return AUTH_ERROR_MESSAGES[error.code];
  }
  return error.message || 'Une erreur est survenue lors de la connexion.';
}

export function SignInWithPasswordAndEmailForm() {
  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get('redirectTo');
  const navigate = useNavigate();
  const form = useForm<LoginInput>({
    resolver: typeboxResolver(LoginSchema),
    defaultValues: { email: '', password: '' },
  });
  const [isVisible, setIsVisible] = useState(false);
  const [remember, setRemember] = useState(false);
  const onSubmit = async (values: LoginInput) => {
    try {
      const { data, error } = await authClient.signIn.email({
        email: values.email,
        password: values.password,
        rememberMe: remember,
      });

      if (error) {
        toast.add({
          type: 'error',
          title: 'Échec de connexion',
          description: getAuthErrorMessage(error),
        });
        return;
      }

      toast.add({
        type: 'success',
        title: 'Connexion réussie',
        description: `Bienvenue ${data?.user.name || data?.user.email} !`,
      });
      // redirect to corresponded role home
      navigate(
        redirectTo && redirectTo.startsWith('/') && !redirectTo.startsWith('//')
          ? redirectTo
          : (ROLE_HOME[data?.user.role as UserRole] ?? '/'),
      );
      form.reset();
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
      <div className="space-y-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary/80">
          Accès professionnel
        </p>
        <div className="space-y-1.5">
          <h2 className="font-display text-2xl font-semibold tracking-tight">
            Connexion à votre espace
          </h2>
          <p className="text-sm text-muted-foreground">
            Utilisez l&apos;adresse associée à votre invitation.
          </p>
        </div>
      </div>

      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-4"
        id="login-with-password-and-email-form"
        noValidate
      >
        <FieldGroup>
          <Controller
            control={form.control}
            name="email"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="login-email">
                  Email professionnel
                </FieldLabel>
                <Input
                  {...field}
                  id="login-email"
                  type="email"
                  placeholder="vous@nutrilink.app"
                  autoComplete="email"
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
            name="password"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <div className="flex items-baseline justify-between gap-2">
                  <FieldLabel htmlFor="login-password">Mot de passe</FieldLabel>
                  <Link
                    to={'/auth/forgot-password'}
                    className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                  >
                    Mot de passe oublié ?
                  </Link>
                </div>
                <InputGroup>
                  <InputGroupInput
                    {...field}
                    id="login-password"
                    type={isVisible ? 'text' : 'password'}
                    placeholder="••••••••"
                    autoComplete="current-password"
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
        <div className="flex items-center gap-2.5">
          <Field orientation="horizontal">
            <Checkbox
              id="remember-me"
              checked={remember}
              onCheckedChange={(checked) => setRemember(checked === true)}
            />
            <FieldLabel
              htmlFor="remember-me"
              className="cursor-pointer py-2.5 text-sm font-normal leading-snug text-muted-foreground"
            >
              Se souvenir de moi sur cet appareil
            </FieldLabel>
          </Field>
        </div>
        <Field>
          <Button
            type="submit"
            className="h-11 w-full gap-2 text-base"
            form="login-with-password-and-email-form"
            disabled={form.formState.isSubmitting}
          >
            Se connecter
            <ArrowRight className="size-4" aria-hidden />
          </Button>
        </Field>
      </form>
    </div>
  );
}
