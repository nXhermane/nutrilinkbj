#!/usr/bin/env -S node
import { Migration, MigrationCLI, sql } from '@prisma/orm-postgres/migration';

import type { Contract as Start } from '../../snapshots/9264cd786038622e304f915f93e512dc6ff4b4e9b7353ad9e06fa77ef46c74b3/contract';
import startContract from '../../snapshots/9264cd786038622e304f915f93e512dc6ff4b4e9b7353ad9e06fa77ef46c74b3/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/37828cb0691df4bcd6253a032389bc91017d3eb761209279b849a2f63c89e8f9/contract';
import endContract from '../../snapshots/37828cb0691df4bcd6253a032389bc91017d3eb761209279b849a2f63c89e8f9/contract.json' with { type: 'json' };

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropConstraint({
        schema: 'public',
        table: 'pharmacy_members',
        constraint: 'pharmacy_members_pharmacy_id_user_id_key',
      }),
      this.dropColumn({
        schema: 'public',
        table: 'accounts',
        column: 'provider_ia',
      }),
      this.dropIndex({
        schema: 'public',
        table: 'pharmacy_members',
        index: 'pharmacy_members_user_id_idx_6c952402',
      }),
      this.addColumnWithTemporaryDefault({
        schema: 'public',
        table: 'accounts',
        column: 'provider_id',
        type: 'text',
        temporaryDefault: sql`''`,
      }),
      this.addUnique({
        schema: 'public',
        table: 'pharmacy_members',
        constraint: 'pharmacy_members_user_id_key',
        columns: ['user_id'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
