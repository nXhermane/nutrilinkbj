import { createDb } from '@nutrilink/database';

import { env } from './env';

export const db = createDb({ url: env.DATABASE_URL });

export type DbClient =
  | typeof db
  | Parameters<Parameters<typeof db.transaction>[0]>[0];
