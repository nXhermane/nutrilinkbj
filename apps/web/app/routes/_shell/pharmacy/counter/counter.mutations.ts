import type { PaymentMethod } from '@nutrilink/database/enums';

import { api } from '~/lib/api';
import { env } from '~/lib/env';
import { unwrap } from '~/lib/error';

export async function searchWithdrawal(code: string) {
  return unwrap(await api.pharmacy.withdrawals.search.post({ code }));
}

export async function payWithdrawal(
  missionId: string,
  paymentMethod: PaymentMethod,
) {
  return unwrap(
    await api.pharmacy.withdrawals({ missionId }).payment.post({
      paymentMethod,
    }),
  );
}

export async function printWithdrawal(missionId: string) {
  return unwrap(await api.pharmacy.withdrawals({ missionId }).print.post());
}

export async function reprintWithdrawal(
  missionId: string,
  paymentMethod: PaymentMethod,
) {
  return unwrap(
    await api.pharmacy.withdrawals({ missionId }).reprint.post({
      paymentMethod,
    }),
  );
}

export async function confirmPickup(missionId: string) {
  return unwrap(await api.pharmacy.withdrawals({ missionId }).pickup.post());
}

export async function fetchPrintDocument(documentUrl: string) {
  const apiOrigin = new URL(env.API_URL);
  const url = new URL(documentUrl, apiOrigin);
  if (
    url.origin !== apiOrigin.origin ||
    !url.pathname.startsWith('/api/v1/pharmacy/withdrawals/')
  ) {
    throw new Error('URL du document de retrait invalide.');
  }

  const response = await fetch(url, {
    credentials: 'include',
    headers: { Accept: 'application/pdf' },
  });

  if (!response.ok) {
    throw new Error('Le document PDF n’a pas pu être téléchargé.');
  }

  return response.blob();
}
