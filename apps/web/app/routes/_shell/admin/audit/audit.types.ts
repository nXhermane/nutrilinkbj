import type { ListAuditLogsResponse } from '@nutrilink/api/schemas';

export type AuditLog = ListAuditLogsResponse['auditLogs'][number];

export type AuditFilters = {
  search: string;
};

const ACTION_LABELS: Record<string, string> = {
  PROFILE_VERIFIED: 'Profil approuvé',
  PROFILE_UNVERIFIED: 'Approbation retirée',
  PHARMACY_ACTIVATED: 'Officine approuvée',
  REPORT_DRAFT_SAVED: 'Compte rendu enregistré',
  REPORT_SUBMITTED: 'Compte rendu verrouillé',
};

export const auditActionLabel = (action: string) =>
  ACTION_LABELS[action] ?? action;
