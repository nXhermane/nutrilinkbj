import {
  type ConsultationReportRow,
  type ReportAttachmentRow,
  ReportStatus,
  type ReportStatus as ReportStatusType,
} from '@nutrilink/database';
import { fileTypeFromBuffer } from 'file-type';

import { QUERIES_LIMIT_DEFAULT } from '../../lib/constants';
import { db } from '../../lib/db';
import {
  ConflictError,
  ExternalServiceError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../lib/errors';
import { logger } from '../../lib/logger';
import { sanitizeDownloadFilename } from '../../providers/storage/storage-key';
import type { FileStore } from '../../providers/storage/storage.interface';
import { clockInstant } from '../../utils/clock-instant';
import { computeBmi } from '../../utils/compute-bmi';
import { decodeCursor, encodeCursor } from '../../utils/cursor';
import {
  applyReportToMission,
  getReportIdAsExecutor,
} from '../missions/missions.service';
import {
  requireEligiblePatientForPrescribing,
  requireReferringPractitioner,
} from '../patients/patients.internal';
import { requireNutritionistProfile } from '../profiles/profiles.guards';
import {
  REPORT_AUDIT_ACTIONS,
  REPORT_RESOURCES_TYPE,
  logAudit,
} from './reports.audit';
import {
  toReportAttachmentResponse,
  toReportBriefResponse,
  toReportResponse,
} from './reports.mappers';
import {
  canAttachReportToMission,
  canEditReport,
  canModifyReportAttachments,
  canSubmitReport,
  isReportOwner,
} from './reports.policies';
import type {
  AttachReportInput,
  ListReportsQuery,
  ReportAttachmentResponse,
  ReportBriefResponse,
  ReportDraftInput,
  ReportListResponse,
  ReportResponse,
  ReportsAuditContext,
  ReportsDependencies,
} from './reports.types';
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  REPORT_ATTACHMENT_FILENAME_MAX_LENGTH,
  REPORT_ATTACHMENT_MAX_SIZE_BYTES,
} from './reports.types';

function draftValues(input: ReportDraftInput) {
  return {
    patientId: input.patientId,
    patientAge: input.patientAge,
    patientGender: input.patientGender,
    weightKg: input.weightKg.toFixed(2),
    heightCm: input.heightCm,
    bmi: computeBmi(input.weightKg, input.heightCm).toFixed(2),
    allergiesIntolerances: input.allergiesIntolerances ?? [],
    associatedPathologies: input.associatedPathologies ?? [],
    dietaryBudgetTier: input.dietaryBudgetTier,
    culturalRestrictions: input.culturalRestrictions ?? null,
    therapeuticObjectives: input.therapeuticObjectives,
    clinicalObservations: input.clinicalObservations,
    previousPlanIds: input.previousPlanIds ?? [],
  };
}

async function requireOwnedReport(
  reportId: string,
  actorProfileId: string,
): Promise<ConsultationReportRow> {
  const row = await db.orm.public.ConsultationReport.where({
    id: reportId,
  }).first();
  if (!row || !isReportOwner(row, actorProfileId)) {
    throw new NotFoundError('Compte rendu');
  }
  return row as ConsultationReportRow;
}

async function loadAttachments(
  reportId: string,
): Promise<ReportAttachmentRow[]> {
  const rows = await db.orm.public.ReportAttachment.where({
    reportId,
  })
    .orderBy([(a) => a.createdAt.asc()])
    .all();
  return rows as ReportAttachmentRow[];
}

