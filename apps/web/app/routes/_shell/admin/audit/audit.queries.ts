import type { ListAuditLogsQuery } from '@nutrilink/api/schemas';
import { queryOptions } from '@tanstack/react-query';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export const auditLogsQueryKeys = {
  all: ['admin', 'audit'] as const,
  list: (query: ListAuditLogsQuery) =>
    [...auditLogsQueryKeys.all, 'list', query] as const,
};

export async function fetchAuditLogs(query: ListAuditLogsQuery) {
  return unwrap(await api.admin.audit.get({ query }));
}

export const auditLogsQueryOptions = {
  list: (query: ListAuditLogsQuery) =>
    queryOptions({
      queryKey: auditLogsQueryKeys.list(query),
      queryFn: () => fetchAuditLogs(query),
    }),
};
