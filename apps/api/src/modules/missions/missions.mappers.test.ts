import { describe, expect, it } from 'bun:test';

import {
  ApplicationStatus,
  MissionStatus,
  MissionType,
  ReviewStatus,
  type ApplicationRow,
  type MissionRow,
  type ReviewRow,
} from '@nutrilink/database';

import { toApplicationResponse, toMissionResponse } from './missions.mappers';

const inst = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms);

/** Colonne `numeric(3,2)` : le type généré est brandé, les tests le fabriquent à partir d'une chaîne. */
const numeric = (value: string): ApplicationRow['ratingSnapshot'] =>
  value as unknown as ApplicationRow['ratingSnapshot'];

const T0 = 1_730_000_000_000;

function rowMission(overrides: Partial<MissionRow> = {}): MissionRow {
  return {
    id: 'mis_1',
    missionNumber: 'MIS-2026-23457',
    patientId: 'pat_1',
    prescriberId: 'nprof_prescripteur',
    executorId: 'nprof_executant',
    reportId: 'cr_1',
    type: MissionType.PUBLIC,
    status: MissionStatus.IN_PROGRESS,
    fixedFee: 5000,
    withdrawalCode: '2H4K7P9MBQ',
    submissionDeadline: inst(T0),
    pickupDate: inst(T0 + 86_400_000),
    pickupExpirationDate: inst(T0 + 604_800_000),
    pickupCompletedAt: null,
    specialInstructions: null,
    applicationsDeadline: inst(T0),
    assignedAt: inst(T0),
    closedAt: null,
    createdAt: inst(T0),
    updatedAt: inst(T0 + 1000),
    ...overrides,
  } as unknown as MissionRow;
}

function rowApplication(
  overrides: Partial<ApplicationRow> = {},
): ApplicationRow {
  return {
    id: 'app_1',
    missionId: 'mis_1',
    nutritionistId: 'nprof_candidat',
    proposedPrice: 6000,
    ratingSnapshot: '4.50' as unknown as ApplicationRow['ratingSnapshot'],
    status: ApplicationStatus.SUBMITTED,
    coverNote: 'Disponible dès la semaine prochaine',
    createdAt: inst(T0),
    decidedAt: null,
    ...overrides,
  } as unknown as ApplicationRow;
}

function rowReview(overrides: Partial<ReviewRow> = {}): ReviewRow {
  return {
    id: 'rev_1',
    missionId: 'mis_1',
    prescriberId: 'nprof_prescripteur',
    executorId: 'nprof_executant',
    overallRating: 5,
    accuracyRating: 4,
    budgetComplianceRating: 4,
    clarityRating: 3,
    deadlineRating: 5,
    comment: 'Excellent suivi.',
    status: ReviewStatus.PUBLISHED,
    createdAt: inst(T0),
    ...overrides,
  } as unknown as ReviewRow;
}

describe('toMissionResponse', () => {
  it('convertit les horodatages en ISO pour le prescripteur', () => {
    const response = toMissionResponse(rowMission(), 'prescriber');
    expect(response.patientId).toBe('pat_1');
    expect(response.reportId).toBe('cr_1');
    expect(response.withdrawalCode).toBe('2H4K7P9MBQ');
    expect(response.submissionDeadline).toBe(inst(T0).toString());
    expect(response.pickupCompletedAt).toBeNull();
    expect(response.closedAt).toBeNull();
    expect(response.updatedAt).toBe(inst(T0 + 1000).toString());
  });

  it('vue exécutant : masque patient/code, garde le compte rendu', () => {
    const response = toMissionResponse(rowMission(), 'executor');
    expect(response.patientId).toBeNull();
    expect(response.patient).toBeNull();
    expect(response.reportId).toBe('cr_1');
    expect(response.withdrawalCode).toBeNull();
    expect(response.review).toBeNull();
  });

  it('inclut la review du détail pour le prescripteur', () => {
    const response = toMissionResponse(
      { ...rowMission(), review: rowReview() },
      'prescriber',
    );

    expect(response.review).toMatchObject({
      id: 'rev_1',
      missionId: 'mis_1',
      overallRating: 5,
      comment: 'Excellent suivi.',
    });
  });

  it('rend une review absente explicitement nulle', () => {
    expect(toMissionResponse(rowMission(), 'prescriber').review).toBeNull();
  });

  it('ne divulgue pas la review à l’exécutant', () => {
    const response = toMissionResponse(
      { ...rowMission(), review: rowReview() },
      'executor',
    );

    expect(response.review).toBeNull();
  });

  it('laisse intact le reste de la vue exécutant', () => {
    const base = rowMission();
    const executor = toMissionResponse(base, 'executor');
    const prescriber = toMissionResponse(base, 'prescriber');
    expect(executor).toEqual({
      ...prescriber,
      patientId: null,
      patient: null,
      withdrawalCode: null,
    });
  });

  it('rend null les champs optionnels absents', () => {
    const response = toMissionResponse(
      rowMission({
        executorId: null,
        reportId: null,
        applicationsDeadline: null,
        assignedAt: null,
      }),
      'prescriber',
    );
    expect(response.executorId).toBeNull();
    expect(response.reportId).toBeNull();
    expect(response.applicationsDeadline).toBeNull();
    expect(response.assignedAt).toBeNull();
  });
});

describe('toApplicationResponse', () => {
  it('convertit la note figée en nombre', () => {
    const response = toApplicationResponse(rowApplication());
    expect(response.ratingSnapshot).toBe(4.5);
    expect(response.decidedAt).toBeNull();
  });

  it('conserve l’identifiant du candidat et le tarif proposé', () => {
    const response = toApplicationResponse(rowApplication());
    expect(response.nutritionistId).toBe('nprof_candidat');
    expect(response.proposedPrice).toBe(6000);
    expect(response.coverNote).toBe('Disponible dès la semaine prochaine');
  });

  it('horodate la décision', () => {
    const response = toApplicationResponse(
      rowApplication({
        status: ApplicationStatus.ACCEPTED,
        decidedAt: inst(T0 + 2000),
      }),
    );
    expect(response.status).toBe(ApplicationStatus.ACCEPTED);
    expect(response.decidedAt).toBe(inst(T0 + 2000).toString());
  });

  it('rend une note nulle à zéro', () => {
    const response = toApplicationResponse(
      rowApplication({ ratingSnapshot: numeric('0.00') }),
    );
    expect(response.ratingSnapshot).toBe(0);
  });
});
