'use client';

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Target } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnimatedNumber, MasterHrmsWidget, MasterHrmsWidgetHeader } from "../primitives";
import type { MasterHrmsQuotaPeriod } from "../types";

const SIZE = 82;
const R = 35;
const STROKE = 8.5;
const C = 2 * Math.PI * R;

export function QuotaAttainmentWidget({
  periods,
  currency = "INR",
  index = 0,
}: {
  periods: MasterHrmsQuotaPeriod[];
  currency?: string;
  index?: number;
}) {
  const [page, setPage] = useState(0);
  const delay = 0.3 + index * 0.06;
  const safePeriods = periods.length > 0 ? periods : [{ key: "quarter" as const, label: "Quarter", subtitle: "Current quarter", closed: 0, target: 100000, pace: 0.5 }];
  const safeIdx = page % safePeriods.length;
  const p = safePeriods[safeIdx];
  const safeCur = /^[A-Z]{3}$/.test(currency) ? currency : "INR";

  const attained = p.target > 0 ? p.closed / p.target : 0;
  const gap = Math.round((attained - p.pace) * 100);
  const ahead = gap >= 0;
  const color = ahead ? "var(--ios-green)" : "var(--ios-orange)";

  const a = p.pace * 2 * Math.PI - Math.PI / 2;
  const cx = SIZE / 2;
  const tick = (d: number) => [cx + Math.cos(a) * (R + d), cx + Math.sin(a) * (R + d)] as const;
  const [x1, y1] = tick(-STROKE / 2 - 3);
  const [x2, y2] = tick(STROKE / 2 + 3);

  const moneyFmt = { style: "currency" as const, currency: safeCur, notation: "compact" as const, maximumSignificantDigits: 3 };

  return (
    <MasterHrmsWidget
      size="small"
      index={index}
      label="Quota attainment"
      pressable
      onPress={() => setPage((n) => (n + 1) % safePeriods.length)}
    >
      <MasterHrmsWidgetHeader
        icon={<Target className="size-4" />}
        tint="var(--ios-green)"
        title="Quota"
        subtitle={
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={p.key}
              className="block truncate"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
            >
              {p.subtitle}
            </motion.span>
          </AnimatePresence>
        }
      />

      <div className="mt-2.5 flex items-center gap-2.5">
        <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
          <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
            <circle cx={cx} cy={cx} r={R} fill="none" stroke="var(--widget-fill-secondary)" strokeWidth={STROKE} />
            <motion.circle
              cx={cx}
              cy={cx}
              r={R}
              fill="none"
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={C}
              transform={`rotate(-90 ${cx} ${cx})`}
              initial={{ strokeDashoffset: C, stroke: color }}
              animate={{ strokeDashoffset: C * (1 - Math.min(1, Math.max(0.02, attained))), stroke: color }}
              transition={{
                strokeDashoffset: { type: "spring", stiffness: 60, damping: 16, delay },
                stroke: { duration: 0.3 },
              }}
            />
            <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: delay + 0.5, duration: 0.3 }}>
              <motion.line
                initial={false}
                animate={{ x1, y1, x2, y2 }}
                transition={{ type: "spring", stiffness: 200, damping: 24 }}
                stroke="var(--widget-surface)"
                strokeWidth={5}
                strokeLinecap="round"
              />
              <motion.line
                initial={false}
                animate={{ x1, y1, x2, y2 }}
                transition={{ type: "spring", stiffness: 200, damping: 24 }}
                stroke="var(--widget-heading)"
                strokeWidth={2}
                strokeLinecap="round"
              />
            </motion.g>
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
            <AnimatedNumber
              value={attained}
              format={{ style: "percent", maximumFractionDigits: 0 }}
              className="text-[19px] font-semibold tracking-tight"
              style={{ color: "var(--widget-heading)" }}
            />
            <span className="mt-0.5 text-[9.5px]" style={{ color: "var(--widget-tertiary)" }}>
              attained
            </span>
          </div>
        </div>

        <div className="min-w-0 flex-1 leading-tight whitespace-nowrap">
          <div className="text-[10px]" style={{ color: "var(--widget-tertiary)" }}>
            Closed won
          </div>
          <AnimatedNumber
            value={p.closed}
            format={moneyFmt}
            className="text-[16px] font-semibold tracking-tight"
            style={{ color: "var(--widget-heading)" }}
          />
          <div className="mt-1.5 text-[10px]" style={{ color: "var(--widget-tertiary)" }}>
            Target
          </div>
          <AnimatedNumber
            value={p.target}
            format={moneyFmt}
            className="text-[12.5px] font-medium"
            style={{ color: "var(--widget-secondary)" }}
          />
        </div>
      </div>

      <div className="mt-auto flex items-center justify-between pt-1">
        <span
          className={cn(
            "inline-flex items-center rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold whitespace-nowrap",
            ahead ? "mh-text-green" : "mh-text-orange"
          )}
          style={{
            backgroundColor: ahead
              ? "color-mix(in srgb, var(--ios-green) 15%, transparent)"
              : "color-mix(in srgb, var(--ios-orange) 15%, transparent)",
          }}
        >
          <AnimatedNumber value={gap} format={{ signDisplay: "always" }} suffix=" pts" />
          <span className="ml-1 font-medium">{ahead ? "ahead" : "behind"}</span>
        </span>
        <div className="flex gap-1" aria-hidden>
          {safePeriods.map((x, i) => (
            <span
              key={x.key}
              className="h-[5px] rounded-full transition-all duration-300"
              style={{
                width: i === safeIdx ? 12 : 5,
                backgroundColor: i === safeIdx ? "var(--widget-heading)" : "var(--widget-fill)",
              }}
            />
          ))}
        </div>
      </div>
    </MasterHrmsWidget>
  );
}
