import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { and, UserRole, UserStatus, or } from '@nutrilink/database';
import { hashPassword } from 'better-auth/crypto';

import { auth } from '../../lib/auth';
import { QUERIES_LIMIT_DEFAULT } from '../../lib/constants';
import { db } from '../../lib/db';
import { renderEmailLayout } from '../../lib/email-layout';
import { env } from '../../lib/env';
import { ConflictError, ForbiddenError, NotFoundError } from '../../lib/errors';
import { logger } from '../../lib/logger';
import type { Clock } from '../../providers/clock/clock.interface';
import type { Mailer } from '../../providers/mailer/mailer.interface';
import { clockInstant } from '../../utils/clock-instant';
import { decodeCursor, encodeCursor } from '../../utils/cursor';
import { maskEmail } from '../../utils/mask-email';
import { escapeLike } from '../../utils/sql';
import { listVerifiedUserIds } from '../profiles/profiles.internal';
import {
  ACCESS_AUDIT_ACTIONS,
  ACCESS_RESOURCES_TYPE,
  logAudit,
  STATUS_AUDIT_ACTIONS,
} from './access.audit';
import {
  canChangeStatus,
  canInvite,
  canResendInvitation,
  deriveInvitationState,
  isInvitationValid,
  permissionsForRole,
  statusTransitionFor,
} from './access.policies';
import type {
  ActivateInvitationInput,
  ActivateInvitationResult,
  AccessActor,
  AccessAuditContext,
  AccountStatusAction,
  ChangeStatusResponse,
  CreateInvitationInput,
  CreateInvitationResponse,
  InvitationState,
  ListAccountsQuery,
  ListAccountsResponse,
  ListInvitationsQuery,
  ListInvitationsResponse,
  MeResponse,
  ResendInvitationResponse,
  RevokeInvitationResponse,
  ResetPasswordStateResponse,
} from './access.types';

const INVITATION_TTL_MS = 72 * 60 * 60 * 1000;
const INVITATION_TOKEN_SHAPE = /^[0-9a-f]{64}$/;
const REVOKED_INVITATION_MESSAGE =
  'Cette invitation a été révoquée. Une nouvelle invitation doit être créée.';

export interface AccessServiceDependencies {
  mailer: Mailer;
  clock: Clock;
}

export interface ActivationServiceDependencies {
  clock: Clock;
}

export function generateInvitationToken(): string {
  return randomBytes(32).toString('hex');
}

export function hashInvitationToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function invitationLink(token: string): string {
  return `${env.APP_URL}/auth/activate?token=${token}`;
}

function invitationEmailHtml(token: string): string {
  return renderEmailLayout({
    appUrl: env.APP_URL,
    preheader:
      'Votre compte NutriLink est prêt, activez-le (lien valable 72 heures).',
    title: 'Bienvenue sur NutriLink',
    paragraphs: [
      {
        rawHtml:
          'Un compte <strong>NutriLink</strong> a été créé pour vous par un administrateur.',
      },
      'Activez-le dès maintenant pour accéder à la plateforme.',
    ],
    ctaLabel: 'Activer mon compte',
    ctaUrl: invitationLink(token),
    expiryNote: 'Lien valable 72 heures',
    footerNote:
      "Si vous n'attendiez pas cette invitation, ignorez simplement cet email.",
  });
}

async function sendInvitationEmail(
  mailer: Mailer,
  to: string,
  token: string,
  auditContext: AccessAuditContext,
  invitationId: string,
): Promise<boolean> {
  const result = await mailer.send(
    to,
    'Votre invitation NutriLink',
    invitationEmailHtml(token),
  );

  if (!result.ok) {
    logger.error("access: échec de l'envoi de l'email d'invitation", {
      invitationId,
      requestId: auditContext.requestId,
      reason: result.error ?? 'échec inconnu',
    });

    return false;
  }

  return true;
}

function rejectedInvitationError(): NotFoundError {
  return new NotFoundError('Invitation');
}

async function assertNoActiveInvitation(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  userId: string,
  nowMs: number,
): Promise<void> {
  const activeInvitation = await tx.orm.public.Invitation.where({
    userId,
    usedAt: null,
    revokedAt: null,
  })
    .orderBy([(inv) => inv.createdAt.desc()])
    .first();
  if (
    activeInvitation &&
    activeInvitation.expiresAt.epochMilliseconds > nowMs
  ) {
    throw new ConflictError(
      'Une invitation valide est déjà en cours pour cette adresse email.',
      { invitationId: activeInvitation.id },
    );
  }
}

