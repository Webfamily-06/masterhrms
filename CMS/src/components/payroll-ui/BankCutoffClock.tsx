"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  HATCHED_TONE_STYLES,
  PaydeskHatchPattern,
  type HatchedBarTone,
} from "./HatchedBar";

export interface BankRailWindow {
  id: string;
  name: string;
  /** Subtitle / cut-off headline (e.g. "24/7", "Cut-off 14:00", "Cut-off 18:00 · No fee"). */
  cutoffLabel: string;
  /** Window opening hour in 24h decimal (default 6). */
  openHour?: number;
  /** Cut-off hour in 24h decimal (e.g. 14 for 14:00, 18 for 18:00). */
  cutoffHour: number;
  /** True for always-open instant rails (IMPS / FedNow / BI-FAST / FPS). */
  is24x7?: boolean;
  /** Fee pill label (e.g. "No fee", "Low fee", "₹5 / txn"). */
  feeBadge: string;
  /** Human settlement description (e.g. "Settles in < 30 sec", "Same-day credit"). */
  settlementWindow: string;
  tone?: HatchedBarTone;
}

export const DEFAULT_BANK_CUTOFF_RAILS: BankRailWindow[] = [
  {
    id: "instant",
    name: "Instant rail",
    cutoffLabel: "24/7",
    openHour: 6,
    cutoffHour: 18,
    is24x7: true,
    feeBadge: "Instant fee",
    settlementWindow: "Credits in < 30 sec",
    tone: "success",
  },
  {
    id: "same-day",
    name: "Same-day batch",
    cutoffLabel: "Cut-off 14:00",
    openHour: 6,
    cutoffHour: 14,
    feeBadge: "Low fee",
    settlementWindow: "Same business day",
    tone: "primary",
  },
  {
    id: "next-day",
    name: "Next-day batch",
    cutoffLabel: "Cut-off 18:00 · No fee",
    openHour: 6,
    cutoffHour: 18,
    feeBadge: "No fee",
    settlementWindow: "T+1 morning credit",
    tone: "neutral",
  },
];

export interface BankCutoffClockProps {
  title?: string;
  subtitle?: string;
  startHour?: number;
  endHour?: number;
  /**
   * Optional deterministic current time ("11:25" or Date).
   * When omitted, automatically reads live browser clock after mount (zero SSR hydration warnings).
   */
  currentTime?: string | Date;
  timezoneLabel?: string;
  rails?: BankRailWindow[];
  selectedRailId?: string;
  onSelectRail?: (rail: BankRailWindow) => void;
  headerRight?: React.ReactNode;
  embedded?: boolean;
  className?: string;
}

