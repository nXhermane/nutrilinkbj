import { UserRole } from '@nutrilink/database/enums';
import { Elysia } from 'elysia';

import { authorize } from '../../middleware/authorize';
import { providersPlugin } from '../../plugins/providers.plugin';
import { securityPlugin } from '../../plugins/security.plugin';
import {
  arbitrateDispute,
  listDistributions,
  listDisputes,
  markDistributionPaid,
  openDispute,
} from './billing.service';
import {
  ArbitrateDisputeSchema,
  DisputeResponseSchema,
  ListDistributionsQuerySchema,
  ListDistributionsResponseSchema,
  ListDisputesQuerySchema,
  ListDisputesResponseSchema,
  MarkDistributionPaidSchema,
  OpenDisputeSchema,
  RevenueSplitResponseSchema,
} from './billing.types';

export const adminBillingModule = new Elysia({
  prefix: '/admin',
  name: 'billing-admin',
})
  .use(authorize)
  .use(securityPlugin)
  .use(providersPlugin())
  .get(
    '/distributions',
    {
      role: UserRole.ADMIN,
      query: ListDistributionsQuerySchema,
      response: { 200: ListDistributionsResponseSchema },
    },
    ({ query }) => listDistributions(query),
  )
  .post(
    '/distributions/:id/mark-paid',
    {
      role: UserRole.ADMIN,
      body: MarkDistributionPaidSchema,
      response: { 200: RevenueSplitResponseSchema },
    },
    ({ params, body, user, requestId, ip, userAgent, clock }) =>
      markDistributionPaid(
        params.id,
        user.id,
        body,
        { requestId, ipAddress: ip, userAgent },
        { clock },
      ),
  )
  .get(
    '/disputes',
    {
      role: UserRole.ADMIN,
      query: ListDisputesQuerySchema,
      response: { 200: ListDisputesResponseSchema },
    },
    ({ query }) => listDisputes(query),
  )
  .patch(
    '/disputes/:id',
    {
      role: UserRole.ADMIN,
      body: ArbitrateDisputeSchema,
      response: { 200: DisputeResponseSchema },
    },
    ({ params, body, user, requestId, ip, userAgent, clock }) =>
      arbitrateDispute(
        params.id,
        user.id,
        body,
        { requestId, ipAddress: ip, userAgent },
        { clock },
      ),
  );

export const nutritionistDisputesModule = new Elysia({
  prefix: '/disputes',
  name: 'nutritionist-disputes',
})
  .use(authorize)
  .use(securityPlugin)
  .use(providersPlugin())
  .post(
    '/:missionId',
    {
      role: UserRole.NUTRITIONIST,
      body: OpenDisputeSchema,
      response: { 200: DisputeResponseSchema },
    },
    ({ params, body, user, requestId, ip, userAgent }) =>
      openDispute(params.missionId, user.id, body, {
        requestId,
        ipAddress: ip,
        userAgent,
      }),
  );
