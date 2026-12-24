#!/usr/bin/env -S node
import { Migration, MigrationCLI, sql } from '@prisma/orm-postgres/migration';

import type { Contract as End } from '../../snapshots/956fb832bd9088a430d3460fa313791113dfa459ed228e0152e745e9aa9deff1/contract';
import endContract from '../../snapshots/956fb832bd9088a430d3460fa313791113dfa459ed228e0152e745e9aa9deff1/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/9374d09115c867264953504c1b86d532937f8bccd33142747bbd2c6b3e55aca1/contract';
import startContract from '../../snapshots/9374d09115c867264953504c1b86d532937f8bccd33142747bbd2c6b3e55aca1/contract.json' with { type: 'json' };

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropCheckConstraint({
        schema: 'public',
        table: 'notifications',
        constraint: 'notifications_type_check_290587d4',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'notifications',
        constraint: 'notifications_type_check_38a6ba46',
        expression: sql`"type" IN ('MISSION_OPENED', 'MISSION_CANCELLED', 'MISSION_MESSAGE_RECEIVED', 'APPLICATION_RECEIVED', 'APPLICATION_ACCEPTED', 'APPLICATION_REJECTED', 'REPORT_REQUIRED', 'PLAN_SUBMITTED', 'PLAN_VALIDATED', 'PLAN_REJECTED', 'PLAN_AVAILABLE', 'PLAN_REVOKED', 'PICKUP_CONFIRMED', 'PAYMENT_PROCESSED', 'ACCOUNT_SUSPENDED', 'ACCOUNT_REVOKED')`,
      }),
      this.createIndex({
        schema: 'public',
        table: 'mission_messages',
        index: 'mission_messages_mission_id_read_at_idx_1aaed446',
        columns: ['mission_id', 'read_at'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
