"use client";

import React from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface TimeSelect12hProps {
  id?: string;
  value?: string | null;
  onChange: (hhmm24: string) => void;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}

const HOURS_12 = ["12", "01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11"];
const MINUTES_STEP_5 = [
  "00",
  "05",
  "10",
  "15",
  "20",
  "25",
  "30",
  "35",
  "40",
  "45",
  "50",
  "55",
];

function parse24To12Parts(raw?: string | null): {
  hour12: string;
  minute: string;
  period: "AM" | "PM";
} {
  const m = String(raw || "").trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) {
    return { hour12: "10", minute: "00", period: "AM" };
  }
  const h24 = Math.max(0, Math.min(23, Number.parseInt(m[1], 10) || 0));
  const minNum = Math.max(0, Math.min(59, Number.parseInt(m[2], 10) || 0));
  const period: "AM" | "PM" = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return {
    hour12: String(h12).padStart(2, "0"),
    minute: String(minNum).padStart(2, "0"),
    period,
  };
}

function to24HourString(hour12: string, minute: string, period: "AM" | "PM"): string {
  const hNum = Math.max(1, Math.min(12, Number.parseInt(hour12, 10) || 12));
  const mNum = Math.max(0, Math.min(59, Number.parseInt(minute, 10) || 0));
  let h24 = hNum % 12;
  if (period === "PM") h24 += 12;
  return `${String(h24).padStart(2, "0")}:${String(mNum).padStart(2, "0")}`;
}

/**
 * Accessible 12-hour (AM/PM) time selector that never renders 24-hour numerals
 * while preserving canonical `"HH:mm"` strings for forms and API payloads.
 */
export function TimeSelect12h({
  id,
  value,
  onChange,
  disabled = false,
  className,
  "aria-label": ariaLabel = "Time",
}: TimeSelect12hProps) {
  const { hour12, minute, period } = parse24To12Parts(value);
  const minuteOptions = MINUTES_STEP_5.includes(minute)
    ? MINUTES_STEP_5
    : [...MINUTES_STEP_5, minute].sort();

  const update = (nextHour: string, nextMin: string, nextPeriod: "AM" | "PM") => {
    onChange(to24HourString(nextHour, nextMin, nextPeriod));
  };

  return (
    <div id={id} className={cn("flex items-center gap-1", className)}>
      <Select
        value={hour12}
        disabled={disabled}
        onValueChange={(nextH) => update(nextH, minute, period)}
      >
        <SelectTrigger
          className="min-h-11 text-base px-2.5 min-w-[64px] flex-1"
          aria-label={`${ariaLabel} hour`}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-h-56 min-w-[72px]">
          {HOURS_12.map((h) => (
            <SelectItem key={h} value={h} className="text-base">
              {h}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <span className="text-sm font-semibold text-muted-foreground select-none">:</span>

      <Select
        value={minute}
        disabled={disabled}
        onValueChange={(nextM) => update(hour12, nextM, period)}
      >
        <SelectTrigger
          className="min-h-11 text-base px-2.5 min-w-[64px] flex-1"
          aria-label={`${ariaLabel} minute`}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-h-56 min-w-[72px]">
          {minuteOptions.map((m) => (
            <SelectItem key={m} value={m} className="text-base">
              {m}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={period}
        disabled={disabled}
        onValueChange={(nextP) => update(hour12, minute, nextP as "AM" | "PM")}
      >
        <SelectTrigger
          className="min-h-11 text-base px-2.5 min-w-[72px] font-semibold"
          aria-label={`${ariaLabel} AM/PM`}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="min-w-[76px]">
          <SelectItem value="AM" className="text-base font-medium">
            AM
          </SelectItem>
          <SelectItem value="PM" className="text-base font-medium">
            PM
          </SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
