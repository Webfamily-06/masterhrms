"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import {
  KpiGridSkeleton,
  LiveDataTransition,
  TableSkeleton,
} from "@/components/ui/skeleton";
import { EmptyState } from "@/components/system-states/empty-state";
import { ExcelIcon, PdfIcon } from "@/components/ui/document-export-icons";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Edit2,
  Flag,
  IndianRupee,
  Loader2,
  MessageSquareWarning,
  Plus,
  Receipt,
  Search,
  Trash2,
} from "lucide-react";

interface ProjectOption {
  id: string;
  name: string;
  clientName?: string | null;
}

interface MilestoneRow {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  description: string;
  cost: number;
  status: string;
  dueDate: string | null;
  completedAt: string | null;
  clientApprovalStatus?: string | null;
  invoicedAt?: string | null;
  invoiceNo?: string | null;
}

const INR_FMT = {
  defaultCurrency: "INR",
  currencySymbol: "₹",
  showDecimals: false,
} as const;

function resolveApprovalBadge(m: MilestoneRow) {
  const approval = String(m.clientApprovalStatus || "").toLowerCase();
  if (approval === "approved" || approval === "signed_off") {
    return (
      <Badge variant="success" className="text-[10px] gap-1">
        <CheckCircle2 className="size-3" /> Approved
      </Badge>
    );
  }
  if (approval === "changes_requested" || approval === "rejected") {
    return (
      <Badge variant="warning" className="text-[10px] gap-1">
        <MessageSquareWarning className="size-3" /> Changes Requested
      </Badge>
    );
  }
  return (
    <Badge variant="soft" className="text-[10px] gap-1">
      <Clock className="size-3" /> Pending
    </Badge>
  );
}

