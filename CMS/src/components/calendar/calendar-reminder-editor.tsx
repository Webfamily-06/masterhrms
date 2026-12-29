"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import React, { useState, useEffect } from "react";
import { format } from "date-fns";
import { Bell, Plus, X, Mail, Monitor, CheckCircle2, Clock, AlertTriangle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { TimeSelect12h } from "@/components/ui/time-select-12h";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatReminderDeliveryDisplay } from "@/lib/calendar-helpers";
import {
  CalendarReminderItem,
  REMINDER_PRESET_OPTIONS,
  createDefaultReminder,
} from "./calendar-types";

function computeCustomReminderDefaults(eventDate: string, eventStartTime: string) {
  const nowMs = Date.now();
  const targetDateStr = eventDate || format(new Date(nowMs), "yyyy-MM-dd");
  const targetTimeStr = eventStartTime || "10:00";
  const startDate = new Date(`${targetDateStr}T${targetTimeStr}:00`);
  const startMs = isNaN(startDate.getTime()) ? nowMs + 3600000 : startDate.getTime();
  const targetMs = Math.max(nowMs + 5 * 60000, startMs - 15 * 60000);
  const clampedMs = Math.min(targetMs, startMs);
  return {
    customScheduledAt: new Date(clampedMs).toISOString(),
    minutesBefore: Math.max(0, Math.round((startMs - clampedMs) / 60000)),
  };
}