function parseTimeToMinutes(value: string | Date): number | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return value.getHours() * 60 + value.getMinutes();
  }
  const m = String(value).trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function formatHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function formatHourTick(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

function formatTimeRemaining(diffMinutes: number): string {
  const h = Math.floor(diffMinutes / 60);
  const m = Math.round(diffMinutes % 60);
  if (h <= 0) return `${m}m left`;
  if (m === 0) return `${h}h left`;
  return `${h}h ${m}m left`;
}

export function BankCutoffClock({
  title = "Bank cut-off clock",
  subtitle = "Settlement rail windows from 06:00 to 18:00",
  startHour = 6,
  endHour = 18,
  currentTime,
  timezoneLabel,
  rails = DEFAULT_BANK_CUTOFF_RAILS,
  selectedRailId,
  onSelectRail,
  headerRight,
  embedded = false,
  className,
}: BankCutoffClockProps) {
  const rawId = React.useId();
  const uid = React.useMemo(() => `pd-clk-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`, [rawId]);
  const reducedMotion = useReducedMotion();

  const controlledMinutes = React.useMemo(
    () => (currentTime !== undefined ? parseTimeToMinutes(currentTime) : null),
    [currentTime],
  );

  // SSR-safe live clock: null on server + first client render when uncontrolled, populated post-mount
  const [liveMinutes, setLiveMinutes] = React.useState<number | null>(null);

  React.useEffect(() => {
    if (currentTime !== undefined) return;
    const sync = () => {
      const now = new Date();
      setLiveMinutes(now.getHours() * 60 + now.getMinutes());
    };
    sync();
    const timer = window.setInterval(sync, 30_000);
    return () => window.clearInterval(timer);
  }, [currentTime]);

  const nowMinutes = controlledMinutes ?? liveMinutes;
  const totalSpanHours = Math.max(1, endHour - startHour);
  const startMinutes = startHour * 60;
  const endMinutes = endHour * 60;

  const majorTicks = React.useMemo(() => {
    const arr: number[] = [];
    const step = totalSpanHours <= 8 ? 1 : 2;
    for (let h = startHour; h <= endHour; h += step) {
      arr.push(h);
    }
    if (arr[arr.length - 1] !== endHour) arr.push(endHour);
    return arr;
  }, [startHour, endHour, totalSpanHours]);

  const nowPct =
    nowMinutes !== null
      ? Math.max(0, Math.min(100, ((nowMinutes - startMinutes) / (totalSpanHours * 60)) * 100))
      : null;

  const isBeforeWindow = nowMinutes !== null && nowMinutes < startMinutes;
  const isAfterWindow = nowMinutes !== null && nowMinutes > endMinutes;

  const content = (
    <div className={cn("space-y-4", !embedded && "p-4 sm:p-5", embedded && className)}>
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">{title}</h3>
            {nowMinutes !== null && (
              <Badge
                variant="outline"
                className="border-primary/25 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-primary"
              >
                <i aria-hidden="true" className="ph ph-clock mr-1 text-xs" />
                {formatHHMM(nowMinutes)}
                {timezoneLabel ? ` ${timezoneLabel}` : ""}
              </Badge>
            )}
          </div>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {headerRight}
      </div>

      {/* Timeline Grid */}
      <div className="space-y-2.5">
        {/* Hour ruler header (pixel-aligned with right track column on md+) */}
        <div className="hidden items-center gap-4 px-3 md:grid md:grid-cols-[210px_1fr]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Payment Rail
          </span>
          <div className="relative h-5">
            {majorTicks.map((hour) => {
              const pct = ((hour - startHour) / totalSpanHours) * 100;
              return (
                <span
                  key={`tick-${hour}`}
                  style={{ left: `${pct}%` }}
                  className={cn(
                    "absolute top-0 text-[10.5px] font-medium tabular-nums text-muted-foreground",
                    pct === 0
                      ? "translate-x-0"
                      : pct === 100
                        ? "-translate-x-full"
                        : "-translate-x-1/2",
                  )}
                >
                  {formatHourTick(hour)}
                </span>
              );
            })}
          </div>
        </div>

        {/* Rails wrapper with spanning gridlines + current-time marker */}
        <div className="relative space-y-2">
          {/* Background gridlines + live current-time line aligned with px-3 + 210px col + 16px gap */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 hidden md:block"
            style={{ left: "238px", right: "12px" }}
          >
            {majorTicks.map((hour) => {
              const pct = ((hour - startHour) / totalSpanHours) * 100;
              return (
                <div
                  key={`grid-${hour}`}
                  style={{ left: `${pct}%` }}
                  className="absolute inset-y-0 w-px bg-border/60"
                />
              );
            })}

            {nowPct !== null && (
              <motion.div
                initial={reducedMotion ? false : { opacity: 0, left: `${nowPct}%` }}
                animate={{ opacity: 1, left: `${nowPct}%` }}
                transition={{ duration: reducedMotion ? 0 : 0.55, ease: [0.22, 1, 0.36, 1] }}
                className="absolute -top-1.5 bottom-0 z-10 w-[2px] -translate-x-1/2 bg-rose-500/90 dark:bg-rose-400"
              >
                <span className="absolute -top-1 left-1/2 size-2 -translate-x-1/2 rounded-full bg-rose-500 ring-2 ring-card dark:bg-rose-400" />
              </motion.div>
            )}
          </div>

          {rails.map((rail, idx) => {
            const tone: HatchedBarTone = rail.tone ?? "primary";
            const toneStyle = HATCHED_TONE_STYLES[tone];
            const railOpen = Math.max(startHour, rail.openHour ?? startHour);
            const railClose = Math.min(endHour, rail.cutoffHour);
            const leftPct = Math.max(0, ((railOpen - startHour) / totalSpanHours) * 100);
            const widthPct = Math.max(
              2,
              Math.min(100 - leftPct, ((railClose - railOpen) / totalSpanHours) * 100),
            );
            const cutoffMinutes = rail.cutoffHour * 60;
            const isClosed = !rail.is24x7 && nowMinutes !== null && nowMinutes > cutoffMinutes;
            const remainingMins =
              !rail.is24x7 && nowMinutes !== null && nowMinutes <= cutoffMinutes
                ? cutoffMinutes - nowMinutes
                : null;
            const isSelected = selectedRailId === rail.id;
            const patternId = `${uid}-r${idx}`;

            const rowContent = (
              <div
                className={cn(
                  "grid grid-cols-1 items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors md:grid-cols-[210px_1fr] md:gap-4",
                  isSelected
                    ? "border-primary/50 bg-primary/[0.04] ring-1 ring-primary/20"
                    : "border-border/75 bg-card/80",
                  onSelectRail && "hover:border-primary/40",
                )}
              >
                {/* Left metadata */}
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-xs font-semibold text-foreground">
                      {rail.name}
                    </span>
                    <Badge
                      variant={
                        rail.feeBadge.toLowerCase().includes("no fee") ? "success" : "secondary"
                      }
                      className="px-1.5 py-0 text-[10px] font-semibold"
                    >
                      {rail.feeBadge}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span>{rail.cutoffLabel}</span>
                    {rail.is24x7 ? (
                      <span className="font-medium text-emerald-600 dark:text-emerald-400">
                        · Always open
                      </span>
                    ) : isClosed ? (
                      <span className="font-medium text-rose-600 dark:text-rose-400">
                        · Closed today
                      </span>
                    ) : remainingMins !== null ? (
                      <span className="font-medium tabular-nums text-primary">
                        · {formatTimeRemaining(remainingMins)}
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Right hatched timeline track */}
                <div className="space-y-1">
                  <div className="relative h-6 w-full overflow-hidden rounded-lg bg-muted/65 ring-1 ring-inset ring-border/60 dark:bg-muted/45">
                    {/* Hatched active rail bar */}
                    <motion.div
                      initial={
                        reducedMotion
                          ? false
                          : { left: `${leftPct}%`, width: "0%", opacity: 0.45 }
                      }
                      animate={{
                        left: `${leftPct}%`,
                        width: `${widthPct}%`,
                        opacity: isClosed ? 0.4 : 1,
                      }}
                      transition={{
                        duration: reducedMotion ? 0 : 0.65,
                        delay: reducedMotion ? 0 : idx * 0.08,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className={cn(
                        "absolute inset-y-0 overflow-hidden rounded-lg",
                        toneStyle.fillClass,
                        isClosed && "grayscale-[35%]",
                      )}
                    >
                      <svg
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 h-full w-full"
                        preserveAspectRatio="none"
                      >
                        <defs>
                          <PaydeskHatchPattern
                            id={patternId}
                            stroke="#ffffff"
                            strokeOpacity={0.22}
                            spacing={6}
                            strokeWidth={1.3}
                          />
                        </defs>
                        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
                      </svg>
                    </motion.div>

                    {/* Cut-off vertical pin inside bar track */}
                    {!rail.is24x7 && rail.cutoffHour < endHour && (
                      <motion.div
                        initial={reducedMotion ? false : { opacity: 0, left: `${leftPct + widthPct}%` }}
                        animate={{ opacity: 1, left: `${leftPct + widthPct}%` }}
                        transition={{
                          duration: reducedMotion ? 0 : 0.35,
                          delay: reducedMotion ? 0 : idx * 0.08 + 0.35,
                        }}
                        aria-hidden="true"
                        className="absolute inset-y-0 w-[2px] -translate-x-1/2 bg-foreground/55"
                      />
                    )}

                    {/* Mobile current-time hairline inside each track */}
                    {nowPct !== null && (
                      <motion.div
                        aria-hidden="true"
                        initial={reducedMotion ? false : { opacity: 0, left: `${nowPct}%` }}
                        animate={{ opacity: 1, left: `${nowPct}%` }}
                        transition={{ duration: reducedMotion ? 0 : 0.5, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute inset-y-0 z-10 w-[2px] -translate-x-1/2 bg-rose-500 md:hidden dark:bg-rose-400"
                      />
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span>{rail.settlementWindow}</span>
                    <span className="tabular-nums font-medium">
                      {rail.is24x7
                        ? "00:00–24:00"
                        : `${formatHourTick(railOpen)}–${formatHourTick(railClose)}`}
                    </span>
                  </div>
                </div>
              </div>
            );

            if (onSelectRail) {
              return (
                <button
                  key={rail.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectRail(rail)}
                  className="block w-full cursor-pointer rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
                >
                  {rowContent}
                </button>
              );
            }

            return <div key={rail.id}>{rowContent}</div>;
          })}
        </div>
      </div>

      {/* Footer note */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block size-2 rounded-full bg-rose-500 dark:bg-rose-400" />
          {nowMinutes === null
            ? "Syncing live cut-off marker…"
            : isBeforeWindow
              ? `Before banking window (${formatHHMM(nowMinutes)}) · All batches open at ${formatHourTick(startHour)}`
              : isAfterWindow
                ? `After ${formatHourTick(endHour)} batch cut-off (${formatHHMM(nowMinutes)}) · Instant rail remains open 24/7`
                : `Current time marker at ${formatHHMM(nowMinutes)}${timezoneLabel ? ` ${timezoneLabel}` : ""}`}
        </span>
        <span className="tabular-nums">
          Window: {formatHourTick(startHour)}–{formatHourTick(endHour)}
        </span>
      </div>
    </div>
  );

  if (embedded) return content;

  return <Card className={className}>{content}</Card>;
}
