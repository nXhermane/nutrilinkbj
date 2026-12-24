#!/usr/bin/env -S node
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

import type { Contract as End } from '../../snapshots/84b7fda85deafa38f370e1ed532a762bc0ed3e1508e798b140c575027f4d1ec9/contract';
import endContract from '../../snapshots/84b7fda85deafa38f370e1ed532a762bc0ed3e1508e798b140c575027f4d1ec9/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/d70c9aa08b7ee1327d9420e62b1565d3c9f8b7d5e975970a66e2a17a281bbfee/contract';
import startContract from '../../snapshots/d70c9aa08b7ee1327d9420e62b1565d3c9f8b7d5e975970a66e2a17a281bbfee/contract.json' with { type: 'json' };

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'invitations',
        column: col('revokedAt', 'timestamptz', {
          codecRef: { codecId: 'pg/timestamptz-temporal@1' },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
