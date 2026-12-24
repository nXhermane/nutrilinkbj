import { UserRole } from '@nutrilink/database';
import { Elysia, sse } from 'elysia';

import { authorize } from '../../middleware/authorize';
import { providersPlugin } from '../../plugins/providers.plugin';
import { securityPlugin } from '../../plugins/security.plugin';
import {
  applyToMission,
  listApplications,
  withdrawApplication,
} from './application/application.service';
import {
  ApplicationListResponseSchema,
  ApplicationResponseSchema,
  CreateApplicationSchema,
  ListApplicationsQuerySchema,
} from './application/application.types';
import {
  markMissionMessagesRead,
  watchMissionMessageChanges,
} from './collaboration/collaboration.realtime.service';
import {
  listMissionMessages,
  postMissionMessage,
  rateMission,
} from './collaboration/collaboration.service';
import {
  CreateMessageSchema,
  CreateRatingSchema,
  ListMessagesQuerySchema,
  MessageListResponseSchema,
  MessageReadResponseSchema,
  MessageResponseSchema,
  ReviewResponseSchema,
} from './collaboration/collaboration.types';
import {
  cancelMission,
  createMission,
  getMission,
  listMyMissions,
  listPublicMissions,
  selectMissionExecutor,
  switchMissionToPrivate,
} from './missions.service';
import {
  CreateMissionSchema,
  ListMissionsQuerySchema,
  ListPublicMissionsQuerySchema,
  MissionListResponseSchema,
  MissionResponseSchema,
  PublicMissionListResponseSchema,
  SelectExecutorSchema,
  SwitchToPrivateSchema,
} from './missions.types';

export const missionsModule = new Elysia({
  prefix: '/missions',
  name: 'missions',
})
  .use(authorize)
  .use(securityPlugin)
  .use(providersPlugin())
  .post(
    '/',
    {
      role: UserRole.NUTRITIONIST,
      body: CreateMissionSchema,
      response: { 201: MissionResponseSchema },
    },
    async ({ user, body, requestId, ip, userAgent, clock, set }) => {
      set.status = 201;

      return createMission(
        body,
        user.id,
        { requestId, ipAddress: ip, userAgent },
        { clock },
      );
    },
  )
  .get(
    '/',
    {
      role: UserRole.NUTRITIONIST,
      query: ListMissionsQuerySchema,
      response: { 200: MissionListResponseSchema },
    },
    ({ query, user }) => listMyMissions(query, user.id),
  )
  .get(
    '/public',
    {
      role: UserRole.NUTRITIONIST,
      query: ListPublicMissionsQuerySchema,
      response: { 200: PublicMissionListResponseSchema },
    },
    ({ query, user, clock }) => listPublicMissions(query, user.id, { clock }),
  )
  .get(
    '/:id',
    {
      role: UserRole.NUTRITIONIST,
      response: { 200: MissionResponseSchema },
    },
    ({ params, user }) => getMission(params.id, user.id),
  )
  .post(
    '/:id/select',
    {
      role: UserRole.NUTRITIONIST,
      body: SelectExecutorSchema,
      response: { 200: MissionResponseSchema },
    },
    ({ params, body, user, requestId, ip, userAgent, clock }) =>
      selectMissionExecutor(
        params.id,
        body,
        user.id,
        { requestId, ipAddress: ip, userAgent },
        { clock },
      ),
  )
  .post(
    '/:id/switch-to-private',
    {
      role: UserRole.NUTRITIONIST,
      body: SwitchToPrivateSchema,
      response: { 200: MissionResponseSchema },
    },
    ({ params, body, user, requestId, ip, userAgent, clock }) =>
      switchMissionToPrivate(
        params.id,
        body,
        user.id,
        { requestId, ipAddress: ip, userAgent },
        { clock },
      ),
  )
  .post(
    '/:id/cancel',
    {
      role: UserRole.NUTRITIONIST,
      response: { 200: MissionResponseSchema },
    },
    ({ params, user, requestId, ip, userAgent, clock }) =>
      cancelMission(
        params.id,
        user.id,
        {
          requestId,
          ipAddress: ip,
          userAgent,
        },
        { clock },
      ),
  )
  .post(
    '/:id/applications',
    {
      role: UserRole.NUTRITIONIST,
      body: CreateApplicationSchema,
      response: { 201: ApplicationResponseSchema },
    },
    async ({ params, user, body, requestId, ip, userAgent, clock, set }) => {
      set.status = 201;

      return applyToMission(
        params.id,
        body,
        user.id,
        { requestId, ipAddress: ip, userAgent },
        { clock },
      );
    },
  )
  .get(
    '/:id/applications',
    {
      role: UserRole.NUTRITIONIST,
      query: ListApplicationsQuerySchema,
      response: { 200: ApplicationListResponseSchema },
    },
    ({ params, query, user }) => listApplications(params.id, query, user.id),
  )
  .delete(
    '/:id/applications/:applicationId',
    {
      role: UserRole.NUTRITIONIST,
      response: { 200: ApplicationResponseSchema },
    },
    ({ params, user, requestId, ip, userAgent, clock }) =>
      withdrawApplication(
        params.id,
        params.applicationId,
        user.id,
        { requestId, ipAddress: ip, userAgent },
        { clock },
      ),
  )
  .post(
    '/:id/messages/read',
    {
      role: UserRole.NUTRITIONIST,
      response: { 200: MessageReadResponseSchema },
    },
    ({ params, user, clock }) =>
      markMissionMessagesRead(params.id, user.id, clock),
  )
  .get(
    '/:id/messages/events',
    {
      role: UserRole.NUTRITIONIST,
    },
    async ({ params, request, session, set, user }) => {
      set.headers['cache-control'] = 'no-cache, no-transform';
      set.headers['x-accel-buffering'] = 'no';

      const messageEvents = await watchMissionMessageChanges(
        params.id,
        user.id,
        request.signal,
        session.expiresAt.getTime(),
        request.headers.get('last-event-id') ?? undefined,
      );

      return (async function* () {
        for await (const event of messageEvents) {
          if (event.type === 'heartbeat') {
            yield sse({ event: event.type, data: '' });
          } else {
            yield sse({
              id: event.id,
              event: event.type,
              data: event.data,
            });
          }
        }
      })();
    },
  )
  .post(
    '/:id/messages',
    {
      role: UserRole.NUTRITIONIST,
      body: CreateMessageSchema,
      response: { 201: MessageResponseSchema },
    },
    async ({ params, body, user, requestId, ip, userAgent, set }) => {
      set.status = 201;

      return postMissionMessage(params.id, body, user.id, {
        requestId,
        ipAddress: ip,
        userAgent,
      });
    },
  )
  .get(
    '/:id/messages',
    {
      role: UserRole.NUTRITIONIST,
      query: ListMessagesQuerySchema,
      response: { 200: MessageListResponseSchema },
    },
    ({ params, query, user }) => listMissionMessages(params.id, query, user.id),
  )
  .post(
    '/:id/rating',
    {
      role: UserRole.NUTRITIONIST,
      body: CreateRatingSchema,
      response: { 201: ReviewResponseSchema },
    },
    async ({ params, body, user, requestId, ip, userAgent, set }) => {
      set.status = 201;

      return rateMission(params.id, body, user.id, {
        requestId,
        ipAddress: ip,
        userAgent,
      });
    },
  );
