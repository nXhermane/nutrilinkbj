import { describe, expect, it } from 'bun:test';

import {
  MealPlanRow,
  PlanStatus,
  PlanVersionStatus,
  type MealPlanVersionRow,
} from '@nutrilink/database';

import {
  type ExtendedMealPlanRow,
  toMealPlanResponse,
  toMealPlanVersionResponse,
  toPublicPlanVerificationResponse,
} from './meal-plans.mappers';

const inst = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms);
const T0 = 1_730_000_000_000;

function rowPlan(
  overrides: Partial<ExtendedMealPlanRow> = {},
): ExtendedMealPlanRow {
  return {
    id: 'mpl_1',
    planNumber: 'PLN-2026-23457',
    missionId: 'mis_1',
    status: PlanStatus.UPLOADED,
    qrHmacSignature: 'a'.repeat(64),
    activeVersionNumber: 1,
    availableAt: null,
    firstDeliveredAt: null,
    createdAt: inst(T0),
    updatedAt: inst(T0 + 1000),
    mission: {
      missionNumber: 'MIS-2026-23457',
      patient: { pseudonym: 'PAT-23457' },
      review: { overallRating: 4 },
    },
    ...overrides,
  };
}

function rowVersion(
  overrides: Partial<MealPlanVersionRow> = {},
): MealPlanVersionRow {
  return {
    id: 'mpv_1',
    mealPlanId: 'mpl_1',
    version: 1,
    rawFilePath: 'meal-plans/mis_1/v1/raw_1.pdf',
    watermarkedFilePath: 'meal-plans/mis_1/v1/wm_1.pdf',
    sha256Checksum: 'b'.repeat(64),
    fileSizeBytes: 2048,
    status: PlanVersionStatus.WATERMARKED,
    rejectionReason: null,
    uploadedAt: inst(T0 + 500),
    uploadedById: 'usr_1',
    approvedAt: null,
    ...overrides,
  } as unknown as MealPlanVersionRow;
}

describe('toMealPlanVersionResponse', () => {
  it('mappe tous les champs et convertit les dates en ISO', () => {
    const res = toMealPlanVersionResponse(
      rowVersion({ approvedAt: inst(T0 + 9000) }),
    );

    expect(res).toEqual({
      id: 'mpv_1',
      version: 1,
      hasWatermarkedDocument: true,
      sha256Checksum: 'b'.repeat(64),
      fileSizeBytes: 2048,
      status: PlanVersionStatus.WATERMARKED,
      rejectionReason: null,
      uploadedAt: inst(T0 + 500).toString(),
      approvedAt: inst(T0 + 9000).toString(),
    });
  });

  it('rend null les champs optionnels absents', () => {
    const res = toMealPlanVersionResponse(
      rowVersion({
        watermarkedFilePath: null,
        rejectionReason: null,
        approvedAt: null,
      }),
    );

    expect(res.hasWatermarkedDocument).toBe(false);
    expect(res.rejectionReason).toBeNull();
    expect(res.approvedAt).toBeNull();
  });

  it('conserve le motif de rejet quand la version est refusée', () => {
    const res = toMealPlanVersionResponse(
      rowVersion({
        status: PlanVersionStatus.REJECTED,
        rejectionReason: 'Plan incomplet',
      }),
    );

    expect(res.status).toBe(PlanVersionStatus.REJECTED);
    expect(res.rejectionReason).toBe('Plan incomplet');
  });

  it('n’expose ni mealPlanId, ni uploadedById, ni chemins S3 internes', () => {
    const res = toMealPlanVersionResponse(rowVersion()) as Record<
      string,
      unknown
    >;

    expect('mealPlanId' in res).toBe(false);
    expect('uploadedById' in res).toBe(false);
    expect('rawFilePath' in res).toBe(false);
    expect('watermarkedFilePath' in res).toBe(false);
  });
});

