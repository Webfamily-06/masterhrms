'use client';

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { AlertTriangle, Briefcase } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AnimatedNumber,
  MasterHrmsAvatar,
  MasterHrmsTooltip,
  MasterHrmsWidget,
  MasterHrmsWidgetHeader,
} from "../primitives";
import type { MasterHrmsOpenRolesData } from "../types";

const STAGES = [
  { label: "Applied", bar: "var(--widget-fill)", textClass: "" },
  { label: "Screen", bar: "color-mix(in srgb, var(--ios-blue) 60%, transparent)", textClass: "MasterHrms-text-blue" },
  { label: "Interview", bar: "var(--ios-indigo)", textClass: "MasterHrms-text-indigo" },
  { label: "Offer", bar: "var(--ios-green)", textClass: "MasterHrms-text-green" },
] as const;

/** MasterHrms HR Â· medium. Live Open Roles pipeline with interactive stage column highlighting, animated micro-bars & days-open SLA warning. */
export function OpenRolesWidget({
  data,
  index = 0,
}: {
  data: MasterHrmsOpenRolesData;
  index?: number;
}) {
  const [stage, setStage] = useState<number | null>(null);
  const delay = 0.3 + index * 0.06;

  const roles = Array.isArray(data?.roles) ? data.roles : [];
  const staleThreshold = Number.isFinite(data?.staleThreshold) ? data.staleThreshold : 30;
  const openReqs = Number.isFinite(data?.openReqs) ? data.openReqs : 0;
  const maxPerStage = STAGES.map((_, s) => Math.max(1, ...roles.map((r) => r.pipe?.[s] ?? 0)));
  const totals = STAGES.map((_, s) => roles.reduce((n, r) => n + (r.pipe?.[s] ?? 0), 0));

  return (
    <MasterHrmsWidget size="medium" index={index} label="Open roles">
      <MasterHrmsWidgetHeader
        icon={<Briefcase className="size-4" />}
        tint="var(--ios-indigo)"
        title="Open Roles"
        subtitle="Applied · Screen · Interview · Offer"
        extra={
          <div className="w-[96px] text-right leading-tight whitespace-nowrap">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={stage ?? "all"}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className={cn("text-[11px]", stage !== null ? STAGES[stage].textClass : "")}
                style={stage === null || stage === 0 ? { color: "var(--widget-tertiary)" } : undefined}
              >
                {stage === null ? `${openReqs} open reqs` : STAGES[stage].label}
              </motion.div>
            </AnimatePresence>
            <div className="text-[15px] font-semibold" style={{ color: "var(--widget-heading)" }}>
              <AnimatedNumber value={stage === null ? roles.length : totals[stage]} />
              <span className="ml-0.5 text-[11px] font-medium" style={{ color: "var(--widget-tertiary)" }}>
                {stage === null ? "priority" : "people"}
              </span>
            </div>
          </div>
        }
      />

      {roles.length === 0 ? (
        <div
          className="mt-3 flex flex-1 flex-col items-center justify-center rounded-2xl text-center"
          style={{ backgroundColor: "var(--widget-fill-quaternary)" }}
        >
          <Briefcase className="mb-1 size-5 MasterHrms-text-indigo" />
          <div className="text-[12.5px] font-semibold" style={{ color: "var(--widget-heading)" }}>
            No open requisitions
          </div>
          <div className="text-[11px]" style={{ color: "var(--widget-tertiary)" }}>
            Published roles & live ATS candidates will appear here
          </div>
        </div>
      ) : (
        <div className="mt-1.5 flex min-h-0 flex-1 flex-col" onMouseLeave={() => setStage(null)}>
          {roles.map((r, ri) => {
            const stale = r.days > staleThreshold;
            const pipe = Array.isArray(r.pipe) ? r.pipe : [0, 0, 0, 0];
            return (
              <motion.div
                key={r.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 360, damping: 28, delay: delay + ri * 0.07 }}
                className="flex min-h-[34px] shrink-0 items-center gap-2 py-0.5"
                style={ri > 0 ? { borderTop: "0.5px solid var(--widget-split)" } : undefined}
              >
                <MasterHrmsTooltip title={`Hiring manager · ${r.manager}`}>
                  <span className="grid">
                    <MasterHrmsAvatar name={r.manager} src={r.managerAvatarUrl} size={24} />
                  </span>
                </MasterHrmsTooltip>
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="truncate text-[12px] font-semibold" style={{ color: "var(--widget-heading)" }}>
                    {r.title}
                  </div>
                  <div className="truncate text-[10.5px]" style={{ color: "var(--widget-tertiary)" }}>
                    {r.team}
                  </div>
                </div>
                <div className="flex shrink-0 gap-0.5">
                  {pipe.map((n, s) => {
                    const on = stage === s;
                    const dim = stage !== null && !on;
                    return (
                      <div
                        key={s}
                        onMouseEnter={() => setStage(s)}
                        onClick={() => setStage(on ? null : s)}
                        className="flex w-[30px] cursor-pointer flex-col items-center rounded-md py-0.5 transition-colors"
                        style={on ? { backgroundColor: "var(--widget-fill-tertiary)" } : undefined}
                      >
                        <span
                          className={cn(
                            "text-[12px] leading-[14px] font-semibold MasterHrms-tabular transition-colors",
                            n > 0 && on ? STAGES[s].textClass : ""
                          )}
                          style={
                            n === 0 || dim
                              ? { color: "var(--widget-tertiary)" }
                              : !on || s === 0
                                ? { color: "var(--widget-heading)" }
                                : undefined
                          }
                        >
                          {n}
                        </span>
                        <span
                          className="mt-0.5 h-[3px] w-5 overflow-hidden rounded-full"
                          style={{ backgroundColor: "var(--widget-fill-quaternary)" }}
                        >
                          <motion.span
                            className="block h-full origin-left rounded-full"
                            style={{ backgroundColor: STAGES[s].bar }}
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: n / maxPerStage[s] }}
                            transition={{
                              type: "spring",
                              stiffness: 120,
                              damping: 18,
                              delay: delay + 0.25 + ri * 0.07 + s * 0.05,
                            }}
                          />
                        </span>
                      </div>
                    );
                  })}
                </div>
                <MasterHrmsTooltip
                  title={
                    stale
                      ? `Open ${r.days} days · exceeds ${staleThreshold}d SLA`
                      : `${r.days} days open`
                  }
                >
                  <span
                    className={cn(
                      "inline-flex w-[44px] shrink-0 cursor-default items-center justify-center gap-0.5 rounded-full py-0.5 text-[11px] font-semibold MasterHrms-tabular",
                      stale ? "MasterHrms-text-red" : ""
                    )}
                    style={{
                      backgroundColor: stale
                        ? "color-mix(in srgb, var(--ios-red) 15%, transparent)"
                        : "var(--widget-fill-tertiary)",
                      color: stale ? undefined : "var(--widget-secondary)",
                    }}
                  >
                    {stale ? <AlertTriangle className="size-2.5" /> : null}
                    {r.days}d
                  </span>
                </MasterHrmsTooltip>
              </motion.div>
            );
          })}
        </div>
      )}
    </MasterHrmsWidget>
  );
}
