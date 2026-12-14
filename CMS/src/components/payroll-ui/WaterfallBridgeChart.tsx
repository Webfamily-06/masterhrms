"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  formatCompactCurrency,
  formatCurrency,
  type PayrollCurrencyCode,
} from "./CurrencyFormat";
import { PaydeskHatchPattern } from "./HatchedBar";

export interface WaterfallStep {
  id?: string;
  label: string;
  /** Signed change relative to running total (+ increases net pay, − decreases net pay). */
  delta: number;
  /** Optional plain-language detail shown in hover tooltip. */
  detail?: string;
  /** Optional affected headcount shown in hover tooltip. */
  headcount?: number;
  /** Optional category tag shown in tooltip. */
  category?: string;
}

export interface WaterfallAnchorMeta {
  kind: "start" | "end";
  label: string;
  value: number;
}

export interface WaterfallBridgeChartProps {
  title?: string;
  subtitle?: string;
  startLabel: string;
  startValue: number;
  endLabel: string;
  /** Optional explicit ending net pay; auto-summed from startValue + deltas when omitted. */
  endValue?: number;
  steps: WaterfallStep[];
  currency?: PayrollCurrencyCode;
  /** Compact currency labels on bars (tooltips always show exact currency). Default true. */
  compact?: boolean;
  /** SVG plot height in px (default 296). */
  height?: number;
  /** 'auto' zooms baseline cleanly when deltas are small relative to startValue; 'zero' forces 0 baseline. */
  yAxisMode?: "auto" | "zero";
  headerRight?: React.ReactNode;
  footerNote?: string;
  onStepClick?: (item: WaterfallStep | WaterfallAnchorMeta) => void;
  /** Omit outer Card wrapper when embedding inside a parent card. */
  embedded?: boolean;
  className?: string;
}

interface ComputedColumn {
  key: string;
  kind: "start" | "positive" | "negative" | "neutral" | "end";
  label: string;
  delta: number;
  from: number;
  to: number;
  displayTotal: number;
  detail?: string;
  headcount?: number;
  category?: string;
  rawStep?: WaterfallStep;
}

function splitLabelLines(label: string, maxChars = 13): [string, string?] {
  const clean = label.trim();
  if (clean.length <= maxChars) return [clean];
  const words = clean.split(/\s+/);
  if (words.length === 1) {
    return [clean.slice(0, maxChars - 1) + "…"];
  }
  let line1 = "";
  let line2 = "";
  for (const w of words) {
    if (!line1) {
      line1 = w;
    } else if (`${line1} ${w}`.length <= maxChars && !line2) {
      line1 = `${line1} ${w}`;
    } else {
      line2 = line2 ? `${line2} ${w}` : w;
    }
  }
  if (line2.length > maxChars + 2) {
    line2 = line2.slice(0, maxChars + 1) + "…";
  }
  return line2 ? [line1, line2] : [line1];
}

