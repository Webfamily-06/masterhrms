"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { AlertTriangle, Plus, ShieldAlert, CheckCircle2, Trash2, Edit2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/system-states/empty-state";
import { LiveDataTransition, TableSkeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface ProjectRiskItem {
  id: string;
  projectId: string;
  type: "risk" | "issue" | "change_request" | string;
  title: string;
  description?: string | null;
  severity: "low" | "medium" | "high" | "critical" | string;
  probability: "low" | "medium" | "high" | string;
  status: "open" | "mitigating" | "resolved" | "closed" | string;
  ownerName?: string | null;
  mitigation?: string | null;
  dueDate?: string | null;
  createdAt: string;
}

interface RisksTabProps {
  projectId: string;
  canEdit: boolean;
}

const SEVERITY_BADGE: Record<string, string> = {
  low: "bg-slate-500/10 text-slate-600 border-slate-500/20 dark:text-slate-300",
  medium: "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:text-sky-300",
  high: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-300",
  critical: "bg-rose-500/10 text-rose-700 border-rose-500/20 dark:text-rose-300",
};

const TYPE_LABELS: Record<string, string> = {
  risk: "Risk",
  issue: "Issue",
  change_request: "Change Request",
};

export function RisksTab({ projectId, canEdit }: RisksTabProps) {
  const queryClient = useQueryClient();
  const [filterType, setFilterType] = useState<string>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRisk, setEditingRisk] = useState<ProjectRiskItem | null>(null);
  const [formState, setFormState] = useState({
    type: "risk",
    title: "",
    description: "",
    severity: "medium",
    probability: "medium",
    status: "open",
    ownerName: "",
    mitigation: "",
    dueDate: "",
  });

  const { data: risks = [], isLoading } = useQuery<ProjectRiskItem[]>({
    queryKey: ["project-risks", projectId],
    queryFn: async () => {
      const res: any = await api.get(`/projects/${projectId}/risks`);
      const payload = res?.data || res || {};
      return Array.isArray(payload?.risks) ? payload.risks : [];
    },
    enabled: Boolean(projectId),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["project-risks", projectId] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const body = {
        type: formState.type,
        title: formState.title.trim(),
        description: formState.description.trim() || null,
        severity: formState.severity,
        probability: formState.probability,
        status: formState.status,
        ownerName: formState.ownerName.trim() || null,
        mitigation: formState.mitigation.trim() || null,
        dueDate: formState.dueDate || null,
      };
      if (editingRisk) {
        return api.patch(`/projects/${projectId}/risks/${editingRisk.id}`, body);
      }
      return api.post(`/projects/${projectId}/risks`, body);
    },
    onSuccess: () => {
      toast.success(editingRisk ? "RAID item updated" : "RAID item logged");
      setModalOpen(false);
      setEditingRisk(null);
      invalidate();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to save RAID entry"),
  });

  const quickStatusMutation = useMutation({
    mutationFn: async ({ riskId, status }: { riskId: string; status: string }) =>
      api.patch(`/projects/${projectId}/risks/${riskId}`, { status }),
    onSuccess: () => {
      toast.success("Status updated");
      invalidate();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (riskId: string) => api.delete(`/projects/${projectId}/risks/${riskId}`),
    onSuccess: () => {
      toast.success("RAID item removed");
      invalidate();
    },
  });

  const openCreateModal = () => {
    setEditingRisk(null);
    setFormState({
      type: "risk",
      title: "",
      description: "",
      severity: "medium",
      probability: "medium",
      status: "open",
      ownerName: "",
      mitigation: "",
      dueDate: "",
    });
    setModalOpen(true);
  };

  const openEditModal = (r: ProjectRiskItem) => {
    setEditingRisk(r);
    setFormState({
      type: r.type || "risk",
      title: r.title || "",
      description: r.description || "",
      severity: r.severity || "medium",
      probability: r.probability || "medium",
      status: r.status || "open",
      ownerName: r.ownerName || "",
      mitigation: r.mitigation || "",
      dueDate: r.dueDate ? String(r.dueDate).slice(0, 10) : "",
    });
    setModalOpen(true);
  };

  const filtered = useMemo(
    () => (filterType === "all" ? risks : risks.filter((r) => r.type === filterType)),
    [risks, filterType]
  );

  const openCount = risks.filter((r) => r.status === "open" || r.status === "mitigating").length;
  const criticalCount = risks.filter(
    (r) =>
      (r.status === "open" || r.status === "mitigating") &&
      (r.severity === "high" || r.severity === "critical")
  ).length;
  const resolvedCount = risks.filter((r) => r.status === "resolved" || r.status === "closed").length;

  return (
    <div className="space-y-5" data-testid="project-tab-risks">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
            <ShieldAlert className="size-4 text-primary" />
            RAID Log — Risks, Issues &amp; Change Requests
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Track delivery blockers, scope changes, mitigation owners, and escalation severity.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-muted/60 border border-border/70 text-xs">
            {[
              { key: "all", label: "All" },
              { key: "risk", label: "Risks" },
              { key: "issue", label: "Issues" },
              { key: "change_request", label: "Changes" },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterType(tab.key)}
                className={`px-3 py-1 rounded-lg font-medium cursor-pointer transition-colors ${
                  filterType === tab.key
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {canEdit && (
            <Button type="button" variant="primary" size="sm" onClick={openCreateModal} className="gap-1.5 rounded-xl">
              <Plus className="size-3.5" />
              Log Risk / Issue
            </Button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-border/80 rounded-xl shadow-2xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Open &amp; Mitigating</p>
              <p className="text-2xl font-bold tabular-nums mt-1">{openCount}</p>
            </div>
            <AlertTriangle className="size-5 text-amber-500" />
          </CardContent>
        </Card>
        <Card className="border-border/80 rounded-xl shadow-2xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">High / Critical Severity</p>
              <p className="text-2xl font-bold tabular-nums text-rose-600 mt-1">{criticalCount}</p>
            </div>
            <ShieldAlert className="size-5 text-rose-500" />
          </CardContent>
        </Card>
        <Card className="border-border/80 rounded-xl shadow-2xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Resolved / Closed</p>
              <p className="text-2xl font-bold tabular-nums text-emerald-600 mt-1">{resolvedCount}</p>
            </div>
            <CheckCircle2 className="size-5 text-emerald-500" />
          </CardContent>
        </Card>
      </div>

      <LiveDataTransition isLoading={isLoading} skeleton={<TableSkeleton rows={4} cols={5} />}>
        {filtered.length === 0 ? (
          <EmptyState
            appearance="filled"
            accent="primary"
            backdrop="floor"
            illustration="alerts"
            title="No Risks or Issues Logged"
            description="Project delivery is clear. Log a delivery risk, blocker issue, or client scope change request whenever one arises."
          />
        ) : (
          <div className="overflow-x-auto border border-border/80 rounded-2xl bg-card">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-muted/40 border-b border-border/70 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="p-3">Type</th>
                  <th className="p-3">Title &amp; Mitigation</th>
                  <th className="p-3">Severity</th>
                  <th className="p-3">Owner</th>
                  <th className="p-3">Status</th>
                  {canEdit && <th className="p-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-muted/30 transition-colors">
                    <td className="p-3 whitespace-nowrap">
                      <Badge variant="soft" className="text-[10px]">
                        {TYPE_LABELS[item.type] || item.type}
                      </Badge>
                    </td>
                    <td className="p-3">
                      <p className="font-semibold text-foreground">{item.title}</p>
                      {item.mitigation && (
                        <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">
                          Mitigation: {item.mitigation}
                        </p>
                      )}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-md border text-[10px] font-semibold capitalize ${
                          SEVERITY_BADGE[item.severity] || SEVERITY_BADGE.medium
                        }`}
                      >
                        {item.severity}
                      </span>
                    </td>
                    <td className="p-3 text-muted-foreground whitespace-nowrap">
                      {item.ownerName || "Unassigned"}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <Badge
                        variant={
                          item.status === "resolved" || item.status === "closed"
                            ? "success"
                            : item.status === "mitigating"
                              ? "info"
                              : "warning"
                        }
                        className="text-[10px] capitalize"
                      >
                        {item.status}
                      </Badge>
                    </td>
                    {canEdit && (
                      <td className="p-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {item.status !== "resolved" && item.status !== "closed" && (
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => quickStatusMutation.mutate({ riskId: item.id, status: "resolved" })}
                              className="h-7 text-[10px]"
                            >
                              Resolve
                            </Button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="size-7 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                            title="Edit"
                          >
                            <Edit2 className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMutation.mutate(item.id)}
                            className="size-7 rounded-lg inline-flex items-center justify-center text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </LiveDataTransition>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>{editingRisk ? "Edit RAID Entry" : "Log Risk, Issue or Change Request"}</DialogTitle>
            <DialogDescription>Document delivery impact, severity, and mitigation plan.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-medium text-muted-foreground block mb-1">Category</label>
                <select
                  value={formState.type}
                  onChange={(e) => setFormState((s) => ({ ...s, type: e.target.value }))}
                  className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-xs"
                >
                  <option value="risk">Risk</option>
                  <option value="issue">Issue</option>
                  <option value="change_request">Change Request</option>
                </select>
              </div>
              <div>
                <label className="font-medium text-muted-foreground block mb-1">Severity</label>
                <select
                  value={formState.severity}
                  onChange={(e) => setFormState((s) => ({ ...s, severity: e.target.value }))}
                  className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-xs"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
            </div>
            <div>
              <label className="font-medium text-muted-foreground block mb-1">Title *</label>
              <Input
                value={formState.title}
                onChange={(e) => setFormState((s) => ({ ...s, title: e.target.value }))}
                placeholder="e.g. Third-party API rate limit during migration"
                className="h-9 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-medium text-muted-foreground block mb-1">Status</label>
                <select
                  value={formState.status}
                  onChange={(e) => setFormState((s) => ({ ...s, status: e.target.value }))}
                  className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-xs"
                >
                  <option value="open">Open</option>
                  <option value="mitigating">Mitigating</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
              <div>
                <label className="font-medium text-muted-foreground block mb-1">Owner Name</label>
                <Input
                  value={formState.ownerName}
                  onChange={(e) => setFormState((s) => ({ ...s, ownerName: e.target.value }))}
                  placeholder="Responsible lead"
                  className="h-9 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="font-medium text-muted-foreground block mb-1">Mitigation / Action Plan</label>
              <Textarea
                value={formState.mitigation}
                onChange={(e) => setFormState((s) => ({ ...s, mitigation: e.target.value }))}
                rows={3}
                placeholder="Describe contingency or resolution steps..."
                className="text-xs resize-none"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={!formState.title.trim() || saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              {saveMutation.isPending ? "Saving..." : editingRisk ? "Save Changes" : "Create Entry"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
