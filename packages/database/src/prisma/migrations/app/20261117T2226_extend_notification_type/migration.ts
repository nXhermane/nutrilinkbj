#!/usr/bin/env -S node
import { Migration, MigrationCLI, sql } from '@prisma/orm-postgres/migration';

import type { Contract as Start } from '../../snapshots/27d94249b1b1363d7ce0ed92e998f5a6a6ce293ec6350f8b2d559dfa6d9beba7/contract';
import startContract from '../../snapshots/27d94249b1b1363d7ce0ed92e998f5a6a6ce293ec6350f8b2d559dfa6d9beba7/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/d70c9aa08b7ee1327d9420e62b1565d3c9f8b7d5e975970a66e2a17a281bbfee/contract';
import endContract from '../../snapshots/d70c9aa08b7ee1327d9420e62b1565d3c9f8b7d5e975970a66e2a17a281bbfee/contract.json' with { type: 'json' };

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropCheckConstraint({
        schema: 'public',
        table: 'notifications',
        constraint: 'notifications_type_check_16085223',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'notifications',
        constraint: 'notifications_type_check_290587d4',
        expression: sql`"type" IN ('MISSION_OPENED', 'MISSION_CANCELLED', 'APPLICATION_RECEIVED', 'APPLICATION_ACCEPTED', 'APPLICATION_REJECTED', 'REPORT_REQUIRED', 'PLAN_SUBMITTED', 'PLAN_VALIDATED', 'PLAN_REJECTED', 'PLAN_AVAILABLE', 'PLAN_REVOKED', 'PICKUP_CONFIRMED', 'PAYMENT_PROCESSED', 'ACCOUNT_SUSPENDED', 'ACCOUNT_REVOKED')`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
