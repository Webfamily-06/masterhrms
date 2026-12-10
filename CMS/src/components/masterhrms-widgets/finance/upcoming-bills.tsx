'use client';

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { Building2, Check, CreditCard, Receipt, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AnimatedNumber,
  MasterHrmsTooltip,
  MasterHrmsWidget,
  MasterHrmsWidgetHeader,
} from "../primitives";
import type { MasterHrmsUpcomingBillItem } from "../types";

function BillGlyph({ category, className }: { category: MasterHrmsUpcomingBillItem["category"]; className?: string }) {
  if (category === "utilities") return <Zap className={className} />;
  if (category === "payroll") return <CreditCard className={className} />;
  if (category === "vendor") return <Building2 className={className} />;
  return <Receipt className={className} />;
}

function billTint(category: MasterHrmsUpcomingBillItem["category"]): string {
  if (category === "utilities") return "var(--ios-yellow)";
  if (category === "payroll") return "var(--ios-purple)";
  if (category === "vendor") return "var(--ios-pink)";
  return "var(--ios-blue)";
}

export function UpcomingBillsWidget({
  subtitle,
  spanDays = 22,
  bills,
  currency = "INR",
  index = 0,
  onPayBill,
}: {
  subtitle: string;
  spanDays?: number;
  bills: MasterHrmsUpcomingBillItem[];
  currency?: string;
  index?: number;
  onPayBill?: (bill: MasterHrmsUpcomingBillItem) => Promise<void> | void;
}) {
  const [paid, setPaid] = useState<Set<string>>(new Set());
  const [justPaid, setJustPaid] = useState<string | null>(null);
  const delay = 0.3 + index * 0.06;
  const safeCur = /^[A-Z]{3}$/.test(currency) ? currency : "INR";

  const next = bills.find((b) => !paid.has(b.id));
  const total = bills.reduce((s, b) => s + (paid.has(b.id) ? 0 : b.amount), 0);
  const due = next ? next.day : spanDays;
  const xPos = (day: number) => 5 + (Math.min(spanDays, Math.max(0, day)) / Math.max(1, spanDays)) * 89;

  const pay = async () => {
    if (!next || justPaid) return;
    const target = next;
    setJustPaid(target.id);
    setPaid((p) => new Set(p).add(target.id));
    if (onPayBill) {
      try {
        await onPayBill(target);
      } catch {
        setPaid((p) => {
          const copy = new Set(p);
          copy.delete(target.id);
          return copy;
        });
      }
    }
  };

  useEffect(() => {
    if (!justPaid) return;
    const t = window.setTimeout(() => setJustPaid(null), 1300);
    return () => window.clearTimeout(t);
  }, [justPaid]);

  const shownBill = justPaid ? bills.find((b) => b.id === justPaid) : next;
  const moneyFmt = {
    style: "currency" as const,
    currency: safeCur,
    notation: total >= 100000 ? ("compact" as const) : ("standard" as const),
    maximumFractionDigits: 0,
  };
  const fmtAmt = (n: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: safeCur,
      notation: n >= 10000 ? "compact" : "standard",
      maximumFractionDigits: n >= 10000 ? 1 : 0,
    }).format(n);

  return (
    <MasterHrmsWidget size="medium" index={index} label="Upcoming bills">
      <MasterHrmsWidgetHeader
        icon={<Receipt className="size-4" />}
        tint="var(--ios-red)"
        title="Upcoming Payables"
        subtitle={subtitle}
      />

      <div className="mt-2 flex items-center gap-3">
        <div className="min-w-0 flex-1 leading-none">
          <AnimatedNumber
            value={total}
            format={moneyFmt}
            trend={-1}
            className="text-[25px] font-semibold tracking-tight"
            style={{ color: "var(--widget-heading)" }}
          />
          <span className="ml-1 text-[11px]" style={{ color: "var(--widget-tertiary)" }}>
            due
          </span>
        </div>

        <AnimatePresence mode="popLayout" initial={false}>
          {shownBill ? (
            <motion.div
              key={shownBill.id}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
              className="flex shrink-0 items-center gap-2"
            >
              <div className="text-right leading-tight whitespace-nowrap">
                <div className="max-w-[120px] truncate text-[12px] font-medium" style={{ color: "var(--widget-heading)" }}>
                  {shownBill.name}
                </div>
                <div className="text-[11px]" style={{ color: "var(--widget-tertiary)" }}>
                  {justPaid ? "Settled just now" : `Due ${shownBill.weekday} · in ${shownBill.day}d`}
                </div>
              </div>
              <motion.button
                type="button"
                onClick={pay}
                key={justPaid ? "paid" : "pay"}
                initial={justPaid ? { scale: 0.8 } : false}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 520, damping: 14 }}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-[11.5px] font-semibold transition-opacity hover:opacity-90",
                  justPaid ? "pointer-events-none mh-text-green" : "text-white"
                )}
                style={{
                  backgroundColor: justPaid
                    ? "color-mix(in srgb, var(--ios-green) 16%, transparent)"
                    : "var(--ios-blue)",
                }}
              >
                {justPaid ? <Check className="size-3" /> : null}
                {justPaid ? "Paid" : `Pay ${fmtAmt(shownBill.amount)}`}
              </motion.button>
            </motion.div>
          ) : (
            <motion.div
              key="clear"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold mh-text-green"
              style={{ backgroundColor: "color-mix(in srgb, var(--ios-green) 15%, transparent)" }}
            >
              <Check className="size-3.5" /> All caught up
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="relative mt-auto h-[60px]">
        <div className="absolute inset-x-0 top-[26px] h-1 rounded-full" style={{ backgroundColor: "var(--widget-fill-secondary)" }} />
        <motion.div
          className="absolute top-[26px] h-1 rounded-full"
          style={{
            left: `${xPos(0)}%`,
            background: "linear-gradient(to right, color-mix(in srgb, var(--ios-red) 30%, transparent), var(--ios-red))",
          }}
          initial={{ width: 0 }}
          animate={{ width: `${Math.max(0, xPos(due) - xPos(0))}%` }}
          transition={{ type: "spring", stiffness: 70, damping: 18, delay }}
        />
        <div className="absolute top-[8px] flex -translate-x-1/2 flex-col items-center" style={{ left: `${xPos(0)}%` }}>
          <span className="mb-0.5 text-[9px] leading-[12px] font-semibold uppercase tracking-wide mh-text-red">Today</span>
          <span className="h-[12px] w-0.5 rounded-full" style={{ backgroundColor: "var(--ios-red)" }} />
        </div>

        {bills.map((b, i) => {
          const isPaid = paid.has(b.id);
          const isNext = next?.id === b.id;
          const tint = billTint(b.category);
          return (
            <MasterHrmsTooltip key={b.id} title={`${b.name} · ${b.payee} · ${fmtAmt(b.amount)}`}>
              <motion.div
                className="absolute top-0 flex -translate-x-1/2 cursor-default flex-col items-center"
                style={{ left: `${xPos(b.day)}%` }}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 380, damping: 22, delay: delay + 0.3 + i * 0.12 }}
              >
                <motion.span
                  className="relative grid size-[22px] place-items-center rounded-full text-white"
                  style={{ background: isPaid ? "var(--ios-green)" : tint }}
                  animate={isPaid ? { scale: [1, 1.25, 1] } : { scale: 1 }}
                  whileHover={{ scale: 1.15 }}
                  transition={{ type: "spring", stiffness: 500, damping: 14 }}
                >
                  {isNext ? (
                    <motion.span
                      className="absolute inset-0 rounded-full"
                      style={{ background: tint }}
                      animate={{ scale: [1, 1.7], opacity: [0.5, 0] }}
                      transition={{ duration: 1.6, repeat: Infinity, ease: "easeOut" }}
                    />
                  ) : null}
                  <span className="relative grid place-items-center">
                    {isPaid ? <Check className="size-3" /> : <BillGlyph category={b.category} className="size-3" />}
                  </span>
                </motion.span>
                <span
                  className="mt-0.5 size-2 rounded-full"
                  style={{
                    backgroundColor: isPaid ? "var(--ios-green)" : "var(--widget-heading)",
                    boxShadow: "0 0 0 2px var(--widget-surface)",
                  }}
                />
                <span className="mt-0.5 text-[10px] leading-tight font-medium whitespace-nowrap mh-tabular" style={{ color: "var(--widget-secondary)" }}>
                  {b.date}
                </span>
                <span
                  className={cn("text-[10px] leading-tight whitespace-nowrap mh-tabular", isPaid && "line-through")}
                  style={{ color: "var(--widget-tertiary)" }}
                >
                  {fmtAmt(b.amount)}
                </span>
              </motion.div>
            </MasterHrmsTooltip>
          );
        })}
      </div>
    </MasterHrmsWidget>
  );
}
