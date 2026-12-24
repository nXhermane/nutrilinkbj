import { or, PatientStatus, type PatientRow } from '@nutrilink/database';

import { QUERIES_LIMIT_DEFAULT } from '../../lib/constants';
import { db } from '../../lib/db';
import {
  BusinessRuleViolation,
  ConflictError,
  NotFoundError,
} from '../../lib/errors';
import type { Clock } from '../../providers/clock/clock.interface';
import { buildAuditChanges } from '../../utils/build-audit-changes';
import { clockInstant } from '../../utils/clock-instant';
import { decodeCursor, encodeCursor } from '../../utils/cursor';
import { detectChanges } from '../../utils/detecte-changes';
import { buildPatientUniqueNumber } from '../../utils/patient-number';
import { escapeLike } from '../../utils/sql';
import { requireNutritionistProfile } from '../profiles/profiles.guards';
import {
  PATIENT_AUDIT_ACTIONS,
  PATIENT_AUDIT_POLICY,
  PATIENT_RESOURCES_TYPE,
  logAudit,
} from './patients.audit';
import { toPatientResponse } from './patients.mappers';
import {
  canArchivePatient,
  canAccessPatient,
  canModifyPatient,
} from './patients.policies';
import type {
  CreatePatientInput,
  ListPatientsQuery,
  PatientAuditContext,
  PatientListResponse,
  PatientResponse,
  UpdatePatientInput,
} from './patients.types';

const UNIQUE_NUMBER_MAX_ATTEMPTS = 5;

export interface PatientDependencies {
  clock: Clock;
}

async function requireManagedPatient(
  patientId: string,
  actorProfileId: string | null,
): Promise<PatientRow> {
  const row = await db.orm.public.Patient.where({ id: patientId }).first();
  if (!row || !canAccessPatient(row, actorProfileId)) {
    throw new NotFoundError('Patient');
  }
  return row as PatientRow;
}

export async function createPatient(
  input: CreatePatientInput,
  userId: string,
  auditContext: PatientAuditContext,
  deps: PatientDependencies,
): Promise<PatientResponse> {
  const nutritionistProfile = await requireNutritionistProfile(
    userId,
    'Rôle insuffisant pour gérer une patientèle',
  );
  const actorProfileId = nutritionistProfile.id;

  const created = await db.transaction(async (tx) => {
    /* eslint-disable no-await-in-loop -- retry séquentiel voulu : chaque tentative dépend du conflit précédent, dans la même transaction */
    for (let attempt = 0; attempt < UNIQUE_NUMBER_MAX_ATTEMPTS; attempt++) {
      const uniqueNumber = buildPatientUniqueNumber(deps.clock.now());
      const [row] = await tx.orm.public.Patient.createAll(
        [
          {
            uniqueNumber,
            pseudonym: input.pseudonym,
            referringNutritionistId: actorProfileId,
            consentGiven: input.consentGiven ?? false,
            consentRecordedAt:
              input.consentGiven === true ? clockInstant(deps.clock) : null,
          },
        ],
        { onConflict: 'skip', conflictOn: ['uniqueNumber'] },
      );
      if (!row) continue;

      await logAudit(
        {
          action: PATIENT_AUDIT_ACTIONS.CREATED,
          resource: { type: PATIENT_RESOURCES_TYPE.PATIENT, id: row.id },
          metadata: {
            uniqueNumber: row.uniqueNumber,
            referringNutritionistId: row.referringNutritionistId,
          },
        },
        {
          userId,
          ipAddress: auditContext.ipAddress,
          userAgent: auditContext.userAgent ?? null,
        },
        tx,
      );
      return row;
    }
    /* eslint-enable no-await-in-loop */
    throw new ConflictError('Numéro de dossier déjà attribué — réessayez');
  });

  return toPatientResponse(created as PatientRow);
}

export async function listPatients(
  query: ListPatientsQuery,
  userId: string,
): Promise<PatientListResponse> {
  const nutritionistProfile = await requireNutritionistProfile(
    userId,
    'Rôle insuffisant pour gérer une patientèle',
  );
  const actorProfileId = nutritionistProfile.id;

  const limit = query.limit ?? QUERIES_LIMIT_DEFAULT;
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;

  let baseQuery = db.orm.public.Patient.where({
    referringNutritionistId: actorProfileId,
  });

  if (query.search !== undefined) {
    baseQuery = baseQuery.where((p) =>
      or(
        p.pseudonym.ilike(`%${escapeLike(query.search as string)}%`),
        p.uniqueNumber.ilike(`%${escapeLike(query.search as string)}%`),
      ),
    );
  }
  const filteredQuery = query.status
    ? baseQuery.where({
        status: query.status,
      })
    : baseQuery;

  const ordered = filteredQuery.orderBy([
    (p) => p.createdAt.desc(),
    (p) => p.id.desc(),
  ]);
  const paginatedQuery = cursor
    ? ordered.cursor({ createdAt: cursor.createdAt, id: cursor.id })
    : ordered;

  const [rows, countsByStatus] = await Promise.all([
    paginatedQuery.limit(limit + 1).all(),
    baseQuery.groupBy('status').aggregate((agg) => ({
      count: agg.count(),
    })),
  ]);
  const activated =
    countsByStatus.find((c) => c.status === PatientStatus.ACTIVE)?.count ?? 0;
  const archived =
    countsByStatus.find((c) => c.status === PatientStatus.ARCHIVED)?.count ?? 0;
  const total = activated + archived;

  const items = rows.slice(0, limit);
  const last = items[items.length - 1];

  return {
    patients: items.map((row) => toPatientResponse(row as PatientRow)),
    nextCursor: rows.length > limit && last ? encodeCursor(last) : null,
    pagination: {
      limit,
      total: total,
    },
    counts: {
      active: activated,
      archived: archived,
    },
  };
}

