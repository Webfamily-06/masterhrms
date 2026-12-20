'use client';

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Flame, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnimatedNumber, MasterHrmsWidget, MasterHrmsWidgetHeader } from "../primitives";
import type { MeMasterHrmsWidgetsPayload } from "../types";

const RING_COLORS = [
  { color: "var(--ios-red)", textClass: "MasterHrms-text-red" },
  { color: "var(--ios-green)", textClass: "MasterHrms-text-green" },
  { color: "var(--ios-teal)", textClass: "MasterHrms-text-teal" },
] as const;

const BIG = [34, 25, 16];
const MINI = [8.4, 5.6, 2.8];

function ConcentricRings({
  radii,
  stroke,
  size,
  values,
  delay,
}: {
  radii: readonly number[];
  stroke: number;
  size: number;
  values: readonly number[];
  delay: number;
}) {
  const c = size / 2;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="size-full -rotate-90">
      {radii.map((r, i) => {
        const C = 2 * Math.PI * r;
        const color = RING_COLORS[i].color;
        const ratio = Math.max(0.02, Math.min(values[i] || 0, 0.999));
        return (
          <g key={r}>
            <circle cx={c} cy={c} r={r} fill="none" strokeWidth={stroke} stroke={color} strokeOpacity={0.2} />
            <motion.circle
              cx={c}
              cy={c}
              r={r}
              fill="none"
              strokeWidth={stroke}
              strokeLinecap="round"
              stroke={color}
              strokeDasharray={C}
              initial={{ strokeDashoffset: C }}
              animate={{ strokeDashoffset: C * (1 - ratio) }}
              transition={{ type: "spring", stiffness: 70, damping: 16, delay: delay + i * 0.08 }}
            />
          </g>
        );
      })}
    </svg>
  );
}

/** MasterHrms Activity Rings Â· small. Real-time Employee Shift Hours, Attendance % & Tasks concentric rings; tap to flip to 7-day attendance streak view. */
export function AttendanceRingsWidget({
  data,
  index = 0,
}: {
  data: MeMasterHrmsWidgetsPayload["activityRings"];
  index?: number;
}) {
  const [page, setPage] = useState(0);
  const [seen, setSeen] = useState(false);
  const delay = seen ? 0 : 0.3 + index * 0.06;
  const rings = Array.isArray(data?.rings) ? data.rings : [];
  const week = Array.isArray(data?.week) ? data.week : [];
  const primaryPct = data?.primaryPct ?? 0;
  const streak = data?.streak ?? 0;
  const bestStreak = data?.bestStreak ?? 0;
  const brokenLabel = data?.brokenLabel ?? null;

  return (
    <MasterHrmsWidget
      size="small"
      index={index}
      label="Daily work activity rings"
      pressable
      onPress={() => {
        setSeen(true);
        setPage((p) => (p + 1) % 2);
      }}
    >
      <MasterHrmsWidgetHeader
        icon={<Zap className="size-4" />}
        tint="var(--ios-red)"
        title="Activity"
        subtitle={page === 0 ? `Today · ${primaryPct}% of shift` : "Last 7 days"}
      />

      <div className="relative mt-2 min-h-0 flex-1">
        <AnimatePresence mode="popLayout" initial={false}>
          {page === 0 ? (
            <motion.div
              key="today"
              className="absolute inset-0 flex items-center gap-2.5"
              initial={{ opacity: 0, x: -16, filter: "blur(4px)" }}
              animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, x: -16, filter: "blur(4px)" }}
              transition={{ type: "spring", stiffness: 320, damping: 30 }}
            >
              <div className="size-[76px] shrink-0">
                <ConcentricRings
                  radii={BIG}
                  stroke={8}
                  size={80}
                  values={rings.map((r) => (r.goal > 0 ? r.value / r.goal : 0))}
                  delay={delay}
                />
              </div>
              <div className="flex min-w-0 flex-col gap-1 leading-none whitespace-nowrap">
                {rings.map((r, idx) => (
                  <div key={r.key}>
                    <div className="text-[10px]" style={{ color: "var(--widget-tertiary)" }}>
                      {r.label}
                    </div>
                    <div className={cn("text-[15px] font-semibold tracking-tight", RING_COLORS[idx]?.textClass ?? "")}>
                      <AnimatedNumber value={r.value} format={{ maximumFractionDigits: 1 }} />
                      <span className="text-[11px] font-medium">
                        /{r.goal}
                        <span className="ml-0.5 text-[9px] uppercase">{r.unit}</span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="week"
              className="absolute inset-0 flex flex-col"
              initial={{ opacity: 0, x: 16, filter: "blur(4px)" }}
              animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, x: 16, filter: "blur(4px)" }}
              transition={{ type: "spring", stiffness: 320, damping: 30 }}
            >
              <div className="flex items-center gap-1.5">
                <span className="MasterHrms-text-orange">
                  <Flame className="block size-[18px]" />
                </span>
                <span className="text-[26px] leading-none font-semibold tracking-tight" style={{ color: "var(--widget-heading)" }}>
                  <AnimatedNumber value={streak} />
                </span>
                <span className="text-[11px] leading-tight" style={{ color: "var(--widget-secondary)" }}>
                  day
                  <br />
                  streak
                </span>
              </div>
              <div className="mt-1 truncate text-[11px]" style={{ color: "var(--widget-tertiary)" }}>
                {brokenLabel ? (
                  <>
                    <span className="font-semibold MasterHrms-text-red">{brokenLabel}</span> · best {bestStreak}d
                  </>
                ) : (
                  <>On track · best {bestStreak}d</>
                )}
              </div>
              <div className="mt-auto grid grid-cols-7 gap-0.5">
                {week.map((w, i) => (
                  <div key={i} className="flex flex-col items-center gap-0.5">
                    <div
                      className="size-[20px] rounded-full"
                      style={
                        w.broken
                          ? { boxShadow: "0 0 0 1px color-mix(in srgb, var(--ios-red) 60%, transparent)" }
                          : undefined
                      }
                    >
                      <ConcentricRings radii={MINI} stroke={2.4} size={20} values={Array.isArray(w.v) ? w.v : [0, 0, 0]} delay={0.05 * i} />
                    </div>
                    <span
                      className={cn("text-[10px] font-medium", w.broken ? "MasterHrms-text-red" : "")}
                      style={
                        !w.broken
                          ? { color: w.today ? "var(--widget-heading)" : "var(--widget-tertiary)" }
                          : undefined
                      }
                    >
                      {w.d}
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="mt-1.5 flex justify-center gap-1">
        {[0, 1].map((i) => (
          <motion.span
            key={i}
            layout
            className="h-1.5 rounded-full"
            style={{
              width: i === page ? 14 : 6,
              backgroundColor: i === page ? "var(--ios-red)" : "var(--widget-fill)",
            }}
            transition={{ type: "spring", stiffness: 500, damping: 30 }}
          />
        ))}
      </div>
    </MasterHrmsWidget>
  );
}
