#!/usr/bin/env -S node
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

import type { Contract as Start } from '../../snapshots/84b7fda85deafa38f370e1ed532a762bc0ed3e1508e798b140c575027f4d1ec9/contract';
import startContract from '../../snapshots/84b7fda85deafa38f370e1ed532a762bc0ed3e1508e798b140c575027f4d1ec9/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/9374d09115c867264953504c1b86d532937f8bccd33142747bbd2c6b3e55aca1/contract';
import endContract from '../../snapshots/9374d09115c867264953504c1b86d532937f8bccd33142747bbd2c6b3e55aca1/contract.json' with { type: 'json' };

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.alterColumnType({
        schema: 'public',
        table: 'verifications',
        column: 'updated_at',
        type: 'timestamptz',
        operationClass: 'widening',
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
