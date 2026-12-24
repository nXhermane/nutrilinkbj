#!/usr/bin/env -S node
import { Migration, MigrationCLI, sql } from '@prisma/orm-postgres/migration';

import type { Contract as End } from '../../snapshots/12d85c0e3f0ea7afbf8b333739ebdd38c47d46bab7a2fd10eec49112328b662b/contract';
import endContract from '../../snapshots/12d85c0e3f0ea7afbf8b333739ebdd38c47d46bab7a2fd10eec49112328b662b/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/d84f09f342c99e36a394d103a56b78c5125524caa1928bec1a98dc3ad31352e4/contract';
import startContract from '../../snapshots/d84f09f342c99e36a394d103a56b78c5125524caa1928bec1a98dc3ad31352e4/contract.json' with { type: 'json' };

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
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
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
