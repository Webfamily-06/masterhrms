import { useAppStore } from '@/store/app-store';

/**
 * Builds an explicit tenant- and user-scoped TanStack Query key.
 * Format: ['t', tenantId, 'u', userId, ...parts]
 */
export function qk(
  tenantId: string | null | undefined,
  userId: string | null | undefined,
  ...parts: readonly unknown[]
): readonly unknown[] {
  return ['t', tenantId || 'anon', 'u', userId || 'anon', ...parts] as const;
}

/**
 * Hook returning a memoized tenant+user scoped key builder for components and screens.
 */
export function useTenantScope(): { tenantId: string; userId: string } {
  const tenantId = useAppStore((s) => s.user?.tenantId || s.tenant.id || s.tenant.slug || 'anon');
  const userId = useAppStore((s) => s.user?.id || 'anon');
  return { tenantId, userId };
}
