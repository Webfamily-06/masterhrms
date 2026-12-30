'use client';
import { DatePickerInput } from "@/components/ui/date-picker-input";
import {  createFileRoute  } from "@/src/lib/router-compat";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TimeSelect12h } from "@/components/ui/time-select-12h";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import {
  Clock,
  Home,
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



export default function MeAttendanceRequestsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("overtime");
  const [modalOpen, setModalOpen] = useState(false);
  const [requestType, setRequestType] = useState<"OVERTIME" | "WFH">("OVERTIME");

  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    fromDate: new Date().toISOString().slice(0, 10),
    toDate: new Date().toISOString().slice(0, 10),
    startTime: "18:30",
    endTime: "20:30",
    hours: 2,
    reason: "",
  });

  const computeOtHours = (startHm: string, endHm: string): number | null => {
    const m1 = /^(\d{1,2}):(\d{2})$/.exec(startHm.trim());
    const m2 = /^(\d{1,2}):(\d{2})$/.exec(endHm.trim());
    if (!m1 || !m2) return null;
    const s = Number(m1[1]) * 60 + Number(m1[2]);
    const e = Number(m2[1]) * 60 + Number(m2[2]);
    if (e <= s) return null;
    return Math.round(((e - s) / 60) * 100) / 100;
  };
  const autoOtHours = computeOtHours(form.startTime, form.endTime);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["me-attendance-requests"],
    queryFn: async () => {
      const res = await api.get("/api/v1/me/attendance/requests");
      return (res as any)?.data ?? res;
    },
  });

  const overtime = data?.overtime || [];
  const wfh = data?.wfh || [];

  const createMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await api.post("/api/v1/me/attendance/requests", payload);
      return (res as any)?.data ?? res;
    },
    onSuccess: () => {
      toast.success("Request submitted for approval");
      queryClient.invalidateQueries({ queryKey: ["me-attendance-requests"] });
      setModalOpen(false);
      setForm({
        date: new Date().toISOString().slice(0, 10),
        fromDate: new Date().toISOString().slice(0, 10),
        toDate: new Date().toISOString().slice(0, 10),
        startTime: "18:30",
        endTime: "20:30",
        hours: 2,
        reason: "",
      });
    },
    onError: (err: any) => toast.error((err?.response?.data?.error || err?.message) || "Failed to submit request"),
  });

  const openModal = (type: "OVERTIME" | "WFH") => {
    setRequestType(type);
    setModalOpen(true);
  };

  const handleSubmit = () => {
    if (form.reason.trim().length < 3) {
      toast.error("Please enter at least 3 characters explaining your request.");
      return;
    }
    if (requestType === "OVERTIME" && autoOtHours === null) {
      toast.error("Overtime end time must be later than start time.");
      return;
    }
    createMutation.mutate({
      type: requestType,
      date: form.date,
      fromDate: form.fromDate,
      toDate: form.toDate,
      startTime: requestType === "OVERTIME" ? form.startTime : undefined,
      endTime: requestType === "OVERTIME" ? form.endTime : undefined,
      hours: requestType === "OVERTIME" ? (autoOtHours ?? form.hours) : form.hours,
      reason: form.reason.trim(),
    });
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Attendance Requests"
        description="Submit and track your Overtime and Work From Home (WFH) requests."
      >
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => openModal(activeTab === "overtime" ? "OVERTIME" : "WFH")}>
            <Plus className="w-4 h-4 mr-2" />
            New {activeTab === "overtime" ? "Overtime" : "WFH"} Request
          </Button>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
            <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard label="Overtime Requests" value={overtime.length} icon={<Clock className="w-5 h-5 text-blue-500" />} />
        <StatCard label="WFH Requests" value={wfh.length} icon={<Home className="w-5 h-5 text-emerald-500" />} />
        <StatCard
          label="Pending Review"
          value={
            overtime.filter((o: any) => o.status === "pending").length +
            wfh.filter((w: any) => w.status === "pending").length
          }
          icon={<AlertCircle className="w-5 h-5 text-amber-500" />}
          className="border-amber-200 bg-amber-50/20"
        />
        <StatCard
          label="Approved"
          value={
            overtime.filter((o: any) => o.status === "approved").length +
            wfh.filter((w: any) => w.status === "approved").length
          }
          icon={<CheckCircle2 className="w-5 h-5 text-purple-500" />}
        />
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList>
          <TabsTrigger value="overtime">Overtime Requests</TabsTrigger>
          <TabsTrigger value="wfh">Work From Home (WFH)</TabsTrigger>
        </TabsList>

        <TabsContent value="overtime">
          <Card>
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-base font-semibold">My Overtime Applications</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-xs font-medium text-muted-foreground border-b">
                    <tr>
                      <th className="py-3 px-4 text-left">Overtime Date</th>
                      <th className="py-3 px-4 text-left">Hours Claimed</th>
                      <th className="py-3 px-4 text-left">Reason</th>
                      <th className="py-3 px-4 text-left">Status</th>
                      <th className="py-3 px-4 text-left">Reviewed By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {overtime.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-12 text-center text-muted-foreground"><EmptyState compact title="No overtime requests submitted" description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      overtime.map((o: any) => (
                        <tr key={o.id} className="hover:bg-muted/30">
                          <td className="py-3 px-4 tabular-nums text-xs font-semibold">
                            {new Date(o.overtimeDate).toLocaleDateString()}
                          </td>
                          <td className="py-3 px-4 tabular-nums font-semibold">
                            {o.hoursRequested} hrs
                          </td>
                          <td className="py-3 px-4 text-xs text-muted-foreground max-w-sm truncate">
                            {o.reason || "—"}
                          </td>
                          <td className="py-3 px-4">
                            <Badge
                              variant={
                                o.status === "approved"
                                  ? "default"
                                  : o.status === "rejected"
                                  ? "destructive"
                                  : "secondary"
                              }
                              className="capitalize text-xs"
                            >
                              {o.status}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-xs text-muted-foreground">
                            {o.reviewedAt ? new Date(o.reviewedAt).toLocaleDateString() : "Pending"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="wfh">
          <Card>
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-base font-semibold">My WFH Applications</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-xs font-medium text-muted-foreground border-b">
                    <tr>
                      <th className="py-3 px-4 text-left">Dates</th>
                      <th className="py-3 px-4 text-left">Reason</th>
                      <th className="py-3 px-4 text-left">Status</th>
                      <th className="py-3 px-4 text-left">Submitted Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {wfh.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-12 text-center text-muted-foreground"><EmptyState compact title="No WFH requests submitted" description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      wfh.map((w: any) => (
                        <tr key={w.id} className="hover:bg-muted/30">
                          <td className="py-3 px-4 tabular-nums text-xs font-semibold">
                            {new Date(w.fromDate).toLocaleDateString()} to {new Date(w.toDate).toLocaleDateString()}
                          </td>
                          <td className="py-3 px-4 text-xs text-muted-foreground max-w-sm truncate">
                            {w.reason || "—"}
                          </td>
                          <td className="py-3 px-4">
                            <Badge
                              variant={
                                w.status === "approved"
                                  ? "default"
                                  : w.status === "rejected"
                                  ? "destructive"
                                  : "secondary"
                              }
                              className="capitalize text-xs"
                            >
                              {w.status}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 tabular-nums text-xs text-muted-foreground">
                            {new Date(w.createdAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Modal: New Request */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {requestType === "OVERTIME" ? "Request Overtime" : "Request Work From Home (WFH)"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {requestType === "OVERTIME" ? (
              <>
                <div>
                  <label className="text-xs font-semibold">Overtime Date</label>
                  <DatePickerInput
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">Start Time</label>
                    <TimeSelect12h
                      value={form.startTime}
                      onChange={(val) => setForm({ ...form, startTime: val })}
                      aria-label="Overtime start time"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">End Time</label>
                    <TimeSelect12h
                      value={form.endTime}
                      onChange={(val) => setForm({ ...form, endTime: val })}
                      aria-label="Overtime end time"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs">
                  <span className="font-medium text-muted-foreground">Total Overtime</span>
                  <Badge variant={autoOtHours !== null ? "default" : "destructive"} className="tabular-nums">
                    {autoOtHours !== null ? `${autoOtHours} hrs` : "Invalid time window"}
                  </Badge>
                </div>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold">From Date</label>
                  <DatePickerInput
                    value={form.fromDate}
                    onChange={(e) => setForm({ ...form, fromDate: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold">To Date</label>
                  <DatePickerInput
                    value={form.toDate}
                    onChange={(e) => setForm({ ...form, toDate: e.target.value })}
                  />
                </div>
              </div>
            )}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold">Reason</label>
                <span className="text-xs text-muted-foreground tabular-nums">{form.reason.length}/200</span>
              </div>
              <Input
                maxLength={200}
                placeholder="State project requirement or personal need"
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
              onClick={handleSubmit}
              disabled={!form.reason || createMutation.isPending}
            >
              Submit Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
