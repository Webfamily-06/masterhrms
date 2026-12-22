"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export function workspaceSubscriptionQueryKey(tenantId?: string | null) {
  return ["workspace-subscription-shell", tenantId ?? "active"] as const;
}

export function useWorkspaceSubscription(options?: {
  tenantId?: string | null;
  enabled?: boolean;
}) {
  const tenantId = options?.tenantId ?? null;
  const enabled = options?.enabled ?? Boolean(tenantId);

  return useQuery<any>({
    queryKey: workspaceSubscriptionQueryKey(tenantId),
    queryFn: async () => {
      const res: any = await api.get("/workspace/subscription");
      return res?.data ?? res ?? null;
    },
    enabled,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });
}