export function WaterfallBridgeChart({
  title = "Month-on-Month Net Pay Bridge",
  subtitle,
  startLabel,
  startValue,
  endLabel,
  endValue,
  steps,
  currency = "INR",
  compact = true,
  height = 296,
  yAxisMode = "auto",
  headerRight,
  footerNote,
  onStepClick,
  embedded = false,
  className,
}: WaterfallBridgeChartProps) {
  const rawId = React.useId();
  const uid = React.useMemo(() => `pd-wf-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`, [rawId]);
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);
  const reducedMotion = useReducedMotion();

  const columns: ComputedColumn[] = React.useMemo(() => {
    const safeStart = Number.isFinite(startValue) ? startValue : 0;
    const cols: ComputedColumn[] = [
      {
        key: "start",
        kind: "start",
        label: startLabel,
        delta: 0,
        from: 0,
        to: safeStart,
        displayTotal: safeStart,
      },
    ];

    let running = safeStart;
    (steps || []).forEach((step, idx) => {
      const d = Number.isFinite(step.delta) ? step.delta : 0;
      const next = running + d;
      cols.push({
        key: step.id ?? `step-${idx}`,
        kind: d > 0 ? "positive" : d < 0 ? "negative" : "neutral",
        label: step.label,
        delta: d,
        from: running,
        to: next,
        displayTotal: next,
        detail: step.detail,
        headcount: step.headcount,
        category: step.category,
        rawStep: step,
      });
      running = next;
    });

    const finalValue =
      typeof endValue === "number" && Number.isFinite(endValue) ? endValue : running;
    cols.push({
      key: "end",
      kind: "end",
      label: endLabel,
      delta: finalValue - safeStart,
      from: 0,
      to: finalValue,
      displayTotal: finalValue,
    });

    return cols;
  }, [startLabel, startValue, endLabel, endValue, steps]);

  const totalDelta = columns[columns.length - 1].displayTotal - columns[0].displayTotal;
  const pctChange =
    columns[0].displayTotal !== 0
      ? (totalDelta / Math.abs(columns[0].displayTotal)) * 100
      : null;

  // Compute Y scale & optional zoomed floor so small variance drivers stay visually legible
  const { yFloor, yCeil, isZoomedAxis, ticks } = React.useMemo(() => {
    const runningValues = columns.flatMap((c) =>
      c.kind === "start" || c.kind === "end" ? [c.to] : [c.from, c.to],
    );
    const maxVal = Math.max(0, ...runningValues);
    const minVal = Math.min(...runningValues);

    if (maxVal === 0 && minVal === 0) {
      return { yFloor: 0, yCeil: 100, isZoomedAxis: false, ticks: [0, 50, 100] };
    }

    const shouldZoom =
      yAxisMode === "auto" && minVal > 0 && maxVal > 0 && minVal / maxVal >= 0.55;

    const rawSpan = Math.max(maxVal - (shouldZoom ? minVal : Math.min(0, minVal)), maxVal * 0.08, 1);
    const floor = shouldZoom ? Math.max(0, minVal - rawSpan * 0.42) : Math.min(0, minVal - rawSpan * 0.12);
    const ceil = maxVal + rawSpan * 0.22;

    const step = (ceil - floor) / 3;
    return {
      yFloor: floor,
      yCeil: ceil,
      isZoomedAxis: shouldZoom,
      ticks: [floor, floor + step, floor + step * 2, ceil],
    };
  }, [columns, yAxisMode]);

  const colCount = columns.length;
  const viewWidth = Math.max(660, colCount * 104 + 92);
  const viewHeight = Math.max(240, height);
  const padLeft = 74;
  const padRight = 22;
  const padTop = 30;
  const padBottom = 56;
  const plotW = viewWidth - padLeft - padRight;
  const plotH = viewHeight - padTop - padBottom;

  const ySpan = Math.max(1, yCeil - yFloor);
  const valToY = (v: number) => padTop + plotH - ((v - yFloor) / ySpan) * plotH;
  const baseY = valToY(yFloor);

  const slotW = plotW / Math.max(1, colCount);
  const barW = Math.min(56, Math.max(28, slotW * 0.54));

  const formatAxisVal = (v: number) =>
    formatCompactCurrency(v, currency, { decimals: Math.abs(v) >= 1e5 ? 1 : 0 });

  const formatBarLabel = (col: ComputedColumn) => {
    const isAnchor = col.kind === "start" || col.kind === "end";
    const val = isAnchor ? col.displayTotal : col.delta;
    if (compact) {
      return formatCompactCurrency(val, currency, { signed: !isAnchor });
    }
    return formatCurrency(val, currency, { signed: !isAnchor });
  };

  const activeCol = hoveredIdx !== null ? columns[hoveredIdx] ?? null : null;
  const activeColCenterPct =
    hoveredIdx !== null
      ? ((padLeft + hoveredIdx * slotW + slotW / 2) / viewWidth) * 100
      : 50;

  const handleColClick = (col: ComputedColumn) => {
    if (!onStepClick) return;
    if (col.kind === "start" || col.kind === "end") {
      onStepClick({ kind: col.kind, label: col.label, value: col.displayTotal });
    } else if (col.rawStep) {
      onStepClick(col.rawStep);
    }
  };

  const content = (
    <div
      className={cn("space-y-3", !embedded && "p-4 sm:p-5", embedded && className)}
      onKeyDown={(e) => {
        if (e.key === "Escape") setHoveredIdx(null);
      }}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">{title}</h3>
            {pctChange !== null && (
              <Badge
                variant="outline"
                className={cn(
                  "px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                  totalDelta > 0
                    ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                    : totalDelta < 0
                      ? "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-400"
                      : "border-border bg-muted text-muted-foreground",
                )}
              >
                {totalDelta > 0 ? "+" : totalDelta < 0 ? "\u2212" : ""}
                {Math.abs(pctChange).toFixed(1)}% ({formatCompactCurrency(totalDelta, currency, { signed: true })})
              </Badge>
            )}
          </div>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-3">
          {/* Inline semantic legend */}
          <div className="hidden items-center gap-3 text-[11px] text-muted-foreground sm:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-xs bg-emerald-600 dark:bg-emerald-500" />
              Increase
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-xs bg-rose-600 dark:bg-rose-500" />
              Decrease
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-xs bg-primary" />
              {endLabel}
            </span>
          </div>
          {headerRight}
        </div>
      </div>

      {/* Interactive SVG stage */}
      <div className="relative overflow-x-auto">
        {/* Hover / focus tooltip */}
        <AnimatePresence>
          {activeCol && (
            <motion.div
              key={activeCol.key}
              role="tooltip"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.98 }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reducedMotion ? 0.08 : 0.14, ease: [0.22, 1, 0.36, 1] }}
              style={{
                left: `${Math.max(14, Math.min(86, activeColCenterPct))}%`,
              }}
              className="pointer-events-none absolute top-1 z-20 -translate-x-1/2 rounded-xl border border-border/90 bg-popover/95 px-3 py-2 text-xs text-popover-foreground shadow-lg backdrop-blur-xs"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold text-foreground">{activeCol.label}</span>
                {activeCol.category && (
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {activeCol.category}
                  </span>
                )}
              </div>
              <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                {activeCol.kind === "start" || activeCol.kind === "end" ? (
                  <span className="text-sm font-bold text-foreground">
                    {formatCurrency(activeCol.displayTotal, currency)}
                  </span>
                ) : (
                  <>
                    <span
                      className={cn(
                        "text-sm font-bold",
                        activeCol.kind === "positive"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : activeCol.kind === "negative"
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-muted-foreground",
                      )}
                    >
                      {formatCurrency(activeCol.delta, currency, { signed: true })}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      → {formatCurrency(activeCol.displayTotal, currency)}
                    </span>
                  </>
                )}
              </div>
              {(activeCol.detail || activeCol.headcount !== undefined) && (
                <p className="mt-1 max-w-[240px] text-[11px] leading-snug text-muted-foreground">
                  {activeCol.headcount !== undefined && (
                    <span className="font-medium text-foreground/85">
                      {activeCol.headcount} employee{activeCol.headcount === 1 ? "" : "s"} ·{" "}
                    </span>
                  )}
                  {activeCol.detail}
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <svg
          role="img"
          aria-label={`${title}: ${startLabel} ${formatCurrency(columns[0].displayTotal, currency)} to ${endLabel} ${formatCurrency(columns[columns.length - 1].displayTotal, currency)}`}
          viewBox={`0 0 ${viewWidth} ${viewHeight}`}
          className="block h-auto w-full min-w-[560px] select-none"
        >
          <defs>
            <PaydeskHatchPattern
              id={`${uid}-hatch`}
              stroke="#ffffff"
              strokeOpacity={0.22}
              spacing={6}
              strokeWidth={1.3}
            />
          </defs>

          {/* Horizontal gridlines + Y-axis labels */}
          {ticks.map((tickVal, idx) => {
            const y = valToY(tickVal);
            return (
              <g key={`tick-${idx}`}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={viewWidth - padRight}
                  y2={y}
                  className={idx === 0 ? "stroke-border" : "stroke-border/60"}
                  strokeWidth={idx === 0 ? 1.25 : 1}
                  strokeDasharray={idx === 0 ? undefined : "3 3"}
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-muted-foreground text-[10px] font-medium tabular-nums"
                >
                  {formatAxisVal(tickVal)}
                </text>
              </g>
            );
          })}

          {/* Horizontal dotted connectors between adjacent bars */}
          {columns.slice(0, -1).map((col, idx) => {
            const nextCol = columns[idx + 1];
            const x1 = padLeft + idx * slotW + slotW / 2 + barW / 2;
            const x2 = padLeft + (idx + 1) * slotW + slotW / 2 - barW / 2;
            const connectorVal = col.to;
            const y = valToY(connectorVal);
            const isHighlighted = hoveredIdx === idx || hoveredIdx === idx + 1;
            return (
              <motion.line
                key={`conn-${col.key}-${nextCol.key}`}
                x1={x1}
                x2={x2}
                initial={reducedMotion ? false : { opacity: 0, pathLength: 0, y1: y, y2: y }}
                animate={{ opacity: 1, pathLength: 1, y1: y, y2: y }}
                transition={{
                  duration: reducedMotion ? 0 : 0.35,
                  delay: reducedMotion ? 0 : idx * 0.055 + 0.16,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className={cn(
                  "transition-colors duration-150",
                  isHighlighted ? "stroke-foreground/60" : "stroke-muted-foreground/45",
                )}
                strokeWidth={1.2}
                strokeDasharray="3 3"
              />
            );
          })}

          {/* Waterfall columns */}
          {columns.map((col, idx) => {
            const cx = padLeft + idx * slotW + slotW / 2;
            const x = cx - barW / 2;

            const isAnchor = col.kind === "start" || col.kind === "end";
            const topVal = isAnchor ? Math.max(col.to, yFloor) : Math.max(col.from, col.to);
            const botVal = isAnchor ? yFloor : Math.min(col.from, col.to);

            const yTop = valToY(topVal);
            const yBot = valToY(botVal);
            const rawBarH = Math.max(3, yBot - yTop);

            const isHovered = hoveredIdx === idx;
            const isDimmed = hoveredIdx !== null && hoveredIdx !== idx;

            const fillClass =
              col.kind === "start"
                ? "fill-slate-500 dark:fill-slate-400"
                : col.kind === "end"
                  ? "fill-primary"
                  : col.kind === "positive"
                    ? "fill-emerald-600 dark:fill-emerald-500"
                    : col.kind === "negative"
                      ? "fill-rose-600 dark:fill-rose-500"
                      : "fill-muted-foreground/50";

            const valueTextClass =
              col.kind === "positive"
                ? "fill-emerald-700 dark:fill-emerald-400"
                : col.kind === "negative"
                  ? "fill-rose-700 dark:fill-rose-400"
                  : col.kind === "end"
                    ? "fill-primary"
                    : "fill-foreground";

            const placeLabelBelow =
              col.kind === "negative" && yBot + 16 < baseY - 2;
            const valueLabelY = placeLabelBelow ? yBot + 13 : Math.max(14, yTop - 7);
            const [line1, line2] = splitLabelLines(col.label);
            const animStartY = col.kind === "negative" ? yTop : yBot;
            const colDelay = reducedMotion ? 0 : idx * 0.055;

            return (
              <g
                key={col.key}
                role={onStepClick ? "button" : "graphics-symbol"}
                tabIndex={0}
                aria-label={`${col.label}: ${formatBarLabel(col)}, running net ${formatCurrency(col.displayTotal, currency)}`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
                onClick={() => handleColClick(col)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleColClick(col);
                  } else if (e.key === " ") {
                    e.preventDefault();
                  }
                }}
                onKeyUp={(e) => {
                  if (e.key === " ") {
                    handleColClick(col);
                  }
                }}
                className={cn(
                  "outline-none transition-opacity duration-150",
                  onStepClick ? "cursor-pointer" : "cursor-default",
                  isDimmed && "opacity-45",
                )}
              >
                {/* Invisible generous hover/focus hit area */}
                <rect
                  x={cx - slotW / 2 + 2}
                  y={padTop - 10}
                  width={Math.max(16, slotW - 4)}
                  height={plotH + padBottom}
                  fill="transparent"
                />

                {/* Subtle column hover backdrop */}
                {isHovered && (
                  <rect
                    x={x - 5}
                    y={padTop - 4}
                    width={barW + 10}
                    height={plotH + 4}
                    rx={8}
                    className="fill-muted/55 dark:fill-muted/35"
                  />
                )}

                {/* Solid semantic bar */}
                <motion.rect
                  x={x}
                  width={barW}
                  rx={5}
                  initial={reducedMotion ? false : { y: animStartY, height: 0, opacity: 0.35 }}
                  animate={{ y: yTop, height: rawBarH, opacity: 1 }}
                  transition={{
                    duration: reducedMotion ? 0 : 0.52,
                    delay: colDelay,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className={cn(fillClass, isHovered && "brightness-105")}
                />

                {/* Paydesk signature 45° diagonal hatch overlay */}
                {rawBarH >= 6 && (
                  <motion.rect
                    x={x}
                    width={barW}
                    rx={5}
                    initial={reducedMotion ? false : { y: animStartY, height: 0, opacity: 0 }}
                    animate={{ y: yTop, height: rawBarH, opacity: 1 }}
                    transition={{
                      duration: reducedMotion ? 0 : 0.52,
                      delay: colDelay,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    fill={`url(#${uid}-hatch)`}
                  />
                )}

                {/* Subtle axis-break notch on baseline pillars when zoomed */}
                {isZoomedAxis && isAnchor && rawBarH > 22 && (
                  <path
                    d={`M ${x - 1} ${yBot - 9} L ${x + barW * 0.35} ${yBot - 12} L ${x + barW * 0.65} ${yBot - 6} L ${x + barW + 1} ${yBot - 9}`}
                    fill="none"
                    className="stroke-card"
                    strokeWidth={2.4}
                  />
                )}

                {/* Signed delta / total label */}
                <motion.text
                  x={cx}
                  initial={reducedMotion ? false : { opacity: 0, y: valueLabelY + 4 }}
                  animate={{ opacity: 1, y: valueLabelY }}
                  transition={{
                    duration: reducedMotion ? 0 : 0.32,
                    delay: reducedMotion ? 0 : colDelay + 0.18,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  textAnchor="middle"
                  className={cn("text-[11px] font-bold tabular-nums", valueTextClass)}
                >
                  {formatBarLabel(col)}
                </motion.text>

                {/* X-axis label */}
                <text
                  x={cx}
                  y={baseY + 18}
                  textAnchor="middle"
                  className={cn(
                    "text-[11px]",
                    isAnchor || isHovered
                      ? "fill-foreground font-semibold"
                      : "fill-muted-foreground font-medium",
                  )}
                >
                  <tspan x={cx} dy={0}>
                    {line1}
                  </tspan>
                  {line2 && (
                    <tspan x={cx} dy={13}>
                      {line2}
                    </tspan>
                  )}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Screen-reader semantic data table alternative */}
        <table className="sr-only">
          <caption>{title}</caption>
          <thead>
            <tr>
              <th scope="col">Driver</th>
              <th scope="col">Change</th>
              <th scope="col">Running Total</th>
            </tr>
          </thead>
          <tbody>
            {columns.map((col) => (
              <tr key={`sr-${col.key}`}>
                <th scope="row">{col.label}</th>
                <td>
                  {col.kind === "start" || col.kind === "end"
                    ? "—"
                    : formatCurrency(col.delta, currency, { signed: true })}
                </td>
                <td>{formatCurrency(col.displayTotal, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(footerNote || isZoomedAxis) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
          <span>{footerNote ?? "Hover or focus any bar to inspect exact variance drivers."}</span>
          {isZoomedAxis && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <i aria-hidden="true" className="ph ph-arrows-out-line-vertical text-xs" />
              Axis scaled from {formatAxisVal(yFloor)} to highlight variance
            </span>
          )}
        </div>
      )}
    </div>
  );

  if (embedded) return content;

  return <Card className={className}>{content}</Card>;
}
