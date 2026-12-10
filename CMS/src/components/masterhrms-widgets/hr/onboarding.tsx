'use client';

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import {
  Check,
  FileText,
  IdCard,
  KeyRound,
  Laptop,
  MessageSquare,
  Send,
  ShieldCheck,
  Target,
  Users,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AnimatedNumber,
  MasterHrmsAvatar,
  MasterHrmsWidget,
  MasterHrmsWidgetHeader,
} from "../primitives";
import type { MasterHrmsOnboardingData, MasterHrmsOnboardingStatus, MasterHrmsOnboardingTask } from "../types";

function TaskIcon({ category, className }: { category: string; className?: string }) {
  const c = String(category || "").toLowerCase();
  if (c.includes("it") || c.includes("laptop") || c.includes("equip")) return <Laptop className={className} />;
  if (c.includes("sso") || c.includes("key") || c.includes("access")) return <KeyRound className={className} />;
  if (c.includes("badge") || c.includes("id") || c.includes("profile")) return <IdCard className={className} />;
  if (c.includes("sec") || c.includes("bgv") || c.includes("verify")) return <ShieldCheck className={className} />;
  if (c.includes("team") || c.includes("buddy")) return <Users className={className} />;
  if (c.includes("chat") || c.includes("1:1")) return <MessageSquare className={className} />;
  if (c.includes("target") || c.includes("goal")) return <Target className={className} />;
  if (c.includes("doc") || c.includes("paper") || c.includes("tax")) return <FileText className={className} />;
  return <Sparkles className={className} />;
}

function chipStyle(status: MasterHrmsOnboardingStatus): { bg: string; color: string } {
  if (status === "done") return { bg: "color-mix(in srgb, var(--ios-green) 16%, transparent)", color: "var(--ios-green)" };
  if (status === "active") return { bg: "color-mix(in srgb, var(--ios-blue) 16%, transparent)", color: "var(--ios-blue)" };
  if (status === "blocked") return { bg: "var(--ios-red)", color: "#ffffff" };
  return { bg: "var(--widget-fill-tertiary)", color: "var(--widget-tertiary)" };
}

type NudgeState = "idle" | "sending" | "sent";

