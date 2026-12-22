"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Calendar,
  Grid3X3,
  Layers,
  CheckCircle2,
  ArrowRight,
  Lock,
} from "lucide-react";
import {
  HrHubTabLoader,
  HrSubTabBar,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

export type PerformanceCyclesSubTab =
  | "okr-cycles"
  | "appraisals"
  | "indicators"
  | "indicator-categories"
  | "goal-types";

const OkrCyclesPage = dynamic(() => import("../cycles/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Review Cycles (OKR)..." />,
});
const AppraisalCyclesPage = dynamic(() => import("../appraisals/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Appraisal Cycles & 9-Box..." />,
});
const IndicatorsPage = dynamic(() => import("../indicators/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Competency Indicators..." />,
});
const IndicatorCategoriesPage = dynamic(() => import("../indicator-categories/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Indicator Categories..." />,
});
const GoalTypesPage = dynamic(() => import("../goal-types/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Goal Types..." />,
});

const SUB_TABS: ReadonlyArray<{ id: PerformanceCyclesSubTab; label: string }> = [
  { id: "okr-cycles", label: "Review Cycles (OKR)" },
  { id: "appraisals", label: "Appraisal Cycles & 9-Box" },
  { id: "indicators", label: "Indicators" },
  { id: "indicator-categories", label: "Indicator Categories" },
  { id: "goal-types", label: "Goal Types" },
];

interface UnifiedCycleEntry {
  id: string;
  key: string;
  name: string;
  engine: "okr" | "appraisal";
  status: string;
  periodLabel: string;
  code?: string;
}

function isActiveCycleStatus(status: string): boolean {
  const s = status.toLowerCase();
  return (
    s === "active" ||
    s === "in_progress" ||
    s === "open" ||
    s === "launched" ||
    s === "calibration" ||
    s === "review"
  );
}

function isCompletedCycleStatus(status: string): boolean {
  const s = status.toLowerCase();
  return s === "published" || s === "completed" || s === "closed" || s === "finalized";
}

function formatShortDate(val?: string | null): string {
  if (!val) return "";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export default function UnifiedCyclesTab({
  initialSub = "okr-cycles",
}: {
  initialSub?: PerformanceCyclesSubTab;
}) {
  const [sub, setSub] = useState<PerformanceCyclesSubTab>(initialSub);
  const [engineFilter, setEngineFilter] = useState<"all" | "okr" | "appraisal">("all");
  const [selectedUnifiedKey, setSelectedUnifiedKey] = useState<string>("");

  useEffect(() => {
    setSub(initialSub);
  }, [initialSub]);

  const { data: okrCycles = [], isLoading: loadingOkr } = useQuery<any[]>({
    queryKey: ["hr-performance-cycles"],
    queryFn: async () => {
      try {
        const res = await api.get("/hr/performance/cycles");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const {
    data: appraisalRes,
    isLoading: loadingAppraisals,
    error: appraisalError,
  } = useQuery<any>({
    queryKey: ["hr-appraisal-cycles"],
    queryFn: async () => {
      const res: any = await api.get("/hr/appraisals/cycles");
      return res?.data || res || {};
    },
    retry: false,
  });

  const appraisalErrCode =
    (appraisalError as any)?.code || (appraisalError as any)?.data?.code;
  const appraisalAddonLocked =
    appraisalErrCode === "ADDON_REQUIRED" ||
    appraisalErrCode === "ADDON_EXPIRED_READ_ONLY";

  const appraisalCycles: any[] = useMemo(() => {
    if (appraisalAddonLocked) return [];
    if (Array.isArray(appraisalRes?.cycles)) return appraisalRes.cycles;
    if (Array.isArray(appraisalRes)) return appraisalRes;
    return [];
  }, [appraisalRes, appraisalAddonLocked]);

  const unifiedCycles = useMemo<UnifiedCycleEntry[]>(() => {
    const okrRows: UnifiedCycleEntry[] = okrCycles.map((c: any) => ({
      id: String(c.id),
      key: `okr:${c.id}`,
      name: c.name || c.title || "Review Cycle",
      engine: "okr",
      status: String(c.status || "active"),
      periodLabel:
        c.startDate || c.endDate
          ? `${formatShortDate(c.startDate)} – ${formatShortDate(c.endDate)}`.trim()
          : String(c.frequency || c.periodType || "Quarterly"),
    }));

    const appraisalRows: UnifiedCycleEntry[] = appraisalCycles.map((c: any) => ({
      id: String(c.id),
      key: `appraisal:${c.id}`,
      name: c.name || "Appraisal Cycle",
      code: c.code,
      engine: "appraisal",
      status: String(c.status || "draft"),
      periodLabel:
        c.financialYear ||
        (c.startDate || c.endDate
          ? `${formatShortDate(c.startDate)} – ${formatShortDate(c.endDate)}`
          : String(c.cycleType || "Annual")),
    }));

    return [...okrRows, ...appraisalRows];
  }, [okrCycles, appraisalCycles]);

  const filteredCycles = useMemo(() => {
    if (engineFilter === "all") return unifiedCycles;
    return unifiedCycles.filter((c) => c.engine === engineFilter);
  }, [unifiedCycles, engineFilter]);

  const activeOkrCount = okrCycles.filter((c: any) =>
    isActiveCycleStatus(String(c.status || "active"))
  ).length;
  const activeAppraisalCount = appraisalCycles.filter((c: any) =>
    isActiveCycleStatus(String(c.status || ""))
  ).length;
  const publishedCount = unifiedCycles.filter((c) =>
    isCompletedCycleStatus(c.status)
  ).length;

  const handleSelectCycle = (key: string) => {
    setSelectedUnifiedKey(key);
    if (key.startsWith("appraisal:")) {
      setSub("appraisals");
    } else if (key.startsWith("okr:")) {
      setSub("okr-cycles");
    }
  };

  return (
    <div className="space-y-4">
      {/* M-P2-17: Unified OKR Review Cycles & 9-Box Appraisal Cycles Overview Strip */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-bold text-foreground">
                  Unified Performance &amp; Appraisal Cycles Overview
                </h2>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Track both OKR / Review Cycles and 9-Box Appraisal Cycles from one unified selector.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Unified Cycle Switcher"
                value={selectedUnifiedKey}
                onChange={(e) => handleSelectCycle(e.target.value)}
                className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs min-w-[230px]"
              >
                <option value="">Jump to any cycle ({unifiedCycles.length})...</option>
                {okrCycles.length > 0 && (
                  <optgroup label="OKR / Review Cycles">
                    {okrCycles.map((c: any) => (
                      <option key={`okr:${c.id}`} value={`okr:${c.id}`}>
                        [OKR] {c.name || c.title} ({String(c.status || "active")})
                      </option>
                    ))}
                  </optgroup>
                )}
                {appraisalCycles.length > 0 && (
                  <optgroup label="9-Box Appraisal Cycles">
                    {appraisalCycles.map((c: any) => (
                      <option key={`appraisal:${c.id}`} value={`appraisal:${c.id}`}>
                        [9-Box] {c.code ? `${c.code} — ` : ""}
                        {c.name} ({String(c.status || "draft")})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>

              <div className="inline-flex items-center rounded-lg border border-border/80 bg-muted/40 p-0.5 text-[11px]">
                {(
                  [
                    { id: "all", label: `All (${unifiedCycles.length})` },
                    { id: "okr", label: `OKR (${okrCycles.length})` },
                    { id: "appraisal", label: `9-Box (${appraisalCycles.length})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setEngineFilter(f.id)}
                    className={`rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                      engineFilter === f.id
                        ? "bg-background text-primary shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Unified KPI Summary Tiles */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-lg border border-border/70 bg-muted/25 px-3 py-2.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-medium text-muted-foreground">Total Cycles</p>
                <p className="text-lg font-bold text-foreground tabular-nums">
                  {loadingOkr && loadingAppraisals ? "—" : unifiedCycles.length}
                </p>
              </div>
              <Layers className="h-4 w-4 text-primary/70" />
            </div>

            <div className="rounded-lg border border-border/70 bg-muted/25 px-3 py-2.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-medium text-muted-foreground">OKR / Review Cycles</p>
                <p className="text-lg font-bold text-sky-600 tabular-nums">
                  {loadingOkr ? "—" : `${activeOkrCount} active`}
                </p>
              </div>
              <Calendar className="h-4 w-4 text-sky-600/80" />
            </div>

            <div className="rounded-lg border border-border/70 bg-muted/25 px-3 py-2.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-medium text-muted-foreground">9-Box Appraisal Cycles</p>
                <p className="text-lg font-bold text-purple-600 tabular-nums">
                  {appraisalAddonLocked
                    ? "Add-on"
                    : loadingAppraisals
                      ? "—"
                      : `${activeAppraisalCount} active`}
                </p>
              </div>
              {appraisalAddonLocked ? (
                <Lock className="h-4 w-4 text-amber-600/80" />
              ) : (
                <Grid3X3 className="h-4 w-4 text-purple-600/80" />
              )}
            </div>

            <div className="rounded-lg border border-border/70 bg-muted/25 px-3 py-2.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-medium text-muted-foreground">Published / Completed</p>
                <p className="text-lg font-bold text-emerald-600 tabular-nums">{publishedCount}</p>
              </div>
              <CheckCircle2 className="h-4 w-4 text-emerald-600/80" />
            </div>
          </div>

          {/* Unified Cycle Cards Strip */}
          {filteredCycles.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {filteredCycles.slice(0, 6).map((c) => {
                const isSelected = selectedUnifiedKey === c.key;
                const isOkr = c.engine === "okr";
                return (
                  <div
                    key={c.key}
                    className={`rounded-lg border p-3 flex items-center justify-between gap-2.5 transition-colors ${
                      isSelected
                        ? "border-primary bg-primary/5"
                        : "border-border/70 bg-background/60 hover:border-border"
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={isOkr ? "info" : "purple"}
                          className="text-[10px] px-1.5 py-0"
                        >
                          {isOkr ? "OKR / Review Cycle" : "9-Box Appraisal Cycle"}
                        </Badge>
                        <Badge
                          variant={
                            isCompletedCycleStatus(c.status)
                              ? "success"
                              : isActiveCycleStatus(c.status)
                                ? "info"
                                : "soft"
                          }
                          className="text-[10px] px-1.5 py-0 capitalize"
                        >
                          {c.status.replace(/_/g, " ")}
                        </Badge>
                      </div>
                      <p className="text-xs font-semibold text-foreground truncate">
                        {c.code ? `${c.code} — ` : ""}
                        {c.name}
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate capitalize">
                        {c.periodLabel}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      className="shrink-0 gap-1"
                      onClick={() => handleSelectCycle(c.key)}
                    >
                      <span>Open</span>
                      <ArrowRight className="h-3 w-3" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Engine & Taxonomy Sub-Tabs */}
      <HrSubTabBar items={SUB_TABS} active={sub} onChange={setSub} />

      <div>
        {sub === "okr-cycles" && <OkrCyclesPage />}
        {sub === "appraisals" && <AppraisalCyclesPage />}
        {sub === "indicators" && <IndicatorsPage />}
        {sub === "indicator-categories" && <IndicatorCategoriesPage />}
        {sub === "goal-types" && <GoalTypesPage />}
      </div>
    </div>
  );
}
