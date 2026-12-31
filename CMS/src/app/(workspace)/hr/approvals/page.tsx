"use client";

import { Fragment, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard, StatsOverviewGrid } from "@/components/ui/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  ApprovalStatusCardModal,
  ApprovalStatusHeroStage,
  resolveApprovalVisualState,
  type ApprovalVisualState,
} from "@/components/approvals/approval-status-card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  FileCheck,
  MessageSquareWarning,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import {
  MonthYearFilterBar,
  TablePaginationBar,
  extractAvailableYears,
  groupItemsByMonthYear,
  matchesMonthYearFilter,
} from "@/components/ui/month-year-pagination";

type InboxCategory = "All" | "Approvals" | "Requests" | "Alerts";

const CHANGE_CHECKLIST_OPTIONS = [
  "Overtime entries mismatch signed timesheet",
  "Bank account / IFSC incomplete",
  "Team shift coverage drops below minimum",
  "Supporting attachment / proof missing",
];

const PENDING_STATUSES = new Set([
  "PENDING",
  "SUBMITTED",
  "DRAFT",
  "UNDER_REVIEW",
  "ATTENTION",
  "OPEN",
  "IN_PROGRESS",
  "ESCALATED",
  "REOPENED",
  "PENDING_MANAGER",
  "PENDING_PEER",
]);

function isItemActionable(item: any): boolean {
  if (!item || item.source === "alert") return false;
  const st = String(item.status || "").toUpperCase();
  if (item.source === "shift_swap" && st === "PENDING_PEER") return false;
  if (item.actionable === false) return false;
  if (item.source === "helpdesk_ticket") {
    return ["OPEN", "IN_PROGRESS", "PENDING", "ESCALATED", "REOPENED"].includes(st);
  }
  return [
    "PENDING",
    "SUBMITTED",
    "DRAFT",
    "UNDER_REVIEW",
    "PENDING_MANAGER",
    "CORRECTION_REQUESTED",
    "CHANGES_REQUESTED",
  ].includes(st);
}

function supportsChangesAction(source: string): boolean {
  return source !== "leave" && source !== "workflow";
}

