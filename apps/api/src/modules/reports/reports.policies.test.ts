import { describe, expect, it } from 'bun:test';

import { ReportStatus } from '@nutrilink/database';

import {
  canAttachReportToMission,
  canEditReport,
  canModifyReportAttachments,
  canSubmitReport,
  isReportOwner,
} from './reports.policies';

const OWNER = 'nprof_auteur';
const TIERS = 'nprof_autre';

describe('isReportOwner', () => {
  it('est vrai pour l’auteur', () => {
    expect(isReportOwner({ prescriberId: OWNER }, OWNER)).toBe(true);
  });
  it('est faux pour un autre praticien', () => {
    expect(isReportOwner({ prescriberId: OWNER }, TIERS)).toBe(false);
  });
});

describe('canEditReport', () => {
  it('édite seulement un brouillon', () => {
    expect(canEditReport({ status: ReportStatus.DRAFT })).toBe(true);
    expect(canEditReport({ status: ReportStatus.SUBMITTED })).toBe(false);
    expect(canEditReport({ status: ReportStatus.LOCKED })).toBe(false);
  });
});

describe('canModifyReportAttachments', () => {
  it('modifie les pièces jointes seulement en brouillon', () => {
    expect(canModifyReportAttachments({ status: ReportStatus.DRAFT })).toBe(
      true,
    );
    expect(canModifyReportAttachments({ status: ReportStatus.SUBMITTED })).toBe(
      false,
    );
    expect(canModifyReportAttachments({ status: ReportStatus.LOCKED })).toBe(
      false,
    );
  });
});

describe('canSubmitReport', () => {
  it('soumet seulement depuis un brouillon', () => {
    expect(canSubmitReport({ status: ReportStatus.DRAFT })).toBe(true);
    expect(canSubmitReport({ status: ReportStatus.SUBMITTED })).toBe(false);
    expect(canSubmitReport({ status: ReportStatus.LOCKED })).toBe(false);
  });
});

describe('canAttachReportToMission', () => {
  it('attache seulement un compte rendu soumis', () => {
    expect(canAttachReportToMission({ status: ReportStatus.SUBMITTED })).toBe(
      true,
    );
    expect(canAttachReportToMission({ status: ReportStatus.DRAFT })).toBe(
      false,
    );
    expect(canAttachReportToMission({ status: ReportStatus.LOCKED })).toBe(
      false,
    );
  });
});
