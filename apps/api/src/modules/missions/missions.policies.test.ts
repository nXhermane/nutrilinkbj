import { describe, expect, it } from 'bun:test';

import { MissionStatus, MissionType } from '@nutrilink/database';

import {
  canCancelMission,
  canPrescribeMission,
  canSelectExecutor,
  canSwitchToPrivate,
  canViewAsExecutor,
  canViewMission,
  isAwaitingExecutor,
  isCandidatable,
  isMissionPrescriber,
  isMissionRatable,
  missionViewFor,
} from './missions.policies';

const inst = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms);
const MAINTENANT = inst(1_730_000_000_000);
const DANS_DEUX_HEURES = inst(1_730_000_000_000 + 2 * 60 * 60 * 1000);
const HIER = inst(1_730_000_000_000 - 60 * 60 * 1000);

const missionPublique = {
  prescriberId: 'nprof_1',
  executorId: null,
  status: MissionStatus.OPEN,
  type: MissionType.PUBLIC,
  applicationsDeadline: DANS_DEUX_HEURES,
};

describe('canPrescribeMission', () => {
  it('autorise un profil nutritionniste complet', () => {
    expect(canPrescribeMission('nprof_1')).toBe(true);
  });

  it('refuse tant que le profil professionnel est absent', () => {
    expect(canPrescribeMission(null)).toBe(false);
  });
});

describe('isMissionPrescriber', () => {
  it('reconnaît le donneur d’ordre', () => {
    expect(isMissionPrescriber({ prescriberId: 'nprof_1' }, 'nprof_1')).toBe(
      true,
    );
  });

  it('refuse un autre praticien', () => {
    expect(isMissionPrescriber({ prescriberId: 'nprof_1' }, 'nprof_2')).toBe(
      false,
    );
  });
});

describe('canCancelMission', () => {
  it('autorise le prescripteur tant qu’aucun exécutant n’est retenu', () => {
    expect(
      canCancelMission(
        { prescriberId: 'nprof_1', status: MissionStatus.OPEN },
        'nprof_1',
      ),
    ).toBe(true);
    expect(
      canCancelMission(
        {
          prescriberId: 'nprof_1',
          status: MissionStatus.APPLICATIONS_RECEIVED,
        },
        'nprof_1',
      ),
    ).toBe(true);
  });

  it('refuse après attribution', () => {
    expect(
      canCancelMission(
        { prescriberId: 'nprof_1', status: MissionStatus.AWAITING_REPORT },
        'nprof_1',
      ),
    ).toBe(false);
  });

  it('refuse un acteur étranger à la mission', () => {
    expect(
      canCancelMission(
        { prescriberId: 'nprof_1', status: MissionStatus.OPEN },
        'nprof_2',
      ),
    ).toBe(false);
  });
});

describe('canViewMission', () => {
  it('ouvre la mission au prescripteur', () => {
    expect(
      canViewMission({ prescriberId: 'nprof_1', executorId: null }, 'nprof_1'),
    ).toBe(true);
  });

  it('refuse un tiers et ménage une mission non attribuée', () => {
    expect(
      canViewMission({ prescriberId: 'nprof_1', executorId: null }, 'nprof_3'),
    ).toBe(false);
    expect(canViewAsExecutor({ executorId: null }, 'nprof_3')).toBe(false);
  });
});

describe('canViewAsExecutor', () => {
  it('ouvre la mission à l’exécutant retenu', () => {
    expect(canViewAsExecutor({ executorId: 'nprof_2' }, 'nprof_2')).toBe(true);
  });
});

describe('missionViewFor', () => {
  it('donne la vue complète au prescripteur, fermée à l’exécutant', () => {
    expect(missionViewFor({ prescriberId: 'nprof_1' }, 'nprof_1')).toBe(
      'prescriber',
    );
    expect(missionViewFor({ prescriberId: 'nprof_1' }, 'nprof_2')).toBe(
      'executor',
    );
  });
});

describe('isAwaitingExecutor', () => {
  it('couvre les deux statuts d’attente de candidature', () => {
    expect(isAwaitingExecutor({ status: MissionStatus.OPEN })).toBe(true);
    expect(
      isAwaitingExecutor({ status: MissionStatus.APPLICATIONS_RECEIVED }),
    ).toBe(true);
    expect(isAwaitingExecutor({ status: MissionStatus.IN_PROGRESS })).toBe(
      false,
    );
  });
});

