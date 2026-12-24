import { queryOptions } from '@tanstack/react-query';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

export const meQueryKeys = ['me', 'profiles'] as const;

export async function fetchMe() {
  return unwrap(await api.profiles.me.get());
}

export const meQueryOptions = queryOptions({
  queryKey: meQueryKeys,
  queryFn: () => fetchMe(),
});
