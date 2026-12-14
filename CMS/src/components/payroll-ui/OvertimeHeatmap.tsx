"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type OvertimeCellStatus = "normal" | "leave" | "holiday" | "weekend" | "over-limit";

export interface OvertimeHeatmapCell {
  /** Day key matching dayLabels (e.g. 'Mo'..'Fr' in weekly mode, or 1..31 in monthly mode). */
  day: number | string;
  /** Overtime hours logged on this day. */
  hours: number;
  status?: OvertimeCellStatus;
  /** Optional contextual note (e.g. "Release hotfix", "Approved annual leave"). */
  note?: string;
  /** Optional formatted date label shown in hover tooltip (e.g. "Tue, 15 Dec"). */
  dateLabel?: string;
}

export interface OvertimeHeatmapRow {
  id: string;
  name: string;
  subtitle?: string;
  cells: OvertimeHeatmapCell[];
  /** Optional explicit total hours; auto-summed from cells when omitted. */
  totalHours?: number;
}

export interface OvertimeHeatmapProps {
  /** 'weekly' renders compact 5-day Mo–Fr matrix (Paydesk 01); 'monthly' renders 31-day matrix (Paydesk 02b). */
  mode?: "weekly" | "monthly";
  title?: string;
  subtitle?: string;
  rows: OvertimeHeatmapRow[];
  /** Custom column headers; defaults to Mo–Fr (weekly) or 1..daysInMonth (monthly). */
  dayLabels?: string[];
  /** Number of days in monthly mode (default 31). */
  daysInMonth?: number;
  /** Daily overtime threshold in hours above which a cell highlights rose (default 4). */
  dailyLimit?: number;
  /** Per-row total overtime threshold in hours above which total flags rose (default 70 monthly / 15 weekly). */
  rowLimit?: number;
  /** Color intensity scale (default 'primary'). */
  palette?: "primary" | "emerald";
  onCellClick?: (row: OvertimeHeatmapRow, cell: OvertimeHeatmapCell) => void;
  onRowClick?: (row: OvertimeHeatmapRow) => void;
  headerRight?: React.ReactNode;
  embedded?: boolean;
  className?: string;
}

const WEEKLY_DEFAULT_DAYS = ["Mo", "Tu", "We", "Th", "Fr"];

const PALETTE_STEPS: Record<"primary" | "emerald", [string, string, string, string, string]> = {
  primary: [
    "bg-muted/55 dark:bg-muted/35 border-border/50 text-muted-foreground/70",
    "bg-primary/15 dark:bg-primary/20 border-primary/20 text-primary",
    "bg-primary/35 dark:bg-primary/40 border-primary/30 text-primary dark:text-primary-foreground",
    "bg-primary/65 dark:bg-primary/65 border-primary/40 text-primary-foreground",
    "bg-primary dark:bg-primary border-primary text-primary-foreground",
  ],
  emerald: [
    "bg-muted/55 dark:bg-muted/35 border-border/50 text-muted-foreground/70",
    "bg-emerald-500/15 dark:bg-emerald-500/20 border-emerald-500/25 text-emerald-700 dark:text-emerald-300",
    "bg-emerald-500/35 dark:bg-emerald-500/40 border-emerald-500/35 text-emerald-900 dark:text-emerald-100",
    "bg-emerald-600/70 dark:bg-emerald-500/70 border-emerald-600/40 text-white",
    "bg-emerald-600 dark:bg-emerald-500 border-emerald-600 text-white",
  ],
};

function formatHours(h: number): string {
  if (!Number.isFinite(h) || h <= 0) return "0h";
  return `${Number(h.toFixed(1))}h`;
}

