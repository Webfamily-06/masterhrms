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
export function resolveRootPrimaryHex(fallback = "#059669"): string {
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

export function useRootPrimaryHex(fallback = "#059669"): string {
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
  brand: "var(--primary, #059669)",
  brandDark: "var(--primary, #059669)",
  brandLight: "color-mix(in srgb, var(--primary, #059669) 35%, transparent)",
  brandSubtle: "color-mix(in srgb, var(--primary, #059669) 10%, transparent)",
  brandTint: "color-mix(in srgb, var(--primary, #059669) 16%, transparent)",
  cyan: "#334155",
  sky: "#475569",
  skySubtle: "#F8FAFC",
  emerald: "#059669",
  emeraldBright: "#10B981",
  emeraldSubtle: "#ECFDF5",
  amber: "#B45309",
  amberSubtle: "#FFFBEB",
  rose: "#B91C1C",
  roseBright: "#DC2626",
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
    "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
  warning:
    "bg-amber-500/10 text-amber-800 border-amber-500/20 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  danger:
    "bg-rose-500/10 text-rose-700 border-rose-500/20 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
  info:
    "bg-muted/80 text-foreground/80 border-border/80",
  neutral:
    "bg-muted/70 text-muted-foreground border-border/80",
};

const TONE_DOT_MAP: Record<HzTone, string> = {
  brand: "bg-primary",
  success: "bg-emerald-600 dark:bg-emerald-400",
  warning: "bg-amber-600 dark:bg-amber-400",
  danger: "bg-rose-600 dark:bg-rose-400",
  info: "bg-foreground/60",
  neutral: "bg-muted-foreground/70",
};

const TONE_ICON_MAP: Record<HzTone, string> = {
  brand: "bg-primary/10 text-primary border border-primary/20 dark:bg-primary/15 dark:text-primary",
  success: "bg-muted/70 text-foreground/80 border border-border/70",
  warning: "bg-muted/70 text-foreground/80 border border-border/70",
  danger: "bg-rose-500/10 text-rose-700 border border-rose-500/20 dark:bg-rose-500/15 dark:text-rose-300",
  info: "bg-muted/70 text-foreground/80 border border-border/70",
  neutral: "bg-muted/70 text-muted-foreground border border-border/70",
};

export function HzPageShell({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-8 w-full min-w-0", className)}>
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
        "flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-3",
        className
      )}
    >
      <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0 no-scrollbar">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg px-4 py-2 text-[14px] font-semibold transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
              )}
            >
              {tab.icon && <span className="shrink-0">{tab.icon}</span>}
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[13px] font-semibold leading-none",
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
            "min-h-11 gap-2 rounded-lg border-border/80 bg-card text-sm font-medium hover:border-primary/50",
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
                "w-full min-h-11 flex items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer",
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
        "group relative flex flex-col justify-between rounded-[20px] border border-border bg-card p-5 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]",
        href && "hover:border-primary/40 hover:-translate-y-0.5 cursor-pointer"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <p className="text-[13px] font-medium text-muted-foreground truncate">
            {label}
          </p>
          {isLoading ? (
            <div className="h-8 w-24 rounded-lg bg-muted" />
          ) : (
            <div className="text-[28px] leading-[1.15] font-bold tracking-[-0.03em] tabular-nums text-foreground truncate">
              {value}
            </div>
          )}
        </div>
        {icon && (
          <div
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]",
              TONE_ICON_MAP[tone]
            )}
          >
            {icon}
          </div>
        )}
      </div>

      {(delta || subtitle) && (
        <div className="mt-4 flex items-center gap-2 flex-wrap">
          {delta && (
            <span
              className={cn(
                "inline-flex items-center rounded-lg border px-2 py-0.5 text-[13px] font-medium",
                TONE_BADGE_MAP[deltaTone]
              )}
            >
              {delta}
            </span>
          )}
          {subtitle && (
            <span className="text-[13px] text-muted-foreground truncate">{subtitle}</span>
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
  return <div className={cn("grid gap-5", gridCols, className)}>{children}</div>;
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
        "rounded-[20px] border border-border bg-card overflow-hidden transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]",
        className
      )}
    >
      {(title || actions) && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-border/60 px-5 sm:px-6 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              {title && (
                <h3 className="text-[20px] leading-[1.25] font-semibold tracking-[-0.025em] text-foreground">
                  {title}
                </h3>
              )}
              {badge}
            </div>
            {description && (
              <p className="text-[13px] text-muted-foreground">{description}</p>
            )}
          </div>
          {actions && (
            <div className="flex items-center gap-2 flex-wrap shrink-0">{actions}</div>
          )}
        </div>
      )}
      <div className={cn("p-5 sm:p-6", contentClassName)}>{children}</div>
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
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[13px] font-medium capitalize whitespace-nowrap transition-colors duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]",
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
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-[13px]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="size-2 rounded-full shrink-0"
            style={{ backgroundColor: color }}
          />
          <span className="font-medium text-foreground truncate">{label}</span>
          {sublabel && (
            <span className="text-[13px] text-muted-foreground truncate">{sublabel}</span>
          )}
        </div>
        <span className="font-semibold text-foreground shrink-0 tabular-nums">{valueLabel}</span>
      </div>
      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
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
    <div className="divide-y divide-border/60">
      {steps.map((step, idx) => {
        const isDone = step.status === "done";
        const isActive = step.status === "active";
        return (
          <div
            key={step.id}
            className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0"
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
      className="group flex flex-col justify-between rounded-[20px] border border-border bg-card p-5 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-primary/40 hover:-translate-y-0.5 no-underline"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div
            className={cn(
              "flex size-10 items-center justify-center rounded-xl",
              TONE_ICON_MAP[tone]
            )}
          >
            {icon}
          </div>
          {badge && <HzStatusPill label={badge} tone="neutral" showDot={false} />}
        </div>
        <div className="space-y-1.5">
          <h4 className="text-[16px] font-semibold tracking-[-0.02em] text-foreground group-hover:text-primary transition-colors duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]">
            {title}
          </h4>
          <p className="text-[13px] text-muted-foreground leading-relaxed line-clamp-2">
            {description}
          </p>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3 text-[13px] font-semibold text-primary">
        <span>Open workspace</span>
        <ArrowRight className="size-4 transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1" />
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
    <div className="flex flex-col items-center justify-center rounded-xl px-6 py-12 text-center">
      <div className="mb-3 flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground">
        {icon}
      </div>
      <h4 className="text-[16px] font-semibold tracking-[-0.02em] text-foreground">{title}</h4>
      <p className="mt-1.5 max-w-md text-[13px] text-muted-foreground leading-relaxed">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
