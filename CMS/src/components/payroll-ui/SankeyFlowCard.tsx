"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  formatCompactCurrency,
  formatCurrency,
  type PayrollCurrencyCode,
} from "./CurrencyFormat";

export type SankeyNodeTone = "primary" | "success" | "amber" | "danger" | "sky" | "violet";

export interface SankeySourceAccount {
  label: string;
  sublabel?: string;
  accountMask?: string;
  balance: number;
}

export interface SankeyDestination {
  id: string;
  bankName: string;
  amount: number;
  transferCount: number;
  blockedCount?: number;
  blockedReason?: string;
  rail?: string;
  tone?: SankeyNodeTone;
}

export interface SankeyFlowCardProps {
  title?: string;
  subtitle?: string;
  source: SankeySourceAccount;
  destinations: SankeyDestination[];
  retainedLabel?: string;
  retainedSublabel?: string;
  /** Override retained balance; auto-computed as max(0, source.balance - outflow) when omitted. */
  retainedAmount?: number;
  currency?: PayrollCurrencyCode;
  headerRight?: React.ReactNode;
  onDestinationClick?: (dest: SankeyDestination) => void;
  embedded?: boolean;
  className?: string;
}

const DEFAULT_TONE_CYCLE: SankeyNodeTone[] = [
  "primary",
  "sky",
  "success",
  "violet",
  "amber",
];

const TONE_SVG_CLASSES: Record<
  SankeyNodeTone,
  { fill: string; stroke: string; dot: string; text: string }
> = {
  primary: {
    fill: "fill-primary",
    stroke: "stroke-primary",
    dot: "bg-primary",
    text: "text-primary",
  },
  success: {
    fill: "fill-emerald-600 dark:fill-emerald-500",
    stroke: "stroke-emerald-600 dark:stroke-emerald-500",
    dot: "bg-emerald-600 dark:bg-emerald-500",
    text: "text-emerald-600 dark:text-emerald-400",
  },
  amber: {
    fill: "fill-amber-500 dark:fill-amber-400",
    stroke: "stroke-amber-500 dark:stroke-amber-400",
    dot: "bg-amber-500",
    text: "text-amber-600 dark:text-amber-400",
  },
  danger: {
    fill: "fill-rose-600 dark:fill-rose-500",
    stroke: "stroke-rose-600 dark:stroke-rose-500",
    dot: "bg-rose-600 dark:bg-rose-500",
    text: "text-rose-600 dark:text-rose-400",
  },
  sky: {
    fill: "fill-sky-600 dark:fill-sky-500",
    stroke: "stroke-sky-600 dark:stroke-sky-500",
    dot: "bg-sky-600 dark:bg-sky-500",
    text: "text-sky-600 dark:text-sky-400",
  },
  violet: {
    fill: "fill-violet-600 dark:fill-violet-500",
    stroke: "stroke-violet-600 dark:stroke-violet-500",
    dot: "bg-violet-600 dark:bg-violet-500",
    text: "text-violet-600 dark:text-violet-400",
  },
};

interface ComputedBranch {
  id: string;
  isRetained: boolean;
  label: string;
  sublabel: string;
  amount: number;
  sharePct: number;
  transferCount?: number;
  blockedCount?: number;
  blockedReason?: string;
  rail?: string;
  tone: SankeyNodeTone | "muted";
  sy0: number;
  sy1: number;
  dy0: number;
  dy1: number;
  cardY: number;
  cardH: number;
  rawDest?: SankeyDestination;
}

