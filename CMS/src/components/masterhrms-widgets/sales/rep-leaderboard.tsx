'use client';

import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useId, useMemo, useState } from "react";
import { Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AnimatedNumber,
  MasterHrmsAvatar,
  MasterHrmsWidget,
  MasterHrmsWidgetHeader,
} from "../primitives";
import type { MasterHrmsRepItem } from "../types";

type Metric = "Revenue" | "Deals";

const SLOTS = [
  { rank: 1, block: 32, face: 26, bg: "linear-gradient(to bottom, var(--widget-fill-secondary), var(--widget-fill-quaternary))", numClass: "" },
  { rank: 0, block: 46, face: 32, bg: "linear-gradient(to bottom, color-mix(in srgb, var(--ios-yellow) 38%, transparent), color-mix(in srgb, var(--ios-yellow) 6%, transparent))", numClass: "mh-text-yellow" },
  { rank: 2, block: 24, face: 26, bg: "linear-gradient(to bottom, color-mix(in srgb, var(--ios-orange) 30%, transparent), color-mix(in srgb, var(--ios-orange) 5%, transparent))", numClass: "mh-text-orange" },
];
const RISE_ORDER = [1, 2, 0];
const SPRING = { type: "spring" as const, stiffness: 320, damping: 30 };

export function RepLeaderboardWidget({
  subtitle,
  reps,
  currency = "INR",
  index = 0,
}: {
  subtitle: string;
  reps: MasterHrmsRepItem[];
  currency?: string;
  index?: number;
}) {
  const delay = 0.3 + index * 0.06;
  const uid = useId();
  const [metric, setMetric] = useState<Metric>("Revenue");
  const safeCur = /^[A-Z]{3}$/.test(currency) ? currency : "INR";

  const ranked = useMemo(
    () => [...reps].sort((a, b) => (metric === "Revenue" ? b.revenue - a.revenue : b.deals - a.deals)),
    [reps, metric]
  );

  const moneyFmt = { style: "currency" as const, currency: safeCur, notation: "compact" as const, maximumFractionDigits: 0 };
  const val = (r: MasterHrmsRepItem) => (metric === "Revenue" ? r.revenue : r.deals);

  return (
    <MasterHrmsWidget size="medium" index={index} label="Sales rep leaderboard">
      <MasterHrmsWidgetHeader
        icon={<Trophy className="size-4" />}
        tint="var(--ios-yellow)"
        title="Leaderboard"
        subtitle={subtitle}
        extra={
          <div className="inline-flex rounded-lg p-0.5 text-[11px] font-medium" style={{ backgroundColor: "var(--widget-fill-tertiary)" }}>
            {(["Revenue", "Deals"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setMetric(opt)}
                className="cursor-pointer rounded-md px-2 py-0.5 transition-all"
                style={{
                  backgroundColor: metric === opt ? "var(--widget-surface)" : "transparent",
                  color: metric === opt ? "var(--widget-heading)" : "var(--widget-tertiary)",
                  boxShadow: metric === opt ? "0 1px 3px rgba(0,0,0,0.08)" : undefined,
                }}
              >
                {opt}
              </button>
            ))}
          </div>
        }
      />

      {ranked.length === 0 ? (
        <div
          className="mt-3 flex flex-1 flex-col items-center justify-center rounded-2xl text-center"
          style={{ backgroundColor: "var(--widget-fill-quaternary)" }}
        >
          <Trophy className="mb-1 size-5 mh-text-yellow" />
          <div className="text-[12.5px] font-semibold" style={{ color: "var(--widget-heading)" }}>
            No closed deals yet
          </div>
          <div className="text-[11px]" style={{ color: "var(--widget-tertiary)" }}>
            Top reps rank automatically as deals close
          </div>
        </div>
      ) : (
        <LayoutGroup id={uid}>
          <div className="mt-2 flex min-h-0 flex-1 gap-3">
            <div className="flex w-[180px] shrink-0 items-end gap-1">
              {SLOTS.map((s, si) => {
                const r = ranked[s.rank];
                if (!r) return <div key={s.rank} className="flex-1" />;
                return (
                  <div key={s.rank} className="flex min-w-0 flex-1 flex-col items-center">
                    <div className="relative">
                      <motion.div layoutId={`mh-face-${r.name}`} transition={SPRING} className="relative z-10">
                        <MasterHrmsAvatar
                          name={r.name}
                          src={r.avatarUrl}
                          size={s.face}
                          style={{ boxShadow: "0 0 0 1.5px var(--widget-surface)" }}
                        />
                      </motion.div>
                      {s.rank === 0 ? (
                        <motion.span
                          className="bg-ios-yellow-deep absolute -top-1.5 -right-2 z-20 grid size-[16px] place-items-center rounded-full text-white"
                          style={{ boxShadow: "0 0 0 2px var(--widget-surface)" }}
                          initial={{ scale: 0, rotate: -40 }}
                          animate={{ scale: 1, rotate: 0 }}
                          transition={{ type: "spring", stiffness: 500, damping: 14, delay: delay + 0.6 }}
                        >
                          <Trophy className="size-[9px]" />
                        </motion.span>
                      ) : null}
                    </div>
                    <div className="mt-0.5 h-[13px] w-full overflow-hidden text-center">
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.div
                          key={r.name}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          className="truncate text-[10.5px] leading-[13px]"
                          style={{ color: "var(--widget-secondary)" }}
                        >
                          {r.name.split(" ")[0]}
                        </motion.div>
                      </AnimatePresence>
                    </div>
                    <AnimatedNumber
                      value={val(r)}
                      format={metric === "Revenue" ? moneyFmt : undefined}
                      suffix={metric === "Deals" ? " deals" : undefined}
                      className="text-[11.5px] leading-[14px] font-semibold"
                      style={{ color: "var(--widget-heading)" }}
                    />
                    <motion.div
                      className="mt-1 grid w-full origin-bottom place-items-center rounded-t-[10px]"
                      style={{ height: s.block, background: s.bg }}
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ type: "spring", stiffness: 180, damping: 18, delay: delay + RISE_ORDER.indexOf(si) * 0.12 }}
                    >
                      <span
                        className={cn("text-[14px] font-bold", s.numClass)}
                        style={!s.numClass ? { color: "var(--widget-secondary)" } : undefined}
                      >
                        {s.rank + 1}
                      </span>
                    </motion.div>
                  </div>
                );
              })}
            </div>

            <ul className="flex min-w-0 flex-1 flex-col justify-end">
              {ranked.slice(3, 7).map((r, i) => (
                <motion.li
                  key={r.name}
                  className="flex h-[30px] items-center gap-2"
                  style={i > 0 ? { borderTop: "0.5px solid var(--widget-split)" } : undefined}
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ type: "spring", stiffness: 380, damping: 28, delay: delay + 0.3 + i * 0.06 }}
                >
                  <span className="w-3 shrink-0 text-center text-[11px] font-semibold mh-tabular" style={{ color: "var(--widget-tertiary)" }}>
                    {i + 4}
                  </span>
                  <motion.div layoutId={`mh-face-${r.name}`} transition={SPRING} className="shrink-0">
                    <MasterHrmsAvatar name={r.name} src={r.avatarUrl} size={20} />
                  </motion.div>
                  <span className="min-w-0 flex-1 truncate text-[12px]" style={{ color: "var(--widget-heading)" }}>
                    {r.name}
                  </span>
                  <AnimatedNumber
                    value={val(r)}
                    format={metric === "Revenue" ? moneyFmt : undefined}
                    className="shrink-0 text-[12px] font-semibold"
                    style={{ color: "var(--widget-secondary)" }}
                  />
                </motion.li>
              ))}
            </ul>
          </div>
        </LayoutGroup>
      )}
    </MasterHrmsWidget>
  );
}
