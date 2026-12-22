"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import {
  UserPermissionOverridesPanel,
  type PermissionCatalogEntry,
} from "@/components/roles/user-permission-overrides-panel";

export default function TenantUserAccessOverridesTab() {
  const { data: permissions = [], isLoading } = useQuery<PermissionCatalogEntry[]>({
    queryKey: ["workspace-permissions-catalog-list"],
    queryFn: async () => {
      const res: any = await api.get("/workspace/permissions");
      const raw = res?.data || res || {};
      return Array.isArray(raw.permissions) ? raw.permissions : [];
    },
    staleTime: 60_000,
  });

  if (isLoading && permissions.length === 0) {
    return (
      <div className="rounded-xl border border-border/70 bg-card p-8 text-center text-xs text-muted-foreground">
        Loading workspace permission catalog...
      </div>
    );
  }

  return <UserPermissionOverridesPanel permissions={permissions} />;
}
