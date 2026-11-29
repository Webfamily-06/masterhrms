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

export default function HrExitIntelligencePage() {
  const queryClient = useQueryClient();
  const [logOpen, setLogOpen] = useState(false);

  // Exit 2.0 form
  const [empId, setEmpId] = useState("");
  const [reqNotice, setReqNotice] = useState("60");
  const [servedNotice, setServedNotice] = useState("30");
  const [monthlyBase, setMonthlyBase] = useState("60000");
  const [waived, setWaived] = useState(false);
  const [reason, setReason] = useState("career_growth");
  const [expRating, setExpRating] = useState("4");
  const [mgrRating, setMgrRating] = useState("4");
  const [rehireElig, setRehireElig] = useState("eligible");
  const [alumniEmail, setAlumniEmail] = useState("");

  const { data: overviewRes, isLoading, error } = useQuery<any>({
    queryKey: ["hr-exit-intelligence"],
    queryFn: async () => {
      const res: any = await api.get("/hr/exit-intelligence/overview");
      return res?.data || res || {};
    },
    retry: false,
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const analytics = overviewRes?.analytics || { totalExits: 0, reasons: [], avgExperienceRating: null, avgManagerRating: null, boomerangEligibleCount: 0, totalBuyoutRecoveredInr: 0 };
  const records: any[] = Array.isArray(overviewRes?.records) ? overviewRes.records : [];
  const employees: any[] = Array.isArray(overviewRes?.employees) ? overviewRes.employees : [];

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["hr-exit-intelligence"] });

  const createMut = useMutation({
    mutationFn: async () =>
      api.post("/hr/exit-intelligence/records", {
        employeeId: empId,
        requiredNoticeDays: Number(reqNotice),
        servedNoticeDays: Number(servedNotice),
        monthlyBaseSalary: Number(monthlyBase),
        employerWaived: waived,
        primaryExitReason: reason,
        overallExperienceRating: Number(expRating),
        managerRating: Number(mgrRating),
        rehireEligibility: rehireElig,
        alumniOptIn: true,
        alumniEmail: alumniEmail || undefined,
      }),
    onSuccess: () => {
      toast.success("Exit 2.0 buyout, interview & alumni record logged.");
      setLogOpen(false);
      setEmpId("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to log exit record."),
  });

  const boomerangMut = useMutation({
    mutationFn: async ({ id, boomerangStatus }: { id: string; boomerangStatus: string }) =>
      api.patch(`/hr/exit-intelligence/records/${id}/boomerang`, { boomerangStatus }),
    onSuccess: () => {
      toast.success("Boomerang alumni pipeline updated.");
      invalidate();
    },
  });

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Exit 2.0 — Notice Buyout, Exit Interviews & Alumni Network"
        description="Calculate notice-period shortfall buyouts, track structured exit interview attrition drivers, govern rehire eligibility, and cultivate boomerang alumni."
        actions={
          !addonLocked && (
            <Button variant="primary" size="sm" onClick={() => setLogOpen(true)}>
              <i className="ph ph-sign-out mr-1.5" />
              Log Exit Interview &amp; Buyout
            </Button>
          )
        }
      />

      {addonLocked ? (
        <Alert variant="warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>Activate the <code>exit-intelligence</code> add-on from the App Marketplace to unlock buyout calculators, exit interviews, and alumni tracking.</span>
            <Link href="/tenant/addon"><Button size="sm" variant="primary">Open Marketplace</Button></Link>
          </div>
        </Alert>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Exit Interviews</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{analytics.totalExits}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Avg Exp: {analytics.avgExperienceRating ?? "—"} / 5</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center"><i className="ph ph-chats-circle text-xl" /></div>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Notice Buyout Pool</p>
                  <p className="text-xl font-bold text-emerald-600 mt-1">INR {Number(analytics.totalBuyoutRecoveredInr || 0).toLocaleString("en-IN")}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Shortfall recovery for F&amp;F</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center"><i className="ph ph-calculator text-xl" /></div>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Boomerang Eligible</p>
                  <p className="text-2xl font-bold text-primary mt-1">{analytics.boomerangEligibleCount}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Rehire-approved alumni</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center"><i className="ph ph-arrows-counter-clockwise text-xl" /></div>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Manager Score</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{analytics.avgManagerRating ?? "—"} / 5</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Departing employee rating</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center"><i className="ph ph-star text-xl" /></div>
              </CardContent>
            </Card>
          </div>

          {analytics.reasons?.length > 0 && (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader><CardTitle className="text-base font-semibold">Attrition Root-Cause Breakdown</CardTitle></CardHeader>
              <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {analytics.reasons.map((r: any) => (
                  <div key={r.reason} className="p-3 rounded-lg bg-muted/40">
                    <p className="text-xs capitalize text-muted-foreground">{String(r.reason).replace(/_/g, " ")}</p>
                    <p className="text-lg font-bold text-foreground">{r.pct}% <span className="text-xs font-normal text-muted-foreground">({r.count})</span></p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Exit Intelligence &amp; Boomerang Alumni Directory</CardTitle>
              <CardDescription className="text-xs">Notice shortfall buyout calculations, rehire status, and alumni outreach.</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <p className="text-xs text-muted-foreground text-center py-6">Loading exit records...</p>
              ) : records.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">No Exit 2.0 records logged yet.</p>
              ) : (
                <div className="overflow-x-auto border border-border/80 rounded-lg">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border/80">
                        <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Alumni / Dept</th>
                        <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Exit Reason &amp; Ratings</th>
                        <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Notice Buyout</th>
                        <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Rehire &amp; Boomerang</th>
                        <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {records.map((r) => (
                        <tr key={r.id} className="border-b border-border/60 hover:bg-muted/40">
                          <td className="p-2.5"><div className="font-semibold">{r.employeeName}</div><div className="text-[10px] text-muted-foreground">{r.employeeCode} • {r.alumniEmail || "—"}</div></td>
                          <td className="p-2.5"><div className="capitalize">{String(r.primaryExitReason).replace(/_/g, " ")}</div><div className="text-[10px] text-muted-foreground">Exp {r.overallExperienceRating}/5 • Mgr {r.managerRating}/5</div></td>
                          <td className="p-2.5 text-right">
                            <div className="font-semibold">INR {Number(r.buyoutAmountInr).toLocaleString("en-IN")}</div>
                            <div className="text-[10px] text-muted-foreground">{r.shortfallDays}d shortfall ({String(r.buyoutDirection).replace(/_/g, " ")})</div>
                          </td>
                          <td className="p-2.5 space-x-1">
                            <Badge variant={r.rehireEligibility === "eligible" ? "success" : r.rehireEligibility === "conditional" ? "warning" : "soft"}>{r.rehireEligibility}</Badge>
                            <Badge variant="info">{r.boomerangStatus}</Badge>
                          </td>
                          <td className="p-2.5 text-right">
                            {r.rehireEligibility === "eligible" && r.boomerangStatus === "alumni" && (
                              <Button size="xs" variant="outline" onClick={() => boomerangMut.mutate({ id: r.id, boomerangStatus: "contacted" })}>Reach Out</Button>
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
        </>
      )}

      <Dialog open={logOpen} onOpenChange={setLogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Log Exit Interview &amp; Notice Buyout</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <select value={empId} onChange={(e) => { setEmpId(e.target.value); const hit = employees.find((x) => x.id === e.target.value); if (hit) { if (hit.salary) setMonthlyBase(String(hit.salary)); if (hit.email) setAlumniEmail(hit.email); } }} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
              <option value="">Select departing employee...</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.employeeCode} — {e.firstName} {e.lastName}</option>)}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <div><label className="text-xs block mb-1">Required Notice (d)</label><input type="number" value={reqNotice} onChange={(e) => setReqNotice(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm" /></div>
              <div><label className="text-xs block mb-1">Served Days</label><input type="number" value={servedNotice} onChange={(e) => setServedNotice(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm" /></div>
              <div><label className="text-xs block mb-1">Monthly Base (INR)</label><input type="number" value={monthlyBase} onChange={(e) => setMonthlyBase(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm" /></div>
            </div>
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={waived} onChange={(e) => setWaived(e.target.checked)} /> Employer waives shortfall buyout</label>
            <div className="grid grid-cols-2 gap-2.5">
              <select value={reason} onChange={(e) => setReason(e.target.value)} className="rounded-lg border border-border bg-background px-3 py-2 text-sm">
                <option value="career_growth">Career Growth</option>
                <option value="compensation">Compensation</option>
                <option value="manager_alignment">Manager Alignment</option>
                <option value="relocation">Relocation</option>
                <option value="work_life_balance">Work-Life Balance</option>
              </select>
              <select value={rehireElig} onChange={(e) => setRehireElig(e.target.value)} className="rounded-lg border border-border bg-background px-3 py-2 text-sm">
                <option value="eligible">Rehire Eligible</option>
                <option value="conditional">Conditional Rehire</option>
                <option value="not_eligible">Not Eligible</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div><label className="text-xs block mb-1">Experience Rating (1-5)</label><input type="number" min="1" max="5" value={expRating} onChange={(e) => setExpRating(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm" /></div>
              <div><label className="text-xs block mb-1">Manager Rating (1-5)</label><input type="number" min="1" max="5" value={mgrRating} onChange={(e) => setMgrRating(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm" /></div>
            </div>
            <input value={alumniEmail} onChange={(e) => setAlumniEmail(e.target.value)} placeholder="Personal Alumni Email" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLogOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!empId || createMut.isPending} onClick={() => createMut.mutate()}>Save Exit Intelligence</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