function resolveCellStyle(
  cell: OvertimeHeatmapCell | undefined,
  dailyLimit: number,
  palette: "primary" | "emerald",
): { className: string; isOver: boolean; isLeave: boolean; shortText: string } {
  const steps = PALETTE_STEPS[palette];
  if (!cell) {
    return { className: steps[0], isOver: false, isLeave: false, shortText: "" };
  }
  if (cell.status === "leave") {
    return {
      className:
        "bg-amber-500/20 dark:bg-amber-500/25 border-amber-500/45 text-amber-800 dark:text-amber-300 font-semibold",
      isOver: false,
      isLeave: true,
      shortText: "L",
    };
  }
  if (cell.status === "weekend" || cell.status === "holiday") {
    return {
      className: "bg-muted/25 dark:bg-muted/20 border-dashed border-border/45 text-muted-foreground/50",
      isOver: false,
      isLeave: false,
      shortText: "",
    };
  }

  const hrs = Math.max(0, Number(cell.hours) || 0);
  const isOver = cell.status === "over-limit" || hrs > dailyLimit;
  if (isOver) {
    return {
      className:
        "bg-rose-600 dark:bg-rose-500 border-rose-700/60 dark:border-rose-400/60 text-white font-bold shadow-2xs",
      isOver: true,
      isLeave: false,
      shortText: hrs > 0 ? String(Number(hrs.toFixed(1))) : "!",
    };
  }

  if (hrs <= 0) {
    return { className: steps[0], isOver: false, isLeave: false, shortText: "" };
  }

  const ratio = hrs / Math.max(1, dailyLimit);
  const stepIdx = ratio <= 0.25 ? 1 : ratio <= 0.5 ? 2 : ratio <= 0.75 ? 3 : 4;
  return {
    className: steps[stepIdx],
    isOver: false,
    isLeave: false,
    shortText: String(Number(hrs.toFixed(1))),
  };
}

interface HoveredInfo {
  row: OvertimeHeatmapRow;
  cell: OvertimeHeatmapCell;
  dayLabel: string;
  isOver: boolean;
}

