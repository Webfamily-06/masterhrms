'use client';

import NumberFlow, { type NumberFlowProps } from "@number-flow/react";
import { motion, useReducedMotion } from "motion/react";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

/** iOS widget families: small 1x1, medium 2x1, large 2x2, extra-large 4x2. */
export type WidgetSize = "small" | "medium" | "large" | "xlarge";

export const MasterHrms_SPAN: Record<WidgetSize, string> = {
  small: "MasterHrms-span-small",
  medium: "MasterHrms-span-medium",
  large: "MasterHrms-span-large",
  xlarge: "MasterHrms-span-xlarge",
};

const SPIN_TIMING = {
  duration: 700,
  easing: "cubic-bezier(0.22, 1, 0.36, 1)",
};

export function AnimatedNumber({ className, ...props }: NumberFlowProps) {
  return (
    <NumberFlow
      transformTiming={SPIN_TIMING}
      spinTiming={SPIN_TIMING}
      opacityTiming={{ duration: 320, easing: "ease-out" }}
      className={cn("MasterHrms-tabular", className)}
      {...props}
    />
  );
}

export interface GlowEffectProps {
  colors?: string[];
  mode?: "rotate" | "pulse" | "static";
  blur?: number;
  duration?: number;
  active?: boolean;
  spread?: number;
  className?: string;
}

export function GlowEffect(_props: GlowEffectProps) {
  return null;
}

export interface MasterHrmsWidgetProps {
  size: WidgetSize;
  index?: number;
  glow?: boolean | Omit<GlowEffectProps, "active">;
  glowActive?: boolean;
  pressable?: boolean;
  onPress?: () => void;
  surfaceClassName?: string;
  className?: string;
  label?: string;
  children: ReactNode;
}

export function MasterHrmsWidget({
  size,
  pressable = false,
  onPress,
  surfaceClassName,
  className,
  label,
  children,
}: MasterHrmsWidgetProps) {
  const reduce = useReducedMotion();

  return (
    <motion.article
      aria-label={label}
      className={cn("relative isolate min-h-0 min-w-0", MasterHrms_SPAN[size], className)}
      whileTap={pressable && !reduce ? { scale: 0.985 } : undefined}
      onClick={onPress}
      style={{ cursor: pressable ? "pointer" : undefined }}
    >
      <div
        className={cn(
          "MasterHrms-corner relative flex h-full flex-col overflow-hidden p-4 transition-colors",
          surfaceClassName,
        )}
        style={{
          backgroundColor: "var(--widget-surface)",
          boxShadow: "inset 0 0 0 1px var(--widget-ring)",
        }}
      >
        {children}
      </div>
    </motion.article>
  );
}

const CHIP_FILL: Record<string, string> = {
  primary: "oklch(0.5 0.3 264.43)",
  indigo: "oklch(0.52 0.27 272)",
  blue: "oklch(0.6 0.23 252)",
  teal: "oklch(0.64 0.15 205)",
  mint: "oklch(0.68 0.16 172)",
  green: "oklch(0.64 0.21 148)",
  yellow: "oklch(0.76 0.17 78)",
  orange: "oklch(0.67 0.21 48)",
  red: "oklch(0.6 0.24 25)",
  pink: "oklch(0.6 0.25 2)",
  purple: "oklch(0.55 0.27 302)",
};

function chipFill(tint: string): string {
  if (tint === "transparent") return "transparent";
  const match = /^var\(--ios-([a-z]+)\)$/.exec(tint);
  if (match && CHIP_FILL[match[1]]) return CHIP_FILL[match[1]];
  return CHIP_FILL[tint] || tint;
}

export function MasterHrmsWidgetHeader({
  icon,
  title,
  subtitle,
  tint = "var(--ios-blue)",
  extra,
}: {
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  tint?: string;
  extra?: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2">
      {icon ? (
        <span
          className="grid size-7 shrink-0 place-items-center rounded-full text-[15px] text-white"
          style={{ background: chipFill(tint) }}
        >
          {icon}
        </span>
      ) : null}
      <div className="min-w-0 flex-1 leading-tight">
        <div className="truncate text-[13px] font-semibold" style={{ color: "var(--widget-heading)" }}>
          {title}
        </div>
        {subtitle ? (
          <div className="truncate text-[11px]" style={{ color: "var(--widget-tertiary)" }}>
            {subtitle}
          </div>
        ) : null}
      </div>
      {extra}
    </div>
  );
}

const AVATAR_PALETTE = [
  "#0ea5e9",
  "#6366f1",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
  "#14b8a6",
  "#f97316",
];

function hashColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return AVATAR_PALETTE[h % AVATAR_PALETTE.length];
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function MasterHrmsAvatar({
  name,
  src,
  size = 30,
  indicator,
  indicatorPosition = "bottom-end",
  style,
}: {
  name: string;
  src?: string | null;
  size?: number;
  indicator?: ReactNode;
  indicatorPosition?: "top-end" | "bottom-end";
  style?: CSSProperties;
}) {
  const [failed, setFailed] = useState(false);
  const bg = hashColor(name || "user");
  const showImg = Boolean(src && !failed);

  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      <span
        className="grid size-full place-items-center overflow-hidden rounded-full text-white font-semibold select-none"
        style={{
          backgroundColor: showImg ? "var(--widget-fill-tertiary)" : bg,
          fontSize: Math.max(9, Math.round(size * 0.36)),
          ...style,
        }}
      >
        {showImg ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src!}
            alt={name}
            className="size-full object-cover"
            onError={() => setFailed(true)}
          />
        ) : (
          initialsOf(name)
        )}
      </span>
      {indicator ? (
        <span
          className={cn(
            "absolute z-10",
            indicatorPosition === "top-end" ? "-top-0.5 -right-0.5" : "-bottom-0.5 -right-0.5"
          )}
        >
          {indicator}
        </span>
      ) : null}
    </span>
  );
}

export function MasterHrmsTooltip({
  title,
  children,
}: {
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent side="top" className="max-w-[240px] text-[11px] leading-snug">
          {title}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
