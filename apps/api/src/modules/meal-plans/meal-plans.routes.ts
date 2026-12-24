import { UserRole } from '@nutrilink/database/enums';
import { Elysia } from 'elysia';

import { env } from '../../lib/env';
import { authorize } from '../../middleware/authorize';
import { providersPlugin } from '../../plugins/providers.plugin';
import { createRateLimit } from '../../plugins/rate-limit.plugin';
import { securityPlugin } from '../../plugins/security.plugin';
import { buildContentDispositionHeader } from '../../providers/storage/storage-key';
import {
  getMealPlanById,
  getMealPlanByMission,
  getMealPlanDocumentStream,
  listMealPlans,
  rejectMealPlan,
  revokeMealPlan,
  uploadMealPlan,
  validateMealPlan,
  verifyPublicPlan,
} from './meal-plans.service';
import {
  ListMealPlansQuerySchema,
  ListMealPlansResponseSchema,
  MealPlanDocumentQuerySchema,
  MealPlanResponseSchema,
  PublicPlanVerificationResponseSchema,
  RejectMealPlanSchema,
  RevokeMealPlanSchema,
  UploadMealPlanSchema,
} from './meal-plans.types';

export const mealPlansModule = new Elysia({
  prefix: '/meal-plans',
  name: 'meal-plans',
})
  .use(authorize)
  .use(securityPlugin)
  .use(providersPlugin())
  .post(
    '/missions/:missionId/upload',
    {
      role: UserRole.NUTRITIONIST,
      body: UploadMealPlanSchema,
      response: { 201: MealPlanResponseSchema },
    },
    async ({
      params,
      body,
      user,
      requestId,
      ip,
      userAgent,
      clock,
      storage,
      set,
    }) => {
      set.status = 201;
      return uploadMealPlan(
        params.missionId,
        body.file,
        user.id,
        { requestId, ipAddress: ip, userAgent },
        { clock, storage },
      );
    },
  )
  .get(
    '/missions/:missionId',
    {
      role: UserRole.NUTRITIONIST,
      response: { 200: MealPlanResponseSchema },
    },
    ({ params, user }) => getMealPlanByMission(params.missionId, user.id),
  )
  .get(
    '/',
    {
      role: UserRole.NUTRITIONIST,
      response: { 200: ListMealPlansResponseSchema },
      query: ListMealPlansQuerySchema,
    },
    ({ query, user }) => listMealPlans(query, user.id),
  )
  .get(
    '/:id',
    {
      role: UserRole.NUTRITIONIST,
      response: { 200: MealPlanResponseSchema },
    },
    ({ params, user }) => getMealPlanById(params.id, user.id),
  )
  .get(
    '/:id/document',
    {
      role: [UserRole.NUTRITIONIST, UserRole.ADMIN],
      query: MealPlanDocumentQuerySchema,
    },
    async ({
      params,
      query,
      user,
      requestId,
      ip,
      userAgent,
      clock,
      storage,
    }) => {
      const doc = await getMealPlanDocumentStream(
        params.id,
        { userId: user.id, role: user.role as UserRole },
        { requestId, ipAddress: ip, userAgent },
        { clock, storage },
        query.version ? Number(query.version) : undefined,
      );

      const headers: Record<string, string> = {
        'Content-Type': doc.contentType,
        'Content-Disposition': buildContentDispositionHeader(doc.filename),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      };

      if (doc.sizeBytes > 0) {
        headers['Content-Length'] = String(doc.sizeBytes);
      }

      return new Response(doc.stream, { status: 200, headers });
    },
  )
  .post(
    '/:id/validate',
    {
      role: UserRole.NUTRITIONIST,
      response: { 200: MealPlanResponseSchema },
    },
    ({ params, user, requestId, ip, userAgent, clock, storage }) =>
      validateMealPlan(
        params.id,
        user.id,
        { requestId, ipAddress: ip, userAgent },
        { clock, storage },
      ),
  )
  .post(
    '/:id/reject',
    {
      role: UserRole.NUTRITIONIST,
      body: RejectMealPlanSchema,
      response: { 200: MealPlanResponseSchema },
    },
    ({ params, body, user, requestId, ip, userAgent }) =>
      rejectMealPlan(params.id, body, user.id, {
        requestId,
        ipAddress: ip,
        userAgent,
      }),
  )
  .post(
    '/:id/revoke',
    {
      role: UserRole.ADMIN,
      body: RevokeMealPlanSchema,
      response: { 200: MealPlanResponseSchema },
    },
    ({ params, body, user, requestId, ip, userAgent }) =>
      revokeMealPlan(
        params.id,
        body,
        { id: user.id, role: user.role as UserRole },
        { requestId, ipAddress: ip, userAgent },
      ),
  );

/**
 * Route publique de vérification d'authenticité (hors auth)
 */
const publicVerificationBase = new Elysia({
  prefix: '/public',
  name: 'public-verification',
});

if (env.NODE_ENV === 'production') {
  publicVerificationBase.use(createRateLimit({ max: 30, duration: 60_000 }));
}

export const mealPlansPublicRoutes = publicVerificationBase.get(
  '/verification/:token',
  {
    response: { 200: PublicPlanVerificationResponseSchema },
  },
  ({ params }) => verifyPublicPlan(params.token),
);
