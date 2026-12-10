import { QueryClient, hashKey } from '@tanstack/react-query';

let activeScopeResolver: () => { tenantId: string; userId: string } = () => ({
  tenantId: 'anon',
  userId: 'anon',
});

/**
 * Registers the live tenant/user scope reader from app-store without creating
 * a circular import between app-store and query-client.
 */
export function registerQueryScopeResolver(
  resolver: () => { tenantId: string; userId: string }
): void {
  activeScopeResolver = resolver;
}

/**
 * Shared TanStack QueryClient with automatic tenant+user hash isolation.
 * Every cached query is partitioned by active (tenantId, userId) even if a caller
 * passes an unscoped key, and signOut()/401 invokes appQueryClient.clear().
 */
export const appQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 2,
      retry: 1,
      queryKeyHashFn: (queryKey) => {
        const { tenantId, userId } = activeScopeResolver();
        const first = Array.isArray(queryKey) ? queryKey[0] : undefined;
        // Avoid double-prefixing keys already built with qk()
        if (first === 't') {
          return hashKey(queryKey);
        }
        return hashKey(['t', tenantId || 'anon', 'u', userId || 'anon', ...queryKey]);
      },
    },
  },
});

export function clearAllQueryCaches(): void {
  appQueryClient.clear();
}
