'use client';

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useState } from "react";
import { Check, PiggyBank, Plus } from "lucide-react";
import { AnimatedNumber, MasterHrmsWidget, MasterHrmsWidgetHeader } from "../primitives";
import type { FinanceMasterHrmsWidgetsPayload } from "../types";

const BODY = { x: 4, y: 14, w: 38, h: 42 };
const JAR = "M12 10 h22 v3 q8 1 8 9 v26 q0 8 -8 8 h-22 q-8 0 -8 -8 v-26 q0 -8 8 -9 z";

export function SavingsGoalWidget({
  data,
  currency = "INR",
  index = 0,
  onContribute,
}: {
  data: FinanceMasterHrmsWidgetsPayload["savingsGoal"];
  currency?: string;
  index?: number;
  onContribute?: (goalId: string, amount: number) => Promise<void> | void;
}) {
  const [saved, setSaved] = useState(data.saved);
  const [drops, setDrops] = useState<number[]>([]);
  const delay = 0.3 + index * 0.06;
  const clip = `mh-jar-${useId().replace(/[^\w-]/g, "")}`;
  const safeCur = /^[A-Z]{3}$/.test(currency) ? currency : "INR";

  useEffect(() => {
    setSaved(data.saved);
  }, [data.saved]);

  const goal = Math.max(1, data.goal);
  const pct = Math.min(1, saved / goal);
  const reached = saved >= goal;
  const level = BODY.y + BODY.h * (1 - pct);

  const fmtCompact = (n: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: safeCur,
      notation: n >= 10000 ? "compact" : "standard",
      maximumFractionDigits: n >= 10000 ? 1 : 0,
    }).format(n);

  const add = () => {
    if (reached || drops.length) return;
    setDrops([Date.now()]);
    if (data.goalId && onContribute) {
      Promise.resolve(onContribute(data.goalId, data.depositStep)).catch(() => {});
    }
  };

  useEffect(() => {
    if (!drops.length) return;
    const land = window.setTimeout(() => setSaved((s) => s + data.depositStep), 460);
    const clear = window.setTimeout(() => setDrops([]), 1050);
    return () => {
      window.clearTimeout(land);
      window.clearTimeout(clear);
    };
  }, [drops, data.depositStep]);

  return (
    <MasterHrmsWidget
      size="small"
      index={index}
      label="Treasury reserve goal"
      glow={{ mode: "pulse", colors: ["#63E6E2", "#30D158", "#FFD60A"], blur: 18, duration: 1.8 }}
      glowActive={reached}
    >
      <MasterHrmsWidgetHeader
        icon={<PiggyBank className="size-4" />}
        tint="var(--ios-mint)"
        title={data.title}
        subtitle={`Goal ${fmtCompact(goal)} · ${data.targetDateLabel}`}
      />

      <AnimatedNumber
        value={saved}
        format={{
          style: "currency",
          currency: safeCur,
          notation: saved >= 100000 ? "compact" : "standard",
          maximumFractionDigits: saved >= 100000 ? 1 : 0,
        }}
        className="mt-2 text-[24px] leading-none font-semibold tracking-tight"
        style={{ color: "var(--widget-heading)" }}
      />

      <div className="mt-auto flex items-end gap-2">
        <div className="min-w-0 flex-1 whitespace-nowrap">
          <div className="text-[11px] leading-tight" style={{ color: "var(--widget-tertiary)" }}>
            <AnimatedNumber
              value={pct}
              format={{ style: "percent", maximumFractionDigits: 0 }}
              className="font-semibold mh-text-mint"
            />{" "}
            funded
          </div>
          <div className="mb-1.5 truncate text-[11px] leading-tight" style={{ color: "var(--widget-tertiary)" }}>
            {reached ? "Target reached" : `${fmtCompact(Math.max(0, goal - saved))} left`}
          </div>
          <motion.button
            type="button"
            onClick={add}
            key={reached ? "done" : "add"}
            initial={reached ? { scale: 0.85 } : false}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 520, damping: 14 }}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${
              reached ? "pointer-events-none mh-text-green" : "mh-text-mint"
            }`}
            style={{
              backgroundColor: reached
                ? "color-mix(in srgb, var(--ios-green) 15%, transparent)"
                : "color-mix(in srgb, var(--ios-mint) 16%, transparent)",
            }}
          >
            {reached ? <Check className="size-3" /> : <Plus className="size-3" />}
            {reached ? "Done" : "Add"}
          </motion.button>
        </div>

        <div className="relative h-[58px] w-[46px] shrink-0">
          <AnimatePresence>
            {drops.map((id) => (
              <motion.span
                key={id}
                aria-hidden
                className="absolute left-1/2 top-0 z-10 -ml-[7px] grid size-[14px] place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#fff3b0,#ffd60a_45%,#c99700)] text-[8px] font-bold text-black/60 shadow-[0_1px_2px_rgba(0,0,0,0.3)]"
                initial={{ y: -44, opacity: 0, rotate: 0 }}
                animate={{ y: [-44, level - 10, level - 14, level - 8], opacity: [0, 1, 1, 0], rotate: 220 }}
                transition={{ duration: 0.85, times: [0, 0.55, 0.75, 1], ease: "easeIn" }}
              >
                +
              </motion.span>
            ))}
          </AnimatePresence>

          <svg viewBox="0 0 46 58" className="size-full overflow-visible" aria-hidden>
            <defs>
              <clipPath id={clip}>
                <path d={JAR} />
              </clipPath>
            </defs>
            <rect x="11" y="4" width="24" height="6" rx="2" fill="var(--widget-fill)" />
            <path d={JAR} fill="var(--widget-fill-quaternary)" />
            <g clipPath={`url(#${clip})`}>
              <motion.g
                initial={{ y: BODY.y + BODY.h }}
                animate={{ y: level }}
                transition={{ type: "spring", stiffness: 70, damping: 15, delay }}
              >
                <rect x="0" y="0" width="46" height="60" fill="var(--ios-mint)" fillOpacity={0.85} />
                {[
                  [14, 12],
                  [24, 16],
                  [32, 10],
                  [19, 22],
                  [29, 26],
                ].map(([cx, cy]) => (
                  <ellipse key={`${cx}-${cy}`} cx={cx} cy={cy} rx="4" ry="2" fill="#ffd60a" fillOpacity={0.75} />
                ))}
              </motion.g>
            </g>
            <path d={JAR} fill="none" strokeWidth="1.5" stroke="var(--widget-fill)" />
            <path d="M9 22 v18" strokeWidth="2" strokeLinecap="round" stroke="white" strokeOpacity={0.35} />
          </svg>
        </div>
      </div>
    </MasterHrmsWidget>
  );
}
