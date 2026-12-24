import { UserRole, UserStatus } from '@nutrilink/database/enums';
import { t, type UnwrapSchema } from 'elysia';

import {
  QUERIES_LIMIT_DEFAULT,
  QUERIES_LIMIT_MAX,
  QUERIES_LIMIT_MIN,
  QUERIES_SEARCH_MAX_LENGTH,
} from '../../lib/constants';
import type { AuditContext } from '../audit/audit.types';

export const CreateInvitationSchema = t.Object({
  email: t.String({ format: 'email', error: 'Adresse email invalide' }),
  role: t.Union(
    [t.Literal(UserRole.NUTRITIONIST), t.Literal(UserRole.PHARMACY)],
    {
      error:
        'Seuls les nutritionnistes et les pharmaciens peuvent être invités',
    },
  ),
});

export const CreateInvitationResponseSchema = t.Object({
  invitationId: t.String(),
  emailSent: t.Boolean(),
});

export const ResendInvitationResponseSchema = t.Object({
  emailSent: t.Boolean(),
});

export const InvitationTokenQuerySchema = t.Object({
  token: t.String({ minLength: 1, maxLength: 512, error: 'Token requis' }),
});

export const InvitationStateSchema = t.Object({
  valid: t.Boolean(),
  expired: t.Boolean(),
  used: t.Boolean(),
  revoked: t.Boolean(),
  maskedEmail: t.Optional(t.String()),
});

export const ListInvitationsQuerySchema = t.Object({
  limit: t.Optional(
    t.Integer({
      minimum: QUERIES_LIMIT_MIN,
      maximum: QUERIES_LIMIT_MAX,
      default: QUERIES_LIMIT_DEFAULT,
    }),
  ),
  cursor: t.Optional(t.String()),
});

export const InvitationSummarySchema = t.Object({
  id: t.String(),
  email: t.String({ format: 'email' }),
  role: t.Union([
    t.Literal(UserRole.ADMIN),
    t.Literal(UserRole.NUTRITIONIST),
    t.Literal(UserRole.PHARMACY),
  ]),
  createdAt: t.String({ format: 'date-time' }),
  expiresAt: t.String({ format: 'date-time' }),
  usedAt: t.Nullable(t.String({ format: 'date-time' })),
  revokedAt: t.Nullable(t.String({ format: 'date-time' })),
  valid: t.Boolean(),
  expired: t.Boolean(),
  used: t.Boolean(),
  revoked: t.Boolean(),
});

export const ListInvitationsResponseSchema = t.Object({
  invitations: t.Array(InvitationSummarySchema),
  nextCursor: t.Nullable(t.String()),
  pagination: t.Object({
    limit: t.Number(),
    total: t.Number(),
  }),
});

export const RevokeInvitationResponseSchema = t.Object({
  invitationId: t.String(),
  revokedAt: t.String({ format: 'date-time' }),
});

export const ActivateInvitationSchema = t.Object({
  token: t.String({ minLength: 1, maxLength: 512, error: 'Token invalide' }),
  password: t.String({
    minLength: 8,
    maxLength: 128,
    error: 'Le mot de passe doit contenir entre 8 et 128 caractères',
  }),
});

export const ActivateInvitationResponseSchema = t.Object({
  userId: t.String(),
  email: t.String(),
  role: t.Union([
    t.Literal(UserRole.ADMIN),
    t.Literal(UserRole.NUTRITIONIST),
    t.Literal(UserRole.PHARMACY),
  ]),
  sessionEstablished: t.Boolean(),
});

export const ListAccountsQuerySchema = t.Object({
  search: t.Optional(
    t.String({
      minLength: 1,
      maxLength: QUERIES_SEARCH_MAX_LENGTH,
    }),
  ),
  role: t.Optional(
    t.Union([
      t.Literal(UserRole.ADMIN),
      t.Literal(UserRole.NUTRITIONIST),
      t.Literal(UserRole.PHARMACY),
    ]),
  ),
  status: t.Optional(
    t.Union([
      t.Literal(UserStatus.INVITED),
      t.Literal(UserStatus.ACTIVE),
      t.Literal(UserStatus.SUSPENDED),
      t.Literal(UserStatus.REVOKED),
    ]),
  ),
  limit: t.Optional(
    t.Integer({
      minimum: QUERIES_LIMIT_MIN,
      maximum: QUERIES_LIMIT_MAX,
      default: QUERIES_LIMIT_DEFAULT,
    }),
  ),
  cursor: t.Optional(t.String()),
});

