"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { ExternalLink, GitBranch, Layers, CheckSquare, Compass, MessageSquare, Send, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Switch } from "@/components/ui/switch";
import { type ProjectIntegrationItem } from "../types";
import { ConnectIntegrationDrawer } from "../drawers/connect-integration-drawer";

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

interface IntegrationsTabProps {
  projectId: string;
  workspaceName: string;
  canManage: boolean;
}

export function IntegrationsTab({ projectId, workspaceName, canManage }: IntegrationsTabProps) {
  const queryClient = useQueryClient();
  const [drawerItem, setDrawerItem] = useState<ProjectIntegrationItem | null>(null);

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
    mutationFn: async ({ providerKey, isEnabled }: { providerKey: string; isEnabled: boolean }) =>
      api.put(`/projects/${projectId}/integrations/${providerKey}`, { isEnabled }),
    onSuccess: (_data, vars) => {
      toast.success(vars.isEnabled ? "Integration connected" : "Integration disconnected");
      setDrawerItem(null);
      queryClient.invalidateQueries({ queryKey: ["project-integrations", projectId] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to update"),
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

      {isLoading ? (
        <div className="text-xs text-muted-foreground py-8 text-center">Loading integrations...</div>
      ) : (
        <div className="space-y-6">
          {renderSection("Management", management)}
          {renderSection("Communications", communications)}
        </div>
      )}

      <ConnectIntegrationDrawer
        open={Boolean(drawerItem)}
        integration={drawerItem}
        workspaceName={workspaceName}
        connecting={toggleMutation.isPending}
        onClose={() => setDrawerItem(null)}
        onConfirmConnect={async () => {
          if (!drawerItem) return;
          await toggleMutation.mutateAsync({
            providerKey: drawerItem.providerKey,
            isEnabled: true,
          });
        }}
      />
    </div>
  );
}
