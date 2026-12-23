import * as React from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface StatCardTrend {
  value: string | number;
  isPositive?: boolean;
  label?: string;
}

export type StatCardVariant =
  | "default"
  | "primary"
  | "secondary"
  | "accent"
  | "success"
  | "warning"
  | "info"
  | "purple"
  | "rose";

export interface StatCardProps extends React.HTMLAttributes<HTMLDivElement> {
  label?: string;
  title?: string;
  value: string | number | React.ReactNode;
  icon?: React.ReactNode | React.ComponentType<{ className?: string }>;
  description?: string | React.ReactNode;
  trend?: StatCardTrend | React.ReactNode;
  badge?: React.ReactNode;
  isLoading?: boolean;
  variant?: StatCardVariant;
}

const variantStyles: Record<
  StatCardVariant,
  {
    iconBg: string;
    iconText: string;
    border?: string;
    bg?: string;
    valueText?: string;
  }
> = {
  default: {
    iconBg: "bg-muted text-muted-foreground",
    iconText: "text-muted-foreground",
  },
  secondary: {
    iconBg: "bg-muted text-muted-foreground",
    iconText: "text-muted-foreground",
  },
  accent: {
    iconBg: "bg-muted text-foreground/80",
    iconText: "text-foreground/80",
  },
  primary: {
    iconBg: "bg-primary/10 text-primary",
    iconText: "text-primary",
  },
  success: {
    iconBg: "bg-muted text-foreground/80",
    iconText: "text-foreground/80",
    valueText: "text-emerald-700 dark:text-emerald-400",
  },
  warning: {
    iconBg: "bg-muted text-foreground/80",
    iconText: "text-foreground/80",
    valueText: "text-amber-700 dark:text-amber-400",
  },
  info: {
    iconBg: "bg-muted text-foreground/80",
    iconText: "text-foreground/80",
  },
  purple: {
    iconBg: "bg-muted text-foreground/80",
    iconText: "text-foreground/80",
  },
  rose: {
    iconBg: "bg-rose-500/10 text-rose-700 dark:text-rose-400",
    iconText: "text-rose-700 dark:text-rose-400",
    valueText: "text-rose-700 dark:text-rose-400",
  },
};

export function StatCard({
  label,
  title,
  value,
  icon,
  description,
  trend,
  badge,
  isLoading = false,
  variant = "default",
  className,
  ...props
}: StatCardProps) {
  const vStyle = variantStyles[variant] || variantStyles.default;
  const displayTitle = title || label || "";

  return (
    <Card
      className={cn(
        "p-5 sm:p-6 border border-border/80 shadow-none bg-card transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-border",
        vStyle.border,
        className,
      )}
      {...props}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[13px] font-medium text-muted-foreground truncate">
              {displayTitle}
            </span>
            {badge && <div className="inline-flex shrink-0">{badge}</div>}
          </div>

          {isLoading ? (
            <div className="py-1">
              <Skeleton className="h-8 w-24" />
            </div>
          ) : (
            <div
              className={cn(
                "text-[28px] leading-[1.15] font-bold tabular-nums tracking-[-0.03em] text-foreground truncate",
                vStyle.valueText,
              )}
            >
              {value}
            </div>
          )}

          {description && !isLoading && (
            <p className="text-[13px] text-muted-foreground leading-snug truncate">
              {description}
            </p>
          )}

          {trend && !isLoading && (
            <div className="pt-1">
              {React.isValidElement(trend) ? (
                trend
              ) : typeof trend === "object" && "value" in trend ? (
                <div className="flex items-center gap-1.5 text-[13px] font-medium">
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[13px] px-2 py-0.5 font-semibold",
                      trend.isPositive
                        ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/20"
                        : "bg-rose-500/10 text-rose-700 border-rose-500/20",
                    )}
                  >
                    {trend.isPositive ? "+" : ""}
                    {trend.value}
                  </Badge>
                  {trend.label && (
                    <span className="text-muted-foreground">{trend.label}</span>
                  )}
                </div>
              ) : null}
            </div>
          )}
        </div>

        {icon && (
          <div
            className={cn(
              "size-10 rounded-xl grid place-items-center shrink-0",
              vStyle.iconBg,
            )}
          >
            {React.isValidElement(icon)
              ? icon
              : typeof icon === "function" || (typeof icon === "object" && icon !== null && "$$typeof" in icon)
              ? React.createElement(icon as any, { className: "h-5 w-5" })
              : icon}
          </div>
        )}
      </div>
    </Card>
  );
}

export { StatsOverviewGrid } from "./stats-overview-grid";
