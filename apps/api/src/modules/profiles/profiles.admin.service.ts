import {
  or,
  PharmacyStatus,
  ReviewStatus,
  type PharmacyRow,
} from '@nutrilink/database';

import { QUERIES_LIMIT_DEFAULT } from '../../lib/constants';
import { db } from '../../lib/db';
import {
  BusinessRuleViolation,
  ConflictError,
  NotFoundError,
} from '../../lib/errors';
import { clockInstant } from '../../utils/clock-instant';
import { decodeCursor, encodeCursor } from '../../utils/cursor';
import { escapeLike } from '../../utils/sql';
import type {
  ListNutritionistProfilesQuery,
  ListNutritionistProfilesResponse,
  ListPharmaciesQuery,
  ListPharmaciesResponse,
  ProfileAdminActor,
  ProfileAdminServiceDependencies,
} from './profiles.admin.types';
import {
  PROFILE_AUDIT_ACTIONS,
  PROFILE_RESOURCES_TYPE,
  logAudit,
  type PharmacyStatusAuditAction,
} from './profiles.audit';
import {
  ExtendedNutritionistProfileRow,
  toNutritionistProfileResponse,
  toPharmacyResponse,
} from './profiles.mappers';
import type {
  NutritionistProfileResponse,
  PharmacyResponse,
  ProfileAuditContext,
} from './profiles.types';

function auditContextFor(
  admin: ProfileAdminActor,
  auditContext: ProfileAuditContext,
) {
  return {
    userId: admin.id,
    ipAddress: auditContext.ipAddress,
    userAgent: auditContext.userAgent ?? null,
  };
}

export async function verifyNutritionistProfile(
  id: string,
  admin: ProfileAdminActor,
  auditContext: ProfileAuditContext,
  dependencies: ProfileAdminServiceDependencies,
): Promise<NutritionistProfileResponse> {
  const now = clockInstant(dependencies.clock);

  const profile = await db.transaction(async (tx) => {
    const current = await tx.orm.public.NutritionistProfile.where({
      id,
    })
      .include('user', (u) => u.select('email', 'status', 'image'))
      .include('receivedReviews', (r) =>
        r.where({ status: ReviewStatus.PUBLISHED }).avg('overallRating'),
      )
      .first();
    if (!current) {
      throw new NotFoundError('Profil nutritionniste');
    }
    if (current.isVerified) {
      throw new ConflictError('Profil nutritionniste déjà vérifié');
    }

    const updated = await tx.orm.public.NutritionistProfile.where({
      id: current.id,
      isVerified: false,
    })

      .update({
        isVerified: true,
        verifiedAt: now,
        verifiedById: admin.id,
      });
    if (!updated) {
      throw new ConflictError('Profil nutritionniste déjà vérifié');
    }

    await logAudit(
      {
        action: PROFILE_AUDIT_ACTIONS.NUTRITIONIST_VERIFIED,
        resource: {
          type: PROFILE_RESOURCES_TYPE.NUTRITIONIST,
          id: current.id,
        },
        metadata: {
          adminId: admin.id,
          adminName: admin.name ?? null,
          targetUserId: current.userId,
          professionalId: current.professionalId,
        },
      },
      auditContextFor(admin, auditContext),
      tx,
    );

    return {
      ...updated,
      user: current.user,
      receivedReviews: current.receivedReviews,
    };
  });

  return toNutritionistProfileResponse(
    profile as ExtendedNutritionistProfileRow,
  );
}

