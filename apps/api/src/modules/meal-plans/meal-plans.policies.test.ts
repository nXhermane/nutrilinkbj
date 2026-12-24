import { describe, expect, it } from 'bun:test';

import {
  MissionStatus,
  MissionType,
  PlanStatus,
  PlanVersionStatus,
  UserRole,
} from '@nutrilink/database';

import {
  canAccessMealPlanDocument,
  canRejectMealPlan,
  canRevokeMealPlan,
  canUploadMealPlan,
  canValidateMealPlan,
} from './meal-plans.policies';

const missionPublique = {
  type: MissionType.PUBLIC,
  status: MissionStatus.IN_PROGRESS,
  prescriberId: 'nprof_prescripteur',
  executorId: 'nprof_executant',
};

const missionPrivee = {
  type: MissionType.PRIVATE,
  status: MissionStatus.IN_PROGRESS,
  prescriberId: 'nprof_prescripteur',
  executorId: 'nprof_prescripteur',
};

const STATUTS_HORS_DEPOT = [
  MissionStatus.OPEN,
  MissionStatus.APPLICATIONS_RECEIVED,
  MissionStatus.AWAITING_REPORT,
  MissionStatus.PLAN_SUBMITTED,
  MissionStatus.PLAN_VALIDATED,
  MissionStatus.AVAILABLE_IN_PHARMACY,
  MissionStatus.PICKED_UP,
  MissionStatus.CANCELLED,
  MissionStatus.EXPIRED,
  MissionStatus.IN_DISPUTE,
] as const;

const STATUTS_NON_SOUMIS = [
  MissionStatus.OPEN,
  MissionStatus.APPLICATIONS_RECEIVED,
  MissionStatus.AWAITING_REPORT,
  MissionStatus.IN_PROGRESS,
  MissionStatus.PLAN_VALIDATED,
  MissionStatus.AVAILABLE_IN_PHARMACY,
  MissionStatus.PICKED_UP,
  MissionStatus.CANCELLED,
  MissionStatus.EXPIRED,
  MissionStatus.IN_DISPUTE,
] as const;

const STATUTS_PLAN_NON_REVOQUES = [
  PlanStatus.UPLOADED,
  PlanStatus.WATERMARKED,
  PlanStatus.VALIDATED,
  PlanStatus.AVAILABLE,
  PlanStatus.DELIVERED,
] as const;

describe('canUploadMealPlan', () => {
  it('autorise l’exécutant sélectionné d’une mission publique en cours', () => {
    expect(canUploadMealPlan(missionPublique, 'nprof_executant')).toBe(true);
  });

  it('refuse le prescripteur d’une mission publique dont il n’est pas l’exécutant', () => {
    expect(canUploadMealPlan(missionPublique, 'nprof_prescripteur')).toBe(
      false,
    );
  });

  it('refuse un tiers sur une mission publique', () => {
    expect(canUploadMealPlan(missionPublique, 'nprof_tiers')).toBe(false);
  });

  it('autorise le prescripteur auto-attribué d’une mission privée', () => {
    expect(canUploadMealPlan(missionPrivee, 'nprof_prescripteur')).toBe(true);
  });

  it('refuse un exécutant distinct du prescripteur sur une mission privée', () => {
    expect(
      canUploadMealPlan(
        { ...missionPrivee, executorId: 'nprof_executant' },
        'nprof_executant',
      ),
    ).toBe(false);
  });

  it('refuse un tiers sur une mission privée', () => {
    expect(canUploadMealPlan(missionPrivee, 'nprof_tiers')).toBe(false);
  });

  it('refuse une mission publique sans exécutant retenu', () => {
    expect(
      canUploadMealPlan(
        { ...missionPublique, executorId: null },
        'nprof_executant',
      ),
    ).toBe(false);
  });

  it('refuse tout dépôt hors du statut IN_PROGRESS', () => {
    for (const status of STATUTS_HORS_DEPOT) {
      expect(
        canUploadMealPlan({ ...missionPublique, status }, 'nprof_executant'),
      ).toBe(false);
      expect(
        canUploadMealPlan({ ...missionPrivee, status }, 'nprof_prescripteur'),
      ).toBe(false);
    }
  });

  it('refuse un type de mission inconnu', () => {
    expect(
      canUploadMealPlan(
        {
          ...missionPublique,
          type: 'SEMI_PUBLIQUE' as unknown as MissionType,
        },
        'nprof_executant',
      ),
    ).toBe(false);
  });
});

