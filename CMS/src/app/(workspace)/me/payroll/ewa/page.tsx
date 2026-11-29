"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { toast } from "sonner";

export default function MeEwaPage() {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState("5000");

  const { data: resData, isLoading, error } = useQuery<any>({
    queryKey: ["me-ewa"],
    queryFn: async () => {
      const res: any = await api.get("/me/ewa/my-ewa");
      return res?.data || res || {};
    },
    retry: false,
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const elig = resData?.eligibility || null;
  const requests: any[] = Array.isArray(resData?.requests) ? resData.requests : [];

  const drawMut = useMutation({
    mutationFn: async () => api.post("/me/ewa/drawdown", { requestedAmountInr: Number(amount) }),
    onSuccess: (res: any) => {
      const data = res?.data || res || {};
      toast.success(`Disbursed INR ${Number(data.netDisbursedInr || 0).toLocaleString("en-IN")} via IMPS! UTR: ${data.payoutUtr}`);
      queryClient.invalidateQueries({ queryKey: ["me-ewa"] });
    },
    onError: (err: any) => toast.error(err?.message || "Drawdown failed."),
  });

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Earned Wage Access (Instant Salary)"
        description="Access a portion of your already-earned monthly salary anytime with zero interest — automatically adjusted in your next payslip."
      />

      {addonLocked ? (
        <Alert variant="warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>The <code>earned-wage-access</code> add-on is not enabled for your organization yet.</span>
            <Link href="/tenant/addon"><Button size="sm" variant="primary">Open Marketplace</Button></Link>
          </div>
        </Alert>
      ) : isLoading ? (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs"><CardContent className="p-8 text-center text-muted-foreground text-sm">Calculating accrued earned wages...</CardContent></Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-5 border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Available Accrued Balance</CardTitle>
              <CardDescription className="text-xs">Based on {elig?.daysWorkedSoFar || 0} working days completed this month.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-4 rounded-xl bg-primary/5 border border-primary/20">
                <p className="text-xs text-muted-foreground">Instant Eligible Drawdown</p>
                <p className="text-3xl font-bold text-primary mt-0.5">INR {Number(elig?.maxEligibleInr || 0).toLocaleString("en-IN")}</p>
                <p className="text-[11px] text-muted-foreground mt-1">Accrued So Far: INR {Number(elig?.earnedWageAccruedInr || 0).toLocaleString("en-IN")} • Flat Fee: INR {elig?.flatConvenienceFeeInr || 49}</p>
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Amount to Withdraw (INR)</label>
                <input type="number" min="500" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-base font-semibold" />
              </div>
              <Button variant="primary" className="w-full" disabled={!elig?.eligible || drawMut.isPending} onClick={() => drawMut.mutate()}>
                <i className="ph ph-lightning mr-1.5" />
                {drawMut.isPending ? "Transferring via IMPS..." : "Withdraw Instantly (Sandbox IMPS)"}
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7 border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader><CardTitle className="text-base font-semibold">My Drawdown &amp; Recovery History</CardTitle></CardHeader>
            <CardContent className="space-y-2.5">
              {requests.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">No EWA drawdowns taken yet.</p>
              ) : (
                requests.map((r) => (
                  <div key={r.id} className="p-3.5 rounded-lg border border-border/80 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-foreground">INR {Number(r.requestedAmountInr).toLocaleString("en-IN")} <span className="font-normal text-muted-foreground">(Net INR {Number(r.netDisbursedInr).toLocaleString("en-IN")})</span></p>
                      <p className="text-[11px] font-mono text-muted-foreground">{r.requestCode} • UTR {r.payoutUtr || "Pending"}</p>
                    </div>
                    <Badge variant={r.status === "recovered_in_payroll" ? "success" : "info"}>{String(r.status).replace(/_/g, " ")}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