export const AccountSummarySchema = t.Object({
  id: t.String(),
  email: t.String(),
  name: t.Nullable(t.String()),
  role: t.Union([
    t.Literal(UserRole.ADMIN),
    t.Literal(UserRole.NUTRITIONIST),
    t.Literal(UserRole.PHARMACY),
  ]),
  status: t.Union([
    t.Literal(UserStatus.INVITED),
    t.Literal(UserStatus.ACTIVE),
    t.Literal(UserStatus.SUSPENDED),
    t.Literal(UserStatus.REVOKED),
  ]),
  lastLoginAt: t.Nullable(t.String({ format: 'date-time' })),
  createdAt: t.String({ format: 'date-time' }),
  verified: t.Boolean(),
});

export const ListAccountsResponseSchema = t.Object({
  accounts: t.Array(AccountSummarySchema),
  nextCursor: t.Nullable(t.String()),
  pagination: t.Object({
    limit: t.Number(),
    total: t.Number(),
  }),
});

export const ChangeStatusSchema = t.Object({
  action: t.Union([
    t.Literal('suspend'),
    t.Literal('reactivate'),
    t.Literal('revoke'),
  ]),
});

export const ChangeStatusResponseSchema = t.Object({
  userId: t.String(),
  status: t.Union([
    t.Literal(UserStatus.ACTIVE),
    t.Literal(UserStatus.SUSPENDED),
    t.Literal(UserStatus.REVOKED),
  ]),
});

export const ResetPasswordStateQuerySchema = t.Object({
  token: t.String({ minLength: 1 }),
});

export const ResetPasswordStateSchema = t.Object({
  valid: t.Boolean(),
  expired: t.Boolean(),
  maskedEmail: t.Optional(t.String()),
});
export type ResetPasswordStateQuery = UnwrapSchema<
  typeof ResetPasswordStateQuerySchema
>;
export type ResetPasswordStateResponse = UnwrapSchema<
  typeof ResetPasswordStateSchema
>;
export type CreateInvitationInput = UnwrapSchema<typeof CreateInvitationSchema>;
export type CreateInvitationResponse = UnwrapSchema<
  typeof CreateInvitationResponseSchema
>;
export type ResendInvitationResponse = UnwrapSchema<
  typeof ResendInvitationResponseSchema
>;
export type InvitationTokenQuery = UnwrapSchema<
  typeof InvitationTokenQuerySchema
>;
export type InvitationState = UnwrapSchema<typeof InvitationStateSchema>;
export type ListInvitationsQuery = UnwrapSchema<
  typeof ListInvitationsQuerySchema
>;
export type InvitationSummary = UnwrapSchema<typeof InvitationSummarySchema>;
export type ListInvitationsResponse = UnwrapSchema<
  typeof ListInvitationsResponseSchema
>;
export type RevokeInvitationResponse = UnwrapSchema<
  typeof RevokeInvitationResponseSchema
>;
export type ActivateInvitationInput = UnwrapSchema<
  typeof ActivateInvitationSchema
>;
export type ActivateInvitationResponse = UnwrapSchema<
  typeof ActivateInvitationResponseSchema
>;
export type ListAccountsQuery = UnwrapSchema<typeof ListAccountsQuerySchema>;
export type AccountSummary = UnwrapSchema<typeof AccountSummarySchema>;
export type ListAccountsResponse = UnwrapSchema<
  typeof ListAccountsResponseSchema
>;
export type ChangeStatusInput = UnwrapSchema<typeof ChangeStatusSchema>;
export type ChangeStatusResponse = UnwrapSchema<
  typeof ChangeStatusResponseSchema
>;

export type AccountStatusAction = ChangeStatusInput['action'];
export type AccountStatusTarget = ChangeStatusResponse['status'];

export interface AccessActor {
  id: string;
}

export interface AccessAuditContext extends AuditContext {
  requestId: string;
}

export interface ActivateInvitationResult extends ActivateInvitationResponse {
  sessionCookies: string[];
}

export const MeResponseSchema = t.Object({
  id: t.String(),
  email: t.String(),
  name: t.Nullable(t.String()),
  role: t.Union([
    t.Literal(UserRole.ADMIN),
    t.Literal(UserRole.NUTRITIONIST),
    t.Literal(UserRole.PHARMACY),
  ]),
  status: t.Union([
    t.Literal(UserStatus.INVITED),
    t.Literal(UserStatus.ACTIVE),
    t.Literal(UserStatus.SUSPENDED),
    t.Literal(UserStatus.REVOKED),
  ]),
  twoFactorEnabled: t.Boolean(),
  lastLoginAt: t.Nullable(t.String({ format: 'date-time' })),
  permissions: t.Array(t.String()),
});

export type MeResponse = UnwrapSchema<typeof MeResponseSchema>;
