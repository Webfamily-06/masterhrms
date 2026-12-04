"use client";

import React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@/src/lib/router-compat";
import { api } from "@/lib/api";
import { toast } from "sonner";
import {
  MoreHorizontal,
  CalendarClock,
  Check,
  AlertTriangle,
  MessageSquare,
  Clock,
  Users,
  CheckCircle2,
  Trash2,
  Settings,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { type ProjectNotificationItem } from "../types";

function getNotifIcon(type: string) {
  switch (type) {
    case "deadline":
      return <CalendarClock className="size-4 text-slate-600" />;
    case "completed":
      return <Check className="size-4 text-emerald-600" />;
    case "milestone":
      return <AlertTriangle className="size-4 text-slate-700" />;
    case "comment":
      return <MessageSquare className="size-4 text-slate-600" />;
    case "overdue":
      return <Clock className="size-4 text-rose-600" />;
    case "meeting":
      return <Users className="size-4 text-slate-600" />;
    default:
      return <CheckCircle2 className="size-4 text-amber-600" />;
  }
}

function relativeTime(iso: string): string {
  const diff = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (diff < 60) return `${diff} min ago`;
  const hrs = Math.floor(diff / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString();
}

interface NotificationsTabProps {
  projectId: string;
  settingsRoute: string;
  canEdit: boolean;
  canDelete: boolean;
  canManageSettings: boolean;
}

export function NotificationsTab({
  projectId,
  settingsRoute,
  canEdit,
  canDelete,
  canManageSettings,
}: NotificationsTabProps) {
  const queryClient = useQueryClient();

  const { data: notifications = [], isLoading } = useQuery<ProjectNotificationItem[]>({
    queryKey: ["project-notifications", projectId],
    queryFn: async () => {
      const res: any = await api.get(`/projects/${projectId}/notifications`);
      const raw = res?.data || res || {};
      return Array.isArray(raw.notifications) ? raw.notifications : [];
    },
    enabled: Boolean(projectId),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ nid, isUnread }: { nid: string; isUnread: boolean }) =>
      api.patch(`/projects/${projectId}/notifications/${nid}`, { isUnread }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project-notifications", projectId] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (nid: string) => api.delete(`/projects/${projectId}/notifications/${nid}`),
    onSuccess: () => {
      toast.success("Notification removed");
      queryClient.invalidateQueries({ queryKey: ["project-notifications", projectId] });
    },
  });

  const now = new Date();
  const recent = notifications.filter((n) => {
    const d = new Date(n.createdAt);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
  const earlier = notifications.filter((n) => {
    const d = new Date(n.createdAt);
    return !(d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear());
  });

  const renderGroup = (heading: string, items: ProjectNotificationItem[]) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-3">
        <h4 className="text-xs font-medium text-muted-foreground">{heading}</h4>
        <div className="space-y-2.5">
          {items.map((item) => (
            <div
              key={item.id}
              data-testid={`project-notif-${item.id}`}
              className="bg-card border border-border/70 rounded-2xl px-4 py-3.5 flex items-center justify-between gap-4 shadow-2xs hover:border-border transition-colors"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="size-9 rounded-full bg-muted/70 flex items-center justify-center shrink-0 mt-0.5">
                  {getNotifIcon(item.type)}
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-foreground">{item.title}</span>
                    <span className="text-[11px] text-muted-foreground">{relativeTime(item.createdAt)}</span>
                    {item.isUnread && (
                      <span className="size-1.5 rounded-full bg-amber-400 inline-block" />
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{item.message}</p>
                </div>
              </div>

              {(canEdit || canDelete) && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="size-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0"
                    >
                      <MoreHorizontal className="size-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44 rounded-2xl p-1.5 space-y-0.5">
                    {canEdit && (
                      <DropdownMenuItem
                        onClick={() =>
                          updateMutation.mutate({ nid: item.id, isUnread: !item.isUnread })
                        }
                        className="rounded-xl text-xs gap-2 cursor-pointer"
                      >
                        <CheckCircle2 className="size-3.5" />
                        {item.isUnread ? "Mark as read" : "Mark as unread"}
                      </DropdownMenuItem>
                    )}
                    {canDelete && (
                      <DropdownMenuItem
                        onClick={() => deleteMutation.mutate(item.id)}
                        className="rounded-xl text-xs gap-2 text-rose-600 focus:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="size-3.5" />
                        Delete
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5" data-testid="project-tab-notifications">
      {canManageSettings && (
        <div className="flex items-center justify-end">
          <Button type="button" variant="outline" size="sm" asChild className="rounded-xl text-xs gap-1.5">
            <Link to={settingsRoute}>
              <Settings className="size-3.5" />
              Notification Preferences
            </Link>
          </Button>
        </div>
      )}

      {isLoading ? (
        <div className="text-xs text-muted-foreground py-8 text-center">Loading notifications...</div>
      ) : notifications.length === 0 ? (
        <div className="bg-card border border-dashed border-border/80 rounded-2xl p-10 text-center space-y-1.5">
          <p className="text-sm font-medium text-foreground">All caught up</p>
          <p className="text-xs text-muted-foreground">
            Task assignments, milestone alerts, comments, and overdue reminders will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {renderGroup("Earlier this month", recent)}
          {renderGroup("Earlier", earlier)}
        </div>
      )}
    </div>
  );
}
