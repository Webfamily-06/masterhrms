"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useState, useEffect, useMemo, Suspense } from "react";
import dynamic from "next/dynamic";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  HZ_COLORS,
  HzSectionCard,
  HzStatusPill,
  useRootPrimaryHex,
} from "@/components/humanizen/hz-ui";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Rocket,
} from "lucide-react";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

/**
 * HumaniZen 12.5 — Performance Calibration Bell-Curve Panel
 */
export function HzCalibrationPanel({ reviews }: { reviews: any[] }) {
  const [isMounted, setIsMounted] = useState(false);
  const [selectedBand, setSelectedBand] = useState<number | "all">("all");
  const primaryHex = useRootPrimaryHex();

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const buckets = useMemo(() => {
    const counts = [0, 0, 0, 0, 0]; // 1..5
    for (const r of reviews) {
      const score = Math.round(Number(r.finalRating ?? r.overallRating ?? r.rating ?? 0));
      if (score >= 1 && score <= 5) counts[score - 1]++;
    }
    const total = counts.reduce((a, b) => a + b, 0);
    const actualPct = counts.map((c) => (total > 0 ? Math.round((c / total) * 100) : 0));
    const targetPct = [5, 15, 55, 20, 5];
    return { counts, actualPct, targetPct, total };
  }, [reviews]);

  const chartOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: {
        height: 260,
        type: "bar",
        background: "transparent",
        toolbar: { show: false },
        fontFamily: "inherit",
      },
      colors: [primaryHex, "#CBD5E1"],
      plotOptions: { bar: { borderRadius: 6, columnWidth: "52%" } },
      dataLabels: { enabled: false },
      xaxis: {
        categories: ["1 · Needs Imp.", "2 · Developing", "3 · Meets Exp.", "4 · Exceeds", "5 · Exceptional"],
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: { style: { colors: HZ_COLORS.slate500, fontSize: "11px" } },
      },
      yaxis: {
        max: 100,
        labels: {
          style: { colors: HZ_COLORS.slate500, fontSize: "11px" },
          formatter: (v: number) => `${v}%`,
        },
      },
      grid: { borderColor: "rgba(148,163,184,0.18)", strokeDashArray: 4 },
      legend: { position: "top", horizontalAlign: "right", fontSize: "12px" },
    }),
    [primaryHex]
  );

  const chartSeries = useMemo(
    () => [
      { name: "Actual Distribution (%)", data: buckets.actualPct },
      { name: "Target Bell Curve (%)", data: buckets.targetPct },
    ],
    [buckets.actualPct, buckets.targetPct]
  );

  const filteredReviews = useMemo(() => {
    if (selectedBand === "all") return reviews;
    return reviews.filter(
      (r) => Math.round(Number(r.finalRating ?? r.overallRating ?? r.rating ?? 0)) === selectedBand
    );
  }, [reviews, selectedBand]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <HzSectionCard
          className="lg:col-span-7"
          title="5-Point Calibration Distribution"
          description="Compare actual organization appraisal ratings against recommended bell-curve guidelines"
          badge={<HzStatusPill label={`${buckets.total} Rated`} tone="brand" showDot={false} />}
        >
          {isMounted && (
            <Suspense fallback={<div className="h-[260px] animate-pulse rounded-lg bg-muted/40" />}>
              <Chart options={chartOptions} series={chartSeries} type="bar" height={260} width="100%" />
            </Suspense>
          )}
        </HzSectionCard>

        <HzSectionCard
          className="lg:col-span-5"
          title="Calibration Band Breakdown"
          description="Click any rating band to filter employee evaluations"
        >
          <div className="space-y-2.5 text-xs">
            {[
              { band: 5, label: "5 · Exceptional", target: 5 },
              { band: 4, label: "4 · Exceeds Expectations", target: 20 },
              { band: 3, label: "3 · Meets Expectations", target: 55 },
              { band: 2, label: "2 · Developing", target: 15 },
              { band: 1, label: "1 · Needs Improvement", target: 5 },
            ].map((row) => {
              const count = buckets.counts[row.band - 1];
              const pct = buckets.actualPct[row.band - 1];
              const active = selectedBand === row.band;
              return (
                <button
                  key={row.band}
                  type="button"
                  onClick={() => setSelectedBand(active ? "all" : row.band)}
                  className={`w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? "border-primary bg-primary/10 dark:bg-primary/15"
                      : "border-border/70 bg-muted/20 hover:bg-muted/50"
                  }`}
                >
                  <div>
                    <p className="font-semibold text-foreground">{row.label}</p>
                    <p className="text-[10px] text-muted-foreground">Target guideline: {row.target}%</p>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-foreground">{pct}%</span>
                    <span className="text-muted-foreground ml-1.5">({count})</span>
                  </div>
                </button>
              );
            })}
          </div>
        </HzSectionCard>
      </div>

      {selectedBand !== "all" && (
        <HzSectionCard
          title={`Employees in Rating Band ${selectedBand}`}
          actions={
            <Button variant="ghost" size="xs" onClick={() => setSelectedBand("all")} className="text-xs">
              Show All
            </Button>
          }
        >
          {filteredReviews.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">No evaluations in this rating band yet.</p>
          ) : (
            <div className="divide-y divide-border/60 text-xs">
              {filteredReviews.slice(0, 10).map((r: any) => (
                <div key={r.id} className="flex items-center justify-between py-2.5">
                  <span className="font-semibold text-foreground">
                    {r.employeeName || `${r.employee?.firstName || ""} ${r.employee?.lastName || ""}`.trim() || "Employee"}
                  </span>
                  <HzStatusPill label={`Rating ${r.finalRating ?? r.overallRating ?? r.rating}`} tone="brand" showDot={false} />
                </div>
              ))}
            </div>
          )}
        </HzSectionCard>
      )}
    </div>
  );
}

