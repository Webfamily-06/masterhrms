"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { toast } from "sonner";

export default function HrEwaPage() {
  const queryClient = useQueryClient();
  const { formatCurrency } = useWorkspaceSettings();
  const [maxPct, setMaxPct] = useState("50");
  const [flatFee, setFlatFee] = useState("49");
  const [minDays, setMinDays] = useState("5");
  const [adapter, setAdapter] = useState("sandbox_ewa_imps_v1");
  const [autoRecover, setAutoRecover] = useState(true);
  const [isActive, setIsActive] = useState(true);

  const { data: resData, isLoading, error, refetch } = useQuery<any>({
    queryKey: ["hr-ewa-overview"],
    queryFn: async () => {
      const res: any = await api.get("/hr/ewa/overview");
      return res?.data || res || {};
    },
    retry: false,
  });

  const errCode = (error as any)?.code;
  const addonLocked = errCode === "ADDON_REQUIRED" || errCode === "ADDON_EXPIRED_READ_ONLY";
  const policy = resData?.policy || null;
  const stats = resData?.stats || { totalRequests: 0, disbursedAmountInr: 0, pendingRecoveryInr: 0, pendingApprovalCount: 0 };
  const requests: any[] = Array.isArray(resData?.requests) ? resData.requests : [];

  useEffect(() => {
    if (policy) {
      setMaxPct(String(policy.maxDrawdownPctOfEarned ?? 50));
      setFlatFee(String(policy.flatConvenienceFeeInr ?? 49));
      setMinDays(String(policy.minDaysWorkedRequired ?? 5));
      setAdapter(policy.payoutAdapter || "sandbox_ewa_imps_v1");
      setAutoRecover(policy.autoRecoverInPayroll !== false);
      setIsActive(policy.isActive !== false);
    }
  }, [policy]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["hr-ewa-overview"] });

  const savePolicyMut = useMutation({
    mutationFn: async () =>
      api.put("/hr/ewa/policy", {
        maxDrawdownPctOfEarned: Number(maxPct),
        flatConvenienceFeeInr: Number(flatFee),
        minDaysWorkedRequired: Math.round(Number(minDays)),
        payoutAdapter: adapter,
        autoRecoverInPayroll: autoRecover,
        isActive,
      }),
    onSuccess: () => {
      toast.success("Earned Wage Access policy saved.");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save EWA policy."),
  });

  const actionMut = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: "disburse" | "recover" | "reject" }) =>
      api.post(`/hr/ewa/requests/${id}/action`, { action }),
    onSuccess: () => {
      toast.success("EWA ledger updated.");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to process EWA action."),
  });

  const handleSavePolicy = (e: React.FormEvent) => {
    e.preventDefault();
    const pctNum = Number(maxPct);
    const feeNum = Number(flatFee);
    const daysNum = Number(minDays);
    if (!Number.isFinite(pctNum) || pctNum < 10 || pctNum > 80) {
      return toast.error("Max drawdown cap must be between 10% and 80%.");
    }
    if (!Number.isFinite(feeNum) || feeNum < 0 || feeNum > 5000) {
      return toast.error("Flat convenience fee must be between 0 and 5,000.");
    }
    if (!Number.isInteger(daysNum) || daysNum < 1 || daysNum > 31) {
      return toast.error("Minimum days worked must be a whole number between 1 and 31.");
    }
    savePolicyMut.mutate();
  };

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <PageHeader
        title="Earned Wage Access (EWA) Administration"
        description="Configure zero-interest accrued salary drawdown caps, partner IMPS adapters (Refyne/SalarySe/Sandbox), and track automatic monthly payroll recovery."
      />

      {addonLocked ? (
        <Alert variant="ghost-warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>Activate the <code>earned-wage-access</code> add-on from the App Marketplace to offer on-demand earned salary access.</span>
            <Link href="/tenant/addon"><Button size="sm" variant="primary">Open Marketplace</Button></Link>
          </div>
        </Alert>
      ) : error ? (
        <Alert variant="ghost-danger">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span>{(error as any)?.message || "Failed to load EWA overview."}</span>
            <Button size="xs" variant="outline" onClick={() => refetch()}>Retry</Button>
          </div>
        </Alert>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">Total Disbursed</p>
                <p className="text-2xl font-bold text-primary mt-1">{formatCurrency(Number(stats.disbursedAmountInr || 0))}</p>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">Pending Payroll Recovery</p>
                <p className="text-2xl font-bold text-amber-600 mt-1">{formatCurrency(Number(stats.pendingRecoveryInr || 0))}</p>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">Saved Drawdown Cap</p>
                <p className="text-2xl font-bold text-foreground mt-1">{Number(policy?.maxDrawdownPctOfEarned ?? 50)}%</p>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">Requests ({stats.pendingApprovalCount || 0} Pending)</p>
                <p className="text-2xl font-bold text-foreground mt-1">{stats.totalRequests}</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-4 border border-border/80 rounded-xl bg-card shadow-xs h-fit">
              <CardHeader><CardTitle className="text-base font-semibold">EWA Policy Guardrails</CardTitle></CardHeader>
              <CardContent>
                <form onSubmit={handleSavePolicy} className="space-y-3">
                  <div><label className="text-xs font-medium block mb-1">Max Drawdown % of Accrued Salary (10–80%)</label><input required type="number" min={10} max={80} step="1" value={maxPct} onChange={(e) => setMaxPct(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></div>
                  <div><label className="text-xs font-medium block mb-1">Flat Convenience Fee</label><input required type="number" min={0} max={5000} step="1" value={flatFee} onChange={(e) => setFlatFee(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></div>
                  <div><label className="text-xs font-medium block mb-1">Minimum Days Worked (1–31)</label><input required type="number" min={1} max={31} step={1} value={minDays} onChange={(e) => setMinDays(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></div>
                  <div>
                    <label className="text-xs font-medium block mb-1">Payout Partner Adapter</label>
                    <select value={adapter} onChange={(e) => setAdapter(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
                      <option value="sandbox_ewa_imps_v1">Sandbox Instant IMPS (sandbox_ewa_imps_v1)</option>
                      <option value="refyne">Refyne India API</option>
                      <option value="salaryse">SalarySe Partner API</option>
                      <option value="razorpayx">RazorpayX Payouts</option>
                    </select>
                  </div>
                  <div className="space-y-1.5 pt-1 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={autoRecover} onChange={(e) => setAutoRecover(e.target.checked)} />
                      <span>Auto-recover disbursed advances in payroll</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
                      <span>Enable EWA program for employees</span>
                    </label>
                  </div>
                  <Button type="submit" size="sm" variant="primary" disabled={savePolicyMut.isPending}>Save Policy</Button>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-8 border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="text-base font-semibold">EWA Drawdowns &amp; Payroll Recovery Ledger</CardTitle>
                <CardDescription className="text-xs">Disbursed advances automatically reconcile against monthly payroll runs.</CardDescription>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <p className="text-xs text-muted-foreground text-center py-6">Loading ledger...</p>
                ) : requests.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6">No employee EWA drawdowns yet.</p>
                ) : (
                  <div className="overflow-x-auto border border-border/80 rounded-lg">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border/80">
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Employee</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Requested / Net</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Status / UTR</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {requests.map((r) => (
                          <tr key={r.id} className="border-b border-border/60 hover:bg-muted/40">
                            <td className="p-2.5"><div className="font-semibold">{r.employee?.firstName} {r.employee?.lastName}</div><div className="text-[10px] font-mono text-muted-foreground">{r.requestCode}</div></td>
                            <td className="p-2.5 text-right"><strong>{formatCurrency(Number(r.requestedAmountInr || 0))}</strong><div className="text-[10px] text-muted-foreground">Net {formatCurrency(Number(r.netDisbursedInr || 0))}</div></td>
                            <td className="p-2.5">
                              <Badge variant={r.status === "recovered_in_payroll" ? "success" : r.status === "rejected" ? "destructive" : r.status === "requested" ? "warning" : "info"}>
                                {String(r.status).replace(/_/g, " ")}
                              </Badge>
                              {r.payoutUtr && <div className="text-[10px] font-mono text-muted-foreground mt-0.5">{r.payoutUtr}</div>}
                            </td>
                            <td className="p-2.5 text-right space-x-1">
                              {r.status === "requested" && (
                                <>
                                  <Button size="xs" variant="primary" disabled={actionMut.isPending} onClick={() => actionMut.mutate({ id: r.id, action: "disburse" })}>Disburse</Button>
                                  <Button size="xs" variant="outline" disabled={actionMut.isPending} onClick={() => actionMut.mutate({ id: r.id, action: "reject" })}>Reject</Button>
                                </>
                              )}
                              {r.status === "disbursed" && (
                                <Button size="xs" variant="success" disabled={actionMut.isPending} onClick={() => actionMut.mutate({ id: r.id, action: "recover" })}>Mark Recovered</Button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