export function ReminderSectionEditor({
  reminders,
  onChange,
  eventDate,
  eventStartTime,
  errorText,
}: {
  reminders: CalendarReminderItem[];
  onChange: (reminders: CalendarReminderItem[]) => void;
  eventDate: string;
  eventStartTime: string;
  errorText?: string;
}) {
  const [renderNowMs, setRenderNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setRenderNowMs(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  const handleAdd = () => {
    onChange([...reminders, createDefaultReminder(reminders)]);
  };

  const handleRemove = (index: number) => {
    onChange(reminders.filter((_, i) => i !== index));
  };

  const handlePresetChange = (index: number, val: string) => {
    const updated = [...reminders];
    if (val === "custom") {
      const defaults = computeCustomReminderDefaults(eventDate, eventStartTime);
      updated[index] = {
        ...updated[index],
        customScheduledAt: defaults.customScheduledAt,
        minutesBefore: defaults.minutesBefore,
      };
    } else {
      const minutes = parseInt(val, 10);
      updated[index] = {
        ...updated[index],
        minutesBefore: isNaN(minutes) ? 15 : minutes,
        customScheduledAt: null,
      };
    }
    onChange(updated);
  };

  const handleCustomDateTimeChange = (index: number, newDate: string, newTime: string) => {
    const updated = [...reminders];
    const combined = new Date(`${newDate}T${newTime}:00`);
    if (!isNaN(combined.getTime())) {
      const startMs = new Date(`${eventDate}T${eventStartTime || "10:00"}:00`).getTime();
      const diffMinutes = Math.max(0, Math.round((startMs - combined.getTime()) / 60000));
      updated[index] = {
        ...updated[index],
        customScheduledAt: combined.toISOString(),
        minutesBefore: diffMinutes,
      };
      onChange(updated);
    }
  };

  const handleChannelChange = (index: number, val: "email" | "in_app" | "both") => {
    const updated = [...reminders];
    updated[index] = {
      ...updated[index],
      channel: val,
    };
    onChange(updated);
  };

  return (
    <div className="border-t pt-2 space-y-2">
      <div className="flex items-center justify-between">
        <Label className="text-xs font-medium flex items-center gap-1.5">
          <Bell className="size-3.5 text-primary" /> Reminders & Notifications
        </Label>
        <button
          type="button"
          onClick={handleAdd}
          className="text-[11px] text-primary hover:text-primary/80 font-semibold flex items-center gap-1 cursor-pointer"
        >
          <Plus className="size-3" /> Add Reminder
        </button>
      </div>

      {errorText && (
        <p className="text-[11px] text-destructive font-medium" role="alert">
          {errorText}
        </p>
      )}

      {reminders.length === 0 ? (
        <p className="text-[11px] text-muted-foreground italic">
          No reminders configured. Event will be saved without reminders.
        </p>
      ) : (
        <div className="space-y-2">
          {reminders.map((rem, idx) => {
            const isCustom = Boolean(rem.customScheduledAt);
            const selectValue = isCustom ? "custom" : String(rem.minutesBefore);

            let customDateVal = eventDate || format(new Date(), "yyyy-MM-dd");
            let customTimeVal = "09:45";
            if (rem.customScheduledAt) {
              try {
                const parsed = new Date(rem.customScheduledAt);
                if (!isNaN(parsed.getTime())) {
                  customDateVal = format(parsed, "yyyy-MM-dd");
                  customTimeVal = format(parsed, "HH:mm");
                }
              } catch {
                // ignore
              }
            }

            const eventStartDateObj = new Date(`${eventDate}T${eventStartTime || "10:00"}:00`);
            const maxAllowedMs = isNaN(eventStartDateObj.getTime())
              ? renderNowMs + 365 * 86400000
              : eventStartDateObj.getTime();
            const customDateObj = new Date(`${customDateVal}T${customTimeVal}:00`);
            const isCustomPast = isCustom && !isNaN(customDateObj.getTime()) && customDateObj.getTime() < renderNowMs - 60000;
            const isCustomAfterStart = isCustom && !isNaN(customDateObj.getTime()) && customDateObj.getTime() > maxAllowedMs;
            const delivery = formatReminderDeliveryDisplay(rem);

            return (
              <div key={rem.id || idx} className="p-2.5 rounded-lg border bg-muted/20 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <Select value={selectValue} onValueChange={(v) => handlePresetChange(idx, v)}>
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {REMINDER_PRESET_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value} className="text-xs">
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="w-[125px] shrink-0">
                    <Select
                      value={rem.channel}
                      onValueChange={(v) => handleChannelChange(idx, v as "email" | "in_app" | "both")}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="both" className="text-xs">
                          <span className="flex items-center gap-1.5">
                            <Mail className="size-3" /> Email & In-App
                          </span>
                        </SelectItem>
                        <SelectItem value="in_app" className="text-xs">
                          <span className="flex items-center gap-1.5">
                            <Monitor className="size-3" /> In-App only
                          </span>
                        </SelectItem>
                        <SelectItem value="email" className="text-xs">
                          <span className="flex items-center gap-1.5">
                            <Mail className="size-3" /> Email only
                          </span>
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemove(idx)}
                    className="p-1.5 text-muted-foreground hover:text-destructive transition-colors cursor-pointer shrink-0"
                    title="Remove Reminder"
                    aria-label="Remove Reminder"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>

                {isCustom && (
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-border/50">
                    <div>
                      <Label className="text-[10px] text-muted-foreground font-semibold">Custom Date</Label>
                      <DatePickerInput
                        min={format(new Date(), "yyyy-MM-dd")}
                        max={eventDate}
                        value={customDateVal}
                        onChange={(e) => handleCustomDateTimeChange(idx, e.target.value, customTimeVal)}
                        className="h-7 text-xs mt-0.5"
                      />
                    </div>
                    <div>
                      <Label className="text-[10px] text-muted-foreground font-semibold">Custom Time</Label>
                      <TimeSelect12h
                        value={customTimeVal}
                        onChange={(nextHm) => handleCustomDateTimeChange(idx, customDateVal, nextHm)}
                        aria-label="Custom reminder time"
                        className="mt-0.5"
                      />
                    </div>
                    {(isCustomPast || isCustomAfterStart) && (
                      <p className="col-span-2 text-[10px] text-destructive font-medium">
                        {isCustomPast
                          ? "Reminder time cannot be in the past."
                          : "Reminder time cannot be after the event start time."}
                      </p>
                    )}
                  </div>
                )}

                {rem.status && (
                  <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground flex-wrap">
                    <span className="inline-flex items-center gap-1">
                      {delivery.overallTone === "success" ? (
                        <CheckCircle2 className="size-3 text-emerald-600" />
                      ) : delivery.overallTone === "error" || delivery.overallTone === "warning" ? (
                        <AlertTriangle className="size-3 text-amber-600" />
                      ) : (
                        <Clock className="size-3" />
                      )}
                      Status: <strong className="text-foreground">{delivery.overallLabel}</strong>
                    </span>
                    <div className="flex items-center gap-1.5">
                      {delivery.inAppStatus && (
                        <Badge variant="outline" className="text-[9px] py-0 px-1.5">
                          In-App: {delivery.inAppStatus}
                        </Badge>
                      )}
                      {delivery.emailStatus && (
                        <Badge variant="outline" className="text-[9px] py-0 px-1.5">
                          Email: {delivery.emailStatus}
                        </Badge>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