/**
 * HumaniZen 12.6 – 12.10 — 5-Step Guided New Appraisal Cycle Wizard
 */
export function HzNewCycleWizardDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [name, setName] = useState("");
  const [cycleType, setCycleType] = useState("quarterly");
  const [description, setDescription] = useState("");
  const [participantScope, setParticipantScope] = useState("all_active");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 3);
    return d.toISOString().slice(0, 10);
  });
  const [selfWeight, setSelfWeight] = useState("30");
  const [managerWeight, setManagerWeight] = useState("70");

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!name.trim()) throw new Error("Cycle name is required.");
      return api.post("/hr/performance/cycles", {
        name: name.trim(),
        frequency: cycleType,
        description: description.trim() || `${cycleType} appraisal cycle (${participantScope})`,
        startDate,
        endDate,
        status: "active",
      });
    },
    onSuccess: () => {
      toast.success(`Appraisal cycle "${name.trim()}" launched!`);
      queryClient.invalidateQueries({ queryKey: ["hr-performance-hub-cycles"] });
      queryClient.invalidateQueries({ queryKey: ["hr-performance-overview"] });
      setStep(5);
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to launch cycle"),
  });

  const handleClose = (nextOpen: boolean) => {
    onOpenChange(nextOpen);
    if (!nextOpen) {
      setTimeout(() => {
        setStep(1);
        setName("");
        setDescription("");
      }, 200);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-lg rounded-2xl">
        <DialogHeader>
          <DialogTitle>
            {step === 5 ? "Cycle Launched" : `New Appraisal Cycle — Step ${step} of 4`}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {step === 1
              ? "Define cycle name, frequency, and evaluation purpose."
              : step === 2
                ? "Choose which employee groups participate in this cycle."
                : step === 3
                  ? "Configure start/end timeline and self vs manager weighting."
                  : step === 4
                    ? "Review your configuration and confirm launch."
                    : "Your appraisal cycle is now live and visible across HR & Employee portals."}
          </DialogDescription>
        </DialogHeader>

        {step <= 4 && (
          <div className="grid grid-cols-4 gap-1.5 py-1">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className={`h-1.5 rounded-full ${n <= step ? "bg-primary" : "bg-muted"}`} />
            ))}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Cycle Name *</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Q4 2026 Performance Review"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Cycle Frequency</Label>
              <Select value={cycleType} onValueChange={setCycleType}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="quarterly">Quarterly</SelectItem>
                  <SelectItem value="half_yearly">Half-Yearly</SelectItem>
                  <SelectItem value="annual">Annual</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Description</Label>
              <Textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Goals & competency evaluation guidelines..."
                className="text-xs"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3 py-1 text-xs">
            <Label className="text-xs font-semibold">Participant Scope</Label>
            {[
              { id: "all_active", title: "All Active Employees", desc: "Include every confirmed full-time and part-time staff member." },
              { id: "confirmed_only", title: "Confirmed Staff Only (Exclude Probation)", desc: "Skip employees currently in 90-day probation." },
              { id: "managers_leads", title: "Leadership & People Managers", desc: "Targeted 360° leadership calibration cycle." },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setParticipantScope(opt.id)}
                className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                  participantScope === opt.id
                    ? "border-primary bg-primary/10 dark:bg-primary/15"
                    : "border-border/80 hover:bg-muted/40"
                }`}
              >
                <p className="font-semibold text-foreground">{opt.title}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">{opt.desc}</p>
              </button>
            ))}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3 py-1">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Start Date</Label>
                <DatePickerInput value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">End Date</Label>
                <DatePickerInput value={endDate} onChange={(e) => setEndDate(e.target.value)} className="h-9 text-xs" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Self-Review Weight (%)</Label>
                <Input type="number" min="0" max="100" value={selfWeight} onChange={(e) => setSelfWeight(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Manager Review Weight (%)</Label>
                <Input type="number" min="0" max="100" value={managerWeight} onChange={(e) => setManagerWeight(e.target.value)} className="h-9 text-xs" />
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="rounded-xl border border-border/80 bg-muted/25 p-4 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Cycle Name</span>
              <span className="font-semibold text-foreground">{name || "Untitled Cycle"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Frequency</span>
              <span className="font-semibold text-foreground capitalize">{cycleType.replace("_", " ")}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Participants</span>
              <span className="font-semibold text-foreground capitalize">{participantScope.replace("_", " ")}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Schedule</span>
              <span className="font-semibold text-foreground">{startDate} → {endDate}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Weighting</span>
              <span className="font-semibold text-foreground">Self {selfWeight}% / Manager {managerWeight}%</span>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="rounded-xl border border-emerald-500/30 bg-[#ECFDF5] dark:bg-emerald-500/10 p-6 text-center space-y-2">
            <CheckCircle2 className="size-10 text-emerald-600 mx-auto" />
            <p className="text-sm font-bold text-foreground">{name} is Live!</p>
            <p className="text-xs text-muted-foreground">
              Self-assessments and manager reviews can now be tracked from the Performance hub.
            </p>
          </div>
        )}

        <DialogFooter className="pt-2">
          {step > 1 && step < 5 && (
            <Button variant="outline" size="sm" onClick={() => setStep((s) => (s - 1) as any)}>
              <ArrowLeft className="size-3.5 mr-1" /> Back
            </Button>
          )}
          {step < 4 && (
            <Button
              size="sm"
              disabled={step === 1 && !name.trim()}
              onClick={() => setStep((s) => (s + 1) as any)}
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              Next <ArrowRight className="size-3.5 ml-1" />
            </Button>
          )}
          {step === 4 && (
            <Button
              size="sm"
              disabled={createMutation.isPending}
              onClick={() => createMutation.mutate()}
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              {createMutation.isPending ? <Loader2 className="size-3.5 mr-1.5 animate-spin" /> : <Rocket className="size-3.5 mr-1.5" />}
              Confirm &amp; Launch Cycle
            </Button>
          )}
          {step === 5 && (
            <Button size="sm" onClick={() => handleClose(false)} className="bg-primary hover:bg-primary/90 text-primary-foreground">
              Done
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
