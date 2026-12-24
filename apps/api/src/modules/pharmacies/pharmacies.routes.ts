import { UserRole } from '@nutrilink/database/enums';
import { Elysia } from 'elysia';

import { authorize } from '../../middleware/authorize';
import { providersPlugin } from '../../plugins/providers.plugin';
import { securityPlugin } from '../../plugins/security.plugin';
import { buildContentDispositionHeader } from '../../providers/storage/storage-key';
import {
  PaymentResponseSchema,
  RecordPaymentSchema,
} from '../billing/billing.types';
import {
  confirmPickup,
  getPharmacyHistory,
  getPharmacyMetrics,
  getPharmacyPayments,
  getWithdrawalPrintDocumentStream,
  payWithdrawal,
  printWithdrawal,
  reprintWithdrawal,
  searchWithdrawal,
} from './pharmacies.service';
import {
  ConfirmPickupResponseSchema,
  PharmacyHistoryQuerySchema,
  PharmacyHistoryResponseSchema,
  PharmacyMetricsResponseSchema,
  PharmacyPaymentsQuerySchema,
  PharmacyPaymentsResponseSchema,
  PrintWithdrawalResponseSchema,
  SearchWithdrawalSchema,
  WithdrawalSearchResultSchema,
} from './pharmacies.types';

export const pharmacyModule = new Elysia({
  prefix: '/pharmacy',
  name: 'pharmacy',
})
  .use(authorize)
  .use(securityPlugin)
  .use(providersPlugin())
  .post(
    '/withdrawals/search',
    {
      role: UserRole.PHARMACY,
      body: SearchWithdrawalSchema,
      response: { 200: WithdrawalSearchResultSchema },
    },
    ({ user, body, requestId, ip, userAgent, clock, storage }) =>
      searchWithdrawal(
        user.id,
        body,
        { requestId, ipAddress: ip, userAgent },
        { clock, storage },
      ),
  )
  .post(
    '/withdrawals/:missionId/payment',
    {
      role: UserRole.PHARMACY,
      body: RecordPaymentSchema,
      response: { 200: PaymentResponseSchema },
    },
    ({ params, user, body, requestId, ip, userAgent, clock, storage }) =>
      payWithdrawal(
        params.missionId,
        user.id,
        body,
        { requestId, ipAddress: ip, userAgent },
        { clock, storage },
      ),
  )
  .post(
    '/withdrawals/:missionId/print',
    {
      role: UserRole.PHARMACY,
      response: { 200: PrintWithdrawalResponseSchema },
    },
    ({ params, user, requestId, ip, userAgent, clock, storage }) =>
      printWithdrawal(
        params.missionId,
        user.id,
        { requestId, ipAddress: ip, userAgent },
        { clock, storage },
      ),
  )
  .post(
    '/withdrawals/:missionId/pickup',
    {
      role: UserRole.PHARMACY,
      response: { 200: ConfirmPickupResponseSchema },
    },
    ({ params, user, requestId, ip, userAgent, clock, storage }) =>
      confirmPickup(
        params.missionId,
        user.id,
        { requestId, ipAddress: ip, userAgent },
        { clock, storage },
      ),
  )
  .post(
    '/withdrawals/:missionId/reprint',
    {
      role: UserRole.PHARMACY,
      body: RecordPaymentSchema,
      response: { 200: PrintWithdrawalResponseSchema },
    },
    ({ params, user, body, requestId, ip, userAgent, clock, storage }) =>
      reprintWithdrawal(
        params.missionId,
        user.id,
        body,
        { requestId, ipAddress: ip, userAgent },
        { clock, storage },
      ),
  )
  .get(
    '/withdrawals/:missionId/prints/:printLogId/document',
    {
      role: UserRole.PHARMACY,
    },
    async ({ params, user, clock, storage }) => {
      const doc = await getWithdrawalPrintDocumentStream(
        params.missionId,
        params.printLogId,
        user.id,
        { clock, storage },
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
  .get(
    '/history',
    {
      role: UserRole.PHARMACY,
      query: PharmacyHistoryQuerySchema,
      response: { 200: PharmacyHistoryResponseSchema },
    },
    ({ user, query }) => getPharmacyHistory(user.id, query),
  )
  .get(
    '/payments',
    {
      role: UserRole.PHARMACY,
      query: PharmacyPaymentsQuerySchema,
      response: { 200: PharmacyPaymentsResponseSchema },
    },
    ({ user, query }) => getPharmacyPayments(user.id, query),
  )
  .get(
    '/metrics',
    {
      role: UserRole.PHARMACY,
      response: { 200: PharmacyMetricsResponseSchema },
    },
    ({ user }) => getPharmacyMetrics(user.id),
  );
