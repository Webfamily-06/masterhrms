'use client';

import { useState, useEffect, useMemo } from "react";
import { Link, Route } from "@/src/lib/router-compat";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCurrentProfile } from "@/lib/session";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { AlertTriangle, Download, RefreshCw, ShieldCheck, CheckSquare } from "lucide-react";

type HubTab = "approvals" | "attendance" | "team" | "shifts" | "history";
type RejectTargetType =
  | "leave"
  | "regularization"
  | "changeRequest"
  | "shiftSwap"
  | "wfh"
  | "overtime"
  | "expense"
  | "bulk";

function safeDateStr(val: unknown): string {
  if (!val) return "—";
  const d = new Date(String(val));
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

function safeTimeStr(val: unknown): string {
  if (!val) return "—";
  const d = new Date(String(val));
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function ManagerHubPage() {
  const qc = useQueryClient();
  useCurrentProfile();
  const search = Route.useSearch();

  const initialTab: HubTab =
    search?.tab && ["approvals", "attendance", "team", "shifts", "history"].includes(search.tab)
      ? (search.tab as HubTab)
      : "approvals";

  const [activeTab, setActiveTab] = useState<HubTab>(initialTab);
  const [searchTeam, setSearchTeam] = useState("");
  const [exportingCsv, setExportingCsv] = useState(false);

  // Bulk selection state across leaves, regularizations, and profile change requests
  const [selectedBulkKeys, setSelectedBulkKeys] = useState<string[]>([]);

  useEffect(() => {
    if (
      search?.tab &&
      ["approvals", "attendance", "team", "shifts", "history"].includes(search.tab)
    ) {
      setActiveTab(search.tab as HubTab);
    }
  }, [search?.tab]);

  // Rejection dialog state
  const [rejectDialog, setRejectDialog] = useState<{
    open: boolean;
    type: RejectTargetType | null;
    id: string | null;
    title: string;
  }>({
    open: false,
    type: null,
    id: null,
    title: "",
  });
  const [rejectReason, setRejectReason] = useState("");

  // 1. Dashboard KPI summary
  const dashboardQ = useQuery({
    queryKey: ["my-team-dashboard"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/team/dashboard");
      return res?.data || null;
    },
  });

  // 2. Direct reports roster
  const teamQ = useQuery({
    queryKey: ["my-team-members"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/team", { params: { status: "all" } });
      return Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
    },
  });

  // 3. Unified pending approvals & decision history
  const approvalsQ = useQuery({
    queryKey: ["my-team-approvals"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/team/approvals");
      const data = res?.data || res || {};
      return {
        leaves: Array.isArray(data.leaves) ? data.leaves : [],
        regularizations: Array.isArray(data.regularizations) ? data.regularizations : [],
        changeRequests: Array.isArray(data.changeRequests) ? data.changeRequests : [],
        shiftSwaps: Array.isArray(data.shiftSwaps) ? data.shiftSwaps : [],
        wfhRequests: Array.isArray(data.wfhRequests) ? data.wfhRequests : [],
        overtimeRequests: Array.isArray(data.overtimeRequests) ? data.overtimeRequests : [],
        expenseClaims: Array.isArray(data.expenseClaims) ? data.expenseClaims : [],
        encashmentCompOff: Array.isArray(data.encashmentCompOff) ? data.encashmentCompOff : [],
        history: Array.isArray(data.history) ? data.history : [],
      };
    },
  });

  // 4. Direct-report attendance log
  const attendanceQ = useQuery({
    queryKey: ["my-team-attendance"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/team/attendance");
      return Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
    },
  });

  // 5. Direct-report shifts & swaps
  const shiftsQ = useQuery({
    queryKey: ["my-team-shifts"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/team/shifts");
      const data = res?.data || res || {};
      return {
        rosters: Array.isArray(data.rosters) ? data.rosters : [],
        swaps: Array.isArray(data.swaps) ? data.swaps : [],
      };
    },
  });

  const teamMembers: any[] = teamQ.data || [];
  const leaves: any[] = approvalsQ.data?.leaves || [];
  const regularizations: any[] = approvalsQ.data?.regularizations || [];
  const changeRequests: any[] = approvalsQ.data?.changeRequests || [];
  const shiftSwaps: any[] = approvalsQ.data?.shiftSwaps || [];
  const wfhRequests: any[] = approvalsQ.data?.wfhRequests || [];
  const overtimeRequests: any[] = approvalsQ.data?.overtimeRequests || [];
  const expenseClaims: any[] = approvalsQ.data?.expenseClaims || [];
  const encashmentCompOff: any[] = approvalsQ.data?.encashmentCompOff || [];
  const decisionHistory: any[] = approvalsQ.data?.history || [];
  const attendanceRows: any[] = attendanceQ.data || [];
  const shiftRosters: any[] = shiftsQ.data?.rosters || [];
  const teamSwaps: any[] = shiftsQ.data?.swaps || [];

  const totalPendingCount =
    leaves.length +
    regularizations.length +
    changeRequests.length +
    shiftSwaps.length +
    wfhRequests.length +
    overtimeRequests.length +
    expenseClaims.length +
    encashmentCompOff.length;

  const hasAnyError =
    dashboardQ.isError ||
    teamQ.isError ||
    approvalsQ.isError ||
    attendanceQ.isError ||
    shiftsQ.isError;

  const refetchAll = () => {
    dashboardQ.refetch();
    teamQ.refetch();
    approvalsQ.refetch();
    attendanceQ.refetch();
    shiftsQ.refetch();
  };

  const invalidateQueues = () => {
    qc.invalidateQueries({ queryKey: ["my-team-approvals"] });
    qc.invalidateQueries({ queryKey: ["my-team-dashboard"] });
    qc.invalidateQueries({ queryKey: ["my-team-attendance"] });
    qc.invalidateQueries({ queryKey: ["my-team-shifts"] });
    qc.invalidateQueries({ queryKey: ["my-team-members"] });
    setSelectedBulkKeys([]);
  };

  // Toggle bulk checkbox selection
  const toggleBulkItem = (key: string) => {
    setSelectedBulkKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const allBulkSelectableKeys = useMemo(() => {
    return [
      ...leaves.map((l) => `leave:${l.id}`),
      ...regularizations.map((r) => `regularization:${r.id}`),
      ...changeRequests.map((c) => `profile_change:${c.id}`),
    ];
  }, [leaves, regularizations, changeRequests]);

  const toggleSelectAllBulk = () => {
    if (selectedBulkKeys.length === allBulkSelectableKeys.length && allBulkSelectableKeys.length > 0) {
      setSelectedBulkKeys([]);
    } else {
      setSelectedBulkKeys(allBulkSelectableKeys);
    }
  };

  // Mutations
  const leaveActionMut = useMutation({
    mutationFn: async ({ id, action, comments }: { id: string; action: "approve" | "reject"; comments?: string }) =>
      api.post(`/api/v1/me/team/leaves/${id}/action`, { action, comments }),
    onSuccess: (_, vars) => {
      toast.success(vars.action === "approve" ? "Leave request approved!" : "Leave request rejected.");
      invalidateQueues();
      closeRejectModal();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to process leave decision."),
  });

  const regActionMut = useMutation({
    mutationFn: async ({ id, action, comments }: { id: string; action: "approve" | "reject"; comments?: string }) =>
      api.post(`/api/v1/me/team/regularizations/${id}/action`, { action, comments }),
    onSuccess: (_, vars) => {
      toast.success(vars.action === "approve" ? "Regularization approved!" : "Regularization rejected.");
      invalidateQueues();
      closeRejectModal();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to process regularization decision."),
  });

  const changeActionMut = useMutation({
    mutationFn: async ({ id, action, reviewerNotes }: { id: string; action: "approve" | "reject"; reviewerNotes?: string }) =>
      api.post(`/api/v1/me/team/profile-changes/${id}/action`, { action, reviewerNotes }),
    onSuccess: (_, vars) => {
      toast.success(vars.action === "approve" ? "Profile change approved!" : "Profile change rejected.");
      invalidateQueues();
      closeRejectModal();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to process profile change decision."),
  });

  const shiftSwapActionMut = useMutation({
    mutationFn: async ({ id, action, managerNotes }: { id: string; action: "approve" | "reject"; managerNotes?: string }) =>
      api.put(`/api/shifts/swaps/${id}/manager-action`, { action, managerNotes }),
    onSuccess: (_, vars) => {
      toast.success(vars.action === "approve" ? "Shift swap approved!" : "Shift swap rejected.");
      invalidateQueues();
      closeRejectModal();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to process shift swap decision."),
  });

  const wfhActionMut = useMutation({
    mutationFn: async ({ id, action, remarks }: { id: string; action: "approve" | "reject"; remarks?: string }) =>
      api.post(`/api/v1/hr/attendance/wfh-requests/${id}/action`, {
        action,
        status: action === "approve" ? "approved" : "rejected",
        reviewRemarks: remarks,
      }),
    onSuccess: (_, vars) => {
      toast.success(vars.action === "approve" ? "WFH request approved!" : "WFH request rejected.");
      invalidateQueues();
      closeRejectModal();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to process WFH request."),
  });

  const overtimeActionMut = useMutation({
    mutationFn: async ({ id, action, remarks }: { id: string; action: "approve" | "reject"; remarks?: string }) =>
      api.post(`/api/v1/hr/attendance/overtime-requests/${id}/action`, {
        action,
        status: action === "approve" ? "approved" : "rejected",
        reviewRemarks: remarks,
      }),
    onSuccess: (_, vars) => {
      toast.success(vars.action === "approve" ? "Overtime request approved!" : "Overtime request rejected.");
      invalidateQueues();
      closeRejectModal();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to process overtime request."),
  });

  const expenseActionMut = useMutation({
    mutationFn: async ({ id, action, approverNotes }: { id: string; action: "approve" | "reject"; approverNotes?: string }) =>
      api.put(`/api/expenses/claims/${id}/status`, {
        action: action === "approve" ? "manager_approve" : "reject",
        approverNotes,
      }),
    onSuccess: (_, vars) => {
      toast.success(vars.action === "approve" ? "Expense claim manager-approved!" : "Expense claim rejected.");
      invalidateQueues();
      closeRejectModal();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to process expense claim."),
  });

  const bulkActionMut = useMutation({
    mutationFn: async ({ action, reason }: { action: "approve" | "reject"; reason?: string }) => {
      const items = selectedBulkKeys.map((key) => {
        const idx = key.indexOf(":");
        return {
          type: key.slice(0, idx) as "leave" | "regularization" | "profile_change",
          id: key.slice(idx + 1),
        };
      });
      return api.post("/api/v1/me/team/approvals/bulk-action", { action, reason, items });
    },
    onSuccess: (_, vars) => {
      toast.success(
        `Bulk ${vars.action === "approve" ? "approval" : "rejection"} completed for ${selectedBulkKeys.length} item(s).`
      );
      invalidateQueues();
      closeRejectModal();
    },
    onError: (err: any) => toast.error(err?.message || "Bulk action failed."),
  });

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const resp = await fetch("/api/v1/me/team/reports/summary?format=csv", {
        method: "GET",
        credentials: "include",
      });
      if (!resp.ok) {
        throw new Error(`Export failed (${resp.status})`);
      }
      const csvText = await resp.text();
      const blob = new Blob([csvText], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `team-summary-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Team summary CSV exported.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to export CSV summary.");
    } finally {
      setExportingCsv(false);
    }
  };

  const closeRejectModal = () => {
    setRejectDialog({ open: false, type: null, id: null, title: "" });
    setRejectReason("");
  };

  const handleConfirmReject = () => {
    if (!rejectDialog.type) return;
    if (rejectDialog.type === "bulk") {
      bulkActionMut.mutate({ action: "reject", reason: rejectReason.trim() });
      return;
    }
    if (!rejectDialog.id) return;
    switch (rejectDialog.type) {
      case "leave":
        leaveActionMut.mutate({ id: rejectDialog.id, action: "reject", comments: rejectReason });
        break;
      case "regularization":
        regActionMut.mutate({ id: rejectDialog.id, action: "reject", comments: rejectReason });
        break;
      case "changeRequest":
        changeActionMut.mutate({ id: rejectDialog.id, action: "reject", reviewerNotes: rejectReason });
        break;
      case "shiftSwap":
        shiftSwapActionMut.mutate({ id: rejectDialog.id, action: "reject", managerNotes: rejectReason });
        break;
      case "wfh":
        wfhActionMut.mutate({ id: rejectDialog.id, action: "reject", remarks: rejectReason });
        break;
      case "overtime":
        overtimeActionMut.mutate({ id: rejectDialog.id, action: "reject", remarks: rejectReason });
        break;
      case "expense":
        expenseActionMut.mutate({ id: rejectDialog.id, action: "reject", approverNotes: rejectReason });
        break;
    }
  };

  const filteredTeam = teamMembers.filter((m: any) => {
    if (!searchTeam) return true;
    const term = searchTeam.toLowerCase();
    const name = `${m.firstName || ""} ${m.lastName || ""}`.toLowerCase();
    return (
      name.includes(term) ||
      String(m.email || "").toLowerCase().includes(term) ||
      String(m.employeeCode || "").toLowerCase().includes(term)
    );
  });

  const isAnyMutating =
    leaveActionMut.isPending ||
    regActionMut.isPending ||
    changeActionMut.isPending ||
    shiftSwapActionMut.isPending ||
    wfhActionMut.isPending ||
    overtimeActionMut.isPending ||
    expenseActionMut.isPending ||
    bulkActionMut.isPending;

  const kpiHeadcount = dashboardQ.data?.headcount ?? teamMembers.length;
  const kpiPresent = dashboardQ.data?.presentToday ?? 0;
  const kpiOnLeave = dashboardQ.data?.onLeaveToday ?? 0;
  const kpiPending = dashboardQ.data?.pendingApprovalsTotal ?? totalPendingCount;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Manager Command Hub"
        description="Oversee direct reports, attendance, shifts, and unified approvals with masked PII controls and bulk actions."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 min-h-11 px-4 font-semibold text-sm"
              onClick={handleExportCsv}
              disabled={exportingCsv}
            >
              <Download className="size-4" />
              <span>{exportingCsv ? "Exporting..." : "Export CSV"}</span>
            </Button>
            <Link to="/me/leave/team-calendar">
              <Button variant="outline" size="sm" className="gap-1.5 min-h-11 px-4 font-semibold text-sm">
                <span>Team Calendar</span>
              </Button>
            </Link>
            <Link to="/me/approvals">
              <Button variant="primary" size="sm" className="gap-1.5 min-h-11 px-4 font-semibold text-sm">
                <span>Approvals Console</span>
              </Button>
            </Link>
          </div>
        }
      />

      {hasAnyError && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm text-destructive">
              <AlertTriangle className="size-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Some manager hub data could not be loaded</p>
                <p className="text-xs opacity-90">
                  Please retry to refresh your direct reports, pending queues, attendance, and shift schedules.
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 px-4 gap-1.5 shrink-0"
              onClick={refetchAll}
            >
              <RefreshCw className="size-4" />
              Retry
            </Button>
          </CardContent>
        </Card>
      )}

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card">
          <CardContent className="p-5 space-y-1">
            <p className="text-xs font-semibold text-foreground/75">Direct Reports</p>
            <h3 className="text-2xl font-bold text-foreground tabular-nums">{kpiHeadcount}</h3>
            <p className="text-xs text-muted-foreground">Active reporting hierarchy</p>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card">
          <CardContent className="p-5 space-y-1">
            <p className="text-xs font-semibold text-foreground/75">Present Today</p>
            <h3 className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{kpiPresent}</h3>
            <p className="text-xs text-muted-foreground">{kpiOnLeave} on approved leave</p>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card">
          <CardContent className="p-5 space-y-1">
            <p className="text-xs font-semibold text-foreground/75">Pending Approvals</p>
            <h3 className="text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">{kpiPending}</h3>
            <p className="text-xs text-muted-foreground">Across all manager queues</p>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card">
          <CardContent className="p-5 space-y-1">
            <p className="text-xs font-semibold text-foreground/75">Active Probation</p>
            <h3 className="text-2xl font-bold text-foreground tabular-nums">
              {dashboardQ.data?.activeProbation ?? 0}
            </h3>
            <p className="text-xs text-muted-foreground">Direct reports under review</p>
          </CardContent>
        </Card>
      </div>

      {/* Main 5-Tab Interface (inline so mobile users see & tap all 5 tabs without opening the sidebar) */}
      <Tabs sidebarMenu={false} value={activeTab} onValueChange={(v) => setActiveTab(v as HubTab)} className="space-y-4">
        <TabsList className="bg-muted/50 p-1 flex flex-wrap gap-1 w-full sm:w-auto justify-start border border-border/80 rounded-lg h-auto">
          <TabsTrigger value="approvals" className="min-h-11 px-4 text-sm font-semibold">
            Approvals ({totalPendingCount})
          </TabsTrigger>
          <TabsTrigger value="attendance" className="min-h-11 px-4 text-sm font-semibold">
            Team Attendance ({attendanceRows.length})
          </TabsTrigger>
          <TabsTrigger value="team" className="min-h-11 px-4 text-sm font-semibold">
            Team Roster ({teamMembers.length})
          </TabsTrigger>
          <TabsTrigger value="shifts" className="min-h-11 px-4 text-sm font-semibold">
            Shifts & Swaps ({shiftRosters.length})
          </TabsTrigger>
          <TabsTrigger value="history" className="min-h-11 px-4 text-sm font-semibold">
            Decision History ({decisionHistory.length})
          </TabsTrigger>
        </TabsList>

        {/* ── TAB 1: Unified Approvals Inbox ── */}
        <TabsContent value="approvals" className="space-y-5">
          {allBulkSelectableKeys.length > 0 && (
            <Card className="border border-border bg-muted/30">
              <CardContent className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2.5 text-sm font-medium text-foreground cursor-pointer min-h-11 px-1">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={
                      selectedBulkKeys.length === allBulkSelectableKeys.length &&
                      allBulkSelectableKeys.length > 0
                    }
                    onChange={toggleSelectAllBulk}
                  />
                  <span>
                    <CheckSquare className="inline size-4 mr-1 align-text-bottom" />
                    Select all eligible ({selectedBulkKeys.length}/{allBulkSelectableKeys.length})
                  </span>
                </label>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="success"
                    className="min-h-11 px-4 text-sm font-semibold"
                    disabled={selectedBulkKeys.length === 0 || isAnyMutating}
                    onClick={() => bulkActionMut.mutate({ action: "approve" })}
                  >
                    Bulk Approve ({selectedBulkKeys.length})
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    className="min-h-11 px-4 text-sm font-semibold"
                    disabled={selectedBulkKeys.length === 0 || isAnyMutating}
                    onClick={() =>
                      setRejectDialog({
                        open: true,
                        type: "bulk",
                        id: null,
                        title: `Reject ${selectedBulkKeys.length} Selected Request(s)`,
                      })
                    }
                  >
                    Bulk Reject
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {totalPendingCount === 0 && !approvalsQ.isLoading && !approvalsQ.isError && (
            <Card className="border-dashed">
              <CardContent className="p-12 text-center space-y-2">
                <h3 className="text-base font-bold text-foreground">No Pending Approvals</h3>
                <p className="text-sm text-muted-foreground max-w-md mx-auto">
                  You are caught up across leaves, regularizations, profile changes, shift swaps, WFH, overtime, expenses, and encashment requests.
                </p>
              </CardContent>
            </Card>
          )}

          {/* Leaves */}
          {leaves.length > 0 && (
            <Card className="border border-border/80 rounded-xl">
              <CardHeader className="p-4 border-b bg-muted/30">
                <CardTitle className="text-base font-bold">Leave Requests ({leaves.length})</CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10 p-3">Sel</TableHead>
                      <TableHead className="p-3">Employee</TableHead>
                      <TableHead className="p-3">Type</TableHead>
                      <TableHead className="p-3">Dates</TableHead>
                      <TableHead className="p-3">Days</TableHead>
                      <TableHead className="p-3 text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {leaves.map((l: any) => {
                      const key = `leave:${l.id}`;
                      return (
                        <TableRow key={l.id}>
                          <TableCell className="p-3">
                            <input
                              type="checkbox"
                              aria-label={`Select leave ${l.id}`}
                              className="size-4 accent-primary"
                              checked={selectedBulkKeys.includes(key)}
                              onChange={() => toggleBulkItem(key)}
                            />
                          </TableCell>
                          <TableCell className="p-3 text-sm">
                            <div className="font-semibold text-foreground">
                              {l.employee?.firstName} {l.employee?.lastName}
                              {l.delegated && (
                                <Badge variant="outline" className="ml-2 text-xs">Delegated</Badge>
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground">{l.employee?.employeeCode}</div>
                          </TableCell>
                          <TableCell className="p-3 text-sm">
                            <Badge variant="outline">{l.leaveType?.name || "Leave"}</Badge>
                          </TableCell>
                          <TableCell className="p-3 text-sm tabular-nums">
                            {safeDateStr(l.startDate)} → {safeDateStr(l.endDate)}
                          </TableCell>
                          <TableCell className="p-3 text-sm font-semibold tabular-nums">{l.days}</TableCell>
                          <TableCell className="p-3 text-right space-x-2 whitespace-nowrap">
                            <Button
                              size="sm"
                              variant="success"
                              className="min-h-11 px-3 text-sm"
                              disabled={isAnyMutating}
                              onClick={() => leaveActionMut.mutate({ id: l.id, action: "approve" })}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              className="min-h-11 px-3 text-sm"
                              disabled={isAnyMutating}
                              onClick={() =>
                                setRejectDialog({
                                  open: true,
                                  type: "leave",
                                  id: l.id,
                                  title: `Reject Leave for ${l.employee?.firstName || "Employee"}`,
                                })
                              }
                            >
                              Reject
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* Regularizations */}
          {regularizations.length > 0 && (
            <Card className="border border-border/80 rounded-xl">
              <CardHeader className="p-4 border-b bg-muted/30">
                <CardTitle className="text-base font-bold">
                  Attendance Regularizations ({regularizations.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10 p-3">Sel</TableHead>
                      <TableHead className="p-3">Employee</TableHead>
                      <TableHead className="p-3">Date</TableHead>
                      <TableHead className="p-3">Timings</TableHead>
                      <TableHead className="p-3">Reason</TableHead>
                      <TableHead className="p-3 text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {regularizations.map((reg: any) => {
                      const key = `regularization:${reg.id}`;
                      return (
                        <TableRow key={reg.id}>
                          <TableCell className="p-3">
                            <input
                              type="checkbox"
                              aria-label={`Select regularization ${reg.id}`}
                              className="size-4 accent-primary"
                              checked={selectedBulkKeys.includes(key)}
                              onChange={() => toggleBulkItem(key)}
                            />
                          </TableCell>
                          <TableCell className="p-3 text-sm font-semibold">
                            {reg.employee?.firstName} {reg.employee?.lastName}
                          </TableCell>
                          <TableCell className="p-3 text-sm tabular-nums">
                            {safeDateStr(reg.attendanceDate)}
                          </TableCell>
                          <TableCell className="p-3 text-sm tabular-nums">
                            {safeTimeStr(reg.proposedIn)} → {safeTimeStr(reg.proposedOut)}
                          </TableCell>
                          <TableCell className="p-3 text-sm max-w-[220px] truncate">{reg.reason}</TableCell>
                          <TableCell className="p-3 text-right space-x-2 whitespace-nowrap">
                            <Button
                              size="sm"
                              variant="success"
                              className="min-h-11 px-3 text-sm"
                              disabled={isAnyMutating}
                              onClick={() => regActionMut.mutate({ id: reg.id, action: "approve" })}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              className="min-h-11 px-3 text-sm"
                              disabled={isAnyMutating}
                              onClick={() =>
                                setRejectDialog({
                                  open: true,
                                  type: "regularization",
                                  id: reg.id,
                                  title: `Reject Regularization for ${reg.employee?.firstName || "Employee"}`,
                                })
                              }
                            >
                              Reject
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* Profile Change Requests (MASKED PII) */}
          {changeRequests.length > 0 && (
            <Card className="border border-border/80 rounded-xl">
              <CardHeader className="p-4 border-b bg-muted/30">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <ShieldCheck className="size-4 text-primary" />
                  <span>Profile Change Requests ({changeRequests.length})</span>
                </CardTitle>
                <CardDescription className="text-sm">
                  Sensitive statutory and banking values are masked for manager review.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10 p-3">Sel</TableHead>
                      <TableHead className="p-3">Employee</TableHead>
                      <TableHead className="p-3">Field Category</TableHead>
                      <TableHead className="p-3">Proposed Summary</TableHead>
                      <TableHead className="p-3 text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {changeRequests.map((req: any) => {
                      const key = `profile_change:${req.id}`;
                      const label =
                        req.fieldLabel ||
                        String(req.fieldCategory || "Profile Field").replace(/_/g, " ");
                      const summary =
                        req.newValueSummary ||
                        (typeof req.proposedChanges === "object" && req.proposedChanges !== null
                          ? JSON.stringify(req.proposedChanges)
                          : String(req.proposedChanges || "—"));
                      return (
                        <TableRow key={req.id}>
                          <TableCell className="p-3">
                            <input
                              type="checkbox"
                              aria-label={`Select profile change ${req.id}`}
                              className="size-4 accent-primary"
                              checked={selectedBulkKeys.includes(key)}
                              onChange={() => toggleBulkItem(key)}
                            />
                          </TableCell>
                          <TableCell className="p-3 text-sm font-semibold">
                            {req.employee?.firstName} {req.employee?.lastName}
                          </TableCell>
                          <TableCell className="p-3 text-sm capitalize">
                            {label}
                            {req.sensitiveMasked && (
                              <Badge variant="outline" className="ml-2 text-xs">
                                Masked PII
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="p-3 text-sm tabular-nums text-foreground/85 max-w-[260px] truncate">
                            {summary}
                          </TableCell>
                          <TableCell className="p-3 text-right space-x-2 whitespace-nowrap">
                            <Button
                              size="sm"
                              variant="success"
                              className="min-h-11 px-3 text-sm"
                              disabled={isAnyMutating}
                              onClick={() => changeActionMut.mutate({ id: req.id, action: "approve" })}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              className="min-h-11 px-3 text-sm"
                              disabled={isAnyMutating}
                              onClick={() =>
                                setRejectDialog({
                                  open: true,
                                  type: "changeRequest",
                                  id: req.id,
                                  title: `Reject Profile Change for ${req.employee?.firstName || "Employee"}`,
                                })
                              }
                            >
                              Reject
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* Shift Swaps */}
          {shiftSwaps.length > 0 && (
            <Card className="border border-border/80 rounded-xl">
              <CardHeader className="p-4 border-b bg-muted/30">
                <CardTitle className="text-base font-bold">Shift Swap Requests ({shiftSwaps.length})</CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableBody>
                    {shiftSwaps.map((sw: any) => (
                      <TableRow key={sw.id}>
                        <TableCell className="p-3 text-sm font-semibold">
                          {sw.requesterEmployee?.firstName} ↔ {sw.targetEmployee?.firstName}
                        </TableCell>
                        <TableCell className="p-3 text-sm tabular-nums">{safeDateStr(sw.shiftDate)}</TableCell>
                        <TableCell className="p-3 text-sm">{sw.reason}</TableCell>
                        <TableCell className="p-3 text-right space-x-2 whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="success"
                            className="min-h-11 px-3 text-sm"
                            disabled={isAnyMutating}
                            onClick={() => shiftSwapActionMut.mutate({ id: sw.id, action: "approve" })}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            className="min-h-11 px-3 text-sm"
                            disabled={isAnyMutating}
                            onClick={() =>
                              setRejectDialog({ open: true, type: "shiftSwap", id: sw.id, title: "Reject Shift Swap" })
                            }
                          >
                            Reject
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* WFH Requests */}
          {wfhRequests.length > 0 && (
            <Card className="border border-border/80 rounded-xl">
              <CardHeader className="p-4 border-b bg-muted/30">
                <CardTitle className="text-base font-bold">WFH Requests ({wfhRequests.length})</CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableBody>
                    {wfhRequests.map((w: any) => (
                      <TableRow key={w.id}>
                        <TableCell className="p-3 text-sm font-semibold">
                          {w.employee?.firstName} {w.employee?.lastName}
                        </TableCell>
                        <TableCell className="p-3 text-sm tabular-nums">
                          {safeDateStr(w.fromDate)} → {safeDateStr(w.toDate)}
                        </TableCell>
                        <TableCell className="p-3 text-sm">{w.reason || "—"}</TableCell>
                        <TableCell className="p-3 text-right space-x-2 whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="success"
                            className="min-h-11 px-3 text-sm"
                            disabled={isAnyMutating}
                            onClick={() => wfhActionMut.mutate({ id: w.id, action: "approve" })}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            className="min-h-11 px-3 text-sm"
                            disabled={isAnyMutating}
                            onClick={() =>
                              setRejectDialog({ open: true, type: "wfh", id: w.id, title: "Reject WFH Request" })
                            }
                          >
                            Reject
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* Overtime Requests */}
          {overtimeRequests.length > 0 && (
            <Card className="border border-border/80 rounded-xl">
              <CardHeader className="p-4 border-b bg-muted/30">
                <CardTitle className="text-base font-bold">Overtime Requests ({overtimeRequests.length})</CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableBody>
                    {overtimeRequests.map((o: any) => (
                      <TableRow key={o.id}>
                        <TableCell className="p-3 text-sm font-semibold">
                          {o.employee?.firstName} {o.employee?.lastName}
                        </TableCell>
                        <TableCell className="p-3 text-sm tabular-nums">{safeDateStr(o.overtimeDate)}</TableCell>
                        <TableCell className="p-3 text-sm font-semibold tabular-nums">
                          {Number(o.hoursRequested || 0)}h
                        </TableCell>
                        <TableCell className="p-3 text-right space-x-2 whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="success"
                            className="min-h-11 px-3 text-sm"
                            disabled={isAnyMutating}
                            onClick={() => overtimeActionMut.mutate({ id: o.id, action: "approve" })}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            className="min-h-11 px-3 text-sm"
                            disabled={isAnyMutating}
                            onClick={() =>
                              setRejectDialog({ open: true, type: "overtime", id: o.id, title: "Reject Overtime" })
                            }
                          >
                            Reject
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* Expense Claims */}
          {expenseClaims.length > 0 && (
            <Card className="border border-border/80 rounded-xl">
              <CardHeader className="p-4 border-b bg-muted/30">
                <CardTitle className="text-base font-bold">Expense Claims ({expenseClaims.length})</CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableBody>
                    {expenseClaims.map((ex: any) => (
                      <TableRow key={ex.id}>
                        <TableCell className="p-3 text-sm font-semibold">
                          {ex.employee?.firstName} {ex.employee?.lastName}
                        </TableCell>
                        <TableCell className="p-3 text-sm">{ex.title || ex.claimCode}</TableCell>
                        <TableCell className="p-3 text-sm font-semibold tabular-nums">
                          {Number(ex.amount || 0).toLocaleString()}
                        </TableCell>
                        <TableCell className="p-3 text-right space-x-2 whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="success"
                            className="min-h-11 px-3 text-sm"
                            disabled={isAnyMutating}
                            onClick={() => expenseActionMut.mutate({ id: ex.id, action: "approve" })}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            className="min-h-11 px-3 text-sm"
                            disabled={isAnyMutating}
                            onClick={() =>
                              setRejectDialog({ open: true, type: "expense", id: ex.id, title: "Reject Expense Claim" })
                            }
                          >
                            Reject
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* Encashment & Comp-Off */}
          {encashmentCompOff.length > 0 && (
            <Card className="border border-border/80 rounded-xl">
              <CardHeader className="p-4 border-b bg-muted/30">
                <CardTitle className="text-base font-bold">
                  Leave Encashment & Comp-Off ({encashmentCompOff.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableBody>
                    {encashmentCompOff.map((ec: any) => (
                      <TableRow key={ec.id}>
                        <TableCell className="p-3 text-sm font-semibold">
                          {ec.employee?.firstName} {ec.employee?.lastName}
                        </TableCell>
                        <TableCell className="p-3 text-sm">{ec.type || "ENCASHMENT"}</TableCell>
                        <TableCell className="p-3 text-sm tabular-nums">{ec.days} day(s)</TableCell>
                        <TableCell className="p-3 text-right">
                          <Link to="/me/leave/encashment-compoff">
                            <Button size="sm" variant="outline" className="min-h-11 px-3 text-sm">
                              Review
                            </Button>
                          </Link>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ── TAB 2: Team Attendance ── */}
        <TabsContent value="attendance" className="space-y-4">
          <Card className="border border-border/80 rounded-xl">
            <CardHeader className="p-4 border-b bg-muted/30">
              <CardTitle className="text-base font-bold">Direct Report Attendance Log</CardTitle>
              <CardDescription className="text-sm">Last 14 days of attendance for your direct reports.</CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {attendanceRows.length === 0 ? (
                <p className="p-8 text-center text-sm text-muted-foreground">No attendance records found.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="p-3">Employee</TableHead>
                      <TableHead className="p-3">Date</TableHead>
                      <TableHead className="p-3">Check In</TableHead>
                      <TableHead className="p-3">Check Out</TableHead>
                      <TableHead className="p-3">Hours</TableHead>
                      <TableHead className="p-3">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {attendanceRows.map((row: any) => (
                      <TableRow key={row.id}>
                        <TableCell className="p-3 text-sm font-semibold">
                          {row.employee?.firstName} {row.employee?.lastName}
                        </TableCell>
                        <TableCell className="p-3 text-sm tabular-nums">{safeDateStr(row.date)}</TableCell>
                        <TableCell className="p-3 text-sm tabular-nums">{safeTimeStr(row.checkIn)}</TableCell>
                        <TableCell className="p-3 text-sm tabular-nums">{safeTimeStr(row.checkOut)}</TableCell>
                        <TableCell className="p-3 text-sm tabular-nums">{Number(row.hours || 0).toFixed(1)}h</TableCell>
                        <TableCell className="p-3">
                          <Badge variant="outline" className="capitalize text-xs">{row.status}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── TAB 3: Team Roster ── */}
        <TabsContent value="team" className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card p-3 rounded-xl border border-border/80">
            <Input
              placeholder="Search direct reports..."
              value={searchTeam}
              onChange={(e) => setSearchTeam(e.target.value)}
              className="w-full sm:w-80 min-h-11 text-base"
            />
            <div className="text-sm text-foreground/80 font-medium">
              Showing {filteredTeam.length} of {teamMembers.length} team members
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTeam.map((member: any) => {
              const fullName = `${member.firstName || ""} ${member.lastName || ""}`.trim() || "Team Member";
              const initials = `${member.firstName?.[0] || ""}${member.lastName?.[0] || ""}` || "EM";
              return (
                <Card key={member.id} className="border border-border/80 rounded-xl bg-card">
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-start gap-3">
                      <Avatar className="size-11 border border-border/60">
                        <AvatarFallback className="bg-primary/10 text-primary font-bold text-sm">
                          {initials}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-base font-bold text-foreground truncate">{fullName}</h4>
                        <p className="text-sm text-muted-foreground truncate">
                          {member.position || member.designation?.name || "Team Member"}
                        </p>
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          <Badge variant="soft" className="text-xs tabular-nums">
                            {member.employeeCode || "EMP"}
                          </Badge>
                          {member.todayAttendance?.status && (
                            <Badge variant="outline" className="text-xs capitalize">
                              {String(member.todayAttendance.status).replace(/_/g, " ")}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* ── TAB 4: Shifts & Swaps ── */}
        <TabsContent value="shifts" className="space-y-4">
          <Card className="border border-border/80 rounded-xl">
            <CardHeader className="p-4 border-b bg-muted/30">
              <CardTitle className="text-base font-bold">Upcoming Team Shift Rosters</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {shiftRosters.length === 0 ? (
                <p className="p-8 text-center text-sm text-muted-foreground">No upcoming shift assignments found.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="p-3">Employee</TableHead>
                      <TableHead className="p-3">Date</TableHead>
                      <TableHead className="p-3">Shift</TableHead>
                      <TableHead className="p-3">Window</TableHead>
                      <TableHead className="p-3">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shiftRosters.map((r: any) => (
                      <TableRow key={r.id}>
                        <TableCell className="p-3 text-sm font-semibold">
                          {r.employee?.firstName} {r.employee?.lastName}
                        </TableCell>
                        <TableCell className="p-3 text-sm tabular-nums">{safeDateStr(r.rosterDate)}</TableCell>
                        <TableCell className="p-3 text-sm">{r.shift?.name || r.shift?.code || "Shift"}</TableCell>
                        <TableCell className="p-3 text-sm tabular-nums">
                          {r.shift?.startTime || "—"} – {r.shift?.endTime || "—"}
                        </TableCell>
                        <TableCell className="p-3">
                          <Badge variant="outline" className="capitalize text-xs">{r.status}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {teamSwaps.length > 0 && (
            <Card className="border border-border/80 rounded-xl">
              <CardHeader className="p-4 border-b bg-muted/30">
                <CardTitle className="text-base font-bold">Recent Team Swap Requests</CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableBody>
                    {teamSwaps.map((s: any) => (
                      <TableRow key={s.id}>
                        <TableCell className="p-3 text-sm font-semibold">
                          {s.requesterEmployee?.firstName} ↔ {s.targetEmployee?.firstName}
                        </TableCell>
                        <TableCell className="p-3 text-sm tabular-nums">{safeDateStr(s.shiftDate)}</TableCell>
                        <TableCell className="p-3">
                          <Badge variant="outline" className="capitalize text-xs">{s.status}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ── TAB 5: Decision History ── */}
        <TabsContent value="history" className="space-y-4">
          <Card className="border border-border/80 rounded-xl">
            <CardHeader className="p-4 border-b bg-muted/30">
              <CardTitle className="text-base font-bold">Decision History ({decisionHistory.length})</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {decisionHistory.length === 0 ? (
                <p className="p-8 text-center text-sm text-muted-foreground">No historical decisions recorded yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="p-3">Type</TableHead>
                      <TableHead className="p-3">Employee</TableHead>
                      <TableHead className="p-3">Summary</TableHead>
                      <TableHead className="p-3">Status</TableHead>
                      <TableHead className="p-3">Decided At</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {decisionHistory.map((h: any) => (
                      <TableRow key={h.id}>
                        <TableCell className="p-3 text-sm">{h.type}</TableCell>
                        <TableCell className="p-3 text-sm font-semibold">{h.employeeName}</TableCell>
                        <TableCell className="p-3 text-sm">{h.summary}</TableCell>
                        <TableCell className="p-3">
                          <Badge variant="outline" className="text-xs">{h.status}</Badge>
                        </TableCell>
                        <TableCell className="p-3 text-sm tabular-nums">{safeDateStr(h.decidedAt)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Rejection Dialog */}
      <Dialog open={rejectDialog.open} onOpenChange={(open) => !open && closeRejectModal()}>
        <DialogContent variant="modal" className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-rose-600">
              {rejectDialog.title || "Confirm Rejection"}
            </DialogTitle>
            <DialogDescription className="text-sm">
              Enter a clear reason so the employee receives actionable feedback.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="rejectReason" className="text-sm font-semibold">
              Rejection Reason <span className="text-rose-500">*</span>
            </Label>
            <Textarea
              id="rejectReason"
              placeholder="Provide reason for rejection..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="text-base min-h-[96px]"
              required
            />
          </div>
          <DialogFooter className="pt-2 border-t flex items-center justify-end gap-2">
            <Button type="button" variant="outline" className="min-h-11 px-4 text-sm" onClick={closeRejectModal}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="min-h-11 px-4 text-sm font-semibold"
              onClick={handleConfirmReject}
              disabled={!rejectReason.trim() || isAnyMutating}
            >
              Confirm Rejection
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