export async function approvePharmacyProfile(
  id: string,
  admin: ProfileAdminActor,
  auditContext: ProfileAuditContext,
  dependencies: ProfileAdminServiceDependencies,
): Promise<PharmacyResponse> {
  const now = clockInstant(dependencies.clock);

  const pharmacy = await db.transaction(async (tx) => {
    const current = await tx.orm.public.Pharmacy.where({
      id,
    }).first();
    if (!current) {
      throw new NotFoundError('Officine');
    }
    if (
      current.status === PharmacyStatus.ACTIVE ||
      current.approvedAt !== null ||
      current.approvedById !== null
    ) {
      throw new ConflictError('Officine déjà approuvée');
    }

    const { total } = await tx.orm.public.PharmacyMember.where({
      pharmacyId: id,
      isActive: true,
    }).aggregate((agg) => ({
      total: agg.count(),
    }));
    if (total === 0) {
      throw new BusinessRuleViolation(
        "Aucun membre actif n'est rattaché à cette officine",
        { rule: 'PHARMACY_ACTIVE_MEMBER_REQUIRED' },
      );
    }

    const updated = await tx.orm.public.Pharmacy.where({
      id: current.id,
      status: PharmacyStatus.PENDING,
      approvedAt: null,
      approvedById: null,
    }).update({
      status: PharmacyStatus.ACTIVE,
      approvedAt: now,
      approvedById: admin.id,
    });
    if (!updated) {
      throw new ConflictError('Officine déjà approuvée');
    }

    await logAudit(
      {
        action: PROFILE_AUDIT_ACTIONS.PHARMACY_APPROVED,
        resource: {
          type: PROFILE_RESOURCES_TYPE.PHARMACY,
          id: current.id,
        },
        metadata: {
          adminId: admin.id,
          adminName: admin.name ?? null,
        },
      },
      auditContextFor(admin, auditContext),
      tx,
    );

    return updated;
  });

  return toPharmacyResponse(pharmacy as PharmacyRow);
}

type PharmacyStatusChangeAction = 'activate' | 'suspend' | 'revoke';

type PharmacyStatusChange = {
  allowedFrom: readonly PharmacyStatus[];
  to: PharmacyStatus;
  action: PharmacyStatusAuditAction;
};

const PHARMACY_STATUS_CHANGES: Record<
  PharmacyStatusChangeAction,
  PharmacyStatusChange
> = {
  activate: {
    allowedFrom: [PharmacyStatus.SUSPENDED],
    to: PharmacyStatus.ACTIVE,
    action: PROFILE_AUDIT_ACTIONS.PHARMACY_ACTIVATED,
  },
  suspend: {
    allowedFrom: [PharmacyStatus.ACTIVE],
    to: PharmacyStatus.SUSPENDED,
    action: PROFILE_AUDIT_ACTIONS.PHARMACY_SUSPENDED,
  },
  revoke: {
    allowedFrom: [PharmacyStatus.ACTIVE, PharmacyStatus.SUSPENDED],
    to: PharmacyStatus.REVOKED,
    action: PROFILE_AUDIT_ACTIONS.PHARMACY_REVOKED,
  },
};

async function changePharmacyStatus(
  id: string,
  changeAction: PharmacyStatusChangeAction,
  admin: ProfileAdminActor,
  auditContext: ProfileAuditContext,
): Promise<PharmacyResponse> {
  const change = PHARMACY_STATUS_CHANGES[changeAction];

  const pharmacy = await db.transaction(async (tx) => {
    const current = await tx.orm.public.Pharmacy.where({ id }).first();
    if (!current) {
      throw new NotFoundError('Officine');
    }
    if (!change.allowedFrom.includes(current.status)) {
      throw new ConflictError(
        "Cette modification de statut n'est pas autorisée pour cette officine",
        { pharmacyId: id, from: current.status, to: change.to },
      );
    }

    const updatedCount = await tx.orm.public.Pharmacy.where({
      id: current.id,
      status: current.status,
    }).updateAndCount({ status: change.to });
    if (updatedCount === 0) {
      throw new ConflictError('Officine modifiée par une autre opération', {
        pharmacyId: id,
      });
    }

    await logAudit(
      {
        action: change.action,
        resource: {
          type: PROFILE_RESOURCES_TYPE.PHARMACY,
          id: current.id,
        },
        metadata: {
          adminId: admin.id,
          adminName: admin.name ?? null,
          previousStatus: current.status,
        },
      },
      auditContextFor(admin, auditContext),
      tx,
    );

    return current;
  });

  return toPharmacyResponse({
    ...pharmacy,
    status: change.to,
  } as PharmacyRow);
}

export function activatePharmacyProfile(
  id: string,
  admin: ProfileAdminActor,
  auditContext: ProfileAuditContext,
): Promise<PharmacyResponse> {
  return changePharmacyStatus(id, 'activate', admin, auditContext);
}

