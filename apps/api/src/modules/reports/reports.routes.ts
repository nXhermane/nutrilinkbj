import { UserRole } from '@nutrilink/database';
import { Elysia } from 'elysia';

import { authorize } from '../../middleware/authorize';
import { providersPlugin } from '../../plugins/providers.plugin';
import { securityPlugin } from '../../plugins/security.plugin';
import { buildContentDispositionHeader } from '../../providers/storage/storage-key';
import {
  attachReport,
  createReport,
  deleteAttachment,
  getAttachmentDocumentStream,
  getFullReport,
  getReportBrief,
  listMyReports,
  submitReport,
  updateReport,
  uploadAttachment,
} from './reports.service';
import {
  AttachReportSchema,
  ListReportsQuerySchema,
  ReportAttachmentResponseSchema,
  ReportBriefResponseSchema,
  ReportDraftSchema,
  ReportListResponseSchema,
  ReportResponseSchema,
  UploadAttachmentSchema,
} from './reports.types';

export const reportsModule = new Elysia({
  prefix: '/reports',
  name: 'reports',
})
  .use(authorize)
  .use(securityPlugin)
  .use(providersPlugin())
  .post(
    '/',
    {
      role: UserRole.NUTRITIONIST,
      body: ReportDraftSchema,
      response: { 201: ReportResponseSchema },
    },
    async ({ user, body, requestId, ip, userAgent, set }) => {
      set.status = 201;

      return createReport(body, user.id, {
        requestId,
        ipAddress: ip,
        userAgent,
      });
    },
  )
  .get(
    '/',
    {
      role: UserRole.NUTRITIONIST,
      query: ListReportsQuerySchema,
      response: { 200: ReportListResponseSchema },
    },
    ({ query, user }) => listMyReports(query, user.id),
  )
  .get(
    '/mission/:missionId',
    {
      role: UserRole.NUTRITIONIST,
      response: { 200: ReportBriefResponseSchema },
    },
    ({ params, user }) => getReportBrief(params.missionId, user.id),
  )
  .get(
    '/:id',
    {
      role: UserRole.NUTRITIONIST,
      response: { 200: ReportResponseSchema },
    },
    ({ params, user }) => getFullReport(params.id, user.id),
  )
  .put(
    '/:id',
    {
      role: UserRole.NUTRITIONIST,
      body: ReportDraftSchema,
      response: { 200: ReportResponseSchema },
    },
    ({ params, body, user, requestId, ip, userAgent }) =>
      updateReport(params.id, body, user.id, {
        requestId,
        ipAddress: ip,
        userAgent,
      }),
  )
  .post(
    '/:id/submit',
    {
      role: UserRole.NUTRITIONIST,
      response: { 200: ReportResponseSchema },
    },
    ({ params, user, requestId, ip, userAgent }) =>
      submitReport(params.id, user.id, {
        requestId,
        ipAddress: ip,
        userAgent,
      }),
  )
  .post(
    '/:id/attach',
    {
      role: UserRole.NUTRITIONIST,
      body: AttachReportSchema,
      response: { 200: ReportResponseSchema },
    },
    ({ params, body, user, requestId, ip, userAgent, clock }) =>
      attachReport(
        params.id,
        body,
        user.id,
        { requestId, ipAddress: ip, userAgent },
        { clock },
      ),
  )
  .post(
    '/:id/attachments',
    {
      role: UserRole.NUTRITIONIST,
      body: UploadAttachmentSchema,
      response: { 201: ReportAttachmentResponseSchema },
    },
    async ({ params, body, user, requestId, ip, userAgent, storage, set }) => {
      set.status = 201;
      return uploadAttachment(
        params.id,
        {
          file: body.file,
          isAnonymized:
            body.isAnonymized === true || body.isAnonymized === 'true',
        },
        user.id,
        { requestId, ipAddress: ip, userAgent },
        { storage },
      );
    },
  )
  .delete(
    '/:id/attachments/:attachmentId',
    {
      role: UserRole.NUTRITIONIST,
    },
    async ({ params, user, requestId, ip, userAgent, storage, set }) => {
      await deleteAttachment(
        params.id,
        params.attachmentId,
        user.id,
        {
          requestId,
          ipAddress: ip,
          userAgent,
        },
        { storage },
      );
      set.status = 204;
      return;
    },
  )
  .get(
    '/:id/attachments/:attachmentId/document',
    {
      role: UserRole.NUTRITIONIST,
    },
    async ({ params, user, storage }) => {
      const doc = await getAttachmentDocumentStream(
        params.id,
        params.attachmentId,
        user.id,
        { storage },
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
  );
