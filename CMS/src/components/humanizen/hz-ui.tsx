"use client";

import * as React from "react";
import { Link } from "@/src/lib/router-compat";
import { cn } from "@/lib/utils";
import { PageHeader, type PageHeaderBreadcrumbItem } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar, Check, ChevronDown, ArrowRight } from "lucide-react";

/**
 * Theme Color Helpers — follows authoritative `:root` `--primary` system/tenant color
 * rather than any hardcoded brand hex.
 */
export function resolveRootPrimaryHex(fallback = "#0d6efd"): string {
  if (typeof window === "undefined") return fallback;
  const raw = getComputedStyle(document.documentElement).getPropertyValue("--primary").trim();
  if (!raw) return fallback;
  if (raw.startsWith("#") || raw.startsWith("rgb")) return raw;
  try {
    const probe = document.createElement("span");
    probe.style.color = raw;
    probe.style.display = "none";
    document.body.appendChild(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    return resolved || fallback;
  } catch {
    return fallback;
  }
}

export function useRootPrimaryHex(fallback = "#0d6efd"): string {
  const [hex, setHex] = React.useState<string>(() => resolveRootPrimaryHex(fallback));

  React.useEffect(() => {
    const sync = () => setHex(resolveRootPrimaryHex(fallback));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["style", "class", "data-theme", "data-theme-mode"],
    });
    return () => observer.disconnect();
  }, [fallback]);

  return hex;
}

export const HZ_COLORS = {
  brand: "var(--primary, #0d6efd)",
  brandDark: "var(--primary, #0d6efd)",
  brandLight: "color-mix(in srgb, var(--primary, #0d6efd) 35%, transparent)",
  brandSubtle: "color-mix(in srgb, var(--primary, #0d6efd) 10%, transparent)",
  brandTint: "color-mix(in srgb, var(--primary, #0d6efd) 16%, transparent)",
  cyan: "#06B6D4",
  sky: "#0369A1",
  skySubtle: "#F0F9FF",
  emerald: "#047857",
  emeraldBright: "#10B981",
  emeraldSubtle: "#ECFDF5",
  amber: "#F5A524",
  amberSubtle: "#FFFBEB",
  rose: "#B91C1C",
  roseBright: "#E11D48",
  slate900: "#0F172A",
  slate600: "#475569",
  slate500: "#5B6B80",
  slate400: "#94A3B8",
  border: "#E2E8F0",
} as const;

export type HzTone = "brand" | "success" | "warning" | "danger" | "info" | "neutral";

const TONE_BADGE_MAP: Record<HzTone, string> = {
  brand:
    "bg-primary/10 text-primary border-primary/25 dark:bg-primary/15 dark:text-primary dark:border-primary/30",
  success:
    "bg-[#ECFDF5] text-[#047857] border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
  warning:
    "bg-[#FFFBEB] text-[#B45309] border-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  danger:
    "bg-rose-50 text-[#B91C1C] border-rose-500/25 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
  info:
    "bg-[#F0F9FF] text-[#0369A1] border-sky-500/25 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30",
  neutral:
    "bg-muted/70 text-muted-foreground border-border/80",
};

const TONE_DOT_MAP: Record<HzTone, string> = {
  brand: "bg-primary",
  success: "bg-[#047857] dark:bg-emerald-400",
  warning: "bg-[#F5A524]",
  danger: "bg-[#B91C1C] dark:bg-rose-400",
  info: "bg-[#0369A1] dark:bg-sky-400",
  neutral: "bg-muted-foreground/70",
};

const TONE_ICON_MAP: Record<HzTone, string> = {
  brand: "bg-primary/10 text-primary border border-primary/20 dark:bg-primary/15 dark:text-primary",
  success: "bg-[#ECFDF5] text-[#047857] border border-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-300",
  warning: "bg-[#FFFBEB] text-[#B45309] border border-amber-500/20 dark:bg-amber-500/15 dark:text-amber-300",
  danger: "bg-rose-50 text-[#B91C1C] border border-rose-500/20 dark:bg-rose-500/15 dark:text-rose-300",
  info: "bg-[#F0F9FF] text-[#0369A1] border border-sky-500/20 dark:bg-sky-500/15 dark:text-sky-300",
  neutral: "bg-muted/60 text-muted-foreground border border-border/70",
};

export function HzPageShell({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-6 w-full min-w-0 page-enter", className)}>
      {children}
    </div>
  );
}

