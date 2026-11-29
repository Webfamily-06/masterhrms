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

export default function HrWorkforcePlanningPage() {
  const queryClient = useQueryClient();
  const [posOpen, setPosOpen] = useState(false);
  const [reqOpen, setReqOpen] = useState(false);

  // Position form
  const [posTitle, setPosTitle] = useState("");
  const [posDeptId, setPosDeptId] = useState("");
  const [posBranchId, setPosBranchId] = useState("");
  const [posSeats, setPosSeats] = useState("5");
  const [posFilled, setPosFilled] = useState("2");
  const [posBudgetSeat, setPosBudgetSeat] = useState("900000");

  // Requisition form
  const [reqPosId, setReqPosId] = useState("");
  const [reqTitle, setReqTitle] = useState("");
  const [reqType, setReqType] = useState("new_budgeted");
  const [reqOpenings, setReqOpenings] = useState("1");
  const [reqTargetCtc, setReqTargetCtc] = useState("900000");
  const [reqJustification, setReqJustification] = useState("");

  const { data: overviewRes, isLoading, error } = useQuery<any>({
    queryKey: ["hr-workforce-planning"],
    queryFn: async () => {
      const res: any = await api.get("/hr/workforce-planning/overview");
      return res?.data || res || {};
    },
    retry: false,
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const stats = overviewRes?.stats || { totalPositions: 0, totalSanctioned: 0, totalFilled: 0, openVacancies: 0, totalBudgetInr: 0, pendingRequisitions: 0, jobsCreatedFromReq: 0 };
  const positions: any[] = Array.isArray(overviewRes?.positions) ? overviewRes.positions : [];
  const requisitions: any[] = Array.isArray(overviewRes?.requisitions) ? overviewRes.requisitions : [];
  const departments: any[] = Array.isArray(overviewRes?.departments) ? overviewRes.departments : [];
  const branches: any[] = Array.isArray(overviewRes?.branches) ? overviewRes.branches : [];

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["hr-workforce-planning"] });

  const createPosMut = useMutation({
    mutationFn: async () =>
      api.post("/hr/workforce-planning/positions", {
        title: posTitle,
        departmentId: posDeptId || undefined,
        branchId: posBranchId || undefined,
        sanctionedHeadcount: Number(posSeats),
        filledHeadcount: Number(posFilled),
        budgetedAnnualCtcPerSeat: Number(posBudgetSeat),
      }),
    onSuccess: () => {
      toast.success("Sanctioned position created with headcount budget.");
      setPosOpen(false);
      setPosTitle("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to create position."),
  });

  const createReqMut = useMutation({
    mutationFn: async () =>
      api.post("/hr/workforce-planning/requisitions", {
        positionId: reqPosId || undefined,
        roleTitle: reqTitle,
        requisitionType: reqType,
        openingsCount: Number(reqOpenings),
        targetAnnualCtc: Number(reqTargetCtc),
        justification: reqJustification,
      }),
    onSuccess: () => {
      toast.success("Manpower requisition submitted for approval.");
      setReqOpen(false);
      setReqTitle("");
      setReqJustification("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to raise requisition."),
  });

  const approveReqMut = useMutation({
    mutationFn: async ({ id, decision, autoCreateJob }: { id: string; decision: string; autoCreateJob?: boolean }) =>
      api.post(`/hr/workforce-planning/requisitions/${id}/approve`, { decision, autoCreateJob }),
    onSuccess: (res: any) => {
      const data = res?.data || res || {};
      toast.success(data.message || "Requisition updated.");
      invalidate();
    },
  });

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Workforce Planning & Position Management"
        description="Govern sanctioned headcount budgets per department and branch, approve manpower requisitions, and auto-create live ATS Job Postings."
        actions={
          !addonLocked && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setReqOpen(true)}>
                <i className="ph ph-file-plus mr-1.5" />
                Raise Requisition
              </Button>
              <Button variant="primary" size="sm" onClick={() => setPosOpen(true)}>
                <i className="ph ph-plus mr-1.5" />
                Add Sanctioned Position
              </Button>
            </div>
          )
        }
      />

      {addonLocked ? (
        <Alert variant="warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>Activate the <code>workforce-planning</code> add-on from the App Marketplace to govern headcount budgets and manpower requisitions.</span>
            <Link href="/tenant/addon"><Button size="sm" variant="primary">Open Marketplace</Button></Link>
          </div>
        </Alert>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Sanctioned vs Filled</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{stats.totalFilled} / {stats.totalSanctioned}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{stats.openVacancies} open seat(s)</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center"><i className="ph ph-users-four text-xl" /></div>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">FY Headcount Budget</p>
                  <p className="text-xl font-bold text-emerald-600 mt-1">INR {(stats.totalBudgetInr / 100000).toFixed(1)}L</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{stats.totalPositions} position lines</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center"><i className="ph ph-coins text-xl" /></div>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Pending Approvals</p>
                  <p className="text-2xl font-bold text-amber-600 mt-1">{stats.pendingRequisitions}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Manpower requisitions</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center"><i className="ph ph-clipboard-text text-xl" /></div>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Auto-Posted ATS Jobs</p>
                  <p className="text-2xl font-bold text-primary mt-1">{stats.jobsCreatedFromReq}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Synced to /hr/recruitment/job-postings</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center"><i className="ph ph-briefcase text-xl" /></div>
              </CardContent>
            </Card>
          </div>

          {isLoading ? (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs"><CardContent className="p-8 text-center text-muted-foreground text-sm">Loading workforce plan...</CardContent></Card>
          ) : (
            <div className="space-y-6">
              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardHeader><CardTitle className="text-base font-semibold">Sanctioned Position Master &amp; Vacancy Tracker</CardTitle></CardHeader>
                <CardContent>
                  {positions.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-6">Add sanctioned positions to govern headcount &amp; CTC budgets.</p>
                  ) : (
                    <div className="overflow-x-auto border border-border/80 rounded-lg">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-border/80">
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Position</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Dept / Branch</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Filled / Sanctioned</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Budget / Seat</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Total Pool</th>
                          </tr>
                        </thead>
                        <tbody>
                          {positions.map((p) => (
                            <tr key={p.id} className="border-b border-border/60 hover:bg-muted/40">
                              <td className="p-2.5"><div className="font-semibold text-foreground">{p.title}</div><div className="text-[10px] font-mono text-muted-foreground">{p.positionCode} • FY {p.fiscalYear}</div></td>
                              <td className="p-2.5 text-muted-foreground">{p.department?.name || "All"} • {p.branch?.name || "HQ"}</td>
                              <td className="p-2.5 text-right"><Badge variant={p.filledHeadcount < p.sanctionedHeadcount ? "info" : "success"}>{p.filledHeadcount} / {p.sanctionedHeadcount}</Badge></td>
                              <td className="p-2.5 text-right">INR {Number(p.budgetedAnnualCtcPerSeat).toLocaleString("en-IN")}</td>
                              <td className="p-2.5 text-right font-semibold">INR {Number(p.totalBudgetAmount).toLocaleString("en-IN")}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardHeader>
                  <CardTitle className="text-base font-semibold">Manpower Requisitions</CardTitle>
                  <CardDescription className="text-xs">Approving a requisition automatically publishes an approved Job Posting in Recruitment ATS.</CardDescription>
                </CardHeader>
                <CardContent>
                  {requisitions.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-6">No manpower requisitions raised yet.</p>
                  ) : (
                    <div className="overflow-x-auto border border-border/80 rounded-lg">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-border/80">
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Requisition</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Type</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Openings &amp; CTC</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Status</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {requisitions.map((r) => (
                            <tr key={r.id} className="border-b border-border/60 hover:bg-muted/40">
                              <td className="p-2.5"><div className="font-semibold">{r.roleTitle}</div><div className="text-[10px] font-mono text-muted-foreground">{r.requisitionCode}</div></td>
                              <td className="p-2.5"><Badge variant={r.requisitionType === "unbudgeted_exception" ? "warning" : "soft"}>{String(r.requisitionType).replace(/_/g, " ")}</Badge></td>
                              <td className="p-2.5 text-right">{r.openingsCount} seat(s) • INR {Number(r.targetAnnualCtc).toLocaleString("en-IN")}</td>
                              <td className="p-2.5"><Badge variant={r.status === "job_posted" || r.status === "approved" ? "success" : r.status === "rejected" ? "warning" : "info"}>{String(r.status).replace(/_/g, " ")}</Badge></td>
                              <td className="p-2.5 text-right space-x-1">
                                {r.status === "pending_approval" && (
                                  <>
                                    <Button size="xs" variant="success" onClick={() => approveReqMut.mutate({ id: r.id, decision: "approved", autoCreateJob: true })}>Approve &amp; Post Job</Button>
                                    <Button size="xs" variant="ghost" onClick={() => approveReqMut.mutate({ id: r.id, decision: "rejected" })}>Reject</Button>
                                  </>
                                )}
                                {r.linkedJobPostingId && (
                                  <Link href="/hr/recruitment/job-postings"><Button size="xs" variant="outline">View in ATS</Button></Link>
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
          )}
        </>
      )}

      <Dialog open={posOpen} onOpenChange={setPosOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Sanctioned Position</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <input value={posTitle} onChange={(e) => setPosTitle(e.target.value)} placeholder="CNC Shift Supervisor" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            <div className="grid grid-cols-2 gap-2.5">
              <select value={posDeptId} onChange={(e) => setPosDeptId(e.target.value)} className="rounded-lg border border-border bg-background px-3 py-2 text-sm"><option value="">Department...</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
              <select value={posBranchId} onChange={(e) => setPosBranchId(e.target.value)} className="rounded-lg border border-border bg-background px-3 py-2 text-sm"><option value="">Branch...</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div><label className="text-xs block mb-1">Sanctioned</label><input type="number" value={posSeats} onChange={(e) => setPosSeats(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm" /></div>
              <div><label className="text-xs block mb-1">Filled</label><input type="number" value={posFilled} onChange={(e) => setPosFilled(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm" /></div>
              <div><label className="text-xs block mb-1">CTC / Seat</label><input type="number" value={posBudgetSeat} onChange={(e) => setPosBudgetSeat(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm" /></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPosOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!posTitle.trim() || createPosMut.isPending} onClick={() => createPosMut.mutate()}>Save Position</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={reqOpen} onOpenChange={setReqOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Raise Manpower Requisition</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <select value={reqPosId} onChange={(e) => { setReqPosId(e.target.value); const p = positions.find((x) => x.id === e.target.value); if (p) { setReqTitle(p.title); setReqTargetCtc(String(p.budgetedAnnualCtcPerSeat)); } }} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
              <option value="">Link to Sanctioned Position (Optional)</option>
              {positions.map((p) => <option key={p.id} value={p.id}>{p.positionCode} — {p.title}</option>)}
            </select>
            <input value={reqTitle} onChange={(e) => setReqTitle(e.target.value)} placeholder="Role Title" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            <div className="grid grid-cols-3 gap-2">
              <select value={reqType} onChange={(e) => setReqType(e.target.value)} className="rounded-lg border border-border bg-background px-2 py-2 text-xs">
                <option value="new_budgeted">New Budgeted</option>
                <option value="replacement">Replacement</option>
              </select>
              <input type="number" value={reqOpenings} onChange={(e) => setReqOpenings(e.target.value)} placeholder="Openings" className="rounded-lg border border-border bg-background px-2.5 py-2 text-sm" />
              <input type="number" value={reqTargetCtc} onChange={(e) => setReqTargetCtc(e.target.value)} placeholder="Target CTC" className="rounded-lg border border-border bg-background px-2.5 py-2 text-sm" />
            </div>
            <textarea rows={2} value={reqJustification} onChange={(e) => setReqJustification(e.target.value)} placeholder="Business justification..." className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReqOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!reqTitle.trim() || createReqMut.isPending} onClick={() => createReqMut.mutate()}>Submit Requisition</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
