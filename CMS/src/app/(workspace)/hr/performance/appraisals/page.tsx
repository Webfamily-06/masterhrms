"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useState, useEffect, lazy, Suspense, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { useRootPrimaryHex } from "@/components/humanizen/hz-ui";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";

const Chart = lazy(() => import("react-apexcharts"));

const NINE_BOX_LAYOUT = [
  { key: "enigma", label: "Enigma", perf: "low", pot: "high", tone: "bg-sky-500/10 border-sky-500/20 text-sky-700" },
  { key: "high_potential", label: "High Potential", perf: "medium", pot: "high", tone: "bg-emerald-500/10 border-emerald-500/20 text-emerald-700" },
  { key: "star", label: "Star / Future Leader", perf: "high", pot: "high", tone: "bg-emerald-600/15 border-emerald-600/30 text-emerald-800" },
  { key: "inconsistent", label: "Inconsistent", perf: "low", pot: "medium", tone: "bg-amber-500/10 border-amber-500/20 text-amber-700" },
  { key: "core_player", label: "Core Player", perf: "medium", pot: "medium", tone: "bg-primary/10 border-primary/20 text-primary" },
  { key: "high_performer", label: "High Performer", perf: "high", pot: "medium", tone: "bg-emerald-500/10 border-emerald-500/20 text-emerald-700" },
  { key: "underperformer", label: "Risk / PIP", perf: "low", pot: "low", tone: "bg-rose-500/10 border-rose-500/20 text-rose-700" },
  { key: "effective_contributor", label: "Effective Contributor", perf: "medium", pot: "low", tone: "bg-muted/60 border-border text-foreground" },
  { key: "trusted_expert", label: "Trusted Expert", perf: "high", pot: "low", tone: "bg-sky-500/10 border-sky-500/20 text-sky-700" },
];