function HrApprovalsPage() {
  const queryClient = useQueryClient();
  const [categoryTab, setCategoryTab] = useState<InboxCategory>("All");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [yearFilter, setYearFilter] = useState<string>("ALL");
  const [monthFilter, setMonthFilter] = useState<string>("ALL");
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(15);
  const [search, setSearch] = useState("");
  const [selectedItem, setSelectedItem] = useState<any | null>(null);

  const [decisionModal, setDecisionModal] = useState<{
    isOpen: boolean;
    action: "approve" | "reject" | "changes";
    source: string;
    id: string;
    title: string;
    profileChange?: any;
  }>({
    isOpen: false,
    action: "approve",
    source: "workflow",
    id: "",
    title: "",
  });
  const [decisionComments, setDecisionComments] = useState("");
  const [checklist, setChecklist] = useState<string[]>([]);
  const [decisionCompleted, setDecisionCompleted] = useState<ApprovalVisualState | null>(null);
  const [statusPreviewItem, setStatusPreviewItem] = useState<any | null>(null);

  const {
    data: unifiedData = { items: [] },
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<{
    items: any[];
  }>({
    queryKey: ["lumen-unified-inbox"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/figma-suite/inbox/unified");
      const items = res?.items || res?.data?.items || [];
      return { items };
    },
  });

  const unifiedItems = unifiedData.items;

  const decisionMutation = useMutation({
    mutationFn: async ({
      source,
      id,
      action,
      comment,
      items,
    }: {
      source: string;
      id: string;
      action: "approve" | "reject" | "changes";
      comment?: string;
      items?: string[];
    }) => {
      return await api.post(`/api/v1/figma-suite/inbox/unified/${source}/${id}/decision`, {
        action,
        comment,
        checklist: items,
      });
    },
    onSuccess: (_, vars) => {
      const nextStatus =
        vars.action === "approve"
          ? "APPROVED"
          : vars.action === "changes"
          ? vars.source === "profile_change"
            ? "CORRECTION_REQUESTED"
            : "CHANGES_REQUESTED"
          : "REJECTED";
      toast.success(
        vars.action === "approve"
          ? "Approved — record & log retained in Approvals Center"
          : vars.action === "changes"
          ? "Changes requested and logged"
          : "Rejected — record & log retained in Approvals Center"
      );
      queryClient.invalidateQueries({ queryKey: ["lumen-unified-inbox"] });
      setDecisionCompleted(
        vars.action === "approve" ? "approved" : vars.action === "reject" ? "rejected" : "pending"
      );
      // Keep inspected item open and updated in-place so decision history remains visible immediately
      setSelectedItem((prev: any | null) =>
        prev && prev.id === vars.id && prev.source === vars.source
          ? {
              ...prev,
              status: nextStatus,
              decidedAt: new Date().toISOString(),
              decisionComment: vars.comment || prev.decisionComment,
            }
          : prev
      );
    },
    onError: (err: any) => toast.error(err?.message || "Failed to execute decision"),
  });

  function openDecisionModal(action: "approve" | "reject" | "changes", item: any) {
    setDecisionCompleted(null);
    setDecisionModal({
      isOpen: true,
      action,
      source: item.source,
      id: item.id,
      title: item.title,
      profileChange: item.profileChange,
    });
    setDecisionComments("");
    setChecklist([]);
  }

  function closeDecisionModal() {
    setDecisionCompleted(null);
    setDecisionModal({ isOpen: false, action: "approve", source: "workflow", id: "", title: "" });
    setDecisionComments("");
    setChecklist([]);
  }

  const availableYears = useMemo(
    () => extractAvailableYears(unifiedItems.map((i: any) => i.createdAt)),
    [unifiedItems]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return unifiedItems.filter((item: any) => {
      if (categoryTab !== "All" && item.category !== categoryTab) return false;
      if (statusFilter !== "ALL") {
        if (statusFilter === "PENDING" && !PENDING_STATUSES.has(String(item.status || "").toUpperCase())) {
          return false;
        }
        if (
          statusFilter === "CHANGES" &&
          !["CHANGES_REQUESTED", "CORRECTION_REQUESTED"].includes(item.status)
        ) {
          return false;
        }
        if (statusFilter !== "PENDING" && statusFilter !== "CHANGES" && item.status !== statusFilter) return false;
      }
      if (!matchesMonthYearFilter(item.createdAt, yearFilter, monthFilter)) return false;
      if (!q) return true;
      return (
        String(item.title || "").toLowerCase().includes(q) ||
        String(item.subtitle || "").toLowerCase().includes(q) ||
        String(item.module || "").toLowerCase().includes(q) ||
        String(item.department || "").toLowerCase().includes(q)
      );
    });
  }, [unifiedItems, categoryTab, statusFilter, yearFilter, monthFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const paginatedItems = useMemo(
    () => filteredItems.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredItems, safePage, pageSize]
  );
  const groupedPaginatedItems = useMemo(
    () => groupItemsByMonthYear(paginatedItems, (item: any) => item.createdAt),
    [paginatedItems]
  );

  const counts = useMemo(() => {
    const pending = unifiedItems.filter((i: any) =>
      PENDING_STATUSES.has(String(i.status || "").toUpperCase())
    ).length;
    const approved = unifiedItems.filter((i: any) => ["APPROVED", "RESOLVED"].includes(String(i.status || "").toUpperCase())).length;
    const rejected = unifiedItems.filter((i: any) => ["REJECTED", "CLOSED"].includes(String(i.status || "").toUpperCase())).length;
    const alerts = unifiedItems.filter((i: any) => i.category === "Alerts").length;
    return { total: unifiedItems.length, pending, approved, rejected, alerts };
  }, [unifiedItems]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Unified Decision Inbox & Approvals"
        description="Consolidated queue across Time Off, Attendance Corrections, Shift Swaps, Payroll Runs, Profile Change Requests, Offers, Compliance Alerts, and permanent decision logs."
      />

      {/* Unified Category Filter Tabs (Profile Change Requests merged directly under Requests / All) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 bg-muted/40 p-1 rounded-lg border border-border/60">
          {(["All", "Approvals", "Requests", "Alerts"] as InboxCategory[]).map((tab) => {
            const tabCount =
              tab === "All"
                ? unifiedItems.length
                : unifiedItems.filter((i: any) => i.category === tab).length;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setCategoryTab(tab);
                  setPage(1);
                }}
                className={cn(
                  "px-3 py-1.5 rounded-md text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer",
                  categoryTab === tab ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span>{tab}</span>
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4">
                  {tabCount}
                </Badge>
              </button>
            );
          })}
        </div>
      </div>

      <StatsOverviewGrid>
        <StatCard label="Pending Actions" value={counts.pending} icon={Clock} variant="warning" />
        <StatCard label="Approved (Retained)" value={counts.approved} icon={CheckCircle2} variant="success" />
        <StatCard label="Rejected (Retained)" value={counts.rejected} icon={XCircle} variant="rose" />
        <StatCard label="Total Stream & Logs" value={counts.total} icon={ShieldCheck} variant="info" />
      </StatsOverviewGrid>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <Card className="xl:col-span-8 border-border/80">
          <CardHeader className="pb-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-muted-foreground">
                Showing {filteredItems.length} item(s) in {categoryTab} (all decisions retained)
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(["ALL", "PENDING", "APPROVED", "REJECTED", "CHANGES"] as const).map((st) => (
                  <Button
                    key={st}
                    size="xs"
                    variant={statusFilter === st ? "default" : "outline"}
                    onClick={() => {
                      setStatusFilter(st);
                      setPage(1);
                    }}
                  >
                    {st === "CHANGES" ? "CHANGES REQUESTED" : st}
                  </Button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by employee, module (Time Off, Profile Changes, Payroll, Offers) or department..."
                  className="pl-8 text-xs"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <MonthYearFilterBar
                yearFilter={yearFilter}
                monthFilter={monthFilter}
                availableYears={availableYears}
                onYearChange={(yr) => {
                  setYearFilter(yr);
                  setPage(1);
                }}
                onMonthChange={(mo) => {
                  setMonthFilter(mo);
                  setPage(1);
                }}
              />
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <div className="overflow-x-auto border-t border-border/60">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Module</TableHead>
                    <TableHead>Item & Summary</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Date / Log</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-32 text-center text-xs text-muted-foreground">
                        Loading unified approval stream...
                      </TableCell>
                    </TableRow>
                  ) : isError ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-32 text-center text-xs text-destructive space-y-2">
                        <p>{(error as any)?.message || "Failed to load unified approval inbox."}</p>
                        <Button size="sm" variant="outline" className="min-h-11" onClick={() => refetch()}>
                          Retry
                        </Button>
                      </TableCell>
                    </TableRow>
                  ) : filteredItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-32 text-center text-xs text-muted-foreground">
                        No items match the selected filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    groupedPaginatedItems.map((group) => (
                      <Fragment key={group.key}>
                        <TableRow className="bg-muted/30 hover:bg-muted/30">
                          <TableCell colSpan={5} className="py-1.5 px-4">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                {group.label}
                              </span>
                              <span className="text-[11px] text-muted-foreground tabular-nums">
                                {group.items.length} {group.items.length === 1 ? "item" : "items"}
                              </span>
                            </div>
                          </TableCell>
                        </TableRow>
                        {group.items.map((item) => {
                          const canAct = isItemActionable(item);
                          const awaitingPeer = item.source === "shift_swap" && String(item.status || "").toUpperCase() === "PENDING_PEER";
                          return (
                            <TableRow
                              key={`${item.source}-${item.id}`}
                              className={cn(
                                "cursor-pointer hover:bg-muted/40 transition-colors",
                                selectedItem?.id === item.id && selectedItem?.source === item.source && "bg-primary/5"
                              )}
                              onClick={() => setSelectedItem(item)}
                            >
                              <TableCell>
                                <Badge variant="outline" className="text-[10px]">
                                  {item.module}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <p className="text-xs font-semibold text-foreground">{item.title}</p>
                                <p className="text-[11px] text-muted-foreground">{item.subtitle}</p>
                              </TableCell>
                              <TableCell>
                                <Badge
                                  variant={
                                    item.status === "APPROVED" || item.status === "RESOLVED"
                                      ? "success"
                                      : item.status === "REJECTED" || item.status === "CLOSED"
                                      ? "destructive"
                                      : "warning"
                                  }
                                  className="text-[10px]"
                                >
                                  {item.status}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                <div>{item.createdAt ? format(new Date(item.createdAt), "MMM d, yyyy") : "Today"}</div>
                                {item.decidedBy ? (
                                  <div className="text-[10px] text-muted-foreground/80 truncate max-w-[130px]">
                                    By {item.decidedBy}
                                  </div>
                                ) : null}
                              </TableCell>
                              <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                                {canAct ? (
                                  <div className="inline-flex items-center gap-1">
                                    {supportsChangesAction(item.source) && (
                                      <Button size="xs" variant="outline" onClick={() => openDecisionModal("changes", item)} title="Request Changes">
                                        <MessageSquareWarning className="size-3.5 text-amber-600" />
                                      </Button>
                                    )}
                                    <Button size="xs" variant="outline" onClick={() => openDecisionModal("reject", item)} title="Reject">
                                      <X className="size-3.5 text-rose-600" />
                                    </Button>
                                    <Button size="xs" onClick={() => openDecisionModal("approve", item)} title="Approve">
                                      <Check className="size-3.5" />
                                    </Button>
                                  </div>
                                ) : awaitingPeer ? (
                                  <Badge variant="outline" className="text-[10px] text-muted-foreground">
                                    Awaiting Peer
                                  </Badge>
                                ) : (
                                  <Button size="xs" variant="ghost" onClick={() => setSelectedItem(item)}>
                                    Inspect Log
                                  </Button>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </Fragment>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
            <TablePaginationBar
              page={safePage}
              pageSize={pageSize}
              totalItems={filteredItems.length}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
              pageSizeOptions={[10, 15, 25, 50]}
              itemLabel="approvals"
            />
          </CardContent>
        </Card>

        {/* Detail + Approval Chain Inspector */}
        <Card className="xl:col-span-4 border-border/80">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <FileCheck className="size-4 text-primary" /> Decision & Approval Chain
            </CardTitle>
            <CardDescription className="text-xs">Select any row to inspect details, profile diffs, and permanent decision logs.</CardDescription>
          </CardHeader>
          <CardContent>
            {!selectedItem ? (
              <div className="space-y-4">
                <ApprovalStatusHeroStage state="pending" compact />
                <p className="text-xs text-muted-foreground text-center px-3">
                  Select any request, profile change, or alert to inspect context, review diffs, and view or record decisions.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <ApprovalStatusHeroStage
                  state={resolveApprovalVisualState(selectedItem.status)}
                  compact
                />
                <div className="p-3 rounded-xl bg-muted/30 border border-border/70 space-y-1">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <Badge variant="soft" className="text-[10px]">
                      {selectedItem.module} · {selectedItem.department}
                    </Badge>
                    <button
                      type="button"
                      onClick={() => setStatusPreviewItem(selectedItem)}
                      className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                    >
                      Status Card
                    </button>
                  </div>
                  <p className="text-sm font-bold text-foreground">{selectedItem.title}</p>
                  <p className="text-xs text-muted-foreground">{selectedItem.subtitle}</p>
                  <p className="text-xs text-foreground pt-2">{selectedItem.reason}</p>
                </div>

                {/* Inline Diff Viewer for Profile Change Requests */}
                {selectedItem.source === "profile_change" && selectedItem.profileChange?.newValues && (
                  <div className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Requested Profile Changes
                    </p>
                    <div className="space-y-1.5">
                      {Object.keys(selectedItem.profileChange.newValues).map((field) => {
                        const prevVal = selectedItem.profileChange.oldValues?.[field];
                        const nextVal = selectedItem.profileChange.newValues?.[field];
                        return (
                          <div key={field} className="text-xs rounded-lg border border-border/50 bg-background p-2 space-y-0.5">
                            <span className="font-semibold capitalize text-muted-foreground">
                              {field.replace(/([A-Z])/g, " $1").trim()}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="line-through text-rose-500">
                                {prevVal !== undefined && prevVal !== null && prevVal !== "" ? String(prevVal) : "(Empty)"}
                              </span>
                              <ArrowRight className="size-3 text-muted-foreground" />
                              <span className="font-semibold text-emerald-600">
                                {nextVal !== undefined && nextVal !== null && nextVal !== "" ? String(nextVal) : "(Cleared)"}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Decision Log Record for Reviewed Items */}
                {(selectedItem.decidedAt || selectedItem.decidedBy || selectedItem.decisionComment || ["APPROVED", "REJECTED"].includes(selectedItem.status)) && (
                  <div className="space-y-1 rounded-xl border border-border/70 bg-muted/20 p-3 text-xs">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Permanent Decision Log
                    </p>
                    <p className="font-semibold text-foreground">
                      Status: {selectedItem.status}
                    </p>
                    {selectedItem.decidedBy ? (
                      <p className="text-muted-foreground">Reviewed by: {selectedItem.decidedBy}</p>
                    ) : null}
                    {selectedItem.decidedAt ? (
                      <p className="text-muted-foreground">
                        Logged at: {format(new Date(selectedItem.decidedAt), "MMM d, yyyy h:mm a")}
                      </p>
                    ) : null}
                    {selectedItem.decisionComment ? (
                      <p className="text-foreground italic pt-1">"{selectedItem.decisionComment}"</p>
                    ) : null}
                  </div>
                )}

                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Approval Chain</p>
                  {(selectedItem.approvalChain || []).map((step: string, i: number) => (
                    <div key={i} className="flex items-center gap-2 text-xs p-2 rounded border border-border/60">
                      <span className="h-5 w-5 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-[10px]">
                        {i + 1}
                      </span>
                      <span className="font-medium text-foreground">{step}</span>
                      {i < selectedItem.approvalChain.length - 1 && <ArrowRight className="size-3 text-muted-foreground ml-auto" />}
                    </div>
                  ))}
                </div>

                {isItemActionable(selectedItem) && (
                  <div className={cn("grid gap-2 pt-2", supportsChangesAction(selectedItem.source) ? "grid-cols-3" : "grid-cols-2")}>
                    {supportsChangesAction(selectedItem.source) && (
                      <Button size="sm" variant="outline" className="min-h-11" onClick={() => openDecisionModal("changes", selectedItem)}>
                        Changes
                      </Button>
                    )}
                    <Button size="sm" variant="destructive" className="min-h-11" onClick={() => openDecisionModal("reject", selectedItem)}>
                      Reject
                    </Button>
                    <Button size="sm" className="min-h-11" onClick={() => openDecisionModal("approve", selectedItem)}>
                      Approve
                    </Button>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Animated Liquid Glass Decision Modal (Approve / Reject / Request Changes + Stamped Result) */}
      <ApprovalStatusCardModal
        open={decisionModal.isOpen}
        onOpenChange={(open) => !open && closeDecisionModal()}
        state={
          decisionCompleted ||
          (decisionModal.action === "approve"
            ? "approved"
            : decisionModal.action === "reject"
            ? "rejected"
            : "pending")
        }
        title={
          decisionCompleted === "approved"
            ? "Application approved"
            : decisionCompleted === "rejected"
            ? "Application rejected"
            : decisionCompleted === "pending"
            ? "Changes requested"
            : decisionModal.action === "approve"
            ? "Approve application"
            : decisionModal.action === "changes"
            ? "Request changes"
            : "Reject application"
        }
        subtitle={
          decisionCompleted === "approved"
            ? `${decisionModal.title} has been approved and logged in Master HRMS.`
            : decisionCompleted === "rejected"
            ? `${decisionModal.title} was declined and the requester has been notified.`
            : decisionCompleted === "pending"
            ? `Your change checklist was returned for ${decisionModal.title}.`
            : decisionModal.title
        }
        primaryLabel={
          decisionCompleted
            ? "Done"
            : decisionModal.action === "approve"
            ? "Approve"
            : decisionModal.action === "reject"
            ? "Reject"
            : "Send Request"
        }
        primaryVariant={
          decisionCompleted
            ? "dark"
            : decisionModal.action === "approve"
            ? "approve"
            : decisionModal.action === "reject"
            ? "reject"
            : "dark"
        }
        primaryLoading={decisionMutation.isPending}
        primaryDisabled={
          !decisionCompleted &&
          (decisionMutation.isPending ||
            (decisionModal.action === "reject" && !decisionComments.trim()) ||
            (decisionModal.action === "changes" &&
              decisionModal.source === "profile_change" &&
              !decisionComments.trim() &&
              checklist.length === 0))
        }
        secondaryLabel={decisionCompleted ? undefined : "Cancel"}
        onSecondaryClick={closeDecisionModal}
        onPrimaryClick={() => {
          if (decisionCompleted) {
            closeDecisionModal();
            return;
          }
          decisionMutation.mutate({
            source: decisionModal.source,
            id: decisionModal.id,
            action: decisionModal.action,
            comment: decisionComments,
            items: checklist,
          });
        }}
      >
        {!decisionCompleted ? (
          <div className="space-y-3">
            {decisionModal.source === "profile_change" && decisionModal.profileChange?.newValues && (
              <div className="space-y-1.5 rounded-2xl border border-border/70 bg-muted/30 p-3 max-h-40 overflow-y-auto">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Requested Profile Diff
                </p>
                {Object.keys(decisionModal.profileChange.newValues).map((field) => {
                  const prevVal = decisionModal.profileChange.oldValues?.[field];
                  const nextVal = decisionModal.profileChange.newValues?.[field];
                  return (
                    <div key={field} className="text-xs flex flex-wrap items-center gap-1.5">
                      <span className="font-medium capitalize text-muted-foreground">
                        {field.replace(/([A-Z])/g, " $1").trim()}:
                      </span>
                      <span className="line-through text-rose-500">
                        {prevVal !== undefined && prevVal !== null && prevVal !== "" ? String(prevVal) : "(Empty)"}
                      </span>
                      <ArrowRight className="size-3 text-muted-foreground" />
                      <span className="font-semibold text-emerald-600">
                        {nextVal !== undefined && nextVal !== null && nextVal !== "" ? String(nextVal) : "(Cleared)"}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
            {decisionModal.action === "changes" && (
              <div className="space-y-2 rounded-2xl border border-border/70 bg-muted/30 p-3">
                <p className="text-xs font-semibold text-foreground">What needs another look?</p>
                {CHANGE_CHECKLIST_OPTIONS.map((opt) => (
                  <label key={opt} className="flex items-center gap-2 text-xs cursor-pointer">
                    <Checkbox
                      checked={checklist.includes(opt)}
                      onCheckedChange={(chk) =>
                        setChecklist((prev) => (chk ? [...prev, opt] : prev.filter((x) => x !== opt)))
                      }
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
            )}
            <Textarea
              rows={3}
              className="rounded-2xl"
              placeholder={
                decisionModal.action === "reject"
                  ? "Provide a clear reason for rejection (required)..."
                  : decisionModal.action === "changes" && decisionModal.source === "profile_change"
                  ? "Provide correction remarks or select a checklist item above (required)..."
                  : "Add optional administrative remarks..."
              }
              value={decisionComments}
              onChange={(e) => setDecisionComments(e.target.value)}
            />
          </div>
        ) : undefined}
      </ApprovalStatusCardModal>

      {/* Application Status Popup Card (matching reference screenshot for Pending / Approved / Rejected) */}
      <ApprovalStatusCardModal
        open={Boolean(statusPreviewItem)}
        onOpenChange={(open) => !open && setStatusPreviewItem(null)}
        state={resolveApprovalVisualState(statusPreviewItem?.status)}
        title={
          resolveApprovalVisualState(statusPreviewItem?.status) === "approved"
            ? "Application approved"
            : resolveApprovalVisualState(statusPreviewItem?.status) === "rejected"
            ? "Application rejected"
            : "Application pending"
        }
        subtitle={
          statusPreviewItem
            ? `${statusPreviewItem.title}${statusPreviewItem.reason ? ` — ${statusPreviewItem.reason}` : ""}`
            : undefined
        }
        metaPill={
          statusPreviewItem
            ? [statusPreviewItem.module, statusPreviewItem.department].filter(Boolean).join(" · ")
            : undefined
        }
        primaryLabel="Done"
        onPrimaryClick={() => setStatusPreviewItem(null)}
      />
    </div>
  );
}

export default HrApprovalsPage;
