'use client';

import { AnimatePresence, animate, motion, useMotionValue, useTransform } from "motion/react";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Lock, RotateCcw, Wallet } from "lucide-react";
import {
  AnimatedNumber,
  MasterHrmsTooltip,
  MasterHrmsWidget,
  MasterHrmsWidgetHeader,
} from "../primitives";
import type { MasterHrmsPayrollRunData } from "../types";

const HOLD_S = 1.2;
const TWO = { minimumIntegerDigits: 2 } as const;

/** MasterHrms HR Â· small. Real-time Payroll Run with rolling gross, live HH:MM:SS cut-off countdown, exceptions badge & 1.2s hold-to-approve sweep. */
export function PayrollRunWidget({
  data,
  index = 0,
  onApprove,
  onReopen,
}: {
  data: MasterHrmsPayrollRunData;
  index?: number;
  onApprove?: (runId: string) => Promise<void> | void;
  onReopen?: (runId: string) => Promise<void> | void;
}) {
  const delay = 0.3 + index * 0.06;
  const safeCutoff = Number.isFinite(data?.cutoffSeconds) ? data.cutoffSeconds : 0;
  const safeGross = Number.isFinite(data?.grossAmount) ? data.grossAmount : 0;
  const sourceApproved = Boolean(data?.approved);
  const exceptions = Array.isArray(data?.exceptions) ? data.exceptions : [];
  const [gross, setGross] = useState(0);
  const [prevSync, setPrevSync] = useState({ approved: sourceApproved, cutoff: safeCutoff });
  const [left, setLeft] = useState(safeCutoff);
  const [approved, setApproved] = useState(sourceApproved);
  const [holding, setHolding] = useState(false);
  const [busy, setBusy] = useState(false);

  if (prevSync.approved !== sourceApproved || prevSync.cutoff !== safeCutoff) {
    setPrevSync({ approved: sourceApproved, cutoff: safeCutoff });
    setApproved(sourceApproved);
    setLeft(safeCutoff);
  }

  const hold = useMotionValue(0);
  const width = useTransform(hold, (v) => `${v * 100}%`);
  const run = useRef<ReturnType<typeof animate> | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setGross(safeGross), delay * 1000 + 140);
    const c = window.setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(c);
      run.current?.stop();
    };
  }, [delay, safeGross]);

  const start = (e?: PointerEvent<HTMLButtonElement>) => {
    if (approved || busy) return;
    if (e) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}
    }
    setHolding(true);
    run.current?.stop();
    run.current = animate(hold, 1, {
      duration: HOLD_S * (1 - hold.get()),
      ease: "linear",
      onComplete: async () => {
        setHolding(false);
        setApproved(true);
        hold.set(0);
        if (data.runId && onApprove) {
          setBusy(true);
          try {
            await onApprove(data.runId);
          } catch {
            setApproved(false);
          } finally {
            setBusy(false);
          }
        }
      },
    });
  };

  const cancel = () => {
    if (approved) return;
    setHolding(false);
    run.current?.stop();
    run.current = animate(hold, 0, { duration: 0.25, ease: "easeOut" });
  };

  const handleReopen = async () => {
    setApproved(false);
    if (data.runId && onReopen) {
      setBusy(true);
      try {
        await onReopen(data.runId);
      } catch {
        setApproved(true);
      } finally {
        setBusy(false);
      }
    }
  };

  const h = Math.floor(left / 3600);
  const m = Math.floor((left % 3600) / 60);
  const s = left % 60;
  const formattedCutoff = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  const safeCurrency = /^[A-Z]{3}$/.test(data?.currency || "") ? data.currency : "INR";

  return (
    <MasterHrmsWidget
      size="small"
      index={index}
      label="Payroll run"
    >
      <MasterHrmsWidgetHeader
        icon={<Wallet className="size-4" />}
        tint="var(--ios-green)"
        title="Payroll"
        subtitle={data.payDateLabel}
      />

      <AnimatedNumber
        value={gross}
        format={{
          style: "currency",
          currency: safeCurrency,
          notation: "compact",
          minimumFractionDigits: gross >= 1000 ? 2 : 0,
          maximumFractionDigits: 2,
        }}
        className="mt-2 text-[25px] leading-none font-semibold tracking-tight"
        style={{ color: "var(--widget-heading)" }}
      />

      <div className="mt-1 h-[14px] text-[11px] leading-[14px] whitespace-nowrap" style={{ color: "var(--widget-tertiary)" }}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={approved ? "ok" : "due"}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
          >
            {approved ? (
              <span className="flex items-center gap-1">
                <Lock className="size-3 MasterHrms-text-green" />
                Locked · {data?.headcount ?? 0} people
              </span>
            ) : (
              <span className="MasterHrms-tabular">
                {left > 0 ? (
                  <>
                    Cut-off in{" "}
                    <span className="font-semibold MasterHrms-text-orange">{formattedCutoff}</span>
                  </>
                ) : (
                  <span className="font-semibold MasterHrms-text-orange">Cut-off ready</span>
                )}
              </span>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {exceptions.length > 0 ? (
        <MasterHrmsTooltip
          title={
            <div className="space-y-0.5 text-[11px] leading-snug">
              {exceptions.map((x) => (
                <div key={x}>• {x}</div>
              ))}
            </div>
          }
        >
          <motion.span
            className="mt-2 inline-flex w-fit cursor-default items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold MasterHrms-text-orange"
            style={{ backgroundColor: "color-mix(in srgb, var(--ios-orange) 15%, transparent)" }}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            whileHover={{ scale: 1.05 }}
            transition={{ type: "spring", stiffness: 380, damping: 22, delay: delay + 0.2 }}
          >
            <AlertTriangle className="size-3" /> {exceptions.length}{" "}
            {exceptions.length === 1 ? "exception" : "exceptions"}
          </motion.span>
        </MasterHrmsTooltip>
      ) : (
        <motion.span
          className="mt-2 inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold MasterHrms-text-green"
          style={{ backgroundColor: "color-mix(in srgb, var(--ios-green) 14%, transparent)" }}
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: "spring", stiffness: 380, damping: 22, delay: delay + 0.2 }}
        >
          <Check className="size-3" /> {data?.periodLabel || "Current cycle"} ready
        </motion.span>
      )}

      <div className="relative mt-auto h-8">
        <AnimatePresence mode="popLayout" initial={false}>
          {approved ? (
            <motion.div
              key="done"
              className="absolute inset-0 flex gap-1.5"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 420, damping: 26 }}
            >
              <span
                className="flex flex-1 items-center justify-center gap-1 rounded-full text-[12.5px] font-semibold MasterHrms-text-green"
                style={{ backgroundColor: "color-mix(in srgb, var(--ios-green) 15%, transparent)" }}
              >
                <Check className="size-3.5" /> Approved
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={handleReopen}
                aria-label="Reopen run"
                className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full transition-opacity hover:opacity-80 disabled:opacity-50"
                style={{
                  backgroundColor: "var(--widget-fill-tertiary)",
                  color: "var(--widget-secondary)",
                }}
              >
                <RotateCcw className="size-3.5" />
              </button>
            </motion.div>
          ) : (
            <motion.button
              key="hold"
              type="button"
              disabled={!data.runId}
              className="absolute inset-0 grid cursor-pointer touch-none select-none place-items-center overflow-hidden rounded-full outline-none disabled:cursor-not-allowed disabled:opacity-60"
              style={{ backgroundColor: "color-mix(in srgb, var(--ios-green) 15%, transparent)" }}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: holding ? 0.97 : 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 420, damping: 26 }}
              onPointerDown={start}
              onPointerUp={cancel}
              onPointerCancel={cancel}
              onPointerLeave={cancel}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
                  e.preventDefault();
                  start();
                }
              }}
              onKeyUp={cancel}
              aria-label="Hold to approve payroll"
            >
              <span className="relative text-[12.5px] font-semibold MasterHrms-text-green">
                {!data?.runId ? "No active run" : holding ? "Keep holding…" : "Hold to approve"}
              </span>
              <motion.span
                className="bg-ios-green-deep absolute inset-y-0 left-0 overflow-hidden"
                style={{ width }}
                aria-hidden
              >
                {holding ? (
                  <span className="flex h-full w-full items-center justify-center text-[12.5px] font-semibold whitespace-nowrap text-white">
                    Keep holding…
                  </span>
                ) : null}
              </motion.span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </MasterHrmsWidget>
  );
}
