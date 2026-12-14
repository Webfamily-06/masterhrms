"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

/**
 * GPU-composited Shimmer Skeleton primitive.
 * Automatically degrades to a calm static surface under `prefers-reduced-motion: reduce`.
 */
function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "mh-skeleton-shimmer rounded-md bg-muted/85 dark:bg-muted/60",
        className,
      )}
      {...props}
    />
  );
}

export interface LiveDataTransitionProps {
  isLoading: boolean;
  skeleton: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** Optional stable key to re-trigger subtle live reveal when filters/tabs swap. */
  contentKey?: string | number;
}

/**
 * Skeleton -> Live Data morph container:
 * - Exits the skeleton faster (150ms) than live data enters (260ms) so transitions feel crisp & responsive.
 * - Swaps spatial translate for a pure opacity fade under `prefers-reduced-motion: reduce`.
 */
export function LiveDataTransition({
  isLoading,
  skeleton,
  children,
  className,
  contentKey = "live",
}: LiveDataTransitionProps) {
  const reducedMotion = useReducedMotion();

  return (
    <div className={cn("w-full min-w-0", className)} aria-busy={isLoading || undefined}>
      <AnimatePresence mode="wait" initial={false}>
        {isLoading ? (
          <motion.div
            key="skeleton"
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0.1 : 0.15, ease: "easeIn" }}
            className="w-full min-w-0"
          >
            {skeleton}
          </motion.div>
        ) : (
          <motion.div
            key={`live-${contentKey}`}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: reducedMotion ? 0.14 : 0.26,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="w-full min-w-0"
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Prebuilt KPI Cards Skeleton Grid matching Master HRMS StatCard / PaydeskKpiTile geometry */
export function KpiGridSkeleton({ count = 4, className }: { count?: number; className?: string }) {
  const gridCols =
    count === 3
      ? "grid-cols-1 sm:grid-cols-3"
      : count === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4";
  return (
    <div className={cn("grid gap-4 w-full", gridCols, className)}>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-xl border border-border/80 bg-card p-4 shadow-xs space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="size-8 rounded-lg" />
          </div>
          <Skeleton className="h-7 w-32" />
          <Skeleton className="h-3 w-40" />
        </div>
      ))}
    </div>
  );
}

/** Prebuilt Data Table Skeleton matching Master HRMS table headers & row cadence */
export function TableSkeleton({
  rows = 6,
  cols = 5,
  className,
}: {
  rows?: number;
  cols?: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "w-full overflow-hidden rounded-xl border border-border/80 bg-card shadow-xs",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3 bg-muted/30">
        <Skeleton className="h-4 w-40" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-44 rounded-lg" />
          <Skeleton className="h-8 w-24 rounded-lg" />
        </div>
      </div>
      <div className="divide-y divide-border/60">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div key={rIdx} className="grid gap-4 px-4 py-3.5 items-center" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {Array.from({ length: cols }).map((__, cIdx) => (
              <div key={cIdx} className={cn("flex items-center gap-2.5", cIdx === cols - 1 && "justify-end")}>
                {cIdx === 0 && <Skeleton className="size-8 shrink-0 rounded-full" />}
                <Skeleton
                  className={cn(
                    "h-3.5",
                    cIdx === 0 ? "w-28" : cIdx === cols - 1 ? "w-16" : "w-20",
                  )}
                />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Prebuilt Chart Card Skeleton matching ApexCharts / SVG bar & area chart widgets */
export function ChartCardSkeleton({
  height = 240,
  className,
}: {
  height?: number;
  className?: string;
}) {
  const barHeights = [48, 72, 58, 88, 66, 94, 76, 62, 84, 70];
  return (
    <div
      className={cn(
        "w-full rounded-xl border border-border/80 bg-card p-5 shadow-xs space-y-4",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-1.5">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-3 w-64" />
        </div>
        <Skeleton className="h-7 w-24 rounded-full" />
      </div>
      <div
        className="flex items-end justify-between gap-2.5 pt-4 px-2"
        style={{ height }}
      >
        {barHeights.map((pct, i) => (
          <Skeleton
            key={i}
            className="flex-1 rounded-t-md"
            style={{ height: `${pct}%` }}
          />
        ))}
      </div>
    </div>
  );
}

/** Prebuilt Kanban / Drag & Drop Board Skeleton */
export function KanbanBoardSkeleton({
  columns = 4,
  cardsPerColumn = 3,
  className,
}: {
  columns?: number;
  cardsPerColumn?: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid gap-4 w-full",
        columns >= 5
          ? "grid-cols-1 md:grid-cols-3 xl:grid-cols-5"
          : columns === 3
            ? "grid-cols-1 md:grid-cols-3"
            : "grid-cols-1 md:grid-cols-2 xl:grid-cols-4",
        className,
      )}
    >
      {Array.from({ length: columns }).map((_, cIdx) => (
        <div
          key={cIdx}
          className="rounded-xl border border-border/80 bg-muted/25 p-3 space-y-3"
        >
          <div className="flex items-center justify-between px-1">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-5 w-7 rounded-full" />
          </div>
          {Array.from({ length: cardsPerColumn }).map((__, kIdx) => (
            <div
              key={kIdx}
              className="rounded-lg border border-border/75 bg-card p-3.5 shadow-2xs space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-12 rounded-full" />
              </div>
              <Skeleton className="h-3 w-full" />
              <div className="flex items-center justify-between pt-1">
                <Skeleton className="size-6 rounded-full" />
                <Skeleton className="h-3 w-16" />
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Full Workspace Page Skeleton (KPI row + chart + table) */
export function WorkspacePageSkeleton({
  kpiCount = 4,
  showChart = true,
  tableRows = 5,
}: {
  kpiCount?: number;
  showChart?: boolean;
  tableRows?: number;
}) {
  return (
    <div className="w-full min-w-0 space-y-6">
      <KpiGridSkeleton count={kpiCount} />
      {showChart && <ChartCardSkeleton height={220} />}
      <TableSkeleton rows={tableRows} />
    </div>
  );
}

export { Skeleton };
