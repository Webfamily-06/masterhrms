'use client';

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Filter,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  ShieldAlert,
  Timer,
  XCircle,
  Zap,
} from "lucide-react";
import { api } from "@/lib/api";
import { useCurrentProfile } from "@/lib/session";
import { isSuperAdminUser, isWorkspaceAdminUser } from "@/lib/permissions";
import { AccessDenied } from "@/components/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard, StatsOverviewGrid } from "@/components/ui/stat-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type JobRunStatus = "queued" | "running" | "succeeded" | "retrying" | "dead_letter";

interface ScheduledJobRun {
  id: string;
  jobKey: string;
  tenantId: string | null;
  triggerType: "scheduled" | "manual" | "retry";
  status: JobRunStatus;
  attempt: number;
  maxAttempts: number;
  durationMs: number | null;
  summaryJson: Record<string, unknown> | null;
  errorMessage: string | null;
  nextRetryAt: string | null;
  startedAt: string;
  finishedAt: string | null;
}

interface ManagedJobSummary {
  jobKey: string;
  name: string;
  category: string;
  description: string | null;
  scheduleLabel: string;
  maxAttempts: number;
  backoffBaseMs: number;
  tenantScoped: boolean;
  paused: boolean;
  isRunning: boolean;
  activeRunId: string | null;
  nextRunAt: string | null;
  failuresLast24h: number;
  lastRun: ScheduledJobRun | null;
}

interface SchedulerJobsPayload {
  jobs: ManagedJobSummary[];
  summary: {
    total: number;
    active: number;
    paused: number;
    running: number;
    failuresLast24h: number;
  };
  schedulerStarted: boolean;
}

interface SchedulerRunsPayload {
  runs: ScheduledJobRun[];
  total: number;
  limit: number;
  offset: number;
}

function formatDateTime(value: string | null | undefined): { date: string; time: string } {
  if (!value) return { date: "--", time: "" };
  try {
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return { date: String(value), time: "" };
    return {
      date: format(dt, "dd MMM yyyy"),
      time: format(dt, "HH:mm:ss"),
    };
  } catch {
    return { date: String(value), time: "" };
  }
}

