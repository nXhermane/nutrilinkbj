import { UserRole } from '@nutrilink/database';
import { Elysia } from 'elysia';

import { authorize } from '../../middleware/authorize';
import { providersPlugin } from '../../plugins/providers.plugin';
import { securityPlugin } from '../../plugins/security.plugin';
import { getAdminMission, listAdminMissions } from './missions.admin.service';
import {
  AdminMissionTargetParamsSchema,
  ListAdminMissionsQuerySchema,
  ListAdminMissionsResponseSchema,
} from './missions.admin.types';
import { MissionResponseSchema } from './missions.types';

export const adminMissionsModule = new Elysia({
  prefix: '/admin',
  name: 'missions-admin',
})
  .use(authorize)
  .use(securityPlugin)
  .use(providersPlugin())
  .get(
    '/missions',
    {
      role: UserRole.ADMIN,
      query: ListAdminMissionsQuerySchema,
      response: { 200: ListAdminMissionsResponseSchema },
    },
    ({ query }) => listAdminMissions(query),
  )
  .get(
    '/missions/:id',
    {
      role: UserRole.ADMIN,
      params: AdminMissionTargetParamsSchema,
      response: { 200: MissionResponseSchema },
    },
    ({ params }) => getAdminMission(params.id),
  );
