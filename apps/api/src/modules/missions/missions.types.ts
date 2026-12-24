import { MissionStatus, MissionType } from '@nutrilink/database/enums';
import { t, type UnwrapSchema } from 'elysia';

import {
  QUERIES_LIMIT_DEFAULT,
  QUERIES_LIMIT_MAX,
  QUERIES_LIMIT_MIN,
} from '../../lib/constants';
import type { Clock } from '../../providers/clock/clock.interface';
import { AuditContext } from '../audit/audit.types';
import { ReviewResponseSchema } from './collaboration/collaboration.types';

export const MISSION_SPECIAL_INSTRUCTIONS_MAX_LENGTH = 2000;
export const MISSION_FEE_MIN_FCFA = 1000;
export const MISSION_FEE_MAX_FCFA = 1_000_000;
export const MISSION_APPLICATIONS_DEFAULT_DEADLINE_HOURS = 5;

export const ONGOING_MISSION_STATUSES: MissionStatus[] = [
  MissionStatus.APPLICATIONS_RECEIVED,
  MissionStatus.AVAILABLE_IN_PHARMACY,
  MissionStatus.AWAITING_REPORT,
  MissionStatus.IN_PROGRESS,
  MissionStatus.OPEN,
  MissionStatus.PLAN_SUBMITTED,
  MissionStatus.PLAN_VALIDATED,
];

export const VALIDATED_MISSION_STATUSES: MissionStatus[] = [
  MissionStatus.PLAN_VALIDATED,
  MissionStatus.AVAILABLE_IN_PHARMACY,
  MissionStatus.PICKED_UP,
];

export const CLOSED_MISSION_STATUSES: MissionStatus[] = [
  MissionStatus.PICKED_UP,
  MissionStatus.CANCELLED,
  MissionStatus.EXPIRED,
];

export const PUBLIC_MISSION_STATUSES: MissionStatus[] = [
  MissionStatus.OPEN,
  MissionStatus.APPLICATIONS_RECEIVED,
];

const DateTimeSchema = t.String({ format: 'date-time' });

export const MissionTypeSchema = t.Enum(MissionType);

export const MissionStatusSchema = t.Enum(MissionStatus);

/** Vue exécutant : `patientId`, et `withdrawalCode` restent `null`
 * l'executant peut bien voir le reportId car il à le droit de voir le compte rendu en lecture seul
. */
export const MissionResponseSchema = t.Object({
  id: t.String(),
  missionNumber: t.String(),
  patientId: t.Nullable(t.String()),
  prescriberId: t.String(),
  executorId: t.Nullable(t.String()),
  reportId: t.Nullable(t.String()),
  type: MissionTypeSchema,
  status: MissionStatusSchema,
  fixedFee: t.Nullable(t.Integer()),
  withdrawalCode: t.Nullable(t.String()),
  submissionDeadline: DateTimeSchema,
  pickupDate: DateTimeSchema,
  pickupExpirationDate: DateTimeSchema,
  pickupCompletedAt: t.Nullable(DateTimeSchema),
  specialInstructions: t.Nullable(t.String()),
  applicationsDeadline: t.Nullable(DateTimeSchema),
  assignedAt: t.Nullable(DateTimeSchema),
  closedAt: t.Nullable(DateTimeSchema),
  patient: t.Nullable(
    t.Object({
      pseudonym: t.String(),
    }),
  ),
  executor: t.Nullable(
    t.Object({
      firstName: t.String(),
      lastName: t.String(),
      image: t.Nullable(t.String()),
      email: t.String(),
    }),
  ),
  prescriber: t.Nullable(
    t.Object({
      firstName: t.String(),
      lastName: t.String(),
      image: t.Nullable(t.String()),
      email: t.String(),
    }),
  ),
  // Les listes réutilisent ce contrat mais ne chargent pas la relation review.
  // Elles renvoient donc null, tandis que le détail la renseigne pour le prescripteur.
  review: t.Nullable(ReviewResponseSchema),
  createdAt: DateTimeSchema,
  updatedAt: DateTimeSchema,
});

export const MissionListResponseSchema = t.Object({
  missions: t.Array(MissionResponseSchema),
  nextCursor: t.Nullable(t.String()),
  pagination: t.Object({
    limit: t.Number(),
    total: t.Number(),
  }),
});

