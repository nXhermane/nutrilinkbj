import type { AccountStatusAction } from '@nutrilink/api/schemas';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { changeAccountStatus } from '../accounts.mutations';
import { accountsQueryKeys } from '../accounts.queries';

type ChangeStatusVariables = {
  accountId: string;
  action: AccountStatusAction;
};

export function useAccountActions() {
  const queryClient = useQueryClient();
  const invalidateAccounts = () =>
    queryClient.invalidateQueries({ queryKey: accountsQueryKeys.all });

  const changeStatus = useMutation({
    mutationFn: ({ accountId, action }: ChangeStatusVariables) =>
      changeAccountStatus(accountId, action),
    onSettled: invalidateAccounts,
  });

  return { changeStatus };
}
