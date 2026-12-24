import type { UserRole } from '@nutrilink/database/enums';
import {
  redirect,
  type DataStrategyResult,
  type MiddlewareFunction,
} from 'react-router';

import { authClient } from '~/lib/auth-client';
import { sessionContext } from '~/lib/session-context';

import { queryClient } from './query-client';
import { ROLE_HOME } from './ui-meta';

type ClientMiddleware = MiddlewareFunction<Record<string, DataStrategyResult>>;

export const requireSession: ClientMiddleware = async (
  { request, context },
  next,
) => {
  const { data: session } = await authClient.getSession();
  if (!session) {
    const { pathname, search } = new URL(request.url);
    queryClient.clear();
    throw redirect(
      `/auth/sign-in?redirectTo=${encodeURIComponent(pathname + search)}`,
    );
  }
  context.set(sessionContext, session);
  return next();
};

export const requireRole =
  (roles: UserRole[]): ClientMiddleware =>
  ({ context, request }, next) => {
    const session = context.get(sessionContext);
    if (!session) {
      const { pathname, search } = new URL(request.url);
      throw redirect(
        `/auth/sign-in?redirectTo=${encodeURIComponent(pathname + search)}`,
      );
    }
    if (session && !roles.includes(session.user.role as UserRole)) {
      throw redirect(ROLE_HOME[session.user.role as UserRole] ?? '/');
    }
    return next();
  };
