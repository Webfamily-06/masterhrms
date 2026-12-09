"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Empty as AnimatedEmpty,
  getEmptyIllustrationComponent,
  resolveEmptyIllustrationName,
  type EmptyAccent,
  type EmptyAppearance,
  type EmptyBackdrop,
  type EmptyIllustrationName,
} from "@/components/empty-states";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  /** Legacy icon prop kept for backwards compatibility; animated illustration takes precedence. */
  icon?: React.ElementType;
  /** Explicit illustration key from the 179-animation library. Auto-matched from title/description/pathname when omitted. */
  illustration?: EmptyIllustrationName;
  /** Defaults to "filled" per Master HRMS Empty State Standard. */
  appearance?: EmptyAppearance;
  /** Defaults to "primary" (Theme Primary Color) per Master HRMS Empty State Standard. */
  accent?: EmptyAccent;
  /** Defaults to "floor" per Master HRMS Empty State Standard. */
  backdrop?: EmptyBackdrop;
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  className?: string;
  compact?: boolean;
  children?: React.ReactNode;
}

export function EmptyState({
  illustration,
  appearance = "filled",
  accent = "primary",
  backdrop = "floor",
  title = "No records found",
  description = "Get started by adding your first record to this module.",
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  className,
  compact = false,
  children,
}: EmptyStateProps) {
  const pathname = usePathname() || "";
  const resolvedName = resolveEmptyIllustrationName({
    illustration,
    title,
    description,
    pathname,
  });
  const IllustrationComponent = getEmptyIllustrationComponent(resolvedName);

  const hasActions = Boolean((actionLabel && onAction) || (secondaryActionLabel && onSecondaryAction) || children);

  return (
    <div
      data-slot="empty-state"
      data-illustration={resolvedName}
      className={cn(
        "w-full rounded-2xl border border-border/60 bg-card overflow-hidden flex items-center justify-center",
        compact ? "min-h-[220px] my-1" : "min-h-[380px] flex-1 my-2",
        className
      )}
    >
      <AnimatedEmpty
        appearance={appearance}
        accent={accent}
        backdrop={backdrop}
        image={<IllustrationComponent />}
        title={title}
        description={description}
        className={compact ? "empty--compact" : undefined}
      >
        {hasActions ? (
          <>
            {actionLabel && onAction && (
              <Button
                size={compact ? "sm" : "default"}
                onClick={onAction}
                className="gap-1.5 font-semibold shadow-xs"
              >
                <Plus className="size-4" /> {actionLabel}
              </Button>
            )}
            {secondaryActionLabel && onSecondaryAction && (
              <Button
                variant="outline"
                size={compact ? "sm" : "default"}
                onClick={onSecondaryAction}
                className="font-medium"
              >
                {secondaryActionLabel}
              </Button>
            )}
            {children}
          </>
        ) : null}
      </AnimatedEmpty>
    </div>
  );
}
