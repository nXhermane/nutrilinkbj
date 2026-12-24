import { env } from '~/lib/env';

export async function fetchNutritionistReportAttachmentDocument(
  reportId: string,
  attachmentId: string,
) {
  const apiOrigin = new URL(env.API_URL);
  const url = new URL(
    `/api/v1/reports/${encodeURIComponent(reportId)}/attachments/${encodeURIComponent(attachmentId)}/document`,
    apiOrigin,
  );

  if (
    url.origin !== apiOrigin.origin ||
    !url.pathname.startsWith('/api/v1/reports/')
  ) {
    throw new Error('URL de la pièce jointe invalide.');
  }

  const response = await fetch(url, {
    credentials: 'include',
    headers: { Accept: '*/*' },
  });

  const mimeType = response.headers
    .get('content-type')
    ?.split(';', 1)[0]
    ?.trim()
    .toLowerCase();
  const supportedMimeType =
    mimeType &&
    ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(
      mimeType,
    )
      ? mimeType
      : null;
  if (!response.ok || !supportedMimeType) {
    throw new Error('La pièce jointe n’a pas pu être chargée.');
  }

  return new Blob([await response.blob()], { type: supportedMimeType });
}

export async function fetchNutritionistMealPlanDocument(
  planId: string,
  version: number,
) {
  const apiOrigin = new URL(env.API_URL);
  const url = new URL(
    `/api/v1/meal-plans/${encodeURIComponent(planId)}/document`,
    apiOrigin,
  );
  url.searchParams.set('version', String(version));

  if (
    url.origin !== apiOrigin.origin ||
    !url.pathname.startsWith('/api/v1/meal-plans/') ||
    !url.pathname.endsWith('/document')
  ) {
    throw new Error('URL du plan alimentaire invalide.');
  }

  const response = await fetch(url, {
    credentials: 'include',
    headers: { Accept: 'application/pdf' },
  });

  if (
    !response.ok ||
    response.headers
      .get('content-type')
      ?.split(';', 1)[0]
      ?.trim()
      .toLowerCase() !== 'application/pdf'
  ) {
    throw new Error('Le document du plan alimentaire n’a pas pu être chargé.');
  }

  return response.blob();
}