export function HzPageHeader({
  title,
  description,
  badge,
  breadcrumbs,
  actions,
  className,
}: {
  title: string | React.ReactNode;
  description?: string | React.ReactNode;
  badge?: React.ReactNode;
  breadcrumbs?: PageHeaderBreadcrumbItem[] | React.ReactNode | false;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <PageHeader
      title={title}
      description={description}
      badge={badge}
      breadcrumbs={breadcrumbs}
      actions={actions}
      className={cn("border-border/70 pb-4", className)}
    />
  );
}

export interface HzTabItem {
  id: string;
  label: string;
  count?: number;
  icon?: React.ReactNode;
}

export function HzTabBar({
  tabs,
  activeTab,
  onChange,
  rightSlot,
  className,
}: {
  tabs: HzTabItem[];
  activeTab: string;
  onChange: (id: string) => void;
  rightSlot?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border/80 pb-3",
        className
      )}
    >
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 no-scrollbar">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={cn(
                "inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-all duration-150 cursor-pointer",
                isActive
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
              )}
            >
              {tab.icon && <span className="shrink-0">{tab.icon}</span>}
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none",
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {rightSlot && (
        <div className="flex items-center gap-2 flex-wrap shrink-0">{rightSlot}</div>
      )}
    </div>
  );
}

export type HzDateRangeValue = "today" | "this_week" | "this_month" | "this_quarter" | "ytd";

const DATE_RANGE_OPTIONS: { value: HzDateRangeValue; label: string; hint: string }[] = [
  { value: "today", label: "Today", hint: "Live 24h window" },
  { value: "this_week", label: "This week", hint: "Mon – Sun" },
  { value: "this_month", label: "This month", hint: "Current payroll cycle" },
  { value: "this_quarter", label: "This quarter", hint: "Rolling 90 days" },
  { value: "ytd", label: "Year to date", hint: "Fiscal year" },
];

export function HzDateRangeFilter({
  value,
  onChange,
  className,
}: {
  value: HzDateRangeValue;
  onChange: (v: HzDateRangeValue) => void;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const current = DATE_RANGE_OPTIONS.find((o) => o.value === value) || DATE_RANGE_OPTIONS[2];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn(
            "h-9 gap-2 rounded-lg border-border/80 bg-card text-xs font-medium hover:border-primary/50",
            className
          )}
        >
          <Calendar className="size-3.5 text-primary" />
          <span>{current.label}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 p-1.5 rounded-xl border-border/80">
        <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Date Range
        </div>
        {DATE_RANGE_OPTIONS.map((opt) => {
          const selected = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
              className={cn(
                "w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer",
                selected
                  ? "bg-primary/10 text-primary font-semibold dark:bg-primary/20 dark:text-primary"
                  : "text-foreground hover:bg-muted/60"
              )}
            >
              <div>
                <div>{opt.label}</div>
                <div className="text-[10px] text-muted-foreground font-normal">{opt.hint}</div>
              </div>
              {selected && <Check className="size-3.5 text-primary" />}
            </button>
          );
        })}
      </PopoverContent>
    </Popover>
  );
}

export interface HzKpiCardProps {
  label: string;
  value: string | number | React.ReactNode;
  subtitle?: string;
  delta?: string;
  deltaTone?: HzTone;
  tone?: HzTone;
  icon?: React.ReactNode;
  href?: string;
  isLoading?: boolean;
}

export function HzKpiCard({
  label,
  value,
  subtitle,
  delta,
  deltaTone = "success",
  tone = "brand",
  icon,
  href,
  isLoading = false,
}: HzKpiCardProps) {
  const inner = (
    <div
      className={cn(
        "group relative flex flex-col justify-between rounded-xl border border-border/80 bg-card p-4 shadow-xs transition-all duration-150",
        href && "hover:border-primary/40 hover:shadow-sm cursor-pointer"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground truncate">
            {label}
          </p>
          {isLoading ? (
            <div className="h-7 w-24 animate-pulse rounded-md bg-muted" />
          ) : (
            <div className="text-2xl font-bold tracking-tight text-foreground truncate">
              {value}
            </div>
          )}
        </div>
        {icon && (
          <div
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-150 group-hover:scale-105",
              TONE_ICON_MAP[tone]
            )}
          >
            {icon}
          </div>
        )}
      </div>

      {(delta || subtitle) && (
        <div className="mt-3 flex items-center gap-2 flex-wrap">
          {delta && (
            <span
              className={cn(
                "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-semibold",
                TONE_BADGE_MAP[deltaTone]
              )}
            >
              {delta}
            </span>
          )}
          {subtitle && (
            <span className="text-[11px] text-muted-foreground truncate">{subtitle}</span>
          )}
        </div>
      )}
    </div>
  );

  if (href) {
    return (
      <Link to={href as any} className="block no-underline">
        {inner}
      </Link>
    );
  }
  return inner;
}

