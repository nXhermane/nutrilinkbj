import type {
  Mailer,
  MailSendResult,
} from '../providers/mailer/mailer.interface';
import { escapeHtmlAttribute } from '../utils/escape-html-attribute';
import { renderEmailLayout } from './email-layout';
import { env } from './env';

export type PasswordResetEmailInput = {
  to: string;
  token: string;
};

export function buildPasswordResetUrl(token: string): string {
  return `${env.APP_URL}/auth/reset-password?token=${encodeURIComponent(token)}`;
}

export function buildPasswordResetEmailHtml(
  input: PasswordResetEmailInput,
): string {
  return renderEmailLayout({
    appUrl: env.APP_URL,
    preheader:
      'Réinitialisez votre mot de passe NutriLink (lien valable 1 heure).',
    title: 'Réinitialisation de votre mot de passe',
    paragraphs: [
      {
        rawHtml:
          'Vous avez demandé la réinitialisation de votre mot de passe <strong>NutriLink</strong>.',
      },
      'Cliquez sur le bouton ci-dessous pour en choisir un nouveau.',
    ],
    ctaLabel: 'Réinitialiser mon mot de passe',
    ctaUrl: buildPasswordResetUrl(input.token),
    expiryNote: 'Lien valable 1 heure',
    footerNote:
      "Si vous n'êtes pas à l'origine de cette demande, ignorez cet email : votre mot de passe reste inchangé.",
  });
}

export async function sendPasswordResetEmail(
  mailer: Mailer,
  input: PasswordResetEmailInput,
): Promise<MailSendResult> {
  return mailer.send(
    input.to,
    'Réinitialisation de votre mot de passe NutriLink',
    buildPasswordResetEmailHtml(input),
  );
}

type PasswordChangedEmailInput = {
  appUrl: string;
  userName?: string;
  changedAt: Date;
  loginUrl: string;
  forgotPasswordUrl: string;
};

export function buildPasswordChangedEmailHtml(
  input: PasswordChangedEmailInput,
): string {
  const when = input.changedAt.toLocaleString('fr-FR', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Africa/Porto-Novo',
  });

  return renderEmailLayout({
    appUrl: input.appUrl,
    preheader: 'Votre mot de passe NutriLink vient d’être modifié.',
    title: 'Votre mot de passe a été modifié',
    greeting: input.userName ? `Bonjour ${input.userName},` : 'Bonjour,',
    showSuccessIcon: true,
    paragraphs: [
      {
        rawHtml: `Le mot de passe de votre compte <strong>NutriLink</strong> a été modifié avec succès le <strong>${when}</strong>.`,
      },
      'Vous pouvez dès à présent vous connecter avec votre nouveau mot de passe.',
    ],
    ctaLabel: 'Me connecter',
    ctaUrl: input.loginUrl,
    alertHtml: `<strong>Ce n’était pas vous ?</strong> Quelqu’un a peut-être accédé à votre compte. <a href="${escapeHtmlAttribute(input.forgotPasswordUrl)}" style="color:#b45309;font-weight:600;">Réinitialisez immédiatement votre mot de passe</a> et contactez l’administrateur de la plateforme.`,
    footerNote:
      'Par sécurité, ne partagez jamais votre mot de passe, y compris avec l’équipe NutriLink.',
  });
}

export async function sendOnPasswordChange(
  mailer: Mailer,
  to: string,
  user: { name: string },
): Promise<MailSendResult> {
  return mailer.send(
    to,
    'Votre mot de passe NutriLink a été modifié',
    buildPasswordChangedEmailHtml({
      userName: user.name,
      changedAt: new Date(),
      appUrl: env.APP_URL,
      loginUrl: `${env.APP_URL}/auth/sign-in`,
      forgotPasswordUrl: `${env.APP_URL}/auth/forgot-password`,
    }),
  );
}