export async function createReport(
  input: ReportDraftInput,
  userId: string,
  auditContext: ReportsAuditContext,
): Promise<ReportResponse> {
  const profile = await requireNutritionistProfile(userId);

  await requireEligiblePatientForPrescribing(input.patientId, profile.id);

  const created = await db.transaction(async (tx) => {
    const row = await tx.orm.public.ConsultationReport.create({
      ...draftValues(input),
      prescriberId: profile.id,
      status: ReportStatus.DRAFT,
    });

    await logAudit(
      {
        action: REPORT_AUDIT_ACTIONS.CREATED,
        resource: {
          type: REPORT_RESOURCES_TYPE.CONSULTATION_REPORT,
          id: row.id,
        },
        metadata: {
          patientId: row.patientId,
          status: row.status,
          bmi: row.bmi,
        },
      },
      {
        userId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );

    return row;
  });

  return toReportResponse(created as ConsultationReportRow, []);
}

export async function updateReport(
  reportId: string,
  input: ReportDraftInput,
  userId: string,
  auditContext: ReportsAuditContext,
): Promise<ReportResponse> {
  const profile = await requireNutritionistProfile(userId);
  const existing = await requireOwnedReport(reportId, profile.id);

  if (!canEditReport(existing)) {
    throw new ConflictError(
      'Seul un brouillon est modifiable — le compte rendu a déjà été soumis',
    );
  }
  await requireEligiblePatientForPrescribing(input.patientId, profile.id);

  const updated = await db.transaction(async (tx) => {
    const row = await tx.orm.public.ConsultationReport.where({
      id: reportId,
      status: ReportStatus.DRAFT,
    }).update(draftValues(input));
    if (!row) {
      throw new ConflictError(
        'Seul un brouillon est modifiable — le compte rendu a déjà été soumis',
      );
    }

    await logAudit(
      {
        action: REPORT_AUDIT_ACTIONS.UPDATED,
        resource: {
          type: REPORT_RESOURCES_TYPE.CONSULTATION_REPORT,
          id: reportId,
        },
        metadata: { patientId: row.patientId },
      },
      {
        userId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );

    return row;
  });

  const attachments = await loadAttachments(reportId);
  return toReportResponse(updated as ConsultationReportRow, attachments);
}

export async function submitReport(
  reportId: string,
  userId: string,
  auditContext: ReportsAuditContext,
): Promise<ReportResponse> {
  const profile = await requireNutritionistProfile(userId);
  const existing = await requireOwnedReport(reportId, profile.id);

  if (!canSubmitReport(existing)) {
    throw new ConflictError('Compte rendu déjà soumis');
  }

  const submitted = await db.transaction(async (tx) => {
    const row = await tx.orm.public.ConsultationReport.where({
      id: reportId,
      status: ReportStatus.DRAFT,
    }).update({ status: ReportStatus.SUBMITTED });
    if (!row) {
      throw new ConflictError('Compte rendu déjà soumis');
    }

    await logAudit(
      {
        action: REPORT_AUDIT_ACTIONS.SUBMITTED,
        resource: {
          type: REPORT_RESOURCES_TYPE.CONSULTATION_REPORT,
          id: reportId,
        },
        metadata: { patientId: row.patientId },
      },
      {
        userId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );

    return row;
  });

  const attachments = await loadAttachments(reportId);
  return toReportResponse(submitted as ConsultationReportRow, attachments);
}

export async function attachReport(
  reportId: string,
  input: AttachReportInput,
  userId: string,
  auditContext: ReportsAuditContext,
  deps: Pick<ReportsDependencies, 'clock'>,
): Promise<ReportResponse> {
  const profile = await requireNutritionistProfile(userId);
  const existing = await requireOwnedReport(reportId, profile.id);

  if (!canAttachReportToMission(existing)) {
    throw new ConflictError(
      existing.status === ReportStatus.DRAFT
        ? 'Soumettez le compte rendu avant de l’attacher à une mission'
        : 'Compte rendu déjà attaché à une mission',
    );
  }

  const previousStatus = existing.status as ReportStatusType;
  const lockedAt = clockInstant(deps.clock);

  const locked = await db.transaction(async (tx) => {
    const row = await tx.orm.public.ConsultationReport.where({
      id: reportId,
      status: ReportStatus.SUBMITTED,
    }).update({ status: ReportStatus.LOCKED, lockedAt });
    if (!row) {
      throw new ConflictError('Compte rendu déjà attaché à une mission');
    }

    await applyReportToMission(
      tx,
      input.missionId,
      reportId,
      profile.id,
      existing.patientId,
    );

    await logAudit(
      {
        action: REPORT_AUDIT_ACTIONS.ATTACHED,
        resource: {
          type: REPORT_RESOURCES_TYPE.CONSULTATION_REPORT,
          id: reportId,
        },
        metadata: {
          patientId: row.patientId,
          missionId: input.missionId,
          previousStatus,
        },
      },
      {
        userId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );

    return row;
  });

  const attachments = await loadAttachments(reportId);
  return toReportResponse(locked as ConsultationReportRow, attachments);
}

export async function getFullReport(
  reportId: string,
  userId: string,
): Promise<ReportResponse> {
  const profile = await requireNutritionistProfile(userId);
  const report = await requireOwnedReport(reportId, profile.id);
  const attachments = await loadAttachments(reportId);
  return toReportResponse(report, attachments);
}

export async function getReportBrief(
  missionId: string,
  userId: string,
): Promise<ReportBriefResponse> {
  const profile = await requireNutritionistProfile(userId);
  const reportId = await getReportIdAsExecutor(missionId, profile.id);

  const row = await db.orm.public.ConsultationReport.where({
    id: reportId,
  })
    .include('attachments', (attachment) =>
      attachment.orderBy([(a) => a.createdAt.asc()]),
    )
    .first();
  if (!row) {
    throw new NotFoundError('Compte rendu');
  }

  return toReportBriefResponse(
    row as ConsultationReportRow,
    (row.attachments as ReportAttachmentRow[]) ?? [],
  );
}

export async function listMyReports(
  query: ListReportsQuery,
  userId: string,
): Promise<ReportListResponse> {
  const profile = await requireNutritionistProfile(userId);
  const limit = query.limit ?? QUERIES_LIMIT_DEFAULT;
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;

  let searchQuery = db.orm.public.ConsultationReport.where((r) =>
    r.prescriberId.eq(profile.id),
  );
  if (query.status) {
    searchQuery = searchQuery.where({
      status: query.status,
    });
  }
  if (query.patientId) {
    await requireReferringPractitioner(query.patientId, profile.id);
    searchQuery = searchQuery.where({
      patientId: query.patientId,
    });
  }

  const ordered = searchQuery.orderBy([
    (r) => r.createdAt.desc(),
    (r) => r.id.desc(),
  ]);

  const paginatedQuery = cursor
    ? ordered.cursor({ createdAt: cursor.createdAt, id: cursor.id })
    : ordered;

  const [rows, totals] = await Promise.all([
    paginatedQuery
      .include('attachments', (attachment) =>
        attachment.orderBy([(a) => a.createdAt.asc()]),
      )
      .limit(limit + 1)
      .all(),
    searchQuery.aggregate((agg) => ({
      total: agg.count(),
    })),
  ]);

  const items = rows.slice(0, limit);
  const last = items[items.length - 1];

  const itemsWithAttachments = items.map((row) =>
    toReportResponse(
      row as ConsultationReportRow,
      (row.attachments as ReportAttachmentRow[]) ?? [],
    ),
  );

  return {
    reports: itemsWithAttachments,
    nextCursor: rows.length > limit && last ? encodeCursor(last) : null,
    pagination: { limit, total: totals.total },
  };
}

export interface ReportAttachmentDocumentStream {
  stream: ReadableStream<Uint8Array>;
  filename: string;
  contentType: string;
  sizeBytes: number;
}

const ALLOWED_TYPES = new Set(ALLOWED_ATTACHMENT_MIME_TYPES);

async function detectAllowedAttachmentType(
  bytes: Uint8Array,
): Promise<{ mimeType: string; ext: string } | null> {
  const detected = await fileTypeFromBuffer(bytes);

  if (
    !detected ||
    !ALLOWED_TYPES.has(
      detected.mime as (typeof ALLOWED_ATTACHMENT_MIME_TYPES)[number],
    )
  ) {
    return null;
  }

  return {
    mimeType: detected.mime,
    ext: detected.ext,
  };
}

export async function uploadAttachment(
  reportId: string,
  input: { file: File; isAnonymized?: boolean },
  userId: string,
  auditContext: ReportsAuditContext,
  deps: { storage: FileStore },
): Promise<ReportAttachmentResponse> {
  const profile = await requireNutritionistProfile(userId);
  const report = await requireOwnedReport(reportId, profile.id);

  if (!canModifyReportAttachments(report)) {
    throw new ConflictError(
      'Les pièces jointes ne peuvent être ajoutées qu’à un compte rendu en brouillon',
    );
  }

  if (input.file.size === 0) {
    throw new ValidationError('Le fichier téléversé est vide', {
      file: 'empty_file',
    });
  }

  if (input.file.size > REPORT_ATTACHMENT_MAX_SIZE_BYTES) {
    throw new ValidationError(
      `Le fichier dépasse la taille maximale autorisée de ${REPORT_ATTACHMENT_MAX_SIZE_BYTES / (1024 * 1024)} Mo`,
      { file: 'file_too_large' },
    );
  }

  const bytes = new Uint8Array(await input.file.arrayBuffer());
  const detected = await detectAllowedAttachmentType(bytes);
  if (!detected) {
    throw new ValidationError(
      'Format de fichier non autorisé (PDF, JPEG, PNG ou WebP requis)',
      { file: 'invalid_file_type' },
    );
  }

  const fileName = sanitizeDownloadFilename(
    input.file.name || `piece-jointe.${detected.ext}`,
  ).slice(0, REPORT_ATTACHMENT_FILENAME_MAX_LENGTH);
  const storagePath = `reports/${reportId}/attachments/${crypto.randomUUID()}.${detected.ext}`;

  try {
    await deps.storage.putFile({
      key: storagePath,
      body: bytes,
      contentType: detected.mimeType,
    });
  } catch (error) {
    logger.error('Storage error during report attachment upload', {
      requestId: auditContext.requestId,
      reportId,
      error: error instanceof Error ? error.message : String(error),
    });
    throw new ExternalServiceError(
      'Storage',
      'Échec du stockage de la pièce jointe',
    );
  }

  try {
    const created = await db.transaction(async (tx) => {
      const row = await tx.orm.public.ReportAttachment.create({
        reportId,
        fileName,
        storagePath,
        mimeType: detected.mimeType,
        fileSizeBytes: bytes.byteLength,
        isAnonymized: input.isAnonymized ?? false,
      });

      await logAudit(
        {
          action: REPORT_AUDIT_ACTIONS.ATTACHMENT_ADDED,
          resource: {
            type: REPORT_RESOURCES_TYPE.REPORT_ATTACHMENT,
            id: row.id,
          },
          metadata: {
            reportId,
            fileName: row.fileName,
            mimeType: row.mimeType,
            fileSizeBytes: row.fileSizeBytes,
            isAnonymized: row.isAnonymized,
          },
        },
        {
          userId,
          ipAddress: auditContext.ipAddress,
          userAgent: auditContext.userAgent ?? null,
        },
        tx,
      );

      return row;
    });

    return toReportAttachmentResponse(created as ReportAttachmentRow);
  } catch (error) {
    await deps.storage.deleteFile(storagePath).catch(() => {});
    throw error;
  }
}

export async function deleteAttachment(
  reportId: string,
  attachmentId: string,
  userId: string,
  auditContext: ReportsAuditContext,
  deps: { storage: FileStore },
): Promise<void> {
  const profile = await requireNutritionistProfile(userId);
  const report = await requireOwnedReport(reportId, profile.id);

  if (!canModifyReportAttachments(report)) {
    throw new ConflictError(
      'Les pièces jointes ne peuvent être supprimées que d’un compte rendu en brouillon',
    );
  }

  const attachment = await db.orm.public.ReportAttachment.where({
    id: attachmentId,
    reportId,
  }).first();

  if (!attachment) {
    throw new NotFoundError('Pièce jointe');
  }

  try {
    await deps.storage.deleteFile(attachment.storagePath);
  } catch (error) {
    logger.error('Storage error during report attachment deletion', {
      requestId: auditContext.requestId,
      attachmentId,
      error: error instanceof Error ? error.message : String(error),
    });
    throw new ExternalServiceError(
      'Storage',
      'Impossible de supprimer le fichier distant',
    );
  }

  await db.transaction(async (tx) => {
    await tx.orm.public.ReportAttachment.where({
      id: attachmentId,
      reportId,
    }).delete();

    await logAudit(
      {
        action: REPORT_AUDIT_ACTIONS.ATTACHMENT_DELETED,
        resource: {
          type: REPORT_RESOURCES_TYPE.REPORT_ATTACHMENT,
          id: attachmentId,
        },
        metadata: {
          reportId,
          fileName: attachment.fileName,
        },
      },
      {
        userId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );
  });
}

export async function getAttachmentDocumentStream(
  reportId: string,
  attachmentId: string,
  userId: string,
  deps: { storage: FileStore },
): Promise<ReportAttachmentDocumentStream> {
  const profile = await requireNutritionistProfile(userId);

  const report = await db.orm.public.ConsultationReport.where({
    id: reportId,
  }).first();

  if (!report) {
    throw new NotFoundError('Compte rendu');
  }

  const attachment = await db.orm.public.ReportAttachment.where({
    id: attachmentId,
    reportId,
  }).first();

  if (!attachment) {
    throw new NotFoundError('Pièce jointe');
  }

  const isOwner = isReportOwner(report, profile.id);

  if (!isOwner) {
    const mission = await db.orm.public.Mission.where({
      reportId,
      executorId: profile.id,
    }).first();

    if (!mission) {
      throw new ForbiddenError(
        'Vous n’avez pas accès aux pièces jointes de ce compte rendu',
      );
    }

    if (!attachment.isAnonymized) {
      throw new ForbiddenError(
        'Cette pièce jointe non anonymisée n’est pas accessible à l’exécutant',
      );
    }
  }

  let fileStream;
  try {
    fileStream = await deps.storage.getFileStream(attachment.storagePath);
  } catch (error) {
    logger.error('Storage error during report attachment download', {
      reportId,
      attachmentId,
      error: error instanceof Error ? error.message : String(error),
    });
    throw new ExternalServiceError(
      'Storage',
      'Échec de la récupération de la pièce jointe',
    );
  }

  if (!fileStream) {
    throw new NotFoundError('Fichier de pièce jointe');
  }

  return {
    stream: fileStream.stream,
    filename: sanitizeDownloadFilename(attachment.fileName),
    contentType: attachment.mimeType,
    sizeBytes: fileStream.sizeBytes,
  };
}
