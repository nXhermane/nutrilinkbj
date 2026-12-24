import { UserRole } from '@nutrilink/database';
import { Elysia } from 'elysia';

import { authorize } from '../../middleware/authorize';
import { providersPlugin } from '../../plugins/providers.plugin';
import { securityPlugin } from '../../plugins/security.plugin';
import {
  archivePatient,
  createPatient,
  listPatients,
  updatePatient,
  getPatient,
} from './patients.service';
import {
  CreatePatientSchema,
  ListPatientsQuerySchema,
  PatientListResponseSchema,
  PatientResponseSchema,
  UpdatePatientSchema,
} from './patients.types';

export const patientsModule = new Elysia({
  prefix: '/patients',
  name: 'patients',
})
  .use(authorize)
  .use(securityPlugin)
  .use(providersPlugin())
  .post(
    '/',
    {
      role: UserRole.NUTRITIONIST,
      body: CreatePatientSchema,
      response: { 201: PatientResponseSchema },
    },
    async ({ user, body, requestId, ip, userAgent, clock, set }) => {
      set.status = 201;

      return createPatient(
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
      query: ListPatientsQuerySchema,
      response: { 200: PatientListResponseSchema },
    },
    ({ query, user }) => listPatients(query, user.id),
  )
  .get(
    '/:id',
    {
      role: UserRole.NUTRITIONIST,
      response: { 200: PatientResponseSchema },
    },
    ({ params, user }) => getPatient(params.id, user.id),
  )
  .patch(
    '/:id',
    {
      role: UserRole.NUTRITIONIST,
      body: UpdatePatientSchema,
      response: { 200: PatientResponseSchema },
    },
    async ({ user, params, body, requestId, ip, userAgent, clock }) =>
      updatePatient(
        params.id,
        body,
        user.id,
        { requestId, ipAddress: ip, userAgent },
        { clock },
      ),
  )
  .post(
    '/:id/archive',
    {
      role: UserRole.NUTRITIONIST,
      response: { 200: PatientResponseSchema },
    },
    ({ params, user, requestId, ip, userAgent }) =>
      archivePatient(params.id, user.id, {
        requestId,
        ipAddress: ip,
        userAgent,
      }),
  );
