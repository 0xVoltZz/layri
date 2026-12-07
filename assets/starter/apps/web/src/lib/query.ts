// Shared query defaults: fail offline requests explicitly and retry reads at most once.
import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './rpc';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: 'always',
      staleTime: 30_000,
      retry: (count, error) => count < 1 && error instanceof ApiError && (error.kind === 'network' || (error.status ?? 0) >= 500),
      refetchOnWindowFocus: false,
    },
    mutations: { networkMode: 'always', retry: false },
  },
});
