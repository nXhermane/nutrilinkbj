import { UserRole } from '@nutrilink/database';
import { Elysia } from 'elysia';

import { env } from '../../lib/env';
import { authorize } from '../../middleware/authorize';
import { providersPlugin } from '../../plugins/providers.plugin';
import { createRateLimit } from '../../plugins/rate-limit.plugin';
import { securityPlugin } from '../../plugins/security.plugin';
import {
  activateInvitation,
  changeAccountStatus,
  createInvitation,
  getInvitationState,
  getMe,
  getResetPasswordTokenState,
  listAccounts,
  listInvitations,
  resendInvitation,
  revokeInvitation,
} from './access.service';
import {
  ActivateInvitationResponseSchema,
  ActivateInvitationSchema,
  ChangeStatusResponseSchema,
  ChangeStatusSchema,
  CreateInvitationResponseSchema,
  CreateInvitationSchema,
  InvitationStateSchema,
  InvitationTokenQuerySchema,
  ListAccountsQuerySchema,
  ListAccountsResponseSchema,
  ListInvitationsQuerySchema,
  ListInvitationsResponseSchema,
  MeResponseSchema,
  ResendInvitationResponseSchema,
  ResetPasswordStateQuerySchema,
  ResetPasswordStateSchema,
  RevokeInvitationResponseSchema,
} from './access.types';

export const adminAccessModule = new Elysia({
  prefix: '/admin',
  name: 'access-admin',
})
  .use(authorize)
  .use(securityPlugin)
  .use(providersPlugin())
  .post(
    '/invitations',
    {
      body: CreateInvitationSchema,
      role: UserRole.ADMIN,
      response: { 201: CreateInvitationResponseSchema },
    },
    async ({ requestId, ip, userAgent, mailer, clock, set, body, user }) => {
      set.status = 201;

      return createInvitation(
        body,
        { id: user.id },
        { requestId, ipAddress: ip, userAgent },
        { mailer, clock },
      );
    },
  )
  .get(
    '/invitations',
    {
      query: ListInvitationsQuerySchema,
      role: UserRole.ADMIN,
      response: { 200: ListInvitationsResponseSchema },
    },
    ({ query, clock }) => listInvitations(query, { clock }),
  )
  .post(
    '/invitations/:id/resend',
    {
      role: UserRole.ADMIN,
      response: { 200: ResendInvitationResponseSchema },
    },
    async ({ params, user, requestId, ip, userAgent, mailer, clock }) => {
      return resendInvitation(
        params.id,
        { id: user.id },
        { requestId, ipAddress: ip, userAgent },
        { mailer, clock },
      );
    },
  )
  .post(
    '/invitations/:id/revoke',
    {
      role: UserRole.ADMIN,
      response: { 200: RevokeInvitationResponseSchema },
    },
    async ({ params, user, requestId, ip, userAgent, clock }) => {
      return revokeInvitation(
        params.id,
        { id: user.id },
        { requestId, ipAddress: ip, userAgent },
        { clock },
      );
    },
  )
  .get(
    '/accounts',
    {
      query: ListAccountsQuerySchema,
      role: UserRole.ADMIN,
      response: { 200: ListAccountsResponseSchema },
    },
    ({ query }) => listAccounts(query),
  )
  .patch(
    '/accounts/:id/status',
    {
      body: ChangeStatusSchema,
      role: UserRole.ADMIN,
      response: { 200: ChangeStatusResponseSchema },
    },
    async ({ params, body, user, requestId, ip, userAgent }) => {
      return changeAccountStatus(
        params.id,
        body.action,
        { id: user.id },
        { requestId, ipAddress: ip, userAgent },
      );
    },
  );

export const invitationPublicRoutes = new Elysia({
  prefix: '/auth/invitation',
  name: 'access-invitation-public',
})
  .use(securityPlugin)
  .use(providersPlugin())
  .get(
    '/',
    {
      query: InvitationTokenQuerySchema,
      response: { 200: InvitationStateSchema },
    },
    async ({ query, clock }) => {
      return getInvitationState(query.token, { clock });
    },
  )
  .post(
    '/activate',
    {
      body: ActivateInvitationSchema,
      response: { 200: ActivateInvitationResponseSchema },
    },
    async ({ body, requestId, ip, userAgent, clock, set }) => {
      const { sessionCookies, ...result } = await activateInvitation(
        body,
        { requestId, ipAddress: ip, userAgent },
        { clock },
      );

      if (sessionCookies.length > 0) {
        set.headers['set-cookie'] = sessionCookies;
      }

      return result;
    },
  );

const authPublicBase = new Elysia({
  prefix: '/auth',
  name: 'public-auth-routes',
}).use(providersPlugin());

if (env.NODE_ENV === 'production') {
  authPublicBase.use(createRateLimit({ max: 30, duration: 60_000 }));
}

export const authPublicRoutes = authPublicBase.get(
  '/reset-password/verify',
  {
    query: ResetPasswordStateQuerySchema,
    response: { 200: ResetPasswordStateSchema },
  },
  async ({ query, clock }) =>
    getResetPasswordTokenState(query.token, { clock }),
);

export const meAccessModule = new Elysia({
  name: 'access-me',
})
  .use(authorize)
  .get(
    '/me',
    {
      auth: true,
      response: { 200: MeResponseSchema },
    },
    ({ user }) => getMe(user.id),
  );