describe('canValidateMealPlan', () => {
  const planSoumis = { status: PlanStatus.UPLOADED };

  it('autorise le prescripteur d’une mission publique avec plan soumis', () => {
    expect(
      canValidateMealPlan(
        { ...missionPublique, status: MissionStatus.PLAN_SUBMITTED },
        planSoumis,
        'nprof_prescripteur',
      ),
    ).toBe(true);
  });

  it('refuse l’exécutant et les tiers', () => {
    const mission = {
      ...missionPublique,
      status: MissionStatus.PLAN_SUBMITTED,
    };
    expect(canValidateMealPlan(mission, planSoumis, 'nprof_executant')).toBe(
      false,
    );
    expect(canValidateMealPlan(mission, planSoumis, 'nprof_tiers')).toBe(false);
  });

  it('refuse une mission privée, même à son prescripteur', () => {
    expect(
      canValidateMealPlan(
        { ...missionPrivee, status: MissionStatus.PLAN_SUBMITTED },
        planSoumis,
        'nprof_prescripteur',
      ),
    ).toBe(false);
  });

  it('refuse tout statut de mission autre que PLAN_SUBMITTED', () => {
    for (const status of STATUTS_NON_SOUMIS) {
      expect(
        canValidateMealPlan(
          { ...missionPublique, status },
          planSoumis,
          'nprof_prescripteur',
        ),
      ).toBe(false);
    }
  });

  it('refuse un plan révoqué', () => {
    expect(
      canValidateMealPlan(
        { ...missionPublique, status: MissionStatus.PLAN_SUBMITTED },
        { status: PlanStatus.REVOKED },
        'nprof_prescripteur',
      ),
    ).toBe(false);
  });

  it('accepte tous les statuts de plan non révoqués', () => {
    for (const status of STATUTS_PLAN_NON_REVOQUES) {
      expect(
        canValidateMealPlan(
          { ...missionPublique, status: MissionStatus.PLAN_SUBMITTED },
          { status },
          'nprof_prescripteur',
        ),
      ).toBe(true);
    }
  });
});

describe('canRejectMealPlan', () => {
  const planSoumis = { status: PlanStatus.UPLOADED };

  it('autorise le prescripteur d’une mission publique avec plan soumis', () => {
    expect(
      canRejectMealPlan(
        { ...missionPublique, status: MissionStatus.PLAN_SUBMITTED },
        planSoumis,
        'nprof_prescripteur',
      ),
    ).toBe(true);
  });

  it('refuse l’exécutant et les tiers', () => {
    const mission = {
      ...missionPublique,
      status: MissionStatus.PLAN_SUBMITTED,
    };
    expect(canRejectMealPlan(mission, planSoumis, 'nprof_executant')).toBe(
      false,
    );
    expect(canRejectMealPlan(mission, planSoumis, 'nprof_tiers')).toBe(false);
  });

  it('refuse une mission privée, même à son prescripteur', () => {
    expect(
      canRejectMealPlan(
        { ...missionPrivee, status: MissionStatus.PLAN_SUBMITTED },
        planSoumis,
        'nprof_prescripteur',
      ),
    ).toBe(false);
  });

  it('refuse tout statut de mission autre que PLAN_SUBMITTED', () => {
    for (const status of STATUTS_NON_SOUMIS) {
      expect(
        canRejectMealPlan(
          { ...missionPublique, status },
          planSoumis,
          'nprof_prescripteur',
        ),
      ).toBe(false);
    }
  });

  it('refuse un plan révoqué', () => {
    expect(
      canRejectMealPlan(
        { ...missionPublique, status: MissionStatus.PLAN_SUBMITTED },
        { status: PlanStatus.REVOKED },
        'nprof_prescripteur',
      ),
    ).toBe(false);
  });

  it('accepte tous les statuts de plan non révoqués', () => {
    for (const status of STATUTS_PLAN_NON_REVOQUES) {
      expect(
        canRejectMealPlan(
          { ...missionPublique, status: MissionStatus.PLAN_SUBMITTED },
          { status },
          'nprof_prescripteur',
        ),
      ).toBe(true);
    }
  });
});

