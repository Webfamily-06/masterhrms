"use client";

import { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/system-states";
import { PdfIcon } from "@/components/ui/document-export-icons";
import {
  ExplainabilityStrip,
  HatchedBar,
  PayRunStageBar,
  PaydeskCardHeader,
  PaydeskKpiTile,
  PaydeskStatusDot,
  type HatchedBarTone,
} from "@/components/payroll-ui";
import { toast } from "sonner";

interface PayrollRunSummary {
  id: string;
  title?: string | null;
  periodMonth: number;
  periodYear: number;
  employeeCount?: number;
  displayStatus?: string;
  status?: string;
}

interface DeliveryRecipient {
  payslipId: string;
  employeeId: string;
  employeeCode?: string | null;
  employeeName: string;
  email?: string | null;
  channel: string;
  status: string;
  emailSentAt?: string | null;
  openedAt?: string | null;
  downloadedAt?: string | null;
  downloadCount?: number;
  bounceReason?: string | null;
}

interface DeliveryInsightsResponse {
  run: { id: string; periodMonth: number; periodYear: number } | null;
  summary: {
    total: number;
    sent: number;
    opened: number;
    downloaded: number;
    bounced: number;
    openRatePct: number;
    downloadRatePct: number;
  };
  channels: Array<{ channel: string; count: number }>;
  recipients: DeliveryRecipient[];
}

const FULL_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const BUCKETS_24H = [
  { key: "30m", label: "30m", minutes: 30 },
  { key: "1h", label: "1h", minutes: 60 },
  { key: "2h", label: "2h", minutes: 120 },
  { key: "4h", label: "4h", minutes: 240 },
  { key: "8h", label: "8h", minutes: 480 },
  { key: "12h", label: "12h", minutes: 720 },
  { key: "24h", label: "24h", minutes: 1440 },
] as const;

const CANONICAL_CHANNELS: Array<{
  key: "whatsapp" | "email" | "app_push";
  label: string;
  icon: string;
  tone: HatchedBarTone;
}> = [
  { key: "whatsapp", label: "WhatsApp", icon: "ph ph-whatsapp-logo", tone: "success" },
  { key: "email", label: "Email", icon: "ph ph-envelope-simple", tone: "primary" },
  { key: "app_push", label: "App push", icon: "ph ph-device-mobile", tone: "amber" },
];

function computeOpenMinutes(r: DeliveryRecipient): number | null {
  if (!r.openedAt) return null;
  const openedMs = new Date(r.openedAt).getTime();
  if (Number.isNaN(openedMs)) return null;
  if (!r.emailSentAt) return 15;
  const sentMs = new Date(r.emailSentAt).getTime();
  if (Number.isNaN(sentMs)) return 15;
  return Math.max(1, (openedMs - sentMs) / 60000);
}

function medianOf(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function formatDurationMinutes(mins: number | null): string {
  if (mins === null || !Number.isFinite(mins)) return "—";
  if (mins < 60) return `${Math.max(1, Math.round(mins))}m`;
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function formatTimestampShort(iso?: string | null): string {
  if (!iso) return "Not dispatched";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString("en-IN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function normalizeChannelKey(raw?: string | null): "whatsapp" | "email" | "app_push" {
  const c = String(raw || "email").toLowerCase();
  if (c.includes("whatsapp") || c === "wa") return "whatsapp";
  if (c.includes("push") || c.includes("app")) return "app_push";
  return "email";
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(2);
    d += ` C ${cx} ${p0.y.toFixed(2)}, ${cx} ${p1.y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  }
  return d;
}

export default function HrPayrollPayslipInsightsPage() {
  const queryClient = useQueryClient();
  const chartGradId = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  const [selectedRunId, setSelectedRunId] = useState<string>("");
  const [hoveredBucketIdx, setHoveredBucketIdx] = useState<number | null>(null);
  const [unopenedSearch, setUnopenedSearch] = useState("");
  const [remindingId, setRemindingId] = useState<string | null>(null);
  const [remindedIds, setRemindedIds] = useState<Set<string>>(new Set());
  const [remindingAll, setRemindingAll] = useState(false);

  const runsQuery = useQuery<PayrollRunSummary[]>({
    queryKey: ["paydesk-insights-runs-list"],
    queryFn: async () => {
      try {
        const res = await api.get("/api/v1/hr/payroll/runs");
        const payload = res?.data ?? res ?? {};
        const list = Array.isArray(payload?.runs) ? payload.runs : Array.isArray(payload) ? payload : [];
        return [...list].sort((a: PayrollRunSummary, b: PayrollRunSummary) => {
          if (b.periodYear !== a.periodYear) return b.periodYear - a.periodYear;
          return b.periodMonth - a.periodMonth;
        });
      } catch {
        return [];
      }
    },
    refetchOnWindowFocus: false,
  });

  const runs = runsQuery.data ?? [];

  useEffect(() => {
    if (!selectedRunId && runs.length > 0) {
      const preferred = runs.find((r) => Number(r.employeeCount || 0) > 0) || runs[0];
      if (preferred?.id) setSelectedRunId(preferred.id);
    }
  }, [runs, selectedRunId]);

  const employeesQuery = useQuery<Map<string, string>>({
    queryKey: ["paydesk-insights-employee-depts"],
    queryFn: async () => {
      const map = new Map<string, string>();
      try {
        const res = await api.get("/employees", { params: { limit: 500 } });
        const raw = res?.employees ?? res?.data?.employees ?? res?.data ?? res;
        if (Array.isArray(raw)) {
          for (const emp of raw) {
            if (!emp?.id) continue;
            const deptName =
              typeof emp.department === "string"
                ? emp.department
                : emp.department?.name || emp.departmentName || "General";
            map.set(emp.id, deptName);
          }
        }
      } catch {
        // Non-blocking fallback
      }
      return map;
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const insightsQuery = useQuery<DeliveryInsightsResponse>({
    queryKey: ["paydesk-delivery-insights", selectedRunId],
    enabled: Boolean(selectedRunId),
    queryFn: async () => {
      const res = await paydeskApi.getDeliveryInsights(selectedRunId);
      const data = (res || {}) as Partial<DeliveryInsightsResponse>;
      return {
        run: data.run ?? null,
        summary: data.summary ?? {
          total: 0,
          sent: 0,
          opened: 0,
          downloaded: 0,
          bounced: 0,
          openRatePct: 0,
          downloadRatePct: 0,
        },
        channels: Array.isArray(data.channels) ? data.channels : [],
        recipients: Array.isArray(data.recipients) ? data.recipients : [],
      };
    },
  });

  const activeRun = useMemo(
    () => runs.find((r) => r.id === selectedRunId) || null,
    [runs, selectedRunId],
  );

  const activeRunLabel = useMemo(() => {
    const m = insightsQuery.data?.run?.periodMonth ?? activeRun?.periodMonth;
    const y = insightsQuery.data?.run?.periodYear ?? activeRun?.periodYear;
    if (m && y) return `${FULL_MONTHS[Math.max(0, Math.min(11, m - 1))]} ${y}`;
    return activeRun?.title || "Latest Payroll Run";
  }, [insightsQuery.data?.run, activeRun]);

  const summary = insightsQuery.data?.summary ?? {
    total: 0,
    sent: 0,
    opened: 0,
    downloaded: 0,
    bounced: 0,
    openRatePct: 0,
    downloadRatePct: 0,
  };
  const recipients = insightsQuery.data?.recipients ?? [];
  const deptMap = employeesQuery.data ?? new Map<string, string>();

  const deliveredCount = Math.max(0, summary.sent - summary.bounced);
  const deliveryRatePct = summary.total > 0 ? Math.round((deliveredCount / summary.total) * 100) : 0;

  const overallMedianOpenMinutes = useMemo(() => {
    const mins = recipients
      .map(computeOpenMinutes)
      .filter((v): v is number => v !== null);
    return medianOf(mins);
  }, [recipients]);

  const totalDownloadHits = useMemo(
    () => recipients.reduce((acc, r) => acc + Number(r.downloadCount || (r.downloadedAt ? 1 : 0)), 0),
    [recipients],
  );

  // Cumulative 24-hour open curve points
  const curveData = useMemo(() => {
    const denom = Math.max(1, deliveredCount || summary.total);
    const openDurations = recipients
      .map(computeOpenMinutes)
      .filter((v): v is number => v !== null);

    return BUCKETS_24H.map((bucket) => {
      const cumulativeOpened = openDurations.filter((m) => m <= bucket.minutes).length;
      const pct = summary.total > 0 ? Math.min(100, Math.round((cumulativeOpened / denom) * 100)) : 0;
      return {
        ...bucket,
        count: cumulativeOpened,
        pct,
      };
    });
  }, [recipients, deliveredCount, summary.total]);

  // Channel Breakdown (WhatsApp, Email, App push)
  const channelStats = useMemo(() => {
    const logCounts = new Map<string, number>();
    for (const entry of insightsQuery.data?.channels ?? []) {
      const k = normalizeChannelKey(entry.channel);
      logCounts.set(k, (logCounts.get(k) || 0) + Number(entry.count || 0));
    }

    return CANONICAL_CHANNELS.map((meta) => {
      const rows = recipients.filter((r) => normalizeChannelKey(r.channel) === meta.key);
      const sent = rows.filter(
        (r) =>
          Boolean(r.emailSentAt) ||
          ["sent", "delivered", "opened", "downloaded"].includes(String(r.status || "").toLowerCase()),
      ).length;
      const opened = rows.filter(
        (r) =>
          Boolean(r.openedAt) ||
          ["opened", "downloaded"].includes(String(r.status || "").toLowerCase()),
      ).length;
      const openMins = rows
        .map(computeOpenMinutes)
        .filter((v): v is number => v !== null);
      const effectiveSent = Math.max(sent, rows.length);
      const openPct = effectiveSent > 0 ? Math.round((opened / effectiveSent) * 100) : 0;

      return {
        ...meta,
        sent: effectiveSent,
        opened,
        openPct,
        medianMinutes: medianOf(openMins),
        eventsCount: logCounts.get(meta.key) || 0,
      };
    });
  }, [recipients, insightsQuery.data?.channels]);

  // Open Rate by Department
  const departmentStats = useMemo(() => {
    const groups = new Map<string, { total: number; opened: number }>();
    for (const r of recipients) {
      const dept = deptMap.get(r.employeeId) || "Operations";
      const cur = groups.get(dept) || { total: 0, opened: 0 };
      cur.total += 1;
      const isOpened =
        Boolean(r.openedAt) ||
        ["opened", "downloaded"].includes(String(r.status || "").toLowerCase());
      if (isOpened) cur.opened += 1;
      groups.set(dept, cur);
    }

    return Array.from(groups.entries())
      .map(([department, counts]) => {
        const pct = counts.total > 0 ? Math.round((counts.opened / counts.total) * 100) : 0;
        const tone: HatchedBarTone = pct >= 80 ? "success" : pct >= 50 ? "primary" : "amber";
        return {
          department,
          total: counts.total,
          opened: counts.opened,
          pct,
          tone,
        };
      })
      .sort((a, b) => b.pct - a.pct || b.total - a.total);
  }, [recipients, deptMap]);

  // Not Opened Yet list
  const unopenedRecipients = useMemo(() => {
    const list = recipients.filter((r) => {
      const st = String(r.status || "").toLowerCase();
      return !r.openedAt && st !== "opened" && st !== "downloaded";
    });
    const q = unopenedSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (r) =>
        r.employeeName.toLowerCase().includes(q) ||
        (r.employeeCode || "").toLowerCase().includes(q) ||
        (r.email || "").toLowerCase().includes(q),
    );
  }, [recipients, unopenedSearch]);

  const remindOneMutation = useMutation({
    mutationFn: async (payslipId: string) => {
      setRemindingId(payslipId);
      return paydeskApi.remindPayslip(payslipId);
    },
    onSuccess: (res: any, payslipId) => {
      const status = String(res?.payslip?.deliveryStatus || res?.log?.status || "sent").toLowerCase();
      if (status === "bounced") {
        toast.warning("Reminder bounced — recipient email is missing");
      } else {
        setRemindedIds((prev) => {
          const next = new Set(prev);
          next.add(payslipId);
          return next;
        });
        toast.success("Payslip reminder dispatched");
      }
      queryClient.invalidateQueries({ queryKey: ["paydesk-delivery-insights", selectedRunId] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to send reminder");
    },
    onSettled: () => {
      setRemindingId(null);
    },
  });

  const handleRemindAll = async () => {
    if (unopenedRecipients.length === 0 || remindingAll) return;
    setRemindingAll(true);
    let sent = 0;
    let bounced = 0;
    try {
      for (const recipient of unopenedRecipients) {
        try {
          const res: any = await paydeskApi.remindPayslip(recipient.payslipId);
          const st = String(res?.payslip?.deliveryStatus || res?.log?.status || "sent").toLowerCase();
          if (st === "bounced") bounced += 1;
          else {
            sent += 1;
            setRemindedIds((prev) => {
              const next = new Set(prev);
              next.add(recipient.payslipId);
              return next;
            });
          }
        } catch {
          bounced += 1;
        }
      }
      queryClient.invalidateQueries({ queryKey: ["paydesk-delivery-insights", selectedRunId] });
      toast.success(
        bounced > 0
          ? `Reminded ${sent} employee(s) (${bounced} could not be delivered)`
          : `Sent reminders to all ${sent} unopened employee(s)`,
      );
    } finally {
      setRemindingAll(false);
    }
  };

  // SVG Chart geometry
  const svgWidth = 720;
  const svgHeight = 230;
  const padLeft = 42;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 34;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const svgPoints = useMemo(() => {
    return curveData.map((d, idx) => {
      const x = padLeft + (plotW * idx) / Math.max(1, curveData.length - 1);
      const y = padTop + plotH * (1 - d.pct / 100);
      return { ...d, x, y };
    });
  }, [curveData, plotW, plotH]);

  const linePath = useMemo(() => buildSmoothPath(svgPoints), [svgPoints]);
  const areaPath = useMemo(() => {
    if (svgPoints.length === 0) return "";
    const last = svgPoints[svgPoints.length - 1];
    const first = svgPoints[0];
    const baseline = (padTop + plotH).toFixed(2);
    return `${linePath} L ${last.x.toFixed(2)} ${baseline} L ${first.x.toFixed(2)} ${baseline} Z`;
  }, [linePath, svgPoints, plotH]);

  const activePoint =
    hoveredBucketIdx !== null && svgPoints[hoveredBucketIdx]
      ? svgPoints[hoveredBucketIdx]
      : svgPoints[svgPoints.length - 1] || null;

  const isLoading = runsQuery.isLoading || insightsQuery.isLoading;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* Page Header */}
      <PageHeader
        title="Payslip Delivery Insights"
        description="Monitor multi-channel reach, 24-hour cumulative open velocity, department engagement, and one-click reminders."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedRunId}
              onChange={(e) => {
                setSelectedRunId(e.target.value);
                setRemindedIds(new Set());
              }}
              aria-label="Select payroll run"
              className="h-9 min-w-[210px] rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground"
            >
              {runs.length === 0 ? (
                <option value="">No payroll runs found</option>
              ) : (
                runs.map((run) => {
                  const mName = FULL_MONTHS[Math.max(0, Math.min(11, (run.periodMonth || 1) - 1))];
                  return (
                    <option key={run.id} value={run.id}>
                      {run.title || `${mName} ${run.periodYear}`} ({run.employeeCount ?? 0} slips)
                    </option>
                  );
                })
              )}
            </select>

            <Button asChild variant="outline" size="sm" className="h-9 gap-1.5">
              <Link href="/hr/payroll/payslips">
                <i aria-hidden="true" className="ph ph-receipt text-sm" />
                <span>Payslips</span>
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="h-9 gap-1.5">
              <Link href="/hr/payroll/payslips/template">
                <i aria-hidden="true" className="ph ph-paint-brush-broad text-sm text-primary" />
                <span>Template</span>
              </Link>
            </Button>
          </div>
        }
      />

      {/* Stage Bar */}
      <PayRunStageBar
        activeStage="payslips"
        periodLabel={activeRunLabel}
        statusText={
          summary.total > 0
            ? `${summary.openRatePct.toFixed(0)}% opened · ${unopenedRecipients.length} pending`
            : "Select a payroll run to inspect telemetry"
        }
      />

      {/* Top 4 KPI Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <PaydeskKpiTile
          label="Delivered"
          value={`${deliveredCount}/${summary.total}`}
          delta={`${deliveryRatePct}%`}
          deltaTone={summary.bounced > 0 ? "warning" : "success"}
          benchmark={
            summary.bounced > 0
              ? `${summary.bounced} bounced · verify employee contact`
              : `${summary.sent} dispatched across channels`
          }
          icon="ph ph-paper-plane-tilt"
          progress={{ percent: deliveryRatePct, tone: "primary", height: "sm" }}
          isLoading={isLoading}
        />
        <PaydeskKpiTile
          label="Opened"
          value={`${Math.round(summary.openRatePct)}%`}
          delta={`${summary.opened} of ${summary.total}`}
          deltaTone={summary.openRatePct >= 75 ? "success" : summary.openRatePct >= 40 ? "info" : "warning"}
          benchmark={`${unopenedRecipients.length} not opened yet`}
          icon="ph ph-envelope-open"
          progress={{ percent: summary.openRatePct, tone: "success", height: "sm" }}
          isLoading={isLoading}
        />
        <PaydeskKpiTile
          label="Median Time to Open"
          value={formatDurationMinutes(overallMedianOpenMinutes)}
          delta={overallMedianOpenMinutes !== null && overallMedianOpenMinutes <= 120 ? "Fast" : "Baseline"}
          deltaTone={overallMedianOpenMinutes !== null && overallMedianOpenMinutes <= 120 ? "success" : "neutral"}
          benchmark="Elapsed from dispatch to first open"
          icon="ph ph-timer"
          isLoading={isLoading}
        />
        <PaydeskKpiTile
          label="PDF Downloads"
          value={summary.downloaded}
          delta={`${Math.round(summary.downloadRatePct)}%`}
          deltaTone="info"
          benchmark={`${totalDownloadHits} total PDF download events`}
          icon={<PdfIcon className="size-3.5" />}
          progress={{ percent: summary.downloadRatePct, tone: "amber", height: "sm" }}
          isLoading={isLoading}
        />
      </div>

      {/* Bounce Alert Strip if any bounces */}
      {summary.bounced > 0 && (
        <ExplainabilityStrip
          tone="warning"
          title={`${summary.bounced} payslip delivery bounce${summary.bounced === 1 ? "" : "s"} detected`}
          description="Employees with missing or invalid email addresses cannot receive automated payslips. Update contact info in People Directory or trigger a WhatsApp resend."
          action={{
            label: "Open Exception Queue",
            href: "/hr/payroll/payslips",
            variant: "outline",
          }}
        />
      )}

      {/* Opens in the First 24 Hours — Cumulative Curve SVG Chart */}
      <Card className="border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
        <PaydeskCardHeader
          title="Opens in the First 24 Hours"
          subtitle="Cumulative open velocity measured at 30m, 1h, 2h, 4h, 8h, 12h, and 24h after dispatch."
          icon="ph ph-chart-line-up"
          badge={
            activePoint
              ? {
                  label: `${activePoint.label}: ${activePoint.pct}% (${activePoint.count} opened)`,
                  variant: "soft",
                }
              : undefined
          }
        />
        <CardContent className="p-4 sm:p-5">
          {!selectedRunId || (!isLoading && summary.total === 0) ? (
            <EmptyState
              compact
              illustration="charts"
              title="No delivery telemetry for this run yet"
              description="Dispatch payslips via Email or WhatsApp from the Payslips workspace to begin tracking 24-hour open velocity."
            />
          ) : (
            <div className="space-y-4">
              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                  role="img"
                  aria-label="Cumulative payslip opens over the first 24 hours"
                  className="w-full h-auto min-w-[520px] select-none"
                >
                  <title>Opens in the First 24 Hours</title>
                  <desc>
                    Cumulative percentage of employees opening payslips at 30m, 1h, 2h, 4h, 8h, 12h, and 24h.
                  </desc>
                  <defs>
                    <linearGradient id={`area-${chartGradId}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Gridlines */}
                  {[0, 25, 50, 75, 100].map((tick) => {
                    const y = padTop + plotH * (1 - tick / 100);
                    return (
                      <g key={tick}>
                        <line
                          x1={padLeft}
                          y1={y}
                          x2={svgWidth - padRight}
                          y2={y}
                          stroke="currentColor"
                          strokeOpacity={tick === 0 ? 0.2 : 0.1}
                          strokeDasharray={tick === 0 ? undefined : "4 4"}
                        />
                        <text
                          x={padLeft - 8}
                          y={y + 4}
                          textAnchor="end"
                          className="fill-muted-foreground text-[10px] tabular-nums"
                        >
                          {tick}%
                        </text>
                      </g>
                    );
                  })}

                  {/* Gradient Fill & Cumulative Curve */}
                  {areaPath && <path d={areaPath} fill={`url(#area-${chartGradId})`} />}
                  {linePath && (
                    <path
                      d={linePath}
                      fill="none"
                      stroke="var(--primary)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}

                  {/* Vertical Checkpoint Columns & Markers */}
                  {svgPoints.map((pt, idx) => {
                    const isHovered = hoveredBucketIdx === idx;
                    return (
                      <g
                        key={pt.key}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredBucketIdx(idx)}
                        onMouseLeave={() => setHoveredBucketIdx(null)}
                      >
                        {isHovered && (
                          <line
                            x1={pt.x}
                            y1={padTop}
                            x2={pt.x}
                            y2={padTop + plotH}
                            stroke="var(--primary)"
                            strokeOpacity="0.35"
                            strokeDasharray="3 3"
                          />
                        )}
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isHovered ? 6 : 4.5}
                          fill="var(--background)"
                          stroke="var(--primary)"
                          strokeWidth={isHovered ? 3 : 2.25}
                        />
                        <text
                          x={pt.x}
                          y={Math.max(padTop + 10, pt.y - 11)}
                          textAnchor="middle"
                          className={`text-[10px] font-semibold tabular-nums ${
                            isHovered ? "fill-primary" : "fill-foreground"
                          }`}
                        >
                          {pt.pct}%
                        </text>
                        <text
                          x={pt.x}
                          y={svgHeight - 10}
                          textAnchor="middle"
                          className={`text-[11px] font-medium ${
                            isHovered ? "fill-primary font-semibold" : "fill-muted-foreground"
                          }`}
                        >
                          {pt.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Interactive Checkpoint Summary Pills */}
              <div className="grid grid-cols-7 gap-1.5 pt-2 border-t border-border/60">
                {curveData.map((pt, idx) => (
                  <button
                    key={pt.key}
                    type="button"
                    onMouseEnter={() => setHoveredBucketIdx(idx)}
                    onFocus={() => setHoveredBucketIdx(idx)}
                    onMouseLeave={() => setHoveredBucketIdx(null)}
                    onBlur={() => setHoveredBucketIdx(null)}
                    className={`rounded-lg border px-2 py-1.5 text-center transition-colors cursor-pointer ${
                      hoveredBucketIdx === idx
                        ? "border-primary/40 bg-primary/10 text-primary"
                        : "border-border/60 bg-muted/20 text-foreground hover:bg-muted/40"
                    }`}
                  >
                    <div className="text-[10px] font-medium text-muted-foreground">{pt.label}</div>
                    <div className="text-xs font-bold tabular-nums">{pt.pct}%</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2-Column Bottom Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: By Channel + Open Rate by Department */}
        <div className="lg:col-span-7 space-y-6">
          {/* By Channel Card */}
          <Card className="border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <PaydeskCardHeader
              title="By Channel"
              subtitle="Sent count, open conversion, and median time-to-open across dispatch channels."
              icon="ph ph-broadcast"
            />
            <CardContent className="p-4 sm:p-5 space-y-4">
              {channelStats.map((ch) => (
                <div
                  key={ch.key}
                  className="rounded-xl border border-border/75 bg-muted/20 p-3.5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex size-8 items-center justify-center rounded-lg bg-background border border-border/80 text-foreground">
                        <i aria-hidden="true" className={`${ch.icon} text-base`} />
                      </span>
                      <div>
                        <div className="text-xs font-semibold text-foreground">{ch.label}</div>
                        <div className="text-[11px] text-muted-foreground tabular-nums">
                          {ch.sent} sent · {ch.opened} opened
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[11px] tabular-nums">
                        Median {formatDurationMinutes(ch.medianMinutes)}
                      </Badge>
                      <span className="text-xs font-bold tabular-nums text-foreground min-w-[36px] text-right">
                        {ch.openPct}%
                      </span>
                    </div>
                  </div>
                  <HatchedBar
                    percent={ch.openPct}
                    tone={ch.tone}
                    height="sm"
                    ariaLabel={`${ch.label} open rate`}
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Open Rate by Department Card */}
          <Card className="border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <PaydeskCardHeader
              title="Open Rate by Department"
              subtitle="Identify departments lagging behind on opening their monthly payslips."
              icon="ph ph-users-three"
              badge={{ label: `${departmentStats.length} dept${departmentStats.length === 1 ? "" : "s"}`, variant: "soft" }}
            />
            <CardContent className="p-4 sm:p-5">
              {departmentStats.length === 0 ? (
                <EmptyState
                  compact
                  illustration="departments"
                  title="No department breakdown yet"
                  description="Department open rates populate automatically once payslips exist for the selected run."
                />
              ) : (
                <div className="space-y-4">
                  {departmentStats.map((dept) => (
                    <HatchedBar
                      key={dept.department}
                      label={dept.department}
                      valueText={`${dept.opened}/${dept.total} (${dept.pct}%)`}
                      percent={dept.pct}
                      tone={dept.tone}
                      height="sm"
                      ariaLabel={`${dept.department} open rate`}
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Not Opened Yet Queue */}
        <div className="lg:col-span-5">
          <Card className="border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <PaydeskCardHeader
              title="Not Opened Yet"
              subtitle="Trigger targeted reminders for employees who have not viewed their stub."
              icon="ph ph-bell-ringing"
              badge={{
                label: `${unopenedRecipients.length} pending`,
                variant: unopenedRecipients.length > 0 ? "warning" : "success",
              }}
              action={
                unopenedRecipients.length > 0 ? (
                  <Button
                    type="button"
                    size="xs"
                    variant="primary"
                    disabled={remindingAll}
                    onClick={handleRemindAll}
                    className="gap-1.5"
                  >
                    <i
                      aria-hidden="true"
                      className={
                        remindingAll
                          ? "ph ph-spinner-gap animate-spin text-xs"
                          : "ph ph-paper-plane-tilt text-xs"
                      }
                    />
                    <span>{remindingAll ? "Reminding..." : "Remind All"}</span>
                  </Button>
                ) : undefined
              }
            />

            {recipients.length > 0 && unopenedRecipients.length > 3 && (
              <div className="px-4 py-2.5 border-b border-border/60 bg-muted/20">
                <div className="relative">
                  <i
                    aria-hidden="true"
                    className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs"
                  />
                  <Input
                    value={unopenedSearch}
                    onChange={(e) => setUnopenedSearch(e.target.value)}
                    placeholder="Filter unopened employees..."
                    className="h-8 pl-8 text-xs"
                  />
                </div>
              </div>
            )}

            <div className="divide-y divide-border/60 max-h-[560px] overflow-y-auto">
              {isLoading ? (
                <div className="py-12 text-center text-xs text-muted-foreground">
                  <i aria-hidden="true" className="ph ph-spinner-gap animate-spin text-lg mr-2 align-middle" />
                  Loading delivery status...
                </div>
              ) : summary.total === 0 ? (
                <div className="p-4">
                  <EmptyState
                    compact
                    illustration="receipts"
                    title="No recipients in this run"
                    description="Choose a payroll run with generated payslips above."
                  />
                </div>
              ) : unopenedRecipients.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    compact
                    illustration="alerts"
                    title={
                      unopenedSearch.trim()
                        ? "No matching unopened recipients"
                        : "100% of employees opened their payslip"
                    }
                    description={
                      unopenedSearch.trim()
                        ? "Try clearing your search query."
                        : "Every recipient in this payroll run has already opened their payslip."
                    }
                  />
                </div>
              ) : (
                unopenedRecipients.map((r) => {
                  const isBounced = String(r.status || "").toLowerCase() === "bounced" || Boolean(r.bounceReason);
                  const isReminded = remindedIds.has(r.payslipId);
                  const dept = deptMap.get(r.employeeId);
                  const initials = r.employeeName
                    .split(" ")
                    .map((s) => s[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase();

                  return (
                    <div
                      key={r.payslipId}
                      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/35 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="size-8 shrink-0 rounded-full bg-primary/10 text-primary border border-primary/20 flex items-center justify-center text-[11px] font-semibold">
                          {initials || "E"}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-foreground truncate">
                              {r.employeeName || "Employee"}
                            </span>
                            {r.employeeCode && (
                              <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                                {r.employeeCode}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-muted-foreground">
                            <PaydeskStatusDot
                              status={isBounced ? "missing" : "warning"}
                              label={isBounced ? "Bounced" : r.emailSentAt ? "Unopened" : "Queued"}
                            />
                            {dept && <span>· {dept}</span>}
                            <span className="truncate">
                              · {r.bounceReason || formatTimestampShort(r.emailSentAt)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <Button
                        type="button"
                        size="xs"
                        variant={isReminded ? "outline" : "soft"}
                        disabled={remindingId === r.payslipId || remindingAll}
                        onClick={() => remindOneMutation.mutate(r.payslipId)}
                        className="shrink-0 gap-1"
                      >
                        <i
                          aria-hidden="true"
                          className={
                            remindingId === r.payslipId
                              ? "ph ph-spinner-gap animate-spin text-xs"
                              : isReminded
                                ? "ph ph-check text-emerald-600 text-xs"
                                : "ph ph-bell-ringing text-xs"
                          }
                        />
                        <span>
                          {remindingId === r.payslipId
                            ? "Sending..."
                            : isReminded
                              ? "Reminded"
                              : "Remind"}
                        </span>
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
