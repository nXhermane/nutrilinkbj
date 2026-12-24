import { describe, expect, it } from 'bun:test';

import {
  BudgetTier,
  Gender,
  ReportStatus,
  type ConsultationReportRow,
  type ReportAttachmentRow,
} from '@nutrilink/database';

import {
  toReportAttachmentResponse,
  toReportBriefResponse,
  toReportResponse,
} from './reports.mappers';

const inst = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms);
const T0 = 1_730_000_000_000;

function rowReport(
  overrides: Partial<ConsultationReportRow> = {},
): ConsultationReportRow {
  return {
    id: 'cr_1',
    patientId: 'pat_1',
    prescriberId: 'nprof_auteur',
    status: ReportStatus.LOCKED,
    patientAge: 42,
    patientGender: Gender.FEMALE,
    weightKg: '70.50',
    heightCm: 168,
    bmi: '25.00',
    allergiesIntolerances: ['Lactose', 'Gluten'],
    associatedPathologies: ['Diabete_Type_2'],
    dietaryBudgetTier: BudgetTier.MEDIUM,
    culturalRestrictions: 'Halal',
    therapeuticObjectives: 'Rééquilibrage',
    clinicalObservations: 'Sédentarité',
    previousPlanIds: ['plan_1'],
    lockedAt: inst(T0 + 5000),
    createdAt: inst(T0),
    updatedAt: inst(T0 + 1000),
    ...overrides,
  } as unknown as ConsultationReportRow;
}

function rowAttachment(
  overrides: Partial<ReportAttachmentRow> = {},
): ReportAttachmentRow {
  return {
    id: 'att_1',
    reportId: 'cr_1',
    fileName: 'bilan.pdf',
    storagePath: 'reports/cr_1/attachments/att_1.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: 2048,
    isAnonymized: false,
    createdAt: inst(T0 + 2000),
    ...overrides,
  } as unknown as ReportAttachmentRow;
}

describe('toReportAttachmentResponse', () => {
  it('mappe tous les champs et convertit createdAt en ISO', () => {
    const res = toReportAttachmentResponse(rowAttachment());

    expect(res).toEqual({
      id: 'att_1',
      reportId: 'cr_1',
      fileName: 'bilan.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 2048,
      isAnonymized: false,
      createdAt: inst(T0 + 2000).toString(),
    });
    expect('storagePath' in res).toBe(false);
  });

  it('conserve isAnonymized à true', () => {
    expect(
      toReportAttachmentResponse(rowAttachment({ isAnonymized: true }))
        .isAnonymized,
    ).toBe(true);
  });
});

describe('toReportResponse', () => {
  it('convertit les numériques en nombres et expose patientId + status', () => {
    const res = toReportResponse(rowReport());
    expect(res.weightKg).toBe(70.5);
    expect(res.bmi).toBe(25);
    expect(res.patientId).toBe('pat_1');
    expect(res.status).toBe(ReportStatus.LOCKED);
    expect(res.allergiesIntolerances).toEqual(['Lactose', 'Gluten']);
    expect(res.lockedAt).toBe(inst(T0 + 5000).toString());
  });

  it('met lockedAt à null pour un brouillon non verrouillé', () => {
    expect(toReportResponse(rowReport({ lockedAt: null })).lockedAt).toBeNull();
  });

  it('expose une liste de pièces jointes vide par défaut', () => {
    expect(toReportResponse(rowReport()).attachments).toEqual([]);
  });

  it('mappe les pièces jointes en conservant leur ordre', () => {
    const first = rowAttachment({ id: 'att_1' });
    const second = rowAttachment({
      id: 'att_2',
      fileName: 'photo.png',
      mimeType: 'image/png',
      isAnonymized: true,
    });

    const res = toReportResponse(rowReport(), [first, second]);

    expect(res.attachments.map((att) => att.id)).toEqual(['att_1', 'att_2']);
    expect(res.attachments[1]).toMatchObject({
      fileName: 'photo.png',
      mimeType: 'image/png',
      isAnonymized: true,
    });
  });
});

describe('toReportBriefResponse', () => {
  it('masque patientId et status à l’exécutant', () => {
    const brief = toReportBriefResponse(rowReport()) as Record<string, unknown>;
    expect('patientId' in brief).toBe(false);
    expect('status' in brief).toBe(false);
  });

  it('conserve lockedAt et le contenu clinique utile à l’exécutant', () => {
    const brief = toReportBriefResponse(rowReport());
    expect(brief.lockedAt).toBe(inst(T0 + 5000).toString());
    expect(brief.therapeuticObjectives).toBe('Rééquilibrage');
    expect(brief.previousPlanIds).toEqual(['plan_1']);
    expect(brief.bmi).toBe(25);
  });

  it('expose une liste de pièces jointes vide par défaut', () => {
    expect(toReportBriefResponse(rowReport()).attachments).toEqual([]);
  });

  it('ne conserve que les pièces jointes anonymisées, dans leur ordre', () => {
    const anonyme = rowAttachment({
      id: 'att_anonyme',
      isAnonymized: true,
    });
    const identifiable = rowAttachment({
      id: 'att_identifiable',
      isAnonymized: false,
    });
    const autreAnonyme = rowAttachment({
      id: 'att_anonyme_2',
      isAnonymized: true,
    });

    const brief = toReportBriefResponse(rowReport(), [
      identifiable,
      anonyme,
      autreAnonyme,
    ]);

    expect(brief.attachments.map((att) => att.id)).toEqual([
      'att_anonyme',
      'att_anonyme_2',
    ]);
  });

  it('renvoie une liste vide si aucune pièce jointe n’est anonymisée', () => {
    const brief = toReportBriefResponse(rowReport(), [
      rowAttachment({ id: 'att_1', isAnonymized: false }),
      rowAttachment({ id: 'att_2', isAnonymized: false }),
    ]);

    expect(brief.attachments).toEqual([]);
  });
});
