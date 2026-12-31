'use client';
import {  createFileRoute  } from "@/src/lib/router-compat";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapData } from "@/lib/api";
import { invalidateLeaveApplications, extractLeaveErrorMessage } from "@/lib/leave-helpers";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard, StatsOverviewGrid } from "@/components/ui/stat-card";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ApprovalStatusCardModal,
  resolveApprovalVisualState,
  type ApprovalVisualState,
} from "@/components/approvals/approval-status-card";
import {
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  Calendar,
  UserCheck,
  FileText,
  Search,
  Filter,
  Check,
  X,
  History,
  Send,
  Sparkles,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

function safeFormatDate(val: unknown, pattern = "MMM d, yyyy", fallback = "—"): string {
  if (!val) return fallback;
  const parsed = val instanceof Date ? val : new Date(String(val));
  if (Number.isNaN(parsed.getTime())) return fallback;
  try {
    return format(parsed, pattern);
  } catch {
    return fallback;
  }
}
import {
  MonthYearFilterBar,
  TablePaginationBar,
  extractAvailableYears,
  groupItemsByMonthYear,
  matchesMonthYearFilter,
} from "@/components/ui/month-year-pagination";



function MeApprovalsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"pending" | "submitted" | "history">("pending");
  const [search, setSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState("all");
  const [historyYearFilter, setHistoryYearFilter] = useState("ALL");
  const [historyMonthFilter, setHistoryMonthFilter] = useState("ALL");
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState(10);

  // Decision Modal State
  const [decisionModal, setDecisionModal] = useState<{
    isOpen: boolean;
    type: "leave" | "regularization" | "profile_change" | "shift_swap" | "wfh" | "overtime" | "expense" | "generic";
    action: "approve" | "reject";
    id: string;
    title: string;
  }>({
    isOpen: false,
    type: "generic",
    action: "approve",
    id: "",
    title: "",
  });
  const [decisionComments, setDecisionComments] = useState("");
  const [decisionCompleted, setDecisionCompleted] = useState<ApprovalVisualState | null>(null);
  const [statusPreviewReq, setStatusPreviewReq] = useState<any | null>(null);

  // 1. Fetch team approvals from manager-hub API (honest error propagation)
  const {
    data: teamApprovalsRes,
    isLoading: isTeamLoading,
    isError: isTeamError,
    refetch: refetchTeam,
  } = useQuery({
    queryKey: ["me-team-approvals"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/team/approvals");
      return unwrapData(res) || { leaves: [], regularizations: [], changeRequests: [], shiftSwaps: [], wfhRequests: [], overtimeRequests: [], expenseClaims: [], history: [] };
    },
  });

  // 2. Fetch platform foundation approvals (honest error propagation)
  const {
    data: platformApprovalsRes,
    isLoading: isPlatformLoading,
    isError: isPlatformError,
    refetch: refetchPlatform,
  } = useQuery({
    queryKey: ["me-platform-approvals"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/approvals");
      return {
        toApprove: res?.pendingAction || res?.toApprove || [],
        mySubmitted: res?.submitted || res?.mySubmitted || [],
      };
    },
  });

  const leaves: any[] = teamApprovalsRes?.leaves || [];
  const regularizations: any[] = teamApprovalsRes?.regularizations || [];
  const changeRequests: any[] = teamApprovalsRes?.changeRequests || [];
  const shiftSwaps: any[] = teamApprovalsRes?.shiftSwaps || [];
  const wfhRequests: any[] = teamApprovalsRes?.wfhRequests || [];
  const overtimeRequests: any[] = teamApprovalsRes?.overtimeRequests || [];
  const expenseClaims: any[] = teamApprovalsRes?.expenseClaims || [];
  const decisionHistory: any[] = teamApprovalsRes?.history || [];
  const pendingPlatformApprovals: any[] = platformApprovalsRes?.toApprove || [];
  const submittedRequests: any[] = platformApprovalsRes?.mySubmitted || [];
  const q = search.trim().toLowerCase();
  const filteredLeaves = leaves.filter((l) => !q || `${l.employee?.firstName} ${l.employee?.lastName} ${l.leaveType?.name} ${l.reason}`.toLowerCase().includes(q));
  const filteredRegs = regularizations.filter((r) => !q || `${r.employee?.firstName} ${r.employee?.lastName} ${r.reason}`.toLowerCase().includes(q));
  const filteredChanges = changeRequests.filter((c) => !q || `${c.employee?.firstName} ${c.employee?.lastName} ${c.fieldLabel || c.fieldCategory || c.category}`.toLowerCase().includes(q));
  const filteredSwaps = shiftSwaps.filter((s) => !q || `${s.requesterEmployee?.firstName} ${s.targetEmployee?.firstName} ${s.reason || ""}`.toLowerCase().includes(q));
  const filteredWfh = wfhRequests.filter((w) => !q || `${w.employee?.firstName} ${w.employee?.lastName} ${w.reason || ""}`.toLowerCase().includes(q));
  const filteredOt = overtimeRequests.filter((o) => !q || `${o.employee?.firstName} ${o.employee?.lastName} ${o.reason || ""}`.toLowerCase().includes(q));
  const filteredExpenses = expenseClaims.filter((ex) => !q || `${ex.employee?.firstName} ${ex.employee?.lastName} ${ex.title || ex.claimCode || ""}`.toLowerCase().includes(q));
  const filteredPlatform = pendingPlatformApprovals.filter((p) => !q || `${p.entityType} ${p.notes || ""}`.toLowerCase().includes(q));
  const historyAvailableYears = extractAvailableYears(decisionHistory.map((h: any) => h.decidedAt));
  const filteredHistory = decisionHistory.filter((h: any) => {
    if (q && !`${h.employeeName} ${h.type} ${h.summary} ${h.comments || ""}`.toLowerCase().includes(q)) return false;
    return matchesMonthYearFilter(h.decidedAt, historyYearFilter, historyMonthFilter);
  });
  const historyTotalPages = Math.max(1, Math.ceil(filteredHistory.length / historyPageSize));
  const safeHistoryPage = Math.min(Math.max(1, historyPage), historyTotalPages);
  const paginatedHistory = filteredHistory.slice((safeHistoryPage - 1) * historyPageSize, safeHistoryPage * historyPageSize);
  const groupedHistory = groupItemsByMonthYear(paginatedHistory, (h: any) => h.decidedAt);

  // Mutations
  const leaveDecisionMutation = useMutation({
    mutationFn: async ({ id, action, comments }: { id: string; action: "approve" | "reject"; comments?: string }) => {
      return await api.post(`/api/v1/me/team/leaves/${id}/action`, { action, comments });
    },
    onSuccess: (_, vars) => {
      toast.success(vars.action === "approve" ? "Leave request approved successfully" : "Leave request rejected");
      queryClient.invalidateQueries({ queryKey: ["me-team-approvals"] });
      invalidateLeaveApplications(queryClient);
      setDecisionCompleted(vars.action === "approve" ? "approved" : "rejected");
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to process leave decision");
    },
  });

  const regDecisionMutation = useMutation({
    mutationFn: async ({ id, action, comments }: { id: string; action: "approve" | "reject"; comments?: string }) => {
      return await api.post(`/api/v1/me/team/regularizations/${id}/action`, { action, comments });
    },
    onSuccess: (_, vars) => {
      toast.success(vars.action === "approve" ? "Regularization approved & sync complete" : "Regularization rejected");
      queryClient.invalidateQueries({ queryKey: ["me-team-approvals"] });
      invalidateLeaveApplications(queryClient);
      setDecisionCompleted(vars.action === "approve" ? "approved" : "rejected");
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to process regularization decision");
    },
  });

  const profileChangeMutation = useMutation({
    mutationFn: async ({ id, action, reviewerNotes }: { id: string; action: "approve" | "reject"; reviewerNotes?: string }) => {
      return await api.post(`/api/v1/me/team/profile-changes/${id}/action`, { action, reviewerNotes });
    },
    onSuccess: (_, vars) => {
      toast.success(vars.action === "approve" ? "Profile update approved" : "Profile update rejected");
      queryClient.invalidateQueries({ queryKey: ["me-team-approvals"] });
      invalidateLeaveApplications(queryClient);
      setDecisionCompleted(vars.action === "approve" ? "approved" : "rejected");
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to process profile change decision");
    },
  });

  const shiftSwapDecisionMutation = useMutation({
    mutationFn: async ({ id, action, comments }: { id: string; action: "approve" | "reject"; comments?: string }) =>
      api.put(`/api/shifts/swaps/${id}/manager-action`, { action, managerNotes: comments }),
    onSuccess: (_, vars) => {
      toast.success(vars.action === "approve" ? "Shift swap approved" : "Shift swap rejected");
      queryClient.invalidateQueries({ queryKey: ["me-team-approvals"] });
      setDecisionCompleted(vars.action === "approve" ? "approved" : "rejected");
    },
    onError: (err: any) => toast.error(err.message || "Failed to process shift swap"),
  });

  const wfhDecisionMutation = useMutation({
    mutationFn: async ({ id, action, comments }: { id: string; action: "approve" | "reject"; comments?: string }) =>
      api.post(`/api/v1/hr/attendance/wfh-requests/${id}/action`, {
        action,
        status: action === "approve" ? "approved" : "rejected",
        reviewRemarks: comments,
      }),
    onSuccess: (_, vars) => {
      toast.success(vars.action === "approve" ? "WFH request approved" : "WFH request rejected");
      queryClient.invalidateQueries({ queryKey: ["me-team-approvals"] });
      setDecisionCompleted(vars.action === "approve" ? "approved" : "rejected");
    },
    onError: (err: any) => toast.error(err.message || "Failed to process WFH request"),
  });

  const overtimeDecisionMutation = useMutation({
    mutationFn: async ({ id, action, comments }: { id: string; action: "approve" | "reject"; comments?: string }) =>
      api.post(`/api/v1/hr/attendance/overtime-requests/${id}/action`, {
        action,
        status: action === "approve" ? "approved" : "rejected",
        reviewRemarks: comments,
      }),
    onSuccess: (_, vars) => {
      toast.success(vars.action === "approve" ? "Overtime request approved" : "Overtime request rejected");
      queryClient.invalidateQueries({ queryKey: ["me-team-approvals"] });
      setDecisionCompleted(vars.action === "approve" ? "approved" : "rejected");
    },
    onError: (err: any) => toast.error(err.message || "Failed to process overtime request"),
  });

  const expenseDecisionMutation = useMutation({
    mutationFn: async ({ id, action, comments }: { id: string; action: "approve" | "reject"; comments?: string }) =>
      api.put(`/api/expenses/claims/${id}/status`, {
        action: action === "approve" ? "manager_approve" : "reject",
        approverNotes: comments,
      }),
    onSuccess: (_, vars) => {
      toast.success(vars.action === "approve" ? "Expense claim approved" : "Expense claim rejected");
      queryClient.invalidateQueries({ queryKey: ["me-team-approvals"] });
      setDecisionCompleted(vars.action === "approve" ? "approved" : "rejected");
    },
    onError: (err: any) => toast.error(err.message || "Failed to process expense claim"),
  });

  const genericDecisionMutation = useMutation({
    mutationFn: async ({ id, action, comments }: { id: string; action: "approve" | "reject"; comments?: string }) => {
      return await api.post(`/api/v1/shared/approvals/${id}/${action}`, { comment: comments, comments });
    },
    onSuccess: (_, vars) => {
      toast.success(vars.action === "approve" ? "Approval recorded" : "Request rejected");
      queryClient.invalidateQueries({ queryKey: ["me-platform-approvals"] });
      setDecisionCompleted(vars.action === "approve" ? "approved" : "rejected");
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to process approval");
    },
  });

  function openDecisionModal(type: any, action: "approve" | "reject", id: string, title: string) {
    setDecisionCompleted(null);
    setDecisionModal({ isOpen: true, type, action, id, title });
    setDecisionComments("");
  }

  function closeDecisionModal() {
    setDecisionCompleted(null);
    setDecisionModal({ isOpen: false, type: "generic", action: "approve", id: "", title: "" });
    setDecisionComments("");
  }

  function handleExecuteDecision() {
    const { type, action, id } = decisionModal;
    if (type === "leave") {
      leaveDecisionMutation.mutate({ id, action, comments: decisionComments });
    } else if (type === "regularization") {
      regDecisionMutation.mutate({ id, action, comments: decisionComments });
    } else if (type === "profile_change") {
      profileChangeMutation.mutate({ id, action, reviewerNotes: decisionComments });
    } else if (type === "shift_swap") {
      shiftSwapDecisionMutation.mutate({ id, action, comments: decisionComments });
    } else if (type === "wfh") {
      wfhDecisionMutation.mutate({ id, action, comments: decisionComments });
    } else if (type === "overtime") {
      overtimeDecisionMutation.mutate({ id, action, comments: decisionComments });
    } else if (type === "expense") {
      expenseDecisionMutation.mutate({ id, action, comments: decisionComments });
    } else {
      genericDecisionMutation.mutate({ id, action, comments: decisionComments });
    }
  }

  const isSubmitting =
    leaveDecisionMutation.isPending ||
    regDecisionMutation.isPending ||
    profileChangeMutation.isPending ||
    shiftSwapDecisionMutation.isPending ||
    wfhDecisionMutation.isPending ||
    overtimeDecisionMutation.isPending ||
    expenseDecisionMutation.isPending ||
    genericDecisionMutation.isPending;

  const totalPending =
    leaves.length +
    regularizations.length +
    changeRequests.length +
    shiftSwaps.length +
    wfhRequests.length +
    overtimeRequests.length +
    expenseClaims.length +
    pendingPlatformApprovals.length;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Approvals & Decisions"
        description="Review, authorize, and track workflow approval requests submitted by your team or assigned to you."
      />

      {(isTeamError || isPlatformError) && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm text-destructive">
              <AlertTriangle className="size-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Unable to load some approval queues</p>
                <p className="text-xs opacity-90">
                  {isTeamError && isPlatformError
                    ? "Both team and workflow approval feeds failed to load."
                    : isTeamError
                    ? "Team approvals failed to load."
                    : "Platform workflow approvals failed to load."}
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 px-4 gap-1.5 shrink-0"
              onClick={() => {
                if (isTeamError) refetchTeam();
                if (isPlatformError) refetchPlatform();
              }}
            >
              <RefreshCw className="size-4" />
              Retry
            </Button>
          </CardContent>
        </Card>
      )}

      <StatsOverviewGrid>
        <StatCard
          title="Pending My Action"
          value={totalPending}
          icon={<Clock className="h-5 w-5" />}
          description="Requests awaiting your review"
        />
        <StatCard
          title="Leave Requests"
          value={leaves.length}
          icon={<Calendar className="h-5 w-5" />}
          description="Pending team time-off"
        />
        <StatCard
          title="Attendance Regularizations"
          value={regularizations.length}
          icon={<UserCheck className="h-5 w-5" />}
          description="Pending clock-in corrections"
        />
        <StatCard
          title="Profile Changes"
          value={changeRequests.length}
          icon={<FileText className="h-5 w-5" />}
          description="Pending employee updates"
        />
      </StatsOverviewGrid>

      <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} sidebarMenu={false}>
        <TabsList className="grid w-full grid-cols-3 max-w-md">
          <TabsTrigger value="pending">
            Pending My Review ({totalPending})
          </TabsTrigger>
          <TabsTrigger value="submitted">My Submitted Requests</TabsTrigger>
          <TabsTrigger value="history">Decision History</TabsTrigger>
        </TabsList>

        <div className="flex flex-wrap items-center gap-3 mt-4">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by employee name or reason..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 min-h-11 text-base"
            />
          </div>
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <select
              aria-label="Filter request type"
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              className="min-h-11 text-base border rounded-md px-3 py-2 bg-background"
            >
              <option value="all">All Request Types</option>
              <option value="leave">Leave Requests</option>
              <option value="regularization">Attendance Regularizations</option>
              <option value="profile">Profile Updates</option>
              <option value="shift_swap">Shift Swaps</option>
              <option value="wfh">WFH Requests</option>
              <option value="overtime">Overtime Requests</option>
              <option value="expense">Expense Claims</option>
            </select>
          </div>
        </div>

        <TabsContent value="pending" className="mt-4 space-y-4">
          {totalPending === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                <CheckCircle2 className="h-12 w-12 text-emerald-500 mb-3" />
                <h3 className="text-base font-semibold text-foreground">All Caught Up!</h3>
                <p className="text-sm max-w-sm">You have zero pending approvals awaiting your decision right now.</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {/* Leave Requests */}
              {(entityFilter === "all" || entityFilter === "leave") &&
                filteredLeaves.map((leave) => (
                  <Card key={`leave-${leave.id}`} className="hover:border-primary/40 transition-colors">
                    <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="bg-blue-500/10 text-blue-600 border-blue-500/20">
                            Leave Request
                          </Badge>
                          <span className="font-semibold text-sm">
                            {leave.employee?.firstName} {leave.employee?.lastName}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            • {leave.employee?.designation?.name || "Team Member"}
                          </span>
                        </div>
                        <p className="text-sm text-foreground">
                          {leave.leaveType?.name || "Leave"}:{" "}
                          <span className="font-medium">
                            {safeFormatDate(leave.startDate)} to {safeFormatDate(leave.endDate)}
                          </span>{" "}
                          {(() => {
                            const days = Number(leave.days ?? leave.daysCount ?? 0);
                            return `(${days} ${days === 1 ? "day" : "days"})`;
                          })()}
                        </p>
                        {leave.reason && (
                          <p className="text-xs text-muted-foreground italic">"{leave.reason}"</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 self-end md:self-center">
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200"
                          onClick={() =>
                            openDecisionModal(
                              "leave",
                              "reject",
                              leave.id,
                              `Leave Request for ${leave.employee?.firstName || "Employee"}`
                            )
                          }
                        >
                          <X className="h-4 w-4 mr-1" />
                          Reject
                        </Button>
                        <Button
                          size="sm"
                          className="bg-emerald-600 hover:bg-emerald-700 text-white"
                          onClick={() =>
                            openDecisionModal(
                              "leave",
                              "approve",
                              leave.id,
                              `Leave Request for ${leave.employee?.firstName || "Employee"}`
                            )
                          }
                        >
                          <Check className="h-4 w-4 mr-1" />
                          Approve
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}

              {/* Attendance Regularizations */}
              {(entityFilter === "all" || entityFilter === "regularization") &&
                filteredRegs.map((reg) => (
                  <Card key={`reg-${reg.id}`} className="hover:border-primary/40 transition-colors">
                    <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/20">
                            Regularization
                          </Badge>
                          <span className="font-semibold text-sm">
                            {reg.employee?.firstName} {reg.employee?.lastName}
                          </span>
                        </div>
                        <p className="text-sm text-foreground">
                          Correction Date:{" "}
                          <span className="font-medium">
                            {safeFormatDate(reg.attendanceDate ?? reg.date)}
                          </span>
                        </p>
                        <p className="text-xs text-muted-foreground">Reason: {reg.reason}</p>
                      </div>
                      <div className="flex items-center gap-2 self-end md:self-center">
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200"
                          onClick={() =>
                            openDecisionModal("regularization", "reject", reg.id, `Attendance Regularization`)
                          }
                        >
                          <X className="h-4 w-4 mr-1" />
                          Reject
                        </Button>
                        <Button
                          size="sm"
                          className="bg-emerald-600 hover:bg-emerald-700 text-white"
                          onClick={() =>
                            openDecisionModal("regularization", "approve", reg.id, `Attendance Regularization`)
                          }
                        >
                          <Check className="h-4 w-4 mr-1" />
                          Approve
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}

              {/* Profile Change Requests */}
              {(entityFilter === "all" || entityFilter === "profile") &&
                filteredChanges.map((change) => (
                  <Card key={`change-${change.id}`} className="hover:border-primary/40 transition-colors">
                    <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="bg-purple-500/10 text-purple-600 border-purple-500/20">
                            Profile Change
                          </Badge>
                          <span className="font-semibold text-sm">
                            {change.employee?.firstName} {change.employee?.lastName}
                          </span>
                        </div>
                        <p className="text-sm text-foreground flex flex-wrap items-center gap-2">
                          <span>
                            Field:{" "}
                            <span className="font-medium capitalize">
                              {String(change.fieldLabel ?? change.fieldCategory ?? change.category ?? "Profile").replace(/_/g, " ")}
                            </span>
                          </span>
                          {change.sensitiveMasked && (
                            <Badge variant="outline" className="text-xs">Masked PII</Badge>
                          )}
                        </p>
                        {(change.newValueSummary || change.proposedChanges) && (
                          <p className="text-sm text-foreground/80">
                            Proposed:{" "}
                            {change.newValueSummary ||
                              (typeof change.proposedChanges === "string"
                                ? change.proposedChanges
                                : JSON.stringify(change.proposedChanges))}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 self-end md:self-center">
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200"
                          onClick={() =>
                            openDecisionModal("profile_change", "reject", change.id, `Profile Update`)
                          }
                        >
                          <X className="h-4 w-4 mr-1" />
                          Reject
                        </Button>
                        <Button
                          size="sm"
                          className="bg-emerald-600 hover:bg-emerald-700 text-white"
                          onClick={() =>
                            openDecisionModal("profile_change", "approve", change.id, `Profile Update`)
                          }
                        >
                          <Check className="h-4 w-4 mr-1" />
                          Approve
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}

              {/* Shift Swaps */}
              {(entityFilter === "all" || entityFilter === "shift_swap") &&
                filteredSwaps.map((sw) => (
                  <Card key={`swap-${sw.id}`} className="hover:border-primary/40 transition-colors">
                    <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="bg-indigo-500/10 text-indigo-700 border-indigo-500/20">Shift Swap</Badge>
                          <span className="font-semibold text-sm">{sw.requesterEmployee?.firstName} ↔ {sw.targetEmployee?.firstName}</span>
                        </div>
                        <p className="text-sm text-foreground">Shift Date: {safeFormatDate(sw.shiftDate)}</p>
                        {sw.reason && <p className="text-xs text-muted-foreground">{sw.reason}</p>}
                      </div>
                      <div className="flex items-center gap-2 self-end md:self-center">
                        <Button size="sm" variant="outline" className="min-h-11 px-4 text-rose-600 border-rose-200" onClick={() => openDecisionModal("shift_swap", "reject", sw.id, "Shift Swap")}>
                          <X className="h-4 w-4 mr-1" /> Reject
                        </Button>
                        <Button size="sm" className="min-h-11 px-4 bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => openDecisionModal("shift_swap", "approve", sw.id, "Shift Swap")}>
                          <Check className="h-4 w-4 mr-1" /> Approve
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}

              {/* WFH Requests */}
              {(entityFilter === "all" || entityFilter === "wfh") &&
                filteredWfh.map((w) => (
                  <Card key={`wfh-${w.id}`} className="hover:border-primary/40 transition-colors">
                    <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="bg-sky-500/10 text-sky-700 border-sky-500/20">WFH</Badge>
                          <span className="font-semibold text-sm">{w.employee?.firstName} {w.employee?.lastName}</span>
                        </div>
                        <p className="text-sm text-foreground">{safeFormatDate(w.fromDate)} to {safeFormatDate(w.toDate)}</p>
                        {w.reason && <p className="text-xs text-muted-foreground">{w.reason}</p>}
                      </div>
                      <div className="flex items-center gap-2 self-end md:self-center">
                        <Button size="sm" variant="outline" className="min-h-11 px-4 text-rose-600 border-rose-200" onClick={() => openDecisionModal("wfh", "reject", w.id, "WFH Request")}>
                          <X className="h-4 w-4 mr-1" /> Reject
                        </Button>
                        <Button size="sm" className="min-h-11 px-4 bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => openDecisionModal("wfh", "approve", w.id, "WFH Request")}>
                          <Check className="h-4 w-4 mr-1" /> Approve
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}

              {/* Overtime Requests */}
              {(entityFilter === "all" || entityFilter === "overtime") &&
                filteredOt.map((o) => (
                  <Card key={`ot-${o.id}`} className="hover:border-primary/40 transition-colors">
                    <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="bg-amber-500/10 text-amber-700 border-amber-500/20">Overtime</Badge>
                          <span className="font-semibold text-sm">{o.employee?.firstName} {o.employee?.lastName}</span>
                        </div>
                        <p className="text-sm text-foreground">{safeFormatDate(o.overtimeDate)} — {Number(o.hoursRequested || 0)}h</p>
                      </div>
                      <div className="flex items-center gap-2 self-end md:self-center">
                        <Button size="sm" variant="outline" className="min-h-11 px-4 text-rose-600 border-rose-200" onClick={() => openDecisionModal("overtime", "reject", o.id, "Overtime Request")}>
                          <X className="h-4 w-4 mr-1" /> Reject
                        </Button>
                        <Button size="sm" className="min-h-11 px-4 bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => openDecisionModal("overtime", "approve", o.id, "Overtime Request")}>
                          <Check className="h-4 w-4 mr-1" /> Approve
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}

              {/* Expense Claims */}
              {(entityFilter === "all" || entityFilter === "expense") &&
                filteredExpenses.map((ex) => (
                  <Card key={`exp-${ex.id}`} className="hover:border-primary/40 transition-colors">
                    <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 border-emerald-500/20">Expense</Badge>
                          <span className="font-semibold text-sm">{ex.employee?.firstName} {ex.employee?.lastName}</span>
                        </div>
                        <p className="text-sm text-foreground">{ex.title || ex.claimCode} — {Number(ex.amount || 0).toLocaleString()}</p>
                      </div>
                      <div className="flex items-center gap-2 self-end md:self-center">
                        <Button size="sm" variant="outline" className="min-h-11 px-4 text-rose-600 border-rose-200" onClick={() => openDecisionModal("expense", "reject", ex.id, "Expense Claim")}>
                          <X className="h-4 w-4 mr-1" /> Reject
                        </Button>
                        <Button size="sm" className="min-h-11 px-4 bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => openDecisionModal("expense", "approve", ex.id, "Expense Claim")}>
                          <Check className="h-4 w-4 mr-1" /> Approve
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}

              {entityFilter === "all" &&
                filteredPlatform.map((item) => (
                  <Card key={`platform-${item.id}`} className="hover:border-primary/40 transition-colors">
                    <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="bg-sky-500/10 text-sky-600 border-sky-500/20">
                            {item.entityType || "Workflow"}
                          </Badge>
                          <span className="font-semibold text-sm">{item.title || item.entityId}</span>
                        </div>
                        {item.notes && <p className="text-xs text-muted-foreground">{item.notes}</p>}
                      </div>
                      <div className="flex items-center gap-2 self-end md:self-center">
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200"
                          onClick={() => openDecisionModal("generic", "reject", item.id, item.entityType || "Workflow")}
                        >
                          <X className="h-4 w-4 mr-1" />
                          Reject
                        </Button>
                        <Button
                          size="sm"
                          className="bg-emerald-600 hover:bg-emerald-700 text-white"
                          onClick={() => openDecisionModal("generic", "approve", item.id, item.entityType || "Workflow")}
                        >
                          <Check className="h-4 w-4 mr-1" />
                          Approve
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="submitted" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">My Submitted Requests</CardTitle>
              <CardDescription>
                Track the status of approval requests you have initiated across leaves, expense claims, and profile changes.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {submittedRequests.length === 0 ? (
                <p className="text-sm text-muted-foreground py-6 text-center">
                  No workflow approval requests submitted yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {submittedRequests.map((req: any) => (
                    <button
                      type="button"
                      key={req.id}
                      onClick={() => setStatusPreviewReq(req)}
                      className="w-full text-left flex items-center justify-between rounded-xl border border-border/80 p-3 text-xs hover:bg-muted/40 transition-colors cursor-pointer"
                    >
                      <div>
                        <p className="font-semibold text-foreground">{req.entityType || "Workflow Request"}</p>
                        <p className="text-muted-foreground">{req.notes || req.entityId}</p>
                      </div>
                      <Badge variant="outline" className="uppercase text-[10px]">{req.status}</Badge>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="text-base">Approval Decision History ({filteredHistory.length})</CardTitle>
                <CardDescription>
                  Audit trail of approved, rejected, and returned requests grouped by month & year.
                </CardDescription>
              </div>
              <MonthYearFilterBar
                yearFilter={historyYearFilter}
                monthFilter={historyMonthFilter}
                availableYears={historyAvailableYears}
                onYearChange={(yr) => {
                  setHistoryYearFilter(yr);
                  setHistoryPage(1);
                }}
                onMonthChange={(mo) => {
                  setHistoryMonthFilter(mo);
                  setHistoryPage(1);
                }}
              />
            </CardHeader>
            <CardContent className="space-y-4">
              {groupedHistory.length === 0 ? (
                <p className="text-sm text-muted-foreground py-6 text-center">
                  No approved or rejected items match the selected filter.
                </p>
              ) : (
                <div className="space-y-4">
                  {groupedHistory.map((group) => (
                    <div key={group.key} className="space-y-2">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          {group.label}
                        </span>
                        <span className="text-[11px] text-muted-foreground tabular-nums">
                          {group.items.length} {group.items.length === 1 ? "item" : "items"}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {group.items.map((item: any) => (
                          <div
                            key={item.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-border/80 p-3 text-xs"
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <Badge variant="outline" className="text-[10px]">
                                  {item.type}
                                </Badge>
                                <span className="font-semibold text-foreground">{item.employeeName}</span>
                                {item.employeeCode ? (
                                  <span className="text-muted-foreground">({item.employeeCode})</span>
                                ) : null}
                              </div>
                              <p className="text-muted-foreground">{item.summary}</p>
                              {item.comments ? (
                                <p className="italic text-foreground/90">"{item.comments}"</p>
                              ) : null}
                            </div>
                            <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                              <Badge
                                variant={
                                  item.status === "APPROVED"
                                    ? "success"
                                    : item.status === "REJECTED"
                                    ? "destructive"
                                    : "warning"
                                }
                                className="text-[10px]"
                              >
                                {item.status}
                              </Badge>
                              {item.decidedAt ? (
                                <span className="text-[11px] text-muted-foreground">
                                  {safeFormatDate(item.decidedAt, "MMM d, yyyy h:mm a")}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <TablePaginationBar
                page={safeHistoryPage}
                pageSize={historyPageSize}
                totalItems={filteredHistory.length}
                onPageChange={setHistoryPage}
                onPageSizeChange={(nextSize) => {
                  setHistoryPageSize(nextSize);
                  setHistoryPage(1);
                }}
                pageSizeOptions={[10, 15, 25]}
                itemLabel="history records"
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Animated Liquid Glass Decision Modal (Approve / Reject + Stamped Result) */}
      <ApprovalStatusCardModal
        open={decisionModal.isOpen}
        onOpenChange={(open) => !open && closeDecisionModal()}
        state={decisionCompleted || (decisionModal.action === "approve" ? "approved" : "rejected")}
        title={
          decisionCompleted === "approved"
            ? "Application approved"
            : decisionCompleted === "rejected"
            ? "Application rejected"
            : decisionModal.action === "approve"
            ? "Approve request"
            : "Reject request"
        }
        subtitle={
          decisionCompleted === "approved"
            ? `${decisionModal.title} has been approved and synced.`
            : decisionCompleted === "rejected"
            ? `${decisionModal.title} was rejected and the employee has been notified.`
            : `${decisionModal.title}. Add review remarks or reasons for this decision.`
        }
        primaryLabel={
          decisionCompleted
            ? "Done"
            : decisionModal.action === "approve"
            ? "Confirm Approval"
            : "Confirm Rejection"
        }
        primaryVariant={
          decisionCompleted
            ? "dark"
            : decisionModal.action === "approve"
            ? "approve"
            : "reject"
        }
        primaryLoading={isSubmitting}
        primaryDisabled={
          !decisionCompleted &&
          (isSubmitting || (decisionModal.action === "reject" && !decisionComments.trim()))
        }
        secondaryLabel={decisionCompleted ? undefined : "Cancel"}
        onSecondaryClick={closeDecisionModal}
        onPrimaryClick={() => {
          if (decisionCompleted) {
            closeDecisionModal();
            return;
          }
          handleExecuteDecision();
        }}
      >
        {!decisionCompleted ? (
          <div className="space-y-2">
            <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              {decisionModal.action === "approve" ? "Approval Remarks (Optional)" : "Rejection Reason (Required)"}
            </label>
            <Textarea
              rows={3}
              className="rounded-2xl"
              placeholder={
                decisionModal.action === "approve"
                  ? "e.g., Approved as per discussion"
                  : "e.g., Insufficient staffing during this window"
              }
              value={decisionComments}
              onChange={(e) => setDecisionComments(e.target.value)}
            />
          </div>
        ) : undefined}
      </ApprovalStatusCardModal>

      {/* Submitted Request Animated Status Popup (Pending / Approved / Rejected) */}
      <ApprovalStatusCardModal
        open={Boolean(statusPreviewReq)}
        onOpenChange={(open) => !open && setStatusPreviewReq(null)}
        state={resolveApprovalVisualState(statusPreviewReq?.status)}
        title={
          resolveApprovalVisualState(statusPreviewReq?.status) === "approved"
            ? "Application approved"
            : resolveApprovalVisualState(statusPreviewReq?.status) === "rejected"
            ? "Application rejected"
            : "Application pending"
        }
        subtitle={
          statusPreviewReq
            ? statusPreviewReq.notes || `Status update for ${statusPreviewReq.entityType || "your application"}.`
            : undefined
        }
        metaPill={statusPreviewReq?.entityType || undefined}
        primaryLabel="Done"
        onPrimaryClick={() => setStatusPreviewReq(null)}
      />
    </div>
  );
}

export default MeApprovalsPage;