describe('isCandidatable', () => {
  it('autorise un tiers sur une mission publique dans le délai', () => {
    expect(isCandidatable(missionPublique, 'nprof_2', MAINTENANT)).toBe(true);
  });

  it('refuse le prescripteur de sa propre mission', () => {
    expect(isCandidatable(missionPublique, 'nprof_1', MAINTENANT)).toBe(false);
  });

  it('refuse une mission privée', () => {
    expect(
      isCandidatable(
        { ...missionPublique, type: MissionType.PRIVATE },
        'nprof_2',
        MAINTENANT,
      ),
    ).toBe(false);
  });

  it('refuse après le délai de candidature', () => {
    expect(
      isCandidatable(
        { ...missionPublique, applicationsDeadline: HIER },
        'nprof_2',
        MAINTENANT,
      ),
    ).toBe(false);
  });

  it('refuse une mission déjà attribuée', () => {
    expect(
      isCandidatable(
        { ...missionPublique, status: MissionStatus.AWAITING_REPORT },
        'nprof_2',
        MAINTENANT,
      ),
    ).toBe(false);
  });

  it('refuse une mission sans date de clôture de candidature', () => {
    expect(
      isCandidatable(
        { ...missionPublique, applicationsDeadline: null },
        'nprof_2',
        MAINTENANT,
      ),
    ).toBe(false);
  });
});

describe('canSelectExecutor', () => {
  it('autorise le prescripteur tant que la mission attend un exécutant', () => {
    expect(
      canSelectExecutor(
        { prescriberId: 'nprof_1', status: MissionStatus.OPEN },
        'nprof_1',
      ),
    ).toBe(true);
    expect(
      canSelectExecutor(
        {
          prescriberId: 'nprof_1',
          status: MissionStatus.APPLICATIONS_RECEIVED,
        },
        'nprof_1',
      ),
    ).toBe(true);
  });

  it('refuse dès qu’un exécutant a été retenu', () => {
    for (const status of [
      MissionStatus.AWAITING_REPORT,
      MissionStatus.IN_PROGRESS,
      MissionStatus.PLAN_SUBMITTED,
      MissionStatus.PLAN_VALIDATED,
      MissionStatus.CANCELLED,
      MissionStatus.EXPIRED,
    ]) {
      expect(
        canSelectExecutor({ prescriberId: 'nprof_1', status }, 'nprof_1'),
      ).toBe(false);
    }
  });

  it('refuse un acteur qui ne préside pas la mission', () => {
    expect(
      canSelectExecutor(
        { prescriberId: 'nprof_1', status: MissionStatus.OPEN },
        'nprof_2',
      ),
    ).toBe(false);
  });
});

describe('canSwitchToPrivate', () => {
  it('autorise la bascule depuis une mission publique en attente', () => {
    expect(
      canSwitchToPrivate(
        {
          prescriberId: 'nprof_1',
          status: MissionStatus.APPLICATIONS_RECEIVED,
          type: MissionType.PUBLIC,
        },
        'nprof_1',
      ),
    ).toBe(true);
  });

  it('refuse une mission déjà privée', () => {
    expect(
      canSwitchToPrivate(
        {
          prescriberId: 'nprof_1',
          status: MissionStatus.OPEN,
          type: MissionType.PRIVATE,
        },
        'nprof_1',
      ),
    ).toBe(false);
  });

  it('refuse une mission déjà attribuée', () => {
    expect(
      canSwitchToPrivate(
        {
          prescriberId: 'nprof_1',
          status: MissionStatus.IN_PROGRESS,
          type: MissionType.PUBLIC,
        },
        'nprof_1',
      ),
    ).toBe(false);
  });

  it('refuse le prescripteur d’une mission privée auto-attribuée', () => {
    expect(
      canSwitchToPrivate(
        {
          prescriberId: 'nprof_1',
          status: MissionStatus.AWAITING_REPORT,
          type: MissionType.PRIVATE,
        },
        'nprof_1',
      ),
    ).toBe(false);
  });
});

describe('isMissionRatable', () => {
  it('accepte une mission publique avec exécutant, dès la validation du plan', () => {
    for (const status of [
      MissionStatus.PLAN_VALIDATED,
      MissionStatus.AVAILABLE_IN_PHARMACY,
      MissionStatus.PICKED_UP,
    ]) {
      expect(
        isMissionRatable({
          type: MissionType.PUBLIC,
          executorId: 'nprof_2',
          status,
        }),
      ).toBe(true);
    }
  });

  it('refuse tant que le plan n’est pas validé', () => {
    for (const status of [
      MissionStatus.OPEN,
      MissionStatus.APPLICATIONS_RECEIVED,
      MissionStatus.AWAITING_REPORT,
      MissionStatus.IN_PROGRESS,
      MissionStatus.PLAN_SUBMITTED,
    ]) {
      expect(
        isMissionRatable({
          type: MissionType.PUBLIC,
          executorId: 'nprof_2',
          status,
        }),
      ).toBe(false);
    }
  });

  it('refuse une mission privée', () => {
    expect(
      isMissionRatable({
        type: MissionType.PRIVATE,
        executorId: 'nprof_1',
        status: MissionStatus.PLAN_VALIDATED,
      }),
    ).toBe(false);
  });

  it('refuse sans exécutant retenu', () => {
    expect(
      isMissionRatable({
        type: MissionType.PUBLIC,
        executorId: null,
        status: MissionStatus.PLAN_VALIDATED,
      }),
    ).toBe(false);
  });
});
