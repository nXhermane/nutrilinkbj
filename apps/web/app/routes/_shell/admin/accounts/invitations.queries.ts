import type { ListInvitationsQuery } from '@nutrilink/api/schemas';
import { queryOptions } from '@tanstack/react-query';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export const invitationsQueryKeys = {
  all: ['admin', 'invitations'] as const,
  list: (query: ListInvitationsQuery) =>
    [...invitationsQueryKeys.all, 'list', query] as const,
};

export async function fetchInvitations(query: ListInvitationsQuery) {
  return unwrap(await api.admin.invitations.get({ query }));
}

export const invitationsQueryOptions = {
  list: (query: ListInvitationsQuery) =>
    queryOptions({
      queryKey: invitationsQueryKeys.list(query),
      queryFn: () => fetchInvitations(query),
    }),
};