describe('canAccessMealPlanDocument', () => {
  const planActif = {
    status: PlanStatus.UPLOADED,
    activeVersionNumber: 2,
  };
  const versionActive = {
    status: PlanVersionStatus.WATERMARKED,
    version: 2,
  };

  it('autorise le prescripteur et l’exécutant de la mission', () => {
    expect(
      canAccessMealPlanDocument(
        missionPublique,
        planActif,
        versionActive,
        'nprof_prescripteur',
      ),
    ).toBe(true);
    expect(
      canAccessMealPlanDocument(
        missionPublique,
        planActif,
        versionActive,
        'nprof_executant',
      ),
    ).toBe(true);
  });

  it('refuse un tiers nutritionniste ou pharmacie', () => {
    expect(
      canAccessMealPlanDocument(
        missionPublique,
        planActif,
        versionActive,
        'nprof_tiers',
        UserRole.NUTRITIONIST,
      ),
    ).toBe(false);
    expect(
      canAccessMealPlanDocument(
        missionPublique,
        planActif,
        versionActive,
        'usr_pharmacie',
        UserRole.PHARMACY,
      ),
    ).toBe(false);
  });

  it('refuse un plan révoqué aux nutritionnistes', () => {
    expect(
      canAccessMealPlanDocument(
        missionPublique,
        { ...planActif, status: PlanStatus.REVOKED },
        versionActive,
        'nprof_prescripteur',
        UserRole.NUTRITIONIST,
      ),
    ).toBe(false);
  });

  it('autorise le prescripteur et l’exécutant à consulter la version active rejetée', () => {
    expect(
      canAccessMealPlanDocument(
        missionPublique,
        planActif,
        { ...versionActive, status: PlanVersionStatus.REJECTED },
        'nprof_prescripteur',
        UserRole.NUTRITIONIST,
      ),
    ).toBe(true);
    expect(
      canAccessMealPlanDocument(
        missionPublique,
        planActif,
        { ...versionActive, status: PlanVersionStatus.REJECTED },
        'nprof_executant',
        UserRole.NUTRITIONIST,
      ),
    ).toBe(true);
  });

  it('refuse une ancienne version rejetée après le dépôt d’une nouvelle version', () => {
    expect(
      canAccessMealPlanDocument(
        missionPublique,
        planActif,
        {
          ...versionActive,
          status: PlanVersionStatus.REJECTED,
          version: 1,
        },
        'nprof_executant',
        UserRole.NUTRITIONIST,
      ),
    ).toBe(false);
  });

  it('autorise un administrateur même non partie prenante ou sur plan révoqué', () => {
    expect(
      canAccessMealPlanDocument(
        missionPublique,
        { ...planActif, status: PlanStatus.REVOKED },
        { ...versionActive, status: PlanVersionStatus.REJECTED },
        null,
        UserRole.ADMIN,
      ),
    ).toBe(true);
  });

  it('autorise un administrateur partie prenante', () => {
    expect(
      canAccessMealPlanDocument(
        missionPublique,
        planActif,
        versionActive,
        'nprof_prescripteur',
        UserRole.ADMIN,
      ),
    ).toBe(true);
  });

  it('autorise une partie prenante sans rôle fourni', () => {
    expect(
      canAccessMealPlanDocument(
        missionPublique,
        planActif,
        versionActive,
        'nprof_executant',
        undefined,
      ),
    ).toBe(true);
  });

  it('refuse une mission sans exécutant à un acteur qui n’est pas le prescripteur', () => {
    expect(
      canAccessMealPlanDocument(
        { ...missionPublique, executorId: null },
        planActif,
        versionActive,
        'nprof_tiers',
      ),
    ).toBe(false);
  });
});

describe('canRevokeMealPlan', () => {
  it('autorise un administrateur sur tout plan non révoqué', () => {
    for (const status of STATUTS_PLAN_NON_REVOQUES) {
      expect(canRevokeMealPlan(UserRole.ADMIN, { status })).toBe(true);
    }
  });

  it('refuse un plan déjà révoqué', () => {
    expect(
      canRevokeMealPlan(UserRole.ADMIN, { status: PlanStatus.REVOKED }),
    ).toBe(false);
  });

  it('refuse les rôles nutritionniste et pharmacie', () => {
    expect(
      canRevokeMealPlan(UserRole.NUTRITIONIST, { status: PlanStatus.UPLOADED }),
    ).toBe(false);
    expect(
      canRevokeMealPlan(UserRole.PHARMACY, { status: PlanStatus.UPLOADED }),
    ).toBe(false);
  });
});
