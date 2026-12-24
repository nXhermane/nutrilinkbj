#!/usr/bin/env -S node
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

import type { Contract as End } from '../../snapshots/9264cd786038622e304f915f93e512dc6ff4b4e9b7353ad9e06fa77ef46c74b3/contract';
import endContract from '../../snapshots/9264cd786038622e304f915f93e512dc6ff4b4e9b7353ad9e06fa77ef46c74b3/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/bb0fcb23c78ab6bf82a2608bc7cf7fb06b2160993ec6c9d16675f5ac6e362e06/contract';
import startContract from '../../snapshots/bb0fcb23c78ab6bf82a2608bc7cf7fb06b2160993ec6c9d16675f5ac6e362e06/contract.json' with { type: 'json' };

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropConstraint({
        schema: 'public',
        table: 'invitations',
        constraint: 'invitations_userId_key',
      }),
      this.dropNotNull({
        schema: 'public',
        table: 'pharmacies',
        column: 'contact_email',
      }),
      this.dropNotNull({ schema: 'public', table: 'users', column: 'name' }),
      this.createIndex({
        schema: 'public',
        table: 'invitations',
        index: 'invitations_userId_idx_a489d58a',
        columns: ['userId'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
