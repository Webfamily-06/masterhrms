'use client';

import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { Wallet } from "lucide-react";
import { Bar } from "@/components/charts/bar";
import { BarChart } from "@/components/charts/bar-chart";
import { BarXAxis } from "@/components/charts/bar-x-axis";
import { ChartTooltip } from "@/components/charts/tooltip";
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

type SpendingChartRow = {
  d: string;
  travel: number;
  meals: number;
  software: number;
  office: number;
};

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
  const rows: SpendingChartRow[] = useMemo(() => {
    const src = period === "Week" ? data.week : data.month;
    return src.map((r) => ({
      d: r.d,
      travel: Number(r.travel || 0),
      meals: Number(r.meals || 0),
      software: Number(r.software || 0),
      office: Number(r.office || 0),
    }));
  }, [period, data.week, data.month]);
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

  const tooltipMoney = useMemo(
    () =>
      new Intl.NumberFormat(safeCur === "INR" ? "en-IN" : "en-US", {
        style: "currency",
        currency: safeCur,
        maximumFractionDigits: 0,
      }),
    [safeCur]
  );

  return (
    <MasterHrmsWidget size="large" index={index} label="Expense spending">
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
        <BarChart
          data={rows}
          xDataKey="d"
          stacked
          stackGap={2}
          barGap={0.28}
          aspectRatio="16 / 7"
          margin={{ top: 8, right: 4, bottom: 24, left: 4 }}
        >
          {on.map((k) => (
            <Bar
              key={`${period}-${k}`}
              dataKey={k}
              fill={SERIES[k].color}
              lineCap={4}
            />
          ))}
          <BarXAxis showAllLabels />
          <ChartTooltip
            showDatePill={false}
            rows={(point) =>
              on.map((k) => ({
                color: SERIES[k].color,
                label: SERIES[k].label,
                value: tooltipMoney.format(Number(point[k] || 0)),
              }))
            }
          />
        </BarChart>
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
