"use client";

import { useMemo } from "react";
import { Area, AreaChart } from "@/components/charts/area-chart";
import { Bar } from "@/components/charts/bar";
import { BarChart } from "@/components/charts/bar-chart";
import { BarXAxis } from "@/components/charts/bar-x-axis";
import { Grid } from "@/components/charts/grid";
import { PieCenter } from "@/components/charts/pie-center";
import { PieChart } from "@/components/charts/pie-chart";
import { PieSlice } from "@/components/charts/pie-slice";
import { ChartTooltip } from "@/components/charts/tooltip";
import { XAxis } from "@/components/charts/x-axis";
import { YAxis } from "@/components/charts/y-axis";
import type { PieData } from "@/components/charts/pie-context";

export type DepartmentHeadcountRow = {
  name: string;
  count: number;
};

export type AttendanceTrendRow = {
  label: string;
  present: number;
  absent: number;
};

export type LeaveDistributionItem = {
  name: string;
  count: number;
};

export type PayrollHistoryInput = {
  label?: string;
  month?: string;
  date?: string | Date;
  net?: number;
  totalNet?: number;
  amount?: number;
};

type PayrollSeriesRow = {
  date: Date;
  label: string;
  net: number;
};

const PIE_PALETTE = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
] as const;

function makeInrFormatter(currency = "INR", compact = false) {
  const safeCur = /^[A-Z]{3}$/.test(currency) ? currency : "INR";
  return new Intl.NumberFormat(safeCur === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency: safeCur,
    notation: compact ? "compact" : "standard",
    maximumFractionDigits: compact ? 1 : 0,
  });
}

function parsePayrollCycleDate(item: PayrollHistoryInput, index: number, total: number): Date {
  if (item.date instanceof Date && !Number.isNaN(item.date.getTime())) {
    return item.date;
  }
  if (typeof item.date === "string") {
    const parsed = new Date(item.date);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const rawLabel = (item.month || item.label || "").trim();
  if (rawLabel) {
    // Support "YYYY-MM" or "Jan 2026" labels cleanly at noon UTC per Bklit guidance
    if (/^\d{4}-\d{2}$/.test(rawLabel)) {
      const parsed = new Date(`${rawLabel}-01T12:00:00Z`);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
    const parsed = new Date(`${rawLabel} 15, 12:00:00 UTC`);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const now = new Date();
  const offset = Math.max(0, total - 1 - index);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1, 12, 0, 0));
}

export function DepartmentHeadcountBarChart({
  data,
  isLoading = false,
  primaryColor = "var(--chart-1)",
}: {
  data: DepartmentHeadcountRow[];
  isLoading?: boolean;
  primaryColor?: string;
}) {
  const rows = useMemo<DepartmentHeadcountRow[]>(
    () => (data.length > 0 ? data : [{ name: "General", count: 0 }]),
    [data]
  );

  return (
    <div className="w-full" style={{ minHeight: 270 }}>
      <BarChart
        data={rows}
        xDataKey="name"
        aspectRatio="16 / 7"
        margin={{ top: 18, right: 16, bottom: 36, left: 44 }}
        status={isLoading ? "loading" : "ready"}
        barGap={0.32}
      >
        <Grid horizontal />
        <Bar dataKey="count" fill={primaryColor} lineCap={6} />
        <BarXAxis maxLabels={6} />
        <YAxis numTicks={4} formatValue={(v) => String(Math.round(v))} />
        <ChartTooltip
          showDatePill={false}
          rows={(point) => [
            {
              color: primaryColor,
              label: String(point.name || "Department"),
              value: `${Number(point.count || 0)} employees`,
            },
          ]}
        />
      </BarChart>
    </div>
  );
}

export function AttendanceTrendBarChart({
  labels,
  present,
  absent,
  isLoading = false,
  presentColor = "var(--chart-1)",
  absentColor = "var(--chart-grid)",
}: {
  labels: string[];
  present: number[];
  absent: number[];
  isLoading?: boolean;
  presentColor?: string;
  absentColor?: string;
}) {
  const rows = useMemo<AttendanceTrendRow[]>(() => {
    const safeLabels = labels.length > 0 ? labels : ["Mon", "Tue", "Wed", "Thu", "Fri"];
    return safeLabels.map((label, idx) => ({
      label,
      present: Number(present[idx] || 0),
      absent: Number(absent[idx] || 0),
    }));
  }, [labels, present, absent]);

  return (
    <div className="w-full space-y-2" style={{ minHeight: 270 }}>
      <div className="flex items-center justify-end gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-xs" style={{ backgroundColor: presentColor }} />
          Present
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-xs" style={{ backgroundColor: absentColor }} />
          Absent / Off
        </span>
      </div>
      <BarChart
        data={rows}
        xDataKey="label"
        stacked
        stackGap={2}
        aspectRatio="16 / 8"
        margin={{ top: 12, right: 12, bottom: 32, left: 40 }}
        status={isLoading ? "loading" : "ready"}
        barGap={0.34}
      >
        <Grid horizontal />
        <Bar dataKey="present" fill={presentColor} lineCap={6} />
        <Bar dataKey="absent" fill={absentColor} lineCap={6} />
        <BarXAxis showAllLabels />
        <YAxis numTicks={4} formatValue={(v) => String(Math.round(v))} />
        <ChartTooltip
          showDatePill={false}
          rows={(point) => [
            {
              color: presentColor,
              label: "Present",
              value: `${Number(point.present || 0)}`,
            },
            {
              color: absentColor,
              label: "Absent / Off",
              value: `${Number(point.absent || 0)}`,
            },
          ]}
        />
      </BarChart>
    </div>
  );
}

export function LeaveDistributionPieChart({
  distribution,
  totalRequests,
  isLoading = false,
}: {
  distribution: LeaveDistributionItem[];
  totalRequests: number;
  isLoading?: boolean;
}) {
  const pieData = useMemo<PieData[]>(() => {
    const valid = (distribution || []).filter((d) => Number(d.count || 0) > 0);
    if (valid.length === 0) {
      return [{ label: "No Leave Activity", value: 1, color: "var(--chart-grid)" }];
    }
    return valid.map((d, i) => ({
      label: d.name,
      value: Number(d.count || 0),
      color: PIE_PALETTE[i % PIE_PALETTE.length],
    }));
  }, [distribution]);

  const hasData = (distribution || []).some((d) => Number(d.count || 0) > 0);

  if (isLoading) {
    return (
      <div className="flex h-[220px] items-center justify-center">
        <div className="size-36 animate-pulse rounded-full border-[18px] border-muted" />
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <PieChart
        data={pieData}
        size={188}
        innerRadius={56}
        padAngle={hasData ? 0.03 : 0}
        cornerRadius={4}
        hoverOffset={6}
      >
        {pieData.map((slice, i) => (
          <PieSlice key={slice.label} index={i} color={slice.color} />
        ))}
        <PieCenter
          defaultLabel={hasData ? "Requests" : "No Activity"}
          children={({ value, label, isHovered }) => (
            <div className="flex flex-col items-center text-center">
              <span className="text-xl font-bold tabular-nums text-foreground">
                {isHovered ? value : totalRequests}
              </span>
              <span className="max-w-[92px] truncate text-[11px] font-medium text-muted-foreground">
                {label}
              </span>
            </div>
          )}
        />
      </PieChart>
      <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {pieData.map((slice) => (
          <span key={slice.label} className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ backgroundColor: slice.color }} />
            <span>{slice.label}</span>
            {hasData ? (
              <span className="font-semibold tabular-nums text-foreground">({slice.value})</span>
            ) : null}
          </span>
        ))}
      </div>
    </div>
  );
}

