"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { ArrowRightLeft, History, Loader2, Sparkles } from "lucide-react";

const formatINR = (val: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(
    Number(val) || 0
  );

const formatSignedINR = (val: number) => {
  const n = Number(val) || 0;
  if (n === 0) return "₹0";
  return `${n > 0 ? "+" : "−"}${formatINR(Math.abs(n))}`;
};

interface DeltaRecalcDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  runId: string;
  isPublished?: boolean;
  employeeSlip: any | null;
  onApplied: () => void;
}

export default function DeltaRecalcDrawer({
  open,
  onOpenChange,
  runId,
  isPublished,
  employeeSlip,
  onApplied,
}: DeltaRecalcDrawerProps) {
  const queryClient = useQueryClient();
  const [lopDaysDelta, setLopDaysDelta] = useState("0");
  const [variableBonus, setVariableBonus] = useState("0");
  const [reimbursementDelta, setReimbursementDelta] = useState("0");
  const [customDeductionDelta, setCustomDeductionDelta] = useState("0");
  const [overtimeHoursDelta, setOvertimeHoursDelta] = useState("0");
  const [reason, setReason] = useState("");
  const [lastResult, setLastResult] = useState<any>(null);

  const { data: deltaHistoryData, isLoading: historyLoading } = useQuery<any>({
    queryKey: ["hr-payroll-phase3-run-deltas", runId],
    enabled: Boolean(open && runId),
    queryFn: async () => {
      const res: any = await api.get(`/api/v1/hr/payroll/phase3/runs/${runId}/deltas`);
      return res?.data ?? res ?? { deltas: [] };
    },
  });

  const deltas: any[] = Array.isArray(deltaHistoryData?.deltas) ? deltaHistoryData.deltas : [];

  const applyDeltaMutation = useMutation({
    mutationFn: async () => {
      if (!employeeSlip?.employeeId) throw new Error("Select an employee first");
      return api.post(`/api/v1/hr/payroll/phase3/runs/${runId}/delta-recalc`, {
        employeeId: employeeSlip.employeeId,
        reason: reason.trim() || "Post-cutoff single-employee adjustment",
        overrides: {
          lopDaysDelta: Number(lopDaysDelta) || 0,
          variableBonus: Number(variableBonus) || 0,
          reimbursementDelta: Number(reimbursementDelta) || 0,
          customDeductionDelta: Number(customDeductionDelta) || 0,
          overtimeHoursDelta: Number(overtimeHoursDelta) || 0,
        },
      });
    },
    onSuccess: (res: any) => {
      const data = res?.data ?? res;
      setLastResult(data);
      if (data?.mode === "CARRY_FORWARD_ARREAR") {
        toast.success(
          `Published run preserved! Carry-forward arrear recorded for ${data.carryForwardPeriod?.label || "next month"}.`
        );
      } else {
        toast.success("Single-employee delta recalculated without resetting run status!");
      }
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-phase3-run-deltas", runId] });
      onApplied();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Delta recalculation failed");
    },
  });

  const empName = employeeSlip?.employee
    ? `${employeeSlip.employee.firstName || ""} ${employeeSlip.employee.lastName || ""}`.trim()
    : employeeSlip?.employeeId || "Run Delta History";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-xl overflow-y-auto space-y-5">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2 text-base">
            <ArrowRightLeft className="h-4 w-4 text-primary" />
            Delta Recalc Employee (Post-Cutoff)
          </SheetTitle>
          <SheetDescription className="text-xs">
            Recalculate a single employee&apos;s payslip without resetting the entire payroll run to draft.
            {isPublished && " Published runs record an automatic Carry-Forward Arrear for next month."}
          </SheetDescription>
        </SheetHeader>

        {employeeSlip ? (
          <div className="space-y-4">
            <div className="rounded-lg border bg-muted/30 p-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold">{empName}</div>
                <div className="text-[11px] text-muted-foreground">
                  {employeeSlip.employee?.employeeCode || employeeSlip.employeeId} · Current Gross{" "}
                  {formatINR(Number(employeeSlip.grossSalary || 0))} · Net {formatINR(Number(employeeSlip.netSalary || 0))}
                </div>
              </div>
              <Badge variant={isPublished ? "secondary" : "outline"} className="text-[10px]">
                {isPublished ? "Published → Carry-Forward Mode" : "In-Place Single-Slip Update"}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">LOP Days Delta (+ / −)</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={lopDaysDelta}
                  onChange={(e) => setLopDaysDelta(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Variable Bonus (₹)</Label>
                <Input
                  type="number"
                  step="100"
                  value={variableBonus}
                  onChange={(e) => setVariableBonus(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Reimbursement Delta (₹)</Label>
                <Input
                  type="number"
                  step="100"
                  value={reimbursementDelta}
                  onChange={(e) => setReimbursementDelta(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Overtime Hours Delta</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={overtimeHoursDelta}
                  onChange={(e) => setOvertimeHoursDelta(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1 col-span-2">
                <Label className="text-xs">Custom Deduction Delta (₹)</Label>
                <Input
                  type="number"
                  step="100"
                  value={customDeductionDelta}
                  onChange={(e) => setCustomDeductionDelta(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1 col-span-2">
                <Label className="text-xs">Audit Reason</Label>
                <Input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g., Late LOP reversal approved by manager"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <Button
              type="button"
              size="sm"
              className="w-full gap-1.5"
              disabled={applyDeltaMutation.isPending}
              onClick={() => applyDeltaMutation.mutate()}
            >
              {applyDeltaMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Apply Single-Employee Delta Recalc
            </Button>

            {/* Instant Before / After Diff Preview */}
            {lastResult?.diff && (
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-foreground">Instant Before / After Diff</span>
                  <Badge variant="outline" className="text-[10px]">
                    {lastResult.mode === "CARRY_FORWARD_ARREAR"
                      ? `Carry-Forward (${lastResult.carryForwardPeriod?.label})`
                      : `Run status preserved: ${lastResult.approvalStatusPreserved || lastResult.runStatusPreserved}`}
                  </Badge>
                </div>
                <table className="w-full text-xs">
                  <thead className="border-b text-muted-foreground">
                    <tr>
                      <th className="py-1 text-left">Metric</th>
                      <th className="py-1 text-right">Before</th>
                      <th className="py-1 text-right">After</th>
                      <th className="py-1 text-right">Delta (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {[
                      ["Gross Pay", lastResult.before?.grossSalary, lastResult.after?.grossSalary, lastResult.diff.grossDelta],
                      ["PF (Employee)", lastResult.before?.pf, lastResult.after?.pf, lastResult.diff.pfDelta],
                      ["Income Tax (TDS)", lastResult.before?.tds, lastResult.after?.tds, lastResult.diff.tdsDelta],
                      ["Total Deductions", lastResult.before?.deductions, lastResult.after?.deductions, lastResult.diff.deductionsDelta],
                      ["Net Payable", lastResult.before?.netSalary, lastResult.after?.netSalary, lastResult.diff.netDelta],
                    ].map(([label, b, a, d]: any) => (
                      <tr key={label} className={label === "Net Payable" ? "font-bold" : ""}>
                        <td className="py-1.5">{label}</td>
                        <td className="py-1.5 text-right tabular-nums">{formatINR(b)}</td>
                        <td className="py-1.5 text-right tabular-nums">{formatINR(a)}</td>
                        <td
                          className={`py-1.5 text-right tabular-nums font-semibold ${
                            Number(d) > 0 ? "text-emerald-600" : Number(d) < 0 ? "text-rose-600" : "text-muted-foreground"
                          }`}
                        >
                          {formatSignedINR(d)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-lg border p-3 text-xs text-muted-foreground">
            Click &ldquo;Delta Recalc&rdquo; on any employee row in Step 2 to adjust an individual payslip.
          </div>
        )}

        {/* Delta Audit Trail */}
        <div className="space-y-2.5 border-t pt-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 text-primary" /> Run Delta Audit Trail ({deltas.length})
            </span>
          </div>
          {historyLoading ? (
            <div className="text-xs text-muted-foreground py-3">Loading delta history...</div>
          ) : deltas.length === 0 ? (
            <div className="text-xs text-muted-foreground py-3">No post-cutoff deltas recorded for this run yet.</div>
          ) : (
            <div className="space-y-2">
              {deltas.map((d: any) => (
                <div key={d.id} className="rounded-lg border p-2.5 text-xs space-y-1 bg-card">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      {d.employeeName} {d.employeeCode ? `(${d.employeeCode})` : ""}
                    </span>
                    <Badge variant={d.mode === "CARRY_FORWARD_ARREAR" ? "secondary" : "outline"} className="text-[10px]">
                      {d.mode === "CARRY_FORWARD_ARREAR" ? "Carry-Forward Arrear" : "In-Place Delta"}
                    </Badge>
                  </div>
                  <div className="text-muted-foreground">{d.reason}</div>
                  <div className="flex flex-wrap gap-3 text-[11px] tabular-nums pt-0.5">
                    <span>Gross Δ: <strong>{formatSignedINR(d.diff?.grossDelta)}</strong></span>
                    <span>PF Δ: <strong>{formatSignedINR(d.diff?.pfDelta)}</strong></span>
                    <span>TDS Δ: <strong>{formatSignedINR(d.diff?.tdsDelta)}</strong></span>
                    <span className="text-primary">Net Δ: <strong>{formatSignedINR(d.diff?.netDelta)}</strong></span>
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    By {d.actorEmail} · {new Date(d.createdAt).toLocaleString("en-IN")}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
