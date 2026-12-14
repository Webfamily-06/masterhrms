"use client";

import * as React from "react";
import Link from "next/link";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

// ─── PaydeskStatusDot ────────────────────────────────────────────────────────

export type PaydeskStatusTone = "ready" | "missing" | "hold" | "warning";

export interface PaydeskStatusDotProps {
  status: PaydeskStatusTone;
  /** Visible text label next to the dot. Pass `showLabel` to use default status text. */
  label?: string;
  showLabel?: boolean;
  /** Show subtle outer halo ring. Default true. */
  ring?: boolean;
  /** Show gentle pulse indicator for attention-needed states. */
  pulse?: boolean;
  size?: "sm" | "md";
  className?: string;
}

const STATUS_DOT_STYLES: Record<
  PaydeskStatusTone,
  {
    dot: string;
    ring: string;
    text: string;
    defaultLabel: string;
  }
> = {
  ready: {
    dot: "bg-emerald-500 dark:bg-emerald-400",
    ring: "ring-emerald-500/25",
    text: "text-emerald-700 dark:text-emerald-400",
    defaultLabel: "Ready",
  },
  missing: {
    dot: "bg-rose-600 dark:bg-rose-500",
    ring: "ring-rose-500/25",
    text: "text-rose-700 dark:text-rose-400",
    defaultLabel: "Missing",
  },
  hold: {
    dot: "bg-purple-600 dark:bg-purple-400",
    ring: "ring-purple-500/25",
    text: "text-purple-700 dark:text-purple-400",
    defaultLabel: "On hold",
  },
  warning: {
    dot: "bg-amber-500 dark:bg-amber-400",
    ring: "ring-amber-500/25",
    text: "text-amber-700 dark:text-amber-400",
    defaultLabel: "Review",
  },
};

export function PaydeskStatusDot({
  status,
  label,
  showLabel = false,
  ring = true,
  pulse = false,
  size = "sm",
  className,
}: PaydeskStatusDotProps) {
  const cfg = STATUS_DOT_STYLES[status] ?? STATUS_DOT_STYLES.ready;
  const visibleLabel = label ?? (showLabel ? cfg.defaultLabel : undefined);
  const dotSize = size === "md" ? "size-2.5" : "size-2";

  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <span className="relative inline-flex shrink-0 items-center justify-center">
        {pulse && (
          <span
            aria-hidden="true"
            className={cn(
              "absolute inline-flex h-full w-full animate-ping rounded-full opacity-55 motion-reduce:hidden",
              cfg.dot,
            )}
          />
        )}
        <span
          aria-hidden="true"
          className={cn(
            "relative inline-block rounded-full",
            dotSize,
            cfg.dot,
            ring && "ring-[3px]",
            ring && cfg.ring,
          )}
        />
      </span>

      {visibleLabel ? (
        <span className={cn("text-xs font-medium", cfg.text)}>{visibleLabel}</span>
      ) : (
        <span className="sr-only">{cfg.defaultLabel}</span>
      )}
    </span>
  );
}

// ─── PaydeskCardHeader ───────────────────────────────────────────────────────

export interface PaydeskCardHeaderBadge {
  label: string;
  variant?: BadgeProps["variant"];
}

export interface PaydeskCardHeaderProps {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode | PaydeskCardHeaderBadge;
  icon?: React.ReactNode | string;
  action?: React.ReactNode;
  bordered?: boolean;
  className?: string;
}

function isBadgeSpec(badge: React.ReactNode | PaydeskCardHeaderBadge): badge is PaydeskCardHeaderBadge {
  return (
    typeof badge === "object" &&
    badge !== null &&
    !React.isValidElement(badge) &&
    "label" in badge &&
    typeof (badge as PaydeskCardHeaderBadge).label === "string"
  );
}

export function PaydeskCardHeader({
  title,
  subtitle,
  badge,
  icon,
  action,
  bordered = true,
  className,
}: PaydeskCardHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-3 px-4 py-3.5 sm:px-5",
        bordered && "border-b border-border/75",
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        {icon && (
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
          >
            {typeof icon === "string" ? <i className={cn(icon, "text-sm")} /> : icon}
          </span>
        )}
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">{title}</h3>
            {badge &&
              (isBadgeSpec(badge) ? (
                <Badge variant={badge.variant ?? "soft"} className="text-[11px]">
                  {badge.label}
                </Badge>
              ) : (
                badge
              ))}
          </div>
          {subtitle && (
            <p className="text-xs leading-snug text-muted-foreground">{subtitle}</p>
          )}
        </div>
      </div>

      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  );
}

// ─── PaydeskDetailRow ────────────────────────────────────────────────────────

