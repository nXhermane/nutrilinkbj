import { describe, expect, it } from 'bun:test';

import type {
  Mailer,
  MailSendResult,
} from '../providers/mailer/mailer.interface';
import {
  buildPasswordResetEmailHtml,
  buildPasswordResetUrl,
  sendPasswordResetEmail,
} from './auth-email';
import { renderEmailLayout } from './email-layout';
import { env } from './env';

class CaptureMailer implements Mailer {
  readonly messages: { to: string; subject: string; html: string }[] = [];
  failure: string | null = null;

  async send(
    to: string,
    subject: string,
    html: string,
  ): Promise<MailSendResult> {
    if (this.failure !== null) {
      return { ok: false, error: this.failure };
    }
    this.messages.push({ to, subject, html });
    return { ok: true };
  }
}

const JETON_FACTICE = 'jeton-factice-abc123';
const LIEN_REINITIALISATION = `${env.APP_URL}/auth/reset-password?token=${JETON_FACTICE}`;

describe('auth-email — réinitialisation du mot de passe (AUTH-03)', () => {
  it('envoie un email en français contenant le lien de réinitialisation', async () => {
    const mailer = new CaptureMailer();

    const result = await sendPasswordResetEmail(mailer, {
      to: 'usager+reset@nutrilink.test',
      token: JETON_FACTICE,
    });

    expect(result).toStrictEqual({ ok: true });
    expect(mailer.messages).toHaveLength(1);
    expect(mailer.messages[0]?.to).toBe('usager+reset@nutrilink.test');
    expect(mailer.messages[0]?.subject).toBe(
      'Réinitialisation de votre mot de passe NutriLink',
    );
    expect(mailer.messages[0]?.html).toContain(LIEN_REINITIALISATION);
    expect(mailer.messages[0]?.html).toContain(
      'réinitialisation de votre mot de passe',
    );
  });

  it('compose le lien sur APP_URL, pas sur l’URL interne de Better Auth', () => {
    const url = buildPasswordResetUrl(JETON_FACTICE);

    expect(url).toBe(LIEN_REINITIALISATION);
    expect(url.startsWith(`${env.APP_URL}/auth/reset-password?token=`)).toBe(
      true,
    );
    expect(url).not.toContain(env.BETTER_AUTH_URL);
    expect(url).not.toContain('/api/auth/');
  });

  it('encode le token pour ne pas casser l’URL ni injecter de balise HTML', () => {
    const html = buildPasswordResetEmailHtml({
      to: 'usager+reset@nutrilink.test',
      token: 'a"><script>x</script>',
    });

    expect(html).not.toContain('<script>');
    expect(html).toContain('token=a%22%3E%3Cscript%3Ex%3C%2Fscript%3E');
  });

  it('retourne un échec sans lever d’exception si le mailer échoue', async () => {
    const mailer = new CaptureMailer();
    mailer.failure = 'service indisponible';

    const result = await sendPasswordResetEmail(mailer, {
      to: 'usager+reset@nutrilink.test',
      token: JETON_FACTICE,
    });

    expect(result).toStrictEqual({
      ok: false,
      error: 'service indisponible',
    });
    expect(mailer.messages).toHaveLength(0);
  });

  it('le HTML reste minimal et ne contient que le lien de réinitialisation', () => {
    const html = buildPasswordResetEmailHtml({
      to: 'usager+reset@nutrilink.test',
      token: JETON_FACTICE,
    });

    expect(html).toContain(LIEN_REINITIALISATION);
    expect(html).toContain('lien valable 1 heure');
    expect(html).not.toMatch(/mot de passe\s*:/i);
  });

  it('échappe les champs texte du layout email pour éviter toute injection HTML', () => {
    const html = renderEmailLayout({
      appUrl: 'https://app.nutrilink.test',
      preheader: '<script>p</script>',
      title: '<img src=x onerror=alert(1)>',
      greeting: 'Bonjour <b>Alice</b>',
      paragraphs: ['Texte <script>x</script>'],
      ctaLabel: '<b>Cliquer</b>',
      ctaUrl: 'https://app.nutrilink.test/reset?a=1&b=">',
      expiryNote: '1h <script>',
      footerNote: 'Pied <script>',
    });

    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;script&gt;p&lt;/script&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('Bonjour &lt;b&gt;Alice&lt;/b&gt;');
    expect(html).toContain('Texte &lt;script&gt;x&lt;/script&gt;');
    expect(html).toContain('&lt;b&gt;Cliquer&lt;/b&gt;');
    expect(html).toContain(
      'https://app.nutrilink.test/reset?a=1&amp;b=&quot;&gt;',
    );
  });
});
