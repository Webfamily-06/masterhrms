'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { api, getAuthToken } from '@/lib/api';
import { extractRolesFromToken, resolveDefaultRoute } from '@/lib/auth-navigation';
import { Loader2 } from 'lucide-react';

export default function DashboardRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const memToken = typeof window !== 'undefined' ? getAuthToken() : '';
      if (memToken) {
        const { roles, isImpersonating } = extractRolesFromToken(memToken);
        const target = resolveDefaultRoute(roles || [], undefined, { isImpersonating });
        router.replace(target || '/hrm-dashboard');
        return;
      }
      try {
        const me = await api.get('/auth/me');
        if (cancelled) return;
        const roles: string[] = Array.isArray(me?.roles) ? me.roles : [];
        const target = resolveDefaultRoute(roles, undefined, { isImpersonating: Boolean(me?.isImpersonating) });
        router.replace(target || '/hrm-dashboard');
      } catch {
        if (!cancelled) {
          router.replace('/login');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <div className="flex h-[60vh] w-full flex-col items-center justify-center gap-3">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
      <p className="text-sm text-muted-foreground font-medium">Resolving your dashboard...</p>
    </div>
  );
}
