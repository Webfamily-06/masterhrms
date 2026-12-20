'use client';

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, UserCheck, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AnimatedNumber,
  MasterHrmsAvatar,
  MasterHrmsTooltip,
  MasterHrmsWidget,
  MasterHrmsWidgetHeader,
} from "../primitives";
import type { MasterHrmsLeaveQueueItem, MasterHrmsLeaveRequestsData } from "../types";

type Phase = "idle" | "confirm" | "approved" | "declined";
const CONFIRM_MS = 5000;

/** MasterHrms HR Â· medium. Live Leave Requests queue + 7-working-day team shift cover with conflict warning & real Approve/Decline API actions. */
export function LeaveRequestWidget({
  data,
  index = 0,
  onDecision,
}: {
  data: MasterHrmsLeaveRequestsData;
  index?: number;
  onDecision?: (leaveId: string, action: "approve" | "reject") => Promise<void> | void;
}) {
  const sourceQueue = Array.isArray(data?.queue) ? data.queue : [];
  const [prevSourceQueue, setPrevSourceQueue] = useState<MasterHrmsLeaveQueueItem[]>(sourceQueue);
  const [queue, setQueue] = useState<MasterHrmsLeaveQueueItem[]>(sourceQueue);
  const [phase, setPhase] = useState<Phase>("idle");
  const [approvedLocal, setApprovedLocal] = useState<MasterHrmsLeaveQueueItem[]>([]);
  const delay = 0.3 + index * 0.06;

  if (prevSourceQueue !== sourceQueue) {
    setPrevSourceQueue(sourceQueue);
    setQueue(sourceQueue);
  }

  const req = queue[0] || null;
  const team = Array.isArray(data?.team) ? data.team : [];
  const days = Array.isArray(data?.days) ? data.days : [];
  const booked = data?.booked && typeof data.booked === "object" ? data.booked : {};
  const minCover = Number.isFinite(data?.minOnShift) ? data.minOnShift : 0;

  const offOn = (d: number, withPending: boolean) => {
    const off = (booked[d] ?? []).map((b) => ({ id: b.employeeId, name: b.name, why: b.why }));
    for (const a of approvedLocal) {
      if ((a.dayIndices ?? []).includes(d) && !off.some((o) => o.id === a.employeeId)) {
        off.push({ id: a.employeeId, name: a.employeeName, why: a.kind.toLowerCase() });
      }
    }
    if (withPending && req && phase !== "declined" && (req.dayIndices ?? []).includes(d)) {
      if (!off.some((o) => o.id === req.employeeId)) {
        off.push({ id: req.employeeId, name: req.employeeName, why: "pending" });
      }
    }
    return off;
  };

  const conflict =
    req && team.length > 0
      ? (req.dayIndices ?? []).find((d) => Math.max(0, team.length - offOn(d, true).length) < minCover)
      : undefined;

  useEffect(() => {
    if (phase === "confirm") {
      const t = window.setTimeout(() => setPhase("idle"), CONFIRM_MS);
      return () => window.clearTimeout(t);
    }
    if (phase === "approved" || phase === "declined") {
      const current = req;
      const decision: "approve" | "reject" = phase === "approved" ? "approve" : "reject";
      if (current && onDecision) {
        Promise.resolve(onDecision(current.id, decision)).catch(() => {});
      }
      const t = window.setTimeout(() => {
        if (phase === "approved" && current) setApprovedLocal((a) => [...a, current]);
        setQueue((q) => q.slice(1));
        setPhase("idle");
      }, 900);
      return () => window.clearTimeout(t);
    }
  }, [phase, req, onDecision]);

  const approve = () => {
    if (conflict !== undefined && phase === "idle") setPhase("confirm");
    else setPhase("approved");
  };

  return (
    <MasterHrmsWidget size="medium" index={index} label="Leave requests">
      <MasterHrmsWidgetHeader
        icon={<UserCheck className="size-4" />}
        tint="var(--ios-orange)"
        title="Leave Requests"
        subtitle={`${data?.departmentName || "Team"} · min ${minCover} on shift`}
        extra={
          <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap"
            style={{ backgroundColor: "var(--widget-fill-tertiary)", color: "var(--widget-secondary)" }}
          >
            <AnimatedNumber value={queue.length} trend={-1} /> pending
          </span>
        }
      />

      <div className="relative mt-2.5 h-[38px]">
        <AnimatePresence mode="popLayout" initial={false}>
          {req ? (
            <motion.div
              key={req.id}
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -30, filter: "blur(4px)", transition: { duration: 0.22 } }}
              transition={{ type: "spring", stiffness: 360, damping: 28, delay: queue.length === sourceQueue.length ? delay : 0 }}
              className="absolute inset-0 flex items-center gap-2.5"
            >
              <MasterHrmsAvatar name={req.employeeName} src={req.avatarUrl} size={36} />
              <div className="min-w-0 flex-1 leading-tight">
                <div className="truncate text-[13px] font-semibold" style={{ color: "var(--widget-heading)" }}>
                  {req.employeeName}{" "}
                  <span className="font-normal" style={{ color: "var(--widget-tertiary)" }}>
                    · {req.kind}
                  </span>
                </div>
                <div className="truncate text-[11px]" style={{ color: "var(--widget-tertiary)" }}>
                  <span className="font-medium" style={{ color: "var(--widget-secondary)" }}>
                    {req.range}
                  </span>{" "}
                  · {req.daysCount} {req.daysCount === 1 ? "day" : "days"} · {req.balance}
                </div>
              </div>
              <LeaveActions
                phase={phase}
                conflict={conflict !== undefined}
                onApprove={approve}
                onDecline={() => setPhase("declined")}
                onCancel={() => setPhase("idle")}
              />
            </motion.div>
          ) : (
            <motion.div
              key="clear"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              className="absolute inset-0 flex items-center gap-2"
            >
              <CheckCircle2 className="size-5 MasterHrms-text-green" />
              <div className="leading-tight">
                <div className="text-[13px] font-semibold" style={{ color: "var(--widget-heading)" }}>
                  All requests handled
                </div>
                <div className="text-[11px]" style={{ color: "var(--widget-tertiary)" }}>
                  Cover holds at {minCover}+ every working day
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="mt-auto">
        <div className="flex h-[14px] items-center justify-between text-[11px] leading-none">
          <span style={{ color: "var(--widget-tertiary)" }}>Team cover</span>
          <AnimatePresence mode="popLayout" initial={false}>
            {conflict !== undefined && phase !== "declined" ? (
              <motion.span
                key={`c-${req?.id}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="inline-flex items-center gap-1 font-semibold MasterHrms-text-red"
              >
                <AlertTriangle className="size-3" />
                {days[conflict]} drops to {Math.max(0, team.length - offOn(conflict, true).length)} on shift
              </motion.span>
            ) : null}
          </AnimatePresence>
        </div>

        <div className="mt-1.5 grid grid-cols-7 gap-1">
          {days.map((label, d) => {
            const off = offOn(d, true);
            const on = Math.max(0, team.length - off.length);
            const short = team.length > 0 && on < minCover;
            const pending = Boolean(req && phase !== "declined" && (req.dayIndices ?? []).includes(d));
            return (
              <MasterHrmsTooltip
                key={label}
                title={
                  off.length > 0
                    ? `Off: ${off.map((o) => `${o.name.split(" ")[0]} (${o.why})`).join(", ")}`
                    : "Full team on shift"
                }
              >
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={{ y: -2 }}
                  transition={{ type: "spring", stiffness: 380, damping: 24, delay: delay + 0.15 + d * 0.04 }}
                  className={cn("flex h-[52px] cursor-default flex-col items-center justify-center gap-1 rounded-lg transition-colors duration-300")}
                  style={{
                    backgroundColor: short
                      ? "color-mix(in srgb, var(--ios-red) 12%, transparent)"
                      : pending
                        ? "color-mix(in srgb, var(--ios-orange) 12%, transparent)"
                        : "var(--widget-fill-quaternary)",
                    boxShadow: short ? "inset 0 0 0 1px color-mix(in srgb, var(--ios-red) 40%, transparent)" : undefined,
                  }}
                >
                  <span className="text-[10px] leading-none whitespace-nowrap" style={{ color: "var(--widget-tertiary)" }}>
                    {label}
                  </span>
                  <span className="flex max-w-[42px] flex-wrap justify-center gap-[2px]">
                    {team.slice(0, 6).map((m) => {
                      const o = off.find((x) => x.id === m.id);
                      return (
                        <span
                          key={m.id}
                          className="size-[5px] rounded-full"
                          style={{
                            backgroundColor: !o
                              ? "var(--ios-teal)"
                              : o.why === "pending"
                                ? "var(--ios-orange)"
                                : "var(--widget-fill)",
                          }}
                        />
                      );
                    })}
                  </span>
                  <span
                    className={cn("text-[11px] leading-none font-semibold MasterHrms-tabular", short ? "MasterHrms-text-red" : "")}
                    style={!short ? { color: "var(--widget-heading)" } : undefined}
                  >
                    <AnimatedNumber value={on} />
                    <span className="font-normal" style={{ color: "var(--widget-tertiary)" }}>
                      /{team.length}
                    </span>
                  </span>
                </motion.div>
              </MasterHrmsTooltip>
            );
          })}
        </div>
      </div>
    </MasterHrmsWidget>
  );
}

function LeaveActions({
  phase,
  conflict,
  onApprove,
  onDecline,
  onCancel,
}: {
  phase: Phase;
  conflict: boolean;
  onApprove: () => void;
  onDecline: () => void;
  onCancel: () => void;
}) {
  if (phase === "approved" || phase === "declined") {
    const ok = phase === "approved";
    return (
      <motion.span
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 520, damping: 16 }}
        className={cn(
          "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold",
          ok ? "MasterHrms-text-green" : ""
        )}
        style={{
          backgroundColor: ok
            ? "color-mix(in srgb, var(--ios-green) 15%, transparent)"
            : "var(--widget-fill-tertiary)",
          color: ok ? undefined : "var(--widget-secondary)",
        }}
      >
        {ok ? <Check className="size-3.5" /> : <X className="size-3.5" />}
        {ok ? "Approved" : "Declined"}
      </motion.span>
    );
  }
  if (phase === "confirm") {
    return (
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancel"
          className="grid size-7 cursor-pointer place-items-center rounded-full"
          style={{ backgroundColor: "var(--widget-fill-tertiary)", color: "var(--widget-secondary)" }}
        >
          <X className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={onApprove}
          className="relative cursor-pointer overflow-hidden rounded-full px-3 py-1 text-[12px] font-semibold text-white"
          style={{ backgroundColor: "var(--ios-red)" }}
        >
          Approve anyway
          <motion.span
            className="absolute bottom-0 left-0 h-[2px] bg-white/75"
            initial={{ width: "100%" }}
            animate={{ width: "0%" }}
            transition={{ duration: CONFIRM_MS / 1000, ease: "linear" }}
          />
        </button>
      </div>
    );
  }
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        onClick={onDecline}
        aria-label="Decline"
        className="grid size-7 cursor-pointer place-items-center rounded-full transition-opacity hover:opacity-80"
        style={{ backgroundColor: "var(--widget-fill-tertiary)", color: "var(--widget-secondary)" }}
      >
        <X className="size-3.5" />
      </button>
      <button
        type="button"
        onClick={onApprove}
        className="inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
        style={{ backgroundColor: conflict ? "var(--ios-orange)" : "var(--ios-blue)" }}
      >
        {conflict ? <AlertTriangle className="size-3" /> : <Check className="size-3.5" />}
        Approve
      </button>
    </div>
  );
}