/** MasterHrms HR Â· medium. Live 5-day onboarding / work milestone progress track with animated line, pulsing Today dot, spinning active ring, pulsing red blocked halo & live Nudge button. */
export function OnboardingWidget({
  data,
  index = 0,
  titleSuffix = "first week",
  onNudge,
}: {
  data: MasterHrmsOnboardingData;
  index?: number;
  titleSuffix?: string;
  onNudge?: (task: MasterHrmsOnboardingTask, hireName: string) => Promise<void> | void;
}) {
  const delay = 0.3 + index * 0.06;
  const [hover, setHover] = useState<MasterHrmsOnboardingTask | null>(null);
  const [nudge, setNudge] = useState<NudgeState>("idle");
  const [sentTime, setSentTime] = useState<string>("");

  const days = data.days;
  const allTasks = days.flatMap((d) => d.tasks);
  const defaultTask =
    allTasks.find((t) => t.status === "blocked") ||
    allTasks.find((t) => t.status === "active") ||
    allTasks[0] ||
    null;

  const activeTask = hover ?? defaultTask;
  const todayIdx = Math.max(0, Math.min(Math.max(days.length - 1, 0), data.todayIndex));
  const col = (i: number) => `${((i + 0.5) / Math.max(days.length, 1)) * 100}%`;

  const sendNudge = async () => {
    if (nudge !== "idle" || !activeTask) return;
    setNudge("sending");
    try {
      if (onNudge) await onNudge(activeTask, data.hireName);
      setSentTime(
        new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(new Date())
      );
      setNudge("sent");
    } catch {
      setNudge("idle");
    }
  };

  return (
    <MasterHrmsWidget size="medium" index={index} label="Onboarding progress">
      <MasterHrmsWidgetHeader
        icon={<MasterHrmsAvatar name={data.hireName} src={data.hireAvatarUrl} size={28} />}
        tint="transparent"
        title={data.hasHire ? `${data.hireName} Â· ${titleSuffix}` : data.hireName}
        subtitle={
          data.hireDepartment
            ? `${data.hireRole} Â· ${data.hireDepartment}`
            : data.hireRole
        }
        extra={
          <div className="text-right leading-none whitespace-nowrap">
            <span className="text-[18px] font-semibold tracking-tight" style={{ color: "var(--widget-heading)" }}>
              <AnimatedNumber value={data.doneCount} />
              <span className="text-[12px] font-medium" style={{ color: "var(--widget-tertiary)" }}>
                /{data.totalCount}
              </span>
            </span>
            <div className="mt-0.5 text-[10px]" style={{ color: "var(--widget-tertiary)" }}>
              tasks done
            </div>
          </div>
        }
      />

      {days.length === 0 ? (
        <div
          className="mt-auto flex h-[110px] flex-col items-center justify-center rounded-2xl text-center"
          style={{ backgroundColor: "var(--widget-fill-quaternary)" }}
        >
          <Check className="mb-1 size-5 MasterHrms-text-green" />
          <div className="text-[12.5px] font-semibold" style={{ color: "var(--widget-heading)" }}>
            All onboarding tasks complete
          </div>
          <div className="text-[11px]" style={{ color: "var(--widget-tertiary)" }}>
            New checklists will appear automatically
          </div>
        </div>
      ) : (
        <>
          <div className="relative mt-3.5 h-[13px] text-[11px] leading-none">
            {days.map((d, i) => (
              <span
                key={`${d.label}-${i}`}
                className={cn(
                  "absolute -translate-x-1/2 whitespace-nowrap MasterHrms-tabular",
                  i === todayIdx ? "font-semibold MasterHrms-text-blue" : ""
                )}
                style={{ left: col(i), color: i === todayIdx ? undefined : "var(--widget-tertiary)" }}
              >
                {i === todayIdx ? "Today" : d.label}
              </span>
            ))}
          </div>

          <div className="relative mt-1.5 h-2">
            <span
              className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full"
              style={{ backgroundColor: "var(--widget-fill-secondary)" }}
            />
            <motion.span
              className="absolute left-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full"
              style={{ backgroundColor: "var(--ios-green)" }}
              initial={{ width: 0 }}
              animate={{ width: col(todayIdx) }}
              transition={{ type: "spring", stiffness: 70, damping: 18, delay }}
            />
            {days.map((d, i) => (
              <motion.span
                key={`dot-${d.label}-${i}`}
                className="absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{
                  left: col(i),
                  backgroundColor:
                    i < todayIdx ? "var(--ios-green)" : i === todayIdx ? "var(--ios-blue)" : "var(--widget-fill)",
                  boxShadow: "0 0 0 2px var(--widget-surface)",
                }}
                initial={{ scale: 0 }}
                animate={i === todayIdx ? { scale: [1, 1.5, 1] } : { scale: 1 }}
                transition={
                  i === todayIdx
                    ? { duration: 1.8, repeat: Infinity, ease: "easeInOut", delay: delay + 0.6 }
                    : { type: "spring", stiffness: 400, damping: 20, delay: delay + i * 0.12 }
                }
              />
            ))}
          </div>

          <div className="mt-3.5 flex" onMouseLeave={() => setHover(null)}>
            {days.map((d, di) => (
              <div key={`col-${d.label}-${di}`} className="flex flex-1 justify-center gap-[3px]">
                {d.tasks.map((task, ti) => {
                  const on = hover?.id === task.id;
                  const isBlocked = task.status === "blocked";
                  const style = chipStyle(task.status);
                  return (
                    <motion.button
                      type="button"
                      key={task.id}
                      aria-label={`${task.name}: ${task.status}`}
                      className="relative grid size-[22px] cursor-pointer place-items-center rounded-full outline-none"
                      style={{
                        backgroundColor: style.bg,
                        color: style.color,
                        boxShadow: on ? "inset 0 0 0 1.5px currentColor" : undefined,
                      }}
                      initial={{ opacity: 0, y: 6, scale: 0.6 }}
                      animate={{ opacity: 1, y: 0, scale: on ? 1.15 : 1 }}
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 22,
                        delay: hover ? 0 : delay + 0.2 + di * 0.1 + ti * 0.04,
                      }}
                      onMouseEnter={() => setHover(task)}
                      onClick={() => setHover(task)}
                      onFocus={() => setHover(task)}
                    >
                      {isBlocked && nudge !== "sent" ? (
                        <motion.span
                          className="absolute inset-0 rounded-full border-2"
                          style={{ borderColor: "var(--ios-red)" }}
                          animate={{ scale: [1, 1.6], opacity: [0.65, 0] }}
                          transition={{ duration: 1.6, repeat: Infinity, ease: "easeOut" }}
                        />
                      ) : null}
                      {task.status === "active" ? (
                        <motion.span
                          className="absolute inset-0 rounded-full border-[1.5px] border-r-transparent"
                          style={{ borderColor: "var(--ios-blue)", borderRightColor: "transparent" }}
                          animate={{ rotate: 360 }}
                          transition={{ duration: 2.4, repeat: Infinity, ease: "linear" }}
                        />
                      ) : null}
                      <TaskIcon category={task.category} className="size-3" />
                    </motion.button>
                  );
                })}
              </div>
            ))}
          </div>

          {activeTask ? (
            <div
              className="mt-auto flex h-8 items-center gap-2 pt-1.5"
              style={{ borderTop: "0.5px solid var(--widget-split)" }}
            >
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={activeTask.id}
                  className="min-w-0 flex-1 leading-tight whitespace-nowrap"
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 6 }}
                  transition={{ duration: 0.16 }}
                >
                  <div className="truncate text-[12px]">
                    <span className="font-semibold" style={{ color: "var(--widget-heading)" }}>
                      {activeTask.name}
                    </span>
                    <span style={{ color: "var(--widget-tertiary)" }}> Â· {activeTask.owner}</span>
                  </div>
                  <div
                    className={cn(
                      "truncate text-[11px]",
                      activeTask.status === "blocked"
                        ? nudge === "sent"
                          ? ""
                          : "MasterHrms-text-red"
                        : activeTask.status === "active"
                          ? "MasterHrms-text-blue"
                          : ""
                    )}
                    style={{
                      color:
                        activeTask.status === "blocked" && nudge === "sent"
                          ? "var(--widget-secondary)"
                          : activeTask.status !== "blocked" && activeTask.status !== "active"
                            ? "var(--widget-tertiary)"
                            : undefined,
                    }}
                  >
                    {activeTask.status === "blocked" && nudge === "sent"
                      ? `Reminder sent to ${activeTask.owner}${sentTime ? ` Â· ${sentTime}` : ""}`
                      : activeTask.note}
                  </div>
                </motion.div>
              </AnimatePresence>
              {activeTask.status === "blocked" && onNudge ? (
                nudge === "sent" ? (
                  <motion.span
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold MasterHrms-text-green"
                    style={{ backgroundColor: "color-mix(in srgb, var(--ios-green) 15%, transparent)" }}
                  >
                    <Check className="size-3" /> Nudged
                  </motion.span>
                ) : (
                  <button
                    type="button"
                    disabled={nudge === "sending"}
                    onClick={sendNudge}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold MasterHrms-text-red transition-opacity hover:opacity-85 disabled:opacity-50"
                    style={{ backgroundColor: "color-mix(in srgb, var(--ios-red) 14%, transparent)" }}
                  >
                    <Send className="size-3" /> {nudge === "sending" ? "Sendingâ€¦" : "Nudge"}
                  </button>
                )
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </MasterHrmsWidget>
  );
}
