import { db } from '../lib/db';
import { env } from '../lib/env';
import { assertLocalDatabaseUrl, seedDemoAccounts } from './seed-demo-accounts';
import { seedDemoMissions } from './seed-demo-missions';

export {
  assertLocalDatabaseUrl,
  DEMO_ADMIN,
  DEMO_NUTRITIONISTS,
  DEMO_PHARMACIES,
  DEMO_PHARMACY_MEMBERS,
} from './seed-demo-accounts';

export async function seedLocalDemo(): Promise<number> {
  if (env.NODE_ENV !== 'development') {
    throw new Error(
      'Le seed de démonstration est réservé à NODE_ENV=development.',
    );
  }
  assertLocalDatabaseUrl(env.DATABASE_URL);

  const { count, missionCount } = await db.transaction(async (tx) => {
    const accountCount = await seedDemoAccounts(tx);
    const createdMissions = await seedDemoMissions(tx);

    return { count: accountCount, missionCount: createdMissions };
  });

  return count + missionCount;
}

async function main(): Promise<number> {
  try {
    const count = await seedLocalDemo();
    console.log(
      `${count} entités fictives sont prêtes (comptes, officines et missions).`,
    );
    return 0;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Seed de démonstration refusé : ${message}`);
    return 1;
  }
}

if (import.meta.main) {
  main().then((code) => {
    process.exit(code);
  });
}
