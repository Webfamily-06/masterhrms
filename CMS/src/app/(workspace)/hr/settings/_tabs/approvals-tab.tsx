"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCurrentProfile, useSession } from "@/lib/session";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { ExternalLink, Loader2, Plus, Trash2, Workflow } from "lucide-react";

interface WorkflowStepRecord {
  id?: string;
  stepOrder: number;
  name: string;
  approverType: string;
  approverValue: string | null;
  slaHours: number | null;
}

interface WorkflowDefinitionRecord {
  id: string;
  module: string;
  entityType: string;
  name: string;
  description: string | null;
  isActive: boolean;
  steps: WorkflowStepRecord[];
}

export default function HrSettingsApprovalsTab() {
  const qc = useQueryClient();
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const tenantId = profile?.tenant_id || profile?.tenant?.id || "default";

  const [addOpen, setAddOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<WorkflowDefinitionRecord | null>(null);
  const [newName, setNewName] = useState("");
  const [newModule, setNewModule] = useState("LEAVE");
  const [newEntityType, setNewEntityType] = useState("LeaveRequest");
  const [newTier1, setNewTier1] = useState("MANAGER");
  const [newTier2, setNewTier2] = useState("hr_admin");
  const [newSlaHours, setNewSlaHours] = useState("48");

  // FIX-030: Backed directly by authoritative /hr/workflows (WorkflowDefinition + WorkflowStep)
  const { data: workflows = [], isLoading } = useQuery<WorkflowDefinitionRecord[]>({
    queryKey: ["hr-workflow-definitions", tenantId],
    queryFn: async () => {
      const res: any = await api.get("/hr/workflows");
      const list = res?.data?.workflows ?? res?.workflows ?? [];
      return Array.isArray(list) ? list : [];
    },
  });

  const createMut = useMutation({
    mutationFn: async (payload: {
      name: string;
      module: string;
      entityType: string;
      steps: Array<{ stepOrder: number; name: string; approverType: string; approverValue: string; slaHours?: number }>;
    }) => {
      await api.post("/hr/workflows", payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["hr-workflow-definitions", tenantId] });
      toast.success("Approval workflow created in runtime Workflow Engine.");
      setAddOpen(false);
      setNewName("");
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to create workflow"),
  });

  const toggleMut = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      await api.patch(`/hr/workflows/${id}`, { isActive });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["hr-workflow-definitions", tenantId] });
      toast.success("Workflow status updated.");
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to update workflow"),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/hr/workflows/${id}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["hr-workflow-definitions", tenantId] });
      toast.success("Approval workflow deleted.");
      setDeleteTarget(null);
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to delete workflow"),
  });

  const handleAdd = () => {
    if (!newName.trim() || !newEntityType.trim()) {
      toast.error("Rule name and entity type are required.");
      return;
    }
    const sla = Math.max(0, Number(newSlaHours) || 0);
    const steps: Array<{ stepOrder: number; name: string; approverType: string; approverValue: string; slaHours?: number }> = [
      {
        stepOrder: 1,
        name: "Level 1 Approval",
        approverType: newTier1.trim().toUpperCase() === "MANAGER" ? "MANAGER" : "ROLE",
        approverValue: newTier1.trim() || "MANAGER",
        ...(sla > 0 ? { slaHours: sla } : {}),
      },
    ];
    if (newTier2.trim()) {
      steps.push({
        stepOrder: 2,
        name: "Level 2 Approval",
        approverType: newTier2.trim().toUpperCase() === "MANAGER" ? "MANAGER" : "ROLE",
        approverValue: newTier2.trim(),
        ...(sla > 0 ? { slaHours: sla } : {}),
      });
    }
    createMut.mutate({
      name: newName.trim(),
      module: newModule.trim().toUpperCase() || "HR",
      entityType: newEntityType.trim(),
      steps,
    });
  };

  return (
    <div className="space-y-5">
      <Card className="border-border/80 rounded-xl shadow-xs">
        <CardHeader className="pb-4 border-b border-border/60">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Workflow className="size-4 text-primary" />
                HR Approval Chains &amp; Escalation Rules
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Directly connected to the runtime Workflow Engine (`WorkflowDefinition`). For visual DAG automations, launch Workflow Studio.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline" size="sm" className="min-h-11 text-xs gap-1.5">
                <Link href="/workflows">
                  Visual Workflow Studio <ExternalLink className="size-3.5" />
                </Link>
              </Button>
              <Button size="sm" className="min-h-11 text-xs gap-1.5" onClick={() => setAddOpen(true)}>
                <Plus className="size-3.5" /> Add Approval Rule
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-4">
          {isLoading ? (
            <div className="py-8 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
              <Loader2 className="size-4 animate-spin" /> Loading runtime approval workflows...
            </div>
          ) : workflows.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground space-y-2">
              <p>No active approval workflows configured yet for this workspace.</p>
              <Button variant="outline" size="sm" className="min-h-11" onClick={() => setAddOpen(true)}>
                <Plus className="size-4 mr-1.5" /> Create First Approval Workflow
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-border/70">
              {workflows.map((wf) => (
                <div
                  key={wf.id}
                  className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">{wf.name}</span>
                      <Badge variant="outline" className="text-[11px]">
                        {wf.module} · {wf.entityType}
                      </Badge>
                      <Badge variant={wf.isActive ? "default" : "secondary"} className="text-[11px]">
                        {wf.isActive ? "Active" : "Paused"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {(wf.steps || []).length > 0
                        ? wf.steps
                            .map((s) => `L${s.stepOrder}: ${s.approverValue || s.approverType}${s.slaHours ? ` (${s.slaHours}h SLA)` : ""}`)
                            .join(" → ")
                        : "Single-step default routing"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <Switch
                      checked={wf.isActive}
                      onCheckedChange={(checked) => toggleMut.mutate({ id: wf.id, isActive: checked })}
                      disabled={toggleMut.isPending}
                      aria-label={`Toggle ${wf.name}`}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
                      onClick={() => setDeleteTarget(wf)}
                      disabled={deleteMut.isPending}
                      aria-label={`Delete ${wf.name}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add HR Approval Workflow</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Rule Name</Label>
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., Leave Approval Chain"
                className="text-base"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Module</Label>
                <Input value={newModule} onChange={(e) => setNewModule(e.target.value)} placeholder="LEAVE / EXPENSE / EXIT" className="text-base" />
              </div>
              <div className="space-y-1.5">
                <Label>Entity Type</Label>
                <Input value={newEntityType} onChange={(e) => setNewEntityType(e.target.value)} placeholder="LeaveRequest" className="text-base" />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Level 1 Approver</Label>
                <Input value={newTier1} onChange={(e) => setNewTier1(e.target.value)} placeholder="MANAGER" className="text-base" />
              </div>
              <div className="space-y-1.5">
                <Label>Level 2 Role (optional)</Label>
                <Input value={newTier2} onChange={(e) => setNewTier2(e.target.value)} placeholder="hr_admin" className="text-base" />
              </div>
              <div className="space-y-1.5">
                <Label>SLA (hours, 0 = off)</Label>
                <Input type="number" min={0} max={720} value={newSlaHours} onChange={(e) => setNewSlaHours(e.target.value)} className="text-base" />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" className="min-h-11" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button className="min-h-11" onClick={handleAdd} disabled={createMut.isPending}>
              {createMut.isPending ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : null}
              Save Workflow
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* P4-HR07-005: Confirmation dialog before deleting a runtime approval workflow */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Approval Workflow</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground py-2">
            Are you sure you want to permanently delete{" "}
            <strong className="text-foreground">{deleteTarget?.name}</strong> (
            {deleteTarget?.entityType})? Future requests for this module will fall back to the
            default approval chain.
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => setDeleteTarget(null)}
              disabled={deleteMut.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              className="min-h-11"
              onClick={() => deleteTarget && deleteMut.mutate(deleteTarget.id)}
              disabled={deleteMut.isPending}
            >
              {deleteMut.isPending ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : null}
              Confirm Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
