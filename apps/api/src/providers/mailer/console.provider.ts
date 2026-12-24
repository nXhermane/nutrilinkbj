import { env } from '../../lib/env';
import { logger } from '../../lib/logger';
import type { Mailer, MailSendResult } from './mailer.interface';

export class ConsoleMailer implements Mailer {
  async send(
    to: string,
    subject: string,
    html: string,
  ): Promise<MailSendResult> {
    logger.debug('mailer: envoi simulé (ConsoleMailer)', {
      to,
      subject,
      htmlLength: html.length,
      ...(env.NODE_ENV === 'development' ? { html } : {}),
    });

    return { ok: true };
  }
}
