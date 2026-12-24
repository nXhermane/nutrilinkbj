#!/usr/bin/env -S node
import { Migration, MigrationCLI, sql } from '@prisma/orm-postgres/migration';

import type { Contract as End } from '../../snapshots/7b87581e4081f6d63dd53d577a2adb0dabb44c9a4a24e17481252a47dc18e98f/contract';
import endContract from '../../snapshots/7b87581e4081f6d63dd53d577a2adb0dabb44c9a4a24e17481252a47dc18e98f/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/d84f09f342c99e36a394d103a56b78c5125524caa1928bec1a98dc3ad31352e4/contract';
import startContract from '../../snapshots/d84f09f342c99e36a394d103a56b78c5125524caa1928bec1a98dc3ad31352e4/contract.json' with { type: 'json' };

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropConstraint({
        schema: 'public',
        table: 'notifications',
        constraint: 'notifications_deduplication_key_key',
      }),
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
        constraint: 'notifications_type_check_a39a2871',
        expression: sql`"type" IN ('MISSION_OPENED', 'MISSION_CANCELLED', 'APPLICATION_RECEIVED', 'APPLICATION_ACCEPTED', 'APPLICATION_REJECTED', 'EXECUTOR_ASSIGNED', 'REPORT_REQUIRED', 'PLAN_SUBMITTED', 'PLAN_VALIDATED', 'PLAN_AVAILABLE', 'PICKUP_CONFIRMED', 'PAYMENT_PROCESSED')`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
