'use client';
import { DatePickerInput } from "@/components/ui/date-picker-input";
import {  createFileRoute  } from "@/src/lib/router-compat";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { TimeSelect12h } from "@/components/ui/time-select-12h";
import { toast } from "sonner";
import {
  Clock,
  Plus,
  RefreshCw,
  FileCheck2,
  CheckCircle2,
  XCircle,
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



function buildWallClockIso(dateYmd: string, timeHm: string, timeZone: string): string {
  const [y, m, d] = String(dateYmd || "").slice(0, 10).split("-").map(Number);
  const [hh, mm] = String(timeHm || "09:30").split(":").map(Number);
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) {
    return new Date().toISOString();
  }
  try {
    const guessUtcMs = Date.UTC(y, m - 1, d, hh, mm, 0, 0);
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(new Date(guessUtcMs));
    const num = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
    const wallHour = num("hour") === 24 ? 0 : num("hour");
    const tzWallAsUtcMs = Date.UTC(num("year"), num("month") - 1, num("day"), wallHour, num("minute"), num("second"));
    return new Date(guessUtcMs - (tzWallAsUtcMs - guessUtcMs)).toISOString();
  } catch {
    return new Date(y, m - 1, d, hh, mm, 0, 0).toISOString();
  }
}

function formatWallClockTime(val?: string | Date | null, timeZone: string = "Asia/Kolkata"): string {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(d);
  } catch {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
}

