'use client';

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { AlertTriangle, Filter } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AnimatedNumber,
  MasterHrmsTooltip,
  MasterHrmsWidget,
  MasterHrmsWidgetHeader,
} from "../primitives";
import type { MasterHrmsSalesPipelineData } from "../types";

const W = 376;
const H = 76;
const BAR = 30;
const MINH = 20;

export function PipelineFunnelWidget({
  data,
  index = 0,
}: {
  data: MasterHrmsSalesPipelineData;
  index?: number;
}) {
  const delay = 0.3 + index * 0.06;
  const [period, setPeriod] = useState<"cur" | "prev">("cur");
  const [hover, setHover] = useState<number | null>(null);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setEntered(true), (delay + 1) * 1000);
    return () => window.clearTimeout(t);
  }, [delay]);

  const counts = period === "cur" ? data.current : data.previous;
  const maxVal = Math.max(1, data.current[0], data.previous[0]);
  const cx = (i: number) => BAR / 2 + (i * (W - BAR)) / (data.stages.length - 1);
  const barH = (v: number) => MINH + (H - MINH) * Math.sqrt(Math.max(0, v) / maxVal);

  const heights = counts.map((v) => barH(v));
  const conv = counts.slice(1).map((v, i) => (counts[i] > 0 ? v / counts[i] : 0));
  const gaps = conv.map((c, i) => c - (data.benchmarks[i] ?? 0.35));
  const worst = gaps.indexOf(Math.min(...gaps));
  const overall = counts[0] > 0 ? counts[counts.length - 1] / counts[0] : 0;

  return (
    <MasterHrmsWidget size="medium" index={index} label="Pipeline funnel">
      <MasterHrmsWidgetHeader
        icon={<Filter className="size-4" />}
        tint="var(--ios-blue)"
        title="Pipeline Funnel"
        subtitle={
          <>
            Lead to won{" "}
            <AnimatedNumber
              value={overall}
              format={{ style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 }}
              className="font-semibold"
              style={{ color: "var(--widget-secondary)" }}
            />
            {period === "cur" ? " · quarter to date" : " · previous quarter"}
          </>
        }
        extra={
          <div className="inline-flex rounded-lg p-0.5 text-[11px] font-medium" style={{ backgroundColor: "var(--widget-fill-tertiary)" }}>
            {[
              { id: "prev" as const, label: data.prevLabel },
              { id: "cur" as const, label: data.currentLabel },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className="cursor-pointer rounded-md px-2 py-0.5 transition-all"
                style={{
                  backgroundColor: period === opt.id ? "var(--widget-surface)" : "transparent",
                  color: period === opt.id ? "var(--widget-heading)" : "var(--widget-tertiary)",
                  boxShadow: period === opt.id ? "0 1px 3px rgba(0,0,0,0.08)" : undefined,
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        }
      />

      <div className="relative mt-2.5" style={{ height: H }}>
        <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full overflow-visible" aria-hidden>
          {conv.map((_, i) => {
            const x0 = cx(i) + BAR / 2;
            const x1 = cx(i + 1) - BAR / 2;
            const h0 = heights[i];
            const h1 = heights[i + 1];
            const d = `M${x0} ${(H - h0) / 2} L${x1} ${(H - h1) / 2} L${x1} ${(H + h1) / 2} L${x0} ${(H + h0) / 2} Z`;
            const flagged = i === worst && gaps[i] < 0 && counts[i] > 0;
            return (
              <motion.path
                key={i}
                d={d}
                initial={{ opacity: 0 }}
                animate={{ d, opacity: hover === null || hover === i ? 1 : 0.4 }}
                transition={{
                  d: { type: "spring", stiffness: 140, damping: 20 },
                  opacity: { duration: 0.3, delay: entered ? 0 : delay + 0.4 },
                }}
                fill={flagged ? "var(--ios-orange)" : "var(--ios-blue)"}
                fillOpacity={flagged ? 0.22 : 0.12}
              />
            );
          })}
          {heights.map((h, i) => {
            const won = i === data.stages.length - 1;
            return (
              <motion.rect
                key={data.stages[i]}
                x={cx(i) - BAR / 2}
                width={BAR}
                rx={7}
                fill={won ? "var(--ios-green)" : "var(--ios-blue)"}
                fillOpacity={won ? 1 : 1 - i * 0.15}
                initial={{ y: H / 2, height: 0 }}
                animate={{ y: (H - h) / 2, height: h }}
                transition={{
                  type: "spring",
                  stiffness: 160,
                  damping: 18,
                  delay: entered ? i * 0.04 : delay + i * 0.08,
                }}
              />
            );
          })}
        </svg>

        {conv.map((c, i) => {
          const flagged = i === worst && gaps[i] < 0 && counts[i] > 0;
          const mid = (cx(i) + cx(i + 1)) / 2;
          return (
            <MasterHrmsTooltip
              key={i}
              title={`${data.stages[i]} → ${data.stages[i + 1]}: ${Math.round(c * 100)}% · bench ${Math.round((data.benchmarks[i] ?? 0.35) * 100)}%`}
            >
              <motion.span
                className={cn(
                  "absolute top-1/2 flex h-[20px] -translate-x-1/2 -translate-y-1/2 cursor-default items-center gap-0.5 rounded-full px-1.5 text-[11px] font-semibold whitespace-nowrap shadow-xs mh-tabular",
                  flagged ? "mh-text-orange" : ""
                )}
                style={{
                  left: `${(mid / W) * 100}%`,
                  backgroundColor: flagged
                    ? "color-mix(in srgb, var(--ios-orange) 16%, var(--widget-surface))"
                    : "var(--widget-surface)",
                  color: flagged ? undefined : "var(--widget-heading)",
                  boxShadow: "inset 0 0 0 1px var(--widget-ring)",
                }}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: hover === i ? 1.1 : 1 }}
                transition={{ type: "spring", stiffness: 420, damping: 20, delay: entered ? 0 : delay + 0.5 + i * 0.08 }}
              >
                {flagged ? <AlertTriangle className="size-2.5" /> : null}
                <AnimatedNumber value={c} format={{ style: "percent", maximumFractionDigits: 0 }} />
              </motion.span>
            </MasterHrmsTooltip>
          );
        })}
      </div>

      <div className="relative mt-auto h-[30px]">
        {data.stages.map((s, i) => (
          <div
            key={s}
            className={cn(
              "absolute top-0 flex flex-col leading-tight whitespace-nowrap",
              i === 0 ? "items-start" : i === data.stages.length - 1 ? "items-end" : "-translate-x-1/2 items-center"
            )}
            style={
              i === 0
                ? { left: 0 }
                : i === data.stages.length - 1
                  ? { right: 0 }
                  : { left: `${(cx(i) / W) * 100}%` }
            }
          >
            <AnimatedNumber
              value={counts[i]}
              className={cn("text-[13px] font-semibold", i === data.stages.length - 1 ? "mh-text-green" : "")}
              style={i === data.stages.length - 1 ? undefined : { color: "var(--widget-heading)" }}
            />
            <span className="text-[10.5px]" style={{ color: "var(--widget-tertiary)" }}>
              {s}
            </span>
          </div>
        ))}
      </div>
    </MasterHrmsWidget>
  );
}
