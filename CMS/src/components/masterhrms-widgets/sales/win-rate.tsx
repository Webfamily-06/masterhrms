'use client';

import { motion } from "motion/react";
import { useState } from "react";
import { ArrowDown, ArrowUp, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnimatedNumber, MasterHrmsWidget, MasterHrmsWidgetHeader } from "../primitives";
import type { MasterHrmsWinRateSegment } from "../types";

type SegKey = "All" | "SMB" | "Ent";
const KEYS: SegKey[] = ["All", "SMB", "Ent"];
const N = 40;
const COLS = 10;

export function WinRateWidget({
  subtitle,
  segments,
  index = 0,
}: {
  subtitle: string;
  segments: Record<SegKey, MasterHrmsWinRateSegment>;
  index?: number;
}) {
  const delay = 0.3 + index * 0.06;
  const [seg, setSeg] = useState<SegKey>("All");
  const [changed, setChanged] = useState(false);

  const s = segments[seg] || { won: 0, total: 0, deltaPts: 0 };
  const rate = s.total > 0 ? s.won / s.total : 0;
  const filledDots = Math.round(rate * N);
  const up = s.deltaPts >= 0;

  return (
    <MasterHrmsWidget size="small" index={index} label="Win rate">
      <MasterHrmsWidgetHeader
        icon={<Trophy className="size-4" />}
        tint="var(--ios-green)"
        title="Win Rate"
        subtitle={subtitle}
      />

      <div className="mt-1.5 flex items-baseline gap-1.5 whitespace-nowrap">
        <AnimatedNumber
          value={rate}
          format={{ style: "percent", maximumFractionDigits: 0 }}
          className="text-[26px] leading-none font-semibold tracking-tight"
          style={{ color: "var(--widget-heading)" }}
        />
        <span className={cn("inline-flex items-center gap-0.5 text-[11px] font-semibold mh-tabular", up ? "mh-text-green" : "mh-text-red")}>
          {up ? <ArrowUp className="size-2.5" /> : <ArrowDown className="size-2.5" />}
          {Math.abs(s.deltaPts)} pts
        </span>
      </div>

      <div className="mt-auto grid grid-cols-10 gap-[4px]" role="img" aria-label={`${s.won} won of ${s.total}`}>
        {Array.from({ length: N }, (_, i) => {
          const won = i < filledDots;
          const col = i % COLS;
          const row = Math.floor(i / COLS);
          return (
            <motion.span
              key={i}
              className="aspect-square rounded-full"
              initial={{ scale: 0, backgroundColor: "var(--widget-fill)" }}
              animate={{
                scale: 1,
                backgroundColor: won ? "var(--ios-green)" : "var(--widget-fill)",
              }}
              transition={{
                scale: { type: "spring", stiffness: 520, damping: 22, delay: delay + (col + row) * 0.02 },
                backgroundColor: { duration: 0.25, delay: (changed ? 0 : delay + 0.35) + (col + row) * 0.015 },
              }}
            />
          );
        })}
      </div>

      <div className="mt-2 flex gap-1">
        {KEYS.map((k) => (
          <motion.button
            key={k}
            type="button"
            onClick={() => {
              setSeg(k);
              setChanged(true);
            }}
            aria-pressed={seg === k}
            whileTap={{ scale: 0.9 }}
            className="relative flex-1 cursor-pointer rounded-full py-0.5 text-[11px] font-medium transition-colors"
            style={{ color: seg === k ? "var(--widget-heading)" : "var(--widget-tertiary)" }}
          >
            {seg === k ? (
              <motion.span
                layoutId={`mh-wr-seg-${index}`}
                className="absolute inset-0 rounded-full"
                style={{ backgroundColor: "var(--widget-fill-secondary)" }}
                transition={{ type: "spring", stiffness: 480, damping: 34 }}
              />
            ) : null}
            <span className="relative">{k}</span>
          </motion.button>
        ))}
      </div>
    </MasterHrmsWidget>
  );
}