export default function MeAttendanceRegularizationsPage() {
  const queryClient = useQueryClient();
  const { system } = useWorkspaceSettings();
  const workspaceTz = system?.defaultTimezone || "Asia/Kolkata";
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    regularizationType: "missed_check_in" as "missed_check_in" | "missed_check_out" | "missed_both" | "time_correction",
    attendanceDate: new Date().toISOString().slice(0, 10),
    proposedIn: "09:30",
    proposedOut: "18:30",
    reason: "",
  });

  const withdrawMutation = useMutation({
    mutationFn: async (id: string) =>
      api.post(`/api/v1/me/attendance/regularizations/${encodeURIComponent(id)}/withdraw`, {}),
    onSuccess: () => {
      toast.success("Regularization request withdrawn");
      queryClient.invalidateQueries({ queryKey: ["me-regularizations"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Unable to withdraw request"),
  });

  const { data: regularizations = [], isLoading, refetch } = useQuery({
    queryKey: ["me-regularizations"],
    queryFn: async () => {
      const res = await api.get("/api/v1/me/attendance/regularizations");
      return (res as any)?.data ?? res;
    },
  });

  const createMutation = useMutation({
    mutationFn: async (payload: any) => {
      const proposedInIso =
        payload.regularizationType === "missed_check_out"
          ? undefined
          : buildWallClockIso(payload.attendanceDate, payload.proposedIn, workspaceTz);
      const proposedOutIso =
        payload.regularizationType === "missed_check_in"
          ? undefined
          : buildWallClockIso(payload.attendanceDate, payload.proposedOut, workspaceTz);
      const taggedReason = `[${String(payload.regularizationType || "time_correction").replace(/_/g, " ").toUpperCase()}] ${String(payload.reason || "").trim()}`;

      const res = await api.post("/api/v1/me/attendance/regularizations", {
        attendanceDate: payload.attendanceDate,
        proposedIn: proposedInIso,
        proposedOut: proposedOutIso,
        reason: taggedReason.slice(0, 290),
      });
      return (res as any)?.data ?? res;
    },
    onSuccess: () => {
      toast.success("Regularization request submitted for manager review");
      queryClient.invalidateQueries({ queryKey: ["me-regularizations"] });
      setModalOpen(false);
      setForm({
        regularizationType: "missed_check_in",
        attendanceDate: new Date().toISOString().slice(0, 10),
        proposedIn: "09:30",
        proposedOut: "18:30",
        reason: "",
      });
    },
    onError: (err: any) => {
      if ((err?.status === 423 || err?.response?.status === 423)) {
        toast.error("Cannot regularize: This attendance month is locked for payroll.");
      } else {
        toast.error((err?.response?.data?.error || err?.message) || "Failed to submit regularization");
      }
    },
  });

  const pendingCount = regularizations.filter((r: any) => r.status === "PENDING").length;
  const approvedCount = regularizations.filter((r: any) => r.status === "APPROVED").length;
  const rejectedCount = regularizations.filter((r: any) => r.status === "REJECTED").length;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="My Regularization Requests"
        description="Submit punch adjustment requests for missed biometric scans or outdoor duties."
      >
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="w-4 h-4 mr-2" />
            Request Regularization
          </Button>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
            <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard label="Total Requests" value={regularizations.length} icon={<FileCheck2 className="w-5 h-5 text-blue-500" />} />
        <StatCard label="Pending Signoff" value={pendingCount} icon={<AlertCircle className="w-5 h-5 text-amber-500" />} className="border-amber-200 bg-amber-50/20" />
        <StatCard label="Approved" value={approvedCount} icon={<CheckCircle2 className="w-5 h-5 text-emerald-500" />} className="border-emerald-200 bg-emerald-50/20" />
        <StatCard label="Rejected" value={rejectedCount} icon={<XCircle className="w-5 h-5 text-rose-500" />} className="border-rose-200 bg-rose-50/20" />
      </div>

      <Card>
        <CardHeader className="pb-3 border-b">
          <CardTitle className="text-base font-semibold">Regularization History</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs font-medium text-muted-foreground border-b">
                <tr>
                  <th className="py-3 px-4 text-left">Attendance Date</th>
                  <th className="py-3 px-4 text-left">Proposed In / Out</th>
                  <th className="py-3 px-4 text-left">Reason</th>
                  <th className="py-3 px-4 text-left">Status</th>
                  <th className="py-3 px-4 text-left">Reviewer Notes</th>
                  <th className="py-3 px-4 text-left">Submitted On</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {regularizations.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-muted-foreground"><EmptyState compact title="No regularization requests submitted" description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                  </tr>
                ) : (
                  regularizations.map((r: any) => (
                    <tr key={r.id} className="hover:bg-muted/30">
                      <td className="py-3 px-4 tabular-nums text-xs font-semibold whitespace-nowrap">
                        {new Date(r.attendanceDate).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-xs whitespace-nowrap">
                        <div>In: {formatWallClockTime(r.proposedIn, workspaceTz)}</div>
                        <div>Out: {formatWallClockTime(r.proposedOut, workspaceTz)}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-muted-foreground max-w-xs truncate" title={r.reason}>
                        {r.reason}
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          variant={
                            r.status === "APPROVED"
                              ? "default"
                              : r.status === "REJECTED"
                              ? "destructive"
                              : "secondary"
                          }
                          className="capitalize text-xs"
                        >
                          {r.status.toLowerCase()}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-xs text-muted-foreground">
                        {r.reviewComments || "—"}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-xs text-muted-foreground whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span>{new Date(r.createdAt).toLocaleDateString()}</span>
                          {r.status === "PENDING" && (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={withdrawMutation.isPending}
                              onClick={() => withdrawMutation.mutate(r.id)}
                              className="h-7 px-2 text-xs text-destructive"
                            >
                              Withdraw
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Modal: Request Regularization */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Request Attendance Regularization</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: "missed_check_in", label: "Missed Check-In" },
                  { id: "missed_check_out", label: "Missed Check-Out" },
                  { id: "missed_both", label: "Missed Both" },
                  { id: "time_correction", label: "Time Correction" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setForm({ ...form, regularizationType: opt.id })}
                  className={`min-h-11 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                    form.regularizationType === opt.id
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background text-foreground hover:border-primary/40"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div>
              <label className="text-xs font-semibold">Attendance Date</label>
              <DatePickerInput
                value={form.attendanceDate}
                onChange={(e) => setForm({ ...form, attendanceDate: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {form.regularizationType !== "missed_check_out" && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Proposed Check-In</label>
                  <TimeSelect12h
                    value={form.proposedIn}
                    onChange={(val) => setForm({ ...form, proposedIn: val })}
                    aria-label="Proposed check-in time"
                  />
                </div>
              )}
              {form.regularizationType !== "missed_check_in" && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Proposed Check-Out</label>
                  <TimeSelect12h
                    value={form.proposedOut}
                    onChange={(val) => setForm({ ...form, proposedOut: val })}
                    aria-label="Proposed check-out time"
                  />
                </div>
              )}
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold">Reason for Regularization</label>
                <span className="text-xs text-muted-foreground tabular-nums">{form.reason.length}/200</span>
              </div>
              <Input
                maxLength={200}
                placeholder="e.g. Biometric device offline upon arrival"
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => createMutation.mutate(form)}
              disabled={!form.attendanceDate || !form.reason || createMutation.isPending}
            >
              Submit Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
