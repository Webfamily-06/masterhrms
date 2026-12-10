'use client';

import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { AlertTriangle, Handshake } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AnimatedNumber,
  MasterHrmsAvatar,
  MasterHrmsTooltip,
  MasterHrmsWidget,
  MasterHrmsWidgetHeader,
} from "../primitives";
import type { MasterHrmsClosingDealItem } from "../types";

export function ClosingDealsWidget({
  monthLabel,
  deals,
  currency = "INR",
  index = 0,
}: {
  monthLabel: string;
  deals: MasterHrmsClosingDealItem[];
  currency?: string;
  index?: number;
}) {
  const delay = 0.3 + index * 0.06;
  const [sort, setSort] = useState<"Date" | "Value">("Date");
  const safeCur = /^[A-Z]{3}$/.test(currency) ? currency : "INR";

  const rows = useMemo(() => {
    return [...deals]
      .sort((a, b) => (sort === "Date" ? a.closeDays - b.closeDays : b.amount - a.amount))
      .slice(0, 3);
  }, [deals, sort]);

  const weighted = deals.reduce((s, d) => s + d.amount * d.prob, 0);

  const stageStyle = (stage: MasterHrmsClosingDealItem["stage"]) =>
    stage === "Negotiation"
      ? { bg: "color-mix(in srgb, var(--ios-purple) 15%, transparent)", textClass: "mh-text-purple" }
      : stage === "Contract sent"
        ? { bg: "color-mix(in srgb, var(--ios-teal) 15%, transparent)", textClass: "mh-text-teal" }
        : { bg: "color-mix(in srgb, var(--ios-blue) 15%, transparent)", textClass: "mh-text-blue" };

  return (
    <MasterHrmsWidget size="medium" index={index} label="Closing deals">
      <MasterHrmsWidgetHeader
        icon={<Handshake className="size-4" />}
        tint="var(--ios-purple)"
        title={monthLabel}
        subtitle={
          <span className="mh-tabular">
            {deals.length} open ·{" "}
            <AnimatedNumber
              value={weighted}
              format={{ style: "currency", currency: safeCur, notation: "compact", maximumFractionDigits: 1 }}
            />{" "}
            weighted
          </span>
        }
        extra={
          <div className="inline-flex rounded-lg p-0.5 text-[11px] font-medium" style={{ backgroundColor: "var(--widget-fill-tertiary)" }}>
            {(["Date", "Value"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setSort(opt)}
                className="cursor-pointer rounded-md px-2 py-0.5 transition-all"
                style={{
                  backgroundColor: sort === opt ? "var(--widget-surface)" : "transparent",
                  color: sort === opt ? "var(--widget-heading)" : "var(--widget-tertiary)",
                  boxShadow: sort === opt ? "0 1px 3px rgba(0,0,0,0.08)" : undefined,
                }}
              >
                {opt}
              </button>
            ))}
          </div>
        }
      />

      {rows.length === 0 ? (
        <div
          className="mt-3 flex flex-1 flex-col items-center justify-center rounded-2xl text-center"
          style={{ backgroundColor: "var(--widget-fill-quaternary)" }}
        >
          <Handshake className="mb-1 size-5 mh-text-purple" />
          <div className="text-[12.5px] font-semibold" style={{ color: "var(--widget-heading)" }}>
            No open deals closing soon
          </div>
          <div className="text-[11px]" style={{ color: "var(--widget-tertiary)" }}>
            Active pipeline deals will appear here automatically
          </div>
        </div>
      ) : (
        <ul className="mt-2 flex flex-col gap-1.5">
          {rows.map((d, i) => {
            const tone = stageStyle(d.stage);
            return (
              <motion.li
                key={d.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  layout: { type: "spring", stiffness: 380, damping: 34 },
                  default: { type: "spring", stiffness: 380, damping: 28, delay: delay + i * 0.07 },
                }}
                className="flex min-h-[38px] items-center gap-2 py-0.5"
                style={i > 0 ? { borderTop: "0.5px solid var(--widget-split)" } : undefined}
              >
                <MasterHrmsAvatar name={d.owner} src={d.ownerAvatarUrl} size={26} />
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="flex items-center gap-1">
                    <span className="truncate text-[12px] font-semibold" style={{ color: "var(--widget-heading)" }}>
                      {d.company}
                    </span>
                    {d.slipped ? <AlertTriangle className="size-3 shrink-0 mh-text-red" /> : null}
                  </div>
                  <div className="truncate text-[10px] mh-tabular" style={{ color: "var(--widget-tertiary)" }}>
                    {d.owner} · {Math.round(d.prob * 100)}%
                  </div>
                </div>
                <span
                  className={cn(
                    "hidden sm:inline-block w-[78px] shrink-0 truncate rounded-full px-1.5 py-0.5 text-center text-[10px] font-semibold",
                    tone.textClass
                  )}
                  style={{ backgroundColor: tone.bg }}
                >
                  {d.stage}
                </span>
                <MasterHrmsTooltip title={d.activity}>
                  <div className="w-[50px] shrink-0 cursor-default text-right leading-tight">
                    <div
                      className={cn("text-[11px] font-medium mh-tabular", d.slipped ? "mh-text-red" : "")}
                      style={d.slipped ? undefined : { color: "var(--widget-heading)" }}
                    >
                      {d.closeDateLabel}
                    </div>
                    <div
                      className={cn("text-[10px] mh-tabular", d.slipped ? "font-medium mh-text-red" : "")}
                      style={d.slipped ? undefined : { color: "var(--widget-tertiary)" }}
                    >
                      {d.slipped ? "Overdue" : d.closeDays === 0 ? "Today" : `in ${d.closeDays}d`}
                    </div>
                  </div>
                </MasterHrmsTooltip>
                <span
                  className="w-[54px] shrink-0 text-right text-[12px] font-semibold mh-tabular"
                  style={{ color: "var(--widget-heading)" }}
                >
                  <AnimatedNumber
                    value={d.amount}
                    format={{ style: "currency", currency: safeCur, notation: "compact", maximumFractionDigits: 1 }}
                  />
                </span>
              </motion.li>
            );
          })}
        </ul>
      )}
    </MasterHrmsWidget>
  );
}