export function HzKpiStrip({
  children,
  columns = 4,
  className,
}: {
  children: React.ReactNode;
  columns?: 2 | 3 | 4;
  className?: string;
}) {
  const gridCols =
    columns === 2
      ? "grid-cols-1 sm:grid-cols-2"
      : columns === 3
        ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
        : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4";
  return <div className={cn("grid gap-4", gridCols, className)}>{children}</div>;
}

export function HzSectionCard({
  title,
  description,
  badge,
  actions,
  children,
  className,
  contentClassName,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden",
        className
      )}
    >
      {(title || actions) && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-border/60 px-5 py-4">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              {title && (
                <h3 className="text-sm font-semibold tracking-tight text-foreground">
                  {title}
                </h3>
              )}
              {badge}
            </div>
            {description && (
              <p className="text-xs text-muted-foreground">{description}</p>
            )}
          </div>
          {actions && (
            <div className="flex items-center gap-2 flex-wrap shrink-0">{actions}</div>
          )}
        </div>
      )}
      <div className={cn("p-5", contentClassName)}>{children}</div>
    </div>
  );
}

export function HzStatusPill({
  label,
  tone = "neutral",
  showDot = true,
  className,
}: {
  label: string;
  tone?: HzTone;
  showDot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize whitespace-nowrap",
        TONE_BADGE_MAP[tone],
        className
      )}
    >
      {showDot && <span className={cn("size-1.5 rounded-full shrink-0", TONE_DOT_MAP[tone])} />}
      {label}
    </span>
  );
}

export function HzProgressBar({
  label,
  valueLabel,
  percentage,
  color = HZ_COLORS.brand,
  sublabel,
}: {
  label: string;
  valueLabel: string;
  percentage: number;
  color?: string;
  sublabel?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percentage) ? percentage : 0));
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="size-2 rounded-full shrink-0"
            style={{ backgroundColor: color }}
          />
          <span className="font-medium text-foreground truncate">{label}</span>
          {sublabel && (
            <span className="text-[11px] text-muted-foreground truncate">{sublabel}</span>
          )}
        </div>
        <span className="font-semibold text-foreground shrink-0">{valueLabel}</span>
      </div>
      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${clamped}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

export interface HzStepItem {
  id: string;
  title: string;
  description: string;
  meta?: string;
  status: "done" | "active" | "upcoming";
}

export function HzStepTimeline({ steps }: { steps: HzStepItem[] }) {
  return (
    <div className="space-y-3">
      {steps.map((step, idx) => {
        const isDone = step.status === "done";
        const isActive = step.status === "active";
        return (
          <div
            key={step.id}
            className={cn(
              "flex items-start gap-3 rounded-xl border p-3 transition-colors",
              isActive
                ? "border-primary/40 bg-primary/10 dark:bg-primary/10"
                : "border-border/70 bg-muted/20"
            )}
          >
            <div
              className={cn(
                "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                isDone
                  ? "bg-[#047857] text-white"
                  : isActive
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground border border-border"
              )}
            >
              {isDone ? <Check className="size-3.5" /> : idx + 1}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-foreground truncate">{step.title}</p>
                {step.meta && (
                  <span className="text-[11px] text-muted-foreground shrink-0">{step.meta}</span>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">{step.description}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function HzQuickModuleCard({
  title,
  description,
  href,
  icon,
  tone = "brand",
  badge,
}: {
  title: string;
  description: string;
  href: string;
  icon: React.ReactNode;
  tone?: HzTone;
  badge?: string;
}) {
  return (
    <Link
      to={href as any}
      className="group flex flex-col justify-between rounded-xl border border-border/80 bg-card p-4 shadow-xs transition-all duration-150 hover:border-primary/45 hover:shadow-sm no-underline"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div
            className={cn(
              "flex size-9 items-center justify-center rounded-lg",
              TONE_ICON_MAP[tone]
            )}
          >
            {icon}
          </div>
          {badge && <HzStatusPill label={badge} tone="neutral" showDot={false} />}
        </div>
        <div className="space-y-1">
          <h4 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
            {title}
          </h4>
          <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
            {description}
          </p>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3 text-xs font-semibold text-primary">
        <span>Open workspace</span>
        <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
      </div>
    </Link>
  );
}

export function HzEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/20 px-6 py-10 text-center">
      <div className="mb-3 flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary dark:bg-primary/15 dark:text-primary">
        {icon}
      </div>
      <h4 className="text-sm font-semibold text-foreground">{title}</h4>
      <p className="mt-1 max-w-md text-xs text-muted-foreground">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
