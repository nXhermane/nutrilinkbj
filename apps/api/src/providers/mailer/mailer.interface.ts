export interface Mailer {
  send(to: string, subject: string, html: string): Promise<MailSendResult>;
}

export type MailSendResult = {
  ok: boolean;
  error?: string;
};