export function PayrollTrajectoryAreaChart({
  history,
  latestNet = 0,
  currency = "INR",
  isLoading = false,
  primaryColor = "var(--chart-1)",
}: {
  history: PayrollHistoryInput[];
  latestNet?: number;
  currency?: string;
  isLoading?: boolean;
  primaryColor?: string;
}) {
  const fullMoney = useMemo(() => makeInrFormatter(currency, false), [currency]);
  const compactMoney = useMemo(() => makeInrFormatter(currency, true), [currency]);

  const rows = useMemo<PayrollSeriesRow[]>(() => {
    const src =
      history.length > 0
        ? history
        : [{ label: "Current Cycle", net: Number(latestNet || 0) }];

    const mapped = src.map((h, i) => ({
      date: parsePayrollCycleDate(h, i, src.length),
      label: h.label || h.month || "Cycle",
      net: Number(h.net ?? h.totalNet ?? h.amount ?? 0),
    }));

    // Time-series AreaChart needs at least 2 distinct dates to draw a path
    if (mapped.length === 1) {
      const only = mapped[0];
      const prevDate = new Date(
        Date.UTC(only.date.getUTCFullYear(), only.date.getUTCMonth() - 1, 1, 12, 0, 0)
      );
      return [{ date: prevDate, label: "Prior Cycle", net: 0 }, only];
    }
    return mapped;
  }, [history, latestNet]);

  return (
    <div className="w-full" style={{ minHeight: 270 }}>
      <AreaChart
        data={rows}
        xDataKey="date"
        aspectRatio="16 / 7"
        margin={{ top: 18, right: 20, bottom: 36, left: 68 }}
        status={isLoading ? "loading" : "ready"}
      >
        <Grid horizontal />
        <Area
          dataKey="net"
          fill={primaryColor}
          stroke={primaryColor}
          fillOpacity={0.28}
          strokeWidth={2.25}
        />
        <XAxis />
        <YAxis numTicks={4} formatValue={(v) => compactMoney.format(v)} />
        <ChartTooltip
          rows={(point) => [
            {
              color: primaryColor,
              label: "Net Disbursement",
              value: fullMoney.format(Number(point.net || 0)),
            },
          ]}
        />
      </AreaChart>
    </div>
  );
}
