"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { exportToExcel, exportToPdf, type ExportColumn } from "@/lib/export-utils";
import { ExcelIcon, PdfIcon } from "@/components/ui/document-export-icons";
import { TrendingUp, Target, CheckCircle2, Users } from "lucide-react";

interface PerfOverview {
  activeCycles?: number;
  data?: PerfOverview;
}

interface PerfReviewItem {
  employee?: { firstName?: string; lastName?: string } | null;
  employeeName?: string;
  cycle?: { name?: string } | null;
  cycleName?: string;
  reviewer?: { email?: string } | null;
  reviewerName?: string;
  finalRating?: string | number | null;
  overallRating?: string | number | null;
  rating?: string | number | null;
  status?: string;
}

interface PerfGoalItem {
  status?: string;
  progress?: number | string;
}

interface PerfReportRow {
  employee: string;
  cycle: string;
  reviewer: string;
  rating: string;
  status: string;
}

export default function HrPerformanceReportPage() {
  const { data: overview } = useQuery<PerfOverview>({
    queryKey: ["hr-report-perf-overview"],
    queryFn: async () => {
      const res = await api
        .get<PerfOverview>("/hr/performance/overview")
        .catch((): PerfOverview => ({}));
      return res?.data || res || {};
    },
  });

  const { data: reviews = [], isLoading: loadingReviews } = useQuery<PerfReviewItem[]>({
    queryKey: ["hr-report-perf-reviews"],
    queryFn: async () => {
      const res = await api.get<unknown>("/hr/performance/reviews").catch(() => []);
      return unwrapArray<PerfReviewItem>(res);
    },
  });

  const { data: goals = [] } = useQuery<PerfGoalItem[]>({
    queryKey: ["hr-report-perf-goals"],
    queryFn: async () => {
      const res = await api.get<unknown>("/hr/performance/goals").catch(() => []);
      return unwrapArray<PerfGoalItem>(res);
    },
  });

  const stats = useMemo(() => {
    const completedReviews = reviews.filter((r) =>
      ["completed", "submitted", "finalized"].includes(String(r.status || "").toLowerCase())
    ).length;
    const completedGoals = goals.filter((g) => String(g.status || "").toLowerCase() === "completed").length;
    const avgGoalProgress =
      goals.length > 0
        ? Math.round(goals.reduce((sum, g) => sum + Number(g.progress || 0), 0) / goals.length)
        : 0;
    return {
      totalReviews: reviews.length,
      completedReviews,
      reviewRate: reviews.length > 0 ? Math.round((completedReviews / reviews.length) * 100) : 0,
      totalGoals: goals.length,
      completedGoals,
      avgGoalProgress,
    };
  }, [reviews, goals]);

  const exportRows: PerfReportRow[] = useMemo(
    () =>
      reviews.map((r) => ({
        employee: r.employee
          ? `${r.employee.firstName || ""} ${r.employee.lastName || ""}`.trim()
          : r.employeeName || "—",
        cycle: r.cycle?.name || r.cycleName || "—",
        reviewer: r.reviewer?.email || r.reviewerName || "—",
        rating: String(r.finalRating ?? r.overallRating ?? r.rating ?? "—"),
        status: String(r.status || "pending"),
      })),
    [reviews]
  );

  const exportCols: ExportColumn<PerfReportRow>[] = [
    { key: "employee", header: "Employee" },
    { key: "cycle", header: "Cycle" },
    { key: "reviewer", header: "Reviewer" },
    { key: "rating", header: "Rating" },
    { key: "status", header: "Status" },
  ];

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="HR Performance & Appraisal Report"
        description="Live appraisal cycle completion, review ratings distribution, and OKR goal attainment across teams."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={exportRows.length === 0}
              onClick={() =>
                exportToExcel({
                  title: "HR Performance Report",
                  columns: exportCols,
                  data: exportRows,
                  filename: "hr-performance-report",
                })
              }
              className="gap-1.5"
            >
              <ExcelIcon className="size-3.5" />
              Export Excel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={exportRows.length === 0}
              onClick={() =>
                exportToPdf({
                  title: "HR Performance Report",
                  columns: exportCols,
                  data: exportRows,
                  filename: "hr-performance-report",
                })
              }
              className="gap-1.5"
            >
              <PdfIcon className="size-3.5" />
              Export PDF
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Reviews"
          value={String(stats.totalReviews)}
          description={`${stats.completedReviews} completed (${stats.reviewRate}%)`}
          icon={<Users className="h-4 w-4 text-primary" />}
        />
        <StatCard
          title="Active Review Cycles"
          value={String(overview?.activeCycles ?? 0)}
          description="Currently open appraisal cycles"
          icon={<TrendingUp className="h-4 w-4 text-emerald-600" />}
        />
        <StatCard
          title="Employee OKRs & Goals"
          value={String(stats.totalGoals)}
          description={`${stats.completedGoals} marked completed`}
          icon={<Target className="h-4 w-4 text-sky-600" />}
        />
        <StatCard
          title="Average Goal Attainment"
          value={`${stats.avgGoalProgress}%`}
          description="Across tracked goals"
          icon={<CheckCircle2 className="h-4 w-4 text-amber-600" />}
        />
      </div>

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Employee Appraisal &amp; Review Ledger</CardTitle>
          <CardDescription className="text-xs">
            Real-time data fetched directly from HR Performance Management.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loadingReviews ? (
            <div className="py-8 text-center text-xs text-muted-foreground">Loading performance reviews...</div>
          ) : exportRows.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">No performance reviews recorded yet.</div>
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Employee</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Cycle</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Reviewer</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Rating</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {exportRows.map((row, i) => (
                    <tr key={i} className="border-b border-border/60 last:border-0 hover:bg-muted/40 transition-colors text-xs">
                      <td className="p-3 font-medium text-foreground">{row.employee}</td>
                      <td className="p-3 text-muted-foreground">{row.cycle}</td>
                      <td className="p-3 text-muted-foreground">{row.reviewer}</td>
                      <td className="p-3 font-mono font-semibold text-primary">{row.rating}</td>
                      <td className="p-3">
                        <Badge variant={row.status.toLowerCase() === "completed" ? "success" : "soft"}>
                          {row.status}
                        </Badge>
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
  );
}
