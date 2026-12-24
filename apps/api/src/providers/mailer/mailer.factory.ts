import { env } from '../../lib/env';
import { BrevoMailer } from './brevo.provider';
import { ConsoleMailer } from './console.provider';
import type { Mailer } from './mailer.interface';
import { ResendMailer } from './resend.provider';

/** Construit le mailer par défaut : Resend\Brevo en production, console sinon. */
export function createDefaultMailer(): Mailer {
  if (env.NODE_ENV === 'production') {
    if (env.USE_BREVO === 'true') {
      return new BrevoMailer(env.BREVO_API_KEY ?? '');
    }
    return new ResendMailer(env.RESEND_API_KEY ?? '');
  }
  return new ConsoleMailer();
}
