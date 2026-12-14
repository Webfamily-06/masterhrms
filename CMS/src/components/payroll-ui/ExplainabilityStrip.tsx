"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type ExplainabilityTone = "info" | "success" | "warning" | "danger" | "neutral";

export interface ExplainabilityAction {
  label: string;
  href?: string;
  onClick?: () => void;
  icon?: string;
  variant?: "outline" | "soft" | "ghost" | "primary";
}

export interface ExplainabilityStripProps {
  tone?: ExplainabilityTone;
  /** Short bold heading (e.g. "Note", "Why net pay changed", "Cut-off warning"). */
  title?: string;
  /** Plain-language explanation text. */
  description?: React.ReactNode;
  /** Alternative body slot when passing rich explanation copy. */
  children?: React.ReactNode;
  /** Optional custom icon (Phosphor class name string or ReactNode). */
  icon?: React.ReactNode | string;
  /** Optional right-aligned inline action button/link or custom ReactNode. */
  action?: ExplainabilityAction | React.ReactNode;
  /** Optional dismiss callback; renders an accessible close icon button when provided. */
  onDismiss?: () => void;
  /** Compact density for tight cards or drawers. */
  compact?: boolean;
  className?: string;
}

const TONE_CONFIG: Record<
  ExplainabilityTone,
  {
    container: string;
    iconBox: string;
    title: string;
    defaultIcon: string;
  }
> = {
  info: {
    container:
      "border-sky-500/25 border-l-sky-600 dark:border-l-sky-400 bg-sky-500/[0.06] dark:bg-sky-500/10",
    iconBox: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
    title: "text-sky-900 dark:text-sky-200",
    defaultIcon: "ph ph-info",
  },
  success: {
    container:
      "border-emerald-500/25 border-l-emerald-600 dark:border-l-emerald-400 bg-emerald-500/[0.06] dark:bg-emerald-500/10",
    iconBox: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
    title: "text-emerald-900 dark:text-emerald-200",
    defaultIcon: "ph ph-check-circle",
  },
  warning: {
    container:
      "border-amber-500/30 border-l-amber-500 dark:border-l-amber-400 bg-amber-500/[0.07] dark:bg-amber-500/10",
    iconBox: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
    title: "text-amber-950 dark:text-amber-200",
    defaultIcon: "ph ph-warning",
  },
  danger: {
    container:
      "border-rose-500/30 border-l-rose-600 dark:border-l-rose-400 bg-rose-500/[0.06] dark:bg-rose-500/10",
    iconBox: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
    title: "text-rose-950 dark:text-rose-200",
    defaultIcon: "ph ph-warning-circle",
  },
  neutral: {
    container: "border-border/80 border-l-primary bg-muted/45 dark:bg-muted/35",
    iconBox: "bg-muted text-muted-foreground",
    title: "text-foreground",
    defaultIcon: "ph ph-lightbulb",
  },
};

function isActionConfig(
  action: ExplainabilityAction | React.ReactNode,
): action is ExplainabilityAction {
  return (
    typeof action === "object" &&
    action !== null &&
    !React.isValidElement(action) &&
    "label" in action &&
    typeof (action as ExplainabilityAction).label === "string"
  );
}

export function ExplainabilityStrip({
  tone = "info",
  title = "Note",
  description,
  children,
  icon,
  action,
  onDismiss,
  compact = false,
  className,
}: ExplainabilityStripProps) {
  const cfg = TONE_CONFIG[tone] ?? TONE_CONFIG.info;
  const body = description ?? children;

  const renderIcon = () => {
    if (typeof icon === "string") {
      return <i className={cn(icon, "text-sm leading-none")} />;
    }
    if (icon) return icon;
    return <i className={cn(cfg.defaultIcon, "text-sm leading-none")} />;
  };

  const renderAction = () => {
    if (!action) return null;
    if (!isActionConfig(action)) return action;

    const btnVariant = action.variant ?? "outline";
    const content = (
      <>
        <span>{action.label}</span>
        {action.icon ? (
          <i aria-hidden="true" className={cn(action.icon, "text-xs")} />
        ) : (
          <i aria-hidden="true" className="ph ph-arrow-right text-xs" />
        )}
      </>
    );

    if (action.href) {
      return (
        <Button asChild size="sm" variant={btnVariant} className="shrink-0">
          <Link href={action.href}>{content}</Link>
        </Button>
      );
    }

    return (
      <Button
        type="button"
        size="sm"
        variant={btnVariant}
        onClick={action.onClick}
        className="shrink-0"
      >
        {content}
      </Button>
    );
  };

  return (
    <div
      role={tone === "danger" ? "alert" : "note"}
      className={cn(
        "flex flex-col gap-3 rounded-xl border border-l-[3px] sm:flex-row sm:items-center sm:justify-between",
        compact ? "px-3 py-2.5" : "px-4 py-3",
        cfg.container,
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <span
          aria-hidden="true"
          className={cn(
            "mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-lg",
            cfg.iconBox,
          )}
        >
          {renderIcon()}
        </span>

        <div className="min-w-0 space-y-0.5 text-xs leading-relaxed">
          {title && (
            <p className={cn("font-semibold leading-snug", cfg.title)}>{title}</p>
          )}
          {body && <div className="text-muted-foreground">{body}</div>}
        </div>
      </div>

      {(action || onDismiss) && (
        <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
          {renderAction()}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss note"
              className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <i aria-hidden="true" className="ph ph-x text-xs" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