export default function HrAppraisalCyclesPage() {
  const queryClient = useQueryClient();
  const primaryHex = useRootPrimaryHex();
  const [isMounted, setIsMounted] = useState(false);
  const [selectedCycleId, setSelectedCycleId] = useState<string>("");
  const [createOpen, setCreateOpen] = useState(false);
  const [calibrateTarget, setCalibrateTarget] = useState<any>(null);
  const [calRating, setCalRating] = useState("4");
  const [calPotential, setCalPotential] = useState("high");
  const [calReason, setCalReason] = useState("");
  const [lintWarnings, setLintWarnings] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");

  const checkFairnessLint = async (text: string) => {
    setCalReason(text);
    try {
      const res: any = await api.post("/api/v1/figma-suite/performance/lint-text", { text });
      setLintWarnings(res?.warnings || res?.data?.warnings || []);
    } catch {
      setLintWarnings([]);
    }
  };

  // New Cycle form state
  const [cycleName, setCycleName] = useState("");
  const [cycleType, setCycleType] = useState("annual");
  const [financialYear, setFinancialYear] = useState("2026-27");
  const [startDate, setStartDate] = useState("2026-04-01");
  const [endDate, setEndDate] = useState("2027-03-31");

  useEffect(() => setIsMounted(true), []);

  const { data: cyclesRes, isLoading: cyclesLoading, error: cyclesError, refetch: refetchCycles } = useQuery<any>({
    queryKey: ["hr-appraisal-cycles"],
    queryFn: async () => {
      const res: any = await api.get("/hr/appraisals/cycles");
      return res?.data || res || {};
    },
    retry: false,
  });

  const errCode = (cyclesError as any)?.code || (cyclesError as any)?.data?.code;
  const addonLocked = errCode === "ADDON_REQUIRED" || errCode === "ADDON_EXPIRED_READ_ONLY";
  const cycles: any[] = Array.isArray(cyclesRes?.cycles) ? cyclesRes.cycles : [];

  useEffect(() => {
    if (!selectedCycleId && cycles.length > 0) {
      setSelectedCycleId(cycles[0].id);
    }
  }, [cycles, selectedCycleId]);

  const { data: analyticsRes, isLoading: analyticsLoading, error: analyticsError, refetch: refetchAnalytics } = useQuery<any>({
    queryKey: ["hr-appraisal-analytics", selectedCycleId],
    enabled: Boolean(selectedCycleId) && !addonLocked,
    queryFn: async () => {
      const res: any = await api.get(`/hr/appraisals/cycles/${selectedCycleId}/analytics`);
      return res?.data || res || {};
    },
    retry: false,
  });

  const createCycleMutation = useMutation({
    mutationFn: async () => {
      return api.post("/hr/appraisals/cycles", {
        name: cycleName.trim(),
        cycleType,
        financialYear: financialYear.trim() || "2026-27",
        startDate,
        endDate,
      });
    },
    onSuccess: (created: any) => {
      const data = created?.data || created || {};
      toast.success("Enterprise appraisal cycle created.");
      setCreateOpen(false);
      setCycleName("");
      setCycleType("annual");
      setFinancialYear("2026-27");
      setStartDate("2026-04-01");
      setEndDate("2027-03-31");
      if (data?.id) setSelectedCycleId(data.id);
      queryClient.invalidateQueries({ queryKey: ["hr-appraisal-cycles"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to create appraisal cycle."),
  });

  const launchMutation = useMutation({
    mutationFn: async (id: string) => api.post(`/hr/appraisals/cycles/${id}/launch`, {}),
    onSuccess: (res: any, id: string) => {
      const data = res?.data || res || {};
      toast.success(`Cycle launched — ${data?.enrolledCount ?? 0} active employee(s) enrolled.`);
      queryClient.invalidateQueries({ queryKey: ["hr-appraisal-cycles"] });
      queryClient.invalidateQueries({ queryKey: ["hr-appraisal-analytics", id] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to launch cycle."),
  });

  const calibrateMutation = useMutation({
    mutationFn: async () => {
      return api.post(`/hr/appraisals/cycles/${selectedCycleId}/calibrate`, {
        participantId: calibrateTarget.id,
        calibratedRating: Number(calRating),
        potentialRating: calPotential,
        calibrationReason: calReason.trim(),
      });
    },
    onSuccess: () => {
      toast.success("9-Box & rating calibration saved.");
      setCalibrateTarget(null);
      setCalReason("");
      queryClient.invalidateQueries({ queryKey: ["hr-appraisal-analytics", selectedCycleId] });
      queryClient.invalidateQueries({ queryKey: ["hr-appraisal-cycles"] });
    },
    onError: (err: any) => toast.error(err?.message || "Calibration failed."),
  });

  const publishMutation = useMutation({
    mutationFn: async (id: string) => api.post(`/hr/appraisals/cycles/${id}/publish`, {}),
    onSuccess: (res: any, id: string) => {
      const data = res?.data || res || {};
      toast.success(`Published final ratings to ${data?.publishedCount ?? 0} employee(s).`);
      queryClient.invalidateQueries({ queryKey: ["hr-appraisal-cycles"] });
      queryClient.invalidateQueries({ queryKey: ["hr-appraisal-analytics", id] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to publish ratings."),
  });

  const handleCreateCycleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cycleName.trim()) {
      toast.error("Cycle name is required.");
      return;
    }
    if (!financialYear.trim()) {
      toast.error("Financial year is required.");
      return;
    }
    if (!startDate || !endDate || new Date(endDate) <= new Date(startDate)) {
      toast.error("End date must be strictly after start date.");
      return;
    }
    createCycleMutation.mutate();
  };

  const handleCalibrateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const rating = Number(calRating);
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      toast.error("Calibrated rating must be between 1 and 5.");
      return;
    }
    calibrateMutation.mutate();
  };

  const activeCycle = analyticsRes?.cycle || cycles.find((c) => c.id === selectedCycleId) || null;
  const bellCurve: any[] = Array.isArray(analyticsRes?.bellCurve) ? analyticsRes.bellCurve : [];
  const hasRatedParticipants = bellCurve.some((b) => Number(b.actualCount || b.actualPct || 0) > 0);
  const nineBoxBuckets: any[] = Array.isArray(analyticsRes?.nineBox) ? analyticsRes.nineBox : [];
  const participants: any[] = Array.isArray(analyticsRes?.participants) ? analyticsRes.participants : [];

  const nineBoxByKey = useMemo(() => {
    const map = new Map<string, any>();
    for (const b of nineBoxBuckets) map.set(b.cellKey, b);
    return map;
  }, [nineBoxBuckets]);

  const filteredParticipants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return participants;
    return participants.filter(
      (p) =>
        String(p.employeeName || "").toLowerCase().includes(q) ||
        String(p.employeeCode || "").toLowerCase().includes(q) ||
        String(p.departmentName || "").toLowerCase().includes(q)
    );
  }, [participants, searchQuery]);

  const bellCurveOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: { type: "bar", height: 240, toolbar: { show: false }, fontFamily: "inherit" },
      plotOptions: { bar: { columnWidth: "52%", borderRadius: 4 } },
      colors: [primaryHex, "#94a3b8"],
      xaxis: { categories: bellCurve.map((b) => `Rating ${b.rating}`) },
      yaxis: { labels: { formatter: (v: number) => `${v}%` } },
      dataLabels: { enabled: false },
      legend: { position: "top" },
    }),
    [bellCurve, primaryHex]
  );

  const bellCurveSeries = useMemo(
    () => [
      { name: "Actual %", data: bellCurve.map((b) => Number(b.actualPct || 0)) },
      { name: "Target Bell Curve %", data: bellCurve.map((b) => Number(b.targetPct || 0)) },
    ],
    [bellCurve]
  );

  if (addonLocked) {
    return (
      <div className="w-full min-w-0 space-y-6 page-enter">
        <PageHeader
          title="Enterprise Appraisal Cycle Engine"
          description="Multi-stage appraisals (Self, Manager, Skip-Level, 360°), Bell-Curve Calibration & 9-Box Talent Grid."
        />
        <Alert variant="ghost-warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
            <div className="flex items-start gap-3">
              <i className="ph-duotone ph-lock-key text-2xl text-amber-600 shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Add-on Required: Enterprise Appraisal Cycle Engine (<code>appraisal-cycles</code>)
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Activate the <strong>Enterprise Appraisal Cycle Engine</strong> add-on in App Marketplace to run 360° appraisals, bell-curve distribution tracking, and 9-box talent calibration.
                </p>
              </div>
            </div>
            <Link to="/tenant/addon">
              <Button variant="primary" size="sm">Open App Marketplace</Button>
            </Link>
          </div>
        </Alert>
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Enterprise Appraisal Cycles & 9-Box Calibration"
        description="Run weighted Self, 360° Peer, Manager, and Skip-Level appraisals with Bell-Curve target variance and 9-Box talent calibration."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/hr/performance/feedback">
              <Button variant="outline" size="sm" className="gap-1.5">
                <i className="ph ph-chats-circle text-base" />
                <span>Continuous Feedback</span>
              </Button>
            </Link>
            <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)} className="gap-1.5">
              <i className="ph ph-plus text-base" />
              <span>New Appraisal Cycle</span>
            </Button>
          </div>
        }
      />

      {cyclesError && !addonLocked && (
        <Alert variant="ghost-danger">
          <div className="flex items-center justify-between gap-3 w-full">
            <span className="text-xs">{(cyclesError as any)?.message || "Failed to load appraisal cycles."}</span>
            <Button size="xs" variant="outline" onClick={() => refetchCycles()}>Retry</Button>
          </div>
        </Alert>
      )}

      {/* Cycle Selector & Actions Bar */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Select Appraisal Cycle"
              value={selectedCycleId}
              onChange={(e) => setSelectedCycleId(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm min-w-[260px]"
            >
              {cycles.length === 0 ? (
                <option value="">No appraisal cycles created yet</option>
              ) : (
                cycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name} ({c.financialYear})
                  </option>
                ))
              )}
            </select>
            {activeCycle && (
              <Badge variant={activeCycle.status === "published" ? "success" : "info"} className="capitalize">
                {String(activeCycle.status).replace(/_/g, " ")}
              </Badge>
            )}
          </div>

          {activeCycle && (
            <div className="flex flex-wrap items-center gap-2">
              {activeCycle.status === "draft" && (
                <Button
                  size="sm"
                  variant="primary"
                  disabled={launchMutation.isPending}
                  onClick={() => launchMutation.mutate(activeCycle.id)}
                  className="gap-1.5"
                >
                  <i className="ph ph-rocket-launch text-base" />
                  <span>{launchMutation.isPending ? "Launching..." : "Launch & Auto-Enroll Staff"}</span>
                </Button>
              )}
              {activeCycle.status !== "draft" && activeCycle.status !== "published" && (
                <Button
                  size="sm"
                  variant="success"
                  disabled={publishMutation.isPending}
                  onClick={() => publishMutation.mutate(activeCycle.id)}
                  className="gap-1.5"
                >
                  <i className="ph ph-seal-check text-base" />
                  <span>{publishMutation.isPending ? "Publishing..." : "Publish Calibrated Ratings"}</span>
                </Button>
              )}
              <Link to="/hr/payroll/compensation">
                <Button size="sm" variant="outline" className="gap-1.5">
                  <i className="ph ph-currency-inr text-base" />
                  <span>Feed Into Compensation Cycle</span>
                </Button>
              </Link>
            </div>
          )}
        </CardContent>
      </Card>

      {analyticsError && (
        <Alert variant="ghost-danger">
          <div className="flex items-center justify-between gap-3 w-full">
            <span className="text-xs">{(analyticsError as any)?.message || "Failed to load appraisal cycle analytics."}</span>
            <Button size="xs" variant="outline" onClick={() => refetchAnalytics()}>Retry</Button>
          </div>
        </Alert>
      )}

      {cyclesLoading ? (
        <div className="py-10 text-center text-sm text-muted-foreground">Loading appraisal cycles...</div>
      ) : !activeCycle ? (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-10 text-center space-y-3">
            <i className="ph-duotone ph-target text-4xl text-primary" />
            <h3 className="text-base font-semibold text-foreground">Create Your First Enterprise Appraisal Cycle</h3>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Configure review stages (Self, 360° Peer, Manager, Skip-Level), auto-enroll employees, and calibrate ratings on a live 9-Box Talent Grid.
            </p>
            <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
              Create Appraisal Cycle
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Bell Curve + 9-Box Talent Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-5 border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-semibold">Bell-Curve Distribution (Actual vs Target)</CardTitle>
                <CardDescription className="text-xs">
                  Compares calibrated/weighted ratings across {analyticsRes?.totalParticipants || 0} participants against enterprise guidelines.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isMounted && bellCurve.length > 0 && hasRatedParticipants ? (
                  <Suspense fallback={<div className="h-60 flex items-center justify-center text-xs text-muted-foreground">Loading chart...</div>}>
                    <Chart options={bellCurveOptions} series={bellCurveSeries} type="bar" height={240} />
                  </Suspense>
                ) : (
                  <div className="h-60 flex items-center justify-center text-center text-xs text-muted-foreground px-4">
                    Launch cycle and collect or calibrate employee ratings to view bell-curve distribution.
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-7 border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-semibold">Interactive 9-Box Talent Calibration Grid</CardTitle>
                <CardDescription className="text-xs">
                  Vertical axis: Potential (High → Low) • Horizontal axis: Performance Rating (Low → High)
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-3 gap-2.5">
                  {NINE_BOX_LAYOUT.map((cell) => {
                    const bucket = nineBoxByKey.get(cell.key);
                    const count = bucket?.count || 0;
                    return (
                      <div key={cell.key} className={`rounded-lg border p-3 ${cell.tone}`}>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold truncate">{cell.label}</span>
                          <span className="text-sm font-bold tabular-nums">{count}</span>
                        </div>
                        <div className="text-[10px] opacity-80 mt-0.5 capitalize">
                          Perf: {cell.perf} • Pot: {cell.pot}
                        </div>
                        {bucket?.employees?.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {bucket.employees.slice(0, 2).map((e: any) => (
                              <span key={e.participantId} className="text-[10px] px-1.5 py-0.5 rounded bg-background/80 text-foreground truncate max-w-full">
                                {e.employeeName}
                              </span>
                            ))}
                            {bucket.employees.length > 2 && (
                              <span className="text-[10px] opacity-80">+{bucket.employees.length - 2} more</span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Participants Calibration Table */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base font-semibold">Appraisal Participants &amp; Calibration Workbench</CardTitle>
                <CardDescription className="text-xs">
                  Review Self, 360° Peer, Manager, and Skip-Level scores and override calibrated rating or 9-box potential.
                </CardDescription>
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search employee or department..."
                className="h-9 rounded-lg border border-input bg-background px-3 text-sm w-full sm:w-64"
              />
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto border border-border/80 rounded-lg">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border/80">
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Employee</th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Manager / Skip</th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">Self</th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">360°</th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">Mgr</th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">Weighted</th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">Calibrated</th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">9-Box / Stage</th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {analyticsLoading ? (
                      <tr><td colSpan={9} className="p-8 text-center text-muted-foreground">Loading participants...</td></tr>
                    ) : filteredParticipants.length === 0 ? (
                      <tr><td colSpan={9} className="p-8 text-center text-muted-foreground">No participants enrolled yet. Click &quot;Launch &amp; Auto-Enroll Staff&quot; to begin.</td></tr>
                    ) : (
                      filteredParticipants.map((p) => (
                        <tr key={p.id} className="hover:bg-muted/40 transition-colors">
                          <td className="p-3">
                            <div className="font-medium text-foreground">{p.employeeName}</div>
                            <div className="text-xs text-muted-foreground">{p.employeeCode} • {p.departmentName}</div>
                          </td>
                          <td className="p-3 text-xs">
                            <div className="text-foreground">{p.managerName}</div>
                            {p.skipManagerName && <div className="text-muted-foreground">Skip: {p.skipManagerName}</div>}
                          </td>
                          <td className="p-3 text-center tabular-nums">{p.selfScore ?? "—"}</td>
                          <td className="p-3 text-center tabular-nums">
                            {p.peer360Score ?? "—"} <span className="text-[11px] text-muted-foreground">({p.peerFeedbackCount})</span>
                          </td>
                          <td className="p-3 text-center tabular-nums">{p.managerScore ?? "—"}</td>
                          <td className="p-3 text-center font-semibold tabular-nums">{p.computedWeightedScore ?? "—"}</td>
                          <td className="p-3 text-center">
                            <Badge variant={p.calibratedRating ? "success" : "soft"}>{p.calibratedRating ?? "Pending"}</Badge>
                          </td>
                          <td className="p-3 text-xs">
                            <div className="capitalize font-medium">{String(p.nineBoxCell || "unmapped").replace(/_/g, " ")}</div>
                            <div className="text-muted-foreground capitalize">{String(p.stage).replace(/_/g, " ")}</div>
                          </td>
                          <td className="p-3 text-right">
                            {activeCycle.status !== "published" ? (
                              <Button
                                size="xs"
                                variant="outline"
                                onClick={() => {
                                  setCalibrateTarget(p);
                                  setCalRating(String(p.calibratedRating ?? p.computedWeightedScore ?? p.managerScore ?? 3));
                                  setCalPotential(p.potentialRating || "medium");
                                  setCalReason(p.calibrationReason || "");
                                }}
                              >
                                Calibrate
                              </Button>
                            ) : (
                              <Badge variant="soft">Locked</Badge>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {/* Create Cycle Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Enterprise Appraisal Cycle</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateCycleSubmit} className="space-y-4 pt-2">
            <div>
              <label className="text-xs font-semibold block mb-1">Cycle Name *</label>
              <input
                required
                maxLength={140}
                value={cycleName}
                onChange={(e) => setCycleName(e.target.value)}
                placeholder="e.g. FY 2026-27 Annual Performance Review"
                className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1">Cycle Type</label>
                <select value={cycleType} onChange={(e) => setCycleType(e.target.value)} className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm">
                  <option value="annual">Annual</option>
                  <option value="semi_annual">Half-Yearly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="probation">Probation Confirmation</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Financial Year *</label>
                <input required maxLength={20} value={financialYear} onChange={(e) => setFinancialYear(e.target.value)} className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1">Start Date *</label>
                <DatePickerInput required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">End Date *</label>
                <DatePickerInput required value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={!cycleName.trim() || createCycleMutation.isPending}>
                {createCycleMutation.isPending ? "Creating..." : "Create Cycle"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Calibrate Participant Dialog */}
      <Dialog open={Boolean(calibrateTarget)} onOpenChange={(o) => !o && setCalibrateTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Calibrate 9-Box &amp; Final Rating</DialogTitle>
          </DialogHeader>
          {calibrateTarget && (
            <form onSubmit={handleCalibrateSubmit} className="space-y-4 pt-2">
              <div className="rounded-lg bg-muted/40 p-3 text-xs">
                <div className="font-semibold text-foreground">{calibrateTarget.employeeName}</div>
                <div className="text-muted-foreground">
                  Weighted Score: {calibrateTarget.computedWeightedScore ?? "N/A"} • Mgr: {calibrateTarget.managerScore ?? "N/A"} • 360°: {calibrateTarget.peer360Score ?? "N/A"}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold block mb-1">Calibrated Rating (1–5) *</label>
                  <input type="number" step="0.1" min="1" max="5" required value={calRating} onChange={(e) => setCalRating(e.target.value)} className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm" />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Potential (9-Box Axis)</label>
                  <select value={calPotential} onChange={(e) => setCalPotential(e.target.value)} className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm">
                    <option value="high">High Potential</option>
                    <option value="medium">Medium Potential</option>
                    <option value="low">Low Potential</option>
                  </select>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold">Calibration Notes (Fairness Checked)</label>
                  <span className="text-[11px] text-muted-foreground">{calReason.length} / 100+ chars recommended</span>
                </div>
                <textarea rows={3} maxLength={500} value={calReason} onChange={(e) => checkFairnessLint(e.target.value)} placeholder="Specific, evidence-based calibration rationale..." className="w-full rounded-lg border border-input bg-background p-2.5 text-sm" />
                {lintWarnings.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {lintWarnings.map((w, idx) => (
                      <p key={idx} className="text-[11px] text-amber-600 bg-amber-500/10 border border-amber-500/20 rounded px-2 py-1">
                        {w}
                      </p>
                    ))}
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setCalibrateTarget(null)}>Cancel</Button>
                <Button type="submit" variant="primary" disabled={calibrateMutation.isPending}>
                  {calibrateMutation.isPending ? "Saving..." : "Save Calibration"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
