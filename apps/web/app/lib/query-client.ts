import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';

import { ApiError } from './error';

function handleUnauthorized() {
  queryClient.clear();

  const { pathname, search } = window.location;
  if (pathname.startsWith('/auth')) return;

  window.location.assign(
    `/auth/sign-in?redirectTo=${encodeURIComponent(pathname + search)}`,
  );
}

function onError(error: ApiError | Error) {
  if (error instanceof ApiError && error.status === 401) handleUnauthorized();
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError,
  }),
  mutationCache: new MutationCache({ onError }),
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 10,
      retry: (failureCount, error) => {
        const status = error instanceof ApiError ? error.status : 520;
        if (status !== undefined && status >= 400 && status < 500) return false;
        return failureCount < 1;
      },
    },
  },
});
