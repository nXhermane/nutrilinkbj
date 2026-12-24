#!/usr/bin/env -S node
import { Migration, MigrationCLI, sql } from '@prisma/orm-postgres/migration';

import type { Contract as End } from '../../snapshots/7b87581e4081f6d63dd53d577a2adb0dabb44c9a4a24e17481252a47dc18e98f/contract';
import endContract from '../../snapshots/7b87581e4081f6d63dd53d577a2adb0dabb44c9a4a24e17481252a47dc18e98f/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/12d85c0e3f0ea7afbf8b333739ebdd38c47d46bab7a2fd10eec49112328b662b/contract';
import startContract from '../../snapshots/12d85c0e3f0ea7afbf8b333739ebdd38c47d46bab7a2fd10eec49112328b662b/contract.json' with { type: 'json' };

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
