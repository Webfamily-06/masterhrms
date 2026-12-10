"use client";

import { useMemo, useState } from "react";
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
  AlertCircle,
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

type InboxCategory = "All" | "Approvals" | "Requests" | "Alerts";

const CHANGE_CHECKLIST_OPTIONS = [
  "Overtime entries mismatch signed timesheet",
  "Bank account / IFSC incomplete",
  "Team shift coverage drops below minimum",
  "Supporting attachment / proof missing",
];

function HrApprovalsPage() {
  const queryClient = useQueryClient();
  const [categoryTab, setCategoryTab] = useState<InboxCategory>("All");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [selectedItem, setSelectedItem] = useState<any | null>(null);

  const [decisionModal, setDecisionModal] = useState<{
    isOpen: boolean;
    action: "approve" | "reject" | "changes";
    source: string;
    id: string;
    title: string;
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

  const { data: unifiedItems = [], isLoading } = useQuery<any[]>({
    queryKey: ["lumen-unified-inbox"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/api/v1/figma-suite/inbox/unified");
        return res?.items || res?.data?.items || [];
      } catch {
        return [];
      }
    },
  });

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
      toast.success(
        vars.action === "approve"
          ? "Approved and logged"
          : vars.action === "changes"
          ? "Changes requested"
          : "Request rejected"
      );
      queryClient.invalidateQueries({ queryKey: ["lumen-unified-inbox"] });
      setDecisionCompleted(
        vars.action === "approve" ? "approved" : vars.action === "reject" ? "rejected" : "pending"
      );
      setSelectedItem(null);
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

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return unifiedItems.filter((item: any) => {
      if (categoryTab !== "All" && item.category !== categoryTab) return false;
      if (statusFilter !== "ALL") {
        if (statusFilter === "PENDING" && !["PENDING", "DRAFT", "UNDER_REVIEW", "ATTENTION", "PENDING_PEER"].includes(item.status)) {
          return false;
        }
        if (statusFilter !== "PENDING" && item.status !== statusFilter) return false;
      }
      if (!q) return true;
      return (
        String(item.title || "").toLowerCase().includes(q) ||
        String(item.module || "").toLowerCase().includes(q) ||
        String(item.department || "").toLowerCase().includes(q)
      );
    });
  }, [unifiedItems, categoryTab, statusFilter, search]);

  const counts = useMemo(() => {
    const pending = unifiedItems.filter((i: any) =>
      ["PENDING", "DRAFT", "UNDER_REVIEW", "ATTENTION", "PENDING_PEER"].includes(i.status)
    ).length;
    const approved = unifiedItems.filter((i: any) => i.status === "APPROVED").length;
    const alerts = unifiedItems.filter((i: any) => i.category === "Alerts").length;
    return { total: unifiedItems.length, pending, approved, alerts };
  }, [unifiedItems]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Unified Decision Inbox & Approvals"
        description="Consolidated queue across Time Off, Attendance Corrections, Shift Swaps, Payroll Runs, Offers, and Compliance Alerts."
      />

      <StatsOverviewGrid>
        <StatCard label="Pending Actions" value={counts.pending} icon={Clock} variant="warning" />
        <StatCard label="Compliance Alerts" value={counts.alerts} icon={AlertCircle} variant="rose" />
        <StatCard label="Approved Items" value={counts.approved} icon={CheckCircle2} variant="success" />
        <StatCard label="Total Inbox Stream" value={counts.total} icon={ShieldCheck} variant="info" />
      </StatsOverviewGrid>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <Card className="xl:col-span-8 border-border/80">
          <CardHeader className="pb-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-muted/40 p-1 rounded-lg">
                {(["All", "Approvals", "Requests", "Alerts"] as InboxCategory[]).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setCategoryTab(tab)}
                    className={cn(
                      "px-3 py-1 rounded-md text-xs font-semibold transition-colors",
                      categoryTab === tab ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                {(["ALL", "PENDING", "APPROVED", "REJECTED"] as const).map((st) => (
                  <Button
                    key={st}
                    size="xs"
                    variant={statusFilter === st ? "default" : "outline"}
                    onClick={() => setStatusFilter(st)}
                  >
                    {st}
                  </Button>
                ))}
              </div>
            </div>

            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by employee, module (Time Off, Payroll, Offers) or department..."
                className="pl-8 text-xs"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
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
                    <TableHead>Created</TableHead>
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
                  ) : filteredItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-32 text-center text-xs text-muted-foreground">
                        All clear — no items match the selected filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredItems.map((item) => {
                      const canAct =
                        item.source !== "alert" &&
                        ["PENDING", "DRAFT", "UNDER_REVIEW", "PENDING_PEER"].includes(item.status);
                      return (
                        <TableRow
                          key={`${item.source}-${item.id}`}
                          className={cn(
                            "cursor-pointer hover:bg-muted/40 transition-colors",
                            selectedItem?.id === item.id && "bg-primary/5"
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
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                            {item.createdAt ? format(new Date(item.createdAt), "MMM d") : "Today"}
                          </TableCell>
                          <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                            {canAct ? (
                              <div className="inline-flex items-center gap-1">
                                <Button size="xs" variant="outline" onClick={() => openDecisionModal("changes", item)} title="Request Changes">
                                  <MessageSquareWarning className="size-3.5 text-amber-600" />
                                </Button>
                                <Button size="xs" variant="outline" onClick={() => openDecisionModal("reject", item)} title="Reject">
                                  <X className="size-3.5 text-rose-600" />
                                </Button>
                                <Button size="xs" onClick={() => openDecisionModal("approve", item)} title="Approve">
                                  <Check className="size-3.5" />
                                </Button>
                              </div>
                            ) : (
                              <Button size="xs" variant="ghost" onClick={() => setSelectedItem(item)}>
                                Inspect
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        {/* Detail + Approval Chain Inspector */}
        <Card className="xl:col-span-4 border-border/80">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <FileCheck className="size-4 text-primary" /> Decision & Approval Chain
            </CardTitle>
            <CardDescription className="text-xs">Select any row to inspect approval steps and take action.</CardDescription>
          </CardHeader>
          <CardContent>
            {!selectedItem ? (
              <div className="space-y-4">
                <ApprovalStatusHeroStage state="pending" compact />
                <p className="text-xs text-muted-foreground text-center px-3">
                  Select a request or alert from the inbox to inspect context, preview status animation, and take action.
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

                {selectedItem.source !== "alert" && (
                  <div className="grid grid-cols-3 gap-2 pt-2">
                    <Button size="sm" variant="outline" onClick={() => openDecisionModal("changes", selectedItem)}>
                      Changes
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => openDecisionModal("reject", selectedItem)}>
                      Reject
                    </Button>
                    <Button size="sm" onClick={() => openDecisionModal("approve", selectedItem)}>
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
          (decisionMutation.isPending || (decisionModal.action === "reject" && !decisionComments.trim()))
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
