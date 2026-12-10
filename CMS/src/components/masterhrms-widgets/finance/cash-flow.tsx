'use client';

import { motion } from "motion/react";
import { useState } from "react";
import { BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnimatedNumber, MasterHrmsWidget, MasterHrmsWidgetHeader } from "../primitives";
import type { MasterHrmsCashFlowMonth } from "../types";

const HALF = 42;

export function CashFlowWidget({
  subtitle,
  months,
  currency = "INR",
  index = 0,
}: {
  subtitle: string;
  months: MasterHrmsCashFlowMonth[];
  currency?: string;
  index?: number;
}) {
  const delay = 0.3 + index * 0.06;
  const list = months.length > 0 ? months : [{ m: "Now", name: "Current", inflow: 0, outflow: 0 }];
  const [pinned, setPinned] = useState(Math.max(0, list.length - 1));
  const [hover, setHover] = useState<number | null>(null);
  const safeCur = /^[A-Z]{3}$/.test(currency) ? currency : "INR";

  const sel = Math.min(list.length - 1, hover ?? pinned);
  const cur = list[sel];
  const net = cur.inflow - cur.outflow;
  const positive = net >= 0;
  const rate = cur.inflow > 0 ? Math.max(0, net / cur.inflow) : 0;
  const scale = Math.max(1, ...list.map((m) => Math.max(m.inflow, m.outflow)));

  const moneyFmt = {
    style: "currency" as const,
    currency: safeCur,
    notation: "compact" as const,
    maximumFractionDigits: 1,
  };

  return (
    <MasterHrmsWidget size="medium" index={index} label="Cash flow">
      <MasterHrmsWidgetHeader
        icon={<BarChart3 className="size-4" />}
        tint="var(--ios-green)"
        title="Cash Flow"
        subtitle={subtitle}
      />

      <div className="mt-2 flex min-h-0 flex-1 gap-3">
        <div className="flex w-[118px] shrink-0 flex-col whitespace-nowrap">
          <motion.div
            key={cur.name}
            className="text-[11px]"
            style={{ color: "var(--widget-tertiary)" }}
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
          >
            Net · {cur.name}
          </motion.div>
          <AnimatedNumber
            value={net}
            format={{ ...moneyFmt, signDisplay: "always" }}
            className={cn(
              "text-[23px] leading-none font-semibold tracking-tight",
              positive ? "mh-text-green" : "mh-text-red"
            )}
          />
          <div className="mt-2.5 flex flex-col gap-1 text-[11px]" style={{ color: "var(--widget-tertiary)" }}>
            <span className="flex items-center gap-1.5">
              <span className="size-1.5 rounded-full" style={{ backgroundColor: "var(--ios-green)" }} />
              In
              <AnimatedNumber
                value={cur.inflow}
                format={moneyFmt}
                className="ml-auto font-semibold"
                style={{ color: "var(--widget-secondary)" }}
              />
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-1.5 rounded-full" style={{ backgroundColor: "var(--ios-orange)" }} />
              Out
              <AnimatedNumber
                value={cur.outflow}
                format={moneyFmt}
                className="ml-auto font-semibold"
                style={{ color: "var(--widget-secondary)" }}
              />
            </span>
          </div>
          <div className="mt-auto text-[11px]" style={{ color: "var(--widget-tertiary)" }}>
            Saved{" "}
            <AnimatedNumber
              value={rate}
              format={{ style: "percent", maximumFractionDigits: 0 }}
              className="font-semibold"
              style={{ color: "var(--widget-secondary)" }}
            />{" "}
            net
          </div>
        </div>

        <div className="flex min-w-0 flex-1 justify-between" onMouseLeave={() => setHover(null)}>
          {list.map((x, i) => {
            const on = i === sel;
            const partial = i === list.length - 1;
            return (
              <button
                key={`${x.m}-${i}`}
                type="button"
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                onClick={() => setPinned(i)}
                aria-pressed={i === pinned}
                aria-label={`${x.name}: inflow ${x.inflow}, outflow ${x.outflow}`}
                className="relative flex w-[34px] cursor-pointer flex-col items-center rounded-lg outline-none"
              >
                {on ? (
                  <motion.span
                    layoutId={`mh-cf-sel-${index}`}
                    className="absolute inset-0 rounded-lg"
                    style={{ backgroundColor: "var(--widget-fill-quaternary)" }}
                    transition={{ type: "spring", stiffness: 480, damping: 36 }}
                  />
                ) : null}
                <div className="relative flex w-full items-end justify-center" style={{ height: HALF }}>
                  <motion.span
                    className="w-3.5 rounded-t-[5px] rounded-b-[2px]"
                    style={{
                      backgroundColor: "var(--ios-green)",
                      backgroundImage: partial
                        ? "repeating-linear-gradient(135deg, transparent 0 3px, rgb(255 255 255 / 0.28) 3px 5px)"
                        : undefined,
                    }}
                    initial={{ height: 0 }}
                    animate={{ height: Math.max(x.inflow > 0 ? 4 : 0, (x.inflow / scale) * HALF), opacity: on ? 1 : 0.42 }}
                    transition={{
                      height: { type: "spring", stiffness: 160, damping: 18, delay: delay + i * 0.05 },
                      opacity: { duration: 0.2 },
                    }}
                  />
                </div>
                <span className="relative my-px h-px w-full" style={{ backgroundColor: "var(--widget-split)" }} />
                <div className="relative flex w-full items-start justify-center" style={{ height: HALF }}>
                  <motion.span
                    className="w-3.5 rounded-t-[2px] rounded-b-[5px]"
                    style={{
                      backgroundColor: "var(--ios-orange)",
                      backgroundImage: partial
                        ? "repeating-linear-gradient(135deg, transparent 0 3px, rgb(255 255 255 / 0.28) 3px 5px)"
                        : undefined,
                    }}
                    initial={{ height: 0 }}
                    animate={{ height: Math.max(x.outflow > 0 ? 4 : 0, (x.outflow / scale) * HALF), opacity: on ? 1 : 0.42 }}
                    transition={{
                      height: { type: "spring", stiffness: 160, damping: 18, delay: delay + 0.15 + i * 0.05 },
                      opacity: { duration: 0.2 },
                    }}
                  />
                </div>
                <span
                  className="relative mt-1 text-[10.5px] leading-none transition-colors"
                  style={{ color: on ? "var(--widget-heading)" : "var(--widget-tertiary)", fontWeight: on ? 600 : 400 }}
                >
                  {x.m}
                </span>
                {x.outflow > x.inflow ? (
                  <span
                    className="absolute right-0.5 top-0.5 size-1.5 rounded-full"
                    style={{ backgroundColor: "var(--ios-red)" }}
                    aria-hidden
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </MasterHrmsWidget>
  );
}
