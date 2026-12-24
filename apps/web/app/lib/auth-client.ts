import { inferAdditionalFields } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

import { env } from './env';

export const authClient = createAuthClient({
  baseURL: env.API_URL,
  basePath: '/api/v1/auth',
  fetchOptions: { credentials: 'include' },
  plugins: [
    inferAdditionalFields({
      user: {
        role: {
          type: 'string',
          required: true,
        },
        status: {
          type: 'string',
          required: true,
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
    }),
  ],
});

export const useSession = authClient.useSession;
