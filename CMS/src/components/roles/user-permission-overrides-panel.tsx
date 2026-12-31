'use client';

import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { SESSION_USER_QUERY_KEY } from "@/lib/session";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface RbacDirectoryUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
  baseRole: string;
  workspaceRoleId: string | null;
  workspaceRoleName: string | null;
  overridesCount: number;
  permissionVersion: number;
}

export interface PermissionCatalogEntry {
  id: string;
  code: string;
  module: string;
  resource: string;
  action: string;
  name: string;
}

type OverrideEffect = "INHERIT" | "ALLOW" | "DENY";
type ScopeValue = "own" | "assigned" | "team" | "department" | "branch" | "tenant";

interface UserOverrideEntry {
  permissionCode: string;
  effect: OverrideEffect;
  scope: ScopeValue;
  reason: string;
}

export function UserPermissionOverridesPanel({
  permissions,
}: {
  permissions: PermissionCatalogEntry[];
}) {
  const queryClient = useQueryClient();
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [moduleFilter, setModuleFilter] = useState<string>("all");
  const [visibleLimit, setVisibleLimit] = useState<number>(100);
  const [draftOverrides, setDraftOverrides] = useState<Map<string, UserOverrideEntry>>(new Map());
  const [reasonNote, setReasonNote] = useState("");

  const {
    data: usersData,
    isLoading: usersLoading,
    isError: usersError,
    refetch: refetchUsers,
  } = useQuery<{ users: RbacDirectoryUser[] }>({
    queryKey: ["workspace-rbac-users"],
    queryFn: async () => {
      const res: any = await api.get("/workspace/rbac/users");
      return res?.data || res || { users: [] };
    },
  });

  const users = usersData?.users || [];

  useEffect(() => {
    if (!selectedUserId && users.length > 0) {
      setSelectedUserId(users[0].id);
    }
  }, [users, selectedUserId]);

  const {
    data: overrideData,
    isLoading: overrideLoading,
    isError: overrideError,
    refetch: refetchUserOverrides,
  } = useQuery<{
    userId: string;
    role: { id: string; name: string } | null;
    rolePermissions: string[];
    overrides: Array<{
      permissionCode: string;
      effect: "ALLOW" | "DENY";
      scope: ScopeValue;
      reason?: string | null;
    }>;
    effectivePermissions: string[];
    deniedPermissions: string[];
    permissionScopes: Record<string, string>;
  }>({
    queryKey: ["workspace-user-overrides", selectedUserId],
    enabled: Boolean(selectedUserId),
    queryFn: async () => {
      const res: any = await api.get(`/workspace/users/${selectedUserId}/permission-overrides`);
      return res?.data || res;
    },
  });

  useEffect(() => {
    const next = new Map<string, UserOverrideEntry>();
    for (const ov of overrideData?.overrides || []) {
      next.set(ov.permissionCode, {
        permissionCode: ov.permissionCode,
        effect: ov.effect,
        scope: (ov.scope || "tenant") as ScopeValue,
        reason: ov.reason || "",
      });
    }
    setDraftOverrides(next);
  }, [overrideData]);

  const saveOverridesMutation = useMutation({
    mutationFn: async () => {
      if (!selectedUserId) throw new Error("Select a user first.");
      const existingCodes = new Set((overrideData?.overrides || []).map((o) => o.permissionCode));
      const payload: Array<{ permissionCode: string; effect: OverrideEffect; scope: ScopeValue; reason?: string }> = [];

      for (const entry of draftOverrides.values()) {
        payload.push({
          permissionCode: entry.permissionCode,
          effect: entry.effect,
          scope: entry.scope,
          reason: entry.reason || reasonNote || "Tenant Admin individual exception",
        });
      }
      for (const prevCode of existingCodes) {
        if (!draftOverrides.has(prevCode)) {
          payload.push({
            permissionCode: prevCode,
            effect: "INHERIT",
            scope: "tenant",
            reason: reasonNote || "Reset to role inheritance",
          });
        }
      }

      return api.put(`/workspace/users/${selectedUserId}/permission-overrides`, {
        overrides: payload,
      });
    },
    onSuccess: (res: any) => {
      toast.success(res?.message || "User permission overrides saved & session cache invalidated.");
      queryClient.invalidateQueries({ queryKey: ["workspace-rbac-users"] });
      queryClient.invalidateQueries({ queryKey: ["workspace-user-overrides", selectedUserId] });
      queryClient.invalidateQueries({ queryKey: SESSION_USER_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ["workspace-bootstrap"] });
      refetchUserOverrides();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to save user overrides.");
    },
  });

  const modulesList = useMemo(() => {
    const set = new Set<string>();
    for (const p of permissions) set.add(p.module || "general");
    return Array.from(set).sort();
  }, [permissions]);

  const rolePermSet = useMemo(
    () => new Set(overrideData?.rolePermissions || []),
    [overrideData?.rolePermissions],
  );

  const allMatchingPermissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return permissions
      .filter((p) => (moduleFilter === "all" ? true : (p.module || "general") === moduleFilter))
      .filter((p) => {
        if (!q) return true;
        return (
          p.code.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          p.resource.toLowerCase().includes(q)
        );
      });
  }, [permissions, moduleFilter, searchQuery]);

  const visiblePermissions = useMemo(
    () =>
      visibleLimit === Infinity
        ? allMatchingPermissions
        : allMatchingPermissions.slice(0, visibleLimit),
    [allMatchingPermissions, visibleLimit]
  );

  const hasMorePermissions = visiblePermissions.length < allMatchingPermissions.length;

  const selectedUser = users.find((u) => u.id === selectedUserId);

  const setPermissionOverride = (code: string, effect: OverrideEffect, scope: ScopeValue = "tenant") => {
    setDraftOverrides((prev) => {
      const next = new Map(prev);
      if (effect === "INHERIT") {
        next.delete(code);
      } else {
        const existing = next.get(code);
        next.set(code, {
          permissionCode: code,
          effect,
          scope: existing?.scope || scope,
          reason: existing?.reason || reasonNote,
        });
      }
      return next;
    });
  };

  const setPermissionScope = (code: string, scope: ScopeValue) => {
    setDraftOverrides((prev) => {
      const next = new Map(prev);
      const existing = next.get(code);
      next.set(code, {
        permissionCode: code,
        effect: existing?.effect || "ALLOW",
        scope,
        reason: existing?.reason || reasonNote,
      });
      return next;
    });
  };

  return (
    <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
      <CardContent className="p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border/60 pb-4">
          <div className="space-y-1 max-w-2xl">
            <h3 className="text-sm font-bold text-foreground">
              Individual User Permission Overrides &amp; Exception Matrix
            </h3>
            <p className="text-xs text-muted-foreground">
              Configure per-user <strong>ALLOW</strong> or <strong>DENY</strong> exceptions on top of inherited role
              permissions. Explicit <strong>DENY</strong> always overrides both role inheritance and grants.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={saveOverridesMutation.isPending || !selectedUserId || overrideError}
            onClick={() => saveOverridesMutation.mutate()}
            className="min-h-11 text-xs bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
          >
            <i className={saveOverridesMutation.isPending ? "ph ph-spinner-gap animate-spin" : "ph ph-floppy-disk"} />
            Save User Overrides
          </Button>
        </div>

        {(usersError || overrideError) && (
          <div
            role="alert"
            className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-destructive"
          >
            <span className="font-medium">
              Failed to load permission overrides. Refresh before saving changes.
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                refetchUsers();
                if (selectedUserId) refetchUserOverrides();
              }}
              className="min-h-11 border-destructive/40 text-destructive hover:bg-destructive/10 text-xs font-semibold"
            >
              Retry
            </Button>
          </div>
        )}

        {/* User Selector + Effective Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">Workspace Member</label>
            <Select value={selectedUserId} onValueChange={setSelectedUserId} disabled={usersLoading}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder={usersLoading ? "Loading users..." : "Select workspace member"} />
              </SelectTrigger>
              <SelectContent>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.fullName} ({u.workspaceRoleName || u.baseRole})
                    {u.overridesCount > 0 ? ` · ${u.overridesCount} override(s)` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">Filter by Permission or Code</label>
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="e.g. project.tasks.delete, crm.leads..."
              className="h-9 text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">Module Scope</label>
            <Select value={moduleFilter} onValueChange={setModuleFilter}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Modules</SelectItem>
                {modulesList.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m.toUpperCase()}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {selectedUser && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/70 bg-muted/30 px-3.5 py-2.5 text-xs">
            <span className="font-semibold text-foreground">{selectedUser.fullName}</span>
            <span className="text-muted-foreground">({selectedUser.email})</span>
            <Badge variant="outline" className="text-[10px]">
              Role: {overrideData?.role?.name || selectedUser.workspaceRoleName || selectedUser.baseRole}
            </Badge>
            <Badge variant="soft" className="text-[10px]">
              {overrideData?.rolePermissions?.length || 0} Inherited
            </Badge>
            <Badge variant="success" className="text-[10px]">
              {Array.from(draftOverrides.values()).filter((d) => d.effect === "ALLOW").length} Explicit Allow
            </Badge>
            <Badge variant="destructive" className="text-[10px]">
              {Array.from(draftOverrides.values()).filter((d) => d.effect === "DENY").length} Explicit Deny
            </Badge>
            <Input
              value={reasonNote}
              onChange={(e) => setReasonNote(e.target.value)}
              placeholder="Audit reason for exception..."
              className="h-7 text-[11px] ml-auto w-full sm:w-64"
            />
          </div>
        )}

        {overrideLoading ? (
          <div className="py-10 text-center text-xs text-muted-foreground">
            <i className="ph ph-spinner-gap animate-spin text-xl text-primary block mx-auto mb-2" />
            Loading effective permissions...
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                Showing <strong className="text-foreground">{visiblePermissions.length}</strong> of{" "}
                <strong className="text-foreground">{allMatchingPermissions.length}</strong> matching permissions
                {allMatchingPermissions.length !== permissions.length
                  ? ` (${permissions.length} total in catalog)`
                  : ""}
              </span>
              {hasMorePermissions && (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11 text-xs"
                    onClick={() => setVisibleLimit((prev) => prev + 100)}
                  >
                    Load 100 More
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="min-h-11 text-xs"
                    onClick={() => setVisibleLimit(Infinity)}
                  >
                    Show All ({allMatchingPermissions.length})
                  </Button>
                </div>
              )}
            </div>
            <div className="overflow-x-auto border border-border/80 rounded-lg max-h-[520px] overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-muted/90 backdrop-blur-xs z-10 border-b border-border/70">
                  <tr>
                    <th className="p-2.5 text-[11px] uppercase tracking-wider text-muted-foreground">Permission</th>
                    <th className="p-2.5 text-[11px] uppercase tracking-wider text-muted-foreground">Inherited</th>
                    <th className="p-2.5 text-[11px] uppercase tracking-wider text-muted-foreground">Override Rule</th>
                    <th className="p-2.5 text-[11px] uppercase tracking-wider text-muted-foreground">Data Scope</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {visiblePermissions.map((perm) => {
                  const inherited = rolePermSet.has(perm.code);
                  const draft = draftOverrides.get(perm.code);
                  const effect: OverrideEffect = draft?.effect || "INHERIT";
                  const effectiveAllowed = effect === "DENY" ? false : effect === "ALLOW" ? true : inherited;

                  return (
                    <tr
                      key={perm.code}
                      className={cn(
                        "hover:bg-muted/30 transition-colors",
                        effect === "DENY" && "bg-rose-500/5",
                        effect === "ALLOW" && "bg-emerald-500/5",
                      )}
                    >
                      <td className="p-2.5">
                        <div className="font-semibold text-foreground">{perm.name}</div>
                        <div className="font-mono text-[10px] text-muted-foreground">{perm.code}</div>
                      </td>
                      <td className="p-2.5">
                        <Badge variant={inherited ? "soft" : "outline"} className="text-[10px]">
                          {inherited ? "From Role" : "Not in Role"}
                        </Badge>
                      </td>
                      <td className="p-2.5">
                        <div className="inline-flex items-center gap-1 rounded-md border border-border/80 p-0.5 bg-background">
                          {(["INHERIT", "ALLOW", "DENY"] as OverrideEffect[]).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setPermissionOverride(perm.code, opt)}
                              className={cn(
                                "px-2 py-1 rounded text-[10px] font-semibold transition-colors cursor-pointer",
                                effect === opt
                                  ? opt === "DENY"
                                    ? "bg-rose-600 text-white"
                                    : opt === "ALLOW"
                                      ? "bg-emerald-600 text-white"
                                      : "bg-primary text-primary-foreground"
                                  : "text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {opt === "INHERIT" ? (effectiveAllowed ? "Inherit (On)" : "Inherit (Off)") : opt}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="p-2.5 w-36">
                        <Select
                          value={draft?.scope || (overrideData?.permissionScopes?.[perm.code] as ScopeValue) || "tenant"}
                          onValueChange={(v) => setPermissionScope(perm.code, v as ScopeValue)}
                          disabled={effect === "DENY"}
                        >
                          <SelectTrigger className="h-7 text-[11px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="own">Own</SelectItem>
                            <SelectItem value="assigned">Assigned</SelectItem>
                            <SelectItem value="team">Team</SelectItem>
                            <SelectItem value="department">Department</SelectItem>
                            <SelectItem value="branch">Branch</SelectItem>
                            <SelectItem value="tenant">Tenant-wide</SelectItem>
                          </SelectContent>
                        </Select>
                      </td>
                    </tr>
                  );
                })}
                </tbody>
              </table>
            </div>
            {hasMorePermissions && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 text-xs"
                  onClick={() => setVisibleLimit((prev) => prev + 100)}
                >
                  Load Next 100 Permissions ({allMatchingPermissions.length - visiblePermissions.length} remaining)
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-11 text-xs"
                  onClick={() => setVisibleLimit(Infinity)}
                >
                  Show All {allMatchingPermissions.length}
                </Button>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
