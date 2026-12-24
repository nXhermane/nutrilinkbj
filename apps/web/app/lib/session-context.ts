import { createContext } from 'react-router';

import type { authClient } from '~/lib/auth-client';

export type Session = typeof authClient.$Infer.Session;
export type User = typeof authClient.$Infer.Session.user;

export const sessionContext = createContext<Session | null>(null);
