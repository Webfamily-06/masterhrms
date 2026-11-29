"use client";

import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";

export default function HrCompensationPlanningPage() {
  const queryClient = useQueryClient();
  const { formatCurrency } = useWorkspaceSettings();
  const [activeTab, setActiveTab] = useState<"workbench" | "arrears">("workbench");
  const [selectedCycleId, setSelectedCycleId] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editingProp, setEditingProp] = useState<any>(null);
  const [editHikePct, setEditHikePct] = useState("10");
  const [editBonus, setEditBonus] = useState("0");
  const [editReason, setEditReason] = useState("");

  // New Comp Cycle form
  const [cycleName, setCycleName] = useState("");
  const [financialYear, setFinancialYear] = useState("2026-27");
  const [effectiveDate, setEffectiveDate] = useState("2026-04-01");
  const [budgetPercent, setBudgetPercent] = useState("10");
  const [linkedAppraisalCycleId, setLinkedAppraisalCycleId] = useState("");

  const { data: cyclesRes, isLoading: cyclesLoading, error: cyclesError } = useQuery<any>({
    queryKey: ["hr-compensation-cycles"],
    queryFn: async () => {
      const res: any = await api.get("/hr/compensation/cycles");
      return res?.data || res || {};
    },
    retry: false,
  });

  const addonLocked = (cyclesError as any)?.status === 403 || (cyclesError as any)?.code === "ADDON_REQUIRED";
  const cycles: any[] = Array.isArray(cyclesRes?.cycles) ? cyclesRes.cycles : [];
  const appraisalCycles: any[] = Array.isArray(cyclesRes?.appraisalCycles) ? cyclesRes.appraisalCycles : [];

  useEffect(() => {
    if (!selectedCycleId && cycles.length > 0) setSelectedCycleId(cycles[0].id);
  }, [cycles, selectedCycleId]);

  const { data: workbenchRes, isLoading: wbLoading } = useQuery<any>({
    queryKey: ["hr-compensation-workbench", selectedCycleId],
    enabled: Boolean(selectedCycleId) && !addonLocked,
    queryFn: async () => {
      const res: any = await api.get(`/hr/compensation/cycles/${selectedCycleId}/workbench`);
      return res?.data || res || {};
    },
  });

  const { data: arrearsRes, isLoading: arrearsLoading } = useQuery<any>({
    queryKey: ["hr-compensation-arrears"],
    enabled: !addonLocked,
    queryFn: async () => {
      const res: any = await api.get("/hr/compensation/arrears");
      return res?.data || res || {};
    },
  });

  const createCycleMutation = useMutation({
    mutationFn: async () =>
      api.post("/hr/compensation/cycles", {
        name: cycleName,
        financialYear,
        effectiveDate,
        totalBudgetPercent: Number(budgetPercent) || 10,
        linkedAppraisalCycleId: linkedAppraisalCycleId || undefined,
      }),
    onSuccess: (created: any) => {
      toast.success("Compensation cycle created");
      setCreateOpen(false);
      setCycleName("");
      if (created?.id) setSelectedCycleId(created.id);
      queryClient.invalidateQueries({ queryKey: ["hr-compensation-cycles"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to create cycle"),
  });

  const initMutation = useMutation({
    mutationFn: async (id: string) => api.post(`/hr/compensation/cycles/${id}/initialize`, {}),
    onSuccess: (res: any) => {
      toast.success(`Initialized ${res?.proposalsCreated ?? 0} merit proposals and department budgets`);
      queryClient.invalidateQueries({ queryKey: ["hr-compensation-cycles"] });
      queryClient.invalidateQueries({ queryKey: ["hr-compensation-workbench", selectedCycleId] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to initialize cycle"),
  });

  const updateProposalMutation = useMutation({
    mutationFn: async () =>
      api.put(`/hr/compensation/proposals/${editingProp.id}`, {
        proposedHikePct: Number(editHikePct),
        lumpSumBonus: Number(editBonus) || 0,
        exceptionReason: editReason || undefined,
      }),
    onSuccess: () => {
      toast.success("Proposal updated & budget utilization recalculated");
      setEditingProp(null);
      queryClient.invalidateQueries({ queryKey: ["hr-compensation-workbench", selectedCycleId] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update proposal"),
  });

  const approveAllMutation = useMutation({
    mutationFn: async (id: string) => api.post(`/hr/compensation/cycles/${id}/approve-all`, {}),
    onSuccess: (res: any) => {
      toast.success(`Finance & HR approved ${res?.approvedCount ?? 0} proposal(s)`);
      queryClient.invalidateQueries({ queryKey: ["hr-compensation-workbench", selectedCycleId] });
      queryClient.invalidateQueries({ queryKey: ["hr-compensation-cycles"] });
    },
    onError: (err: any) => toast.error(err?.message || "Approval failed"),
  });

  const applyMutation = useMutation({
    mutationFn: async (id: string) => api.post(`/hr/compensation/cycles/${id}/apply`, {}),
    onSuccess: (res: any) => {
      toast.success(
        `Applied ${res?.appliedCount ?? 0} revision(s) • ${res?.arrearsCreatedCount ?? 0} auto-arrear(s) queued for Payroll`
      );
      queryClient.invalidateQueries({ queryKey: ["hr-compensation-workbench", selectedCycleId] });
      queryClient.invalidateQueries({ queryKey: ["hr-compensation-cycles"] });
      queryClient.invalidateQueries({ queryKey: ["hr-compensation-arrears"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to apply cycle"),
  });

  const markArrearPaidMutation = useMutation({
    mutationFn: async (id: string) => api.post(`/hr/compensation/arrears/${id}/mark-paid`, {}),
    onSuccess: () => {
      toast.success("Arrear entry marked paid");
      queryClient.invalidateQueries({ queryKey: ["hr-compensation-arrears"] });
    },
  });

  const activeCycle = workbenchRes?.cycle || cycles.find((c) => c.id === selectedCycleId) || null;
  const deptBudgets: any[] = Array.isArray(workbenchRes?.departmentBudgets) ? workbenchRes.departmentBudgets : [];
  const proposals: any[] = Array.isArray(workbenchRes?.proposals) ? workbenchRes.proposals : [];
  const summary = workbenchRes?.summary || {};
  const arrears: any[] = Array.isArray(arrearsRes?.arrears) ? arrearsRes.arrears : [];
  const pendingArrearsTotal = useMemo(
    () =>
      arrears
        .filter((a) => a.status === "pending")
        .reduce((s, a) => s + Number(a.totalArrearAmount || 0), 0),
    [arrears]
  );

  if (addonLocked) {
    return (
      <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
        <PageHeader
          title="Enterprise Compensation & Increment Planning"
          description="Multi-layer department budgets, Rating × Compa-Ratio merit matrix, guardrails, and automatic payroll arrears."
        />
        <Alert variant="warning" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <i className="ph-duotone ph-lock-key text-2xl text-amber-600 shrink-0" />
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Add-on Required: Enterprise Compensation &amp; Increment Cycle (`compensation-planning`)
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                Activate the <strong>Enterprise Compensation &amp; Increment Cycle</strong> add-on in App Marketplace to unlock multi-layer merit budgets, guardrails, effective-dated revisions, and auto-arrears.
              </p>
            </div>
          </div>
          <Link to="/tenant/addon">
            <Button variant="primary" size="sm">Open App Marketplace</Button>
          </Link>
        </Alert>
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Enterprise Compensation & Increment Workbench"
        description="Manage department merit budgets, Rating × Compa-Ratio guidelines, approval guardrails, revision letters, and automatic retroactive payroll arrears."
        actions={
          <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)} className="gap-1.5">
            <i className="ph ph-plus text-base" />
            <span>New Comp Cycle</span>
          </Button>
        }
      />

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border/80 pb-2">
        <Button variant={activeTab === "workbench" ? "primary" : "ghost"} size="sm" onClick={() => setActiveTab("workbench")} className="gap-1.5">
          <i className="ph ph-sliders-horizontal text-base" />
          <span>Increment Workbench</span>
        </Button>
        <Button variant={activeTab === "arrears" ? "primary" : "ghost"} size="sm" onClick={() => setActiveTab("arrears")} className="gap-1.5">
          <i className="ph ph-clock-counter-clockwise text-base" />
          <span>Auto-Arrears Ledger ({arrears.length})</span>
          {pendingArrearsTotal > 0 && <Badge variant="warning">{formatCurrency(pendingArrearsTotal)} Pending</Badge>}
        </Button>
      </div>

      {activeTab === "workbench" ? (
        <>
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  aria-label="Select Compensation Cycle"
                  value={selectedCycleId}
                  onChange={(e) => setSelectedCycleId(e.target.value)}
                  className="h-9 rounded-lg border border-input bg-background px-3 text-sm min-w-[260px]"
                >
                  {cycles.length === 0 ? (
                    <option value="">No compensation cycles yet</option>
                  ) : (
                    cycles.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name} (Eff. {new Date(c.effectiveDate).toISOString().split("T")[0]})
                      </option>
                    ))
                  )}
                </select>
                {activeCycle && (
                  <Badge variant={activeCycle.status === "applied_to_payroll" ? "success" : "info"} className="capitalize">
                    {String(activeCycle.status).replace(/_/g, " ")}
                  </Badge>
                )}
              </div>
              {activeCycle && (
                <div className="flex flex-wrap items-center gap-2">
                  {activeCycle.status === "draft" && (
                    <Button size="sm" variant="primary" disabled={initMutation.isPending} onClick={() => initMutation.mutate(activeCycle.id)}>
                      {initMutation.isPending ? "Calculating..." : "Initialize Merit Budgets"}
                    </Button>
                  )}
                  {["open_for_managers", "pending_hr", "pending_finance"].includes(activeCycle.status) && (
                    <Button size="sm" variant="outline" disabled={approveAllMutation.isPending} onClick={() => approveAllMutation.mutate(activeCycle.id)}>
                      Approve All (HR + Finance)
                    </Button>
                  )}
                  {["open_for_managers", "approved"].includes(activeCycle.status) && summary.approvedCount > 0 && (
                    <Button size="sm" variant="success" disabled={applyMutation.isPending} onClick={() => applyMutation.mutate(activeCycle.id)}>
                      {applyMutation.isPending ? "Applying..." : "Apply to Payroll & Queue Arrears"}
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {cyclesLoading ? (
            <div className="py-10 text-center text-sm text-muted-foreground">Loading compensation cycles...</div>
          ) : !activeCycle ? (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-10 text-center space-y-3">
                <i className="ph-duotone ph-currency-inr text-4xl text-primary" />
                <h3 className="text-base font-semibold text-foreground">Launch an Enterprise Compensation Cycle</h3>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Link an appraisal cycle (optional), allocate department budgets, apply Rating × Compa-Ratio merit guidelines, and automatically generate retroactive arrears.
                </p>
                <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>Create Comp Cycle</Button>
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Budget Utilization KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="p-4">
                    <div className="text-xs text-muted-foreground">Total Merit Budget ({activeCycle.totalBudgetPercent}%)</div>
                    <div className="text-xl font-bold mt-1">{formatCurrency(summary.totalBudget || 0)}</div>
                    <div className="text-xs text-muted-foreground mt-1">Pool: {formatCurrency(summary.totalCurrentPool || 0)}</div>
                  </CardContent>
                </Card>
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="p-4">
                    <div className="text-xs text-muted-foreground">Proposed Annual Increment</div>
                    <div className="text-xl font-bold text-primary mt-1">{formatCurrency(summary.totalProposedIncrease || 0)}</div>
                    <div className="text-xs text-muted-foreground mt-1">Utilization: {summary.utilizationPct || 0}%</div>
                  </CardContent>
                </Card>
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="p-4">
                    <div className="text-xs text-muted-foreground">Guardrail Exceptions</div>
                    <div className="text-xl font-bold text-amber-600 mt-1">{summary.exceptionCount || 0}</div>
                    <div className="text-xs text-muted-foreground mt-1">Outside merit matrix / budget cap</div>
                  </CardContent>
                </Card>
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="p-4">
                    <div className="text-xs text-muted-foreground">Approved / Applied</div>
                    <div className="text-xl font-bold text-emerald-600 mt-1">
                      {summary.approvedCount || 0} / {summary.totalProposals || 0}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">{summary.appliedCount || 0} applied to payroll</div>
                  </CardContent>
                </Card>
              </div>

              {/* Department Budget Pools */}
              {deptBudgets.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {deptBudgets.map((db) => {
                    const alloc = Number(db.allocatedBudgetAmount || 0);
                    const used = Number(db.utilizedAmount || 0);
                    const pct = alloc > 0 ? Math.min(100, Math.round((used / alloc) * 100)) : 0;
                    const overBudget = used > alloc + 0.01;
                    return (
                      <div key={db.id} className="rounded-xl border border-border/80 bg-card p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">{db.departmentName}</span>
                          <Badge variant={overBudget ? "warning" : "success"}>{db.headcountEligible} staff</Badge>
                        </div>
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>Used: {formatCurrency(used)}</span>
                          <span>Cap: {formatCurrency(alloc)}</span>
                        </div>
                        <div className="h-2 rounded-full bg-muted overflow-hidden">
                          <div className={`h-full rounded-full ${overBudget ? "bg-amber-500" : "bg-primary"}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Proposals Worksheet */}
              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardHeader>
                  <CardTitle className="text-base font-semibold">Merit &amp; Increment Worksheet</CardTitle>
                  <CardDescription className="text-xs">
                    Each proposed revision is checked against the Rating × Compa-Ratio matrix and Wave 0 Code on Wages 50% Rule.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto border border-border/80 rounded-lg">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border/80">
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Employee</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">Rating / CR</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Current CTC</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">Merit Band</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">Proposed %</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Revised CTC</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Guardrails / Status</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/70">
                        {wbLoading ? (
                          <tr><td colSpan={8} className="p-8 text-center text-muted-foreground">Loading worksheet...</td></tr>
                        ) : proposals.length === 0 ? (
                          <tr><td colSpan={8} className="p-8 text-center text-muted-foreground">Click &quot;Initialize Merit Budgets&quot; to generate employee proposals.</td></tr>
                        ) : (
                          proposals.map((p) => (
                            <tr key={p.id} className="hover:bg-muted/40 transition-colors">
                              <td className="p-3">
                                <div className="font-medium">{p.employeeName}</div>
                                <div className="text-xs text-muted-foreground">{p.employeeCode} • {p.departmentName}</div>
                              </td>
                              <td className="p-3 text-center text-xs tabular-nums">
                                <div className="font-semibold">{p.appraisalRating ?? "—"} / 5</div>
                                <div className="text-muted-foreground">CR {p.compaRatio}</div>
                              </td>
                              <td className="p-3 text-right tabular-nums">{formatCurrency(p.currentAnnualCtc)}</td>
                              <td className="p-3 text-center text-xs tabular-nums text-muted-foreground">
                                {p.recommendedMinPct}% – {p.recommendedMaxPct}%
                              </td>
                              <td className="p-3 text-center font-semibold tabular-nums text-primary">{p.proposedHikePct}%</td>
                              <td className="p-3 text-right font-semibold tabular-nums">{formatCurrency(p.proposedAnnualCtc)}</td>
                              <td className="p-3">
                                <div className="flex flex-wrap gap-1">
                                  <Badge variant={p.status === "applied" ? "success" : "soft"} className="capitalize">
                                    {String(p.status).replace(/_/g, " ")}
                                  </Badge>
                                  {p.isGuardrailException && <Badge variant="warning">Exception</Badge>}
                                </div>
                              </td>
                              <td className="p-3 text-right">
                                {p.status !== "applied" && (
                                  <Button
                                    size="xs"
                                    variant="outline"
                                    onClick={() => {
                                      setEditingProp(p);
                                      setEditHikePct(String(p.proposedHikePct));
                                      setEditBonus(String(p.lumpSumBonus || 0));
                                      setEditReason(p.exceptionReason || "");
                                    }}
                                  >
                                    Adjust
                                  </Button>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </>
      ) : (
        /* Auto-Arrears Ledger Tab */
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Automatic Retroactive Payroll Arrears Ledger</CardTitle>
            <CardDescription className="text-xs">
              Pending arrears are automatically picked up by the Payroll Orchestrator during the next Payroll Run.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto border border-border/80 rounded-lg">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Employee</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Period</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">Months</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Monthly Diff</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Total Arrear</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Status</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {arrearsLoading ? (
                    <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">Loading arrears ledger...</td></tr>
                  ) : arrears.length === 0 ? (
                    <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">No retroactive arrears queued yet.</td></tr>
                  ) : (
                    arrears.map((a) => (
                      <tr key={a.id} className="hover:bg-muted/40 transition-colors">
                        <td className="p-3">
                          <div className="font-medium">{a.employee?.firstName} {a.employee?.lastName}</div>
                          <div className="text-xs text-muted-foreground">{a.employee?.employeeCode} • {a.compProposal?.compCycle?.code || "Revision"}</div>
                        </td>
                        <td className="p-3 text-xs">
                          {new Date(a.effectiveFrom).toLocaleDateString()} → {new Date(a.effectiveTo).toLocaleDateString()}
                        </td>
                        <td className="p-3 text-center tabular-nums">{a.monthsCount}</td>
                        <td className="p-3 text-right tabular-nums">{formatCurrency(Number(a.monthlyDiffAmount || 0))}</td>
                        <td className="p-3 text-right font-semibold tabular-nums text-emerald-600">{formatCurrency(Number(a.totalArrearAmount || 0))}</td>
                        <td className="p-3">
                          <Badge variant={a.status === "paid" ? "success" : "warning"} className="capitalize">
                            {String(a.status).replace(/_/g, " ")}
                          </Badge>
                        </td>
                        <td className="p-3 text-right">
                          {a.status !== "paid" && (
                            <Button size="xs" variant="outline" onClick={() => markArrearPaidMutation.mutate(a.id)}>
                              Mark Paid
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Create Comp Cycle Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Create Compensation &amp; Increment Cycle</DialogTitle></DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createCycleMutation.mutate();
            }}
            className="space-y-4 pt-2"
          >
            <div>
              <label className="text-xs font-semibold block mb-1">Cycle Name</label>
              <input required value={cycleName} onChange={(e) => setCycleName(e.target.value)} placeholder="e.g. FY 2026-27 Annual Merit Cycle" className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1">Effective Date (Retroactive Triggers Auto-Arrears)</label>
                <input required type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Org Merit Budget %</label>
                <input required type="number" step="0.5" min="0" max="50" value={budgetPercent} onChange={(e) => setBudgetPercent(e.target.value)} className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1">Financial Year</label>
                <input value={financialYear} onChange={(e) => setFinancialYear(e.target.value)} className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Link Appraisal Cycle (Optional)</label>
                <select value={linkedAppraisalCycleId} onChange={(e) => setLinkedAppraisalCycleId(e.target.value)} className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm">
                  <option value="">Standalone (No linked appraisal)</option>
                  {appraisalCycles.map((ac) => (
                    <option key={ac.id} value={ac.id}>{ac.code} — {ac.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={createCycleMutation.isPending}>
                {createCycleMutation.isPending ? "Creating..." : "Create Cycle"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Adjust Proposal Dialog */}
      <Dialog open={Boolean(editingProp)} onOpenChange={(o) => !o && setEditingProp(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Adjust Increment Proposal</DialogTitle></DialogHeader>
          {editingProp && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateProposalMutation.mutate();
              }}
              className="space-y-4 pt-2"
            >
              <div className="rounded-lg bg-muted/40 p-3 text-xs">
                <div className="font-semibold">{editingProp.employeeName}</div>
                <div className="text-muted-foreground">
                  Merit Band: {editingProp.recommendedMinPct}% – {editingProp.recommendedMaxPct}% (Target {editingProp.recommendedHikePct}%)
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold block mb-1">Proposed Hike %</label>
                  <input type="number" step="0.5" min="0" max="100" required value={editHikePct} onChange={(e) => setEditHikePct(e.target.value)} className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Lump-Sum Bonus</label>
                  <input type="number" min="0" value={editBonus} onChange={(e) => setEditBonus(e.target.value)} className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Exception / Justification Notes</label>
                <textarea rows={2} value={editReason} onChange={(e) => setEditReason(e.target.value)} placeholder="Required if proposing outside merit band..." className="w-full rounded-lg border border-input bg-background p-2.5 text-sm" />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditingProp(null)}>Cancel</Button>
                <Button type="submit" variant="primary" disabled={updateProposalMutation.isPending}>
                  {updateProposalMutation.isPending ? "Saving..." : "Save Adjustment"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