export default function MilestonesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MilestoneRow | null>(null);
  const [deleting, setDeleting] = useState<MilestoneRow | null>(null);

  const [formProjectId, setFormProjectId] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formDesc, setFormDesc] = useState("");
  const [formCost, setFormCost] = useState("0");
  const [formDueDate, setFormDueDate] = useState("");
  const [formStatus, setFormStatus] = useState("pending");

  // 1. Fetch real projects
  const { data: projects = [], isLoading: projectsLoading } = useQuery<ProjectOption[]>({
    queryKey: ["milestones-hub-projects"],
    queryFn: async () => {
      const res: any = await api.get("/projects");
      const list = Array.isArray(res)
        ? res
        : res?.projects || res?.data?.projects || (Array.isArray(res?.data) ? res.data : []);
      return list.map((p: any) => ({
        id: String(p.id),
        name: String(p.name || "Untitled Project"),
        clientName: p.clientName || null,
      }));
    },
  });

  // 2. Fetch real milestones for selected project or across all projects
  const targetProjects = useMemo(() => {
    if (selectedProjectId === "all") return projects;
    return projects.filter((p) => p.id === selectedProjectId);
  }, [projects, selectedProjectId]);

  const { data: milestones = [], isLoading: milestonesLoading } = useQuery<MilestoneRow[]>({
    queryKey: ["milestones-hub-list", selectedProjectId, targetProjects.map((p) => p.id).join(",")],
    enabled: !projectsLoading && targetProjects.length > 0,
    queryFn: async () => {
      const results = await Promise.all(
        targetProjects.map(async (proj) => {
          try {
            const res: any = await api.get(`/projects/${proj.id}/milestones`);
            const rows = Array.isArray(res)
              ? res
              : Array.isArray(res?.milestones)
                ? res.milestones
                : Array.isArray(res?.data)
                  ? res.data
                  : [];
            return rows.map((m: any) => ({
              id: String(m.id),
              projectId: proj.id,
              projectName: proj.name,
              title: String(m.title || "Milestone"),
              description: String(m.description || ""),
              cost: Number(m.cost ?? 0),
              status: String(m.status || "pending").toLowerCase(),
              dueDate: m.dueDate || null,
              completedAt: m.completedAt || null,
              clientApprovalStatus: m.clientApprovalStatus || m.approvalStatus || null,
              invoicedAt: m.invoicedAt || null,
              invoiceNo: m.invoiceNo || m.saleInvoiceNo || null,
            }));
          } catch {
            return [];
          }
        })
      );
      return results.flat();
    },
  });

  const invalidateMilestones = () => {
    queryClient.invalidateQueries({ queryKey: ["milestones-hub-list"] });
    queryClient.invalidateQueries({ queryKey: ["live-project-dashboard"] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        title: formTitle.trim(),
        description: formDesc.trim() || undefined,
        cost: Number(formCost || 0),
        dueDate: formDueDate || null,
        status: formStatus,
      };
      if (editing) {
        return api.patch(`/projects/${editing.projectId}/milestones/${editing.id}`, payload);
      }
      return api.post(`/projects/${formProjectId}/milestones`, payload);
    },
    onSuccess: () => {
      toast.success(editing ? "Milestone updated." : "Milestone created.");
      setFormOpen(false);
      setEditing(null);
      invalidateMilestones();
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Failed to save milestone."),
  });

  const completeMutation = useMutation({
    mutationFn: async (m: MilestoneRow) =>
      api.patch(`/projects/${m.projectId}/milestones/${m.id}`, { status: "completed" }),
    onSuccess: () => {
      toast.success("Milestone marked completed.");
      invalidateMilestones();
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Failed to complete milestone."),
  });

  const deleteMutation = useMutation({
    mutationFn: async (m: MilestoneRow) =>
      api.delete(`/projects/${m.projectId}/milestones/${m.id}`),
    onSuccess: () => {
      toast.success("Milestone deleted.");
      setDeleting(null);
      invalidateMilestones();
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Failed to delete milestone."),
  });

  const createInvoiceMutation = useMutation({
    mutationFn: async (m: MilestoneRow) =>
      api.post(`/projects/${m.projectId}/milestones/${m.id}/create-invoice`, {
        amount: m.cost,
      }),
    onSuccess: (res: any) => {
      const invNo = res?.invoiceNo || res?.data?.invoiceNo;
      toast.success(invNo ? `Invoice ${invNo} created in Finance.` : "Milestone invoice created.");
      invalidateMilestones();
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Failed to create invoice."),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return milestones.filter((m) => {
      const matchSearch =
        !q ||
        m.title.toLowerCase().includes(q) ||
        m.projectName.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q);
      const matchStatus = statusFilter === "all" || m.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [milestones, search, statusFilter]);

  const stats = useMemo(() => {
    const total = milestones.length;
    const completed = milestones.filter((m) => m.status === "completed").length;
    const totalCost = milestones.reduce((acc, m) => acc + Number(m.cost || 0), 0);
    const invoicedCount = milestones.filter((m) => Boolean(m.invoicedAt || m.invoiceNo)).length;
    return { total, completed, totalCost, invoicedCount };
  }, [milestones]);

  function openCreateModal() {
    setEditing(null);
    setFormProjectId(
      selectedProjectId !== "all" ? selectedProjectId : projects[0]?.id || ""
    );
    setFormTitle("");
    setFormDesc("");
    setFormCost("0");
    setFormDueDate("");
    setFormStatus("pending");
    setFormOpen(true);
  }

  function openEditModal(m: MilestoneRow) {
    setEditing(m);
    setFormProjectId(m.projectId);
    setFormTitle(m.title);
    setFormDesc(m.description);
    setFormCost(String(m.cost));
    setFormDueDate(m.dueDate ? m.dueDate.slice(0, 10) : "");
    setFormStatus(m.status);
    setFormOpen(true);
  }

  function exportCSV() {
    if (filtered.length === 0) {
      toast.error("No milestones to export.");
      return;
    }
    const headers = [
      "Project",
      "Milestone",
      "Due Date",
      "Cost (INR)",
      "Status",
      "Client Approval",
      "Invoiced",
    ];
    const rows = filtered.map((m) => [
      `"${m.projectName.replace(/"/g, '""')}"`,
      `"${m.title.replace(/"/g, '""')}"`,
      m.dueDate || "TBD",
      m.cost,
      m.status,
      m.clientApprovalStatus || "pending",
      m.invoicedAt ? "Yes" : "No",
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `project-milestones-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("Milestones CSV exported.");
  }

  const isLoading = projectsLoading || (targetProjects.length > 0 && milestonesLoading);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Project Milestones Hub"
        description="Track cross-project phase gates, client sign-offs, INR billing values, and one-click milestone invoicing."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="outline" size="sm" onClick={exportCSV} className="gap-1.5 text-xs">
              <ExcelIcon className="size-3.5" /> Export CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="gap-1.5 text-xs"
            >
              <PdfIcon className="size-3.5" /> Print / PDF
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={projects.length === 0}
              onClick={openCreateModal}
              className="gap-1.5 text-xs"
            >
              <Plus className="size-4" /> New Milestone
            </Button>
          </div>
        }
      />

      {/* KPI Strip */}
      <LiveDataTransition isLoading={isLoading} skeleton={<KpiGridSkeleton count={4} />}>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label="Total Milestones"
            value={stats.total}
            description={`Across ${targetProjects.length} project${targetProjects.length === 1 ? "" : "s"}`}
            icon={<Flag className="size-5" />}
            variant="primary"
          />
          <StatCard
            label="Completed Gates"
            value={stats.completed}
            description={`${stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0}% delivered`}
            icon={<CheckCircle2 className="size-5" />}
            variant="success"
          />
          <StatCard
            label="Total Milestone Value"
            value={formatSystemAmount(stats.totalCost, INR_FMT)}
            description="Contracted deliverable value"
            icon={<IndianRupee className="size-5" />}
            variant="info"
          />
          <StatCard
            label="Invoiced Milestones"
            value={stats.invoicedCount}
            description="Posted to Finance & GL"
            icon={<Receipt className="size-5" />}
            variant="warning"
          />
        </div>
      </LiveDataTransition>

      {/* Filter Toolbar */}
      <Card className="border border-border/80 rounded-xl shadow-xs">
        <CardContent className="p-4 flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="relative flex-1 w-full">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search milestone title, project, or notes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-xs"
            />
          </div>
          <div className="flex items-center gap-2 w-full md:w-auto flex-wrap">
            <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
              <SelectTrigger className="w-[210px] h-9 text-xs">
                <SelectValue placeholder="All Projects" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Projects ({projects.length})</SelectItem>
                {projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[150px] h-9 text-xs">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="in_progress">In Progress</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Milestones Table */}
      <LiveDataTransition isLoading={isLoading} skeleton={<TableSkeleton rows={6} cols={7} />}>
        <Card className="border border-border/80 rounded-xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="text-[11px] uppercase tracking-wider">Project</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider">Milestone</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider">Target Due</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider text-right">Value (INR)</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider text-center">Delivery Status</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider text-center">Client Approval</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="p-6">
                      <EmptyState
                        compact
                        appearance="filled"
                        accent="primary"
                        backdrop="floor"
                        illustration="achievements"
                        title="No milestones recorded"
                        description="Create a milestone gate for any project to track deliverables and billing."
                        actionLabel={projects.length > 0 ? "New Milestone" : undefined}
                        onAction={projects.length > 0 ? openCreateModal : undefined}
                        className="my-0 border-0 rounded-none bg-transparent"
                      />
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((m) => {
                    const isCompleted = m.status === "completed";
                    const isInvoiced = Boolean(m.invoicedAt || m.invoiceNo);
                    return (
                      <TableRow key={m.id} className="hover:bg-muted/40 transition-colors">
                        <TableCell className="text-xs font-semibold">
                          <Link
                            href={`/project/${m.projectId}`}
                            className="text-foreground hover:text-primary hover:underline"
                          >
                            {m.projectName}
                          </Link>
                        </TableCell>
                        <TableCell className="max-w-xs">
                          <div className="flex items-center gap-1.5 font-semibold text-xs text-foreground">
                            <Flag className="size-3.5 text-primary shrink-0" />
                            <span className="truncate">{m.title}</span>
                          </div>
                          {m.description && (
                            <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                              {m.description}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="text-xs font-mono text-muted-foreground whitespace-nowrap">
                          {m.dueDate
                            ? new Date(m.dueDate).toLocaleDateString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })
                            : "TBD"}
                        </TableCell>
                        <TableCell className="text-xs font-mono font-bold text-right whitespace-nowrap">
                          {formatSystemAmount(m.cost, INR_FMT)}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant={isCompleted ? "success" : m.status === "in_progress" ? "info" : "soft"}
                            className="text-[10px] capitalize"
                          >
                            {m.status.replace(/_/g, " ")}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center">{resolveApprovalBadge(m)}</TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {!isCompleted && (
                              <Button aria-label="Mark Completed"
                                size="icon"
                                variant="ghost"
                                className="size-7 text-emerald-600 hover:bg-emerald-500/10"
                                disabled={completeMutation.isPending}
                                onClick={() => completeMutation.mutate(m)}
                                title="Mark Completed"
                              >
                                <CheckCircle2 className="size-3.5" />
                              </Button>
                            )}
                            <Button
                              size="xs"
                              variant={isInvoiced ? "secondary" : "outline"}
                              disabled={isInvoiced || m.cost <= 0 || createInvoiceMutation.isPending}
                              onClick={() => createInvoiceMutation.mutate(m)}
                              className="gap-1 text-[11px] h-7"
                              title={
                                isInvoiced
                                  ? `Invoiced${m.invoiceNo ? ` (${m.invoiceNo})` : ""}`
                                  : m.cost <= 0
                                    ? "Set a milestone value > ₹0 to invoice"
                                    : "Create Finance Invoice"
                              }
                            >
                              <Receipt className="size-3" />
                              {isInvoiced ? "Invoiced" : "Create Invoice"}
                            </Button>
                            <Button aria-label="Edit Milestone"
                              size="icon"
                              variant="ghost"
                              className="size-7"
                              onClick={() => openEditModal(m)}
                              title="Edit Milestone"
                            >
                              <Edit2 className="size-3.5 text-muted-foreground" />
                            </Button>
                            <Button aria-label="Delete Milestone"
                              size="icon"
                              variant="ghost"
                              className="size-7 text-rose-500 hover:bg-rose-500/10"
                              onClick={() => setDeleting(m)}
                              title="Delete Milestone"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      </LiveDataTransition>

      {/* CREATE / EDIT MILESTONE MODAL */}
      <Dialog open={formOpen} onOpenChange={(o) => !o && setFormOpen(false)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Flag className="size-4 text-primary" />
              {editing ? "Edit Milestone" : "Create Project Milestone"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Define deliverable checkpoint, due date, and billable INR value.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!editing && !formProjectId) {
                toast.error("Please choose a project.");
                return;
              }
              if (!formTitle.trim()) {
                toast.error("Milestone title is required.");
                return;
              }
              saveMutation.mutate();
            }}
            className="space-y-4 text-xs"
          >
            {!editing && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Project *</Label>
                <Select value={formProjectId} onValueChange={setFormProjectId}>
                  <SelectTrigger className="text-xs">
                    <SelectValue placeholder="Choose project" />
                  </SelectTrigger>
                  <SelectContent>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Milestone Title *</Label>
              <Input
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="e.g. Phase 1 UAT Sign-Off"
                className="text-xs"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Value (INR ₹)</Label>
                <Input
                  type="number"
                  min="0"
                  step="100"
                  value={formCost}
                  onChange={(e) => setFormCost(e.target.value)}
                  className="text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Target Due Date</Label>
                <DatePickerInput
                  value={formDueDate}
                  onChange={(e) => setFormDueDate(e.target.value)}
                  className="text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Delivery Status</Label>
              <Select value={formStatus} onValueChange={setFormStatus}>
                <SelectTrigger className="text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="in_progress">In Progress</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Deliverable Scope / Notes</Label>
              <Textarea
                rows={3}
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                placeholder="Key acceptance criteria or deliverables..."
                className="text-xs"
              />
            </div>

            <DialogFooter className="pt-2 border-t">
              <Button type="button" variant="outline" size="sm" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={saveMutation.isPending}>
                {saveMutation.isPending && <Loader2 className="size-3.5 animate-spin mr-1.5" />}
                {editing ? "Save Changes" : "Create Milestone"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DELETE CONFIRMATION MODAL */}
      <Dialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent variant="modal" className="max-w-sm text-center">
          <div className="size-12 rounded-full bg-rose-500/10 text-rose-600 mx-auto grid place-items-center mb-2">
            <AlertTriangle className="size-6" />
          </div>
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-center">Delete Milestone?</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground py-2">
            Permanently remove <strong>{deleting?.title}</strong> from {deleting?.projectName}?
          </p>
          <DialogFooter className="gap-2 sm:justify-center pt-2">
            <Button variant="outline" size="sm" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={deleteMutation.isPending}
              onClick={() => deleting && deleteMutation.mutate(deleting)}
            >
              {deleteMutation.isPending && <Loader2 className="size-3.5 animate-spin mr-1.5" />}
              Confirm Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
