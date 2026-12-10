'use client';

import { motion } from "motion/react";
import { useId, useState } from "react";
import { TrendingUp } from "lucide-react";
import { AnimatedNumber, MasterHrmsWidget, MasterHrmsWidgetHeader } from "../primitives";
import type { MasterHrmsForecastData } from "../types";

const W = 376;
const H = 84;
const TOP = 6;
const PLOT = 66;

export function ForecastWidget({
  data,
  currency = "INR",
  index = 0,
}: {
  data: MasterHrmsForecastData;
  currency?: string;
  index?: number;
}) {
  const delay = 0.3 + index * 0.06;
  const [hover, setHover] = useState<number | null>(null);
  const uid = useId().replace(/[^\w-]/g, "");
  const safeCur = /^[A-Z]{3}$/.test(currency) ? currency : "INR";

  const weeks = Math.max(1, data.totalWeeks);
  const now = Math.min(weeks, Math.max(0, data.nowWeek));
  const maxVal = Math.max(1, data.quota * 1.12, data.bestEnd * 1.08, ...data.closed, ...data.best);

  const x = (i: number) => 4 + (i / weeks) * (W - 8);
  const y = (v: number) => TOP + PLOT * (1 - Math.max(0, v) / maxVal);
  const line = (vals: number[], from = 0) =>
    vals
      .slice(from)
      .map((v, i) => `${i === 0 ? "M" : "L"}${x(i + from).toFixed(1)} ${y(v).toFixed(1)}`)
      .join(" ");

  const closedLine = line(data.closed);
  const closedArea = `${closedLine} L${x(now)} ${y(0)} L${x(0)} ${y(0)} Z`;
  const band =
    line(data.best, now) +
    " " +
    data.commit
      .slice(now)
      .map((_, i) => `L${x(weeks - i).toFixed(1)} ${y(data.commit[weeks - i] ?? 0).toFixed(1)}`)
      .join(" ") +
    " Z";

  const past = hover !== null && hover <= now;
  const value = hover === null ? data.commitEnd : past ? (data.closed[hover] ?? 0) : (data.commit[hover] ?? 0);
  const label =
    hover === null ? "Commit · end of quarter" : past ? `Closed · week ${hover}` : `Commit · week ${hover}`;
  const gap = data.commitEnd - data.quota;
  const moneyFmt = { style: "currency" as const, currency: safeCur, notation: "compact" as const, maximumFractionDigits: 1 };

  return (
    <MasterHrmsWidget size="medium" index={index} label="Quarter forecast">
      <MasterHrmsWidgetHeader
        icon={<TrendingUp className="size-4" />}
        tint="var(--ios-blue)"
        title={data.quarterLabel}
        subtitle={`Week ${now} of ${weeks} · live pipeline`}
      />

      <div className="mt-2 flex items-baseline gap-2.5 whitespace-nowrap">
        <AnimatedNumber
          value={value}
          format={moneyFmt}
          className="text-[25px] leading-none font-semibold tracking-tight"
          style={{ color: "var(--widget-heading)" }}
        />
        <div className="min-w-0 text-[11px] leading-tight">
          <div className="truncate mh-tabular" style={{ color: "var(--widget-tertiary)" }}>
            {label}
          </div>
          {hover === null ? (
            <span className={gap >= 0 ? "font-semibold mh-text-green mh-tabular" : "font-semibold mh-text-orange mh-tabular"}>
              <AnimatedNumber value={gap} format={{ ...moneyFmt, signDisplay: "always" }} /> vs quota
            </span>
          ) : past ? (
            <span className="font-medium mh-tabular" style={{ color: "var(--widget-secondary)" }}>
              {data.quota > 0 ? Math.round(((data.closed[hover] ?? 0) / data.quota) * 100) : 0}% of quota
            </span>
          ) : (
            <span className="font-medium mh-tabular" style={{ color: "var(--widget-secondary)" }}>
              Best{" "}
              <AnimatedNumber value={data.best[hover] ?? 0} format={moneyFmt} />
            </span>
          )}
        </div>
        <div className="ml-auto shrink-0 text-right text-[10px] leading-[14px] mh-tabular" style={{ color: "var(--widget-tertiary)" }}>
          <div className="flex items-center justify-end gap-1.5">
            <span className="h-2 w-3 rounded-[2px]" style={{ backgroundColor: "color-mix(in srgb, var(--ios-blue) 25%, transparent)" }} />{" "}
            Best <AnimatedNumber value={data.bestEnd} format={moneyFmt} />
          </div>
          <div className="flex items-center justify-end gap-1.5">
            <span className="w-3 border-t border-dashed" style={{ borderColor: "var(--widget-tertiary)" }} /> Quota{" "}
            <AnimatedNumber value={data.quota} format={moneyFmt} />
          </div>
        </div>
      </div>

      <div
        className="mt-auto -mb-1 cursor-crosshair touch-none"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const t = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
          setHover(Math.round(t * weeks));
        }}
        onPointerLeave={() => setHover(null)}
      >
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} className="block overflow-visible" aria-hidden>
          <defs>
            <linearGradient id={`mh-fc-area-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--ios-blue)" stopOpacity={0.35} />
              <stop offset="100%" stopColor="var(--ios-blue)" stopOpacity={0} />
            </linearGradient>
            <clipPath id={`mh-fc-reveal-${uid}`}>
              <motion.rect
                x={0}
                y={0}
                height={H}
                initial={{ width: x(now) }}
                animate={{ width: W }}
                transition={{ duration: 0.9, delay: delay + 0.7, ease: [0.22, 1, 0.36, 1] }}
              />
            </clipPath>
          </defs>

          {data.monthTicks.map((m) => (
            <text key={m.label} x={x(m.week) + 2} y={H - 1} fontSize={10} fill="var(--widget-tertiary)">
              {m.label}
            </text>
          ))}
          <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="var(--widget-split)" />
          <line x1={0} x2={W} y1={y(data.quota)} y2={y(data.quota)} stroke="var(--widget-tertiary)" strokeDasharray="3 3" />

          <motion.path
            d={closedArea}
            fill={`url(#mh-fc-area-${uid})`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: delay + 0.3 }}
          />
          <motion.path
            d={closedLine}
            fill="none"
            stroke="var(--ios-blue)"
            strokeWidth={2.25}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.9, delay, ease: [0.22, 1, 0.36, 1] }}
          />

          <g clipPath={`url(#mh-fc-reveal-${uid})`}>
            <path d={band} fill="var(--ios-blue)" fillOpacity={0.16} />
            <path d={line(data.best, now)} fill="none" stroke="var(--ios-blue)" strokeOpacity={0.4} strokeWidth={1} />
            <path
              d={line(data.commit, now)}
              fill="none"
              stroke="var(--ios-blue)"
              strokeWidth={2}
              strokeDasharray="4 3"
              strokeLinecap="round"
            />
          </g>

          <line
            x1={x(now)}
            x2={x(now)}
            y1={y(data.closed[now] ?? 0) + 4}
            y2={y(0)}
            stroke="var(--ios-blue)"
            strokeOpacity={0.5}
            strokeDasharray="1 2"
          />
          <motion.circle
            cx={x(now)}
            cy={y(data.closed[now] ?? 0)}
            r={4}
            fill="var(--ios-blue)"
            stroke="var(--widget-surface)"
            strokeWidth={2}
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 500, damping: 18, delay: delay + 0.7 }}
          />

          {hover !== null ? (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={TOP} y2={y(0)} stroke="var(--widget-tertiary)" strokeDasharray="3 3" />
              {hover > now ? (
                <circle cx={x(hover)} cy={y(data.best[hover] ?? 0)} r={3} fill="var(--widget-surface)" stroke="var(--ios-blue)" strokeWidth={1.5} />
              ) : null}
              <circle cx={x(hover)} cy={y(data.commit[hover] ?? 0)} r={4} fill="var(--ios-blue)" stroke="var(--widget-surface)" strokeWidth={2} />
            </g>
          ) : null}
        </svg>
      </div>
    </MasterHrmsWidget>
  );
}
