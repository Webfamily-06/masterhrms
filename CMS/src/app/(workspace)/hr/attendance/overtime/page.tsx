"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RefreshCw,
  Search,
  Timer,
  Plus,
  Loader2,
} from "lucide-react";
import { EmptyState } from "@/components/system-states/empty-state";

export default function HrAttendanceOvertimePage() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // M-P2-13: HR Log Overtime modal state
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logForm, setLogForm] = useState({
    employeeId: "",
    overtimeDate: new Date().toISOString().slice(0, 10),
    hoursRequested: "2",
    overtimeType: "regular",
    reason: "",
  });

  // M-P2-13: Reject Remarks modal state
  const [rejectTarget, setRejectTarget] = useState<any | null>(null);
  const [rejectRemarks, setRejectRemarks] = useState("");

  const { data: requests = [], isLoading, refetch } = useQuery({
    queryKey: ["hr-overtime"],
    queryFn: async () => {
      const res = await api.get("/api/v1/hr/attendance/overtime");
      return (res as any)?.data ?? res;
    },
  });

  const { data: employees = [] } = useQuery({
    queryKey: ["hr-overtime-employees"],
    queryFn: async () => {
      try {
        const res = await api.get("/hr/employees", { params: { limit: 250 } });
        const list = unwrapArray<any>(res);
        if (list.length > 0) return list;
      } catch {
        // Fallback to /employees
      }
      try {
        const res = await api.get("/employees", { params: { limit: 250 } });
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
    enabled: logModalOpen,
    staleTime: 60_000,
  });

  const logOvertimeMutation = useMutation({
    mutationFn: async () => {
      const hours = Number(logForm.hoursRequested);
      if (!logForm.employeeId) throw new Error("Please select an employee.");
      if (!logForm.overtimeDate) throw new Error("Please select an overtime date.");
      if (!Number.isFinite(hours) || hours <= 0) throw new Error("Please enter valid overtime hours.");
      const res = await api.post("/api/overtime", {
        employeeId: logForm.employeeId,
        overtimeDate: logForm.overtimeDate,
        hoursRequested: hours,
        overtimeType: logForm.overtimeType || "regular",
        reason: logForm.reason.trim() || undefined,
      });
      return (res as any)?.data ?? res;
    },
    onSuccess: () => {
      toast.success("Overtime request logged successfully");
      queryClient.invalidateQueries({ queryKey: ["hr-overtime"] });
      setLogModalOpen(false);
      setLogForm({
        employeeId: "",
        overtimeDate: new Date().toISOString().slice(0, 10),
        hoursRequested: "2",
        overtimeType: "regular",
        reason: "",
      });
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Failed to log overtime"),
  });

  const actionMutation = useMutation({
    mutationFn: async ({
      id,
      action,
      reviewRemarks,
    }: {
      id: string;
      action: "approve" | "reject";
      reviewRemarks?: string;
    }) => {
      const res = await api.post(`/api/v1/hr/attendance/overtime/${id}/action`, {
        action,
        reviewRemarks: reviewRemarks || undefined,
      });
      return (res as any)?.data ?? res;
    },
    onSuccess: (_, vars) => {
      toast.success(`Overtime request ${vars.action === "approve" ? "approved" : "rejected"}`);
      setRejectTarget(null);
      setRejectRemarks("");
      queryClient.invalidateQueries({ queryKey: ["hr-overtime"] });
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Failed to process overtime"),
  });

  const pendingCount = requests.filter((r: any) => r.status === "pending").length;
  const approvedCount = requests.filter((r: any) => r.status === "approved").length;
  const totalHours = requests
    .filter((r: any) => r.status === "approved")
    .reduce((acc: number, r: any) => acc + Number(r.hoursRequested || 0), 0);

  const filtered = requests.filter((r: any) => {
    if (statusFilter !== "all" && r.status !== statusFilter) return false;
    if (searchTerm) {
      const name = `${r.employee?.firstName || ""} ${r.employee?.lastName || ""}`.toLowerCase();
      const code = (r.employee?.employeeCode || "").toLowerCase();
      const s = searchTerm.toLowerCase();
      if (!name.includes(s) && !code.includes(s)) return false;
    }
    return true;
  });

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Overtime Approvals"
        description="Verify employee overtime requests and generate verified source records for future payroll."
      >
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => setLogModalOpen(true)}>
            <Plus className="w-4 h-4 mr-1.5" />
            Log Overtime
          </Button>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
            <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard label="Total Requests" value={requests.length} icon={<Timer className="w-5 h-5 text-blue-500" />} />
        <StatCard
          label="Pending Approval"
          value={pendingCount}
          icon={<AlertCircle className="w-5 h-5 text-amber-500" />}
          className="border-amber-200 bg-amber-50/20"
        />
        <StatCard
          label="Approved Requests"
          value={approvedCount}
          icon={<CheckCircle2 className="w-5 h-5 text-emerald-500" />}
          className="border-emerald-200 bg-emerald-50/20"
        />
        <StatCard
          label="Approved OT Hours"
          value={`${totalHours} hrs`}
          icon={<Clock className="w-5 h-5 text-purple-500" />}
        />
      </div>

      <Card>
        <CardHeader className="pb-3 border-b">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <CardTitle className="text-base font-semibold">Overtime Requests Queue</CardTitle>
            <div className="flex items-center gap-3 flex-wrap">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                <Input
                  placeholder="Search employee..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 h-9 w-48 text-sm"
                />
              </div>
              <div className="flex items-center gap-1 bg-muted p-1 rounded-lg text-xs font-medium">
                {["all", "pending", "approved", "rejected"].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 rounded transition-colors ${
                      statusFilter === st ? "bg-background shadow font-semibold" : "text-muted-foreground"
                    }`}
                  >
                    {st === "all" ? "All" : st.charAt(0).toUpperCase() + st.slice(1)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs font-medium text-muted-foreground border-b">
                <tr>
                  <th className="py-3 px-4 text-left">Employee</th>
                  <th className="py-3 px-4 text-left">Overtime Date</th>
                  <th className="py-3 px-4 text-left">Hours</th>
                  <th className="py-3 px-4 text-left">Type</th>
                  <th className="py-3 px-4 text-left">Reason</th>
                  <th className="py-3 px-4 text-left">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-muted-foreground">
                      <EmptyState
                        compact
                        title="No overtime requests found"
                        description=""
                        className="my-0 border-0 rounded-none bg-transparent"
                      />
                    </td>
                  </tr>
                ) : (
                  filtered.map((r: any) => (
                    <tr key={r.id} className="hover:bg-muted/30">
                      <td className="py-3 px-4">
                        <div className="font-medium">
                          {r.employee?.firstName} {r.employee?.lastName}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {r.employee?.employeeCode} • {r.employee?.department?.name || "General"}
                        </div>
                      </td>
                      <td className="py-3 px-4 tabular-nums text-xs whitespace-nowrap">
                        {new Date(r.overtimeDate).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 tabular-nums font-semibold">{r.hoursRequested} hrs</td>
                      <td className="py-3 px-4">
                        <Badge variant="outline" className="capitalize">
                          {r.overtimeType || "Regular"}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-xs text-muted-foreground max-w-xs truncate" title={r.reason}>
                        {r.reason || "—"}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <Badge
                          variant={
                            r.status === "approved"
                              ? "default"
                              : r.status === "rejected"
                              ? "destructive"
                              : "secondary"
                          }
                          className="capitalize text-xs"
                        >
                          {r.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {r.status === "pending" ? (
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700"
                              disabled={actionMutation.isPending}
                              onClick={() => actionMutation.mutate({ id: r.id, action: "approve" })}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs text-rose-600 border-rose-200 hover:bg-rose-50"
                              disabled={actionMutation.isPending}
                              onClick={() => {
                                setRejectTarget(r);
                                setRejectRemarks("");
                              }}
                            >
                              Reject
                            </Button>
                          </div>
                        ) : (
                          <div className="flex flex-col items-end gap-0.5">
                            <span className="text-xs text-muted-foreground">
                              {r.reviewedAt ? new Date(r.reviewedAt).toLocaleDateString() : "Processed"}
                            </span>
                            {r.reviewRemarks && (
                              <span
                                className="text-[11px] text-muted-foreground max-w-[180px] truncate"
                                title={r.reviewRemarks}
                              >
                                &ldquo;{r.reviewRemarks}&rdquo;
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* M-P2-13: HR Log Overtime Modal */}
      <Dialog open={logModalOpen} onOpenChange={setLogModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-primary" />
              Log Overtime Request
            </DialogTitle>
            <DialogDescription>
              Submit an overtime entry on behalf of an employee for approval and payroll tracking.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Employee *</Label>
              <Select
                value={logForm.employeeId}
                onValueChange={(val) => setLogForm((prev) => ({ ...prev, employeeId: val }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select employee..." />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {employees.map((emp: any) => (
                    <SelectItem key={emp.id} value={emp.id}>
                      {emp.firstName} {emp.lastName}
                      {emp.employeeCode ? ` (${emp.employeeCode})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Overtime Date *</Label>
                <Input
                  type="date"
                  value={logForm.overtimeDate}
                  onChange={(e) => setLogForm((prev) => ({ ...prev, overtimeDate: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Hours *</Label>
                <Input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="24"
                  value={logForm.hoursRequested}
                  onChange={(e) => setLogForm((prev) => ({ ...prev, hoursRequested: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Overtime Type</Label>
              <Select
                value={logForm.overtimeType}
                onValueChange={(val) => setLogForm((prev) => ({ ...prev, overtimeType: val }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="regular">Regular Weekday</SelectItem>
                  <SelectItem value="weekend">Weekend</SelectItem>
                  <SelectItem value="holiday">Public Holiday</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Reason / Work Description</Label>
              <Textarea
                rows={3}
                placeholder="e.g. Production deployment window support..."
                value={logForm.reason}
                onChange={(e) => setLogForm((prev) => ({ ...prev, reason: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLogModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => logOvertimeMutation.mutate()}
              disabled={
                logOvertimeMutation.isPending ||
                !logForm.employeeId ||
                !logForm.overtimeDate ||
                Number(logForm.hoursRequested) <= 0
              }
            >
              {logOvertimeMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Saving...
                </>
              ) : (
                "Submit Overtime"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* M-P2-13: Reject Remarks Dialog */}
      <Dialog open={!!rejectTarget} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-600">
              <XCircle className="w-4 h-4" />
              Reject Overtime Request
            </DialogTitle>
            <DialogDescription>
              {rejectTarget
                ? `${rejectTarget.employee?.firstName || ""} ${rejectTarget.employee?.lastName || ""} • ${rejectTarget.hoursRequested} hrs on ${new Date(rejectTarget.overtimeDate).toLocaleDateString()}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label>Rejection Remarks</Label>
            <Textarea
              rows={3}
              placeholder="Explain why this overtime request is being rejected (stored in review audit trail)..."
              value={rejectRemarks}
              onChange={(e) => setRejectRemarks(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRejectTarget(null)}
              disabled={actionMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={actionMutation.isPending}
              onClick={() =>
                rejectTarget &&
                actionMutation.mutate({
                  id: rejectTarget.id,
                  action: "reject",
                  reviewRemarks: rejectRemarks.trim(),
                })
              }
            >
              {actionMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Rejecting...
                </>
              ) : (
                "Confirm Rejection"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