function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return "--";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(2)} s`;
  const mins = Math.floor(ms / 60_000);
  const secs = Math.round((ms % 60_000) / 1000);
  return `${mins}m ${secs}s`;
}

function renderRunStatusBadge(status: JobRunStatus) {
  switch (status) {
    case "succeeded":
      return (
        <Badge variant="success" className="gap-1">
          <CheckCircle2 className="size-3" aria-hidden="true" />
          <span>Succeeded</span>
        </Badge>
      );
    case "running":
      return (
        <Badge variant="info" className="gap-1">
          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
          <span>Running</span>
        </Badge>
      );
    case "retrying":
      return (
        <Badge variant="warning" className="gap-1">
          <RefreshCw className="size-3" aria-hidden="true" />
          <span>Retrying</span>
        </Badge>
      );
    case "dead_letter":
      return (
        <Badge variant="destructive" className="gap-1">
          <XCircle className="size-3" aria-hidden="true" />
          <span>Dead Letter</span>
        </Badge>
      );
    default:
      return (
        <Badge variant="secondary" className="gap-1">
          <Clock className="size-3" aria-hidden="true" />
          <span>Queued</span>
        </Badge>
      );
  }
}

export default function CronjobPage() {
  const qc = useQueryClient();
  const { data: profile, isLoading: isProfileLoading } = useCurrentProfile();
  const isSuperAdmin = isSuperAdminUser(profile);
  const isWorkspaceAdmin = isWorkspaceAdminUser(profile);
  const canOperateScheduler = isSuperAdmin || isWorkspaceAdmin;

  const [jobSearch, setJobSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [selectedJobKey, setSelectedJobKey] = useState("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [inspectedRun, setInspectedRun] = useState<ScheduledJobRun | null>(null);
  const [activeActionJobKey, setActiveActionJobKey] = useState<string | null>(null);
  const [retryingRunId, setRetryingRunId] = useState<string | null>(null);

  const jobsQuery = useQuery<SchedulerJobsPayload>({
    queryKey: ["managed-scheduler-jobs"],
    queryFn: async () => {
      const res = await api.get("/api/scheduler/jobs");
      const raw = res || {};
      const jobs: ManagedJobSummary[] = Array.isArray(raw.jobs)
        ? raw.jobs
        : Array.isArray(raw.data)
          ? raw.data
          : [];
      const summary = raw.summary || {
        total: jobs.length,
        active: jobs.filter((j) => !j.paused).length,
        paused: jobs.filter((j) => j.paused).length,
        running: jobs.filter((j) => j.isRunning).length,
        failuresLast24h: jobs.reduce((sum, j) => sum + (j.failuresLast24h || 0), 0),
      };
      return {
        jobs,
        summary,
        schedulerStarted: Boolean(raw.schedulerStarted),
      };
    },
    enabled: canOperateScheduler,
    refetchInterval: 15_000,
  });

  const runsQuery = useQuery<SchedulerRunsPayload>({
    queryKey: ["managed-scheduler-runs", selectedJobKey, statusFilter],
    queryFn: async () => {
      const params: Record<string, string | number> = { limit: 100 };
      if (selectedJobKey !== "all") params.jobKey = selectedJobKey;
      if (statusFilter !== "all") params.status = statusFilter;
      const res = await api.get("/api/scheduler/runs", { params });
      const raw = res || {};
      const runs: ScheduledJobRun[] = Array.isArray(raw.runs)
        ? raw.runs
        : Array.isArray(raw.data)
          ? raw.data
          : [];
      return {
        runs,
        total: Number(raw.total ?? runs.length),
        limit: Number(raw.limit ?? 100),
        offset: Number(raw.offset ?? 0),
      };
    },
    enabled: canOperateScheduler,
    refetchInterval: 15_000,
  });

  const metricsRunsQuery = useQuery<SchedulerRunsPayload>({
    queryKey: ["managed-scheduler-runs-kpi"],
    queryFn: async () => {
      const res = await api.get("/api/scheduler/runs", { params: { limit: 200 } });
      const raw = res || {};
      const runs: ScheduledJobRun[] = Array.isArray(raw.runs)
        ? raw.runs
        : Array.isArray(raw.data)
          ? raw.data
          : [];
      return {
        runs,
        total: Number(raw.total ?? runs.length),
        limit: Number(raw.limit ?? 200),
        offset: Number(raw.offset ?? 0),
      };
    },
    enabled: canOperateScheduler,
    refetchInterval: 30_000,
  });

  const runNowMutation = useMutation({
    mutationFn: async (jobKey: string) => {
      setActiveActionJobKey(jobKey);
      return api.post(`/api/scheduler/jobs/${encodeURIComponent(jobKey)}/run`, {});
    },
    onSuccess: (res: any, jobKey) => {
      const run = res?.run || res?.data;
      if (run?.status === "succeeded") {
        toast.success(`Job '${jobKey}' completed in ${formatDuration(run.durationMs)}.`);
      } else if (run?.status === "retrying") {
        toast.warning(`Job '${jobKey}' failed on attempt 1 and is queued for automatic backoff retry.`);
      } else if (run?.status === "dead_letter") {
        toast.error(`Job '${jobKey}' moved to Dead-Letter Queue: ${run.errorMessage || "Execution failed"}`);
      } else {
        toast.success(`Triggered '${jobKey}'.`);
      }
      qc.invalidateQueries({ queryKey: ["managed-scheduler-jobs"] });
      qc.invalidateQueries({ queryKey: ["managed-scheduler-runs"] });
      qc.invalidateQueries({ queryKey: ["managed-scheduler-runs-kpi"] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Failed to trigger scheduled job.");
    },
    onSettled: () => setActiveActionJobKey(null),
  });

  const togglePauseMutation = useMutation({
    mutationFn: async ({ jobKey, pause }: { jobKey: string; pause: boolean }) => {
      setActiveActionJobKey(jobKey);
      const action = pause ? "pause" : "resume";
      return api.post(`/api/scheduler/jobs/${encodeURIComponent(jobKey)}/${action}`, {});
    },
    onSuccess: (res: any, vars) => {
      toast.success(
        res?.message || (vars.pause ? `Paused '${vars.jobKey}'.` : `Resumed '${vars.jobKey}'.`)
      );
      qc.invalidateQueries({ queryKey: ["managed-scheduler-jobs"] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Failed to update job schedule state.");
    },
    onSettled: () => setActiveActionJobKey(null),
  });

  const retryDlqMutation = useMutation({
    mutationFn: async (runId: string) => {
      setRetryingRunId(runId);
      return api.post(`/api/scheduler/runs/${encodeURIComponent(runId)}/retry`, {});
    },
    onSuccess: (res: any) => {
      const run = res?.run || res?.data;
      toast.success(
        run?.status === "succeeded"
          ? `Dead-letter run retried and succeeded (${formatDuration(run.durationMs)}).`
          : "Dead-letter run re-queued for execution."
      );
      setInspectedRun(null);
      qc.invalidateQueries({ queryKey: ["managed-scheduler-jobs"] });
      qc.invalidateQueries({ queryKey: ["managed-scheduler-runs"] });
      qc.invalidateQueries({ queryKey: ["managed-scheduler-runs-kpi"] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Failed to retry dead-letter run.");
    },
    onSettled: () => setRetryingRunId(null),
  });

  const jobs = jobsQuery.data?.jobs || [];
  const summary = jobsQuery.data?.summary || {
    total: 0,
    active: 0,
    paused: 0,
    running: 0,
    failuresLast24h: 0,
  };
  const runs = runsQuery.data?.runs || [];
  const kpiRuns = metricsRunsQuery.data?.runs || [];

  const { succeeded24h, dlqCount } = useMemo(() => {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    let succ = 0;
    let dlq = 0;
    for (const r of kpiRuns) {
      if (r.status === "dead_letter") dlq += 1;
      const started = new Date(r.startedAt).getTime();
      if (r.status === "succeeded" && Number.isFinite(started) && started >= cutoff) {
        succ += 1;
      }
    }
    return { succeeded24h: succ, dlqCount: dlq };
  }, [kpiRuns]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const j of jobs) {
      if (j.category) set.add(j.category);
    }
    return Array.from(set).sort();
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const q = jobSearch.trim().toLowerCase();
    return jobs.filter((job) => {
      if (categoryFilter !== "all" && job.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        job.name.toLowerCase().includes(q) ||
        job.jobKey.toLowerCase().includes(q) ||
        (job.description || "").toLowerCase().includes(q) ||
        job.category.toLowerCase().includes(q)
      );
    });
  }, [jobs, jobSearch, categoryFilter]);

  if (!isProfileLoading && !canOperateScheduler) {
    return (
      <AccessDenied
        moduleName="Managed Job Scheduler"
        message="Managed scheduler controls and dead-letter retry operations require Platform Super Admin or Workspace Administrator permissions."
        requiredPermission="platform.cronjobs.manage"
      />
    );
  }

  const refreshAll = () => {
    void jobsQuery.refetch();
    void runsQuery.refetch();
    void metricsRunsQuery.refetch();
  };

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Managed Job Scheduler"
        description="Database-backed recurring task orchestration with overlap locking, exponential backoff retries, and Dead-Letter Queue observability."
        icon={Clock}
        badge={
          jobsQuery.data?.schedulerStarted ? (
            <Badge variant="success" className="gap-1">
              <Server className="size-3" aria-hidden="true" />
              <span>Engine Active</span>
            </Badge>
          ) : (
            <Badge variant="warning" className="gap-1">
              <Timer className="size-3" aria-hidden="true" />
              <span>Manual Trigger Mode</span>
            </Badge>
          )
        }
        actions={
          <div className="flex items-center gap-2">
            {dlqCount > 0 && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => {
                  setStatusFilter("dead_letter");
                  setSelectedJobKey("all");
                }}
              >
                <ShieldAlert className="size-3.5" aria-hidden="true" />
                <span>View DLQ ({dlqCount})</span>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={refreshAll}
              disabled={jobsQuery.isFetching || runsQuery.isFetching}
            >
              <RefreshCw
                className={`size-3.5 ${jobsQuery.isFetching || runsQuery.isFetching ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </Button>
          </div>
        }
      />

      <StatsOverviewGrid columns={4}>
        <StatCard
          title="Registered Jobs"
          value={summary.total}
          description={`${summary.active} active · ${summary.paused} paused`}
          icon={Clock}
          variant="primary"
          isLoading={jobsQuery.isLoading}
        />
        <StatCard
          title="Running Now"
          value={summary.running}
          description="Active concurrency locks"
          icon={Activity}
          variant={summary.running > 0 ? "info" : "default"}
          isLoading={jobsQuery.isLoading}
        />
        <StatCard
          title="Succeeded (24h)"
          value={succeeded24h}
          description="Healthy runs in last 24 hours"
          icon={CheckCircle2}
          variant="success"
          isLoading={metricsRunsQuery.isLoading}
        />
        <StatCard
          title="Dead-Letter Queue"
          value={dlqCount}
          description="Exhausted retries awaiting action"
          icon={AlertTriangle}
          variant={dlqCount > 0 ? "rose" : "default"}
          isLoading={metricsRunsQuery.isLoading}
        />
      </StatsOverviewGrid>

      {dlqCount > 0 && (
        <Alert
          variant="ghost-danger"
          icon={<AlertTriangle className="size-4" aria-hidden="true" />}
        >
          <AlertTitle>Dead-Letter Queue Attention Required</AlertTitle>
          <AlertDescription className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mt-1">
            <span>
              {dlqCount} scheduled job execution{dlqCount === 1 ? "" : "s"} exhausted automatic retries. Inspect the sanitized error payload below and trigger a manual replay.
            </span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => {
                setStatusFilter("dead_letter");
                setSelectedJobKey("all");
              }}
            >
              Filter Dead-Letter Runs
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Registered Jobs Table */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="pb-4 border-b border-border/60">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div>
              <CardTitle id="managed-jobs-heading" className="text-base font-semibold">
                Registered Scheduled Jobs
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                {isSuperAdmin
                  ? "Platform-wide and tenant-scoped recurring workers managed without manual OS crontabs."
                  : "Tenant-scoped recurring workers authorized for your workspace."}
              </CardDescription>
            </div>
            <search className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search
                  className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <Label htmlFor="job-search-input" className="sr-only">
                  Search scheduled jobs
                </Label>
                <Input
                  id="job-search-input"
                  type="search"
                  placeholder="Search job key or name..."
                  value={jobSearch}
                  onChange={(e) => setJobSearch(e.target.value)}
                  className="pl-8 h-8 text-xs"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              </div>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-40 h-8 text-xs" aria-label="Filter jobs by category">
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {categories.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat.toUpperCase()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </search>
          </div>
        </CardHeader>

        <CardContent className="p-4">
          {jobsQuery.isLoading ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" aria-hidden="true" />
              Loading registered jobs from Managed Scheduler...
            </div>
          ) : jobsQuery.isError ? (
            <Alert variant="ghost-danger" icon={<XCircle className="size-4" aria-hidden="true" />}>
              <AlertTitle>Unable to load managed jobs</AlertTitle>
              <AlertDescription>
                {jobsQuery.error instanceof Error
                  ? jobsQuery.error.message
                  : "An error occurred while contacting /api/scheduler/jobs."}
              </AlertDescription>
            </Alert>
          ) : filteredJobs.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              No scheduled jobs match the active filter criteria.
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="managed-jobs-heading"
              className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border/80">
                    <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold">
                      Job
                    </th>
                    <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold">
                      Category &amp; Scope
                    </th>
                    <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold">
                      Schedule
                    </th>
                    <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold">
                      Next Run
                    </th>
                    <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold">
                      Last Execution
                    </th>
                    <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold">
                      Status
                    </th>
                    <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 text-xs">
                  {filteredJobs.map((job) => {
                    const nextFmt = formatDateTime(job.nextRunAt);
                    const lastFmt = formatDateTime(job.lastRun?.startedAt);
                    const isMutatingThis =
                      activeActionJobKey === job.jobKey &&
                      (runNowMutation.isPending || togglePauseMutation.isPending);

                    return (
                      <tr key={job.jobKey} className="hover:bg-muted/40 transition-colors">
                        <th scope="row" className="p-3 font-normal align-top">
                          <div className="font-semibold text-foreground text-xs">{job.name}</div>
                          <div className="font-mono text-[11px] text-primary mt-0.5">{job.jobKey}</div>
                          {job.description && (
                            <p className="text-[11px] text-muted-foreground mt-1 max-w-xs line-clamp-2">
                              {job.description}
                            </p>
                          )}
                        </th>
                        <td className="p-3 align-top whitespace-nowrap">
                          <div className="flex flex-col gap-1 items-start">
                            <Badge variant="soft" className="uppercase text-[10px]">
                              {job.category}
                            </Badge>
                            <Badge variant={job.tenantScoped ? "info" : "purple"} className="text-[10px]">
                              {job.tenantScoped ? "Tenant-Scoped" : "Platform-Wide"}
                            </Badge>
                          </div>
                        </td>
                        <td className="p-3 align-top whitespace-nowrap">
                          <div className="font-medium text-foreground">{job.scheduleLabel}</div>
                          <div className="text-[11px] text-muted-foreground mt-0.5">
                            Max {job.maxAttempts} attempts
                          </div>
                        </td>
                        <td className="p-3 align-top whitespace-nowrap">
                          <div className="font-medium text-foreground">{nextFmt.date}</div>
                          <div className="text-[11px] text-muted-foreground tabular-nums">{nextFmt.time}</div>
                        </td>
                        <td className="p-3 align-top whitespace-nowrap">
                          {job.lastRun ? (
                            <div className="space-y-1">
                              {renderRunStatusBadge(job.lastRun.status)}
                              <div className="text-[11px] text-muted-foreground tabular-nums">
                                {lastFmt.date} {lastFmt.time} · {formatDuration(job.lastRun.durationMs)}
                              </div>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">No runs yet</span>
                          )}
                        </td>
                        <td className="p-3 align-top whitespace-nowrap">
                          <div className="flex flex-col gap-1 items-start">
                            {job.isRunning ? (
                              <Badge variant="info" className="gap-1">
                                <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                                <span>Running</span>
                              </Badge>
                            ) : job.paused ? (
                              <Badge variant="warning" className="gap-1">
                                <Pause className="size-3" aria-hidden="true" />
                                <span>Paused</span>
                              </Badge>
                            ) : (
                              <Badge variant="success" className="gap-1">
                                <CheckCircle2 className="size-3" aria-hidden="true" />
                                <span>Active</span>
                              </Badge>
                            )}
                            {job.failuresLast24h > 0 && (
                              <Badge variant="destructive" className="text-[10px]">
                                {job.failuresLast24h} failure{job.failuresLast24h === 1 ? "" : "s"} (24h)
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="p-3 align-top whitespace-nowrap text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="soft"
                              size="xs"
                              disabled={job.isRunning || isMutatingThis}
                              onClick={() => runNowMutation.mutate(job.jobKey)}
                            >
                              {isMutatingThis && runNowMutation.isPending ? (
                                <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                              ) : (
                                <Zap className="size-3" aria-hidden="true" />
                              )}
                              <span>Run Now</span>
                            </Button>

                            {isSuperAdmin && (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                disabled={isMutatingThis}
                                onClick={() =>
                                  togglePauseMutation.mutate({
                                    jobKey: job.jobKey,
                                    pause: !job.paused,
                                  })
                                }
                              >
                                {job.paused ? (
                                  <>
                                    <Play className="size-3 text-emerald-600" aria-hidden="true" />
                                    <span>Resume</span>
                                  </>
                                ) : (
                                  <>
                                    <Pause className="size-3 text-amber-600" aria-hidden="true" />
                                    <span>Pause</span>
                                  </>
                                )}
                              </Button>
                            )}

                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() => {
                                setSelectedJobKey(job.jobKey);
                                setStatusFilter("all");
                              }}
                            >
                              <Filter className="size-3" aria-hidden="true" />
                              <span>Runs</span>
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Execution History & Dead-Letter Queue Table */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="pb-4 border-b border-border/60">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div>
              <CardTitle id="execution-history-heading" className="text-base font-semibold">
                Execution History &amp; Dead-Letter Queue
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Persisted job execution audit trail showing attempt counters, redacted summaries, and one-click Dead-Letter retries.
              </CardDescription>
            </div>
            <search className="flex flex-wrap items-center gap-2">
              <Select value={selectedJobKey} onValueChange={setSelectedJobKey}>
                <SelectTrigger className="w-52 h-8 text-xs" aria-label="Filter execution runs by job">
                  <SelectValue placeholder="All Jobs" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Registered Jobs</SelectItem>
                  {jobs.map((j) => (
                    <SelectItem key={j.jobKey} value={j.jobKey}>
                      {j.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40 h-8 text-xs" aria-label="Filter execution runs by status">
                  <SelectValue placeholder="All Statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="succeeded">Succeeded</SelectItem>
                  <SelectItem value="running">Running</SelectItem>
                  <SelectItem value="retrying">Retrying</SelectItem>
                  <SelectItem value="dead_letter">Dead Letter (DLQ)</SelectItem>
                  <SelectItem value="queued">Queued</SelectItem>
                </SelectContent>
              </Select>

              {(selectedJobKey !== "all" || statusFilter !== "all") && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    setSelectedJobKey("all");
                    setStatusFilter("all");
                  }}
                >
                  Clear Filters
                </Button>
              )}
            </search>
          </div>
        </CardHeader>

        <CardContent className="p-4">
          {runsQuery.isLoading ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" aria-hidden="true" />
              Loading execution history...
            </div>
          ) : runs.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              No execution records found for the current filters. Trigger any job with &ldquo;Run Now&rdquo; to inspect live telemetry.
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="execution-history-heading"
              className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border/80">
                    <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold">
                      Job Key &amp; Run ID
                    </th>
                    <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold">
                      Trigger
                    </th>
                    <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold">
                      Status
                    </th>
                    <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold">
                      Attempt
                    </th>
                    <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold">
                      Duration
                    </th>
                    <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold">
                      Started
                    </th>
                    <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold">
                      Summary / Error
                    </th>
                    <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 text-xs">
                  {runs.map((run) => {
                    const started = formatDateTime(run.startedAt);
                    const isRetryingThis = retryingRunId === run.id && retryDlqMutation.isPending;

                    return (
                      <tr key={run.id} className="hover:bg-muted/40 transition-colors">
                        <th scope="row" className="p-3 font-normal align-top whitespace-nowrap">
                          <div className="font-mono font-semibold text-foreground">{run.jobKey}</div>
                          <div className="font-mono text-[11px] text-muted-foreground">{run.id}</div>
                        </th>
                        <td className="p-3 align-top whitespace-nowrap">
                          <Badge
                            variant={
                              run.triggerType === "manual"
                                ? "soft"
                                : run.triggerType === "retry"
                                  ? "warning"
                                  : "outline"
                            }
                            className="capitalize text-[10px]"
                          >
                            {run.triggerType}
                          </Badge>
                        </td>
                        <td className="p-3 align-top whitespace-nowrap">
                          {renderRunStatusBadge(run.status)}
                        </td>
                        <td className="p-3 align-top whitespace-nowrap tabular-nums text-muted-foreground">
                          {run.attempt} / {run.maxAttempts}
                        </td>
                        <td className="p-3 align-top whitespace-nowrap tabular-nums text-foreground">
                          {formatDuration(run.durationMs)}
                        </td>
                        <td className="p-3 align-top whitespace-nowrap">
                          <div className="font-medium text-foreground">{started.date}</div>
                          <div className="text-[11px] text-muted-foreground tabular-nums">{started.time}</div>
                        </td>
                        <td className="p-3 align-top max-w-xs">
                          {run.errorMessage ? (
                            <p className="text-rose-600 dark:text-rose-400 text-[11px] line-clamp-2">
                              {run.errorMessage}
                            </p>
                          ) : run.summaryJson ? (
                            <p className="text-muted-foreground font-mono text-[11px] truncate max-w-[220px]">
                              {JSON.stringify(run.summaryJson)}
                            </p>
                          ) : (
                            <span className="text-muted-foreground">--</span>
                          )}
                        </td>
                        <td className="p-3 align-top whitespace-nowrap text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {run.status === "dead_letter" && (
                              <Button
                                type="button"
                                variant="destructive"
                                size="xs"
                                disabled={isRetryingThis}
                                onClick={() => retryDlqMutation.mutate(run.id)}
                              >
                                {isRetryingThis ? (
                                  <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                                ) : (
                                  <RotateCcw className="size-3" aria-hidden="true" />
                                )}
                                <span>Retry DLQ</span>
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => setInspectedRun(run)}
                            >
                              <Eye className="size-3" aria-hidden="true" />
                              <span>Inspect</span>
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Run Detail Inspection Dialog */}
      <Dialog open={Boolean(inspectedRun)} onOpenChange={(open) => !open && setInspectedRun(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Server className="size-4 text-primary" aria-hidden="true" />
              <span>Execution Run Telemetry</span>
            </DialogTitle>
            <DialogDescription className="text-xs font-mono">
              {inspectedRun?.jobKey} · {inspectedRun?.id}
            </DialogDescription>
          </DialogHeader>

          {inspectedRun && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-2.5 rounded-lg bg-muted/40 border border-border/60">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Status</div>
                  <div className="mt-1">{renderRunStatusBadge(inspectedRun.status)}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-muted/40 border border-border/60">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Trigger</div>
                  <div className="mt-1 font-semibold capitalize">{inspectedRun.triggerType}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-muted/40 border border-border/60">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Attempt</div>
                  <div className="mt-1 font-semibold tabular-nums">
                    {inspectedRun.attempt} / {inspectedRun.maxAttempts}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-muted/40 border border-border/60">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Duration</div>
                  <div className="mt-1 font-semibold tabular-nums">{formatDuration(inspectedRun.durationMs)}</div>
                </div>
              </div>

              {inspectedRun.errorMessage && (
                <Alert variant="ghost-danger" icon={<XCircle className="size-4" aria-hidden="true" />}>
                  <AlertTitle>Sanitized Error Message</AlertTitle>
                  <AlertDescription className="font-mono mt-1 break-all">
                    {inspectedRun.errorMessage}
                  </AlertDescription>
                </Alert>
              )}

              <div>
                <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                  Sanitized Summary Payload
                </div>
                <pre className="p-3 rounded-lg bg-muted/50 border border-border/80 font-mono text-[11px] overflow-x-auto max-h-64 whitespace-pre-wrap break-words">
                  {inspectedRun.summaryJson
                    ? JSON.stringify(inspectedRun.summaryJson, null, 2)
                    : "No summary output recorded."}
                </pre>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setInspectedRun(null)}>
              Close
            </Button>
            {inspectedRun?.status === "dead_letter" && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={retryDlqMutation.isPending}
                onClick={() => retryDlqMutation.mutate(inspectedRun.id)}
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>Retry Dead-Letter Run</span>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
