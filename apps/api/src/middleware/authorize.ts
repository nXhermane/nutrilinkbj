import type { UserRole } from '@nutrilink/database';
import { Elysia } from 'elysia';

import { auth } from '../lib/auth';
import { ForbiddenError, UnauthorizedError } from '../lib/errors';
import { authenticate } from './authenticate';

export type AuthUser = typeof auth.$Infer.Session.user;

export const authorize = new Elysia({ name: 'authorize' })
  .use(authenticate)
  .macro({
    role: (requiredRole: UserRole | UserRole[]) => ({
      auth: true,
      beforeHandle(ctx) {
        const user = (ctx as unknown as { user?: AuthUser }).user;
        if (!user) {
          throw new UnauthorizedError('Session invalide ou expirée');
        }

        const allowedRoles = Array.isArray(requiredRole)
          ? requiredRole
          : [requiredRole];

        if (!allowedRoles.includes(user.role as UserRole)) {
          throw new ForbiddenError(
            'Permissions insuffisantes pour cette action',
          );
        }
      },
    }),
  });
