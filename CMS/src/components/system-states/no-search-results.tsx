"use client";

import React from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty as AnimatedEmpty, EmptyImageDots } from "@/components/empty-states";
import { cn } from "@/lib/utils";

export interface NoSearchResultsProps {
  searchTerm?: string;
  message?: string;
  onClear?: () => void;
  className?: string;
  compact?: boolean;
}

export function NoSearchResults({
  searchTerm,
  message,
  onClear,
  className,
  compact = false,
}: NoSearchResultsProps) {
  const description =
    message ||
    (searchTerm ? (
      <>
        No results found matching &ldquo;
        <span className="font-semibold text-foreground">{searchTerm}</span>&rdquo;. Check your
        spelling or try different keywords.
      </>
    ) : (
      "No records match the applied filter criteria. Try resetting filters to view all entries."
    ));

  return (
    <div
      data-slot="no-search-results"
      data-illustration="dots"
      className={cn(
        "w-full rounded-2xl border border-border/60 bg-card overflow-hidden flex items-center justify-center",
        compact ? "min-h-[220px] my-1" : "min-h-[380px] flex-1 my-2",
        className
      )}
    >
      <AnimatedEmpty
        appearance="filled"
        accent="primary"
        backdrop="floor"
        image={<EmptyImageDots />}
        title="No matching records found"
        description={description}
        className={compact ? "empty--compact" : undefined}
      >
        {onClear ? (
          <Button
            variant="outline"
            size={compact ? "sm" : "default"}
            onClick={onClear}
            className="gap-1.5 text-xs font-semibold"
          >
            <RotateCcw className="size-3.5" /> Clear Filters &amp; Reset
          </Button>
        ) : null}
      </AnimatedEmpty>
    </div>
  );
}
