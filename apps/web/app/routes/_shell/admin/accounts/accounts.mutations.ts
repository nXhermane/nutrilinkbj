import type { AccountStatusAction } from '@nutrilink/api/schemas';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export async function changeAccountStatus(
  accountId: string,
  action: AccountStatusAction,
) {
  return unwrap(
    await api.admin.accounts({ id: accountId }).status.patch({ action }),
  );
}
