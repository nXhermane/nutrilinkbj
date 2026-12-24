import { ReportStatus, type ConsultationReportRow } from '@nutrilink/database';

/** Le compte rendu n'est modifiable que par son auteur prescripteur. */
export function isReportOwner(
  report: Pick<ConsultationReportRow, 'prescriberId'>,
  actorProfileId: string,
): boolean {
  return report.prescriberId === actorProfileId;
}

/** Un brouillon reste éditable tant qu'il n'a pas été soumis. */
export function canEditReport(
  report: Pick<ConsultationReportRow, 'status'>,
): boolean {
  return report.status === ReportStatus.DRAFT;
}

/** Les pièces jointes ne peuvent être ajoutées ou supprimées qu'en brouillon. */
export function canModifyReportAttachments(
  report: Pick<ConsultationReportRow, 'status'>,
): boolean {
  return report.status === ReportStatus.DRAFT;
}

/** La soumission part toujours d'un brouillon. */
export function canSubmitReport(
  report: Pick<ConsultationReportRow, 'status'>,
): boolean {
  return report.status === ReportStatus.DRAFT;
}

/** Seul un compte rendu soumis et non encore attaché peut être rattaché à une mission. */
export function canAttachReportToMission(
  report: Pick<ConsultationReportRow, 'status'>,
): boolean {
  return report.status === ReportStatus.SUBMITTED;
}
