'use client';

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff } from "lucide-react";
import { AnimatedNumber, MasterHrmsWidget } from "../primitives";
import type { FinanceMasterHrmsWidgetsPayload } from "../types";

export function AccountBalanceWidget({
  data,
  currency = "INR",
  index = 0,
}: {
  data: FinanceMasterHrmsWidgetsPayload["accountBalance"];
  currency?: string;
  index?: number;
}) {
  const [hidden, setHidden] = useState(false);
  const [shown, setShown] = useState(0);
  const delay = 0.3 + index * 0.06;
  const safeCur = /^[A-Z]{3}$/.test(currency) ? currency : "INR";

  useEffect(() => {
    const t = window.setTimeout(() => setShown(data.balance), (delay + 0.2) * 1000);
    return () => window.clearTimeout(t);
  }, [delay, data.balance]);

  const positive = data.monthDelta >= 0;
  const moneyFmt = {
    style: "currency" as const,
    currency: safeCur,
    notation: Math.abs(data.balance) >= 100000 ? ("compact" as const) : ("standard" as const),
    maximumFractionDigits: Math.abs(data.balance) >= 100000 ? 2 : 0,
  };
  const deltaFmt = {
    style: "currency" as const,
    currency: safeCur,
    notation: Math.abs(data.monthDelta) >= 10000 ? ("compact" as const) : ("standard" as const),
    maximumFractionDigits: 1,
  };

  return (
    <MasterHrmsWidget
      size="small"
      index={index}
      label="Account balance"
      pressable
      onPress={() => setHidden((h) => !h)}
    >
      <div className="flex items-start justify-between">
        <MiniTreasuryCard hidden={hidden} last4={data.cardLast4} delay={delay} />
        <motion.span
          className="grid size-7 place-items-center rounded-full"
          style={{ backgroundColor: "var(--widget-fill-tertiary)", color: "var(--widget-secondary)" }}
          whileHover={{ scale: 1.1 }}
          aria-label={hidden ? "Show balance" : "Hide balance"}
          role="img"
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={hidden ? "off" : "on"}
              initial={{ opacity: 0, scale: 0.5, rotate: -30 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.5 }}
              transition={{ type: "spring", stiffness: 500, damping: 22 }}
              className="grid place-items-center"
            >
              {hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            </motion.span>
          </AnimatePresence>
        </motion.span>
      </div>

      <div className="mt-auto text-[11px]" style={{ color: "var(--widget-tertiary)" }}>
        {data.label}
      </div>
      <div className="relative h-[28px]">
        <motion.div
          animate={{ filter: hidden ? "blur(8px)" : "blur(0px)", opacity: hidden ? 0 : 1 }}
          transition={{ duration: 0.35 }}
          className="absolute inset-0 whitespace-nowrap"
          aria-hidden={hidden}
        >
          <AnimatedNumber
            value={shown}
            format={moneyFmt}
            className="text-[24px] leading-none font-semibold tracking-tight"
            style={{ color: "var(--widget-heading)" }}
          />
        </motion.div>
        <AnimatePresence>
          {hidden ? (
            <motion.div
              className="absolute inset-0 flex items-center gap-[5px]"
              initial="off"
              animate="on"
              exit="off"
              variants={{ on: { transition: { staggerChildren: 0.035 } }, off: {} }}
            >
              {Array.from({ length: 6 }, (_, i) => (
                <motion.span
                  key={i}
                  className="size-[9px] rounded-full"
                  style={{ backgroundColor: "var(--widget-heading)" }}
                  variants={{
                    off: { scale: 0, opacity: 0 },
                    on: { scale: 1, opacity: 1, transition: { type: "spring", stiffness: 600, damping: 20 } },
                  }}
                />
              ))}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
      <div className="mt-1 flex items-center gap-1 whitespace-nowrap text-[11px]" style={{ color: "var(--widget-tertiary)" }}>
        <span className={`inline-flex items-center gap-0.5 font-semibold ${positive ? "mh-text-green" : "mh-text-red"}`}>
          {positive ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}
          {hidden ? "••••" : <AnimatedNumber value={Math.abs(data.monthDelta)} format={deltaFmt} />}
        </span>
        this month
      </div>
    </MasterHrmsWidget>
  );
}

function MiniTreasuryCard({ hidden, last4, delay }: { hidden: boolean; last4: string; delay: number }) {
  return (
    <motion.div
      className="relative h-[44px] w-[72px] overflow-hidden rounded-[7px] bg-[linear-gradient(135deg,#5e5ce6_0%,#0a84ff_55%,#40c8e0_100%)] shadow-[0_6px_14px_-6px_rgba(10,132,255,0.55)]"
      initial={{ x: -30, rotate: -14, opacity: 0 }}
      animate={{ x: 0, rotate: -4, opacity: 1 }}
      whileHover={{ rotate: 0, scale: 1.04 }}
      transition={{ type: "spring", stiffness: 220, damping: 16, delay }}
      aria-hidden
    >
      <motion.span
        className="absolute -inset-y-2 w-6 rotate-12 bg-gradient-to-r from-transparent via-white/40 to-transparent"
        initial={{ x: -40 }}
        animate={{ x: 110 }}
        transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 5, ease: "easeInOut", delay: delay + 0.6 }}
      />
      <span className="absolute left-[7px] top-[8px] h-[9px] w-[12px] rounded-[2px] bg-[linear-gradient(135deg,#ffe8a3,#d4a843)]" />
      <svg viewBox="0 0 10 10" className="absolute right-[7px] top-[7px] size-[10px] text-white/80" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
        <path d="M3 2.5a4 4 0 0 1 0 5M5.5 1a6.5 6.5 0 0 1 0 8M8 0.2a8.5 8.5 0 0 1 0 9.6" />
      </svg>
      <span className="absolute bottom-[6px] left-[7px] text-[9px] font-semibold tracking-wider text-white mh-tabular">
        {hidden ? "•••• ••••" : `•••• ${last4}`}
      </span>
    </motion.div>
  );
}
