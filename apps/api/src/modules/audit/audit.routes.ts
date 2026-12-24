import { UserRole } from '@nutrilink/database';
import { Elysia } from 'elysia';

import { authorize } from '../../middleware/authorize';
import { securityPlugin } from '../../plugins/security.plugin';
import { listAuditLogs } from './audit.service';
import {
  ListAuditLogsQuerySchema,
  ListAuditLogsResponseSchema,
} from './audit.types';

export const adminAuditModule = new Elysia({
  prefix: '/admin',
  name: 'audit-admin',
})
  .use(authorize)
  .use(securityPlugin)
  .get(
    '/audit',
    {
      query: ListAuditLogsQuerySchema,
      role: UserRole.ADMIN,
      response: { 200: ListAuditLogsResponseSchema },
    },
    ({ query }) => listAuditLogs(query),
  );
