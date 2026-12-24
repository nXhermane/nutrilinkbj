#!/usr/bin/env -S node
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

import type { Contract as Start } from '../../snapshots/47036a353d14c0a05fb760176182521f81887e58f528f17b06893d123bda058f/contract';
import startContract from '../../snapshots/47036a353d14c0a05fb760176182521f81887e58f528f17b06893d123bda058f/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/d84f09f342c99e36a394d103a56b78c5125524caa1928bec1a98dc3ad31352e4/contract';
import endContract from '../../snapshots/d84f09f342c99e36a394d103a56b78c5125524caa1928bec1a98dc3ad31352e4/contract.json' with { type: 'json' };

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.alterColumnType({
        schema: 'public',
        table: 'accounts',
        column: 'updated_at',
        type: 'timestamptz',
        operationClass: 'widening',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'sessions',
        column: 'updated_at',
        type: 'timestamptz',
        operationClass: 'widening',
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
