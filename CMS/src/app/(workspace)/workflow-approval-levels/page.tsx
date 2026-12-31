'use client';

import React from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/system-states";

interface WorkflowApprovalStep {
  id?: string;
  stepOrder?: number;
  name?: string;
  approverType?: string;
  approverValue?: string | null;
  approverRole?: string | null;
  approvalMode?: string;
  slaHours?: number | null;
}

interface WorkflowDefinitionRow {
  id: string;
  name: string;
  description?: string | null;
  module?: string;
  entityType?: string;
  triggerType?: string;
  isActive?: boolean;
  steps?: WorkflowApprovalStep[];
  updatedAt?: string;
}

export default function WorkflowApprovalLevelsPage() {
  const { data: workflows = [], isLoading, isError, error, refetch } = useQuery<WorkflowDefinitionRow[]>({
    queryKey: ["workflow-approval-levels-live"],
    queryFn: async () => {
      const res: any = await api.get("/v1/hr/workflows");
      const rows = res?.workflows || res?.data || (Array.isArray(res) ? res : []);
      return Array.isArray(rows) ? rows : [];
    },
    staleTime: 30_000,
    retry: false,
  });

  const activeCount = workflows.filter((w) => w.isActive !== false).length;
  const totalTiers = workflows.reduce(
    (sum, w) => sum + (Array.isArray(w.steps) ? w.steps.length : 0),
    0
  );

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Workflow Approval Hierarchy Levels"
        description="Live multi-tier approval chains, SLA escalation rules, and role approver hierarchies configured for this workspace."
        actions={
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => refetch()}>
              <i className="ph ph-arrows-clockwise mr-1.5" />
              Refresh
            </Button>
            <Link href="/workflows">
              <Button type="button" size="sm" variant="primary" className="min-h-11">
                <i className="ph ph-flow-arrow mr-1.5" />
                Open Workflow Studio
              </Button>
            </Link>
          </div>
        }
      />

      {isError && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-destructive flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Failed to load approval hierarchy definitions</p>
              <p className="text-destructive/90">
                {(error as any)?.message || "Workspace Administrator or HR permissions are required to view approval workflows."}
              </p>
            </div>
          </div>
          <Button type="button" size="sm" variant="outline" className="min-h-11 shrink-0" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Configured Approval Chains</p>
              <p className="text-2xl font-bold text-foreground mt-1">{workflows.length}</p>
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
              <p className="text-2xl font-bold text-foreground mt-1">{totalTiers}</p>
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
        ) : workflows.length === 0 ? (
          <CardContent className="p-6">
            <EmptyState
              illustration="pipelines"
              title="No approval hierarchies configured yet"
              description="Create multi-level approval workflows in Workflow Studio to enforce leave, expense, payroll, and purchase approvals."
            />
            <div className="flex justify-center mt-2">
              <Link href="/workflows">
                <Button type="button" size="sm" variant="primary" className="min-h-11">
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
                    Entity / Module
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">
                    Approval Tiers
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
                {workflows.map((wf) => {
                  const steps = Array.isArray(wf.steps) ? wf.steps : [];
                  return (
                    <tr key={wf.id} className="hover:bg-muted/40 transition-colors align-top">
                      <td className="p-3">
                        <div className="font-semibold text-foreground">{wf.name}</div>
                        {wf.description ? <div className="text-xs text-muted-foreground">{wf.description}</div> : null}
                      </td>
                      <td className="p-3 text-xs text-muted-foreground">
                        <Badge variant="soft" className="text-[10px]">
                          {wf.entityType || wf.triggerType || "General"}
                        </Badge>
                        {wf.module && (
                          <div className="text-[11px] font-mono text-muted-foreground mt-1">{wf.module}</div>
                        )}
                      </td>
                      <td className="p-3 text-xs">
                        {steps.length === 0 ? (
                          <span className="text-muted-foreground">0 steps</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {steps.map((step, idx) => {
                              const approver = step.approverValue || step.approverRole || step.approverType || "Approver";
                              return (
                                <Badge key={step.id || idx} variant="outline" className="text-[10px] font-mono">
                                  L{step.stepOrder || idx + 1}: {step.name || approver} ({step.approverType || "ROLE"}: {approver}
                                  {step.slaHours ? `, ${step.slaHours}h SLA` : ""})
                                </Badge>
                              );
                            })}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-center">
                        <Badge variant={wf.isActive !== false ? "success" : "warning"} className="text-[10px]">
                          {wf.isActive !== false ? "ACTIVE" : "PAUSED"}
                        </Badge>
                      </td>
                      <td className="p-3 text-right">
                        <Link href="/workflows">
                          <Button type="button" size="xs" variant="outline" className="min-h-11">
                            Edit in Studio
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
