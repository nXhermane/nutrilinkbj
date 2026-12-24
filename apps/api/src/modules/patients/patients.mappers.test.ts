import { describe, expect, it } from 'bun:test';

import { PatientStatus, type PatientRow } from '@nutrilink/database';

import { toPatientResponse } from './patients.mappers';

const inst = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms);

function rowPatient(overrides: Partial<PatientRow> = {}): PatientRow {
  return {
    id: 'pat_1',
    uniqueNumber: 'PAT-202611-23457',
    pseudonym: 'Dossier test',
    referringNutritionistId: 'nprof_1',
    status: PatientStatus.ACTIVE,
    consentGiven: true,
    consentRecordedAt: inst(1_730_000_000_000),
    createdAt: inst(1_730_000_001_000),
    updatedAt: inst(1_730_000_002_000),
    ...overrides,
  } as unknown as PatientRow;
}

describe('toPatientResponse', () => {
  it('convertit les horodatages en ISO et ne filtre rien', () => {
    const response = toPatientResponse(rowPatient());
    expect(response.id).toBe('pat_1');
    expect(response.consentRecordedAt).toBe(inst(1_730_000_000_000).toString());
    expect(response.createdAt).toBe(inst(1_730_000_001_000).toString());
    expect(response.updatedAt).toBe(inst(1_730_000_002_000).toString());
  });

  it('rend null un consentement non horodaté', () => {
    const response = toPatientResponse(rowPatient({ consentRecordedAt: null }));
    expect(response.consentRecordedAt).toBeNull();
  });
});
