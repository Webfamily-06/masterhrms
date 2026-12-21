"use client";

import React, { useState } from "react";
import { RefreshCw, Copy, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { CompassOtterMini } from "@/components/error-pages/compass-otter-error-shell";

export interface ErrorStateProps {
  title?: string;
  description?: string;
  error?: Error | string | null;
  onRetry?: () => void;
  compact?: boolean;
  className?: string;
  code?: string;
}

export function ErrorState({
  title = "Failed to load data",
  description = "An error occurred while communicating with the server. Please try refreshing.",
  error,
  onRetry,
  compact = false,
  className,
  code = "500",
}: ErrorStateProps) {
  const [copied, setCopied] = useState(false);

  const errorMsg =
    typeof error === "string"
      ? error
      : error instanceof Error
      ? error.message || error.name
      : null;

  function handleCopy() {
    if (!errorMsg) return;
    navigator.clipboard.writeText(errorMsg);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center rounded-2xl border border-[#ECD6A2] bg-gradient-to-b from-[#FFF9EA] to-[#FFFFFF] dark:from-[#261E14] dark:to-[#19140E] dark:border-[#4A3B26] transition-all select-none",
        compact ? "py-6 px-4" : "py-10 px-6 my-4",
        className
      )}
    >
      <div className={compact ? "mb-3" : "mb-4"}>
        <CompassOtterMini code={code} size={compact ? 74 : 108} />
      </div>

      <h3
        className={cn(
          "font-bold tracking-tight text-[#19140D] dark:text-[#FFF8EC]",
          compact ? "text-sm mb-1" : "text-base sm:text-lg mb-1.5"
        )}
      >
        {title}
      </h3>

      <p
        className={cn(
          "text-[#6E655B] dark:text-[#C5B9A9] max-w-sm mx-auto leading-relaxed",
          compact ? "text-xs mb-3" : "text-sm mb-4"
        )}
      >
        {description}
      </p>

      {errorMsg && (
        <div className="mb-4 max-w-md w-full text-left">
          <div className="flex items-center justify-between text-[11px] font-mono p-2.5 rounded-xl bg-white/90 dark:bg-[#120E09] border border-[#E5C98E] dark:border-[#4A3B26] text-[#A24312] dark:text-[#F6B76B]">
            <span className="truncate flex-1 mr-2 select-text">{errorMsg}</span>
            <button
              type="button"
              onClick={handleCopy}
              className="p-1 hover:bg-[#FFF1D0] dark:hover:bg-white/10 rounded cursor-pointer shrink-0"
              title="Copy error message"
            >
              {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5 text-[#6E655B]" />}
            </button>
          </div>
        </div>
      )}

      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          style={{
            background: "linear-gradient(180deg, #F9A64F 0%, #EC8429 100%)",
            boxShadow:
              "inset 0 1px 0 rgba(255, 255, 255, 0.34), 0 8px 18px -6px rgba(214, 108, 18, 0.55)",
          }}
          className={cn(
            "inline-flex items-center justify-center gap-2 rounded-xl font-semibold text-white transition-all hover:-translate-y-0.5 hover:brightness-105 active:scale-[0.98] cursor-pointer",
            compact ? "h-9 px-4 text-xs" : "h-11 px-5 text-sm"
          )}
        >
          <RefreshCw className="size-3.5" />
          <span>Try Again</span>
        </button>
      )}
    </div>
  );
}
