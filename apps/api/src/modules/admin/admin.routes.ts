import { UserRole } from '@nutrilink/database/enums';
import { Elysia } from 'elysia';

import { authorize } from '../../middleware/authorize';
import { providersPlugin } from '../../plugins/providers.plugin';
import { securityPlugin } from '../../plugins/security.plugin';
import { getAdminAlerts, getAdminMetrics } from './admin.service';
import {
  AdminAlertsResponseSchema,
  AdminMetricsQuerySchema,
  AdminMetricsResponseSchema,
} from './admin.types';

export const adminModule = new Elysia({ prefix: '/admin', name: 'admin' })
  .use(authorize)
  .use(securityPlugin)
  .use(providersPlugin())
  .get(
    '/metrics',
    {
      role: UserRole.ADMIN,
      query: AdminMetricsQuerySchema,
      response: { 200: AdminMetricsResponseSchema },
    },
    ({ query }) => getAdminMetrics(query),
  )
  .get(
    '/alerts',
    {
      role: UserRole.ADMIN,
      response: { 200: AdminAlertsResponseSchema },
    },
    () => getAdminAlerts(),
  );
