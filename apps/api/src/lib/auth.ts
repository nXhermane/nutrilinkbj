import type { UserRow } from '@nutrilink/database';
import { UserStatus, UserRole } from '@nutrilink/database';
import { APIError, betterAuth } from 'better-auth';
import { prisma8Adapter } from 'better-auth-adapter-prisma8';
import { twoFactor } from 'better-auth/plugins';

import { createDefaultMailer } from '../providers/mailer/mailer.factory';
import { API_VERSION_PREFIX } from './api-version';
import { sendOnPasswordChange, sendPasswordResetEmail } from './auth-email';
import { db } from './db';
import { env } from './env';
import { logger } from './logger';

const authMailer = createDefaultMailer();

export const SESSION_GUARD_MESSAGE =
  "Compte inactif, suspendu ou en attente d'invitation.";

type AccountStatusFinder = (
  userId: string,
) => Promise<Pick<UserRow, 'status'> | null>;

// Garde-fou de statut à la création de session
export async function assertAccountActiveForSession(
  userId: string,
  findAccountStatus: AccountStatusFinder,
): Promise<void> {
  const account = await findAccountStatus(userId);
  if (!account || account.status !== UserStatus.ACTIVE) {
    throw new APIError('UNAUTHORIZED', {
      message: SESSION_GUARD_MESSAGE,
      code: 'FAILED_TO_CREATE_SESSION',
    });
  }
}

async function findAccountStatusByUserId(
  userId: string,
): ReturnType<AccountStatusFinder> {
  const user = await db.orm.public.User.where({ id: userId }).first();
  return user ? { status: user.status } : null;
}

const googleProvider = env.GOOGLE_CLIENT_ID
  ? {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET!,
        accessType: 'online' as const,
      },
    }
  : {};

/** @internal */
export const auth = betterAuth({
  database: prisma8Adapter(db, {
    provider: 'postgresql',
    transaction: true,
  }),
  basePath: `${API_VERSION_PREFIX}/auth`,
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: [env.APP_URL, env.BETTER_AUTH_URL],

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
  rateLimit: {
    enabled: env.NODE_ENV !== 'development',
    window: 60,
    max: 60,
    customRules: {
      '/get-session': {
        window: 60,
        max: 120,
      },
      '/sign-in/email': { window: 300, max: 10 },
      '/two-factor/verify': { window: 300, max: 10 },
    },
  },

  advanced: {
    ipAddress: {
      ipAddressHeaders: [
        'cf-connecting-ip',
        'x-client-ip',
        'x-real-ip',
        'x-forwarded-for',
      ],
    },
    crossSubDomainCookies: {
      enabled: env.NODE_ENV === 'production',
      domain: env.COOKIE_DOMAIN,
    },
    defaultCookieAttributes: {
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
    },
  },

  user: {
    additionalFields: {
      role: {
        type: 'string',
        required: true,
        defaultValue: UserRole.NUTRITIONIST,
        input: false,
      },
      status: {
        type: 'string',
        required: true,
        defaultValue: UserStatus.INVITED,
        input: false,
      },
      lastLoginAt: {
        type: 'date',
        required: false,
      },
      deletedAt: {
        type: 'date',
        required: false,
      },
    },
  },

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    revokeSessionsOnPasswordReset: true,
    async sendResetPassword({ user, token }) {
      void sendPasswordResetEmail(authMailer, {
        to: user.email,
        token,
      })
        .then((result) => {
          if (!result.ok) {
            logger.error("Échec de l'envoi de l'email de réinitialisation", {
              userId: user.id,
              reason: result.error ?? 'échec inconnu',
            });
          }
        })
        .catch((e) => {
          logger.error("Échec de l'envoi de l'email de réinitialisation", e);
        });
    },
    async onPasswordReset({ user }) {
      void sendOnPasswordChange(authMailer, user.email, { name: user.name })
        .then((result) => {
          if (!result.ok) {
            logger.error(
              "Échec de l'envoi de l'email de changement de password",
              {
                userId: user.id,
                reason: result.error ?? 'échec inconnu',
              },
            );
          }
        })
        .catch((e) => {
          logger.error(
            "Échec de l'envoi de l'email de changement de password",
            e,
          );
        });
    },
  },
  socialProviders: googleProvider,

  plugins: [
    twoFactor({
      issuer: 'NutriLink',
      otpOptions: {
        period: 30,
        digits: 6,
      },
    }),
  ],
  databaseHooks: {
    session: {
      create: {
        before: (session) =>
          assertAccountActiveForSession(
            session.userId,
            findAccountStatusByUserId,
          ),
        after: async (session) => {
          try {
            await db.orm.public.User.where({ id: session.userId }).update({
              lastLoginAt: Temporal.Instant.fromEpochMilliseconds(Date.now()),
            });
          } catch (e) {
            logger.error('Échec de mise a jour de lastLoginAt', { error: e });
          }
        },
      },
    },
  },
  logger: {
    disabled: env.NODE_ENV === 'test',
    level: env.NODE_ENV === 'production' ? 'warn' : 'debug',
    log: (level, message, ...args) => {
      const properties =
        args.length > 0
          ? {
              args: args.map((arg) =>
                arg instanceof Error
                  ? { name: arg.name, message: arg.message, stack: arg.stack }
                  : arg,
              ),
            }
          : undefined;

      switch (level) {
        case 'error':
          logger.error(message, properties);
          break;
        case 'warn':
          logger.warn(message, properties);
          break;
        case 'debug':
          logger.debug(message, properties);
          break;
        default:
          logger.info(message, properties);
          break;
      }
    },
  },
});
