"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

export type HatchedBarTone = "primary" | "success" | "amber" | "danger" | "neutral";

export interface HatchedBarSegment {
  id?: string;
  label: string;
  value: number;
  tone?: HatchedBarTone;
  formattedValue?: string;
  hint?: string;
}

export type HatchedBarHeight = number | "xs" | "sm" | "md" | "lg";

export interface HatchedBarProps {
  /** Single-value percentage (0–100). Ignored when `segments` is supplied. */
  percent?: number;
  /** Semantic color tone for single-value mode. */
  tone?: HatchedBarTone;
  /** Track height preset or explicit pixel height. */
  height?: HatchedBarHeight;
  /** Optional left-aligned label above the bar. */
  label?: string;
  /** Optional right-aligned formatted figure above the bar. */
  valueText?: string;
  /** Optional muted caption below the bar. */
  sublabel?: string;
  /** Multi-segment stacked bar items. */
  segments?: HatchedBarSegment[];
  /** Optional denominator for segment percentages (defaults to sum of segment values). */
  total?: number;
  /** Show interactive legend dots below multi-segment bars (default true when segments exist). */
  showLegend?: boolean;
  /** Formatter for raw segment values in tooltips & legend. */
  formatValue?: (value: number) => string;
  /** Overlay the signature 45deg crisp SVG diagonal hatch pattern (default true). */
  hatched?: boolean;
  /** Accessible label for screen readers. */
  ariaLabel?: string;
  className?: string;
}

const HEIGHT_PX: Record<Exclude<HatchedBarHeight, number>, number> = {
  xs: 6,
  sm: 8,
  md: 10,
  lg: 14,
};

export const HATCHED_TONE_STYLES: Record<
  HatchedBarTone,
  {
    fillClass: string;
    svgFillClass: string;
    dotClass: string;
    textClass: string;
    ringClass: string;
  }
> = {
  primary: {
    fillClass: "bg-primary",
    svgFillClass: "fill-primary",
    dotClass: "bg-primary",
    textClass: "text-primary",
    ringClass: "ring-primary/35",
  },
  success: {
    fillClass: "bg-emerald-600 dark:bg-emerald-500",
    svgFillClass: "fill-emerald-600 dark:fill-emerald-500",
    dotClass: "bg-emerald-600 dark:bg-emerald-500",
    textClass: "text-emerald-600 dark:text-emerald-400",
    ringClass: "ring-emerald-500/35",
  },
  amber: {
    fillClass: "bg-amber-500 dark:bg-amber-500",
    svgFillClass: "fill-amber-500 dark:fill-amber-500",
    dotClass: "bg-amber-500",
    textClass: "text-amber-600 dark:text-amber-400",
    ringClass: "ring-amber-500/35",
  },
  danger: {
    fillClass: "bg-rose-600 dark:bg-rose-500",
    svgFillClass: "fill-rose-600 dark:fill-rose-500",
    dotClass: "bg-rose-600 dark:bg-rose-500",
    textClass: "text-rose-600 dark:text-rose-400",
    ringClass: "ring-rose-500/35",
  },
  neutral: {
    fillClass: "bg-slate-500 dark:bg-slate-400",
    svgFillClass: "fill-slate-500 dark:fill-slate-400",
    dotClass: "bg-slate-500 dark:bg-slate-400",
    textClass: "text-muted-foreground",
    ringClass: "ring-slate-400/35",
  },
};

const DEFAULT_SEGMENT_TONES: HatchedBarTone[] = [
  "primary",
  "success",
  "amber",
  "danger",
  "neutral",
];

/**
 * Reusable `<pattern>` definition for Paydesk's signature 45° crisp 1px diagonal stripes (~18% opacity).
 * Include inside any `<svg><defs>...</defs></svg>` using a `useId()`-derived unique `id`.
 */
export function PaydeskHatchPattern({
  id,
  stroke = "#ffffff",
  strokeOpacity = 0.2,
  spacing = 6,
  strokeWidth = 1.25,
}: {
  id: string;
  stroke?: string;
  strokeOpacity?: number;
  spacing?: number;
  strokeWidth?: number;
}) {
  return (
    <pattern
      id={id}
      width={spacing}
      height={spacing}
      patternUnits="userSpaceOnUse"
      patternTransform="rotate(45)"
    >
      <line
        x1="0"
        y1="0"
        x2="0"
        y2={spacing}
        stroke={stroke}
        strokeOpacity={strokeOpacity}
        strokeWidth={strokeWidth}
      />
    </pattern>
  );
}