function truncateText(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(1, max - 1))}…`;
}

export function SankeyFlowCard({
  title = "Where the money goes",
  subtitle,
  source,
  destinations,
  retainedLabel = "Stays in account",
  retainedSublabel = "After the run",
  retainedAmount,
  currency = "INR",
  headerRight,
  onDestinationClick,
  embedded = false,
  className,
}: SankeyFlowCardProps) {
  const rawId = React.useId();
  const uid = React.useMemo(() => `pd-sankey-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`, [rawId]);
  const [hoveredId, setHoveredId] = React.useState<string | null>(null);
  const reducedMotion = useReducedMotion();

  const safeBalance = Math.max(0, Number(source.balance) || 0);
  const totalOutflow = React.useMemo(
    () => (destinations || []).reduce((sum, d) => sum + Math.max(0, Number(d.amount) || 0), 0),
    [destinations],
  );
  const totalTransfers = React.useMemo(
    () => (destinations || []).reduce((sum, d) => sum + Math.max(0, Number(d.transferCount) || 0), 0),
    [destinations],
  );
  const totalBlocked = React.useMemo(
    () => (destinations || []).reduce((sum, d) => sum + Math.max(0, Number(d.blockedCount) || 0), 0),
    [destinations],
  );

  const computedRetained =
    typeof retainedAmount === "number" && Number.isFinite(retainedAmount)
      ? Math.max(0, retainedAmount)
      : Math.max(0, safeBalance - totalOutflow);
  const shortfall = Math.max(0, totalOutflow - safeBalance);

  // Geometry constants
  const viewWidth = 860;
  const leftCardX = 12;
  const leftCardW = 212;
  const sourceBarX = leftCardX + leftCardW + 4; // 228
  const sourceBarW = 10;
  const ribbonStartX = sourceBarX + sourceBarW; // 238
  const ribbonEndX = 524;
  const destBarX = ribbonEndX;
  const destBarW = 8;
  const destCardX = destBarX + destBarW + 8; // 540
  const destCardW = viewWidth - destCardX - 12; // 308

  const rowCardH = 54;
  const rowGap = 12;
  const topPad = 14;
  const bottomPad = 14;

  const branchCount = (destinations?.length || 0) + 1; // +1 for retained branch
  const viewHeight = Math.max(
    244,
    topPad + bottomPad + branchCount * rowCardH + Math.max(0, branchCount - 1) * rowGap,
  );

  const sourceTop = topPad + 8;
  const sourceHeight = viewHeight - topPad - bottomPad - 16;

  const branches: ComputedBranch[] = React.useMemo(() => {
    const rawItems = [
      ...(destinations || []).map((d, idx) => ({
        id: d.id || `dest-${idx}`,
        isRetained: false,
        label: d.bankName,
        sublabel: `${d.transferCount} transfer${d.transferCount === 1 ? "" : "s"}${d.rail ? ` · ${d.rail}` : ""}`,
        amount: Math.max(0, Number(d.amount) || 0),
        transferCount: d.transferCount,
        blockedCount: d.blockedCount,
        blockedReason: d.blockedReason,
        rail: d.rail,
        tone: (d.tone ?? DEFAULT_TONE_CYCLE[idx % DEFAULT_TONE_CYCLE.length]) as SankeyNodeTone | "muted",
        rawDest: d,
      })),
      {
        id: "__retained__",
        isRetained: true,
        label: retainedLabel,
        sublabel: shortfall > 0 ? "Funding shortfall" : retainedSublabel,
        amount: computedRetained,
        transferCount: undefined,
        blockedCount: undefined,
        blockedReason: undefined,
        rail: undefined,
        tone: "muted" as const,
        rawDest: undefined,
      },
    ];

    const denom = Math.max(1, safeBalance, totalOutflow + computedRetained);
    const minSliceH = 8;
    const sliceGap = 3;
    const usableSourceH = Math.max(
      rawItems.length * minSliceH,
      sourceHeight - Math.max(0, rawItems.length - 1) * sliceGap,
    );

    // Proportional slice heights with minimum visible thickness
    const rawWeights = rawItems.map((item) =>
      item.amount > 0 ? Math.max(minSliceH, (item.amount / denom) * usableSourceH) : minSliceH,
    );
    const weightSum = rawWeights.reduce((a, b) => a + b, 0) || 1;
    const scale = usableSourceH / weightSum;

    let cursorY = sourceTop;
    return rawItems.map((item, idx) => {
      const h = Math.max(5, rawWeights[idx] * scale);
      const sy0 = cursorY;
      const sy1 = cursorY + h;
      cursorY = sy1 + sliceGap;

      const cardY = topPad + idx * (rowCardH + rowGap);
      const targetBandH = Math.min(rowCardH - 12, Math.max(8, h));
      const dy0 = cardY + (rowCardH - targetBandH) / 2;
      const dy1 = dy0 + targetBandH;

      return {
        ...item,
        sharePct: denom > 0 ? (item.amount / denom) * 100 : 0,
        sy0,
        sy1,
        dy0,
        dy1,
        cardY,
        cardH: rowCardH,
      };
    });
  }, [
    destinations,
    retainedLabel,
    retainedSublabel,
    computedRetained,
    shortfall,
    safeBalance,
    totalOutflow,
    sourceTop,
    sourceHeight,
  ]);

  const activeBranch = hoveredId ? branches.find((b) => b.id === hoveredId) ?? null : null;
  const cx = (ribbonStartX + ribbonEndX) / 2;

  const content = (
    <div
      className={cn("space-y-3", !embedded && "p-4 sm:p-5", embedded && className)}
      onKeyDown={(e) => {
        if (e.key === "Escape") setHoveredId(null);
      }}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">{title}</h3>
            <Badge variant="soft" className="text-[11px] tabular-nums">
              {totalTransfers} transfer{totalTransfers === 1 ? "" : "s"}
            </Badge>
            {totalBlocked > 0 && (
              <Badge variant="warning" className="text-[11px] tabular-nums">
                <i aria-hidden="true" className="ph ph-warning mr-1 text-[11px]" />
                {totalBlocked} blocked
              </Badge>
            )}
          </div>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>

        {headerRight}
      </div>

      {shortfall > 0 && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
        >
          <i aria-hidden="true" className="ph ph-warning-circle text-sm" />
          <span>
            Funding balance is short by{" "}
            <strong className="tabular-nums">{formatCurrency(shortfall, currency)}</strong> to
            settle all scheduled bank batches.
          </span>
        </div>
      )}

      {/* Interactive SVG Sankey Flow */}
      <div className="overflow-x-auto">
        <svg
          role="img"
          aria-label={`${title}: ${formatCurrency(safeBalance, currency)} from ${source.label} distributed across ${destinations.length} bank destinations`}
          viewBox={`0 0 ${viewWidth} ${viewHeight}`}
          className="block h-auto w-full min-w-[660px] select-none"
        >
          {/* Left Funding Account Card */}
          <defs>
            <clipPath id={`${uid}-flow`}>
              <motion.rect
                x={ribbonStartX}
                y={0}
                height={viewHeight}
                initial={reducedMotion ? false : { width: 0 }}
                animate={{ width: ribbonEndX - ribbonStartX + 2 }}
                transition={{
                  duration: reducedMotion ? 0 : 0.68,
                  delay: reducedMotion ? 0 : 0.08,
                  ease: [0.22, 1, 0.36, 1],
                }}
              />
            </clipPath>
          </defs>
          <motion.g
            initial={reducedMotion ? false : { opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.38, ease: [0.22, 1, 0.36, 1] }}
          >
            <rect
              x={leftCardX}
              y={sourceTop}
              width={leftCardW}
              height={sourceHeight}
              rx={12}
              className="fill-muted/45 stroke-border/80 dark:fill-muted/30"
              strokeWidth={1}
            />
            <text
              x={leftCardX + 16}
              y={sourceTop + 26}
              className="fill-muted-foreground text-[10px] font-semibold uppercase tracking-wider"
            >
              Funding Account
            </text>
            <text
              x={leftCardX + 16}
              y={sourceTop + 48}
              className="fill-foreground text-[13px] font-bold"
            >
              {truncateText(source.label, 22)}
            </text>
            {(source.accountMask || source.sublabel) && (
              <text
                x={leftCardX + 16}
                y={sourceTop + 65}
                className="fill-muted-foreground text-[11px] tabular-nums"
              >
                {truncateText(source.accountMask ?? source.sublabel ?? "", 26)}
              </text>
            )}

            <line
              x1={leftCardX + 16}
              y1={sourceTop + sourceHeight - 76}
              x2={leftCardX + leftCardW - 16}
              y2={sourceTop + sourceHeight - 76}
              className="stroke-border/80"
              strokeWidth={1}
            />

            <text
              x={leftCardX + 16}
              y={sourceTop + sourceHeight - 56}
              className="fill-muted-foreground text-[10px] font-semibold uppercase tracking-wider"
            >
              Available Balance
            </text>
            <text
              x={leftCardX + 16}
              y={sourceTop + sourceHeight - 33}
              className="fill-foreground text-[18px] font-bold tabular-nums"
            >
              {formatCompactCurrency(safeBalance, currency)}
            </text>
            <text
              x={leftCardX + 16}
              y={sourceTop + sourceHeight - 16}
              className="fill-muted-foreground text-[10.5px] tabular-nums"
            >
              Disbursing {formatCompactCurrency(totalOutflow, currency)}
            </text>
          </motion.g>

          {/* Ribbons + Source Slices + Right Destination Cards */}
          {branches.map((branch, branchIdx) => {
            const isHovered = hoveredId === branch.id;
            const isDimmed = hoveredId !== null && hoveredId !== branch.id;
            const isMuted = branch.tone === "muted";
            const toneClasses = isMuted ? null : TONE_SVG_CLASSES[branch.tone as SankeyNodeTone];

            const ribbonD = [
              `M ${ribbonStartX} ${branch.sy0}`,
              `C ${cx} ${branch.sy0}, ${cx} ${branch.dy0}, ${ribbonEndX} ${branch.dy0}`,
              `L ${ribbonEndX} ${branch.dy1}`,
              `C ${cx} ${branch.dy1}, ${cx} ${branch.sy1}, ${ribbonStartX} ${branch.sy1}`,
              "Z",
            ].join(" ");

            const midPathD = `M ${ribbonStartX} ${(branch.sy0 + branch.sy1) / 2} C ${cx} ${(branch.sy0 + branch.sy1) / 2}, ${cx} ${(branch.dy0 + branch.dy1) / 2}, ${ribbonEndX} ${(branch.dy0 + branch.dy1) / 2}`;

            const canClick = Boolean(!branch.isRetained && branch.rawDest && onDestinationClick);
            const hasBlocked = (branch.blockedCount ?? 0) > 0;

            return (
              <g
                key={branch.id}
                role={canClick ? "button" : "graphics-symbol"}
                tabIndex={0}
                aria-label={`${branch.label}: ${formatCurrency(branch.amount, currency)} (${branch.sharePct.toFixed(1)}%)${hasBlocked ? `, ${branch.blockedCount} blocked` : ""}`}
                onMouseEnter={() => setHoveredId(branch.id)}
                onMouseLeave={() => setHoveredId(null)}
                onFocus={() => setHoveredId(branch.id)}
                onBlur={() => setHoveredId(null)}
                onClick={() => {
                  if (canClick && branch.rawDest) {
                    onDestinationClick?.(branch.rawDest);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && canClick && branch.rawDest) {
                    e.preventDefault();
                    onDestinationClick?.(branch.rawDest);
                  } else if (e.key === " " && canClick) {
                    e.preventDefault();
                  }
                }}
                onKeyUp={(e) => {
                  if (e.key === " " && canClick && branch.rawDest) {
                    onDestinationClick?.(branch.rawDest);
                  }
                }}
                className={cn(
                  "outline-none transition-opacity duration-150",
                  canClick ? "cursor-pointer" : "cursor-default",
                )}
              >
                {/* Left source bar segment */}
                <motion.rect
                  x={sourceBarX}
                  width={sourceBarW}
                  rx={3}
                  initial={
                    reducedMotion
                      ? false
                      : { opacity: 0, y: branch.sy0, height: 0 }
                  }
                  animate={{
                    opacity: isDimmed ? 0.3 : 1,
                    y: branch.sy0,
                    height: Math.max(4, branch.sy1 - branch.sy0),
                  }}
                  transition={{
                    y: {
                      duration: reducedMotion ? 0 : 0.42,
                      delay: reducedMotion ? 0 : branchIdx * 0.045,
                      ease: [0.22, 1, 0.36, 1],
                    },
                    height: {
                      duration: reducedMotion ? 0 : 0.42,
                      delay: reducedMotion ? 0 : branchIdx * 0.045,
                      ease: [0.22, 1, 0.36, 1],
                    },
                    opacity: {
                      duration: reducedMotion ? 0 : 0.16,
                      delay: hoveredId !== null || reducedMotion ? 0 : branchIdx * 0.045,
                    },
                  }}
                  className={cn(
                    isMuted
                      ? "fill-muted-foreground/35"
                      : toneClasses?.fill,
                  )}
                />

                {/* Cubic Bezier ribbon */}
                <motion.path
                  clipPath={`url(#${uid}-flow)`}
                  initial={false}
                  animate={{
                    d: ribbonD,
                    fillOpacity: isHovered
                      ? isMuted
                        ? 0.36
                        : 0.48
                      : isDimmed
                        ? 0.07
                        : isMuted
                          ? 0.16
                          : 0.22,
                  }}
                  transition={{
                    d: { duration: reducedMotion ? 0 : 0.48, ease: [0.22, 1, 0.36, 1] },
                    fillOpacity: { duration: reducedMotion ? 0 : 0.16 },
                  }}
                  className={cn(
                    isMuted ? "fill-muted-foreground" : toneClasses?.fill,
                  )}
                />

                {/* Active ribbon center highlight hairline */}
                {isHovered && (
                  <motion.path
                    d={midPathD}
                    fill="none"
                    initial={reducedMotion ? false : { pathLength: 0, opacity: 0.4 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: reducedMotion ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
                    className={isMuted ? "stroke-muted-foreground/60" : toneClasses?.stroke}
                    strokeWidth={1.75}
                    strokeDasharray={isMuted ? "4 3" : undefined}
                  />
                )}

                {/* Right destination anchor pill */}
                <motion.rect
                  x={destBarX}
                  width={destBarW}
                  rx={3}
                  initial={
                    reducedMotion
                      ? false
                      : { opacity: 0, y: branch.dy0, height: 0 }
                  }
                  animate={{
                    opacity: isDimmed ? 0.35 : 1,
                    y: branch.dy0,
                    height: Math.max(6, branch.dy1 - branch.dy0),
                  }}
                  transition={{
                    y: {
                      duration: reducedMotion ? 0 : 0.42,
                      delay: reducedMotion ? 0 : branchIdx * 0.055 + 0.18,
                      ease: [0.22, 1, 0.36, 1],
                    },
                    height: {
                      duration: reducedMotion ? 0 : 0.42,
                      delay: reducedMotion ? 0 : branchIdx * 0.055 + 0.18,
                      ease: [0.22, 1, 0.36, 1],
                    },
                    opacity: {
                      duration: reducedMotion ? 0 : 0.16,
                      delay: hoveredId !== null || reducedMotion ? 0 : branchIdx * 0.055 + 0.18,
                    },
                  }}
                  className={cn(
                    isMuted ? "fill-muted-foreground/40" : toneClasses?.fill,
                  )}
                />

                {/* Destination card group */}
                <motion.g
                  initial={reducedMotion ? false : { opacity: 0, x: 8 }}
                  animate={{ opacity: isDimmed ? 0.55 : 1, x: 0 }}
                  transition={{
                    x: {
                      duration: reducedMotion ? 0 : 0.4,
                      delay: reducedMotion ? 0 : branchIdx * 0.055 + 0.2,
                      ease: [0.22, 1, 0.36, 1],
                    },
                    opacity: {
                      duration: reducedMotion ? 0 : 0.16,
                      delay: hoveredId !== null || reducedMotion ? 0 : branchIdx * 0.055 + 0.2,
                    },
                  }}
                >
                  {/* Destination card container */}
                  <rect
                    x={destCardX}
                    y={branch.cardY}
                    width={destCardW}
                    height={branch.cardH}
                    rx={10}
                    className={cn(
                      "transition-colors duration-150",
                      isMuted
                        ? "fill-muted/35 dark:fill-muted/25"
                        : "fill-card",
                      isHovered
                        ? isMuted
                          ? "stroke-muted-foreground/60"
                          : "stroke-primary/60"
                        : "stroke-border/80",
                    )}
                    strokeWidth={isHovered ? 1.5 : 1}
                    strokeDasharray={isMuted ? "4 3" : undefined}
                  />

                  {/* Destination bank name */}
                  <text
                    x={destCardX + 14}
                    y={branch.cardY + 23}
                    className={cn(
                      "text-[12.5px] font-semibold",
                      isMuted ? "fill-muted-foreground" : "fill-foreground",
                    )}
                  >
                    {truncateText(branch.label, hasBlocked ? 15 : 23)}
                  </text>

                  {/* Blocked warning pill badge inside destination card */}
                  {hasBlocked && (
                    <g transform={`translate(${destCardX + 136}, ${branch.cardY + 11})`}>
                      <rect
                        x={0}
                        y={0}
                        width={64}
                        height={17}
                        rx={8.5}
                        className="fill-amber-500/15 stroke-amber-500/40"
                        strokeWidth={1}
                      />
                      <text
                        x={32}
                        y={11.5}
                        textAnchor="middle"
                        className="fill-amber-700 text-[9.5px] font-semibold tabular-nums dark:fill-amber-400"
                      >
                        {branch.blockedCount} blocked
                      </text>
                    </g>
                  )}

                  {/* Transfer count / sublabel */}
                  <text
                    x={destCardX + 14}
                    y={branch.cardY + 40}
                    className="fill-muted-foreground text-[11px]"
                  >
                    {truncateText(branch.sublabel, 30)}
                  </text>

                  {/* Right-aligned exact amount */}
                  <text
                    x={destCardX + destCardW - 14}
                    y={branch.cardY + 23}
                    textAnchor="end"
                    className={cn(
                      "text-[13px] font-bold tabular-nums",
                      isMuted ? "fill-muted-foreground" : "fill-foreground",
                    )}
                  >
                    {formatCompactCurrency(branch.amount, currency)}
                  </text>

                  {/* Share of funding balance */}
                  <text
                    x={destCardX + destCardW - 14}
                    y={branch.cardY + 40}
                    textAnchor="end"
                    className="fill-muted-foreground text-[10.5px] tabular-nums"
                  >
                    {branch.sharePct.toFixed(1)}% of funds
                  </text>
                </motion.g>
              </g>
            );
          })}
        </svg>

        {/* Screen-reader data table alternative */}
        <table className="sr-only">
          <caption>{title}</caption>
          <thead>
            <tr>
              <th scope="col">Destination</th>
              <th scope="col">Transfers</th>
              <th scope="col">Amount</th>
              <th scope="col">Share</th>
            </tr>
          </thead>
          <tbody>
            {branches.map((b) => (
              <tr key={`sr-${b.id}`}>
                <th scope="row">{b.label}</th>
                <td>{b.transferCount ?? "—"}</td>
                <td>{formatCurrency(b.amount, currency)}</td>
                <td>{b.sharePct.toFixed(1)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Live hover detail bar */}
      <div className="flex min-h-[28px] flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-xs text-muted-foreground">
        {activeBranch ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "size-2 rounded-full",
                  activeBranch.tone === "muted"
                    ? "bg-muted-foreground/50"
                    : TONE_SVG_CLASSES[activeBranch.tone as SankeyNodeTone].dot,
                )}
              />
              <span className="font-semibold text-foreground">{activeBranch.label}</span>
              <span className="tabular-nums font-semibold text-foreground">
                {formatCurrency(activeBranch.amount, currency)}
              </span>
              <span className="tabular-nums">({activeBranch.sharePct.toFixed(1)}%)</span>
              {activeBranch.blockedReason && (
                <span className="text-amber-700 dark:text-amber-400">
                  · {activeBranch.blockedReason}
                </span>
              )}
            </div>
            <span className="text-[11px]">{activeBranch.sublabel}</span>
          </>
        ) : (
          <>
            <span>Hover or focus any flow ribbon to inspect exact settlement totals.</span>
            <span className="tabular-nums">
              Remaining after run:{" "}
              <strong className="text-foreground">
                {formatCurrency(computedRetained, currency)}
              </strong>
            </span>
          </>
        )}
      </div>
    </div>
  );

  if (embedded) return content;

  return <Card className={className}>{content}</Card>;
}
