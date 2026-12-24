import { escapeHtmlAttribute } from '../utils/escape-html-attribute';

const BRAND = {
  name: 'NutriLink',
  emerald500: '#10b981',
  emerald600: '#059669',
  emerald50: '#ecfdf5',
  text: '#334155',
  muted: '#64748b',
  border: '#e2e8f0',
  bg: '#f1f5f9',
};

type EmailParagraph = string | { rawHtml: string };

type EmailLayoutInput = {
  appUrl: string;
  preheader: string;
  title: string;
  greeting?: string;
  paragraphs: EmailParagraph[];
  ctaLabel?: string;
  ctaUrl?: string;
  expiryNote?: string;
  alertHtml?: string;
  showSuccessIcon?: boolean;
  footerNote: string;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderEmailLayout(input: EmailLayoutInput): string {
  const font =
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

  const logoUrl = escapeHtmlAttribute(`${input.appUrl}/branding/logo.svg`);
  const title = escapeHtml(input.title);
  const preheader = escapeHtml(input.preheader);
  const greeting = escapeHtml(input.greeting ?? 'Bonjour,');
  const footerNote = escapeHtml(input.footerNote);

  const paragraphs = input.paragraphs
    .map((p) => {
      const content = typeof p === 'string' ? escapeHtml(p) : p.rawHtml;
      return `<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:${BRAND.text};">${content}</p>`;
    })
    .join('\n');

  const successIcon = input.showSuccessIcon
    ? `<!-- Icône de succès -->
          <tr>
            <td align="center" style="padding:24px 40px 0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" width="56" height="56"
                      style="width:56px;height:56px;background-color:${BRAND.emerald50};border-radius:999px;font-family:${font};font-size:28px;line-height:56px;color:${BRAND.emerald600};font-weight:700;">&#10003;</td>
                </tr>
              </table>
            </td>
          </tr>`
    : '';

  const contentTopPadding = input.showSuccessIcon ? 20 : 24;

  const cta =
    input.ctaUrl && input.ctaLabel
      ? (() => {
          const ctaUrl = escapeHtmlAttribute(input.ctaUrl);
          const ctaLabel = escapeHtml(input.ctaLabel);
          return `<!-- Bouton -->
          <tr>
            <td align="center" style="padding:8px 40px 8px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" bgcolor="${BRAND.emerald600}" style="border-radius:10px;">
                    <a href="${ctaUrl}" target="_blank"
                       style="display:inline-block;padding:14px 32px;font-family:${font};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;background-color:${BRAND.emerald600};">
                      ${ctaLabel}
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>`;
        })()
      : '';

  const expiry = input.expiryNote
    ? `<!-- Note de validité -->
          <tr>
            <td align="center" style="padding:16px 40px 8px;">
              <span style="display:inline-block;padding:6px 14px;background-color:${BRAND.emerald50};border-radius:999px;font-family:${font};font-size:13px;color:${BRAND.emerald600};font-weight:600;">
                &#9201; ${escapeHtml(input.expiryNote)}
              </span>
            </td>
          </tr>`
    : '';

  const fallbackLink = input.ctaUrl
    ? (() => {
        const ctaUrl = escapeHtmlAttribute(input.ctaUrl);
        return `<!-- Lien de secours -->
          <tr>
            <td style="padding:24px 40px 8px;font-family:${font};">
              <p style="margin:0;font-size:12px;line-height:18px;color:${BRAND.muted};text-align:center;">
                Le bouton ne fonctionne pas ? Copiez ce lien dans votre navigateur :<br>
                <a href="${ctaUrl}" style="color:${BRAND.emerald600};word-break:break-all;">${ctaUrl}</a>
              </p>
            </td>
          </tr>`;
      })()
    : '';

  const alert = input.alertHtml
    ? `<!-- Encadré d'alerte -->
          <tr>
            <td style="padding:24px 40px 8px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="background-color:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:14px 16px;font-family:${font};font-size:13px;line-height:20px;color:#92400e;">
                    ${input.alertHtml}
                  </td>
                </tr>
              </table>
            </td>
          </tr>`
    : '';

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background-color:${BRAND.bg};">
  <!-- Preheader (aperçu dans la boîte de réception) -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
    ${preheader}
  </div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
         style="background-color:${BRAND.bg};padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
               style="max-width:560px;background-color:#ffffff;border:1px solid ${BRAND.border};border-radius:16px;overflow:hidden;font-family:${font};">

          <!-- Bandeau supérieur -->
          <tr>
            <td style="height:4px;background-color:${BRAND.emerald500};font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- En-tête / logo -->
          <tr>
            <td align="center" style="padding:32px 32px 8px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="padding-right:10px;vertical-align:middle;">
                    <img src="${logoUrl}" width="32" height="32" alt=""
                         style="display:block;border:0;outline:none;">
                  </td>
                  <td style="vertical-align:middle;font-family:${font};font-size:24px;font-weight:700;letter-spacing:-0.5px;color:${BRAND.emerald500};">
                    ${BRAND.name}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          ${successIcon}

          <!-- Contenu -->
          <tr>
            <td style="padding:${contentTopPadding}px 40px 8px;font-family:${font};">
              <h1 style="margin:0 0 20px;font-size:22px;line-height:30px;font-weight:700;color:#0f172a;text-align:center;">
                ${title}
              </h1>
              <p style="margin:0 0 16px;font-size:15px;line-height:24px;color:${BRAND.text};">
                ${greeting}
              </p>
              ${paragraphs}
            </td>
          </tr>

          ${cta}
          ${expiry}
          ${alert}
          ${fallbackLink}

          <!-- Séparateur + pied de page -->
          <tr>
            <td style="padding:24px 40px 0;">
              <div style="height:1px;background-color:${BRAND.border};line-height:1px;font-size:0;">&nbsp;</div>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 40px 32px;font-family:${font};">
              <p style="margin:0 0 8px;font-size:13px;line-height:20px;color:${BRAND.muted};text-align:center;">
                ${footerNote}
              </p>
              <p style="margin:0;font-size:12px;line-height:18px;color:#94a3b8;text-align:center;">
                &copy; ${new Date().getFullYear()} ${BRAND.name} — Plateforme dédiée aux nutritionnistes
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
