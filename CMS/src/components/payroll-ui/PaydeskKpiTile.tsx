"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, animate, motion, useReducedMotion } from "motion/react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LiveDataTransition, Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  HatchedBar,
  type HatchedBarHeight,
  type HatchedBarSegment,
  type HatchedBarTone,
} from "./HatchedBar";

export type PaydeskDeltaTone = "success" | "danger" | "warning" | "info" | "neutral";

export interface PaydeskKpiDelta {
  value: string;
  tone?: PaydeskDeltaTone;
  label?: string;
}

export interface PaydeskKpiProgress {
  percent?: number;
  tone?: HatchedBarTone;
  height?: HatchedBarHeight;
  segments?: HatchedBarSegment[];
  total?: number;
  label?: string;
  valueText?: string;
  showLegend?: boolean;
}

export interface PaydeskKpiTileProps {
  /** Uppercase micro label shown above the display figure. */
  label: string;
  /** Primary display figure (rendered in tabular-nums). */
  value: React.ReactNode;
  /** Optional delta pill (e.g. "+2.6%", "−1.4%", or structured delta). */
  delta?: string | PaydeskKpiDelta;
  /** Explicit override for delta pill semantic color. */
  deltaTone?: PaydeskDeltaTone;
  /** When true, negative deltas render green (e.g. overtime or deductions down). */
  invertDeltaTone?: boolean;
  /** Benchmark, cap, or contextual subtitle line (e.g. "Budget ₹12.0 L/mo"). */
  benchmark?: React.ReactNode;
  /** Optional inline Paydesk HatchedBar beneath the KPI figure. */
  progress?: PaydeskKpiProgress;
  /** Optional icon (Phosphor class name like "ph ph-wallet" or ReactNode). */
  icon?: React.ReactNode | string;
  /** Optional click-through URL — renders native <Link> with chevron affordance. */
  href?: string;
  /** Optional click callback — renders native <button> with chevron affordance. */
  onClick?: () => void;
  /** Show skeleton placeholder while loading. */
  isLoading?: boolean;
  /** Highlight active/selected KPI filter tile. */
  active?: boolean;
  className?: string;
}

function inferDeltaTone(raw: string, invert?: boolean): PaydeskDeltaTone {
  const trimmed = raw.trim();
  if (trimmed.startsWith("+")) return invert ? "danger" : "success";
  if (trimmed.startsWith("-") || trimmed.startsWith("\u2212")) {
    return invert ? "success" : "danger";
  }
  return "neutral";
}

function getDeltaClasses(tone: PaydeskDeltaTone): string {
  switch (tone) {
    case "success":
      return "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";
    case "danger":
      return "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-400";
    case "warning":
      return "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-400";
    case "info":
      return "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-400";
    case "neutral":
    default:
      return "border-border/80 bg-muted/70 text-muted-foreground";
  }
}

interface ParsedKpiToken {
  prefix: string;
  sign: string;
  target: number;
  decimals: number;
  hasCommas: boolean;
  suffix: string;
}

function parseKpiString(raw: string): ParsedKpiToken | null {
  const match = raw.match(/^([^0-9+\-\u2212]*)([+\-\u2212]?)(\d[\d,]*(?:\.\d+)?)(.*)$/);
  if (!match) return null;
  const [, prefix, sign, numericPart, suffix] = match;
  // Do not tween ratios, timestamps, dates, or multi-number labels (e.g. "14:30", "3 / 12", "2h 15m")
  if (/\d/.test(suffix) || /\d/.test(prefix) || /^[:/-]/.test(suffix.trim())) {
    return null;
  }
  const cleanNum = numericPart.replace(/,/g, "");
  const parsed = Number(cleanNum);
  if (!Number.isFinite(parsed)) return null;
  const dotIdx = cleanNum.indexOf(".");
  const decimals = dotIdx >= 0 ? cleanNum.length - dotIdx - 1 : 0;
  return {
    prefix,
    sign,
    target: sign === "-" || sign === "\u2212" ? -parsed : parsed,
    decimals,
    hasCommas: numericPart.includes(","),
    suffix,
  };
}

function formatKpiNumber(val: number, token: ParsedKpiToken): string {
  const abs = Math.abs(val);
  const signStr =
    val < -1e-9
      ? token.sign === "\u2212"
        ? "\u2212"
        : "-"
      : token.sign === "+" && val > 1e-9
        ? "+"
        : "";
  const formatted = token.hasCommas
    ? abs.toLocaleString("en-IN", {
        minimumFractionDigits: token.decimals,
        maximumFractionDigits: token.decimals,
      })
    : abs.toFixed(token.decimals);
  return `${token.prefix}${signStr}${formatted}${token.suffix}`;
}

