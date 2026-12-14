"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import {
  ExternalLink,
  GitBranch,
  Layers,
  CheckSquare,
  Compass,
  Kanban,
  ListChecks,
  MessageSquare,
  Send,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { LiveDataTransition, KpiGridSkeleton } from "@/components/ui/skeleton";
import { type ProjectIntegrationItem } from "../types";
import {
  ConnectIntegrationDrawer,
  type IntegrationConnectCredentials,
} from "../drawers/connect-integration-drawer";

function getAppBadge(providerKey: string) {
  switch (providerKey) {
    case "github":
      return { icon: <GitBranch className="size-5 text-white" />, bg: "bg-slate-900" };
    case "clickup":
      return { icon: <Layers className="size-5 text-white" />, bg: "bg-violet-600" };
    case "asana":
      return { icon: <Compass className="size-5 text-white" />, bg: "bg-rose-500" };
    case "jira":
      return { icon: <CheckSquare className="size-5 text-white" />, bg: "bg-blue-600" };
    case "trello":
      return { icon: <Kanban className="size-5 text-white" />, bg: "bg-sky-600" };
    case "microsoft_todo":
      return { icon: <ListChecks className="size-5 text-white" />, bg: "bg-indigo-600" };
    case "wrike":
      return { icon: <CheckSquare className="size-5 text-white" />, bg: "bg-emerald-500" };
    case "slack":
      return { icon: <MessageSquare className="size-5 text-white" />, bg: "bg-fuchsia-700" };
    case "telegram":
      return { icon: <Send className="size-5 text-white" />, bg: "bg-sky-500" };
    default:
      return { icon: <MessageCircle className="size-5 text-white" />, bg: "bg-emerald-600" };
  }
}