export function OvertimeHeatmap({
  mode = "weekly",
  title,
  subtitle,
  rows,
  dayLabels,
  daysInMonth = 31,
  dailyLimit = 4,
  rowLimit,
  palette = "primary",
  onCellClick,
  onRowClick,
  headerRight,
  embedded = false,
  className,
}: OvertimeHeatmapProps) {
  const [hovered, setHovered] = React.useState<HoveredInfo | null>(null);
  const reducedMotion = useReducedMotion();

  const effectiveRowLimit = rowLimit ?? (mode === "monthly" ? 70 : 15);
  const resolvedTitle =
    title ?? (mode === "monthly" ? "Monthly Overtime Matrix" : "Weekly Overtime Intensity");

  const columns: string[] = React.useMemo(() => {
    if (dayLabels && dayLabels.length > 0) return dayLabels;
    if (mode === "monthly") {
      return Array.from({ length: Math.max(1, Math.min(31, daysInMonth)) }, (_, i) => String(i + 1));
    }
    return WEEKLY_DEFAULT_DAYS;
  }, [dayLabels, mode, daysInMonth]);

  const computedRows = React.useMemo(() => {
    return (rows || []).map((row) => {
      const map = new Map<string, OvertimeHeatmapCell>();
      row.cells.forEach((cell) => {
        map.set(String(cell.day), cell);
      });
      const summed = row.cells.reduce(
        (acc, c) => acc + (c.status === "leave" ? 0 : Math.max(0, Number(c.hours) || 0)),
        0,
      );
      const total = typeof row.totalHours === "number" ? row.totalHours : summed;
      const overCellCount = row.cells.filter(
        (c) => c.status === "over-limit" || (c.status !== "leave" && (Number(c.hours) || 0) > dailyLimit),
      ).length;
      return {
        row,
        map,
        total,
        overCellCount,
        isRowOver: total > effectiveRowLimit,
      };
    });
  }, [rows, dailyLimit, effectiveRowLimit]);

  const flaggedRowsCount = computedRows.filter((r) => r.isRowOver || r.overCellCount > 0).length;
  const grandTotalHours = computedRows.reduce((sum, r) => sum + r.total, 0);
  const steps = PALETTE_STEPS[palette];
  const isMonthly = mode === "monthly";

  const content = (
    <div
      className={cn("space-y-3", !embedded && "p-4 sm:p-5", embedded && className)}
      onKeyDown={(e) => {
        if (e.key === "Escape") setHovered(null);
      }}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              {resolvedTitle}
            </h3>
            <Badge variant="soft" className="text-[11px] tabular-nums">
              {formatHours(grandTotalHours)} total
            </Badge>
            {flaggedRowsCount > 0 && (
              <Badge
                variant="outline"
                className="border-rose-500/30 bg-rose-500/10 text-[11px] font-semibold text-rose-700 dark:text-rose-400"
              >
                <i aria-hidden="true" className="ph ph-warning mr-1 text-[11px]" />
                {flaggedRowsCount} over cap
              </Badge>
            )}
          </div>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>

        {headerRight}
      </div>

      {/* Live cell inspection bar (never clipped by scroll container) */}
      <div
        aria-live="polite"
        className="flex min-h-[30px] flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/40 px-3 py-1.5 text-xs"
      >
        {hovered ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-foreground">{hovered.row.name}</span>
              <span className="text-muted-foreground">·</span>
              <span className="font-medium text-foreground">
                {hovered.cell.dateLabel ?? (isMonthly ? `Day ${hovered.dayLabel}` : hovered.dayLabel)}
              </span>
              {hovered.cell.status === "leave" ? (
                <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                  Leave
                </Badge>
              ) : hovered.isOver ? (
                <Badge
                  variant="outline"
                  className="border-rose-500/30 bg-rose-500/15 px-1.5 py-0 text-[10px] font-semibold text-rose-700 dark:text-rose-300 tabular-nums"
                >
                  {formatHours(hovered.cell.hours)} OT · Over {dailyLimit}h cap
                </Badge>
              ) : (
                <span className="font-semibold tabular-nums text-primary">
                  {formatHours(hovered.cell.hours)} OT
                </span>
              )}
            </div>
            {hovered.cell.note && (
              <span className="truncate text-[11px] text-muted-foreground">
                {hovered.cell.note}
              </span>
            )}
          </>
        ) : (
          <span className="text-[11px] text-muted-foreground">
            Hover or focus any day cell to inspect exact overtime hours, leave, or threshold alerts.
          </span>
        )}
      </div>

      {/* Matrix Table */}
      <div className="overflow-x-auto rounded-lg border border-border/70">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-border/70 bg-muted/45">
              <th
                scope="col"
                className={cn(
                  "sticky left-0 z-10 bg-muted/95 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground backdrop-blur-xs",
                  isMonthly ? "min-w-[164px]" : "min-w-[150px]",
                )}
              >
                Employee
              </th>
              {columns.map((day) => (
                <th
                  key={`h-${day}`}
                  scope="col"
                  className={cn(
                    "text-center text-[10.5px] font-semibold tabular-nums text-muted-foreground",
                    isMonthly ? "px-0.5 py-2 min-w-[26px]" : "px-1.5 py-2",
                  )}
                >
                  {day}
                </th>
              ))}
              <th
                scope="col"
                className="sticky right-0 z-10 min-w-[68px] bg-muted/95 px-3 py-2 text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground backdrop-blur-xs"
              >
                Total
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-border/60">
            {computedRows.map(({ row, map, total, isRowOver }, rowIdx) => (
              <tr
                key={row.id}
                className="group transition-colors hover:bg-muted/30"
              >
                {/* Sticky employee name */}
                <th
                  scope="row"
                  className="sticky left-0 z-10 bg-card px-3 py-2 font-normal group-hover:bg-muted/30"
                >
                  {onRowClick ? (
                    <button
                      type="button"
                      onClick={() => onRowClick(row)}
                      className="block max-w-[160px] cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                    >
                      <div className="truncate text-xs font-semibold text-foreground hover:text-primary">
                        {row.name}
                      </div>
                      {row.subtitle && (
                        <div className="truncate text-[10.5px] text-muted-foreground">
                          {row.subtitle}
                        </div>
                      )}
                    </button>
                  ) : (
                    <div className="max-w-[160px]">
                      <div className="truncate text-xs font-semibold text-foreground">
                        {row.name}
                      </div>
                      {row.subtitle && (
                        <div className="truncate text-[10.5px] text-muted-foreground">
                          {row.subtitle}
                        </div>
                      )}
                    </div>
                  )}
                </th>

                {/* Day intensity cells */}
                {columns.map((day, colIdx) => {
                  const cell: OvertimeHeatmapCell = map.get(day) ?? {
                    day,
                    hours: 0,
                    status: "normal",
                  };
                  const visual = resolveCellStyle(cell, dailyLimit, palette);
                  const isFocused =
                    hovered?.row.id === row.id && hovered?.dayLabel === day;
                  const cellDelay = reducedMotion
                    ? 0
                    : Math.min(0.42, rowIdx * 0.025 + colIdx * (isMonthly ? 0.007 : 0.022));

                  return (
                    <td
                      key={`${row.id}-${day}`}
                      className={cn(
                        "text-center align-middle",
                        isMonthly ? "px-[2px] py-1.5" : "px-1 py-1.5",
                      )}
                    >
                      <motion.button
                        type="button"
                        aria-label={`${row.name}, ${cell.dateLabel ?? (isMonthly ? `Day ${day}` : day)}: ${cell.status === "leave" ? "On leave" : `${formatHours(cell.hours)} overtime`}${visual.isOver ? " (over limit)" : ""}`}
                        onMouseEnter={() =>
                          setHovered({ row, cell, dayLabel: day, isOver: visual.isOver })
                        }
                        onMouseLeave={() => setHovered(null)}
                        onFocus={() =>
                          setHovered({ row, cell, dayLabel: day, isOver: visual.isOver })
                        }
                        onBlur={() => setHovered(null)}
                        onClick={() => onCellClick?.(row, cell)}
                        initial={reducedMotion ? false : { opacity: 0, y: 3 }}
                        animate={{ opacity: 1, y: 0, scale: isFocused ? 1.1 : 1 }}
                        whileHover={reducedMotion ? undefined : { scale: 1.12 }}
                        whileTap={reducedMotion || !onCellClick ? undefined : { scale: 0.96 }}
                        transition={{
                          opacity: { duration: reducedMotion ? 0 : 0.24, delay: cellDelay },
                          y: {
                            duration: reducedMotion ? 0 : 0.24,
                            delay: cellDelay,
                            ease: [0.22, 1, 0.36, 1],
                          },
                          scale: { duration: reducedMotion ? 0 : 0.14, ease: [0.22, 1, 0.36, 1] },
                        }}
                        className={cn(
                          "inline-flex items-center justify-center rounded-md border text-[10px] leading-none tabular-nums transition-colors duration-150",
                          isMonthly ? "size-[22px]" : "h-7 w-full min-w-[34px] max-w-[54px]",
                          visual.className,
                          onCellClick ? "cursor-pointer" : "cursor-default",
                          isFocused && "ring-2 ring-ring ring-offset-1 ring-offset-card",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
                        )}
                      >
                        {isMonthly
                          ? visual.isLeave
                            ? "L"
                            : visual.isOver
                              ? "!"
                              : cell.hours > 0
                                ? Math.round(cell.hours)
                                : ""
                          : visual.shortText}
                      </motion.button>
                    </td>
                  );
                })}

                {/* Sticky row total */}
                <td className="sticky right-0 z-10 bg-card px-3 py-2 text-right group-hover:bg-muted/30">
                  <span
                    className={cn(
                      "inline-flex items-center justify-end gap-1 rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums",
                      isRowOver
                        ? "bg-rose-500/15 text-rose-700 ring-1 ring-rose-500/30 dark:text-rose-400"
                        : "text-foreground",
                    )}
                  >
                    {isRowOver && (
                      <i aria-hidden="true" className="ph-fill ph-warning-circle text-[11px]" />
                    )}
                    {formatHours(total)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Legend footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5 text-[11px] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span>Less</span>
            <span className="inline-flex items-center gap-1">
              {steps.map((cls, i) => (
                <span
                  key={`leg-${i}`}
                  aria-hidden="true"
                  className={cn("inline-block size-3 rounded-[3px] border", cls)}
                />
              ))}
            </span>
            <span>More</span>
          </span>

          <span className="text-border">·</span>

          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-flex size-3.5 items-center justify-center rounded-[3px] border border-amber-500/45 bg-amber-500/20 text-[8px] font-bold text-amber-800 dark:text-amber-300"
            >
              L
            </span>
            <span>Leave</span>
          </span>

          <span className="text-border">·</span>

          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block size-3 rounded-[3px] border border-rose-700/60 bg-rose-600 dark:bg-rose-500"
            />
            <span className="tabular-nums">
              Over limit (&gt; {dailyLimit}h / &gt; {effectiveRowLimit}h)
            </span>
          </span>
        </div>

        <span className="tabular-nums">
          {computedRows.length} employee{computedRows.length === 1 ? "" : "s"}
        </span>
      </div>
    </div>
  );

  if (embedded) return content;

  return <Card className={className}>{content}</Card>;
}
