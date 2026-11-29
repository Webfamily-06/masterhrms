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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";

type TabId = "plans" | "enrollments" | "claims" | "esop";

const PLAN_TYPE_LABELS: Record<string, string> = {
  gmc_health: "Group Mediclaim (GMC)",
  gpa_accident: "Group Personal Accident (GPA)",
  gtl_term_life: "Group Term Life (GTL)",
  corporate_nps: "Corporate NPS (80CCD(2))",
};

export default function HrBenefitsAdminPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabId>("plans");
  const [planOpen, setPlanOpen] = useState(false);
  const [esopOpen, setEsopOpen] = useState(false);

  // Plan form
  const [planName, setPlanName] = useState("");
  const [planType, setPlanType] = useState("gmc_health");
  const [insurerName, setInsurerName] = useState("Star Health / HDFC ERGO");
  const [policyNumber, setPolicyNumber] = useState("");
  const [baseSum, setBaseSum] = useState("500000");
  const [empContrib, setEmpContrib] = useState("12000");
  const [topUpRate, setTopUpRate] = useState("1.25");

  // ESOP Grant form
  const [esopEmpId, setEsopEmpId] = useState("");
  const [esopOptions, setEsopOptions] = useState("1000");
  const [esopExercise, setEsopExercise] = useState("10");
  const [esopFmv, setEsopFmv] = useState("250");
  const [esopGrantDate, setEsopGrantDate] = useState(new Date().toISOString().split("T")[0]);

  const { data: overviewRes, isLoading, error } = useQuery<any>({
    queryKey: ["hr-benefits-overview"],
    queryFn: async () => {
      const res: any = await api.get("/hr/benefits/overview");
      return res?.data || res || {};
    },
    retry: false,
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const stats = overviewRes?.stats || { activePlans: 0, enrolledEmployees: 0, monthlyPayrollDeductionsInr: 0, openClaims: 0, totalEsopOptions: 0 };
  const plans: any[] = Array.isArray(overviewRes?.plans) ? overviewRes.plans : [];
  const enrollments: any[] = Array.isArray(overviewRes?.enrollments) ? overviewRes.enrollments : [];
  const claims: any[] = Array.isArray(overviewRes?.claims) ? overviewRes.claims : [];
  const esopGrants: any[] = Array.isArray(overviewRes?.esopGrants) ? overviewRes.esopGrants : [];
  const employees: any[] = Array.isArray(overviewRes?.employees) ? overviewRes.employees : [];

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["hr-benefits-overview"] });

  const createPlanMut = useMutation({
    mutationFn: async () =>
      api.post("/hr/benefits/plans", {
        name: planName,
        planType,
        insurerName,
        policyNumber,
        baseSumInsured: Number(baseSum),
        employerContributionAnnual: Number(empContrib),
        employeeTopUpRatePct: Number(topUpRate),
      }),
    onSuccess: () => {
      toast.success("Benefit policy plan created.");
      setPlanOpen(false);
      setPlanName("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to create plan."),
  });

  const createEsopMut = useMutation({
    mutationFn: async () =>
      api.post("/hr/benefits/esop-grants", {
        employeeId: esopEmpId,
        grantDate: esopGrantDate,
        totalOptions: Number(esopOptions),
        exercisePriceInr: Number(esopExercise),
        fairMarketValueInr: Number(esopFmv),
      }),
    onSuccess: () => {
      toast.success("ESOP Grant issued with 4-year / 1-year cliff vesting.");
      setEsopOpen(false);
      setEsopEmpId("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to issue ESOP grant."),
  });

  const reviewClaimMut = useMutation({
    mutationFn: async ({ id, status, approvedAmount }: { id: string; status: string; approvedAmount?: number }) =>
      api.post(`/hr/benefits/claims/${id}/review`, { status, approvedAmount }),
    onSuccess: () => {
      toast.success("Insurance claim status updated.");
      invalidate();
    },
  });

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Benefits Administration (GMC / GPA / GTL, NPS & ESOP)"
        description="Configure corporate insurance plans, monitor employee dependent enrollments & monthly top-up deductions, settle claims, and manage ESOP vesting."
        actions={
          !addonLocked && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setEsopOpen(true)}>
                <i className="ph ph-chart-line-up mr-1.5" />
                Issue ESOP Grant
              </Button>
              <Button variant="primary" size="sm" onClick={() => setPlanOpen(true)}>
                <i className="ph ph-plus mr-1.5" />
                New Benefit Plan
              </Button>
            </div>
          )
        }
      />

      {addonLocked ? (
        <Alert variant="warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>Activate the <code>benefits-admin</code> add-on from the App Marketplace to manage GMC/GPA/GTL, Corporate NPS, and ESOPs.</span>
            <Link href="/tenant/addon"><Button size="sm" variant="primary">Open Marketplace</Button></Link>
          </div>
        </Alert>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Active Policies</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{stats.activePlans}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{stats.enrolledEmployees} enrollment(s)</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center"><i className="ph ph-shield-plus text-xl" /></div>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Top-Up Deductions</p>
                  <p className="text-2xl font-bold text-emerald-600 mt-1">INR {stats.monthlyPayrollDeductionsInr.toLocaleString("en-IN")}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Monthly payroll recovery</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center"><i className="ph ph-currency-inr text-xl" /></div>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Open Claims</p>
                  <p className="text-2xl font-bold text-amber-600 mt-1">{stats.openClaims}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Cashless &amp; reimbursement</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center"><i className="ph ph-first-aid-kit text-xl" /></div>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">ESOP Pool Issued</p>
                  <p className="text-2xl font-bold text-primary mt-1">{stats.totalEsopOptions.toLocaleString("en-IN")}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{esopGrants.length} active grant(s)</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center"><i className="ph ph-chart-line-up text-xl" /></div>
              </CardContent>
            </Card>
          </div>

          <div className="flex flex-wrap gap-2 border-b border-border/80 pb-2">
            {(
              [
                { id: "plans", label: "Benefit Plans", icon: "ph-shield-plus" },
                { id: "enrollments", label: "Enrollments & e-Cards", icon: "ph-identification-badge" },
                { id: "claims", label: "Claims Tracker", icon: "ph-first-aid-kit" },
                { id: "esop", label: "ESOP Grants & Vesting", icon: "ph-chart-line-up" },
              ] as const
            ).map((t) => (
              <Button key={t.id} size="sm" variant={activeTab === t.id ? "primary" : "ghost"} onClick={() => setActiveTab(t.id)}>
                <i className={`ph ${t.icon} mr-1.5`} />{t.label}
              </Button>
            ))}
          </div>

          {isLoading ? (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs"><CardContent className="p-8 text-center text-muted-foreground text-sm">Loading benefits...</CardContent></Card>
          ) : (
            <>
              {activeTab === "plans" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {plans.length === 0 ? (
                    <Card className="md:col-span-2 border border-border/80 rounded-xl bg-card shadow-xs"><CardContent className="p-8 text-center text-muted-foreground text-sm">No benefit policies configured yet.</CardContent></Card>
                  ) : (
                    plans.map((p) => (
                      <Card key={p.id} className="border border-border/80 rounded-xl bg-card shadow-xs">
                        <CardHeader className="pb-2">
                          <div className="flex items-center justify-between gap-2">
                            <CardTitle className="text-base font-semibold">{p.name}</CardTitle>
                            <Badge variant="info">{PLAN_TYPE_LABELS[p.planType] || p.planType}</Badge>
                          </div>
                          <CardDescription className="text-xs">
                            {p.insurerName || "Corporate Plan"} {p.policyNumber ? `• Policy #${p.policyNumber}` : ""}
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="text-xs space-y-1.5 text-muted-foreground">
                          <div className="flex justify-between"><span>Base Sum Insured</span><strong className="text-foreground">INR {Number(p.baseSumInsured).toLocaleString("en-IN")}</strong></div>
                          <div className="flex justify-between"><span>Top-Up Rate</span><strong className="text-foreground">{Number(p.employeeTopUpRatePct)}% p.a.</strong></div>
                          <div className="flex justify-between"><span>Enrolled Staff</span><strong className="text-primary">{p._count?.enrollments || 0}</strong></div>
                        </CardContent>
                      </Card>
                    ))
                  )}
                </div>
              )}

              {activeTab === "enrollments" && (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="p-4">
                    {enrollments.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-6">No employee enrollments yet.</p>
                    ) : (
                      <div className="overflow-x-auto border border-border/80 rounded-lg">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-border/80">
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Employee</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Plan &amp; e-Card</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Total Cover</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Monthly Payroll Deduction</th>
                            </tr>
                          </thead>
                          <tbody>
                            {enrollments.map((e) => (
                              <tr key={e.id} className="border-b border-border/60 hover:bg-muted/40">
                                <td className="p-2.5 font-medium text-foreground">{e.employee?.firstName} {e.employee?.lastName}</td>
                                <td className="p-2.5"><div>{e.benefitPlan?.name}</div><div className="text-[10px] font-mono text-muted-foreground">{e.ecardNumber}</div></td>
                                <td className="p-2.5 text-right font-semibold">INR {(Number(e.baseSumInsured) + Number(e.topUpSumInsured)).toLocaleString("en-IN")}</td>
                                <td className="p-2.5 text-right">INR {Number(e.monthlyPayrollDeduction).toLocaleString("en-IN")}/mo</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {activeTab === "claims" && (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="p-4">
                    {claims.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-6">No insurance claims submitted yet.</p>
                    ) : (
                      <div className="overflow-x-auto border border-border/80 rounded-lg">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-border/80">
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Claim / Employee</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Hospital</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Amount</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Status</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {claims.map((c) => (
                              <tr key={c.id} className="border-b border-border/60 hover:bg-muted/40">
                                <td className="p-2.5"><div className="font-medium">{c.claimNumber}</div><div className="text-[10px] text-muted-foreground">{c.employee?.firstName} {c.employee?.lastName}</div></td>
                                <td className="p-2.5">{c.hospitalName}</td>
                                <td className="p-2.5 text-right font-semibold">INR {Number(c.claimAmount).toLocaleString("en-IN")}</td>
                                <td className="p-2.5"><Badge variant={c.status === "settled" || c.status === "approved" ? "success" : "warning"}>{c.status}</Badge></td>
                                <td className="p-2.5 text-right space-x-1">
                                  {c.status !== "settled" && (
                                    <Button size="xs" variant="success" onClick={() => reviewClaimMut.mutate({ id: c.id, status: "settled", approvedAmount: Number(c.claimAmount) })}>
                                      Settle
                                    </Button>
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
              )}

              {activeTab === "esop" && (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="p-4">
                    {esopGrants.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-6">No ESOP grants issued yet.</p>
                    ) : (
                      <div className="overflow-x-auto border border-border/80 rounded-lg">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-border/80">
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Grant / Employee</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Total Options</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Vested</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Vested Value (Gain)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {esopGrants.map((g) => (
                              <tr key={g.id} className="border-b border-border/60 hover:bg-muted/40">
                                <td className="p-2.5"><div className="font-medium">{g.employee?.firstName} {g.employee?.lastName}</div><div className="text-[10px] font-mono text-muted-foreground">{g.grantCode} • Grant {new Date(g.grantDate).toLocaleDateString("en-IN")}</div></td>
                                <td className="p-2.5 text-right">{Number(g.totalOptions).toLocaleString("en-IN")}</td>
                                <td className="p-2.5 text-right font-semibold text-primary">{g.vesting?.vestedOptions?.toLocaleString("en-IN")} ({g.vesting?.vestedPct}%)</td>
                                <td className="p-2.5 text-right font-semibold text-emerald-600">INR {(g.vesting?.vestedGainInr || 0).toLocaleString("en-IN")}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </>
      )}

      {/* New Plan Modal */}
      <Dialog open={planOpen} onOpenChange={setPlanOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create Corporate Benefit Plan</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <input value={planName} onChange={(e) => setPlanName(e.target.value)} placeholder="Group Health Shield 2026-27" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            <div className="grid grid-cols-2 gap-2.5">
              <select value={planType} onChange={(e) => setPlanType(e.target.value)} className="rounded-lg border border-border bg-background px-3 py-2 text-sm">
                <option value="gmc_health">Group Mediclaim (GMC)</option>
                <option value="gpa_accident">Personal Accident (GPA)</option>
                <option value="gtl_term_life">Group Term Life (GTL)</option>
                <option value="corporate_nps">Corporate NPS</option>
              </select>
              <input value={insurerName} onChange={(e) => setInsurerName(e.target.value)} placeholder="Insurer" className="rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input type="number" value={baseSum} onChange={(e) => setBaseSum(e.target.value)} placeholder="Base Cover" className="rounded-lg border border-border bg-background px-2.5 py-2 text-sm" />
              <input type="number" value={empContrib} onChange={(e) => setEmpContrib(e.target.value)} placeholder="Employer/yr" className="rounded-lg border border-border bg-background px-2.5 py-2 text-sm" />
              <input type="number" step="0.1" value={topUpRate} onChange={(e) => setTopUpRate(e.target.value)} placeholder="TopUp %" className="rounded-lg border border-border bg-background px-2.5 py-2 text-sm" />
            </div>
            <input value={policyNumber} onChange={(e) => setPolicyNumber(e.target.value)} placeholder="Master Policy Number (optional)" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPlanOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!planName.trim() || createPlanMut.isPending} onClick={() => createPlanMut.mutate()}>Create Plan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Issue ESOP Grant Modal */}
      <Dialog open={esopOpen} onOpenChange={setEsopOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Issue Employee ESOP Grant</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <select value={esopEmpId} onChange={(e) => setEsopEmpId(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
              <option value="">Select employee...</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.employeeCode} — {e.firstName} {e.lastName}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2.5">
              <div><label className="text-xs block mb-1">Grant Date</label><input type="date" value={esopGrantDate} onChange={(e) => setEsopGrantDate(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm" /></div>
              <div><label className="text-xs block mb-1">Total Options</label><input type="number" value={esopOptions} onChange={(e) => setEsopOptions(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm" /></div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div><label className="text-xs block mb-1">Exercise Price (INR)</label><input type="number" value={esopExercise} onChange={(e) => setEsopExercise(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm" /></div>
              <div><label className="text-xs block mb-1">Current FMV (INR)</label><input type="number" value={esopFmv} onChange={(e) => setEsopFmv(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm" /></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEsopOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!esopEmpId || createEsopMut.isPending} onClick={() => createEsopMut.mutate()}>Issue Grant</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