export async function createInvitation(
  input: CreateInvitationInput,
  actor: AccessActor,
  auditContext: AccessAuditContext,
  dependencies: AccessServiceDependencies,
): Promise<CreateInvitationResponse> {
  if (!canInvite(input.role)) {
    throw new ForbiddenError(
      'Seuls les nutritionnistes et les pharmaciens peuvent être invités.',
    );
  }

  const nowMs = dependencies.clock.now().getTime();

  const created = await db.transaction(async (tx) => {
    const [inserted] = await tx.orm.public.User.createAll(
      [
        {
          id: randomUUID(),
          email: input.email,
          emailVerified: false,
          role: input.role,
          status: UserStatus.INVITED,
        },
      ],
      { onConflict: 'skip', conflictOn: ['email'] },
    );

    const user = await tx.orm.public.User.where({
      email: input.email,
    }).first();

    if (!user) {
      throw new ConflictError(
        'Impossible de récupérer le compte après création.',
        {},
      );
    }

    if (!inserted) {
      if (user.status !== UserStatus.INVITED) {
        throw new ConflictError(
          'Cette adresse email est déjà associée à un compte existant.',
          { status: user.status },
        );
      }
      await assertNoActiveInvitation(tx, user.id, nowMs);
      if (user.role !== input.role) {
        await tx.orm.public.User.where({ id: user.id }).update({
          role: input.role,
        });
      }
    }

    const token = generateInvitationToken();

    const invitation = await tx.orm.public.Invitation.create({
      email: input.email,
      role: input.role,
      tokenHash: hashInvitationToken(token),
      userId: user.id,
      invitedById: actor.id,
      expiresAt: Temporal.Instant.fromEpochMilliseconds(
        nowMs + INVITATION_TTL_MS,
      ),
      usedAt: null,
    });

    await logAudit(
      {
        resource: { type: ACCESS_RESOURCES_TYPE.USER, id: user.id },
        action: ACCESS_AUDIT_ACTIONS.ACCOUNT_INVITED,
        metadata: {
          email: input.email,
          role: input.role,
          invitationId: invitation.id,
        },
      },
      {
        userId: actor.id,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );

    return { invitationId: invitation.id, email: input.email, token };
  });

  const emailSent = await sendInvitationEmail(
    dependencies.mailer,
    created.email,
    created.token,
    auditContext,
    created.invitationId,
  );

  return { invitationId: created.invitationId, emailSent };
}

export async function resendInvitation(
  invitationId: string,
  actor: AccessActor,
  auditContext: AccessAuditContext,
  dependencies: AccessServiceDependencies,
): Promise<ResendInvitationResponse> {
  const invitation = await db.orm.public.Invitation.where({
    id: invitationId,
  }).first();

  if (!invitation) {
    throw new NotFoundError('Invitation');
  }

  if (invitation.revokedAt !== null) {
    throw new ConflictError(REVOKED_INVITATION_MESSAGE, {
      invitationId: invitation.id,
    });
  }

  const nowMs = dependencies.clock.now().getTime();

  if (
    !canResendInvitation(
      {
        usedAt: invitation.usedAt,
        revokedAt: invitation.revokedAt,
        expiresAtMs: invitation.expiresAt.epochMilliseconds,
      },
      nowMs,
    )
  ) {
    throw new ConflictError(
      'Cette invitation a déjà été utilisée ou a expiré.',
      { invitationId: invitation.id },
    );
  }

  const token = generateInvitationToken();
  const tokenHash = hashInvitationToken(token);
  const expiresAt = Temporal.Instant.fromEpochMilliseconds(
    nowMs + INVITATION_TTL_MS,
  );

  await db.transaction(async (tx) => {
    await tx.orm.public.Invitation.where({ id: invitation.id }).update({
      tokenHash,
      expiresAt,
    });

    await logAudit(
      {
        resource: {
          type: ACCESS_RESOURCES_TYPE.INVITATION,
          id: invitation.id,
        },
        action: ACCESS_AUDIT_ACTIONS.ACCOUNT_INVITATION_RESENT,

        metadata: {
          email: invitation.email,
          role: invitation.role,
          invitationId: invitation.id,
        },
      },
      {
        userId: actor.id,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );
  });

  const emailSent = await sendInvitationEmail(
    dependencies.mailer,
    invitation.email,
    token,
    auditContext,
    invitation.id,
  );

  return { emailSent };
}

export async function revokeInvitation(
  invitationId: string,
  actor: AccessActor,
  auditContext: AccessAuditContext,
  dependencies: ActivationServiceDependencies,
): Promise<RevokeInvitationResponse> {
  const invitation = await db.orm.public.Invitation.where({
    id: invitationId,
  }).first();

  if (!invitation) {
    throw new NotFoundError('Invitation');
  }

  if (invitation.usedAt !== null) {
    throw new ConflictError('Cette invitation a déjà été utilisée.', {
      invitationId: invitation.id,
    });
  }

  if (invitation.revokedAt !== null) {
    throw new ConflictError('Cette invitation a déjà été révoquée.', {
      invitationId: invitation.id,
    });
  }

  const revokedAt = clockInstant(dependencies.clock);

  await db.transaction(async (tx) => {
    const updated = await tx.orm.public.Invitation.where({
      id: invitation.id,
      usedAt: null,
      revokedAt: null,
    }).updateAndCount({ revokedAt });

    if (updated === 0) {
      throw new ConflictError('Cette invitation ne peut plus être révoquée.', {
        invitationId: invitation.id,
      });
    }

    await logAudit(
      {
        resource: {
          type: ACCESS_RESOURCES_TYPE.INVITATION,
          id: invitation.id,
        },
        action: ACCESS_AUDIT_ACTIONS.ACCOUNT_INVITATION_REVOKED,
        metadata: {
          email: invitation.email,
          role: invitation.role,
          invitationId: invitation.id,
        },
      },
      {
        userId: actor.id,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );
  });

  return { invitationId: invitation.id, revokedAt: revokedAt.toString() };
}

export async function getInvitationState(
  token: string,
  dependencies: ActivationServiceDependencies,
): Promise<InvitationState> {
  const etatInexistant: InvitationState = {
    valid: false,
    expired: false,
    used: false,
    revoked: false,
  };

  if (!INVITATION_TOKEN_SHAPE.test(token)) {
    return etatInexistant;
  }

  const invitation = await db.orm.public.Invitation.where({
    tokenHash: hashInvitationToken(token),
  }).first();

  if (!invitation) {
    return etatInexistant;
  }

  const nowMs = dependencies.clock.now().getTime();
  const invitationState = deriveInvitationState(
    {
      usedAt: invitation.usedAt,
      revokedAt: invitation.revokedAt,
      expiresAtMs: invitation.expiresAt.epochMilliseconds,
    },
    nowMs,
  );
  return {
    ...invitationState,
    ...(invitationState.valid
      ? { maskedEmail: maskEmail(invitation.email) }
      : {}),
  };
}

export async function activateInvitation(
  input: ActivateInvitationInput,
  auditContext: AccessAuditContext,
  dependencies: ActivationServiceDependencies,
): Promise<ActivateInvitationResult> {
  if (!INVITATION_TOKEN_SHAPE.test(input.token)) {
    throw rejectedInvitationError();
  }

  const tokenHash = hashInvitationToken(input.token);
  const nowMs = dependencies.clock.now().getTime();

  const activated = await db.transaction(async (tx) => {
    const invitation = await tx.orm.public.Invitation.where({
      tokenHash,
    }).first();

    if (!invitation) {
      throw rejectedInvitationError();
    }

    if (invitation.revokedAt !== null) {
      throw rejectedInvitationError();
    }

    if (
      !isInvitationValid(
        {
          usedAt: invitation.usedAt,
          revokedAt: invitation.revokedAt,
          expiresAtMs: invitation.expiresAt.epochMilliseconds,
        },
        nowMs,
      )
    ) {
      throw rejectedInvitationError();
    }

    const user = await tx.orm.public.User.where({
      id: invitation.userId,
    }).first();

    if (!user) {
      throw rejectedInvitationError();
    }

    const transitionCount = await tx.orm.public.User.where({
      id: user.id,
      status: UserStatus.INVITED,
    }).updateAndCount({
      status: UserStatus.ACTIVE,
      emailVerified: true,
    });

    if (transitionCount === 0) {
      throw new ConflictError(
        'Le compte ne peut plus être activé par cette invitation.',
        { invitationId: invitation.id },
      );
    }

    const passwordHash = await hashPassword(input.password);

    await tx.orm.public.Account.create({
      id: randomUUID(),
      accountId: user.id,
      providerId: 'credential',
      userId: user.id,
      password: passwordHash,
      createdAt: Temporal.Instant.fromEpochMilliseconds(nowMs),
    });

    await tx.orm.public.Invitation.where({ id: invitation.id }).update({
      usedAt: Temporal.Instant.fromEpochMilliseconds(nowMs),
    });

    await logAudit(
      {
        action: ACCESS_AUDIT_ACTIONS.ACCOUNT_ACTIVATED,
        resource: {
          type: ACCESS_RESOURCES_TYPE.USER,
          id: user.id,
        },
        metadata: {
          email: user.email,
          role: user.role,
          invitationId: invitation.id,
        },
      },
      {
        userId: user.id,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );

    return {
      userId: user.id,
      email: user.email,
      role: user.role,
    };
  });

  const sessionCookies = await establishActivationSession(
    activated.email,
    input.password,
    auditContext,
  );

  return {
    userId: activated.userId,
    email: activated.email,
    role: activated.role,
    sessionEstablished: sessionCookies.length > 0,
    sessionCookies,
  };
}

async function establishActivationSession(
  email: string,
  password: string,
  auditContext: AccessAuditContext,
): Promise<string[]> {
  try {
    const result = await auth.api.signInEmail({
      body: { email, password },
      asResponse: true,
      headers: { 'x-forwarded-for': auditContext.ipAddress },
    });

    if (!(result instanceof Response) || !result.ok) {
      logger.error('access: session non établie après activation', {
        requestId: auditContext.requestId,
        status:
          result instanceof Response
            ? result.status
            : 'réponse Better Auth inattendue',
      });
      return [];
    }

    return result.headers.getSetCookie();
  } catch (error) {
    logger.error(
      'access: exception lors de la création de la session post-activation',
      {
        requestId: auditContext.requestId,
        reason: error instanceof Error ? error.message : String(error),
      },
    );
    return [];
  }
}

export async function listInvitations(
  query: ListInvitationsQuery,
  dependencies: ActivationServiceDependencies,
): Promise<ListInvitationsResponse> {
  const limit = query.limit ?? QUERIES_LIMIT_DEFAULT;
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;
  const nowMs = dependencies.clock.now().getTime();

  const ordered = db.orm.public.Invitation.select(
    'id',
    'email',
    'role',
    'createdAt',
    'expiresAt',
    'usedAt',
    'revokedAt',
  ).orderBy([
    (invitation) => invitation.createdAt.desc(),
    (invitation) => invitation.id.desc(),
  ]);

  const [rows, totals] = await Promise.all([
    (cursor
      ? ordered.cursor({ createdAt: cursor.createdAt, id: cursor.id })
      : ordered
    )
      .limit(limit + 1)
      .all(),
    db.orm.public.Invitation.aggregate((aggregate) => ({
      total: aggregate.count(),
    })),
  ]);

  const invitations = rows.slice(0, limit);
  const last = invitations[invitations.length - 1];

  return {
    invitations: invitations.map((row) => {
      const state = deriveInvitationState(
        {
          usedAt: row.usedAt,
          revokedAt: row.revokedAt,
          expiresAtMs: row.expiresAt.epochMilliseconds,
        },
        nowMs,
      );

      return {
        id: row.id,
        email: row.email,
        role: row.role,
        createdAt: row.createdAt.toString(),
        expiresAt: row.expiresAt.toString(),
        usedAt: row.usedAt?.toString() ?? null,
        revokedAt: row.revokedAt?.toString() ?? null,
        valid: state.valid,
        expired: state.expired,
        used: state.used,
        revoked: state.revoked,
      };
    }),
    nextCursor:
      rows.length > limit && last
        ? encodeCursor({ createdAt: last.createdAt, id: last.id })
        : null,
    pagination: { limit, total: totals.total },
  };
}

export async function listAccounts(
  query: ListAccountsQuery,
): Promise<ListAccountsResponse> {
  const limit = query.limit ?? QUERIES_LIMIT_DEFAULT;
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;

  const byRole = query.role
    ? db.orm.public.User.where((user) => user.role.eq(query.role as UserRole))
    : db.orm.public.User;

  const byStatus = query.status
    ? byRole.where((user) => user.status.eq(query.status as UserStatus))
    : byRole;

  const filtered = query.search
    ? byStatus.where((user) =>
        or(
          user.email.ilike(`%${escapeLike(query.search as string)}%`),
          user.name.ilike(`%${escapeLike(query.search as string)}%`),
        ),
      )
    : byStatus;

  const ordered = filtered
    .select('id', 'email', 'name', 'role', 'status', 'lastLoginAt', 'createdAt')
    .orderBy([(user) => user.createdAt.desc(), (user) => user.id.desc()]);

  const [rows, totals] = await Promise.all([
    (cursor
      ? ordered.cursor({ createdAt: cursor.createdAt, id: cursor.id })
      : ordered
    )
      .limit(limit + 1)
      .all(),
    filtered.aggregate((aggregate) => ({
      total: aggregate.count(),
    })),
  ]);

  const accounts = rows.slice(0, limit);
  const last = accounts[accounts.length - 1];
  const verifiedIds = await listVerifiedUserIds(
    db,
    accounts.map((account) => account.id),
  );

  return {
    accounts: accounts.map((row) => ({
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      status: row.status,
      lastLoginAt: row.lastLoginAt === null ? null : row.lastLoginAt.toString(),
      createdAt: row.createdAt.toString(),
      verified: verifiedIds.has(row.id),
    })),
    nextCursor:
      rows.length > limit && last
        ? encodeCursor({ createdAt: last.createdAt, id: last.id })
        : null,
    pagination: { limit, total: totals.total },
  };
}

export async function countProfessionalAccountsCreatedInRange(
  start: Temporal.Instant,
  endExclusive: Temporal.Instant,
): Promise<number> {
  const aggregate = await db.orm.public.User.where((user) =>
    user.role.in([UserRole.NUTRITIONIST, UserRole.PHARMACY]),
  )
    .where((user) => user.createdAt.gte(start))
    .where((user) => user.createdAt.lt(endExclusive))
    .aggregate((user) => ({ total: user.count() }));

  return aggregate.total;
}

export async function countActiveProfessionalAccounts(): Promise<number> {
  const aggregate = await db.orm.public.User.where((user) =>
    and(
      user.role.in([UserRole.NUTRITIONIST, UserRole.PHARMACY]),
      user.status.eq(UserStatus.ACTIVE),
    ),
  ).aggregate((user) => ({ total: user.count() }));

  return aggregate.total;
}

export async function changeAccountStatus(
  id: string,
  action: AccountStatusAction,
  actor: AccessActor,
  auditContext: AccessAuditContext,
): Promise<ChangeStatusResponse> {
  return db.transaction(async (tx) => {
    const target = await tx.orm.public.User.where({ id }).first();

    if (!target) {
      throw new NotFoundError('Compte');
    }

    const transition = statusTransitionFor(action);

    if (
      transition === null ||
      !canChangeStatus(actor, { id: target.id, status: target.status }, action)
    ) {
      throw new ConflictError(
        "Cette modification de statut n'est pas autorisée.",
        { userId: target.id, action },
      );
    }

    const transitionCount = await tx.orm.public.User.where({
      id: target.id,
      status: target.status,
    }).updateAndCount({ status: transition.to });

    if (transitionCount === 0) {
      throw new ConflictError(
        'Le compte a été modifié par une autre opération.',
        { userId: target.id, action },
      );
    }

    if (action === 'suspend' || action === 'revoke') {
      await tx.orm.public.Session.where({ userId: target.id })
        .deleteAll()
        .toArray();
    }

    await logAudit(
      {
        resource: {
          type: ACCESS_RESOURCES_TYPE.USER,
          id: target.id,
        },
        action: STATUS_AUDIT_ACTIONS[action],

        metadata: {
          email: target.email,
          role: target.role,
        },
      },
      {
        userId: actor.id,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent ?? null,
      },
      tx,
    );

    return { userId: target.id, status: transition.to };
  });
}

export async function getMe(userId: string): Promise<MeResponse> {
  const row = await db.orm.public.User.select(
    'id',
    'email',
    'name',
    'role',
    'status',
    'twoFactorEnabled',
    'lastLoginAt',
  )
    .where({ id: userId })
    .first();

  if (!row) {
    throw new NotFoundError('Compte');
  }

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    status: row.status,
    twoFactorEnabled: row.twoFactorEnabled,
    lastLoginAt: row.lastLoginAt === null ? null : row.lastLoginAt.toString(),
    permissions: permissionsForRole(row.role),
  };
}

export async function getResetPasswordTokenState(
  token: string,
  deps: ActivationServiceDependencies,
): Promise<ResetPasswordStateResponse> {
  const invalidTokenState: ResetPasswordStateResponse = {
    valid: false,
    expired: false,
  };
  if (token.trim() === '') return invalidTokenState;

  const verification = await db.orm.public.Verification.where({
    identifier: `reset-password:${token}`,
  }).first();

  if (!verification) return invalidTokenState;
  const nowMs = deps.clock.now().getTime();
  if (nowMs > verification.expiresAt.epochMilliseconds) {
    return {
      valid: false,
      expired: true,
    };
  }

  const user = await db.orm.public.User.where({
    id: verification.value,
  })
    .select('email')
    .first();
  if (!user) {
    throw new NotFoundError('User');
  }

  return {
    valid: true,
    expired: false,
    maskedEmail: maskEmail(user.email),
  };
}
