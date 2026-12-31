"use client";

import { MeQueryErrorBanner } from "../_shared/use-me-hub-tab";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";

export default function MeBenefitsPage() {
  const queryClient = useQueryClient();
  const [enrollPlan, setEnrollPlan] = useState<any>(null);
  const [topUpAmount, setTopUpAmount] = useState("200000");
  const [depName, setDepName] = useState("");
  const [depRelation, setDepRelation] = useState("Spouse");

  const [claimOpen, setClaimOpen] = useState(false);
  const [claimEnrollId, setClaimEnrollId] = useState("");
  const [hospitalName, setHospitalName] = useState("");
  const [claimAmount, setClaimAmount] = useState("");

  const { data: resData, isLoading, error } = useQuery<any>({
    queryKey: ["me-benefits"],
    queryFn: async () => {
      const res: any = await api.get("/me/benefits/my-benefits");
      return res?.data || res || {};
    },
    retry: false,
  });

  // M-P1-16: Load active EmployeeSalaryAssignment so Corporate NPS Tax Shield computes from actual CTC/Basic instead of null emp.salary
  const { data: salaryData, isError: isSalaryErr, refetch: refetchSalary } = useQuery<any>({
    queryKey: ["me-benefits-salary-assignment"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/payroll/salary");
      return res?.data || res || null;
    },
    retry: false,
    staleTime: 60_000,
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const availablePlans: any[] = Array.isArray(resData?.availablePlans) ? resData.availablePlans : [];
  const enrollments: any[] = Array.isArray(resData?.enrollments) ? resData.enrollments : [];
  const claims: any[] = Array.isArray(resData?.claims) ? resData.claims : [];
  const esopGrants: any[] = Array.isArray(resData?.esopGrants) ? resData.esopGrants : [];

  const npsEstimate = (() => {
    const rawNps = resData?.npsEstimate || null;
    if (rawNps && Number(rawNps.annualTaxFreeContribution || 0) > 0) {
      return { ...rawNps, hasSalaryBasis: true };
    }
    const currentSalary = salaryData?.currentSalary;
    if (!currentSalary) {
      return rawNps ? { ...rawNps, hasSalaryBasis: false } : null;
    }
    const items: any[] = Array.isArray(currentSalary.items) ? currentSalary.items : [];
    const basicItem = items.find((i: any) =>
      /\bbasic\b/i.test(String(i?.component?.code || i?.component?.name || ""))
    );
    const monthlyBasic = basicItem
      ? Number(basicItem.monthlyAmount || 0)
      : Number(currentSalary.ctcMonthly || 0) * 0.5;
    const annualBasic = monthlyBasic > 0 ? monthlyBasic * 12 : Number(currentSalary.ctcAnnual || 0) * 0.5;
    const taxRegime = String(currentSalary.taxRegime || resData?.employee?.taxRegime || "new").toLowerCase();
    const maxAllowedPct = taxRegime === "old" ? 10 : 14;
    const annualTaxFreeContribution = Math.round(annualBasic * (maxAllowedPct / 100));
    return {
      ...(rawNps || {}),
      maxAllowedPct,
      annualBasicSalary: Math.round(annualBasic),
      annualTaxFreeContribution,
      hasSalaryBasis: annualBasic > 0,
    };
  })();

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["me-benefits"] });

  const enrollMut = useMutation({
    mutationFn: async () =>
      api.post("/me/benefits/enroll", {
        benefitPlanId: enrollPlan.id,
        topUpSumInsured: Number(topUpAmount || 0),
        dependents: depName.trim() ? [{ name: depName.trim(), relationship: depRelation }] : [],
      }),
    onSuccess: () => {
      toast.success("Enrolled successfully! Your insurance e-Card has been generated.");
      setEnrollPlan(null);
      setDepName("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Enrollment failed."),
  });

  const claimMut = useMutation({
    mutationFn: async () =>
      api.post("/me/benefits/claims", {
        enrollmentId: claimEnrollId,
        hospitalName,
        claimAmount: Number(claimAmount),
      }),
    onSuccess: () => {
      toast.success("Insurance claim submitted.");
      setClaimOpen(false);
      setHospitalName("");
      setClaimAmount("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to submit claim."),
  });

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {Boolean(error || isSalaryErr) && <MeQueryErrorBanner message="Unable to load benefits data." onRetry={() => void refetchSalary()} />}
      <PageHeader
        title="My Benefits, Insurance e-Cards & ESOPs"
        description="Enroll dependents in GMC/GPA/GTL plans, inspect monthly top-up payroll deductions, file claims, view Corporate NPS tax shield, and track vested ESOPs."
        actions={
          !addonLocked && enrollments.length > 0 && (
            <Button variant="primary" size="sm" onClick={() => { setClaimEnrollId(enrollments[0].id); setClaimOpen(true); }}>
              <i className="ph ph-first-aid-kit mr-1.5" />
              File Insurance Claim
            </Button>
          )
        }
      />

      {addonLocked ? (
        <Alert variant="warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>
              The <code>benefits-admin</code> module is not enabled for your organization yet. Please contact your HR or Workspace Administrator.
            </span>
          </div>
        </Alert>
      ) : isLoading ? (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs"><CardContent className="p-8 text-center text-muted-foreground text-sm">Loading benefits...</CardContent></Card>
      ) : (
        <div className="space-y-6">
          {npsEstimate && (
            <Alert variant="info">
              <div className="text-xs">
                <strong>Corporate NPS Tax Shield (Section 80CCD(2)):</strong> Up to <strong>{npsEstimate.maxAllowedPct}%</strong> of Basic Salary{" "}
                {npsEstimate.hasSalaryBasis ? (
                  <>
                    (est. <strong>INR {Number(npsEstimate.annualTaxFreeContribution || 0).toLocaleString("en-IN")}/yr</strong> tax-free employer contribution).
                  </>
                ) : (
                  <>— tax-free estimate will appear automatically once HR assigns your active salary structure.</>
                )}
              </div>
            </Alert>
          )}

          {/* Active e-Cards */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader><CardTitle className="text-base font-semibold">My Active Coverages &amp; e-Cards</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {enrollments.length === 0 ? (
                <p className="text-xs text-muted-foreground md:col-span-2">Not enrolled in any corporate benefit plan yet. Choose from open plans below.</p>
              ) : (
                enrollments.map((e) => (
                  <div key={e.id} className="p-4 rounded-xl border border-primary/25 bg-primary/5 space-y-1.5">
                    <div className="flex justify-between items-center"><span className="font-semibold text-sm">{e.benefitPlan?.name}</span><Badge variant="success">{e.ecardNumber}</Badge></div>
                    <p className="text-xs text-muted-foreground">Total Cover: <strong className="text-foreground">INR {(Number(e.baseSumInsured) + Number(e.topUpSumInsured)).toLocaleString("en-IN")}</strong></p>
                    <p className="text-xs text-muted-foreground">Monthly Top-Up Deduction: <strong>INR {Number(e.monthlyPayrollDeduction).toLocaleString("en-IN")}/mo</strong></p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Open Plans */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader><CardTitle className="text-base font-semibold">Available Corporate Benefit Plans</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {availablePlans.length === 0 ? (
                <p className="text-xs text-muted-foreground">No open benefit plans configured by HR.</p>
              ) : (
                availablePlans.map((p) => (
                  <div key={p.id} className="p-4 rounded-xl border border-border/80 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-sm text-foreground">{p.name}</p>
                      <p className="text-xs text-muted-foreground">Base Cover INR {Number(p.baseSumInsured).toLocaleString("en-IN")} • {p.insurerName || "Corporate"}</p>
                    </div>
                    <Button size="xs" variant="primary" onClick={() => setEnrollPlan(p)}>Enroll</Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* My ESOP Grants & Claims */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader><CardTitle className="text-base font-semibold">My ESOP Grants &amp; Vesting</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {esopGrants.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No ESOP grants allocated.</p>
                ) : (
                  esopGrants.map((g) => (
                    <div key={g.id} className="p-3.5 rounded-lg border border-border/80 space-y-1 text-xs">
                      <div className="flex justify-between font-semibold"><span>{g.grantCode}</span><Badge variant="success">{g.vesting?.vestedPct}% Vested</Badge></div>
                      <p className="text-muted-foreground">Vested: <strong>{g.vesting?.vestedOptions}</strong> / {g.totalOptions} options • Est. Gain: <strong className="text-emerald-600">INR {(g.vesting?.vestedGainInr || 0).toLocaleString("en-IN")}</strong></p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader><CardTitle className="text-base font-semibold">My Insurance Claims</CardTitle></CardHeader>
              <CardContent className="space-y-2.5">
                {claims.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No claims filed.</p>
                ) : (
                  claims.map((c) => (
                    <div key={c.id} className="p-3 rounded-lg bg-muted/40 flex items-center justify-between text-xs">
                      <div><p className="font-semibold">{c.claimNumber} — {c.hospitalName}</p><p className="text-muted-foreground">INR {Number(c.claimAmount).toLocaleString("en-IN")}</p></div>
                      <Badge variant={c.status === "settled" ? "success" : "warning"}>{c.status}</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <Dialog open={Boolean(enrollPlan)} onOpenChange={(o) => !o && setEnrollPlan(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Enroll in {enrollPlan?.name}</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <div><label className="text-xs block mb-1">Voluntary Top-Up Cover (INR)</label><input type="number" value={topUpAmount} onChange={(e) => setTopUpAmount(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></div>
            <div className="grid grid-cols-2 gap-2.5">
              <div><label className="text-xs block mb-1">Dependent Name (Optional)</label><input value={depName} onChange={(e) => setDepName(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></div>
              <div><label className="text-xs block mb-1">Relationship</label><select value={depRelation} onChange={(e) => setDepRelation(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"><option value="Spouse">Spouse</option><option value="Child">Child</option><option value="Parent">Parent</option></select></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEnrollPlan(null)}>Cancel</Button>
            <Button variant="primary" disabled={enrollMut.isPending} onClick={() => enrollMut.mutate()}>Confirm Enrollment</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={claimOpen} onOpenChange={setClaimOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Submit Insurance Claim</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <select value={claimEnrollId} onChange={(e) => setClaimEnrollId(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
              {enrollments.map((e) => <option key={e.id} value={e.id}>{e.benefitPlan?.name} ({e.ecardNumber})</option>)}
            </select>
            <input value={hospitalName} onChange={(e) => setHospitalName(e.target.value)} placeholder="Hospital Name" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            <input type="number" value={claimAmount} onChange={(e) => setClaimAmount(e.target.value)} placeholder="Claim Amount (INR)" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClaimOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!hospitalName || !claimAmount || claimMut.isPending} onClick={() => claimMut.mutate()}>Submit Claim</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