function AnimatedKpiValue({
  value,
  fromSkeleton,
}: {
  value: React.ReactNode;
  fromSkeleton: boolean;
}) {
  const reducedMotion = useReducedMotion();
  const numericToken = React.useMemo(() => {
    if (typeof value === "number" && Number.isFinite(value)) {
      const decimals = Number.isInteger(value) ? 0 : 1;
      return {
        prefix: "",
        sign: value < 0 ? "-" : "",
        target: value,
        decimals,
        hasCommas: Math.abs(value) >= 1000,
        suffix: "",
      } satisfies ParsedKpiToken;
    }
    if (typeof value === "string") {
      return parseKpiString(value);
    }
    return null;
  }, [value]);

  const [displayText, setDisplayText] = React.useState<string | null>(
    numericToken ? formatKpiNumber(numericToken.target, numericToken) : null,
  );
  const prevTargetRef = React.useRef<number | null>(
    numericToken ? (fromSkeleton ? numericToken.target * 0.65 : numericToken.target) : null,
  );

  React.useEffect(() => {
    if (!numericToken) {
      setDisplayText(null);
      prevTargetRef.current = null;
      return;
    }

    const nextTarget = numericToken.target;
    if (reducedMotion) {
      setDisplayText(formatKpiNumber(nextTarget, numericToken));
      prevTargetRef.current = nextTarget;
      return;
    }

    const startVal =
      prevTargetRef.current !== null ? prevTargetRef.current : nextTarget;

    if (Math.abs(startVal - nextTarget) < 1e-6) {
      setDisplayText(formatKpiNumber(nextTarget, numericToken));
      prevTargetRef.current = nextTarget;
      return;
    }

    const controls = animate(startVal, nextTarget, {
      duration: 0.46,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        setDisplayText(formatKpiNumber(latest, numericToken));
      },
      onComplete: () => {
        setDisplayText(formatKpiNumber(nextTarget, numericToken));
        prevTargetRef.current = nextTarget;
      },
    });

    return () => {
      controls.stop();
      prevTargetRef.current = nextTarget;
    };
  }, [numericToken, reducedMotion]);

  if (numericToken && displayText !== null) {
    return (
      <motion.span
        initial={reducedMotion ? false : { opacity: 0.25, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reducedMotion ? 0 : 0.26, ease: [0.22, 1, 0.36, 1] }}
        className="inline-block text-2xl font-bold leading-none tracking-tight tabular-nums text-foreground"
      >
        {displayText}
      </motion.span>
    );
  }

  const keyStr =
    typeof value === "string" || typeof value === "number" ? String(value) : "node";

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span
        key={keyStr}
        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 5 }}
        animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reducedMotion ? 0.1 : 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="inline-block text-2xl font-bold leading-none tracking-tight tabular-nums text-foreground"
      >
        {value}
      </motion.span>
    </AnimatePresence>
  );
}

export function PaydeskKpiTile({
  label,
  value,
  delta,
  deltaTone,
  invertDeltaTone = false,
  benchmark,
  progress,
  icon,
  href,
  onClick,
  isLoading = false,
  active = false,
  className,
}: PaydeskKpiTileProps) {
  const isInteractive = Boolean(href || onClick);
  const wasLoadingRef = React.useRef(isLoading);
  const [fromSkeleton, setFromSkeleton] = React.useState(false);

  React.useEffect(() => {
    if (wasLoadingRef.current && !isLoading) {
      setFromSkeleton(true);
    }
    wasLoadingRef.current = isLoading;
  }, [isLoading]);

  const resolvedDelta: { value: string; tone: PaydeskDeltaTone; label?: string } | null =
    React.useMemo(() => {
      if (!delta) return null;
      if (typeof delta === "string") {
        return {
          value: delta,
          tone: deltaTone ?? inferDeltaTone(delta, invertDeltaTone),
        };
      }
      return {
        value: delta.value,
        tone: delta.tone ?? deltaTone ?? inferDeltaTone(delta.value, invertDeltaTone),
        label: delta.label,
      };
    }, [delta, deltaTone, invertDeltaTone]);

  const cardInner = (
    <Card
      className={cn(
        "relative flex h-full flex-col justify-between gap-3 p-4 transition-all duration-150",
        isInteractive &&
          "group-hover:border-primary/40 group-hover:shadow-sm group-focus-visible:border-primary/60",
        active && "border-primary/60 ring-1 ring-primary/25",
        className,
      )}
    >
      <div className="space-y-2">
        {/* Micro label row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {icon && (
              <span
                aria-hidden="true"
                className="inline-flex size-5 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"
              >
                {typeof icon === "string" ? <i className={cn(icon, "text-xs")} /> : icon}
              </span>
            )}
            <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {label}
            </span>
          </div>

          {isInteractive && (
            <i
              aria-hidden="true"
              className="ph ph-caret-right shrink-0 text-xs text-muted-foreground/70 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary"
            />
          )}
        </div>

        {/* Display figure + delta pill */}
        <LiveDataTransition
          isLoading={isLoading}
          skeleton={
            <div className="space-y-2 py-0.5">
              <Skeleton className="h-7 w-28" />
              <Skeleton className="h-3.5 w-24" />
            </div>
          }
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-baseline gap-2">
              <AnimatedKpiValue value={value} fromSkeleton={fromSkeleton} />
              {resolvedDelta && (
                <span className="inline-flex items-center gap-1">
                  <Badge
                    variant="outline"
                    className={cn(
                      "rounded-md px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums",
                      getDeltaClasses(resolvedDelta.tone),
                    )}
                  >
                    {resolvedDelta.value}
                  </Badge>
                  {resolvedDelta.label && (
                    <span className="text-[11px] text-muted-foreground">
                      {resolvedDelta.label}
                    </span>
                  )}
                </span>
              )}
            </div>

            {benchmark && (
              <div className="truncate text-xs leading-snug text-muted-foreground tabular-nums">
                {benchmark}
              </div>
            )}
          </div>
        </LiveDataTransition>
      </div>

      {progress && !isLoading && (
        <HatchedBar
          percent={progress.percent}
          tone={progress.tone ?? "primary"}
          height={progress.height ?? "sm"}
          segments={progress.segments}
          total={progress.total}
          label={progress.label}
          valueText={progress.valueText}
          showLegend={progress.showLegend ?? false}
          ariaLabel={`${label} progress`}
        />
      )}
    </Card>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="group block h-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background"
      >
        {cardInner}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="group block h-full w-full cursor-pointer rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background"
      >
        {cardInner}
      </button>
    );
  }

  return cardInner;
}
