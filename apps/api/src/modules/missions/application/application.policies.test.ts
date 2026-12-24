import { describe, expect, it } from 'bun:test';

import { ApplicationStatus, MissionStatus } from '@nutrilink/database';

import {
  canApplyWithProfile,
  canBeSelected,
  canListApplications,
  canWithdrawApplication,
  shouldMarkApplicationsReceived,
  type CandidatureProfile,
} from './application.policies';

const profil = (
  overrides: Partial<CandidatureProfile> = {},
): CandidatureProfile => ({
  isVerified: true,
  isAvailable: true,
  defaultFee: 5000,
  ...overrides,
});

describe('canApplyWithProfile', () => {
  it('accepte un profil vérifié, disponible et tarifé', () => {
    expect(canApplyWithProfile(profil())).toBe(true);
  });

  it('refuse un profil non vérifié', () => {
    expect(canApplyWithProfile(profil({ isVerified: false }))).toBe(false);
  });

  it('refuse un profil indisponible', () => {
    expect(canApplyWithProfile(profil({ isAvailable: false }))).toBe(false);
  });

  it('refuse un profil sans tarif par défaut', () => {
    expect(canApplyWithProfile(profil({ defaultFee: null }))).toBe(false);
  });
});

describe('canWithdrawApplication', () => {
  it('accepte le retrait de sa propre candidature encore soumise', () => {
    expect(
      canWithdrawApplication(
        {
          nutritionistId: 'nprof_candidat',
          status: ApplicationStatus.SUBMITTED,
        },
        'nprof_candidat',
      ),
    ).toBe(true);
  });

  it('refuse de retirer la candidature d’un autre', () => {
    expect(
      canWithdrawApplication(
        { nutritionistId: 'nprof_autre', status: ApplicationStatus.SUBMITTED },
        'nprof_candidat',
      ),
    ).toBe(false);
  });

  it.each([
    ApplicationStatus.ACCEPTED,
    ApplicationStatus.REJECTED,
    ApplicationStatus.WITHDRAWN,
  ])('refuse le retrait d’une candidature %s', (status) => {
    expect(
      canWithdrawApplication(
        { nutritionistId: 'nprof_candidat', status },
        'nprof_candidat',
      ),
    ).toBe(false);
  });
});

describe('canBeSelected', () => {
  it('n’accepte qu’une candidature encore soumise', () => {
    expect(canBeSelected({ status: ApplicationStatus.SUBMITTED })).toBe(true);
  });

  it.each([
    ApplicationStatus.ACCEPTED,
    ApplicationStatus.REJECTED,
    ApplicationStatus.WITHDRAWN,
  ])('refuse une candidature %s', (status) => {
    expect(canBeSelected({ status })).toBe(false);
  });
});

describe('canListApplications', () => {
  it('accepte le prescripteur de la mission', () => {
    expect(canListApplications({ prescriberId: 'nprof_1' }, 'nprof_1')).toBe(
      true,
    );
  });

  it('refuse tout autre utilisateur', () => {
    expect(canListApplications({ prescriberId: 'nprof_1' }, 'nprof_2')).toBe(
      false,
    );
  });
});

describe('shouldMarkApplicationsReceived', () => {
  it('mark une mission encore OPEN', () => {
    expect(shouldMarkApplicationsReceived({ status: MissionStatus.OPEN })).toBe(
      true,
    );
  });

  it.each([
    MissionStatus.APPLICATIONS_RECEIVED,
    MissionStatus.AWAITING_REPORT,
    MissionStatus.IN_PROGRESS,
    MissionStatus.CANCELLED,
    MissionStatus.EXPIRED,
  ])('ne re-mark pas une mission %s', (status) => {
    expect(shouldMarkApplicationsReceived({ status })).toBe(false);
  });
});