function formatSyncTimestamp(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface IntegrationsTabProps {
  projectId: string;
  workspaceName: string;
  canManage: boolean;
}

export function IntegrationsTab({ projectId, workspaceName, canManage }: IntegrationsTabProps) {
  const queryClient = useQueryClient();
  const [drawerItem, setDrawerItem] = useState<ProjectIntegrationItem | null>(null);
  const [syncingProvider, setSyncingProvider] = useState<string | null>(null);

  const { data: integrations = [], isLoading } = useQuery<ProjectIntegrationItem[]>({
    queryKey: ["project-integrations", projectId],
    queryFn: async () => {
      const res: any = await api.get(`/projects/${projectId}/integrations`);
      const raw = res?.data || res || {};
      return Array.isArray(raw.integrations) ? raw.integrations : [];
    },
    enabled: Boolean(projectId),
  });

  const toggleMutation = useMutation({
    mutationFn: async ({
      providerKey,
      isEnabled,
      credentials,
    }: {
      providerKey: string;
      isEnabled: boolean;
      credentials?: IntegrationConnectCredentials;
    }) => api.put(`/projects/${projectId}/integrations/${providerKey}`, { isEnabled, ...(credentials || {}) }),
    onSuccess: (_data, vars) => {
      toast.success(vars.isEnabled ? "Integration connected" : "Integration disconnected");
      setDrawerItem(null);
      queryClient.invalidateQueries({ queryKey: ["project-integrations", projectId] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to update"),
  });

  const syncMutation = useMutation({
    mutationFn: async ({ providerKey }: { providerKey: string; name: string }) => {
      setSyncingProvider(providerKey);
      return api.post(`/projects/${projectId}/integrations/${providerKey}/sync`, {});
    },
    onSuccess: (res: any, vars) => {
      const payload = res?.data || res || {};
      const created = Number(payload.created || 0);
      const updated = Number(payload.updated || 0);
      const summary =
        created > 0 || updated > 0
          ? `${vars.name} synced: ${created} created, ${updated} updated`
          : `${vars.name} sync completed`;
      toast.success(summary);
      queryClient.invalidateQueries({ queryKey: ["project-integrations", projectId] });
      queryClient.invalidateQueries({ queryKey: ["project-workspace-detail", projectId] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Sync failed");
    },
    onSettled: () => {
      setSyncingProvider(null);
    },
  });

  const management = integrations.filter((i) => i.category === "management");
  const communications = integrations.filter((i) => i.category === "communications");

  const renderSection = (title: string, items: ProjectIntegrationItem[]) => (
    <div className="space-y-3">
      <h4 className="text-xs font-medium text-muted-foreground">{title}</h4>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {items.map((app) => {
          const badge = getAppBadge(app.providerKey);
          return (
            <div
              key={app.providerKey}
              data-testid={`integration-card-${app.providerKey}`}
              className="bg-card border border-border/80 rounded-2xl p-5 shadow-2xs flex flex-col justify-between gap-4 hover:border-border transition-all"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={cn(
                      "size-10 rounded-xl flex items-center justify-center shrink-0",
                      badge.bg
                    )}
                  >
                    {badge.icon}
                  </div>
                  <div>
                    <h5 className="text-sm font-semibold text-foreground">{app.name}</h5>
                    <a
                      href={`https://${app.domain}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-amber-600"
                    >
                      {app.domain}
                      <ExternalLink className="size-3 text-amber-400" />
                    </a>
                  </div>
                </div>

                <Switch
                  disabled={!canManage}
                  checked={app.isEnabled}
                  data-testid={`switch-integration-${app.providerKey}`}
                  onCheckedChange={(checked) => {
                    if (!canManage) return;
                    if (checked) {
                      setDrawerItem(app);
                    } else {
                      toggleMutation.mutate({ providerKey: app.providerKey, isEnabled: false });
                    }
                  }}
                />
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">{app.description}</p>

              {app.category === "management" && app.isEnabled && (
                <div className="pt-3 border-t border-border/60 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex flex-col gap-0.5">
                    {app.lastSyncedAt ? (
                      <span className="text-[11px] text-muted-foreground truncate">
                        Last synced {formatSyncTimestamp(app.lastSyncedAt)}
                        {typeof app.syncedCount === "number" && app.syncedCount > 0
                          ? ` (${app.syncedCount} synced)`
                          : ""}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 font-medium">
                        <ShieldCheck className="size-3.5 shrink-0" />
                        <span>{app.hasApiToken ? "Vault Secured" : "Connected"}</span>
                      </span>
                    )}
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={!canManage || syncingProvider === app.providerKey}
                    data-testid={`btn-sync-integration-${app.providerKey}`}
                    onClick={() =>
                      syncMutation.mutate({
                        providerKey: app.providerKey,
                        name: app.name,
                      })
                    }
                    className="shrink-0 gap-1.5 rounded-lg"
                  >
                    <RefreshCw
                      className={cn(
                        "size-3.5",
                        syncingProvider === app.providerKey && "animate-spin"
                      )}
                    />
                    <span>{syncingProvider === app.providerKey ? "Syncing..." : "Sync Now"}</span>
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-6" data-testid="project-tab-integrations">
      <div className="border-b border-border/60 pb-3">
        <h3 className="text-base font-semibold text-foreground">Integrations</h3>
      </div>

      <LiveDataTransition isLoading={isLoading} skeleton={<KpiGridSkeleton count={6} />}>
        <div className="space-y-6">
          {renderSection("Management", management)}
          {renderSection("Communications", communications)}
        </div>
      </LiveDataTransition>

      <ConnectIntegrationDrawer
        open={Boolean(drawerItem)}
        integration={drawerItem}
        workspaceName={workspaceName}
        connecting={toggleMutation.isPending}
        onClose={() => setDrawerItem(null)}
        onConfirmConnect={async (credentials) => {
          if (!drawerItem) return;
          await toggleMutation.mutateAsync({
            providerKey: drawerItem.providerKey,
            isEnabled: true,
            credentials,
          });
        }}
      />
    </div>
  );
}