function HatchOverlay({ patternId }: { patternId: string }) {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      preserveAspectRatio="none"
    >
      <defs>
        <PaydeskHatchPattern id={patternId} stroke="#ffffff" strokeOpacity={0.22} spacing={6} strokeWidth={1.25} />
      </defs>
      <rect width="100%" height="100%" fill={`url(#${patternId})`} />
    </svg>
  );
}

export function HatchedBar({
  percent = 0,
  tone = "primary",
  height = "md",
  label,
  valueText,
  sublabel,
  segments,
  total,
  showLegend,
  formatValue,
  hatched = true,
  ariaLabel,
  className,
}: HatchedBarProps) {
  const rawId = React.useId();
  const basePatternId = React.useMemo(() => `pd-hatch-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`, [rawId]);
  const [activeIdx, setActiveIdx] = React.useState<number | null>(null);
  const reducedMotion = useReducedMotion();

  const trackHeight = typeof height === "number" ? Math.max(4, height) : HEIGHT_PX[height];
  const isMulti = Array.isArray(segments) && segments.length > 0;
  const shouldShowLegend = showLegend ?? isMulti;

  const normalizedSegments = React.useMemo(() => {
    if (!isMulti || !segments) return [];
    const safeValues = segments.map((s) => Math.max(0, Number(s.value) || 0));
    const sum = safeValues.reduce((acc, v) => acc + v, 0);
    const denom = typeof total === "number" && total > 0 ? total : sum;

    let runningLeft = 0;
    return segments.map((seg, idx) => {
      const safeVal = safeValues[idx];
      const pct = denom > 0 ? Math.min(100 - runningLeft, (safeVal / denom) * 100) : 0;
      const centerPct = runningLeft + pct / 2;
      runningLeft += pct;
      const segTone = seg.tone ?? DEFAULT_SEGMENT_TONES[idx % DEFAULT_SEGMENT_TONES.length];
      return {
        ...seg,
        key: seg.id ?? `${seg.label}-${idx}`,
        safeVal,
        pct,
        centerPct,
        segTone,
        displayValue:
          seg.formattedValue ??
          (formatValue ? formatValue(safeVal) : safeVal.toLocaleString("en-IN")),
      };
    });
  }, [isMulti, segments, total, formatValue]);

  const clampedPercent = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const toneStyle = HATCHED_TONE_STYLES[tone] ?? HATCHED_TONE_STYLES.primary;

  const activeSegment =
    isMulti && activeIdx !== null && normalizedSegments[activeIdx]
      ? normalizedSegments[activeIdx]
      : null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      setActiveIdx(null);
    }
  };

  return (
    <div className={cn("w-full space-y-1.5", className)} onKeyDown={handleKeyDown}>
      {(label || valueText) && (
        <div className="flex items-baseline justify-between gap-2 text-xs">
          {label ? (
            <span className="truncate font-medium text-foreground/90">{label}</span>
          ) : (
            <span />
          )}
          {valueText && (
            <span className="shrink-0 font-semibold tabular-nums text-foreground">
              {valueText}
            </span>
          )}
        </div>
      )}

      <div className="relative">
        {/* Interactive hover/focus tooltip for multi-segment mode */}
        <AnimatePresence>
          {activeSegment && (
            <motion.div
              key={activeSegment.key}
              role="tooltip"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.98 }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reducedMotion ? 0.08 : 0.14, ease: [0.22, 1, 0.36, 1] }}
              style={{
                left: `${Math.max(10, Math.min(90, activeSegment.centerPct))}%`,
              }}
              className={cn(
                "pointer-events-none absolute -top-2 z-20 -translate-x-1/2 -translate-y-full",
                "whitespace-nowrap rounded-lg border border-border/90 bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-md",
              )}
            >
              <div className="flex items-center gap-1.5 font-semibold">
                <span
                  className={cn(
                    "inline-block size-2 rounded-full",
                    HATCHED_TONE_STYLES[activeSegment.segTone].dotClass,
                  )}
                />
                <span>{activeSegment.label}</span>
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
                <span className="font-semibold text-foreground">{activeSegment.displayValue}</span>
                <span>({activeSegment.pct.toFixed(1)}%)</span>
              </div>
              {activeSegment.hint && (
                <div className="mt-0.5 text-[10px] text-muted-foreground">{activeSegment.hint}</div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Track */}
        <div
          role={isMulti ? "group" : "progressbar"}
          aria-label={ariaLabel ?? label ?? "Progress"}
          aria-valuemin={isMulti ? undefined : 0}
          aria-valuemax={isMulti ? undefined : 100}
          aria-valuenow={isMulti ? undefined : Math.round(clampedPercent)}
          style={{ height: `${trackHeight}px` }}
          className={cn(
            "relative flex w-full overflow-hidden rounded-full bg-muted/70 ring-1 ring-inset ring-border/60 dark:bg-muted/50",
            isMulti && "gap-[1.5px]",
          )}
        >
          {isMulti ? (
            normalizedSegments.map((seg, idx) => {
              if (seg.pct <= 0) return null;
              const segStyle = HATCHED_TONE_STYLES[seg.segTone];
              const isActive = activeIdx === idx;
              const isDimmed = activeIdx !== null && activeIdx !== idx;

              return (
                <motion.button
                  key={seg.key}
                  type="button"
                  aria-label={`${seg.label}: ${seg.displayValue} (${seg.pct.toFixed(1)}%)`}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onMouseLeave={() => setActiveIdx(null)}
                  onFocus={() => setActiveIdx(idx)}
                  onBlur={() => setActiveIdx(null)}
                  initial={reducedMotion ? false : { width: "0%", opacity: 0.45 }}
                  animate={{ width: `${seg.pct}%`, opacity: isDimmed ? 0.45 : 1 }}
                  transition={{
                    width: {
                      duration: reducedMotion ? 0 : 0.62,
                      delay: reducedMotion ? 0 : idx * 0.05,
                      ease: [0.22, 1, 0.36, 1],
                    },
                    opacity: { duration: reducedMotion ? 0 : 0.16 },
                  }}
                  className={cn(
                    "relative h-full shrink-0 cursor-pointer overflow-hidden",
                    "first:rounded-l-full last:rounded-r-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
                    segStyle.fillClass,
                    isActive && "brightness-105",
                  )}
                >
                  {hatched && <HatchOverlay patternId={`${basePatternId}-s${idx}`} />}
                </motion.button>
              );
            })
          ) : (
            <motion.div
              initial={reducedMotion ? false : { width: "0%", opacity: 0.65 }}
              animate={{ width: `${clampedPercent}%`, opacity: 1 }}
              transition={{
                duration: reducedMotion ? 0 : 0.65,
                ease: [0.22, 1, 0.36, 1],
              }}
              className={cn(
                "relative h-full overflow-hidden rounded-full",
                toneStyle.fillClass,
              )}
            >
              {hatched && clampedPercent > 0 && (
                <HatchOverlay patternId={`${basePatternId}-single`} />
              )}
            </motion.div>
          )}
        </div>
      </div>

      {/* Multi-segment interactive legend dots */}
      {isMulti && shouldShowLegend && (
        <ul
          role="list"
          className="flex flex-wrap items-center gap-x-3.5 gap-y-1 pt-0.5 text-[11px]"
        >
          {normalizedSegments.map((seg, idx) => {
            const segStyle = HATCHED_TONE_STYLES[seg.segTone];
            const isDimmed = activeIdx !== null && activeIdx !== idx;
            return (
              <li key={seg.key}>
                <button
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onMouseLeave={() => setActiveIdx(null)}
                  onFocus={() => setActiveIdx(idx)}
                  onBlur={() => setActiveIdx(null)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded px-1 py-0.5 text-left transition-opacity duration-150",
                    "hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isDimmed && "opacity-45",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn("inline-block size-2 shrink-0 rounded-full", segStyle.dotClass)}
                  />
                  <span className="text-muted-foreground">{seg.label}</span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {seg.displayValue}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {sublabel && (
        <p className="text-[11px] leading-snug text-muted-foreground">{sublabel}</p>
      )}
    </div>
  );
}
