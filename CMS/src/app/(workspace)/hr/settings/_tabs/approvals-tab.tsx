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

interface ApprovalWorkflowItem {
  id: string;
  name: string;
  module: string;
  levels: number;
  tier1Role: string;
  tier2Role?: string;
  tier3Role?: string;
  autoApproveDays: number;
  notifySlack: boolean;
  status: string;
}

const DEFAULT_APPROVAL_WORKFLOWS: ApprovalWorkflowItem[] = [
  {
    id: "appr-1",
    name: "Employee Leave & PTO Requests",
    module: "Leave Management",
    levels: 2,
    tier1Role: "Direct Reporting Manager",
    tier2Role: "HR Operations Lead",
    autoApproveDays: 3,
    notifySlack: true,
    status: "Active",
  },
  {
    id: "appr-2",
    name: "Expense Reimbursement Claims (> ₹2,000)",
    module: "Finance & Expenses",
    levels: 2,
    tier1Role: "Department Head",
    tier2Role: "Finance Controller",
    autoApproveDays: 5,
    notifySlack: true,
    status: "Active",
  },
  {
    id: "appr-3",
    name: "Employee Resignation & Exit Clearance",
    module: "HR Offboarding",
    levels: 3,
    tier1Role: "Manager",
    tier2Role: "HR Business Partner",
    tier3Role: "Managing Director",
    autoApproveDays: 0,
    notifySlack: true,
    status: "Active",
  },
  {
    id: "appr-4",
    name: "Shift Swap & Overtime Authorization",
    module: "Attendance & Shifts",
    levels: 1,
    tier1Role: "Shift Supervisor",
    autoApproveDays: 1,
    notifySlack: false,
    status: "Active",
  },
];

export default function HrSettingsApprovalsTab() {
  const qc = useQueryClient();
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const tenantId = profile?.tenant_id || profile?.tenant?.id || "default";

  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newModule, setNewModule] = useState("Leave Management");
  const [newTier1, setNewTier1] = useState("Direct Reporting Manager");
  const [newTier2, setNewTier2] = useState("HR Operations Lead");
  const [newAutoDays, setNewAutoDays] = useState("3");

  const { data: approvalsData, isLoading } = useQuery<{
    workflows: ApprovalWorkflowItem[];
    existingHrPolicies: Record<string, any>;
  }>({
    queryKey: ["tenant-approval-workflows", tenantId],
    queryFn: async () => {
      try {
        const res: any = await api.get("/workspace/system-settings");
        const existingHrPolicies =
          res?.data?.settings?.hr_policies && typeof res.data.settings.hr_policies === "object"
            ? (res.data.settings.hr_policies as Record<string, any>)
            : {};
        const list = existingHrPolicies?.approvalWorkflows;
        return {
          workflows: Array.isArray(list) && list.length > 0 ? list : DEFAULT_APPROVAL_WORKFLOWS,
          existingHrPolicies,
        };
      } catch {
        return { workflows: DEFAULT_APPROVAL_WORKFLOWS, existingHrPolicies: {} };
      }
    },
  });

  const workflows = approvalsData?.workflows ?? DEFAULT_APPROVAL_WORKFLOWS;

  const saveMut = useMutation({
    mutationFn: async (nextList: ApprovalWorkflowItem[]) => {
      await api.put("/workspace/system-settings/hr_policies", {
        ...(approvalsData?.existingHrPolicies || {}),
        approvalWorkflows: nextList,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tenant-approval-workflows", tenantId] });
      qc.invalidateQueries({ queryKey: ["workspace-system-settings"] });
      toast.success("Approval workflow rules saved.");
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save approval workflows"),
  });

  const handleToggleStatus = (id: string) => {
    const next = workflows.map((wf) =>
      wf.id === id ? { ...wf, status: wf.status === "Active" ? "Paused" : "Active" } : wf
    );
    saveMut.mutate(next);
  };

  const handleDelete = (id: string) => {
    const next = workflows.filter((wf) => wf.id !== id);
    saveMut.mutate(next);
  };

  const handleAdd = () => {
    if (!newName.trim()) {
      toast.error("Rule name is required.");
      return;
    }
    const item: ApprovalWorkflowItem = {
      id: `appr-${Date.now()}`,
      name: newName.trim(),
      module: newModule.trim() || "HR Operations",
      levels: newTier2.trim() ? 2 : 1,
      tier1Role: newTier1.trim() || "Manager",
      tier2Role: newTier2.trim() || undefined,
      autoApproveDays: Math.max(0, Number(newAutoDays) || 0),
      notifySlack: false,
      status: "Active",
    };
    saveMut.mutate([...workflows, item]);
    setAddOpen(false);
    setNewName("");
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
                Configure multi-tier approvers and auto-escalation SLAs for HR requests. For visual DAG automations, launch Workflow Studio.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline" size="sm" className="h-9 text-xs gap-1.5">
                <Link href="/workflows">
                  Visual Workflow Studio <ExternalLink className="size-3.5" />
                </Link>
              </Button>
              <Button size="sm" className="h-9 text-xs gap-1.5" onClick={() => setAddOpen(true)}>
                <Plus className="size-3.5" /> Add Approval Rule
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-4">
          {isLoading ? (
            <div className="py-8 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
              <Loader2 className="size-4 animate-spin" /> Loading approval workflows...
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
                        {wf.module}
                      </Badge>
                      <Badge variant={wf.status === "Active" ? "default" : "secondary"} className="text-[11px]">
                        {wf.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Tier 1: <strong className="text-foreground">{wf.tier1Role}</strong>
                      {wf.tier2Role ? (
                        <>
                          {" → "}Tier 2: <strong className="text-foreground">{wf.tier2Role}</strong>
                        </>
                      ) : null}
                      {wf.tier3Role ? (
                        <>
                          {" → "}Tier 3: <strong className="text-foreground">{wf.tier3Role}</strong>
                        </>
                      ) : null}
                      {" · "}
                      {wf.autoApproveDays > 0
                        ? `Auto-escalate after ${wf.autoApproveDays}d`
                        : "Manual sign-off required"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <Switch
                      checked={wf.status === "Active"}
                      onCheckedChange={() => handleToggleStatus(wf.id)}
                      disabled={saveMut.isPending}
                      aria-label={`Toggle ${wf.name}`}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() => handleDelete(wf.id)}
                      disabled={saveMut.isPending}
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
            <DialogTitle>Add HR Approval Rule</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Rule Name</Label>
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., Domestic Travel Advance Approval"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>HR Module</Label>
                <Input value={newModule} onChange={(e) => setNewModule(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Auto-Escalate (days, 0 = off)</Label>
                <Input
                  type="number"
                  min={0}
                  max={30}
                  value={newAutoDays}
                  onChange={(e) => setNewAutoDays(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Tier 1 Approver Role</Label>
                <Input value={newTier1} onChange={(e) => setNewTier1(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Tier 2 Approver Role (optional)</Label>
                <Input value={newTier2} onChange={(e) => setNewTier2(e.target.value)} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleAdd} disabled={saveMut.isPending}>
              {saveMut.isPending ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : null}
              Save Rule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