export function suspendPharmacyProfile(
  id: string,
  admin: ProfileAdminActor,
  auditContext: ProfileAuditContext,
): Promise<PharmacyResponse> {
  return changePharmacyStatus(id, 'suspend', admin, auditContext);
}

export function revokePharmacyProfile(
  id: string,
  admin: ProfileAdminActor,
  auditContext: ProfileAuditContext,
): Promise<PharmacyResponse> {
  return changePharmacyStatus(id, 'revoke', admin, auditContext);
}

export async function listNutritionistProfiles(
  query: ListNutritionistProfilesQuery,
): Promise<ListNutritionistProfilesResponse> {
  const limit = query.limit ?? QUERIES_LIMIT_DEFAULT;
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;

  let searchQuery = db.orm.public.NutritionistProfile;
  if (query.isVerified !== undefined) {
    searchQuery = searchQuery.where({
      isVerified: query.isVerified,
    });
  }

  if (query.search !== undefined) {
    searchQuery = searchQuery.where((profile) =>
      or(
        profile.firstName.ilike(`%${escapeLike(query.search as string)}%`),
        profile.lastName.ilike(`%${escapeLike(query.search as string)}%`),
        profile.professionalId.ilike(`%${escapeLike(query.search as string)}%`),
        profile.city.ilike(`%${escapeLike(query.search as string)}%`),
      ),
    );
  }

  const ordered = searchQuery.orderBy([
    (profile) => profile.createdAt.desc(),
    (profile) => profile.id.desc(),
  ]);
  const paginatedQuery = cursor
    ? ordered.cursor({ createdAt: cursor.createdAt, id: cursor.id })
    : ordered;

  const [rows, totals] = await Promise.all([
    paginatedQuery
      .include('user', (u) => u.select('email', 'image', 'status'))
      .include('receivedReviews', (r) =>
        r.where({ status: ReviewStatus.PUBLISHED }).avg('overallRating'),
      )
      .limit(limit + 1)
      .all(),
    searchQuery.aggregate((aggregate) => ({
      total: aggregate.count(),
    })),
  ]);

  const profiles = rows.slice(0, limit);
  const last = profiles[profiles.length - 1];

  return {
    profiles: profiles.map((row) =>
      toNutritionistProfileResponse(row as ExtendedNutritionistProfileRow),
    ),
    nextCursor:
      rows.length > limit && last
        ? encodeCursor({ createdAt: last.createdAt, id: last.id })
        : null,
    pagination: { limit, total: totals.total },
  };
}

export async function listPharmacies(
  query: ListPharmaciesQuery,
): Promise<ListPharmaciesResponse> {
  const limit = query.limit ?? QUERIES_LIMIT_DEFAULT;
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;

  let searchQuery = db.orm.public.Pharmacy;

  if (query.status !== undefined) {
    searchQuery = searchQuery.where({
      status: query.status,
    });
  }

  if (query.search !== undefined) {
    searchQuery = searchQuery.where((p) =>
      or(
        p.name.ilike(`%${escapeLike(query.search as string)}%`),
        p.contactEmail.ilike(`%${escapeLike(query.search as string)}%`),
        p.phoneNumber.ilike(`%${escapeLike(query.search as string)}%`),
        p.city.ilike(`%${escapeLike(query.search as string)}%`),
      ),
    );
  }

  const ordered = searchQuery.orderBy([
    (p) => p.createdAt.desc(),
    (p) => p.id.desc(),
  ]);

  const [rows, totals] = await Promise.all([
    (cursor
      ? ordered.cursor({ createdAt: cursor.createdAt, id: cursor.id })
      : ordered
    )
      .limit(limit + 1)
      .all(),
    searchQuery.aggregate((aggregate) => ({
      total: aggregate.count(),
    })),
  ]);

  const pharmacies = rows.slice(0, limit);
  const last = pharmacies[pharmacies.length - 1];

  return {
    pharmacies: pharmacies.map((row) => toPharmacyResponse(row as PharmacyRow)),
    nextCursor:
      rows.length > limit && last
        ? encodeCursor({ createdAt: last.createdAt, id: last.id })
        : null,
    pagination: { limit, total: totals.total },
  };
}