export const PublicMissionResponseSchema = t.Intersect([
  MissionResponseSchema,
  t.Object({ hasApplied: t.Boolean() }),
]);

export const PublicMissionListResponseSchema = t.Object({
  missions: t.Array(PublicMissionResponseSchema),
  nextCursor: t.Nullable(t.String()),
  pagination: t.Object({
    limit: t.Number(),
    total: t.Number(),
  }),
});

// Todo: decision à prendre exclue pickupDate et pickupExpirationDate
export const CreateMissionSchema = t.Object({
  patientId: t.String({ minLength: 1 }),
  type: MissionTypeSchema,
  submissionDeadline: DateTimeSchema, // ceci est connu lors de la plublication de la mission pour permettre au minium au executant de choisir en fonction de leur temps et disponibilité , il peut aussi jouer le role lors des ticks pour notifier lorsque le delai de soumission approche et que le plan n'est pas encore déposé et aussi le pickup date donnée au client permettra de notifier le nutritionniste prescripteur pour rendre le plan dispnible en officine
  pickupDate: DateTimeSchema, // ceci est aussi à rendre optionel à la creation.
  pickupExpirationDate: DateTimeSchema, // rendre pickup expiration date optionel pour qu'on soit pas obligé de le fournir en mvp. c'est à retirer definitivment du mvp.
  applicationsDeadline: t.Optional(DateTimeSchema),
  specialInstructions: t.Optional(
    t.String({
      minLength: 3,
      maxLength: MISSION_SPECIAL_INSTRUCTIONS_MAX_LENGTH,
    }),
  ),
  fixedFee: t.Optional(
    t.Integer({
      minimum: MISSION_FEE_MIN_FCFA,
      maximum: MISSION_FEE_MAX_FCFA,
    }),
  ),
});

export const SelectExecutorSchema = t.Object({
  applicationId: t.String({ minLength: 1 }),
});

/** En privée le tarif se saisit à la création ; à la bascule il reste optionnel et modifiable. */
export const SwitchToPrivateSchema = t.Object({
  fixedFee: t.Optional(
    t.Integer({
      minimum: MISSION_FEE_MIN_FCFA,
      maximum: MISSION_FEE_MAX_FCFA,
    }),
  ),
});

export const ListMissionsQuerySchema = t.Object({
  search: t.Optional(t.String()),
  executed: t.Optional(t.Boolean()),
  closed: t.Optional(t.Boolean()),
  status: t.Optional(
    t.Union([MissionStatusSchema, t.Array(MissionStatusSchema)]),
  ),
  patientId: t.Optional(t.String()),
  limit: t.Optional(
    t.Integer({
      minimum: QUERIES_LIMIT_MIN,
      maximum: QUERIES_LIMIT_MAX,
      default: QUERIES_LIMIT_DEFAULT,
    }),
  ),
  cursor: t.Optional(t.String()),
});

export const ListPublicMissionsQuerySchema = t.Object({
  limit: t.Optional(
    t.Integer({
      minimum: QUERIES_LIMIT_MIN,
      maximum: QUERIES_LIMIT_MAX,
      default: QUERIES_LIMIT_DEFAULT,
    }),
  ),
  cursor: t.Optional(t.String()),
});

export interface MissionsAuditContext extends AuditContext {
  requestId: string;
}

export interface MissionsDependencies {
  clock: Clock;
}

export type CreateMissionInput = UnwrapSchema<typeof CreateMissionSchema>;
export type SelectExecutorInput = UnwrapSchema<typeof SelectExecutorSchema>;
export type SwitchToPrivateInput = UnwrapSchema<typeof SwitchToPrivateSchema>;
export type ListMissionsQuery = UnwrapSchema<typeof ListMissionsQuerySchema>;
export type ListPublicMissionsQuery = UnwrapSchema<
  typeof ListPublicMissionsQuerySchema
>;
export type MissionResponse = UnwrapSchema<typeof MissionResponseSchema>;
export type MissionListResponse = UnwrapSchema<
  typeof MissionListResponseSchema
>;
export type PublicMissionResponse = UnwrapSchema<
  typeof PublicMissionResponseSchema
>;
export type PublicMissionListResponse = UnwrapSchema<
  typeof PublicMissionListResponseSchema
>;
export type MissionView = 'prescriber' | 'executor';
