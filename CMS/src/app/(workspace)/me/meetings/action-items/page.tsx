"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/system-states/empty-state";
import {
  CheckSquare,
  Calendar,
  Search,
  Clock,
  CheckCircle2,
  AlertTriangle,
  CircleDot,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";

interface EssActionItem {
  id: string;
  meetingId?: string | null;
  meeting?: {
    id: string;
    title: string;
  } | null;
  title: string;
  description?: string | null;
  dueDate?: string | null;
  priority: string;
  status: string;
  completedAt?: string | null;
}

const VALID_STATUSES = ["not_started", "in_progress", "completed", "open"] as const;

export default function EmployeeActionItemsPage() {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const {
    data: items = [],
    isLoading,
    error,
    refetch,
  } = useQuery<EssActionItem[]>({
    queryKey: ["ess-my-action-items"],
    queryFn: async () => {
      const res = await api.get("/v1/me/meetings/action-items");
      return unwrapArray<EssActionItem>(res);
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
      api.patch(`/v1/me/meetings/action-items/${encodeURIComponent(id)}`, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ess-my-action-items"] });
      queryClient.invalidateQueries({ queryKey: ["hr-meeting-action-items"] });
      toast.success("Action item status updated.");
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Failed to update status.");
    },
  });

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const stats = useMemo(() => {
    let completed = 0;
    let open = 0;
    let overdue = 0;
    for (const item of items) {
      const s = (item.status || "").toLowerCase();
      if (s === "completed") {
        completed++;
      } else {
        open++;
        if (item.dueDate) {
          const dueMs = new Date(item.dueDate).getTime();
          if (!Number.isNaN(dueMs) && dueMs < nowMs) overdue++;
        }
      }
    }
    return { total: items.length, open, completed, overdue };
  }, [items, nowMs]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== "all" && item.status.toLowerCase() !== statusFilter) {
        return false;
      }
      if (q) {
        const hay = `${item.title} ${item.description || ""} ${item.meeting?.title || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, statusFilter, searchQuery]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="My Meeting Action Items"
        description="Track and complete follow-up tasks assigned to you from meetings."
        icon={CheckSquare}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/me/meetings">
              <Calendar className="mr-1.5 h-4 w-4" />
              Back to My Meetings
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Assigned Items"
          value={stats.total}
          description="Total follow-up items"
          icon={CheckSquare}
          variant="primary"
          isLoading={isLoading}
        />
        <StatCard
          title="Open / Active"
          value={stats.open}
          description="Not yet completed"
          icon={CircleDot}
          variant="info"
          isLoading={isLoading}
        />
        <StatCard
          title="Overdue"
          value={stats.overdue}
          description="Past target due date"
          icon={AlertTriangle}
          variant="warning"
          isLoading={isLoading}
        />
        <StatCard
          title="Completed"
          value={stats.completed}
          description="Closed follow-ups"
          icon={CheckCircle2}
          variant="success"
          isLoading={isLoading}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3.5 shadow-xs">
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tasks or meeting names..."
            className="pl-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-9 w-[170px] text-xs" aria-label="Status filter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="not_started">Not Started</SelectItem>
            <SelectItem value="in_progress">In Progress</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded-xl border bg-card p-5 space-y-2">
              <Skeleton className="h-5 w-56" />
              <Skeleton className="h-4 w-36" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-center space-y-3">
          <AlertCircle className="mx-auto h-7 w-7 text-rose-600" />
          <p className="text-sm font-semibold text-rose-900">Unable to load action items</p>
          <p className="text-xs text-rose-800">
            {error instanceof Error ? error.message : "An unexpected error occurred."}
          </p>
          <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
            Retry
          </Button>
        </div>
      ) : filteredItems.length === 0 ? (
        <EmptyState
          title="No action items found"
          description="Follow-up action items assigned to you from meetings will appear here."
        />
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            const isOverdue =
              item.status !== "completed" &&
              item.dueDate &&
              !Number.isNaN(new Date(item.dueDate).getTime()) &&
              new Date(item.dueDate).getTime() < nowMs;
            const currentStatus = VALID_STATUSES.includes(
              item.status as (typeof VALID_STATUSES)[number]
            )
              ? item.status
              : "open";

            return (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-4 rounded-xl border bg-card p-5 shadow-xs sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-foreground">{item.title}</h2>
                    <Badge
                      variant={
                        item.priority === "critical" || item.priority === "high"
                          ? "destructive"
                          : "outline"
                      }
                      className="capitalize text-[10px]"
                    >
                      {item.priority}
                    </Badge>
                    {isOverdue && (
                      <Badge variant="warning" className="text-[10px]">
                        Overdue
                      </Badge>
                    )}
                  </div>
                  {item.description && (
                    <p className="text-xs text-muted-foreground">{item.description}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    {item.meeting?.title && (
                      <span>Meeting: {item.meeting.title}</span>
                    )}
                    {item.dueDate && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        Due {new Date(item.dueDate).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>

                <div className="shrink-0">
                  <Select
                    value={currentStatus}
                    disabled={updateStatusMutation.isPending}
                    onValueChange={(next) =>
                      updateStatusMutation.mutate({ id: item.id, status: next })
                    }
                  >
                    <SelectTrigger className="h-8 w-[150px] text-xs" aria-label={`Status for ${item.title}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="open">Open</SelectItem>
                      <SelectItem value="not_started">Not Started</SelectItem>
                      <SelectItem value="in_progress">In Progress</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
