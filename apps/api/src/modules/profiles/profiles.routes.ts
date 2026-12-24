import { UserRole } from '@nutrilink/database';
import { Elysia } from 'elysia';

import { authorize } from '../../middleware/authorize';
import { providersPlugin } from '../../plugins/providers.plugin';
import { securityPlugin } from '../../plugins/security.plugin';
import {
  completeNutritionistProfile,
  completePharmacyProfile,
  getMyProfile,
  getProfileImage,
  updateNutritionistProfile,
  updatePharmacyProfile,
  uploadProfileImage,
} from './profiles.service';
import {
  CompleteNutritionistProfileSchema,
  CompletePharmacyProfileSchema,
  ProfileImageParamsSchema,
  ProfileImageResponseSchema,
  ProfileMeResponseSchema,
  UpdateNutritionistProfileSchema,
  UpdatePharmacyProfileSchema,
  UploadProfileImageSchema,
} from './profiles.types';

const PROFILE_IMAGE_ROLES: UserRole[] = [
  UserRole.NUTRITIONIST,
  UserRole.PHARMACY,
  UserRole.ADMIN,
];

export const profilesModule = new Elysia({
  prefix: '/profiles',
  name: 'profiles',
})
  .use(authorize)
  .use(securityPlugin)
  .use(providersPlugin())
  .get(
    '/me',
    {
      auth: true,
      response: { 200: ProfileMeResponseSchema },
    },
    ({ user }) => getMyProfile(user.id),
  )
  .post(
    '/nutritionist/complete',
    {
      auth: true,
      role: UserRole.NUTRITIONIST,
      body: CompleteNutritionistProfileSchema,
    },
    ({ user, body, requestId, ip, userAgent }) =>
      completeNutritionistProfile(user.id, body, {
        requestId,
        ipAddress: ip,
        userAgent,
      }),
  )
  .post(
    '/pharmacy/complete',
    {
      auth: true,
      role: UserRole.PHARMACY,
      body: CompletePharmacyProfileSchema,
    },
    ({ user, body, requestId, ip, userAgent }) =>
      completePharmacyProfile(user.id, body, {
        requestId,
        ipAddress: ip,
        userAgent,
      }),
  )
  .patch(
    '/nutritionist',
    {
      auth: true,
      role: UserRole.NUTRITIONIST,
      body: UpdateNutritionistProfileSchema,
    },
    ({ user, body, requestId, ip, userAgent }) =>
      updateNutritionistProfile(user.id, body, {
        requestId,
        ipAddress: ip,
        userAgent,
      }),
  )
  .patch(
    '/pharmacy',
    {
      auth: true,
      role: UserRole.PHARMACY,
      body: UpdatePharmacyProfileSchema,
    },
    ({ user, body, requestId, ip, userAgent }) =>
      updatePharmacyProfile(user.id, body, {
        requestId,
        ipAddress: ip,
        userAgent,
      }),
  )
  .post(
    '/image',
    {
      auth: true,
      role: PROFILE_IMAGE_ROLES,
      body: UploadProfileImageSchema,
      response: { 200: ProfileImageResponseSchema },
    },
    ({ user, body, requestId, ip, userAgent, storage }) =>
      uploadProfileImage(
        user.id,
        body.file,
        { requestId, ipAddress: ip, userAgent },
        { storage },
      ),
  )
  .get(
    '/:userId/image/:imageToken',
    {
      auth: true,
      role: PROFILE_IMAGE_ROLES,
      params: ProfileImageParamsSchema,
    },
    async ({ params, storage }) => {
      const image = await getProfileImage(params.userId, params.imageToken, {
        storage,
      });

      const headers: Record<string, string> = {
        'Content-Type': image.contentType,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=31536000, immutable',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        Vary: 'Cookie',
      };
      if (image.sizeBytes > 0) {
        headers['Content-Length'] = String(image.sizeBytes);
      }

      return new Response(image.stream, { status: 200, headers });
    },
  );
