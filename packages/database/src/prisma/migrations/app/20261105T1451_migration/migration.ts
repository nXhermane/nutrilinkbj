#!/usr/bin/env -S node
import { Migration, MigrationCLI, sql } from '@prisma/orm-postgres/migration';

import type { Contract as End } from '../../snapshots/6075cc657b873f612be279767bc28c64b1c95214759af2d50f2cd18a4b7baf21/contract';
import endContract from '../../snapshots/6075cc657b873f612be279767bc28c64b1c95214759af2d50f2cd18a4b7baf21/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/37828cb0691df4bcd6253a032389bc91017d3eb761209279b849a2f63c89e8f9/contract';
import startContract from '../../snapshots/37828cb0691df4bcd6253a032389bc91017d3eb761209279b849a2f63c89e8f9/contract.json' with { type: 'json' };

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropCheckConstraint({
        schema: 'public',
        table: 'missions',
        constraint: 'missions_status_check_11cf41bd',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'accounts',
        column: 'access_token_expires_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'accounts',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'accounts',
        column: 'refresh_token_expires_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'accounts',
        column: 'updated_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'applications',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'applications',
        column: 'decided_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'audit_logs',
        column: 'timestamp',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'backup_runs',
        column: 'backup_date',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'consultation_reports',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'consultation_reports',
        column: 'locked_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'consultation_reports',
        column: 'updated_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'disputes',
        column: 'closed_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'disputes',
        column: 'opened_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'invitations',
        column: 'createdAt',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'invitations',
        column: 'expiresAt',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'invitations',
        column: 'usedAt',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'job_runs',
        column: 'finished_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'job_runs',
        column: 'started_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'meal_plan_versions',
        column: 'approved_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'meal_plan_versions',
        column: 'uploaded_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'meal_plans',
        column: 'available_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'meal_plans',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'meal_plans',
        column: 'first_delivered_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'meal_plans',
        column: 'updated_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'mission_messages',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'mission_messages',
        column: 'read_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'missions',
        column: 'applications_deadline',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'missions',
        column: 'assigned_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'missions',
        column: 'closed_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'missions',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'missions',
        column: 'pickup_completed_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'missions',
        column: 'pickup_date',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'missions',
        column: 'pickup_expiration_date',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'missions',
        column: 'submission_deadline',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'missions',
        column: 'updated_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'notifications',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'notifications',
        column: 'read_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'nutritionist_profiles',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'nutritionist_profiles',
        column: 'updated_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'nutritionist_profiles',
        column: 'verified_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'patient_transfers',
        column: 'completed_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'patient_transfers',
        column: 'requested_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'patients',
        column: 'consent_recorded_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'patients',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'patients',
        column: 'updated_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'payments',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'payments',
        column: 'paid_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'pharmacies',
        column: 'approved_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'pharmacies',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'pharmacies',
        column: 'updated_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'pharmacy_members',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'print_logs',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'print_logs',
        column: 'delivered_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'push_tokens',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'push_tokens',
        column: 'updated_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'report_attachments',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'revenue_splits',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'revenue_splits',
        column: 'paid_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'reviews',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'sessions',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'sessions',
        column: 'expires_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'sessions',
        column: 'updated_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'two_factors',
        column: 'locked_until',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'users',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'users',
        column: 'deleted_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'users',
        column: 'last_login_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'users',
        column: 'updated_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'verifications',
        column: 'created_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'verifications',
        column: 'expires_at',
        type: 'timestamptz(3)',
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'verifications',
        column: 'updated_at',
        type: 'timestamptz(3)',
      }),
      this.removeStoredValue({
        schema: 'public',
        table: 'missions',
        column: 'status',
        value: 'EXECUTOR_ASSIGNED',
        codecRef: { codecId: 'pg/text@1' },
        enumValue: {
          namespaceId: 'public',
          enum: 'MissionStatus',
          member: 'EXECUTOR_ASSIGNED',
        },
      }),
      this.removeStoredValue({
        schema: 'public',
        table: 'missions',
        column: 'status',
        value: 'COMPLETED',
        codecRef: { codecId: 'pg/text@1' },
        enumValue: {
          namespaceId: 'public',
          enum: 'MissionStatus',
          member: 'COMPLETED',
        },
      }),
      this.removeStoredValue({
        schema: 'public',
        table: 'missions',
        column: 'status',
        value: 'SWITCHED_TO_PRIVATE',
        codecRef: { codecId: 'pg/text@1' },
        enumValue: {
          namespaceId: 'public',
          enum: 'MissionStatus',
          member: 'SWITCHED_TO_PRIVATE',
        },
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'missions',
        constraint: 'missions_status_check_39415308',
        expression: sql`"status" IN ('OPEN', 'APPLICATIONS_RECEIVED', 'AWAITING_REPORT', 'IN_PROGRESS', 'PLAN_SUBMITTED', 'PLAN_VALIDATED', 'AVAILABLE_IN_PHARMACY', 'PICKED_UP', 'CANCELLED', 'EXPIRED', 'IN_DISPUTE')`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