export async function getPatient(
  patientId: string,
  userId: string,
): Promise<PatientResponse> {
  const nutritionistProfile = await requireNutritionistProfile(
    userId,
    'Rôle insuffisant pour gérer une patientèle',
  );
  const actorProfileId = nutritionistProfile.id;
  const patient = await requireManagedPatient(patientId, actorProfileId);
  return toPatientResponse(patient);
}

export async function updatePatient(
  patientId: string,
  input: UpdatePatientInput,
  userId: string,
  auditContext: PatientAuditContext,
  deps: PatientDependencies,
): Promise<PatientResponse> {
  const nutritionistProfile = await requireNutritionistProfile(
    userId,
    'Rôle insuffisant pour gérer une patientèle',
  );
  const actorProfileId = nutritionistProfile.id;
  const patient = await requireManagedPatient(patientId, actorProfileId);

  if (!canModifyPatient(patient)) {
    throw new BusinessRuleViolation(
      'Dossier archivé — aucune modification possible',
    );
  }

  const changes = detectChanges(patient, input);
  if (Object.keys(changes).length === 0) {
    return toPatientResponse(patient);
  }

  const updated = await db.transaction(async (tx) => {
    const data: Partial<
      Pick<PatientRow, 'pseudonym' | 'consentGiven' | 'consentRecordedAt'>
    > = {};
    if (input.pseudonym !== undefined) {
      data.pseudonym = input.pseudonym;
    }
    if (input.consentGiven !== undefined) {
      data.consentGiven = input.consentGiven;
      data.consentRecordedAt = input.consentGiven
        ? clockInstant(deps.clock)
        : null;
    }

    const row = await tx.orm.public.Patient.where({
      id: patient.id,
      status: PatientStatus.ACTIVE,
      referringNutritionistId: actorProfileId,
    }).update(data);
    if (!row) {
      const current = await tx.orm.public.Patient.where({
        id: patient.id,
      }).first();
      if (!current || current.referringNutritionistId !== actorProfileId) {
        throw new NotFoundError('Patient');
      }
      throw new ConflictError('Dossier archivé pendant la modification');
    }

    const auditChanges = buildAuditChanges(changes, PATIENT_AUDIT_POLICY);
    if (auditChanges) {
      await logAudit(
        {
          action: PATIENT_AUDIT_ACTIONS.UPDATED,
          resource: { type: PATIENT_RESOURCES_TYPE.PATIENT, id: patient.id },
          metadata: auditChanges,
        },
        {
          userId,
          ipAddress: auditContext.ipAddress,
          userAgent: auditContext.userAgent ?? null,
        },
        tx,
      );
    }

    return row;
  });

  return toPatientResponse(updated as PatientRow);
}

export async function archivePatient(
  patientId: string,
  userId: string,
  auditContext: PatientAuditContext,
): Promise<PatientResponse> {
  const nutritionistProfile = await requireNutritionistProfile(
    userId,
    'Rôle insuffisant pour gérer une patientèle',
  );
  const actorProfileId = nutritionistProfile.id;
  const patient = await requireManagedPatient(patientId, actorProfileId);

  if (!canArchivePatient(patient)) {
    throw new ConflictError('Dossier patient déjà archivé');
  }

  const archived = await db.transaction(async (tx) => {
    const row = await tx.orm.public.Patient.where({
      id: patient.id,
      status: PatientStatus.ACTIVE,
    }).update({ status: PatientStatus.ARCHIVED });
    if (!row) {
      throw new ConflictError('Dossier patient déjà archivé');
    }

    await logAudit(
      {
        action: PATIENT_AUDIT_ACTIONS.ARCHIVED,
        resource: { type: PATIENT_RESOURCES_TYPE.PATIENT, id: patient.id },
        metadata: {
          uniqueNumber: patient.uniqueNumber,
          referringNutritionistId: patient.referringNutritionistId,
        },
      },
      {
        userId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );

    return row;
  });

  return toPatientResponse(archived as PatientRow);
}
