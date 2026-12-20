'use client';

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { ArrowDown, ArrowUp, Heart } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnimatedNumber, MasterHrmsWidget, MasterHrmsWidgetHeader } from "../primitives";
import type { MasterHrmsEnpsData } from "../types";

const CX = 70;
const CY = 70;
const R = 58;
const ARC = `M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`;
const frac = (v: number) => Math.max(0, Math.min(1, (v + 100) / 200));
const at = (v: number, r: number) => {
  const a = Math.PI * (1 - frac(v));
  return { x: CX + r * Math.cos(a), y: CY - r * Math.sin(a) };
};

/** MasterHrms HR Â· small. Live Employee NPS half-arc gauge with goal tick & interactive Promoters/Passives/Detractors split bar. */
export function EnpsWidget({
  data,
  index = 0,
}: {
  data: MasterHrmsEnpsData;
  index?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [touched, setTouched] = useState(false);
  const delay = 0.3 + index * 0.06;

  const groups = [
    { key: "promoters", label: "Promoters", sub: "scored 9–10", n: data?.promoters ?? 0, bar: "var(--ios-green)", textClass: "MasterHrms-text-green" },
    { key: "passives", label: "Passives", sub: "scored 7–8", n: data?.passives ?? 0, bar: "var(--widget-fill)", textClass: "" },
    { key: "detractors", label: "Detractors", sub: "scored 0–6", n: data?.detractors ?? 0, bar: "var(--ios-red)", textClass: "MasterHrms-text-red" },
  ] as const;

  const total = data?.totalReplies ?? 0;
  const score = data?.score ?? 0;
  const prevScore = data?.prevScore ?? 0;
  const goal = data?.goal ?? 40;
  const g = hover === null ? null : groups[hover];
  const t1 = at(goal, R - 9);
  const t2 = at(goal, R + 9);
  const delta = score - prevScore;

  return (
    <MasterHrmsWidget size="small" index={index} label="Employee NPS">
      <MasterHrmsWidgetHeader
        icon={<Heart className="size-4" />}
        tint="var(--ios-pink)"
        title="eNPS"
        subtitle={`${data?.quarterLabel || "Current"} · ${total} ${total === 1 ? "reply" : "replies"}`}
      />

      <div className="relative mx-auto mt-1 h-[86px] w-full max-w-[156px]">
        <svg viewBox="0 0 140 76" className="size-full">
          <path
            d={ARC}
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            style={{ stroke: "var(--widget-fill-secondary)" }}
          />
          <motion.path
            d={ARC}
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            stroke={score < 0 ? "var(--ios-red)" : "var(--ios-green)"}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: total > 0 ? frac(score) : 0.02, opacity: g ? 0.35 : 1 }}
            transition={{
              pathLength: { type: "spring", stiffness: 60, damping: 16, delay },
              opacity: { duration: 0.2 },
            }}
          />
          <motion.line
            x1={t1.x}
            y1={t1.y}
            x2={t2.x}
            y2={t2.y}
            strokeWidth="2"
            strokeLinecap="round"
            style={{ stroke: "var(--widget-heading)" }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: delay + 0.5 }}
          />
        </svg>

        <div className="absolute inset-x-0 bottom-0 text-center leading-none">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={g ? g.key : "score"}
              initial={{ opacity: 0, y: 6, filter: "blur(3px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -6, filter: "blur(3px)" }}
              transition={{ type: "spring", stiffness: 420, damping: 30 }}
            >
              {g && total > 0 ? (
                <>
                  <AnimatedNumber
                    value={g.n / total}
                    format={{ style: "percent", maximumFractionDigits: 0 }}
                    className={cn("text-[26px] font-semibold tracking-tight", g.textClass)}
                    style={!g.textClass ? { color: "var(--widget-secondary)" } : undefined}
                  />
                  <div className="mt-0.5 text-[10px] whitespace-nowrap" style={{ color: "var(--widget-tertiary)" }}>
                    {g.label} · <span className="MasterHrms-tabular">{g.n}</span>
                  </div>
                </>
              ) : (
                <>
                  <AnimatedNumber
                    value={score}
                    format={{ signDisplay: total > 0 ? "always" : "auto" }}
                    className="text-[26px] font-semibold tracking-tight"
                    style={{ color: "var(--widget-heading)" }}
                  />
                  <div
                    className="mt-0.5 flex items-center justify-center gap-0.5 text-[10px] whitespace-nowrap"
                    style={{ color: "var(--widget-tertiary)" }}
                  >
                    {total === 0 ? (
                      <span>No pulse replies · goal +{goal}</span>
                    ) : (
                      <>
                        {delta >= 0 ? (
                          <ArrowUp className="size-2.5 MasterHrms-text-green" />
                        ) : (
                          <ArrowDown className="size-2.5 MasterHrms-text-red" />
                        )}
                        <span className={cn("font-semibold MasterHrms-tabular", delta >= 0 ? "MasterHrms-text-green" : "MasterHrms-text-red")}>
                          {Math.abs(delta)}
                        </span>{" "}
                        vs prev · goal +{goal}
                      </>
                    )}
                  </div>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <div className="mt-auto flex gap-[3px]" onMouseLeave={() => setHover(null)}>
        {groups.map((x, i) => {
          const flexGrow = total > 0 ? Math.max(x.n, total * 0.08) : 1;
          const pct = total > 0 ? Math.round((x.n / total) * 100) : 0;
          return (
            <div
              key={x.key}
              className="min-w-0 cursor-pointer"
              style={{ flex: `${flexGrow} 1 0` }}
              onMouseEnter={() => {
                setHover(i);
                setTouched(true);
              }}
              onClick={() => {
                setHover(hover === i ? null : i);
                setTouched(true);
              }}
              title={`${x.label} (${x.sub})`}
            >
              <motion.div
                className="h-1.5 origin-left rounded-full"
                style={{ backgroundColor: x.bar }}
                initial={{ scaleX: 0 }}
                animate={{
                  scaleX: 1,
                  opacity: hover === null || hover === i ? 1 : 0.35,
                  scaleY: hover === i ? 1.6 : 1,
                }}
                transition={{
                  type: "spring",
                  stiffness: 200,
                  damping: 22,
                  delay: touched ? 0 : delay + 0.2 + i * 0.1,
                }}
              />
              <div
                className={cn(
                  "mt-1 flex text-[10px] font-medium whitespace-nowrap MasterHrms-tabular transition-colors",
                  i === groups.length - 1 && "justify-end",
                  hover === i ? x.textClass : ""
                )}
                style={hover !== i || !x.textClass ? { color: "var(--widget-tertiary)" } : undefined}
              >
                {pct}%
              </div>
            </div>
          );
        })}
      </div>
    </MasterHrmsWidget>
  );
}
