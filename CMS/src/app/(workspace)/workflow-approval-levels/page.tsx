'use client';

import React from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/system-states";

interface WorkflowDagRow {
  id: string;
  name: string;
  description?: string | null;
  triggerType?: string;
  entityType?: string;
  isActive?: boolean;
  steps?: Array<{ id?: string; stepOrder?: number; name?: string; approverRole?: string; slaHours?: number }>;
  updatedAt?: string;
}

export default function WorkflowApprovalLevelsPage() {
  const { data: dags = [], isLoading, refetch } = useQuery<WorkflowDagRow[]>({
    queryKey: ["workflow-approval-levels-live"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/workflows/dags");
        const rows = res?.dags || res?.data || (Array.isArray(res) ? res : []);
        return Array.isArray(rows) ? rows : [];
      } catch {
        return [];
      }
    },
    staleTime: 30_000,
  });

  const activeCount = dags.filter((d) => d.isActive !== false).length;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Workflow Approval Hierarchy Levels"
        description="Live multi-tier approval chains, SLA escalation rules, and automation workflows configured for this workspace."
        actions={
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>
              <i className="ph ph-arrows-clockwise mr-1.5" />
              Refresh
            </Button>
            <Link href="/workflows">
              <Button type="button" size="sm" variant="primary">
                <i className="ph ph-flow-arrow mr-1.5" />
                Open Workflow Studio
              </Button>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Configured Workflows</p>
              <p className="text-2xl font-bold text-foreground mt-1">{dags.length}</p>
            </div>
            <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <i className="ph-duotone ph-git-branch text-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Active Enforced</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">{activeCount}</p>
            </div>
            <div className="size-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <i className="ph-duotone ph-shield-check text-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Total Approval Tiers</p>
              <p className="text-2xl font-bold text-foreground mt-1">
                {dags.reduce((sum, d) => sum + (Array.isArray(d.steps) ? d.steps.length : 0), 0)}
              </p>
            </div>
            <div className="size-10 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center">
              <i className="ph-duotone ph-stack text-xl" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        {isLoading ? (
          <CardContent className="p-6 text-sm text-muted-foreground">Loading live approval workflows...</CardContent>
        ) : dags.length === 0 ? (
          <CardContent className="p-6">
            <EmptyState
              illustration="pipelines"
              title="No approval hierarchies configured yet"
              description="Create multi-level approval workflows in Workflow Studio to enforce leave, expense, payroll, and purchase approvals."
            />
            <div className="flex justify-center mt-2">
              <Link href="/workflows">
                <Button type="button" size="sm" variant="primary">
                  <i className="ph ph-plus mr-1.5" />
                  Configure Workflow
                </Button>
              </Link>
            </div>
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/80">
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">
                    Workflow Name
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">
                    Entity / Trigger
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">
                    Tiers
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">
                    Status
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                    Manage
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {dags.map((dag) => (
                  <tr key={dag.id} className="hover:bg-muted/40 transition-colors">
                    <td className="p-3">
                      <div className="font-semibold text-foreground">{dag.name}</div>
                      {dag.description ? <div className="text-xs text-muted-foreground">{dag.description}</div> : null}
                    </td>
                    <td className="p-3 text-xs text-muted-foreground">
                      <Badge variant="soft" className="text-[10px]">
                        {dag.entityType || dag.triggerType || "General"}
                      </Badge>
                    </td>
                    <td className="p-3 text-center font-mono text-xs font-semibold">
                      {Array.isArray(dag.steps) ? dag.steps.length : 0}
                    </td>
                    <td className="p-3 text-center">
                      <Badge variant={dag.isActive !== false ? "success" : "warning"} className="text-[10px]">
                        {dag.isActive !== false ? "ACTIVE" : "PAUSED"}
                      </Badge>
                    </td>
                    <td className="p-3 text-right">
                      <Link href="/workflows">
                        <Button type="button" size="xs" variant="outline">
                          Edit in Studio
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
