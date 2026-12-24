#!/usr/bin/env -S node
import { Migration, MigrationCLI, sql } from '@prisma/orm-postgres/migration';

import type { Contract as End } from '../../snapshots/27d94249b1b1363d7ce0ed92e998f5a6a6ce293ec6350f8b2d559dfa6d9beba7/contract';
import endContract from '../../snapshots/27d94249b1b1363d7ce0ed92e998f5a6a6ce293ec6350f8b2d559dfa6d9beba7/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/d84f09f342c99e36a394d103a56b78c5125524caa1928bec1a98dc3ad31352e4/contract';
import startContract from '../../snapshots/d84f09f342c99e36a394d103a56b78c5125524caa1928bec1a98dc3ad31352e4/contract.json' with { type: 'json' };

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropCheckConstraint({
        schema: 'public',
        table: 'notifications',
        constraint: 'notifications_type_check_9bb6bae1',
      }),
      this.addRequiredColumnToEmptyTable({
        schema: 'public',
        table: 'disputes',
        column: 'previous_mission_status',
        type: 'text',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'disputes',
        constraint: 'disputes_previous_mission_status_check_788e931b',
        expression: sql`"previous_mission_status" IN ('OPEN', 'APPLICATIONS_RECEIVED', 'AWAITING_REPORT', 'IN_PROGRESS', 'PLAN_SUBMITTED', 'PLAN_VALIDATED', 'AVAILABLE_IN_PHARMACY', 'PICKED_UP', 'CANCELLED', 'EXPIRED', 'IN_DISPUTE')`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'notifications',
        constraint: 'notifications_type_check_16085223',
        expression: sql`"type" IN ('MISSION_OPENED', 'MISSION_CANCELLED', 'APPLICATION_RECEIVED', 'APPLICATION_ACCEPTED', 'APPLICATION_REJECTED', 'REPORT_REQUIRED', 'PLAN_SUBMITTED', 'PLAN_VALIDATED', 'PLAN_AVAILABLE', 'PICKUP_CONFIRMED', 'PAYMENT_PROCESSED')`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
