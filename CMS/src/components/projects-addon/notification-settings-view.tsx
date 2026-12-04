"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@/src/lib/router-compat";
import { api } from "@/lib/api";
import { toast } from "sonner";
import {
  Bell,
  ChevronRight,
  Search,
  KeyRound,
  Users,
  CreditCard,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import {
  type NotificationMode,
  type ProjectNotificationPrefs,
} from "./types";

const MODE_OPTIONS: { value: NotificationMode; label: string }[] = [
  { value: "none", label: "None" },
  { value: "in_app", label: "In-App" },
  { value: "email", label: "Email" },
];

interface NotificationSettingsViewProps {
  backRoute: string;
}

export function NotificationSettingsView({ backRoute }: NotificationSettingsViewProps) {
  const queryClient = useQueryClient();
  const [navSearch, setNavSearch] = useState("");

  const { data: prefs } = useQuery<ProjectNotificationPrefs>({
    queryKey: ["project-notification-preferences"],
    queryFn: async () => {
      const res: any = await api.get("/projects/notifications/preferences");
      return res?.data || res || {
        mentionedMode: "in_app",
        replyMode: "in_app",
        assignedMode: "in_app",
        overdueMode: "in_app",
        dailySummaryMode: "none",
        weeklySummaryMode: "none",
        monthlySummaryMode: "none",
      };
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (patch: Partial<ProjectNotificationPrefs>) =>
      api.put("/projects/notifications/preferences", patch),
    onSuccess: () => {
      toast.success("Notification preference updated");
      queryClient.invalidateQueries({ queryKey: ["project-notification-preferences"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to save"),
  });

  type NotificationPrefField =
    | "mentionedMode"
    | "replyMode"
    | "assignedMode"
    | "overdueMode"
    | "dailySummaryMode"
    | "weeklySummaryMode"
    | "monthlySummaryMode";

  const renderToggleRow = (
    label: string,
    fieldKey: NotificationPrefField
  ) => {
    const current = prefs?.[fieldKey] || "none";
    return (
      <div
        key={fieldKey}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4 border-b border-border/50 last:border-b-0"
      >
        <span className="text-xs font-medium text-foreground">{label}</span>
        <div className="inline-flex items-center rounded-xl border border-border/70 bg-muted/20 p-0.5 self-start sm:self-auto">
          {MODE_OPTIONS.map((opt) => {
            const active = current === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                data-testid={`btn-notif-pref-${fieldKey}-${opt.value}`}
                onClick={() => saveMutation.mutate({ [fieldKey]: opt.value })}
                className={cn(
                  "px-4 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer",
                  active
                    ? "bg-amber-400 text-white shadow-2xs font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="bg-background min-h-[calc(100vh-80px)] border border-border/70 rounded-2xl overflow-hidden flex flex-col lg:flex-row shadow-2xs" data-testid="project-notification-settings">
      {/* Nested Settings Sidebar matching Settings - Notification.jpg */}
      <aside className="w-full lg:w-[240px] shrink-0 border-b lg:border-b-0 lg:border-r border-border/70 bg-card/60 p-4 space-y-4">
        <h2 className="text-base font-bold px-1">Settings</h2>
        <div className="relative">
          <Search className="size-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={navSearch}
            onChange={(e) => setNavSearch(e.target.value)}
            placeholder="Search..."
            className="h-9 pl-8 rounded-xl bg-muted/50 border-border/60 text-xs"
          />
        </div>
        <div className="space-y-1 text-xs">
          <Link
            to="/settings"
            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/50"
          >
            <KeyRound className="size-4" />
            <span>Password</span>
          </Link>
          <Link
            to="/tenant/users"
            className="flex items-center justify-between px-3 py-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/50"
          >
            <span className="flex items-center gap-2.5">
              <Users className="size-4" />
              <span>Team</span>
            </span>
          </Link>
          <Link
            to="/tenant/subscription"
            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/50"
          >
            <CreditCard className="size-4" />
            <span>Plan</span>
          </Link>
          <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-card border border-border/80 shadow-2xs font-semibold text-foreground">
            <Bell className="size-4" />
            <span>Notification</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 p-5 lg:p-8 space-y-6 bg-muted/15">
        <div className="flex items-center justify-between gap-3">
          <Link
            to={backRoute}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <span>All Projects</span>
            <ChevronRight className="size-3.5" />
          </Link>
          <div className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <span className="size-2 rounded-full bg-emerald-500" />
            <span>Live Notification Rules</span>
          </div>
        </div>

        {/* General Notification Card */}
        <div className="bg-card border border-border/80 rounded-2xl p-6 shadow-2xs space-y-2">
          <div className="pb-3 border-b border-border/50">
            <h3 className="text-base font-semibold text-foreground">General Notification</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Select when you&apos;ll be notified when the following changes occur.
            </p>
          </div>
          {renderToggleRow("I'm mentioned in a comment", "mentionedMode")}
          {renderToggleRow("Someone replies to any comment", "replyMode")}
          {renderToggleRow("I'm assigned a task", "assignedMode")}
          {renderToggleRow("A task is overdue", "overdueMode")}
        </div>

        {/* Summary Notifications Card */}
        <div className="bg-card border border-border/80 rounded-2xl p-6 shadow-2xs space-y-2">
          <div className="pb-3 border-b border-border/50">
            <h3 className="text-base font-semibold text-foreground">Summary notifications</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Select when you&apos;ll be notified when the following summaries or reports are ready.
            </p>
          </div>
          {renderToggleRow("Daily summary", "dailySummaryMode")}
          {renderToggleRow("Weekly summary", "weeklySummaryMode")}
          {renderToggleRow("Monthly summary", "monthlySummaryMode")}
        </div>
      </div>
    </div>
  );
}
