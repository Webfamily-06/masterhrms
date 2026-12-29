"use client";

import * as React from "react";
import { Input } from "./input";
import { cn } from "@/lib/utils";

export interface DatePickerInputProps extends Omit<React.ComponentProps<"input">, "type"> {
  /** Optional tenant display format hint shown to screen readers (e.g. "DD/MM/YYYY") */
  formatHint?: string;
}

/**
 * FIX-079 (GAP-067): Standardized accessible DatePickerInput wrapper (44px tap target, 16px text).
 */
export const DatePickerInput = React.forwardRef<HTMLInputElement, DatePickerInputProps>(
  ({ className, formatHint = "DD/MM/YYYY", ...props }, ref) => {
    return (
      <Input
        ref={ref}
        type="date"
        data-date-format={formatHint}
        className={cn("min-h-11 text-base tabular-nums", className)}
        {...props}
      />
    );
  }
);
DatePickerInput.displayName = "DatePickerInput";
