'use client';
import { MeQueryErrorBanner } from "../../_shared/use-me-hub-tab";
import { DatePickerInput } from "@/components/ui/date-picker-input";
import {  createFileRoute  } from "@/src/lib/router-compat";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LiveDataTransition, TableSkeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { ExcelIcon } from "@/components/ui/document-export-icons";
import {
  Clock,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/system-states/empty-state";



export default function MeAttendanceTimesheetPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    hours: 8,
    projectId: "__none__",
    description: "",
  });

  const { data: projectOptions = [] } = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ["me-timesheet-projects"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/api/projects/workspace");
        const body = res?.data || res || {};
        const merged = [
          ...(Array.isArray(body.favorites) ? body.favorites : []),
          ...(Array.isArray(body.allProjects) ? body.allProjects : []),
          ...(Array.isArray(body.companyStuff) ? body.companyStuff : []),
        ];
        if (merged.length > 0) {
          const seen = new Map<string, { id: string; name: string }>();
          for (const p of merged) {
            if (p?.id && !seen.has(p.id)) seen.set(String(p.id), { id: String(p.id), name: String(p.name || "Project") });
          }
          return Array.from(seen.values());
        }
      } catch {
        // Fallback to /api/projects when workspace directory isn't accessible
      }
      const res: any = await api.get("/api/projects");
      const list = Array.isArray(res)
        ? res
        : res?.projects || res?.data?.projects || (Array.isArray(res?.data) ? res.data : []);
      return list.map((p: any) => ({ id: String(p.id), name: String(p.name || "Project") }));
    },
  });

  const projectNameById = useMemo(
    () => new Map(projectOptions.map((p) => [p.id, p.name])),
    [projectOptions]
  );

  const { data: rawTimesheets = [], isLoading, isError: isTsErr, refetch } = useQuery({
    queryKey: ["me-timesheets"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/attendance/timesheets");
      const inner = res?.data ?? res;
      if (Array.isArray(inner)) return inner;
      if (Array.isArray(inner?.timesheets)) return inner.timesheets;
      if (Array.isArray(inner?.items)) return inner.items;
      return unwrapArray(res);
    },
  });
  const timesheets = Array.isArray(rawTimesheets) ? rawTimesheets : [];

  const createMutation = useMutation({
    mutationFn: async (payload: typeof form) => {
      const res = await api.post("/api/v1/me/attendance/timesheets", {
        date: payload.date,
        hours: payload.hours,
        description: payload.description,
        projectId: payload.projectId && payload.projectId !== "__none__" ? payload.projectId : null,
      });
      return (res as any)?.data ?? res;
    },
    onSuccess: () => {
      toast.success("Timesheet entry logged successfully");
      queryClient.invalidateQueries({ queryKey: ["me-timesheets"] });
      setModalOpen(false);
      setForm({
        date: new Date().toISOString().slice(0, 10),
        hours: 8,
        projectId: "__none__",
        description: "",
      });
    },
    onError: (err: any) => toast.error((err?.response?.data?.error || err?.message) || "Failed to log timesheet"),
  });

  const approvedCount = timesheets.filter((t: any) => String(t.status || "").toLowerCase() === "approved").length;
  const pendingCount = timesheets.filter((t: any) => String(t.status || "").toLowerCase() === "pending").length;
  const totalHours = timesheets.reduce((acc: number, t: any) => acc + Number(t.hours || t.hoursWorked || 0), 0);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {isTsErr && <MeQueryErrorBanner message="Unable to load timesheet entries." onRetry={() => void refetch()} />}
      <PageHeader
        title="My Timesheet"
        description="Submit your daily worked hours, task descriptions, and project work for manager signoff."
      >
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="w-4 h-4 mr-2" />
            Log Hours
          </Button>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
            <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard label="Total Logged" value={timesheets.length} icon={<ExcelIcon className="size-5" />} />
        <StatCard label="Approved Entries" value={approvedCount} icon={<CheckCircle2 className="w-5 h-5 text-emerald-500" />} className="border-emerald-200 bg-emerald-50/20" />
        <StatCard label="Pending Review" value={pendingCount} icon={<AlertCircle className="w-5 h-5 text-amber-500" />} className="border-amber-200 bg-amber-50/20" />
        <StatCard label="Cumulative Hours" value={`${totalHours} hrs`} icon={<Clock className="w-5 h-5 text-purple-500" />} />
      </div>

      <Card>
        <CardHeader className="pb-3 border-b">
          <CardTitle className="text-base font-semibold">Logged Timesheet Entries</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <LiveDataTransition
            isLoading={isLoading}
            skeleton={<TableSkeleton rows={5} cols={6} className="border-0 rounded-none" />}
          >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs font-medium text-muted-foreground border-b">
                <tr>
                  <th className="py-3 px-4 text-left">Date</th>
                  <th className="py-3 px-4 text-left">Project</th>
                  <th className="py-3 px-4 text-left">Hours</th>
                  <th className="py-3 px-4 text-left">Description</th>
                  <th className="py-3 px-4 text-left">Status</th>
                  <th className="py-3 px-4 text-left">Reviewed By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {timesheets.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-muted-foreground">
                      <EmptyState
                        compact
                        appearance="filled"
                        accent="primary"
                        backdrop="floor"
                        illustration="hours-logged"
                        title="No timesheets logged yet"
                        description="Click Log Hours to record your daily project work."
                        className="my-0 border-0 rounded-none bg-transparent"
                      />
                    </td>
                  </tr>
                ) : (
                  timesheets.map((t: any) => {
                    const projectLabel =
                      t.project?.name ||
                      (t.projectId ? projectNameById.get(String(t.projectId)) : null) ||
                      "General";
                    return (
                      <tr key={t.id} className="hover:bg-muted/30">
                        <td className="py-3 px-4 tabular-nums text-xs whitespace-nowrap">
                          {new Date(t.date).toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-foreground">
                          <Badge variant="soft" className="text-[10px]">
                            {projectLabel}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 tabular-nums font-semibold">
                          {t.hours} hrs
                        </td>
                        <td className="py-3 px-4 text-xs text-muted-foreground max-w-sm truncate" title={t.description}>
                          {t.description || "—"}
                        </td>
                        <td className="py-3 px-4">
                          <Badge
                            variant={
                              t.status === "approved"
                                ? "success"
                                : t.status === "rejected"
                                  ? "destructive"
                                  : "warning"
                            }
                            className="capitalize text-xs"
                          >
                            {t.status}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-xs text-muted-foreground">
                          {t.reviewedAt ? new Date(t.reviewedAt).toLocaleDateString() : "Pending"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          </LiveDataTransition>
        </CardContent>
      </Card>

      {/* Modal: Log Timesheet */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Log Daily Timesheet</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Date</label>
                <DatePickerInput
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Hours Worked</label>
                <Input
                  type="number"
                  step="0.5"
                  value={form.hours}
                  onChange={(e) => setForm({ ...form, hours: Number(e.target.value) })}
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Project (Optional)</label>
              <Select
                value={form.projectId}
                onValueChange={(val) => setForm({ ...form, projectId: val })}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="General Work (No Project)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">General Work (No Project)</SelectItem>
                  {projectOptions.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-semibold">Task Description</label>
              <Input
                placeholder="What did you work on today?"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => createMutation.mutate(form)}
              disabled={!form.date || !form.hours || createMutation.isPending}
            >
              Submit Timesheet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
