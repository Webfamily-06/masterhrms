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
import { toast } from "sonner";

export default function HrEwaPage() {
  const queryClient = useQueryClient();
  const [maxPct, setMaxPct] = useState("50");
  const [flatFee, setFlatFee] = useState("49");
  const [minDays, setMinDays] = useState("5");
  const [adapter, setAdapter] = useState("sandbox_ewa_imps_v1");

  const { data: resData, isLoading, error } = useQuery<any>({
    queryKey: ["hr-ewa-overview"],
    queryFn: async () => {
      const res: any = await api.get("/hr/ewa/overview");
      return res?.data || res || {};
    },
    retry: false,
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const policy = resData?.policy || null;
  const stats = resData?.stats || { totalRequests: 0, disbursedAmountInr: 0, pendingRecoveryInr: 0, pendingApprovalCount: 0 };
  const requests: any[] = Array.isArray(resData?.requests) ? resData.requests : [];

  useEffect(() => {
    if (policy) {
      setMaxPct(String(policy.maxDrawdownPctOfEarned ?? 50));
      setFlatFee(String(policy.flatConvenienceFeeInr ?? 49));
      setMinDays(String(policy.minDaysWorkedRequired ?? 5));
      setAdapter(policy.payoutAdapter || "sandbox_ewa_imps_v1");
    }
  }, [policy]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["hr-ewa-overview"] });

  const savePolicyMut = useMutation({
    mutationFn: async () =>
      api.put("/hr/ewa/policy", {
        maxDrawdownPctOfEarned: Number(maxPct),
        flatConvenienceFeeInr: Number(flatFee),
        minDaysWorkedRequired: Number(minDays),
        payoutAdapter: adapter,
      }),
    onSuccess: () => {
      toast.success("Earned Wage Access policy saved.");
      invalidate();
    },
  });

  const actionMut = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: "disburse" | "recover" | "reject" }) =>
      api.post(`/hr/ewa/requests/${id}/action`, { action }),
    onSuccess: () => {
      toast.success("EWA ledger updated.");
      invalidate();
    },
  });

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Earned Wage Access (EWA) Administration"
        description="Configure zero-interest accrued salary drawdown caps, partner IMPS adapters (Refyne/SalarySe/Sandbox), and track automatic monthly payroll recovery."
      />

      {addonLocked ? (
        <Alert variant="warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>Activate the <code>earned-wage-access</code> add-on from the App Marketplace to offer on-demand earned salary access.</span>
            <Link href="/tenant/addon"><Button size="sm" variant="primary">Open Marketplace</Button></Link>
          </div>
        </Alert>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">Total Disbursed</p>
                <p className="text-2xl font-bold text-primary mt-1">INR {stats.disbursedAmountInr.toLocaleString("en-IN")}</p>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">Pending Payroll Recovery</p>
                <p className="text-2xl font-bold text-amber-600 mt-1">INR {stats.pendingRecoveryInr.toLocaleString("en-IN")}</p>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">Drawdown Cap</p>
                <p className="text-2xl font-bold text-foreground mt-1">{maxPct}%</p>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">Drawdown Count</p>
                <p className="text-2xl font-bold text-foreground mt-1">{stats.totalRequests}</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-4 border border-border/80 rounded-xl bg-card shadow-xs h-fit">
              <CardHeader><CardTitle className="text-base font-semibold">EWA Policy Guardrails</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div><label className="text-xs block mb-1">Max Drawdown % of Accrued Salary</label><input type="number" value={maxPct} onChange={(e) => setMaxPct(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></div>
                <div><label className="text-xs block mb-1">Flat Convenience Fee (INR)</label><input type="number" value={flatFee} onChange={(e) => setFlatFee(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></div>
                <div><label className="text-xs block mb-1">Minimum Days Worked</label><input type="number" value={minDays} onChange={(e) => setMinDays(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></div>
                <div>
                  <label className="text-xs block mb-1">Payout Partner Adapter</label>
                  <select value={adapter} onChange={(e) => setAdapter(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
                    <option value="sandbox_ewa_imps_v1">Sandbox Instant IMPS (sandbox_ewa_imps_v1)</option>
                    <option value="refyne">Refyne India API</option>
                    <option value="salaryse">SalarySe Partner API</option>
                    <option value="razorpayx">RazorpayX Payouts</option>
                  </select>
                </div>
                <Button size="sm" variant="primary" disabled={savePolicyMut.isPending} onClick={() => savePolicyMut.mutate()}>Save Policy</Button>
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
                            <td className="p-2.5 text-right"><strong>INR {Number(r.requestedAmountInr).toLocaleString("en-IN")}</strong><div className="text-[10px] text-muted-foreground">Net INR {Number(r.netDisbursedInr).toLocaleString("en-IN")}</div></td>
                            <td className="p-2.5"><Badge variant={r.status === "recovered_in_payroll" ? "success" : "info"}>{String(r.status).replace(/_/g, " ")}</Badge>{r.payoutUtr && <div className="text-[10px] font-mono text-muted-foreground mt-0.5">{r.payoutUtr}</div>}</td>
                            <td className="p-2.5 text-right">
                              {r.status === "disbursed" && (
                                <Button size="xs" variant="success" onClick={() => actionMut.mutate({ id: r.id, action: "recover" })}>Mark Recovered</Button>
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
