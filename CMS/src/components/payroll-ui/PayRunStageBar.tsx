"use client";

import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export type PayRunStageKey = "prepare" | "inputs" | "review" | "pay" | "payslips";

export interface PayRunStageItem {
  key: PayRunStageKey;
  stepNumber: number;
  label: string;
  href: string;
  badge?: string | number;
  disabled?: boolean;
}

export const DEFAULT_PAY_RUN_STAGES: PayRunStageItem[] = [
  {
    key: "prepare",
    stepNumber: 1,
    label: "Prepare",
    href: "/hr/payroll/dashboard",
  },
  {
    key: "inputs",
    stepNumber: 2,
    label: "Collect Inputs",
    href: "/hr/payroll/variable-inputs",
  },
  {
    key: "review",
    stepNumber: 3,
    label: "Review & Approve",
    href: "/hr/payroll/runs",
  },
  {
    key: "pay",
    stepNumber: 4,
    label: "Pay",
    href: "/hr/payroll/disbursements",
  },
  {
    key: "payslips",
    stepNumber: 5,
    label: "Payslips",
    href: "/hr/payroll/payslips",
  },
];

export interface PayRunStageBarProps {
  /** Currently active stage key or 1-based step number (1–5). */
  activeStage: PayRunStageKey | number;
  /** Optional explicit completed stages; defaults to all stages before `activeStage`. */
  completedStages?: Array<PayRunStageKey | number>;
  /** Override hrefs, labels, or badges for any stage. */
  stages?: Partial<Record<PayRunStageKey, Partial<PayRunStageItem>>> | PayRunStageItem[];
  /** Optional period indicator (e.g. "December 2026"). */
  periodLabel?: string;
  /** Optional trailing status pill (e.g. "Cut-off in 2 days"). */
  statusText?: string;
  /** Optional click handler if caller wants to intercept or track stage changes. */
  onStageSelect?: (stage: PayRunStageItem) => void;
  className?: string;
}

function resolveStageKey(stage: PayRunStageKey | number, list: PayRunStageItem[]): PayRunStageKey {
  if (typeof stage === "number") {
    const found = list.find((s) => s.stepNumber === stage) ?? list[Math.max(0, stage - 1)];
    return found?.key ?? "prepare";
  }
  return stage;
}

export function PayRunStageBar({
  activeStage,
  completedStages,
  stages,
  periodLabel,
  statusText,
  onStageSelect,
  className,
}: PayRunStageBarProps) {
  const resolvedStages: PayRunStageItem[] = React.useMemo(() => {
    if (Array.isArray(stages)) return stages;
    if (!stages) return DEFAULT_PAY_RUN_STAGES;
    return DEFAULT_PAY_RUN_STAGES.map((base) => ({
      ...base,
      ...(stages[base.key] ?? {}),
    }));
  }, [stages]);

  const activeKey = resolveStageKey(activeStage, resolvedStages);
  const activeIndex = Math.max(
    0,
    resolvedStages.findIndex((s) => s.key === activeKey),
  );

  const completedSet = React.useMemo(() => {
    if (completedStages) {
      return new Set(completedStages.map((s) => resolveStageKey(s, resolvedStages)));
    }
    return new Set(resolvedStages.slice(0, activeIndex).map((s) => s.key));
  }, [completedStages, resolvedStages, activeIndex]);

  return (
    <div
      className={cn(
        "rounded-xl border border-border/80 bg-card px-2 py-2 shadow-xs",
        className,
      )}
    >
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        {periodLabel && (
          <div className="flex shrink-0 items-center gap-2 px-2">
            <span className="inline-flex size-6 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <i aria-hidden="true" className="ph ph-calendar-blank text-xs" />
            </span>
            <span className="text-xs font-semibold text-foreground">{periodLabel}</span>
          </div>
        )}

        <nav aria-label="Pay run stages" className="min-w-0 flex-1 overflow-x-auto">
          <ol className="flex min-w-max items-center gap-1">
            {resolvedStages.map((stage, idx) => {
              const isActive = stage.key === activeKey;
              const isCompleted = !isActive && completedSet.has(stage.key);
              const isLast = idx === resolvedStages.length - 1;

              const stepPill = (
                <span
                  className={cn(
                    "inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
                    isActive
                      ? "border border-primary/25 bg-primary/10 font-semibold text-primary shadow-2xs dark:bg-primary/15"
                      : isCompleted
                        ? "border border-transparent text-foreground hover:bg-muted/70"
                        : "border border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                    stage.disabled && "pointer-events-none opacity-50",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums",
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : isCompleted
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                          : "bg-muted text-muted-foreground",
                    )}
                  >
                    {isCompleted ? (
                      <i className="ph-bold ph-check text-[10px]" />
                    ) : (
                      stage.stepNumber
                    )}
                  </span>

                  <span className="whitespace-nowrap">
                    <span className="text-muted-foreground/75">{stage.stepNumber} · </span>
                    {stage.label}
                  </span>

                  {stage.badge !== undefined && stage.badge !== null && stage.badge !== "" && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums",
                        isActive
                          ? "bg-primary/15 text-primary"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {stage.badge}
                    </span>
                  )}
                </span>
              );

              return (
                <li key={stage.key} className="flex items-center gap-1">
                  {stage.disabled ? (
                    <span aria-disabled="true">{stepPill}</span>
                  ) : (
                    <Link
                      href={stage.href}
                      aria-current={isActive ? "step" : undefined}
                      onClick={() => onStageSelect?.(stage)}
                      className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
                    >
                      {stepPill}
                    </Link>
                  )}

                  {!isLast && (
                    <i
                      aria-hidden="true"
                      className="ph ph-caret-right shrink-0 text-[10px] text-muted-foreground/45"
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </nav>

        {statusText && (
          <div className="hidden shrink-0 items-center gap-1.5 border-l border-border/70 pl-3 pr-2 text-[11px] font-medium text-muted-foreground xl:flex">
            <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
            <span className="whitespace-nowrap">{statusText}</span>
          </div>
        )}
      </div>
    </div>
  );
}
