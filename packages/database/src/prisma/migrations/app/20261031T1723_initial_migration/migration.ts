#!/usr/bin/env -S node
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

import type { Contract as End } from '../../snapshots/117320397fc78f77138f9d8348a0d350c8d468d102568f8a31fd155f286ed61d/contract';
import endContract from '../../snapshots/117320397fc78f77138f9d8348a0d350c8d468d102568f8a31fd155f286ed61d/contract.json' with { type: 'json' };

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createTable({
        schema: 'public',
        table: 'account',
        columns: [
          col('accessToken', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('accessTokenExpiresAt', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('accountId', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('idToken', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('password', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('providerId', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('refreshToken', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('refreshTokenExpiresAt', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('scope', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('userId', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'applications',
        columns: [
          col('cover_note', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('decided_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('mission_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('nutritionist_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('proposed_price', 'int4', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('rating_snapshot', 'numeric(3,2)', {
            notNull: true,
            codecRef: {
              codecId: 'pg/numeric@1',
              typeParams: { precision: 3, scale: 2 },
            },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('SUBMITTED'),
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'applications_status_check_bc9a5b0f',
            sql`"status" IN ('SUBMITTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'audit_logs',
        columns: [
          col('action', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('ip_address', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('metadata', 'json', { codecRef: { codecId: 'pg/json@1' } }),
          col('resource', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('resource_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('timestamp', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('user_agent', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('user_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'backup_runs',
        columns: [
          col('backup_date', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('duration_ms', 'int4', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('error_details', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('sha256_checksum', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('size_bytes', 'int8', {
            notNull: true,
            codecRef: { codecId: 'pg/int8@1' },
          }),
          col('status', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('storage_uri', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'backup_runs_status_check_2c0988d8',
            sql`"status" IN ('SUCCESS', 'FAILURE', 'PARTIAL')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'consultation_reports',
        columns: [
          col('allergies_intolerances', 'text[]', {
            notNull: true,
            default: lit([]),
            codecRef: { codecId: 'pg/text@1', many: true },
          }),
          col('associated_pathologies', 'text[]', {
            notNull: true,
            default: lit([]),
            codecRef: { codecId: 'pg/text@1', many: true },
          }),
          col('bmi', 'numeric(4,2)', {
            notNull: true,
            codecRef: {
              codecId: 'pg/numeric@1',
              typeParams: { precision: 4, scale: 2 },
            },
          }),
          col('clinical_observations', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('cultural_restrictions', 'text', {
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('dietary_budget_tier', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('height_cm', 'int4', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('locked_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('patient_age', 'int4', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('patient_gender', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('patient_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('prescriber_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('previous_plan_ids', 'text[]', {
            notNull: true,
            default: lit([]),
            codecRef: { codecId: 'pg/text@1', many: true },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('DRAFT'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('therapeutic_objectives', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updated_at', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('weight_kg', 'numeric(5,2)', {
            notNull: true,
            codecRef: {
              codecId: 'pg/numeric@1',
              typeParams: { precision: 5, scale: 2 },
            },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'consultation_reports_allergies_intolerances_elem_not_n_4a6d1696',
            sql`array_position("allergies_intolerances", NULL) IS NULL`,
          ),
          checkExpression(
            'consultation_reports_associated_pathologies_elem_not_n_da761f2b',
            sql`array_position("associated_pathologies", NULL) IS NULL`,
          ),
          checkExpression(
            'consultation_reports_dietary_budget_tier_check_0eea51a5',
            sql`"dietary_budget_tier" IN ('VERY_LOW', 'LOW', 'MEDIUM', 'HIGH')`,
          ),
          checkExpression(
            'consultation_reports_patient_gender_check_4c5114d4',
            sql`"patient_gender" IN ('MALE', 'FEMALE', 'OTHER')`,
          ),
          checkExpression(
            'consultation_reports_previous_plan_ids_elem_not_null_e9041ffc',
            sql`array_position("previous_plan_ids", NULL) IS NULL`,
          ),
          checkExpression(
            'consultation_reports_status_check_23ab440e',
            sql`"status" IN ('DRAFT', 'SUBMITTED', 'LOCKED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'disputes',
        columns: [
          col('arbitrated_by_id', 'text', {
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('closed_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('description', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('has_refund_impact', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('mission_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('opened_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('opened_by_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('reason', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('resolution_summary', 'text', {
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('OPEN'),
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'disputes_reason_check_cf44c290',
            sql`"reason" IN ('SUBMISSION_DELAY', 'UNSUITABLE_PLAN', 'QUALITY_ISSUE', 'PAYMENT_CONTESTATION', 'OTHER')`,
          ),
          checkExpression(
            'disputes_status_check_0cd47f74',
            sql`"status" IN ('OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'job_runs',
        columns: [
          col('duration_ms', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('error_details', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('finished_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('processed_count', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('started_at', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('status', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('task_name', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'job_runs_status_check_2c0988d8',
            sql`"status" IN ('SUCCESS', 'FAILURE', 'PARTIAL')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'meal_plan_versions',
        columns: [
          col('approved_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('file_size_bytes', 'int4', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('meal_plan_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('raw_file_path', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('rejection_reason', 'text', {
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('sha256_checksum', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('PROCESSING'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('uploaded_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('uploaded_by_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('version', 'int4', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('watermarked_file_path', 'text', {
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'meal_plan_versions_status_check_1314bdcc',
            sql`"status" IN ('PROCESSING', 'WATERMARKED', 'ACCEPTED', 'REJECTED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'meal_plans',
        columns: [
          col('active_version_number', 'int4', {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('available_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('first_delivered_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('mission_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('plan_number', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('qr_hmac_signature', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('UPLOADED'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updated_at', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'meal_plans_status_check_60119198',
            sql`"status" IN ('UPLOADED', 'WATERMARKED', 'VALIDATED', 'AVAILABLE', 'DELIVERED', 'REVOKED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'mission_messages',
        columns: [
          col('content', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('is_read', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('mission_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('read_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('sender_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'missions',
        columns: [
          col('applications_deadline', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('assigned_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('closed_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('executor_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('fixed_fee', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('mission_number', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('patient_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('pickup_completed_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('pickup_date', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('pickup_expiration_date', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('prescriber_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('report_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('special_instructions', 'text', {
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('OPEN'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('submission_deadline', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('type', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updated_at', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('withdrawal_code', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'missions_status_check_11cf41bd',
            sql`"status" IN ('OPEN', 'APPLICATIONS_RECEIVED', 'EXECUTOR_ASSIGNED', 'AWAITING_REPORT', 'IN_PROGRESS', 'PLAN_SUBMITTED', 'PLAN_VALIDATED', 'AVAILABLE_IN_PHARMACY', 'PICKED_UP', 'COMPLETED', 'SWITCHED_TO_PRIVATE', 'CANCELLED', 'EXPIRED', 'IN_DISPUTE')`,
          ),
          checkExpression(
            'missions_type_check_1d386f6e',
            sql`"type" IN ('PUBLIC', 'PRIVATE')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'notifications',
        columns: [
          col('body', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('deduplication_key', 'text', {
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('is_read', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('push_error', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('push_status', 'text', {
            notNull: true,
            default: lit('PENDING'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('read_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('recipient_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('target_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('target_type', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('title', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('type', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'notifications_push_status_check_437f1d89',
            sql`"push_status" IN ('PENDING', 'SENT', 'FAILED')`,
          ),
          checkExpression(
            'notifications_type_check_9bb6bae1',
            sql`"type" IN ('MISSION_OPENED', 'APPLICATION_RECEIVED', 'APPLICATION_ACCEPTED', 'APPLICATION_REJECTED', 'REPORT_REQUIRED', 'PLAN_SUBMITTED', 'PLAN_VALIDATED', 'PLAN_AVAILABLE', 'PICKUP_CONFIRMED', 'PAYMENT_PROCESSED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'nutritionist_profiles',
        columns: [
          col('biography', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('city', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('default_fee', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('first_name', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('is_available', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('is_verified', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('last_name', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('office_address', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('phone_number', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('professional_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('specialties', 'text[]', {
            notNull: true,
            default: lit([]),
            codecRef: { codecId: 'pg/text@1', many: true },
          }),
          col('total_executed_missions', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('updated_at', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('user_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('verified_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('verified_by_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'nutritionist_profiles_specialties_elem_not_null_f2225037',
            sql`array_position("specialties", NULL) IS NULL`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'patient_transfers',
        columns: [
          col('completed_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('from_nutritionist_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('patient_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('reason', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('requested_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('PENDING'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('to_nutritionist_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'patient_transfers_status_check_25011b91',
            sql`"status" IN ('PENDING', 'ACCEPTED', 'REJECTED', 'COMPLETED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'patients',
        columns: [
          col('consent_given', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('consent_recorded_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('pseudonym', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('referring_nutritionist_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('ACTIVE'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('unique_number', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updated_at', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'patients_status_check_aef30f3b',
            sql`"status" IN ('ACTIVE', 'ARCHIVED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'payments',
        columns: [
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('fixed_rules', 'json', {
            notNull: true,
            codecRef: { codecId: 'pg/json@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('is_reprint', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('mission_fee', 'int4', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('mission_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('paid_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('payment_method', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('pharmacy_fee', 'int4', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('pharmacy_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('platform_fee', 'int4', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('printing_fee', 'int4', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('receipt_reference', 'text', {
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('PENDING'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('total_amount', 'int4', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'payments_payment_method_check_8317b6e5',
            sql`"payment_method" IN ('CASH', 'CARD', 'MOBILE_MONEY')`,
          ),
          checkExpression(
            'payments_status_check_921dab24',
            sql`"status" IN ('PENDING', 'PAID', 'DISTRIBUTED', 'REFUNDED', 'DISPUTED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'pharmacies',
        columns: [
          col('address', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('approved_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('approved_by_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('city', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('contact_email', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('license_number', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('name', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('phone_number', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('region', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('PENDING'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updated_at', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'pharmacies_status_check_ef341ec4',
            sql`"status" IN ('PENDING', 'ACTIVE', 'SUSPENDED', 'REVOKED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'pharmacy_members',
        columns: [
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('is_active', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('pharmacy_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('user_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'print_logs',
        columns: [
          col('applied_watermark', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('copy_number', 'int4', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('delivered_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('delivered_to_patient', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('meal_plan_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('payment_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('pharmacy_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('printed_by_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'push_tokens',
        columns: [
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('device_info', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('fcm_token', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('is_active', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('updated_at', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('user_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'report_attachments',
        columns: [
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('file_name', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('file_size_bytes', 'int4', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('is_anonymized', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('mime_type', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('report_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('storage_path', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'revenue_splits',
        columns: [
          col('amount', 'int4', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('paid_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('payment_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('processed_by_id', 'text', {
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('recipient_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('recipient_type', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('DUE'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('transfer_reference', 'text', {
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'revenue_splits_recipient_type_check_160d1cd0',
            sql`"recipient_type" IN ('EXECUTOR', 'PLATFORM', 'PHARMACY')`,
          ),
          checkExpression(
            'revenue_splits_status_check_e0410e24',
            sql`"status" IN ('DUE', 'PAID')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'reviews',
        columns: [
          col('accuracy_rating', 'int4', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('budget_compliance_rating', 'int4', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('clarity_rating', 'int4', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('comment', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('deadline_rating', 'int4', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('executor_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('mission_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('overall_rating', 'int4', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('prescriber_id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('PUBLISHED'),
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'reviews_status_check_7a8b0507',
            sql`"status" IN ('PUBLISHED', 'DISPUTED', 'MODERATED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'session',
        columns: [
          col('createdAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('expiresAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('ipAddress', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('token', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('userAgent', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'twoFactor',
        columns: [
          col('backupCodes', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('failedVerificationCount', 'int4', {
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('lockedUntil', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('secret', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('userId', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('verified', 'bool', {
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'users',
        columns: [
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('deleted_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('email', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('email_verified', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('image', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('last_login_at', 'timestamptz', {
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('name', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('role', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('INVITED'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('two_factor_enabled', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('two_factor_secret', 'text', {
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updated_at', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'users_role_check_3039100c',
            sql`"role" IN ('NUTRITIONIST', 'PHARMACY', 'ADMIN')`,
          ),
          checkExpression(
            'users_status_check_6178dc0e',
            sql`"status" IN ('INVITED', 'ACTIVE', 'SUSPENDED', 'REVOKED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'verification',
        columns: [
          col('createdAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('expiresAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('identifier', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('value', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'applications',
        constraint: 'applications_mission_id_nutritionist_id_key',
        columns: ['mission_id', 'nutritionist_id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'meal_plan_versions',
        constraint: 'meal_plan_versions_meal_plan_id_version_key',
        columns: ['meal_plan_id', 'version'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'meal_plans',
        constraint: 'meal_plans_plan_number_key',
        columns: ['plan_number'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'meal_plans',
        constraint: 'meal_plans_mission_id_key',
        columns: ['mission_id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'missions',
        constraint: 'missions_mission_number_key',
        columns: ['mission_number'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'missions',
        constraint: 'missions_withdrawal_code_key',
        columns: ['withdrawal_code'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'notifications',
        constraint: 'notifications_deduplication_key_key',
        columns: ['deduplication_key'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'nutritionist_profiles',
        constraint: 'nutritionist_profiles_user_id_key',
        columns: ['user_id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'nutritionist_profiles',
        constraint: 'nutritionist_profiles_professional_id_key',
        columns: ['professional_id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'patients',
        constraint: 'patients_unique_number_key',
        columns: ['unique_number'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'pharmacies',
        constraint: 'pharmacies_license_number_key',
        columns: ['license_number'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'pharmacy_members',
        constraint: 'pharmacy_members_pharmacy_id_user_id_key',
        columns: ['pharmacy_id', 'user_id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'print_logs',
        constraint: 'print_logs_meal_plan_id_copy_number_key',
        columns: ['meal_plan_id', 'copy_number'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'push_tokens',
        constraint: 'push_tokens_fcm_token_key',
        columns: ['fcm_token'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'reviews',
        constraint: 'reviews_mission_id_key',
        columns: ['mission_id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'session',
        constraint: 'session_token_key',
        columns: ['token'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'users',
        constraint: 'users_email_key',
        columns: ['email'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'account',
        index: 'account_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'applications',
        index: 'applications_mission_id_idx_33e921a2',
        columns: ['mission_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'applications',
        index: 'applications_nutritionist_id_idx_531eafb5',
        columns: ['nutritionist_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'applications',
        index: 'applications_nutritionist_id_status_idx_5958fb6d',
        columns: ['nutritionist_id', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'audit_logs',
        index: 'audit_logs_resource_resource_id_timestamp_idx_8e033c43',
        columns: ['resource', 'resource_id', 'timestamp'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'audit_logs',
        index: 'audit_logs_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'audit_logs',
        index: 'audit_logs_user_id_timestamp_idx_d510a747',
        columns: ['user_id', 'timestamp'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'backup_runs',
        index: 'backup_runs_backup_date_idx_db45fb0a',
        columns: ['backup_date'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'consultation_reports',
        index: 'consultation_reports_patient_id_idx_2f641dda',
        columns: ['patient_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'consultation_reports',
        index: 'consultation_reports_patient_id_status_idx_b648f4a8',
        columns: ['patient_id', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'consultation_reports',
        index: 'consultation_reports_prescriber_id_idx_08df4517',
        columns: ['prescriber_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'disputes',
        index: 'disputes_arbitrated_by_id_idx_18d6709f',
        columns: ['arbitrated_by_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'disputes',
        index: 'disputes_mission_id_idx_33e921a2',
        columns: ['mission_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'disputes',
        index: 'disputes_mission_id_status_idx_2d8c26d3',
        columns: ['mission_id', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'disputes',
        index: 'disputes_opened_by_id_idx_90017434',
        columns: ['opened_by_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'job_runs',
        index: 'job_runs_task_name_started_at_idx_2465fbce',
        columns: ['task_name', 'started_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'meal_plan_versions',
        index: 'meal_plan_versions_meal_plan_id_idx_64c562db',
        columns: ['meal_plan_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'meal_plan_versions',
        index: 'meal_plan_versions_uploaded_by_id_idx_3b353c4a',
        columns: ['uploaded_by_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'mission_messages',
        index: 'mission_messages_mission_id_created_at_idx_c6a1ba28',
        columns: ['mission_id', 'created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'mission_messages',
        index: 'mission_messages_mission_id_idx_33e921a2',
        columns: ['mission_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'mission_messages',
        index: 'mission_messages_sender_id_idx_311853a4',
        columns: ['sender_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'missions',
        index: 'missions_executor_id_idx_3cfeafb4',
        columns: ['executor_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'missions',
        index: 'missions_executor_id_status_idx_d0bfcbc1',
        columns: ['executor_id', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'missions',
        index: 'missions_patient_id_idx_2f641dda',
        columns: ['patient_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'missions',
        index: 'missions_prescriber_id_idx_08df4517',
        columns: ['prescriber_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'missions',
        index: 'missions_prescriber_id_status_idx_1c7da778',
        columns: ['prescriber_id', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'missions',
        index: 'missions_report_id_idx_6f6640fd',
        columns: ['report_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'missions',
        index: 'missions_type_status_created_at_idx_57e48c7e',
        columns: ['type', 'status', 'created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'notifications',
        index: 'notifications_recipient_id_idx_1e4ca6fd',
        columns: ['recipient_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'notifications',
        index: 'notifications_recipient_id_is_read_idx_c9727f49',
        columns: ['recipient_id', 'is_read'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'nutritionist_profiles',
        index: 'nutritionist_profiles_verified_by_id_idx_26d484ed',
        columns: ['verified_by_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'patient_transfers',
        index: 'patient_transfers_from_nutritionist_id_idx_1fde3842',
        columns: ['from_nutritionist_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'patient_transfers',
        index: 'patient_transfers_patient_id_idx_2f641dda',
        columns: ['patient_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'patient_transfers',
        index: 'patient_transfers_patient_id_status_idx_b648f4a8',
        columns: ['patient_id', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'patient_transfers',
        index: 'patient_transfers_to_nutritionist_id_idx_792479b5',
        columns: ['to_nutritionist_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'patients',
        index: 'patients_referring_nutritionist_id_idx_17dc815f',
        columns: ['referring_nutritionist_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'patients',
        index: 'patients_referring_nutritionist_id_status_idx_48909146',
        columns: ['referring_nutritionist_id', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'payments',
        index: 'payments_mission_id_idx_33e921a2',
        columns: ['mission_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'payments',
        index: 'payments_mission_id_status_idx_2d8c26d3',
        columns: ['mission_id', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'payments',
        index: 'payments_pharmacy_id_idx_2c354996',
        columns: ['pharmacy_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'payments',
        index: 'payments_pharmacy_id_status_idx_143dc701',
        columns: ['pharmacy_id', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'pharmacies',
        index: 'pharmacies_approved_by_id_idx_0d5fa022',
        columns: ['approved_by_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'pharmacy_members',
        index: 'pharmacy_members_pharmacy_id_idx_2c354996',
        columns: ['pharmacy_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'pharmacy_members',
        index: 'pharmacy_members_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'print_logs',
        index: 'print_logs_meal_plan_id_idx_64c562db',
        columns: ['meal_plan_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'print_logs',
        index: 'print_logs_payment_id_idx_7931cf41',
        columns: ['payment_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'print_logs',
        index: 'print_logs_pharmacy_id_created_at_idx_367f29cd',
        columns: ['pharmacy_id', 'created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'print_logs',
        index: 'print_logs_pharmacy_id_idx_2c354996',
        columns: ['pharmacy_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'print_logs',
        index: 'print_logs_printed_by_id_idx_9d930580',
        columns: ['printed_by_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'push_tokens',
        index: 'push_tokens_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'push_tokens',
        index: 'push_tokens_user_id_is_active_idx_cacd3433',
        columns: ['user_id', 'is_active'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'report_attachments',
        index: 'report_attachments_report_id_idx_6f6640fd',
        columns: ['report_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'revenue_splits',
        index: 'revenue_splits_payment_id_idx_7931cf41',
        columns: ['payment_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'revenue_splits',
        index: 'revenue_splits_processed_by_id_idx_b3670b4a',
        columns: ['processed_by_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'revenue_splits',
        index: 'revenue_splits_recipient_id_status_idx_3cb324fa',
        columns: ['recipient_id', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'reviews',
        index: 'reviews_executor_id_idx_3cfeafb4',
        columns: ['executor_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'reviews',
        index: 'reviews_executor_id_status_idx_d0bfcbc1',
        columns: ['executor_id', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'reviews',
        index: 'reviews_prescriber_id_idx_08df4517',
        columns: ['prescriber_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'session',
        index: 'session_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'twoFactor',
        index: 'twoFactor_secret_idx_1dd8c980',
        columns: ['secret'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'twoFactor',
        index: 'twoFactor_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'verification',
        index: 'verification_identifier_idx_79a0dbb3',
        columns: ['identifier'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'account',
        foreignKey: {
          name: 'account_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'applications',
        foreignKey: {
          name: 'applications_mission_id_fkey',
          columns: ['mission_id'],
          references: { schema: 'public', table: 'missions', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'applications',
        foreignKey: {
          name: 'applications_nutritionist_id_fkey',
          columns: ['nutritionist_id'],
          references: {
            schema: 'public',
            table: 'nutritionist_profiles',
            columns: ['id'],
          },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'audit_logs',
        foreignKey: {
          name: 'audit_logs_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'consultation_reports',
        foreignKey: {
          name: 'consultation_reports_patient_id_fkey',
          columns: ['patient_id'],
          references: { schema: 'public', table: 'patients', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'consultation_reports',
        foreignKey: {
          name: 'consultation_reports_prescriber_id_fkey',
          columns: ['prescriber_id'],
          references: {
            schema: 'public',
            table: 'nutritionist_profiles',
            columns: ['id'],
          },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'disputes',
        foreignKey: {
          name: 'disputes_mission_id_fkey',
          columns: ['mission_id'],
          references: { schema: 'public', table: 'missions', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'disputes',
        foreignKey: {
          name: 'disputes_opened_by_id_fkey',
          columns: ['opened_by_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'disputes',
        foreignKey: {
          name: 'disputes_arbitrated_by_id_fkey',
          columns: ['arbitrated_by_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'meal_plan_versions',
        foreignKey: {
          name: 'meal_plan_versions_meal_plan_id_fkey',
          columns: ['meal_plan_id'],
          references: {
            schema: 'public',
            table: 'meal_plans',
            columns: ['id'],
          },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'meal_plan_versions',
        foreignKey: {
          name: 'meal_plan_versions_uploaded_by_id_fkey',
          columns: ['uploaded_by_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'meal_plans',
        foreignKey: {
          name: 'meal_plans_mission_id_fkey',
          columns: ['mission_id'],
          references: { schema: 'public', table: 'missions', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'mission_messages',
        foreignKey: {
          name: 'mission_messages_mission_id_fkey',
          columns: ['mission_id'],
          references: { schema: 'public', table: 'missions', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'mission_messages',
        foreignKey: {
          name: 'mission_messages_sender_id_fkey',
          columns: ['sender_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'missions',
        foreignKey: {
          name: 'missions_patient_id_fkey',
          columns: ['patient_id'],
          references: { schema: 'public', table: 'patients', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'missions',
        foreignKey: {
          name: 'missions_prescriber_id_fkey',
          columns: ['prescriber_id'],
          references: {
            schema: 'public',
            table: 'nutritionist_profiles',
            columns: ['id'],
          },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'missions',
        foreignKey: {
          name: 'missions_executor_id_fkey',
          columns: ['executor_id'],
          references: {
            schema: 'public',
            table: 'nutritionist_profiles',
            columns: ['id'],
          },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'missions',
        foreignKey: {
          name: 'missions_report_id_fkey',
          columns: ['report_id'],
          references: {
            schema: 'public',
            table: 'consultation_reports',
            columns: ['id'],
          },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'notifications',
        foreignKey: {
          name: 'notifications_recipient_id_fkey',
          columns: ['recipient_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'nutritionist_profiles',
        foreignKey: {
          name: 'nutritionist_profiles_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'nutritionist_profiles',
        foreignKey: {
          name: 'nutritionist_profiles_verified_by_id_fkey',
          columns: ['verified_by_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'patient_transfers',
        foreignKey: {
          name: 'patient_transfers_patient_id_fkey',
          columns: ['patient_id'],
          references: { schema: 'public', table: 'patients', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'patient_transfers',
        foreignKey: {
          name: 'patient_transfers_from_nutritionist_id_fkey',
          columns: ['from_nutritionist_id'],
          references: {
            schema: 'public',
            table: 'nutritionist_profiles',
            columns: ['id'],
          },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'patient_transfers',
        foreignKey: {
          name: 'patient_transfers_to_nutritionist_id_fkey',
          columns: ['to_nutritionist_id'],
          references: {
            schema: 'public',
            table: 'nutritionist_profiles',
            columns: ['id'],
          },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'patients',
        foreignKey: {
          name: 'patients_referring_nutritionist_id_fkey',
          columns: ['referring_nutritionist_id'],
          references: {
            schema: 'public',
            table: 'nutritionist_profiles',
            columns: ['id'],
          },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'payments',
        foreignKey: {
          name: 'payments_mission_id_fkey',
          columns: ['mission_id'],
          references: { schema: 'public', table: 'missions', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'payments',
        foreignKey: {
          name: 'payments_pharmacy_id_fkey',
          columns: ['pharmacy_id'],
          references: {
            schema: 'public',
            table: 'pharmacies',
            columns: ['id'],
          },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'pharmacies',
        foreignKey: {
          name: 'pharmacies_approved_by_id_fkey',
          columns: ['approved_by_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'pharmacy_members',
        foreignKey: {
          name: 'pharmacy_members_pharmacy_id_fkey',
          columns: ['pharmacy_id'],
          references: {
            schema: 'public',
            table: 'pharmacies',
            columns: ['id'],
          },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'pharmacy_members',
        foreignKey: {
          name: 'pharmacy_members_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'print_logs',
        foreignKey: {
          name: 'print_logs_meal_plan_id_fkey',
          columns: ['meal_plan_id'],
          references: {
            schema: 'public',
            table: 'meal_plans',
            columns: ['id'],
          },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'print_logs',
        foreignKey: {
          name: 'print_logs_payment_id_fkey',
          columns: ['payment_id'],
          references: { schema: 'public', table: 'payments', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'print_logs',
        foreignKey: {
          name: 'print_logs_pharmacy_id_fkey',
          columns: ['pharmacy_id'],
          references: {
            schema: 'public',
            table: 'pharmacies',
            columns: ['id'],
          },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'print_logs',
        foreignKey: {
          name: 'print_logs_printed_by_id_fkey',
          columns: ['printed_by_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'push_tokens',
        foreignKey: {
          name: 'push_tokens_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'report_attachments',
        foreignKey: {
          name: 'report_attachments_report_id_fkey',
          columns: ['report_id'],
          references: {
            schema: 'public',
            table: 'consultation_reports',
            columns: ['id'],
          },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'revenue_splits',
        foreignKey: {
          name: 'revenue_splits_payment_id_fkey',
          columns: ['payment_id'],
          references: { schema: 'public', table: 'payments', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'revenue_splits',
        foreignKey: {
          name: 'revenue_splits_processed_by_id_fkey',
          columns: ['processed_by_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'reviews',
        foreignKey: {
          name: 'reviews_mission_id_fkey',
          columns: ['mission_id'],
          references: { schema: 'public', table: 'missions', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'reviews',
        foreignKey: {
          name: 'reviews_prescriber_id_fkey',
          columns: ['prescriber_id'],
          references: {
            schema: 'public',
            table: 'nutritionist_profiles',
            columns: ['id'],
          },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'reviews',
        foreignKey: {
          name: 'reviews_executor_id_fkey',
          columns: ['executor_id'],
          references: {
            schema: 'public',
            table: 'nutritionist_profiles',
            columns: ['id'],
          },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'session',
        foreignKey: {
          name: 'session_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'twoFactor',
        foreignKey: {
          name: 'twoFactor_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