describe('toMealPlanResponse', () => {
  it('mappe le plan, ses dates et ses versions', () => {
    const plan = rowPlan({
      availableAt: inst(T0 + 100),
      firstDeliveredAt: inst(T0 + 200),
    });

    const res = toMealPlanResponse(plan, [rowVersion()]);

    expect(res.id).toBe('mpl_1');
    expect(res.planNumber).toBe('PLN-2026-23457');
    expect(res.missionId).toBe('mis_1');
    expect(res.status).toBe(PlanStatus.UPLOADED);
    expect(res.qrHmacSignature).toBe('a'.repeat(64));
    expect(res.activeVersionNumber).toBe(1);
    expect(res.availableAt).toBe(inst(T0 + 100).toString());
    expect(res.firstDeliveredAt).toBe(inst(T0 + 200).toString());
    expect(res.createdAt).toBe(inst(T0).toString());
    expect(res.updatedAt).toBe(inst(T0 + 1000).toString());
    expect(res.mission).toEqual({
      missionNumber: 'MIS-2026-23457',
      rating: 4,
    });
    expect(res.patient).toEqual({ pseudonym: 'PAT-23457' });
    expect(res.versions).toHaveLength(1);
    expect(res.activeVersion?.id).toBe('mpv_1');
  });

  it('sélectionne la version active par son numéro, quel que soit l’ordre', () => {
    const plan = rowPlan({ activeVersionNumber: 2 });
    const v1 = rowVersion({ id: 'v1', version: 1 });
    const v2 = rowVersion({
      id: 'v2',
      version: 2,
      status: PlanVersionStatus.ACCEPTED,
    });

    const res = toMealPlanResponse(plan, [v1, v2]);

    expect(res.activeVersion?.id).toBe('v2');
    expect(res.activeVersion?.version).toBe(2);
    // L'ordre fourni par le service n'est pas réordonné par le mapper.
    expect(res.versions.map((version) => version.id)).toEqual(['v1', 'v2']);
  });

  it('rend activeVersion null si aucune version ne correspond', () => {
    const res = toMealPlanResponse(rowPlan({ activeVersionNumber: 3 }), [
      rowVersion({ version: 1 }),
    ]);

    expect(res.activeVersion).toBeNull();
    expect(res.versions).toHaveLength(1);
  });

  it('renvoie une liste de versions vide par défaut', () => {
    const res = toMealPlanResponse(rowPlan());

    expect(res.versions).toEqual([]);
    expect(res.activeVersion).toBeNull();
  });

  it('rend null les dates optionnelles absentes', () => {
    const res = toMealPlanResponse(
      rowPlan({ availableAt: null, firstDeliveredAt: null }),
    );

    expect(res.availableAt).toBeNull();
    expect(res.firstDeliveredAt).toBeNull();
  });

  it('rend null le patient et la note quand ces relations sont absentes', () => {
    const res = toMealPlanResponse(
      rowPlan({
        mission: {
          missionNumber: 'MIS-2026-23457',
          patient: null,
          review: null,
        },
      }),
    );

    expect(res.mission).toEqual({
      missionNumber: 'MIS-2026-23457',
      rating: null,
    });
    expect(res.patient).toBeNull();
  });

  it('n’expose que les champs publics des relations', () => {
    const res = toMealPlanResponse(rowPlan(), []) as Record<string, unknown>;

    expect(res.mission).toEqual({
      missionNumber: 'MIS-2026-23457',
      rating: 4,
    });
    expect(res.patient).toEqual({ pseudonym: 'PAT-23457' });
    expect('review' in (res.mission as Record<string, unknown>)).toBe(false);
    expect('printLogs' in res).toBe(false);
  });
});

describe('toPublicPlanVerificationResponse', () => {
  it('renvoie UNKNOWN pour un plan absent, sans autre champ', () => {
    const res = toPublicPlanVerificationResponse(null);

    expect(res).toEqual({ status: 'UNKNOWN' });
    expect(Object.keys(res)).toEqual(['status']);
  });

  it('REVOKED expose le numéro et la date d’émission, pas la livraison', () => {
    const res = toPublicPlanVerificationResponse(
      rowPlan({ status: PlanStatus.REVOKED }) as MealPlanRow,
    );

    expect(res).toEqual({
      status: 'REVOKED',
      planNumber: 'PLN-2026-23457',
      issuedAt: inst(T0).toString(),
    });
    expect('deliveredAt' in res).toBe(false);
  });

  it('AUTHENTIC non livré expose deliveredAt null', () => {
    const res = toPublicPlanVerificationResponse(rowPlan() as MealPlanRow);

    expect(res.status).toBe('AUTHENTIC');
    expect(res.planNumber).toBe('PLN-2026-23457');
    expect(res.issuedAt).toBe(inst(T0).toString());
    expect(res.deliveredAt).toBeNull();
  });

  it('AUTHENTIC livré expose la date de première livraison en ISO', () => {
    const res = toPublicPlanVerificationResponse(
      rowPlan({
        status: PlanStatus.DELIVERED,
        firstDeliveredAt: inst(T0 + 5000),
      }) as MealPlanRow,
    );

    expect(res.status).toBe('AUTHENTIC');
    expect(res.deliveredAt).toBe(inst(T0 + 5000).toString());
  });

  it('ne divulgue aucun identifiant ni champ interne', () => {
    const res = toPublicPlanVerificationResponse(
      rowPlan({ status: PlanStatus.REVOKED }) as MealPlanRow,
    ) as Record<string, unknown>;

    for (const cle of [
      'id',
      'missionId',
      'qrHmacSignature',
      'activeVersionNumber',
      'availableAt',
      'firstDeliveredAt',
      'createdAt',
      'updatedAt',
      'versions',
    ]) {
      expect(cle in res).toBe(false);
    }
  });
});
