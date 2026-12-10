'use client';

import { useEffect, useState } from "react";
import { CalendarClock, Wallet } from "lucide-react";
import { AnimatedNumber, MasterHrmsWidget, MasterHrmsWidgetHeader } from "../primitives";
import type { MeMasterHrmsWidgetsPayload } from "../types";

const TWO = { minimumIntegerDigits: 2 } as const;

/** MasterHrms Employee Â· small. Live latest payslip net pay + live countdown to next payday. */
export function NextPayrollWidget({
  data,
  index = 0,
}: {
  data: MeMasterHrmsWidgetsPayload["nextPayroll"];
  index?: number;
}) {
  const delay = 0.3 + index * 0.06;
  const [net, setNet] = useState(0);
  const [left, setLeft] = useState(data.cutoffSeconds);

  useEffect(() => {
    setLeft(data.cutoffSeconds);
  }, [data.cutoffSeconds]);

  useEffect(() => {
    const t = window.setTimeout(() => setNet(data.netSalary), delay * 1000 + 140);
    const c = window.setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(c);
    };
  }, [delay, data.netSalary]);

  const days = Math.floor(left / 86400);
  const hrs = Math.floor((left % 86400) / 3600);
  const mins = Math.floor((left % 3600) / 60);
  const secs = left % 60;
  const safeCurrency = /^[A-Z]{3}$/.test(data.currency) ? data.currency : "INR";

  return (
    <MasterHrmsWidget
      size="small"
      index={index}
      label="Next payroll"
      glow={{ mode: "rotate", colors: ["#30D158", "#0A84FF", "#63E6E2", "#30D158"], blur: 20, duration: 8 }}
    >
      <MasterHrmsWidgetHeader
        icon={<Wallet className="size-4" />}
        tint="var(--ios-green)"
        title="My Payroll"
        subtitle={data.payDateLabel}
      />

      {data.hasPayslip ? (
        <AnimatedNumber
          value={net}
          format={{
            style: "currency",
            currency: safeCurrency,
            notation: "compact",
            minimumFractionDigits: net >= 1000 ? 1 : 0,
            maximumFractionDigits: 2,
          }}
          className="mt-2.5 text-[26px] leading-none font-semibold tracking-tight"
          style={{ color: "var(--widget-heading)" }}
        />
      ) : (
        <div className="mt-2.5 text-[22px] leading-none font-semibold tracking-tight" style={{ color: "var(--widget-heading)" }}>
          Scheduled
        </div>
      )}

      <div className="mt-1 text-[11px]" style={{ color: "var(--widget-tertiary)" }}>
        {data.hasPayslip ? `Last net Â· ${data.periodLabel}` : `Cycle Â· ${data.periodLabel}`}
      </div>

      <div
        className="mt-auto flex items-center justify-between rounded-xl px-2.5 py-2"
        style={{ backgroundColor: "var(--widget-fill-quaternary)" }}
      >
        <div className="flex items-center gap-1.5 text-[11px]" style={{ color: "var(--widget-secondary)" }}>
          <CalendarClock className="size-3.5 MasterHrms-text-green" />
          <span>Payday</span>
        </div>
        <span className="text-[11.5px] font-semibold MasterHrms-tabular MasterHrms-text-green">
          {days > 0 ? (
            <>
              <AnimatedNumber value={days} />d <AnimatedNumber value={hrs} format={TWO} />h
            </>
          ) : (
            <>
              <AnimatedNumber value={hrs} format={TWO} />:<AnimatedNumber value={mins} format={TWO} />:
              <AnimatedNumber value={secs} format={TWO} trend={-1} />
            </>
          )}
        </span>
      </div>
    </MasterHrmsWidget>
  );
}
