import { and } from '@nutrilink/database';
import { UserRole, UserStatus } from '@nutrilink/database/enums';

import { DbClient } from '../../lib/db';

export async function listVerifiedUserIds(
  client: DbClient,
  userIds: string[],
): Promise<Set<string>> {
  if (userIds.length === 0) return new Set<string>();

  const [verifiedNutritionists, memberships] = await Promise.all([
    client.orm.public.NutritionistProfile.where((profile) =>
      and(profile.userId.in(userIds), profile.isVerified.eq(true)),
    )
      .select('userId')
      .all(),
    client.orm.public.PharmacyMember.where((membership) =>
      and(membership.userId.in(userIds), membership.isActive.eq(true)),
    )
      .select('userId')
      .include('pharmacy', (pharmacy) =>
        pharmacy.select('approvedAt', 'approvedById'),
      )
      .all(),
  ]);

  const verified = new Set<string>(
    verifiedNutritionists.map((profile) => profile.userId),
  );

  for (const membership of memberships) {
    if (
      membership.pharmacy?.approvedAt !== null &&
      membership.pharmacy?.approvedById !== null
    ) {
      verified.add(membership.userId);
    }
  }

  return verified;
}

export async function countPendingVerifications(
  client: DbClient,
): Promise<number> {
  const aggregate = await client.orm.public.NutritionistProfile.where({
    isVerified: false,
  }).aggregate((p) => ({ total: p.count() }));

  return aggregate.total;
}

export async function listUserIdsForNutritionistProfiles(
  client: DbClient,
  profileIds: string[],
): Promise<string[]> {
  if (profileIds.length === 0) return [];

  const profiles = await client.orm.public.NutritionistProfile.where((p) =>
    p.id.in(profileIds),
  )
    .select('userId')
    .all();

  return profiles.map((profile) => profile.userId);
}

export async function incrementTotalExecutedMissions(
  client: DbClient,
  profileId: string,
): Promise<void> {
  const query = client.sql.public.nutritionist_profiles
    .update((profile, fns) => ({
      total_executed_missions:
        fns.raw`${profile.total_executed_missions} + 1`.returns('pg/int4@1'),
    }))
    .where((profile, fns) => fns.eq(profile.id, profileId))
    .build();

  await client.execute(query);
}

export async function listNotifiableNutritionistUserIds(
  client: DbClient,
): Promise<string[]> {
  const profiles = await client.orm.public.NutritionistProfile.where((p) =>
    and(
      p.isVerified.eq(true),
      p.isAvailable.eq(true),
      p.user.some((user) =>
        and(
          user.role.eq(UserRole.NUTRITIONIST),
          user.status.eq(UserStatus.ACTIVE),
        ),
      ),
    ),
  )
    .select('userId')
    .all();

  return profiles.map((profile) => profile.userId);
}
