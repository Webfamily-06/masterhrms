'use client';

import { useMemo, useState } from "react";
import { TrendingDown } from "lucide-react";
import { Area, AreaChart } from "@/components/charts/area-chart";
import { Grid } from "@/components/charts/grid";
import { ChartTooltip } from "@/components/charts/tooltip";
import { cn } from "@/lib/utils";
import { AnimatedNumber, MasterHrmsWidget, MasterHrmsWidgetHeader } from "../primitives";
import type { MasterHrmsAttritionData } from "../types";

type Mode = "All" | "Voluntary";
const PCT = { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 } as const;

type AttritionChartPoint = {
  date: Date;
  m: string;
  v: number;
};

/** MasterHrms HR · medium. Live rolling 12-month attrition chart powered by Bklit AreaChart with All/Voluntary switch & interactive pointer scrub. */
export function AttritionWidget({
  data,
  index = 0,
}: {
  data: MasterHrmsAttritionData;
  index?: number;
}) {
  const [mode, setMode] = useState<Mode>("All");
  const [hover, setHover] = useState<number | null>(null);

  const s = (mode === "All" ? data?.all : data?.voluntary) ?? { values: [], target: 10 };
  const rawValues = Array.isArray(s.values) ? s.values : [];
  const values = rawValues.length > 0 ? rawValues : [0];
  const rawMonths = Array.isArray(data?.months) ? data.months : [];
  const months = rawMonths.length > 0 ? rawMonths : ["Now"];

  const chartData = useMemo<AttritionChartPoint[]>(() => {
    const now = new Date();
    const mapped = values.map((v, i) => {
      const m = months[i] || `M${i + 1}`;
      const offset = Math.max(0, values.length - 1 - i);
      const parsed = new Date(`${m} 15, 12:00:00 UTC`);
      const date = Number.isNaN(parsed.getTime())
        ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1, 12, 0, 0))
        : parsed;
      return { date, m, v: Number(v || 0) };
    });
    if (mapped.length === 1) {
      const only = mapped[0];
      const prevDate = new Date(
        Date.UTC(only.date.getUTCFullYear(), only.date.getUTCMonth() - 1, 1, 12, 0, 0)
      );
      return [{ date: prevDate, m: "Prior", v: only.v }, only];
    }
    return mapped;
  }, [values, months]);

  const idx = hover ?? chartData.length - 1;
  const point = chartData[idx] || { m: "", v: 0 };
  const change = point.v - (chartData[0]?.v ?? 0);
  const above = point.v > s.target;
  const firstMonthLabel = months[0]?.split(" ")[0] || "start";
  const seriesColor = above ? "var(--ios-red)" : "var(--ios-purple)";

  return (
    <MasterHrmsWidget size="medium" index={index} label="Attrition trend">
      <MasterHrmsWidgetHeader
        icon={<TrendingDown className="size-4" />}
        tint="var(--ios-purple)"
        title="Attrition"
        subtitle={`Rolling 12 months · ${data?.employeeCount ?? 0} employees`}
        extra={
          <div
            className="inline-flex rounded-lg p-0.5 text-[11px] font-medium"
            style={{ backgroundColor: "var(--widget-fill-tertiary)" }}
          >
            {(["All", "Voluntary"] as const).map((opt) => {
              const active = mode === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    setMode(opt);
                    setHover(null);
                  }}
                  className={cn("cursor-pointer rounded-md px-2 py-0.5 transition-all")}
                  style={{
                    backgroundColor: active ? "var(--widget-surface)" : "transparent",
                    color: active ? "var(--widget-heading)" : "var(--widget-tertiary)",
                    boxShadow: active ? "0 1px 3px rgba(0,0,0,0.08)" : undefined,
                  }}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        }
      />

      <div className="mt-1.5 flex items-baseline gap-2 whitespace-nowrap">
        <AnimatedNumber
          value={point.v / 100}
          format={PCT}
          className="text-[28px] leading-none font-semibold tracking-tight"
          style={{ color: "var(--widget-heading)" }}
        />
        <span
          className={cn(
            "inline-flex items-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold",
            above ? "MasterHrms-text-red" : "MasterHrms-text-green"
          )}
          style={{
            backgroundColor: above
              ? "color-mix(in srgb, var(--ios-red) 15%, transparent)"
              : "color-mix(in srgb, var(--ios-green) 15%, transparent)",
          }}
        >
          {above ? "Above" : "Below"} {s.target}% target
        </span>
        <span className="ml-auto text-[11px] MasterHrms-tabular" style={{ color: "var(--widget-tertiary)" }}>
          {hover === null ? (
            <>
              <AnimatedNumber
                value={change}
                format={{ maximumFractionDigits: 1, minimumFractionDigits: 1, signDisplay: "always" }}
              />{" "}
              pts since {firstMonthLabel}
            </>
          ) : (
            point.m
          )}
        </span>
      </div>

      <div
        className="-mx-4 -mb-4 mt-auto h-[98px] w-[calc(100%+2rem)] cursor-crosshair"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const t = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
          setHover(Math.round(t * (chartData.length - 1)));
        }}
        onPointerLeave={() => setHover(null)}
      >
        <AreaChart
          key={mode}
          data={chartData}
          xDataKey="date"
          style={{ height: 98 }}
          margin={{ top: 8, right: 4, bottom: 4, left: 4 }}
        >
          <Grid
            horizontal
            numTicksRows={2}
            highlightRowValues={[s.target]}
            highlightRowStroke="var(--widget-tertiary)"
            highlightRowStrokeDasharray="4,3"
          />
          <Area
            dataKey="v"
            fill={seriesColor}
            stroke={seriesColor}
            fillOpacity={0.32}
            strokeWidth={2}
          />
          <ChartTooltip
            showDatePill={false}
            rows={(row) => [
              {
                color: seriesColor,
                label: `${mode} Attrition`,
                value: `${Number(row.v || 0).toFixed(1)}% (Target ${s.target}%)`,
              },
            ]}
          />
        </AreaChart>
      </div>
    </MasterHrmsWidget>
  );
}
