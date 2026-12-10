'use client';

import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { Wallet } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { AnimatedNumber, MasterHrmsWidget, MasterHrmsWidgetHeader } from "../primitives";
import type { FinanceMasterHrmsWidgetsPayload } from "../types";

const SERIES = {
  travel: { label: "Travel", color: "var(--ios-blue)" },
  meals: { label: "Meals", color: "var(--ios-orange)" },
  software: { label: "Software", color: "var(--ios-purple)" },
  office: { label: "Office", color: "var(--ios-mint)" },
} as const;
type CatKey = keyof typeof SERIES;
const KEYS = Object.keys(SERIES) as CatKey[];

export function SpendingWidget({
  data,
  currency = "INR",
  index = 0,
}: {
  data: FinanceMasterHrmsWidgetsPayload["spending"];
  currency?: string;
  index?: number;
}) {
  const [period, setPeriod] = useState<"Week" | "Month">("Month");
  const [off, setOff] = useState<Set<CatKey>>(new Set());
  const safeCur = /^[A-Z]{3}$/.test(currency) ? currency : "INR";

  const on = KEYS.filter((k) => !off.has(k));
  const rows = period === "Week" ? data.week : data.month;
  const budget = period === "Week" ? data.budget.week : data.budget.month;

  const total = useMemo(
    () => rows.reduce((s, r) => s + on.reduce((a, k) => a + r[k], 0), 0),
    [rows, on]
  );
  const share = budget > 0 ? total / budget : 0;

  const toggle = (k: CatKey) =>
    setOff((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else if (on.length > 1) next.add(k);
      return next;
    });

  const moneyFmt = {
    style: "currency" as const,
    currency: safeCur,
    notation: total >= 100000 ? ("compact" as const) : ("standard" as const),
    maximumFractionDigits: 0,
  };

  return (
    <MasterHrmsWidget size="large" index={index} label="Expense spending" glow={{ blur: 28, duration: 8 }}>
      <MasterHrmsWidgetHeader
        icon={<Wallet className="size-4" />}
        tint="var(--ios-blue)"
        title={data.title}
        subtitle={data.subtitle}
        extra={
          <div className="inline-flex rounded-lg p-0.5 text-[11px] font-medium" style={{ backgroundColor: "var(--widget-fill-tertiary)" }}>
            {(["Week", "Month"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setPeriod(opt)}
                className="cursor-pointer rounded-md px-2 py-0.5 transition-all"
                style={{
                  backgroundColor: period === opt ? "var(--widget-surface)" : "transparent",
                  color: period === opt ? "var(--widget-heading)" : "var(--widget-tertiary)",
                  boxShadow: period === opt ? "0 1px 3px rgba(0,0,0,0.08)" : undefined,
                }}
              >
                {opt}
              </button>
            ))}
          </div>
        }
      />

      <div className="mt-3 text-[12px]" style={{ color: "var(--widget-tertiary)" }}>
        Spent this {period.toLowerCase()}
      </div>
      <AnimatedNumber
        value={total}
        format={moneyFmt}
        className="text-[32px] leading-none font-semibold tracking-tight"
        style={{ color: "var(--widget-heading)" }}
      />

      <div className="mt-3 flex flex-wrap gap-1.5">
        {KEYS.map((k) => {
          const active = !off.has(k);
          return (
            <motion.button
              key={k}
              type="button"
              onClick={() => toggle(k)}
              whileTap={{ scale: 0.92 }}
              className="flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors"
              style={{
                backgroundColor: active ? "var(--widget-fill-secondary)" : "transparent",
                color: active ? "var(--widget-heading)" : "var(--widget-tertiary)",
                boxShadow: active ? undefined : "inset 0 0 0 1px var(--widget-ring)",
              }}
            >
              <motion.span
                className="size-2 rounded-full"
                animate={{ scale: active ? 1 : 0.6, opacity: active ? 1 : 0.4 }}
                style={{ background: SERIES[k].color }}
              />
              {SERIES[k].label}
            </motion.button>
          );
        })}
      </div>

      <div className="mt-2 min-h-[140px] flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} barCategoryGap="28%">
            <XAxis dataKey="d" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--widget-tertiary)" }} />
            <Tooltip
              cursor={{ fill: "var(--widget-fill-quaternary)" }}
              contentStyle={{
                backgroundColor: "var(--widget-surface)",
                border: "1px solid var(--widget-ring)",
                borderRadius: 10,
                fontSize: 11,
              }}
            />
            {on.map((k) => (
              <Bar
                key={`${period}-${k}`}
                dataKey={k}
                stackId="s"
                fill={SERIES[k].color}
                stroke="var(--widget-surface)"
                strokeWidth={2}
                radius={4}
                animationDuration={700}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2">
        <div className="mb-1 flex justify-between text-[11px] mh-tabular" style={{ color: "var(--widget-tertiary)" }}>
          <span>
            Budget{" "}
            <AnimatedNumber
              value={budget}
              format={{ style: "currency", currency: safeCur, notation: "compact", maximumFractionDigits: 1 }}
            />
          </span>
          <AnimatedNumber
            value={Math.min(share, 9.99)}
            format={{ style: "percent", maximumFractionDigits: 0 }}
            className="font-semibold"
            style={{ color: "var(--widget-secondary)" }}
          />
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: "var(--widget-fill-secondary)" }}>
          <motion.div
            className="h-full origin-left rounded-full"
            style={{
              background: share > 0.9 ? "var(--ios-red)" : "linear-gradient(to right, var(--ios-blue), var(--ios-purple))",
            }}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: Math.min(1, Math.max(0.02, share)) }}
            transition={{ type: "spring", stiffness: 100, damping: 18 }}
          />
        </div>
      </div>
    </MasterHrmsWidget>
  );
}
