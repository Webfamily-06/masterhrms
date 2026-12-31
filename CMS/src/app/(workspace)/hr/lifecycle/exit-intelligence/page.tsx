"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { differenceInCalendarDays } from "date-fns";
import { AlertTriangle, ArrowUpRight, ShieldCheck } from "lucide-react";

export default function HrExitIntelligencePage() {
  const queryClient = useQueryClient();
  const { formatCurrency } = useWorkspaceSettings();
  const [selectedExitId, setSelectedExitId] = useState<string | null>(null);
  const [logOpen, setLogOpen] = useState(false);

  // Interview & Alumni note linked directly to a canonical EmployeeExit (auto-pulls salary & notice days!)
  const [linkedExitId, setLinkedExitId] = useState("");
  const [waived, setWaived] = useState(false);
  const [reason, setReason] = useState("career_growth");
  const [expRating, setExpRating] = useState("4");
  const [mgrRating, setMgrRating] = useState("4");
  const [rehireElig, setRehireElig] = useState("eligible");
  const [alumniEmail, setAlumniEmail] = useState("");

  // Canonical EmployeeExit source of truth (M-P1-19)
  const { data: exitsRaw = [], isLoading: exitsLoading } = useQuery<any[]>({
    queryKey: ["hr-lifecycle-exits", "exit-intelligence"],
    queryFn: async () => {
      const res: any = await api.get("/hr/lifecycle/exits");
      const list = res?.data ?? res;
      return Array.isArray(list) ? list : [];
    },
  });

  // Optional Exit 2.0 interview/alumni metadata (fail-safe if add-on is not enabled)
  const { data: intelligenceRes } = useQuery<any>({
    queryKey: ["hr-exit-intelligence"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/hr/exit-intelligence/overview");
        return res?.data || res || { records: [] };
      } catch {
        return { records: [] };
      }
    },
    retry: false,
  });

  const exits: any[] = Array.isArray(exitsRaw) ? exitsRaw : [];
  const intelligenceRecords: any[] = Array.isArray(intelligenceRes?.records) ? intelligenceRes.records : [];
  const intelByEmployee = useMemo(() => {
    const map = new Map<string, any>();
    for (const r of intelligenceRecords) {
      if (r.employeeId) map.set(r.employeeId, r);
    }
    return map;
  }, [intelligenceRecords]);

  const linkedExit = useMemo(
    () => exits.find((e) => e.id === linkedExitId) || null,
    [exits, linkedExitId]
  );

  // Auto-computed buyout preview from canonical EmployeeExit + EmployeeSalaryAssignment (NO manual salary re-entry!)
  const autoBuyout = useMemo(() => {
    if (!linkedExit) return { reqNotice: 0, servedNotice: 0, shortfall: 0, monthlySalary: 0, amount: 0 };
    const reqNotice = Math.max(0, Number(linkedExit.noticePeriodDays) || 60);
    const resDate = linkedExit.resignationDate ? new Date(linkedExit.resignationDate) : new Date();
    const lwd = linkedExit.lastWorkingDay ? new Date(linkedExit.lastWorkingDay) : new Date();
    const servedNotice = Math.max(0, Math.min(reqNotice, differenceInCalendarDays(lwd, resDate)));
    const shortfall = Math.max(0, reqNotice - servedNotice);
    const monthlySalary = Math.max(0, Number(linkedExit.currentMonthlySalary) || 0);
    const amount = waived ? 0 : Math.round((monthlySalary / 30) * shortfall);
    return { reqNotice, servedNotice, shortfall, monthlySalary, amount };
  }, [linkedExit, waived]);

  const selectedExit = useMemo(
    () => (selectedExitId ? exits.find((e) => e.id === selectedExitId) ?? null : null),
    [exits, selectedExitId]
  );

  const { data: fnfPreview } = useQuery<any>({
    queryKey: ["hr-lifecycle-exit-fnf-preview", selectedExit?.id],
    enabled: Boolean(selectedExit?.id),
    queryFn: async () => {
      const res: any = await api.get(`/hr/lifecycle/exits/${selectedExit.id}/fnf-preview`);
      return res?.data || res || null;
    },
  });

  const createIntelMut = useMutation({
    mutationFn: async () => {
      if (!linkedExit) throw new Error("Select a canonical exit case first.");
      return api.post("/hr/exit-intelligence/records", {
        employeeId: linkedExit.employeeId,
        employeeExitId: linkedExit.id,
        lastWorkingDay: linkedExit.lastWorkingDay || undefined,
        requiredNoticeDays: autoBuyout.reqNotice,
        servedNoticeDays: autoBuyout.servedNotice,
        monthlyBaseSalary: autoBuyout.monthlySalary,
        employerWaived: waived,
        primaryExitReason: reason,
        overallExperienceRating: Math.round(Number(expRating)),
        managerRating: Math.round(Number(mgrRating)),
        rehireEligibility: rehireElig,
        alumniOptIn: true,
        alumniEmail: alumniEmail.trim() || linkedExit.employee?.email || undefined,
      });
    },
    onSuccess: () => {
      toast.success("Exit interview & alumni record linked to canonical EmployeeExit.");
      setLogOpen(false);
      setLinkedExitId("");
      queryClient.invalidateQueries({ queryKey: ["hr-exit-intelligence"] });
      queryClient.invalidateQueries({ queryKey: ["hr-lifecycle-exits"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to log exit intelligence."),
  });

  // Live metrics aggregated across canonical EmployeeExit rows
  const metrics = useMemo(() => {
    const totalExits = exits.length;
    const voluntary = exits.filter((e) => String(e.exitType || "").toLowerCase() === "resignation").length;
    const involuntary = totalExits - voluntary;
    const unreturnedAssets = exits.reduce((s, e) => s + Number(e.unreturnedAssetsCount || 0), 0);
    const fullyCleared = exits.filter((e) => e.clearanceSummary?.isFullyCleared).length;

    const reasonCounts = new Map<string, number>();
    for (const e of exits) {
      const r = String(e.reason || "Unspecified").trim();
      reasonCounts.set(r, (reasonCounts.get(r) || 0) + 1);
    }
    const topReasons = Array.from(reasonCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([label, count]) => ({
        label,
        count,
        pct: totalExits > 0 ? Math.round((count / totalExits) * 100) : 0,
      }));

    return { totalExits, voluntary, involuntary, unreturnedAssets, fullyCleared, topReasons };
  }, [exits]);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Exit Intelligence, Buyout & Alumni Insights"
        description="Powered directly by canonical EmployeeExit & salary records — automatic notice shortfall computation, department clearance visibility, unreturned assets, and 1-click F&F handoff."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Link href="/hr/lifecycle/exits">
              <Button variant="outline" size="sm" className="gap-1.5">
                <ShieldCheck className="size-3.5" /> Exit Hub
              </Button>
            </Link>
            <Link href="/hr/payroll/people?tab=increments-fnf">
              <Button variant="outline" size="sm" className="gap-1.5">
                Launch F&amp;F Settlement <ArrowUpRight className="size-3.5" />
              </Button>
            </Link>
            <Button variant="primary" size="sm" onClick={() => setLogOpen(true)} disabled={exits.length === 0}>
              Log Exit Interview
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground uppercase">Canonical Exit Cases</p>
            <p className="text-2xl font-bold mt-1">{metrics.totalExits}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {metrics.voluntary} voluntary · {metrics.involuntary} involuntary
            </p>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground uppercase">No-Dues Fully Cleared</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">
              {metrics.fullyCleared} / {metrics.totalExits}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">All department clearances signed</p>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground uppercase">Unreturned Assets</p>
            <p className="text-2xl font-bold text-amber-600 mt-1">{metrics.unreturnedAssets}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Active custody items blocking F&amp;F</p>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground uppercase">Interviews &amp; Alumni</p>
            <p className="text-2xl font-bold text-primary mt-1">{intelligenceRecords.length}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Structured exit interviews logged</p>
          </CardContent>
        </Card>
      </div>

      {metrics.topReasons.length > 0 && (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Live Exit Reason Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {metrics.topReasons.map((r) => (
              <div key={r.label} className="p-3 rounded-lg bg-muted/40">
                <p className="text-xs text-muted-foreground truncate" title={r.label}>{r.label}</p>
                <p className="text-lg font-bold text-foreground">
                  {r.pct}% <span className="text-xs font-normal text-muted-foreground">({r.count} exit{r.count === 1 ? "" : "s"})</span>
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Unified Exit Intelligence &amp; Settlement Readiness</CardTitle>
          <CardDescription className="text-xs">
            Auto-hydrated from EmployeeExit, active salary assignments, department clearances, and asset custody.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {exitsLoading ? (
            <p className="text-xs text-muted-foreground text-center py-8">Loading canonical exit cases...</p>
          ) : exits.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-8">No employee exits on record yet.</p>
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-lg">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/80 bg-muted/50">
                    <th className="p-2.5 text-left uppercase text-[11px] text-muted-foreground">Employee &amp; Case</th>
                    <th className="p-2.5 text-left uppercase text-[11px] text-muted-foreground">Notice &amp; Salary Base</th>
                    <th className="p-2.5 text-left uppercase text-[11px] text-muted-foreground">Clearances &amp; Assets</th>
                    <th className="p-2.5 text-left uppercase text-[11px] text-muted-foreground">Interview / Rehire</th>
                    <th className="p-2.5 text-right uppercase text-[11px] text-muted-foreground">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {exits.map((e) => {
                    const intel = intelByEmployee.get(e.employeeId);
                    const summary = e.clearanceSummary || { total: 0, completed: 0, progressPct: 0, byDepartment: [] };
                    const unreturned = Number(e.unreturnedAssetsCount || 0);

                    return (
                      <tr key={e.id} className="border-b border-border/60 hover:bg-muted/40">
                        <td className="p-2.5">
                          <div className="font-semibold text-foreground">
                            {e.employee?.firstName} {e.employee?.lastName}
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            {e.exitCode} · {e.employee?.employeeCode} · {e.employee?.department?.name || "General"}
                          </div>
                        </td>
                        <td className="p-2.5">
                          <div className="font-semibold tabular-nums">
                            {formatCurrency(Number(e.currentMonthlySalary || 0))} / mo
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            Notice {e.noticePeriodDays || 60}d · LWD{" "}
                            {e.lastWorkingDay ? new Date(e.lastWorkingDay).toLocaleDateString() : "—"}
                          </div>
                        </td>
                        <td className="p-2.5 space-y-1">
                          <div className="font-semibold">
                            No-Dues: {summary.completed}/{summary.total} ({summary.progressPct}%)
                          </div>
                          {unreturned > 0 ? (
                            <Badge variant="outline" className="text-[10px] bg-amber-500/10 text-amber-700 border-amber-500/30 gap-1">
                              <AlertTriangle className="size-3" /> {unreturned} unreturned asset(s)
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-700 border-emerald-500/30">
                              Assets clear
                            </Badge>
                          )}
                        </td>
                        <td className="p-2.5">
                          {intel ? (
                            <div className="space-y-0.5">
                              <Badge variant={intel.rehireEligibility === "eligible" ? "success" : "soft"} className="text-[10px]">
                                {intel.rehireEligibility}
                              </Badge>
                              <div className="text-[10px] text-muted-foreground">
                                Exp {intel.overallExperienceRating ?? "—"}/5 · Mgr {intel.managerRating ?? "—"}/5
                              </div>
                            </div>
                          ) : (
                            <span className="text-muted-foreground italic">Not logged</span>
                          )}
                        </td>
                        <td className="p-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button size="xs" variant="outline" onClick={() => setSelectedExitId(e.id)}>
                              F&amp;F Preview
                            </Button>
                            <Link href={`/hr/payroll/people?tab=increments-fnf&employeeId=${encodeURIComponent(e.employeeId || "")}&exitId=${encodeURIComponent(e.id)}`}>
                              <Button size="xs" variant="primary" className="gap-1">
                                Launch F&amp;F <ArrowUpRight className="size-3" />
                              </Button>
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialog: F&F & Statutory Gratuity Preview */}
      <Dialog open={!!selectedExit} onOpenChange={(open) => !open && setSelectedExitId(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              Statutory F&amp;F Preview — {selectedExit?.exitCode}
            </DialogTitle>
          </DialogHeader>
          {fnfPreview ? (
            <div className="space-y-3 text-xs py-2">
              <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-muted/40">
                <div>
                  <span className="text-muted-foreground block">Employee</span>
                  <span className="font-semibold">{fnfPreview.employeeName}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Service Tenure</span>
                  <span className="font-semibold">{fnfPreview.gratuity?.proRataYears ?? 0} yr(s)</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">50% Wage Base</span>
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(Number(fnfPreview.wageCompliance?.computedStatutoryWages || 0))}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Payable Gratuity</span>
                  <span className="font-semibold text-emerald-600 tabular-nums">
                    {formatCurrency(Number(fnfPreview.gratuity?.payableGratuityAmount || 0))}
                  </span>
                </div>
              </div>
              <p className="text-muted-foreground">{fnfPreview.gratuity?.reason}</p>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground py-4">Calculating F&amp;F preview from employee salary record...</p>
          )}
          <DialogFooter>
            <Link href={`/hr/payroll/people?tab=increments-fnf&employeeId=${encodeURIComponent(selectedExit?.employeeId || "")}&exitId=${encodeURIComponent(selectedExit?.id || "")}`}>
              <Button size="sm" variant="primary" className="gap-1">
                Launch F&amp;F Settlement <ArrowUpRight className="size-3.5" />
              </Button>
            </Link>
            <Button size="sm" variant="outline" onClick={() => setSelectedExitId(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Link Exit Interview to Canonical EmployeeExit (zero manual salary re-entry!) */}
      <Dialog open={logOpen} onOpenChange={setLogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Log Exit Interview &amp; Alumni Record</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!linkedExitId) {
                toast.error("Please select an exit case.");
                return;
              }
              createIntelMut.mutate();
            }}
            className="space-y-3 py-2"
          >
            <div>
              <label className="text-xs font-medium block mb-1">Canonical Exit Case *</label>
              <select
                required
                value={linkedExitId}
                onChange={(e) => {
                  setLinkedExitId(e.target.value);
                  const found = exits.find((x) => x.id === e.target.value);
                  if (found?.employee?.email) setAlumniEmail(found.employee.email);
                }}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="">Select active exit case...</option>
                {exits.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.exitCode} — {e.employee?.firstName} {e.employee?.lastName} ({e.employee?.employeeCode})
                  </option>
                ))}
              </select>
            </div>

            {linkedExit && (
              <div className="rounded-lg bg-muted/40 p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Auto-pulled Monthly Salary Base:</span>
                  <span className="font-semibold">{formatCurrency(autoBuyout.monthlySalary)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Notice Required / Served / Shortfall:</span>
                  <span className="font-semibold">
                    {autoBuyout.reqNotice}d / {autoBuyout.servedNotice}d / {autoBuyout.shortfall}d
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Computed Notice Buyout:</span>
                  <span className="font-bold text-primary">{formatCurrency(autoBuyout.amount)}</span>
                </div>
              </div>
            )}

            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={waived} onChange={(e) => setWaived(e.target.checked)} />
              Employer waives notice shortfall buyout
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-medium block mb-1">Primary Exit Reason</label>
                <select value={reason} onChange={(e) => setReason(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
                  <option value="career_growth">Career Growth</option>
                  <option value="compensation">Compensation</option>
                  <option value="manager_alignment">Manager Alignment</option>
                  <option value="relocation">Relocation</option>
                  <option value="work_life_balance">Work-Life Balance</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Rehire Eligibility</label>
                <select value={rehireElig} onChange={(e) => setRehireElig(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
                  <option value="eligible">Rehire Eligible</option>
                  <option value="conditional">Conditional Rehire</option>
                  <option value="ineligible">Not Eligible</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-medium block mb-1">Experience Rating (1–5)</label>
                <input type="number" min={1} max={5} value={expRating} onChange={(e) => setExpRating(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm" />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Manager Rating (1–5)</label>
                <input type="number" min={1} max={5} value={mgrRating} onChange={(e) => setMgrRating(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm" />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium block mb-1">Personal Alumni Email</label>
              <input type="email" value={alumniEmail} onChange={(e) => setAlumniEmail(e.target.value)} placeholder="alumni@personal-email.com" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setLogOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={!linkedExitId || createIntelMut.isPending}>
                {createIntelMut.isPending ? "Saving..." : "Save Exit Interview"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
