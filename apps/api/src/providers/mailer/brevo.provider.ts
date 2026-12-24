import { Brevo, BrevoClient, BrevoError, logging } from '@getbrevo/brevo';

import { env } from '../../lib/env';
import { recordExternalOperation } from '../../lib/external-operation-tracing';
import { logger } from '../../lib/logger';
import type { Mailer, MailSendResult } from './mailer.interface';

export class BrevoMailer implements Mailer {
  private readonly client: BrevoClient;

  constructor(
    apiKey: string,
    private readonly from: string = env.SENDER_EMAIL ?? '',
  ) {
    this.client = new BrevoClient({
      apiKey,
      logging: {
        logger: {
          debug: (msg, ...args) => logger.debug(msg, { args: args }),
          info: (msg, ...args) => logger.info(msg, { args: args }),
          warn: (msg, ...args) => logger.warn(msg, { args: args }),
          error: (msg, ...args) => logger.error(msg, { args: args }),
        },
        level:
          env.NODE_ENV === 'production'
            ? logging.LogLevel.Warn
            : logging.LogLevel.Debug,
      },
    });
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
          await this.client.transactionalEmails.sendTransacEmail({
            subject,
            htmlContent: html,
            sender: { name: 'NutriLink', email: this.from },
            to: [{ email: to }],
          });
          return { ok: true };
        } catch (caught) {
          let reason: string;

          if (caught instanceof Brevo.UnauthorizedError) {
            reason = "mailer : clé d'api invalide";
            logger.error(reason);
          } else if (caught instanceof Brevo.TooManyRequestsError) {
            const retryAfter = caught.rawResponse?.headers.get('retry-after');
            reason = `mailer: beaucoup trop de requêtes vers mailer. Retry after ${retryAfter ?? 'inconnu'}s`;
            logger.error(reason);
          } else if (caught instanceof BrevoError) {
            reason = caught.message;
            logger.error(`mailer: erreur d'api ${caught.statusCode}:`, {
              reason,
            });
          } else {
            reason = caught instanceof Error ? caught.message : String(caught);
            logger.error('mailer: exception inattendue Brevo', { reason });
          }

          return { ok: false, error: reason };
        }
      },
      (result) => !result.ok,
    );
  }
}
