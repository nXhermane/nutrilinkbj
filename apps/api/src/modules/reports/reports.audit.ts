import { logAudit as audit } from '../audit/audit.service';

export const REPORT_AUDIT_ACTIONS = {
  CREATED: 'consultation_report.created',
  UPDATED: 'consultation_report.updated',
  SUBMITTED: 'consultation_report.submitted',
  ATTACHED: 'consultation_report.attached',
  ATTACHMENT_ADDED: 'consultation_report.attachment_added',
  ATTACHMENT_DELETED: 'consultation_report.attachment_deleted',
} as const;

export const REPORT_RESOURCES_TYPE = {
  CONSULTATION_REPORT: 'consultation_report',
  REPORT_ATTACHMENT: 'report_attachment',
} as const;

type ReportRef = {
  type: typeof REPORT_RESOURCES_TYPE.CONSULTATION_REPORT;
  id: string;
};

type AttachmentRef = {
  type: typeof REPORT_RESOURCES_TYPE.REPORT_ATTACHMENT;
  id: string;
};

export type ReportAuditEvent =
  | {
      action: typeof REPORT_AUDIT_ACTIONS.CREATED;
      resource: ReportRef;
      metadata: { patientId: string; status: string; bmi: string };
    }
  | {
      action: typeof REPORT_AUDIT_ACTIONS.UPDATED;
      resource: ReportRef;
      metadata: { patientId: string };
    }
  | {
      action: typeof REPORT_AUDIT_ACTIONS.SUBMITTED;
      resource: ReportRef;
      metadata: { patientId: string };
    }
  | {
      action: typeof REPORT_AUDIT_ACTIONS.ATTACHED;
      resource: ReportRef;
      metadata: {
        patientId: string;
        missionId: string;
        previousStatus: string;
      };
    }
  | {
      action: typeof REPORT_AUDIT_ACTIONS.ATTACHMENT_ADDED;
      resource: AttachmentRef;
      metadata: {
        reportId: string;
        fileName: string;
        mimeType: string;
        fileSizeBytes: number;
        isAnonymized: boolean;
      };
    }
  | {
      action: typeof REPORT_AUDIT_ACTIONS.ATTACHMENT_DELETED;
      resource: AttachmentRef;
      metadata: {
        reportId: string;
        fileName: string;
      };
    };

export const logAudit = audit<ReportAuditEvent>;
