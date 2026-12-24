import { queryOptions } from '@tanstack/react-query';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export const settingsProfileQueryKeys = {
  me: (userId: string) => ['me', 'profiles', userId] as const,
  all: ['me', 'profiles'] as const,
};

export const settingsProfileQueryOptions = (userId: string) =>
  queryOptions({
    queryKey: settingsProfileQueryKeys.me(userId),
    queryFn: async () => unwrap(await api.profiles.me.get()),
  });
