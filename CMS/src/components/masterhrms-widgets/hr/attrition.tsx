'use client';

import { useMemo, useState } from "react";
import { TrendingDown } from "lucide-react";
import { Area, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn } from "@/lib/utils";
import { AnimatedNumber, MasterHrmsWidget, MasterHrmsWidgetHeader } from "../primitives";
import type { MasterHrmsAttritionData } from "../types";

type Mode = "All" | "Voluntary";
const PCT = { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 } as const;

/** MasterHrms HR Â· medium. Live rolling 12-month attrition chart with All/Voluntary switch, red over-target segment overlay & interactive pointer scrub. */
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

  const chartData = useMemo(() => {
    const over = (i: number) => i >= 0 && i < values.length && values[i] > s.target;
    return values.map((v, i) => ({
      m: months[i] || `M${i + 1}`,
      v,
      over: over(i) || over(i - 1) || over(i + 1) ? v : null,
    }));
  }, [values, months, s.target]);

  const domain = useMemo<[number, number]>(() => {
    const minV = Math.min(...values, s.target);
    const maxV = Math.max(...values, s.target);
    const pad = Math.max(1.5, (maxV - minV) * 0.25);
    return [Math.max(0, Math.floor((minV - pad) * 10) / 10), Math.ceil((maxV + pad) * 10) / 10];
  }, [values, s.target]);

  const idx = hover ?? chartData.length - 1;
  const point = chartData[idx] || { m: "", v: 0 };
  const change = point.v - (chartData[0]?.v ?? 0);
  const above = point.v > s.target;
  const firstMonthLabel = months[0]?.split(" ")[0] || "start";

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
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="MasterHrms-hr-attrition-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--ios-purple)" stopOpacity={0.35} />
                <stop offset="100%" stopColor="var(--ios-purple)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="m" hide />
            <YAxis hide domain={domain} />
            <Tooltip
              content={() => null}
              cursor={{ stroke: "var(--widget-tertiary)", strokeDasharray: "3 3" }}
            />
            <Area
              key={`a-${mode}`}
              type="monotone"
              dataKey="v"
              stroke="var(--ios-purple)"
              strokeWidth={2}
              fill="url(#MasterHrms-hr-attrition-fill)"
              animationDuration={1100}
              animationBegin={300 + index * 60}
              activeDot={{ r: 4, fill: "var(--ios-purple)", stroke: "var(--widget-surface)", strokeWidth: 2 }}
            />
            <Line
              key={`o-${mode}`}
              type="monotone"
              dataKey="over"
              stroke="var(--ios-red)"
              strokeWidth={2.5}
              dot={false}
              activeDot={false}
              connectNulls={false}
              animationDuration={1100}
              animationBegin={300 + index * 60}
            />
            <ReferenceLine
              y={s.target}
              stroke="var(--widget-tertiary)"
              strokeDasharray="4 3"
              label={{
                value: `Target ${s.target}%`,
                position: "insideTopRight",
                fill: "var(--widget-tertiary)",
                fontSize: 10,
                offset: 6,
                dx: -10,
              }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </MasterHrmsWidget>
  );
}