export interface PaydeskDetailRowProps {
  label: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Right-aligned tabular figure or value. */
  value?: React.ReactNode;
  /** Optional chip/badge rendered alongside or instead of value. */
  chip?: React.ReactNode;
  /** Optional PaydeskStatusDot rendered on the left of the label. */
  status?: PaydeskStatusTone;
  /** Optional custom leading icon or avatar slot. */
  leading?: React.ReactNode;
  /** Optional click-through URL. */
  href?: string;
  /** Optional click callback. */
  onClick?: () => void;
  /** Show trailing chevron (auto-shown when `href` or `onClick` is set unless false). */
  showChevron?: boolean;
  /** Visual emphasis for subtotal / net pay summary lines. */
  emphasis?: boolean;
  bordered?: boolean;
  className?: string;
}

export function PaydeskDetailRow({
  label,
  subtitle,
  value,
  chip,
  status,
  leading,
  href,
  onClick,
  showChevron,
  emphasis = false,
  bordered = true,
  className,
}: PaydeskDetailRowProps) {
  const isInteractive = Boolean(href || onClick);
  const displayChevron = showChevron ?? isInteractive;

  const rowClasses = cn(
    "group flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors sm:px-5",
    bordered && "border-b border-border/60 last:border-b-0",
    emphasis && "bg-muted/35 font-semibold",
    isInteractive &&
      "cursor-pointer hover:bg-muted/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    className,
  );

  const inner = (
    <>
      <div className="flex min-w-0 items-center gap-2.5">
        {status && <PaydeskStatusDot status={status} />}
        {leading && <div className="shrink-0">{leading}</div>}
        <div className="min-w-0">
          <div
            className={cn(
              "truncate text-xs sm:text-[13px]",
              emphasis ? "font-semibold text-foreground" : "font-medium text-foreground",
            )}
          >
            {label}
          </div>
          {subtitle && (
            <div className="truncate text-[11px] leading-snug text-muted-foreground">
              {subtitle}
            </div>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        {chip && <div className="shrink-0">{chip}</div>}
        {value !== undefined && value !== null && (
          <span
            className={cn(
              "text-xs tabular-nums sm:text-[13px]",
              emphasis ? "font-bold text-foreground" : "font-semibold text-foreground",
            )}
          >
            {value}
          </span>
        )}
        {displayChevron && (
          <i
            aria-hidden="true"
            className="ph ph-caret-right text-xs text-muted-foreground/70 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary"
          />
        )}
      </div>
    </>
  );

  if (href) {
    return (
      <Link href={href} className={rowClasses}>
        {inner}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={rowClasses}>
        {inner}
      </button>
    );
  }

  return <div className={rowClasses}>{inner}</div>;
}

// ─── PaydeskSettingRow ───────────────────────────────────────────────────────

export interface PaydeskSettingRowProps {
  title: string;
  description?: React.ReactNode;
  icon?: React.ReactNode | string;
  badge?: React.ReactNode;
  /** Controlled toggle state when using built-in <Switch>. */
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  /** Custom right-hand control (select, button, input); overrides built-in <Switch>. */
  control?: React.ReactNode;
  bordered?: boolean;
  className?: string;
}

export function PaydeskSettingRow({
  title,
  description,
  icon,
  badge,
  checked,
  onCheckedChange,
  disabled = false,
  control,
  bordered = true,
  className,
}: PaydeskSettingRowProps) {
  const switchId = React.useId();
  const descId = `${switchId}-desc`;
  const usesSwitch = control === undefined;

  return (
    <div
      className={cn(
        "flex items-start justify-between gap-4 px-4 py-3 sm:items-center sm:px-5",
        bordered && "border-b border-border/60 last:border-b-0",
        disabled && "opacity-60",
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        {icon && (
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
          >
            {typeof icon === "string" ? <i className={cn(icon, "text-sm")} /> : icon}
          </span>
        )}
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            {usesSwitch ? (
              <label
                htmlFor={switchId}
                className={cn(
                  "text-[13px] font-medium text-foreground",
                  !disabled && "cursor-pointer",
                )}
              >
                {title}
              </label>
            ) : (
              <span className="text-[13px] font-medium text-foreground">{title}</span>
            )}
            {badge}
          </div>
          {description && (
            <p id={descId} className="text-xs leading-relaxed text-muted-foreground">
              {description}
            </p>
          )}
        </div>
      </div>

      <div className="shrink-0 pt-0.5 sm:pt-0">
        {usesSwitch ? (
          <Switch
            id={switchId}
            checked={checked}
            onCheckedChange={onCheckedChange}
            disabled={disabled}
            aria-describedby={description ? descId : undefined}
          />
        ) : (
          control
        )}
      </div>
    </div>
  );
}
