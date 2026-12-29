"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Lock,
  Plus,
  Receipt,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Wrench,
} from "lucide-react";

interface Step1Props {
  run: any | null;
  month: number;
  year: number;
  onRunCreated: (runId: string) => void;
  onCalculated: (runId: string) => void;
}

const formatINR = (val: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    Number(val) || 0
  );

export default function Step1VerifyInputs({ run, month, year, onRunCreated, onCalculated }: Step1Props) {
  const queryClient = useQueryClient();
  const [blockerDrawerOpen, setBlockerDrawerOpen] = useState(false);
  const [fixingEmpId, setFixingEmpId] = useState<string | null>(null);
  const [quickSalary, setQuickSalary] = useState({ basicSalary: "50000", structureId: "" });
  const [varForm, setVarForm] = useState({
    employeeId: "",
    inputType: "bonus",
    label: "",
    amount: "",
  });

  const { data: homeData } = useQuery<any>({
    queryKey: ["wizard-step1-home", month, year],
    queryFn: () => paydeskApi.getHome(month, year).catch(() => ({})),
  });

  const { data: leaveImpact } = useQuery<any>({
    queryKey: ["wizard-step1-leave-impact", month, year],
    queryFn: async () => {
      try {
        const res: any = await api.get("/api/v1/hr/payroll/people/leave-payroll-impact", {
          params: { month, year },
        });
        return res?.data ?? res ?? {};
      } catch {
        return {};
      }
    },
  });

  const { data: checklistData, refetch: refetchChecklist } = useQuery<any>({
    queryKey: ["wizard-step1-checklist", run?.id],
    enabled: Boolean(run?.id),
    queryFn: async () => {
      try {
        const res: any = await api.get(`/api/v1/hr/payroll/runs/${run.id}/checklist`);
        return res?.data ?? res ?? {};
      } catch {
        return {};
      }
    },
  });

  const { data: varData, refetch: refetchVars } = useQuery<any>({
    queryKey: ["wizard-step1-variables", month, year, run?.id],
    queryFn: () => paydeskApi.getVariableInputs({ month, year, runId: run?.id }).catch(() => ({ items: [] })),
  });

  const { data: employees = [] } = useQuery<any[]>({
    queryKey: ["wizard-employees-list"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/employees", { params: { limit: 200 } });
        const raw = res?.employees ?? res?.data?.employees ?? res?.data ?? res;
        return Array.isArray(raw) ? raw : [];
      } catch {
        return [];
      }
    },
    staleTime: 60_000,
  });

  const { data: salaryAssignments = [] } = useQuery<any[]>({
    queryKey: ["wizard-active-salaries"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/api/v1/hr/payroll/employee-salaries", { params: { status: "active" } });
        const raw = res?.assignments ?? res?.data?.assignments ?? [];
        return Array.isArray(raw) ? raw : [];
      } catch {
        return [];
      }
    },
  });

  const { data: structures = [] } = useQuery<any[]>({
    queryKey: ["wizard-salary-structures"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/api/v1/hr/payroll/salary-structures");
        return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      } catch {
        return [];
      }
    },
    staleTime: 60_000,
  });

  const activeSalEmpIds = useMemo(
    () => new Set(salaryAssignments.filter((a: any) => a.isCurrent !== false).map((a: any) => a.employeeId)),
    [salaryAssignments]
  );

  const readinessBlockers = useMemo(() => {
    return employees
      .filter((e: any) => String(e.status || "active").toLowerCase() === "active")
      .map((e: any) => {
        const missing: string[] = [];
        const hasSalary = activeSalEmpIds.has(e.id) || Number(e.salary || 0) > 0;
        if (!hasSalary) missing.push("Missing Salary");
        if (!e.bankAccount || !e.bankIfsc) missing.push("Missing Bank/IFSC");
        if (!e.pan) missing.push("Missing PAN");
        return {
          id: e.id,
          code: e.employeeCode || "—",
          name: `${e.firstName || ""} ${e.lastName || ""}`.trim() || e.email,
          hasSalary,
          missing,
        };
      })
      .filter((item) => item.missing.length > 0);
  }, [employees, activeSalEmpIds]);

  const variableItems: any[] = Array.isArray(varData?.items)
    ? varData.items
    : Array.isArray(varData)
      ? varData
      : [];

  const syncMutation = useMutation({
    mutationFn: async () => {
      if (!run?.id) throw new Error("Create a draft run first to run sync agent");
      return api.post(`/api/v1/hr/payroll/runs/${run.id}/sync-agent`, {});
    },
    onSuccess: () => {
      toast.success("Attendance, Leave & Statutory inputs synced");
      refetchChecklist();
      queryClient.invalidateQueries({ queryKey: ["wizard-step1-home"] });
    },
    onError: (err: any) => toast.error(err?.message || "Sync failed"),
  });

  const addVarMutation = useMutation({
    mutationFn: async () => {
      const emp = employees.find((e: any) => e.id === varForm.employeeId);
      return paydeskApi.createVariableInput({
        payrollRunId: run?.id || undefined,
        periodMonth: month,
        periodYear: year,
        employeeId: varForm.employeeId,
        employeeCode: emp?.employeeCode || undefined,
        inputType: varForm.inputType,
        label: varForm.label.trim() || `${varForm.inputType.toUpperCase()} Adjustment`,
        amount: Number(varForm.amount),
      });
    },
    onSuccess: () => {
      toast.success("Variable pay entry added");
      setVarForm({ employeeId: "", inputType: "bonus", label: "", amount: "" });
      refetchVars();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to add variable pay"),
  });

  const lockVarsMutation = useMutation({
    mutationFn: () => paydeskApi.lockVariableInputs({ periodMonth: month, periodYear: year, payrollRunId: run?.id }),
    onSuccess: () => {
      toast.success("Variable inputs locked for calculation");
      refetchVars();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to lock variable inputs"),
  });

  const deleteVarMutation = useMutation({
    mutationFn: (id: string) => paydeskApi.deleteVariableInput(id),
    onSuccess: () => {
      toast.success("Variable input removed");
      refetchVars();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to remove entry"),
  });

  const quickAssignSalaryMutation = useMutation({
    mutationFn: async (employeeId: string) => {
      const chosenStruct = structures.find((s: any) => s.id === quickSalary.structureId);
      const componentIds = Array.isArray(chosenStruct?.items)
        ? chosenStruct.items.map((it: any) => it.componentId).filter(Boolean)
        : [];
      return api.post("/api/v1/hr/payroll/employee-salaries", {
        employeeId,
        structureId: quickSalary.structureId || null,
        basicSalary: Number(quickSalary.basicSalary),
        componentIds,
        status: "active",
      });
    },
    onSuccess: () => {
      toast.success("Salary structure assigned inline");
      setFixingEmpId(null);
      queryClient.invalidateQueries({ queryKey: ["wizard-active-salaries"] });
      refetchChecklist();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to assign salary"),
  });

  const calculateMutation = useMutation({
    mutationFn: async () => {
      let targetRunId = run?.id;
      if (!targetRunId) {
        const created: any = await api.post("/api/v1/hr/payroll/runs", {
          periodMonth: month,
          periodYear: year,
          runType: "regular",
        });
        targetRunId = created?.run?.id ?? created?.data?.id ?? created?.id;
        if (!targetRunId) throw new Error("Failed to initialize draft payroll run");
        onRunCreated(targetRunId);
      }
      await api.post(`/api/v1/hr/payroll/runs/${targetRunId}/generate-payslips`, {});
      return targetRunId;
    },
    onSuccess: (targetRunId: string) => {
      toast.success("Payroll calculated in draft preview (unpublished)");
      queryClient.invalidateQueries({ queryKey: ["wizard-payroll-runs"] });
      onCalculated(targetRunId);
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Calculation failed"),
  });

  const totalLopDays = Number(leaveImpact?.summary?.totalLopDays ?? leaveImpact?.totalLopDays ?? 0);
  const otHours = Array.isArray(homeData?.overtimeHeatmap)
    ? homeData.overtimeHeatmap.reduce((s: number, d: any) => s + Number(d.hours || 0), 0)
    : 0;
  const pendingChanges = homeData?.pendingPayChanges || {};
  const checklistChecks: any[] = Array.isArray(checklistData?.checks) ? checklistData.checks : [];

  return (
    <div className="space-y-5">
      {/* Live Attendance / LOP / OT + Reimbursements / EWA / Loans Rollup */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Attendance, LOP &amp; OT</span>
              <CalendarClock className="h-4 w-4 text-primary" />
            </div>
            <div className="text-xl font-bold tabular-nums">
              {totalLopDays}d LOP · {otHours.toFixed(1)}h OT
            </div>
            <p className="text-[11px] text-muted-foreground">Live synced from Attendance &amp; Leave</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Reimbursements &amp; Claims</span>
              <Receipt className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="text-xl font-bold tabular-nums">
              {formatINR(Number(pendingChanges.expenseClaimsAmount || 0))}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {pendingChanges.expenseClaims || 0} claim(s) ready for payroll addition
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Loans, EWA &amp; Encashment</span>
              <CheckCircle2 className="h-4 w-4 text-blue-600" />
            </div>
            <div className="text-xl font-bold">Auto-Ingested</div>
            <p className="text-[11px] text-muted-foreground">
              Active EMIs, disbursed EWA &amp; approved encashments
            </p>
          </CardContent>
        </Card>

        <Card className={readinessBlockers.length > 0 ? "border-amber-500/40 bg-amber-500/[0.04]" : ""}>
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Readiness Blockers</span>
              <ShieldAlert className={`h-4 w-4 ${readinessBlockers.length > 0 ? "text-amber-600" : "text-emerald-600"}`} />
            </div>
            <div className="text-xl font-bold tabular-nums">{readinessBlockers.length} staff flagged</div>
            <button
              type="button"
              onClick={() => setBlockerDrawerOpen(true)}
              className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              <Wrench className="h-3 w-3" /> Review &amp; Fix Inline
            </button>
          </CardContent>
        </Card>
      </div>

      {/* Keka-style Review & Fix Blocker Banner */}
      {readinessBlockers.length > 0 && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs">
              <div className="font-bold text-foreground">
                {readinessBlockers.length} employee(s) have missing Bank, PAN, or Salary assignments
              </div>
              <p className="text-muted-foreground mt-0.5">
                Assign salary templates inline or review KYC gaps before calculating this cycle.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {run?.id && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => syncMutation.mutate()}
                disabled={syncMutation.isPending}
                className="gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncMutation.isPending ? "animate-spin" : ""}`} /> Sync Attendance
              </Button>
            )}
            <Button size="sm" onClick={() => setBlockerDrawerOpen(true)} className="gap-1.5">
              <Wrench className="h-3.5 w-3.5" /> Review &amp; Fix ({readinessBlockers.length})
            </Button>
          </div>
        </div>
      )}

      {/* Checklist Status Pills if run exists */}
      {checklistChecks.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {checklistChecks.map((c: any) => (
            <Badge
              key={c.key || c.title}
              variant={c.status === "passed" ? "outline" : "secondary"}
              className={`text-[11px] py-1 px-2.5 ${
                c.status === "passed" ? "border-emerald-500/30 text-emerald-700 bg-emerald-500/5" : ""
              }`}
            >
              {c.status === "passed" ? "✓ " : "• "}
              {c.title}
            </Badge>
          ))}
        </div>
      )}

      {/* Inline Variable Pay Editor */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="text-base">Inline Variable Pay &amp; Ad-Hoc Adjustments</CardTitle>
            <CardDescription>
              Add bonuses, commissions, or one-time deductions directly inside Step 1 — ingested cleanly by the unified engine.
            </CardDescription>
          </div>
          {variableItems.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => lockVarsMutation.mutate()}
              disabled={lockVarsMutation.isPending}
              className="gap-1.5"
            >
              <Lock className="h-3.5 w-3.5" /> Lock Variable Inputs ({variableItems.length})
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <select
              aria-label="Variable pay employee"
              value={varForm.employeeId}
              onChange={(e) => setVarForm({ ...varForm, employeeId: e.target.value })}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="">Select Employee</option>
              {employees.map((e: any) => (
                <option key={e.id} value={e.id}>
                  {`${e.firstName || ""} ${e.lastName || ""}`.trim() || e.email}
                </option>
              ))}
            </select>
            <select
              aria-label="Variable pay type"
              value={varForm.inputType}
              onChange={(e) => setVarForm({ ...varForm, inputType: e.target.value })}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="bonus">Bonus (+)</option>
              <option value="commission">Commission (+)</option>
              <option value="allowance">Special Allowance (+)</option>
              <option value="deduction">One-Time Deduction (−)</option>
            </select>
            <Input
              placeholder="Label (e.g. Q4 Performance Bonus)"
              value={varForm.label}
              onChange={(e) => setVarForm({ ...varForm, label: e.target.value })}
              className="h-9 text-xs"
            />
            <Input
              type="number"
              min={1}
              placeholder="Amount (INR)"
              value={varForm.amount}
              onChange={(e) => setVarForm({ ...varForm, amount: e.target.value })}
              className="h-9 text-xs"
            />
            <Button
              size="sm"
              disabled={!varForm.employeeId || Number(varForm.amount) <= 0 || addVarMutation.isPending}
              onClick={() => addVarMutation.mutate()}
              className="h-9 gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" /> Add Input
            </Button>
          </div>

          {variableItems.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2">
              No variable pay overrides added for {month}/{year}. Regular salaries, OT, claims, loans, and EWA sync automatically.
            </p>
          ) : (
            <div className="rounded-lg border overflow-x-auto text-xs">
              <table className="w-full">
                <thead className="bg-muted/50 border-b">
                  <tr>
                    <th className="p-2.5 text-left font-semibold">Employee</th>
                    <th className="p-2.5 text-left font-semibold">Type</th>
                    <th className="p-2.5 text-left font-semibold">Label</th>
                    <th className="p-2.5 text-right font-semibold">Amount</th>
                    <th className="p-2.5 text-center font-semibold">Status</th>
                    <th className="p-2.5 text-right font-semibold">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {variableItems.map((item: any) => (
                    <tr key={item.id}>
                      <td className="p-2.5 font-medium">{item.employeeName || item.employeeCode || item.employeeId}</td>
                      <td className="p-2.5 capitalize">{item.inputType}</td>
                      <td className="p-2.5">{item.label}</td>
                      <td className="p-2.5 text-right font-semibold tabular-nums">
                        {formatINR(Number(item.amount || 0))}
                      </td>
                      <td className="p-2.5 text-center">
                        <Badge variant="outline" className="capitalize text-[10px]">
                          {item.status || "pending"}
                        </Badge>
                      </td>
                      <td className="p-2.5 text-right">
                        <Button
                          size="xs"
                          variant="ghost"
                          onClick={() => deleteVarMutation.mutate(item.id)}
                          className="text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Primary Step 1 -> Step 2 Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
        <div className="text-xs text-muted-foreground">
          {run?.id
            ? `Active Draft Run (${run.id.slice(0, 8)}): payslips remain strictly unpublished until Step 3 approval.`
            : `Ready to initialize and calculate ${month}/${year} draft payroll run.`}
        </div>
        <Button
          onClick={() => calculateMutation.mutate()}
          disabled={calculateMutation.isPending}
          className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
        >
          {calculateMutation.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Calculating Payroll...
            </>
          ) : (
            <>
              Calculate Payroll &amp; Continue <ArrowRight className="h-4 w-4" />
            </>
          )}
        </Button>
      </div>

      {/* Keka-Style Review & Fix Inline Blocker Drawer */}
      <Dialog open={blockerDrawerOpen} onOpenChange={setBlockerDrawerOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Wrench className="h-5 w-5 text-amber-600" /> Review &amp; Fix Readiness Blockers
            </DialogTitle>
            <DialogDescription>
              Resolve missing Salary Structures inline or open Employee Profiles to complete Bank/IFSC and PAN KYC.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            {readinessBlockers.length === 0 ? (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-6 text-center text-sm text-emerald-700">
                All active employees have Salary, Bank/IFSC, and PAN configured!
              </div>
            ) : (
              readinessBlockers.map((item) => (
                <div key={item.id} className="rounded-lg border p-3.5 space-y-2.5 bg-muted/15">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold">
                        {item.name} <span className="text-xs text-muted-foreground">({item.code})</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {item.missing.map((m) => (
                          <Badge key={m} variant="outline" className="text-[10px] border-amber-500/40 text-amber-700">
                            {m}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {!item.hasSalary && (
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => setFixingEmpId(fixingEmpId === item.id ? null : item.id)}
                        >
                          Assign Salary Inline
                        </Button>
                      )}
                      <Button asChild size="xs" variant="ghost">
                        <Link href={`/hr/employees/${item.id}`}>Edit KYC ↗</Link>
                      </Button>
                    </div>
                  </div>

                  {fixingEmpId === item.id && (
                    <div className="pt-2 border-t grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={quickSalary.structureId}
                        onChange={(e) => setQuickSalary({ ...quickSalary, structureId: e.target.value })}
                        className="h-8 rounded-md border bg-background px-2 text-xs"
                      >
                        <option value="">Default / Basic Only</option>
                        {structures.map((st: any) => (
                          <option key={st.id} value={st.id}>
                            {st.name}
                          </option>
                        ))}
                      </select>
                      <Input
                        type="number"
                        min={1}
                        value={quickSalary.basicSalary}
                        onChange={(e) => setQuickSalary({ ...quickSalary, basicSalary: e.target.value })}
                        placeholder="Monthly Basic (INR)"
                        className="h-8 text-xs"
                      />
                      <Button
                        size="xs"
                        disabled={quickAssignSalaryMutation.isPending}
                        onClick={() => quickAssignSalaryMutation.mutate(item.id)}
                        className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        {quickAssignSalaryMutation.isPending ? "Saving..." : "Save Salary"}
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setBlockerDrawerOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
