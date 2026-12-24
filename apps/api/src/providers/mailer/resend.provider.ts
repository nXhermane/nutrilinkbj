import { Resend } from 'resend';

import { recordExternalOperation } from '../../lib/external-operation-tracing';
import { logger } from '../../lib/logger';
import type { Mailer, MailSendResult } from './mailer.interface';

/**
 * Adresse d'envoi par défaut de Resend (mode test du domaine onboarding).
 * TODO produit : fixer l'expéditeur réel (domaine vérifié chez Resend).
 */
const DEFAULT_FROM = 'NutriLink <onboarding@resend.dev>';

export class ResendMailer implements Mailer {
  private readonly client: Resend;

  constructor(
    apiKey: string,
    private readonly from: string = DEFAULT_FROM,
  ) {
    this.client = new Resend(apiKey);
  }

  async send(
    to: string,
    subject: string,
    html: string,
  ): Promise<MailSendResult> {
    return recordExternalOperation(
      'external.mailer.send',
      async () => {
        try {
          const { error } = await this.client.emails.send({
            from: this.from,
            to,
            subject,
            html,
          });

          if (error) {
            logger.error('mailer: échec d’envoi Resend', {
              reason: error.message,
            });

            return { ok: false, error: error.message };
          }

          return { ok: true };
        } catch (caught) {
          const reason =
            caught instanceof Error ? caught.message : String(caught);
          logger.error('mailer: exception inattendue Resend', { reason });

          return { ok: false, error: reason };
        }
      },
      (result) => !result.ok,
    );
  }
}
