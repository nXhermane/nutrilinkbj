import { UserRole } from '@nutrilink/database';
import { Elysia } from 'elysia';

import { authorize } from '../../middleware/authorize';
import { providersPlugin } from '../../plugins/providers.plugin';
import { securityPlugin } from '../../plugins/security.plugin';
import {
  activatePharmacyProfile,
  approvePharmacyProfile,
  listNutritionistProfiles,
  listPharmacies,
  revokePharmacyProfile,
  suspendPharmacyProfile,
  verifyNutritionistProfile,
} from './profiles.admin.service';
import {
  AdminProfileTargetParamsSchema,
  ListNutritionistProfilesQuerySchema,
  ListNutritionistProfilesResponseSchema,
  ListPharmaciesQuerySchema,
  ListPharmaciesResponseSchema,
} from './profiles.admin.types';
import {
  NutritionistProfileResponseSchema,
  PharmacyResponseSchema,
} from './profiles.types';

export const adminProfilesModule = new Elysia({
  prefix: '/admin',
  name: 'profiles-admin',
})
  .use(authorize)
  .use(securityPlugin)
  .use(providersPlugin())
  .post(
    '/profiles/nutritionists/:id/verify',
    {
      role: UserRole.ADMIN,
      params: AdminProfileTargetParamsSchema,
      response: { 200: NutritionistProfileResponseSchema },
    },
    ({ params, user, requestId, ip, userAgent, clock }) =>
      verifyNutritionistProfile(
        params.id,
        { id: user.id, name: user.name ?? null },
        { requestId, ipAddress: ip, userAgent },
        { clock },
      ),
  )
  .post(
    '/profiles/pharmacies/:id/approve',
    {
      role: UserRole.ADMIN,
      params: AdminProfileTargetParamsSchema,
      response: { 200: PharmacyResponseSchema },
    },
    ({ params, user, requestId, ip, userAgent, clock }) =>
      approvePharmacyProfile(
        params.id,
        { id: user.id, name: user.name ?? null },
        { requestId, ipAddress: ip, userAgent },
        { clock },
      ),
  )
  .post(
    '/profiles/pharmacies/:id/activate',
    {
      role: UserRole.ADMIN,
      params: AdminProfileTargetParamsSchema,
      response: { 200: PharmacyResponseSchema },
    },
    ({ params, user, requestId, ip, userAgent }) =>
      activatePharmacyProfile(
        params.id,
        { id: user.id, name: user.name ?? null },
        { requestId, ipAddress: ip, userAgent },
      ),
  )
  .post(
    '/profiles/pharmacies/:id/suspend',
    {
      role: UserRole.ADMIN,
      params: AdminProfileTargetParamsSchema,
      response: { 200: PharmacyResponseSchema },
    },
    ({ params, user, requestId, ip, userAgent }) =>
      suspendPharmacyProfile(
        params.id,
        { id: user.id, name: user.name ?? null },
        { requestId, ipAddress: ip, userAgent },
      ),
  )
  .post(
    '/profiles/pharmacies/:id/revoke',
    {
      role: UserRole.ADMIN,
      params: AdminProfileTargetParamsSchema,
      response: { 200: PharmacyResponseSchema },
    },
    ({ params, user, requestId, ip, userAgent }) =>
      revokePharmacyProfile(
        params.id,
        { id: user.id, name: user.name ?? null },
        { requestId, ipAddress: ip, userAgent },
      ),
  )
  .get(
    '/profiles/nutritionists',
    {
      role: UserRole.ADMIN,
      query: ListNutritionistProfilesQuerySchema,
      response: { 200: ListNutritionistProfilesResponseSchema },
    },
    ({ query }) => listNutritionistProfiles(query),
  )
  .get(
    '/profiles/pharmacies',
    {
      role: UserRole.ADMIN,
      query: ListPharmaciesQuerySchema,
      response: { 200: ListPharmaciesResponseSchema },
    },
    ({ query }) => listPharmacies(query),
  );
