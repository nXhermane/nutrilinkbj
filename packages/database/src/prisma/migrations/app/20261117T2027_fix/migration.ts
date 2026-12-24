#!/usr/bin/env -S node
import { Migration, MigrationCLI, sql } from '@prisma/orm-postgres/migration';

import type { Contract as Start } from '../../snapshots/7b87581e4081f6d63dd53d577a2adb0dabb44c9a4a24e17481252a47dc18e98f/contract';
import startContract from '../../snapshots/7b87581e4081f6d63dd53d577a2adb0dabb44c9a4a24e17481252a47dc18e98f/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/27d94249b1b1363d7ce0ed92e998f5a6a6ce293ec6350f8b2d559dfa6d9beba7/contract';
import endContract from '../../snapshots/27d94249b1b1363d7ce0ed92e998f5a6a6ce293ec6350f8b2d559dfa6d9beba7/contract.json' with { type: 'json' };

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropCheckConstraint({
        schema: 'public',
        table: 'notifications',
        constraint: 'notifications_type_check_a39a2871',
      }),
      this.removeStoredValue({
        schema: 'public',
        table: 'notifications',
        column: 'type',
        value: 'EXECUTOR_ASSIGNED',
        codecRef: { codecId: 'pg/text@1' },
        enumValue: {
          namespaceId: 'public',
          enum: 'NotificationType',
          member: 'EXECUTOR_ASSIGNED',
        },
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'notifications',
        constraint: 'notifications_type_check_16085223',
        expression: sql`"type" IN ('MISSION_OPENED', 'MISSION_CANCELLED', 'APPLICATION_RECEIVED', 'APPLICATION_ACCEPTED', 'APPLICATION_REJECTED', 'REPORT_REQUIRED', 'PLAN_SUBMITTED', 'PLAN_VALIDATED', 'PLAN_AVAILABLE', 'PICKUP_CONFIRMED', 'PAYMENT_PROCESSED')`,
      }),
      this.addUnique({
        schema: 'public',
        table: 'notifications',
        constraint: 'notifications_deduplication_key_key',
        columns: ['deduplication_key'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
