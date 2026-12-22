"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";

import { PageHeader } from "@/components/ui/page-header";

const TASK_CATEGORIES = [
  "Training",
  "IT Setup",
  "Documentation",
  "HR",
  "Compliance",
  "Orientation",
  "Other",
];

const ASSIGNEE_ROLES = [
  { value: "candidate", label: "Candidate" },
  { value: "hr", label: "HR Team" },
  { value: "manager", label: "Hiring Manager" },
  { value: "it", label: "IT / Admin" },
];

type InlineTaskDraft = {
  title: string;
  category: string;
  dueDays: string;
  assigneeRole: string;
  isRequired: boolean;
  description: string;
};

const EMPTY_TASK_DRAFT: InlineTaskDraft = {
  title: "",
  category: "Documentation",
  dueDays: "3",
  assigneeRole: "candidate",
  isRequired: true,
  description: "",
};

function getCategoryBadgeClass(cat?: string | null): string {
  switch (String(cat || "").toLowerCase()) {
    case "training":
      return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20";
    case "it setup":
    case "it_setup":
    case "it":
      return "bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/20";
    case "documentation":
    case "document":
      return "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20";
    case "compliance":
      return "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20";
    case "hr":
      return "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20";
    case "orientation":
      return "bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-500/20";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

function formatDate(val?: string | Date | null): string {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toISOString().slice(0, 10);
}

export default function HrOnboardingChecklistsPage() {
  const queryClient = useQueryClient();

  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "default" | "standard">("all");
  const [statusTab, setStatusTab] = useState<"all" | "active" | "inactive">("all");
  const [sortField, setSortField] = useState<"name" | "createdAt" | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [viewItemId, setViewItemId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [taskDrafts, setTaskDrafts] = useState<Record<string, InlineTaskDraft>>({});

  const [form, setForm] = useState({
    name: "",
    description: "",
    isDefault: false,
    status: "active" as "active" | "inactive",
  });

  const { data: checklists = [], isLoading } = useQuery({
    queryKey: ["hr-recruitment-onboarding-checklists"],
    queryFn: async () => {
      const res: any = await api.get("/hr/recruitment/onboarding-checklists");
      return Array.isArray(res) ? res : res?.data || [];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!form.name.trim()) throw new Error("Checklist Name is required.");
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        isDefault: form.isDefault,
        isActive: form.status === "active",
      };
      if (modalMode === "edit" && editingItem?.id) {
        return await api.put(`/hr/recruitment/onboarding-checklists/${editingItem.id}`, payload);
      }
      return await api.post("/hr/recruitment/onboarding-checklists", payload);
    },
    onSuccess: () => {
      toast.success(modalMode === "edit" ? "Onboarding checklist updated" : "Onboarding checklist added");
      setModalMode(null);
      setEditingItem(null);
      queryClient.invalidateQueries({ queryKey: ["hr-recruitment-onboarding-checklists"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save onboarding checklist"),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async (item: any) =>
      api.put(`/hr/recruitment/onboarding-checklists/${item.id}`, { isActive: !item.isActive }),
    onSuccess: () => {
      toast.success("Checklist status updated");
      queryClient.invalidateQueries({ queryKey: ["hr-recruitment-onboarding-checklists"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update status"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/hr/recruitment/onboarding-checklists/${id}`),
    onSuccess: () => {
      toast.success("Onboarding checklist deleted");
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["hr-recruitment-onboarding-checklists"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete onboarding checklist"),
  });

  const addTaskMutation = useMutation({
    mutationFn: async ({ checklistId, nextSeq }: { checklistId: string; nextSeq: number }) => {
      const draft = taskDrafts[checklistId] || EMPTY_TASK_DRAFT;
      if (!draft.title.trim()) throw new Error("Task title is required.");
      return await api.post("/hr/recruitment/check-items", {
        templateId: checklistId,
        title: draft.title.trim(),
        category: draft.category || "Documentation",
        dueOffsetDays: Math.max(0, Number(draft.dueDays) || 0),
        isMandatory: draft.isRequired,
        assigneeRole: draft.assigneeRole || "candidate",
        description: draft.description.trim(),
        sequence: nextSeq,
        isActive: true,
      });
    },
    onSuccess: (_res, vars) => {
      toast.success("Task added to onboarding checklist");
      setTaskDrafts((prev) => ({ ...prev, [vars.checklistId]: { ...EMPTY_TASK_DRAFT } }));
      queryClient.invalidateQueries({ queryKey: ["hr-recruitment-onboarding-checklists"] });
      queryClient.invalidateQueries({ queryKey: ["hr-recruitment-check-items"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to add checklist task"),
  });

  const deleteTaskMutation = useMutation({
    mutationFn: async (taskId: string) => api.delete(`/hr/recruitment/check-items/${taskId}`),
    onSuccess: () => {
      toast.success("Checklist task removed");
      queryClient.invalidateQueries({ queryKey: ["hr-recruitment-onboarding-checklists"] });
      queryClient.invalidateQueries({ queryKey: ["hr-recruitment-check-items"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete checklist task"),
  });

  const viewItem = useMemo(
    () => (viewItemId ? checklists.find((c: any) => c.id === viewItemId) || null : null),
    [checklists, viewItemId]
  );

  const getDraft = (checklistId: string): InlineTaskDraft =>
    taskDrafts[checklistId] || EMPTY_TASK_DRAFT;

  const updateDraft = (checklistId: string, patch: Partial<InlineTaskDraft>) => {
    setTaskDrafts((prev) => ({
      ...prev,
      [checklistId]: { ...(prev[checklistId] || EMPTY_TASK_DRAFT), ...patch },
    }));
  };

  const toggleExpand = (checklistId: string) => {
    setExpandedIds((prev) => ({ ...prev, [checklistId]: !prev[checklistId] }));
  };

  const counts = useMemo(() => {
    const all = checklists.length;
    const active = checklists.filter((c: any) => c.isActive !== false).length;
    return { all, active, inactive: all - active };
  }, [checklists]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = checklists.filter((c: any) => {
      const active = c.isActive !== false;
      if (statusTab === "active" && !active) return false;
      if (statusTab === "inactive" && active) return false;
      if (typeFilter === "default" && !c.isDefault) return false;
      if (typeFilter === "standard" && c.isDefault) return false;
      if (!q) return true;
      return (
        String(c.name || "").toLowerCase().includes(q) ||
        String(c.description || "").toLowerCase().includes(q)
      );
    });
    if (sortField) {
      list = [...list].sort((a: any, b: any) => {
        const av = sortField === "name" ? String(a.name || "") : String(a.createdAt || "");
        const bv = sortField === "name" ? String(b.name || "") : String(b.createdAt || "");
        return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
      });
    }
    return list;
  }, [checklists, searchQuery, typeFilter, statusTab, sortField, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * rowsPerPage, safePage * rowsPerPage);

  const openCreate = () => {
    setEditingItem(null);
    setForm({ name: "", description: "", isDefault: false, status: "active" });
    setModalMode("create");
  };

  const openEdit = (item: any) => {
    setEditingItem(item);
    setForm({
      name: item.name || "",
      description: item.description || "",
      isDefault: Boolean(item.isDefault),
      status: item.isActive !== false ? "active" : "inactive",
    });
    setModalMode("edit");
  };

  const toggleSort = (field: "name" | "createdAt") => {
    if (sortField === field) setSortAsc((p) => !p);
    else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      {/* Header */}
      <PageHeader title="Onboarding Checklists" description="Manage onboarding checklists used for new hires." actions={<><div className="flex items-center gap-2 self-start sm:self-auto">
          <Link
            href="/hr/recruitment/check-items"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-border bg-card hover:bg-muted/60 text-foreground text-xs font-medium transition-colors"
          >
            <i className="ph ph-list-checks text-sm" />
            Check Items
          </Link>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors shadow-xs"
          >
            <i className="ph-bold ph-plus text-sm" />
            Add Checklist
          </button>
        </div></>} />

      {/* Filter & Tabs Card */}
      <div className="rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
        <div className="p-3.5 border-b border-border/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative w-full sm:w-56">
              <i className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-border bg-background text-xs text-foreground outline-none focus:border-emerald-500"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as any);
                setPage(1);
              }}
              className="h-9 px-3 rounded-lg border border-border bg-background text-xs text-foreground outline-none focus:border-emerald-500 min-w-[130px]"
            >
              <option value="all">All Types</option>
              <option value="default">Default</option>
              <option value="standard">Standard</option>
            </select>
          </div>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setTypeFilter("all");
              setStatusTab("all");
              setPage(1);
            }}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-border bg-background text-xs font-medium text-foreground hover:bg-muted/60"
          >
            <i className="ph ph-funnel text-sm" />
            Filters
          </button>
        </div>

        <div className="flex items-center gap-5 px-4 pt-2.5">
          {[
            { key: "all" as const, label: "All", icon: "ph-squares-four", count: counts.all },
            { key: "active" as const, label: "Active", icon: "ph-check-circle", count: counts.active },
            { key: "inactive" as const, label: "Inactive", icon: "ph-x-circle", count: counts.inactive },
          ].map((tab) => {
            const active = statusTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setStatusTab(tab.key);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-2 pb-2.5 text-xs font-semibold border-b-2 transition-colors ${
                  active
                    ? "border-emerald-600 text-emerald-600"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <i className={`ph ${tab.icon} text-sm`} />
                <span>{tab.label}</span>
                <span
                  className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-semibold ${
                    active ? "bg-emerald-600 text-white" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Table Card */}
      <div className="rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-border/80 bg-muted/40">
                <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground w-12">
                  #
                </th>
                <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <button
                    type="button"
                    onClick={() => toggleSort("name")}
                    className="inline-flex items-center gap-1 hover:text-foreground"
                  >
                    Name <i className="ph ph-caret-up-down text-xs" />
                  </button>
                </th>
                <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-center">
                  Items
                </th>
                <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Status
                </th>
                <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <button
                    type="button"
                    onClick={() => toggleSort("createdAt")}
                    className="inline-flex items-center gap-1 hover:text-foreground"
                  >
                    Created At <i className="ph ph-caret-up-down text-xs" />
                  </button>
                </th>
                <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {isLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={6} className="p-4">
                      <div className="h-8 rounded bg-muted animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-xs text-muted-foreground">
                    No onboarding checklists found. Click &ldquo;+ Add Checklist&rdquo; to create one.
                  </td>
                </tr>
              ) : (
                paginated.map((cl: any, idx: number) => {
                  const active = cl.isActive !== false;
                  const rowNum = (safePage - 1) * rowsPerPage + idx + 1;
                  const items = Array.isArray(cl.items) ? cl.items : [];
                  const itemCount = items.length;
                  const isExpanded = Boolean(expandedIds[cl.id]);
                  const draft = getDraft(cl.id);

                  return (
                    <React.Fragment key={cl.id}>
                      <tr className="hover:bg-muted/35 transition-colors">
                        <td className="py-3.5 px-4 text-xs font-semibold text-muted-foreground">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleExpand(cl.id)}
                              title={isExpanded ? "Collapse tasks" : "Expand & author tasks inline"}
                              className="h-6 w-6 inline-flex items-center justify-center rounded hover:bg-muted text-muted-foreground hover:text-foreground"
                            >
                              <i className={`ph ${isExpanded ? "ph-caret-down" : "ph-caret-right"} text-xs`} />
                            </button>
                            <span>{rowNum}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="space-y-1">
                            <button
                              type="button"
                              onClick={() => toggleExpand(cl.id)}
                              className="text-xs font-semibold text-foreground hover:text-emerald-600 text-left"
                            >
                              {cl.name}
                            </button>
                            {cl.isDefault && (
                              <div>
                                <span className="inline-flex items-center px-2 py-0.5 rounded bg-blue-500/10 text-blue-600 border border-blue-500/20 text-[10px] font-semibold">
                                  Default
                                </span>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => toggleExpand(cl.id)}
                            title="Expand checklist tasks"
                            className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full border border-border bg-muted/50 hover:border-emerald-500/40 hover:bg-emerald-500/10 text-xs font-semibold text-foreground transition-colors"
                          >
                            <span>{itemCount}</span>
                            <span className="text-[10px] text-muted-foreground font-medium">
                              {isExpanded ? "Hide" : "Tasks"}
                            </span>
                          </button>
                        </td>
                        <td className="py-3.5 px-4">
                          {active ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 text-[11px] font-semibold">
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-slate-500/10 text-slate-600 border border-slate-500/20 text-[11px] font-semibold">
                              Inactive
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-muted-foreground whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <i className="ph ph-calendar-blank text-sm" />
                            {formatDate(cl.createdAt)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              title="Add / Manage Tasks Inline"
                              onClick={() => toggleExpand(cl.id)}
                              className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 text-[11px] font-semibold"
                            >
                              <i className="ph-bold ph-plus text-xs" />
                              <span>Tasks</span>
                            </button>
                            <button
                              type="button"
                              title="View"
                              onClick={() => setViewItemId(cl.id)}
                              className="h-7 w-7 inline-flex items-center justify-center rounded-md text-sky-600 hover:bg-sky-500/10"
                            >
                              <i className="ph ph-eye text-[15px]" />
                            </button>
                            <button
                              type="button"
                              title="Edit"
                              onClick={() => openEdit(cl)}
                              className="h-7 w-7 inline-flex items-center justify-center rounded-md text-amber-600 hover:bg-amber-500/10"
                            >
                              <i className="ph ph-pencil-simple-line text-[15px]" />
                            </button>
                            <button
                              type="button"
                              title={active ? "Disable" : "Enable"}
                              onClick={() => toggleStatusMutation.mutate(cl)}
                              className="h-7 w-7 inline-flex items-center justify-center rounded-md text-slate-600 hover:bg-slate-500/10"
                            >
                              <i className={`ph ${active ? "ph-lock-simple" : "ph-lock-simple-open"} text-[15px]`} />
                            </button>
                            <button
                              type="button"
                              title="Delete"
                              onClick={() => setDeleteTarget(cl)}
                              className="h-7 w-7 inline-flex items-center justify-center rounded-md text-rose-600 hover:bg-rose-500/10"
                            >
                              <i className="ph ph-trash text-[15px]" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-muted/20">
                          <td colSpan={6} className="px-6 py-4 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="text-xs font-bold text-foreground">
                                  Checklist Tasks / Check Items ({itemCount})
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                  Tasks authored here are automatically cloned when this checklist is assigned to a new hire.
                                </p>
                              </div>
                            </div>

                            {items.length === 0 ? (
                              <div className="rounded-lg border border-dashed border-border bg-background/60 px-4 py-3 text-xs text-muted-foreground">
                                No tasks defined in this checklist yet. Add your first onboarding task below.
                              </div>
                            ) : (
                              <div className="divide-y divide-border/60 rounded-lg border border-border/80 bg-card overflow-hidden">
                                {items.map((item: any, itemIdx: number) => (
                                  <div
                                    key={item.id}
                                    className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                      <span className="text-[11px] font-mono text-muted-foreground w-5 shrink-0">
                                        {itemIdx + 1}.
                                      </span>
                                      <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className="font-semibold text-foreground">{item.title}</span>
                                          <span
                                            className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-medium ${getCategoryBadgeClass(
                                              item.category
                                            )}`}
                                          >
                                            {item.category || "General"}
                                          </span>
                                          {item.isMandatory !== false ? (
                                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600 border border-rose-500/20 text-[10px] font-semibold">
                                              Required
                                            </span>
                                          ) : (
                                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border text-[10px] font-medium">
                                              Optional
                                            </span>
                                          )}
                                          <span className="text-[10px] text-muted-foreground">
                                            Due: Day +{Number(item.dueOffsetDays ?? 0)}
                                          </span>
                                          {item.assigneeRole && (
                                            <span className="text-[10px] text-muted-foreground capitalize">
                                              · Owner: {item.assigneeRole}
                                            </span>
                                          )}
                                        </div>
                                        {item.description && (
                                          <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                                            {item.description}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      title="Remove task"
                                      disabled={deleteTaskMutation.isPending}
                                      onClick={() => deleteTaskMutation.mutate(item.id)}
                                      className="h-7 w-7 inline-flex items-center justify-center rounded-md text-rose-600 hover:bg-rose-500/10 shrink-0"
                                    >
                                      <i className="ph ph-trash text-sm" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Inline Add Task / Check Item Form */}
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                addTaskMutation.mutate({
                                  checklistId: cl.id,
                                  nextSeq: itemCount + 1,
                                });
                              }}
                              className="rounded-lg border border-border/80 bg-card p-3.5 space-y-3"
                            >
                              <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                                <i className="ph-bold ph-plus-circle text-emerald-600 text-sm" />
                                Add Task / Check Item
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                                <div className="sm:col-span-4 space-y-1">
                                  <label className="text-[11px] font-medium text-muted-foreground">
                                    Task Title <span className="text-rose-500">*</span>
                                  </label>
                                  <input
                                    type="text"
                                    value={draft.title}
                                    onChange={(e) => updateDraft(cl.id, { title: e.target.value })}
                                    placeholder="e.g. Submit signed NDA & PAN copy"
                                    className="w-full h-8 px-2.5 rounded-md border border-border bg-background text-xs text-foreground outline-none focus:border-emerald-500"
                                  />
                                </div>
                                <div className="sm:col-span-3 space-y-1">
                                  <label className="text-[11px] font-medium text-muted-foreground">
                                    Category
                                  </label>
                                  <select
                                    value={draft.category}
                                    onChange={(e) => updateDraft(cl.id, { category: e.target.value })}
                                    className="w-full h-8 px-2.5 rounded-md border border-border bg-background text-xs text-foreground outline-none focus:border-emerald-500"
                                  >
                                    {TASK_CATEGORIES.map((cat) => (
                                      <option key={cat} value={cat}>
                                        {cat}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="sm:col-span-2 space-y-1">
                                  <label className="text-[11px] font-medium text-muted-foreground">
                                    Due Days
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={365}
                                    value={draft.dueDays}
                                    onChange={(e) => updateDraft(cl.id, { dueDays: e.target.value })}
                                    className="w-full h-8 px-2.5 rounded-md border border-border bg-background text-xs text-foreground outline-none focus:border-emerald-500"
                                  />
                                </div>
                                <div className="sm:col-span-3 space-y-1">
                                  <label className="text-[11px] font-medium text-muted-foreground">
                                    Owner Role
                                  </label>
                                  <select
                                    value={draft.assigneeRole}
                                    onChange={(e) => updateDraft(cl.id, { assigneeRole: e.target.value })}
                                    className="w-full h-8 px-2.5 rounded-md border border-border bg-background text-xs text-foreground outline-none focus:border-emerald-500"
                                  >
                                    {ASSIGNEE_ROLES.map((r) => (
                                      <option key={r.value} value={r.value}>
                                        {r.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[200px]">
                                  <input
                                    type="text"
                                    value={draft.description}
                                    onChange={(e) => updateDraft(cl.id, { description: e.target.value })}
                                    placeholder="Optional instructions or verification notes..."
                                    className="flex-1 min-w-[180px] h-8 px-2.5 rounded-md border border-border bg-background text-xs text-foreground outline-none focus:border-emerald-500"
                                  />
                                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground cursor-pointer select-none whitespace-nowrap">
                                    <input
                                      type="checkbox"
                                      checked={draft.isRequired}
                                      onChange={(e) => updateDraft(cl.id, { isRequired: e.target.checked })}
                                      className="h-3.5 w-3.5 rounded accent-emerald-600"
                                    />
                                    <span>Required</span>
                                  </label>
                                </div>
                                <button
                                  type="submit"
                                  disabled={addTaskMutation.isPending || !draft.title.trim()}
                                  className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                                >
                                  <i className="ph-bold ph-plus text-xs" />
                                  {addTaskMutation.isPending ? "Adding..." : "Add Task"}
                                </button>
                              </div>
                            </form>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-3 border-t border-border/70 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <div>
            Showing {filtered.length === 0 ? 0 : (safePage - 1) * rowsPerPage + 1} to{" "}
            {Math.min(safePage * rowsPerPage, filtered.length)} of {filtered.length} results
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span>Rows per page:</span>
              <select
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value));
                  setPage(1);
                }}
                className="h-7 px-2 rounded border border-border bg-background text-xs text-foreground"
              >
                {[10, 25, 50].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-7 px-2.5 rounded border border-border disabled:opacity-40 hover:bg-muted/60"
              >
                &laquo; Previous
              </button>
              <span className="h-7 min-w-[28px] px-2 inline-flex items-center justify-center rounded bg-emerald-600 text-white font-semibold">
                {safePage}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-7 px-2.5 rounded border border-border disabled:opacity-40 hover:bg-muted/60"
              >
                Next &raquo;
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* View Modal — Onboarding Checklist Details & Inline Tasks */}
      {viewItem && (
        <div className="fixed inset-0 z-50 flex items-stretch justify-end bg-black/40 p-0 *:h-dvh! *:max-h-dvh! *:rounded-none! *:sm:rounded-l-2xl! *:overflow-y-auto! *:animate-in *:slide-in-from-right *:duration-300 *:ease-out">
          <div className="w-full max-w-xl rounded-2xl border border-border bg-card shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-border/70 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                  <i className="ph ph-check-square text-lg" />
                </div>
                <h3 className="text-base font-bold text-foreground">Onboarding Checklist Details</h3>
              </div>
              <button
                type="button"
                onClick={() => setViewItemId(null)}
                className="text-muted-foreground hover:text-foreground"
              >
                <i className="ph ph-x text-base" />
              </button>
            </div>
            <div className="p-6 space-y-6 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <p className="inline-flex items-center gap-1.5 text-muted-foreground font-medium">
                    <i className="ph ph-check-square text-sm" /> Checklist Name
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-foreground">{viewItem.name}</span>
                    {viewItem.isDefault && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-blue-500/10 text-blue-600 border border-blue-500/20 text-[10px] font-semibold">
                        Default
                      </span>
                    )}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <p className="inline-flex items-center gap-1.5 text-muted-foreground font-medium">
                    <i className="ph ph-lock-simple text-sm" /> Status &amp; Items
                  </p>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-md border font-semibold ${
                        viewItem.isActive !== false
                          ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/20"
                          : "bg-slate-500/10 text-slate-600 border-slate-500/20"
                      }`}
                    >
                      {viewItem.isActive !== false ? "Active" : "Inactive"}
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-border bg-muted/50 font-semibold text-foreground">
                      {Array.isArray(viewItem.items) ? viewItem.items.length : 0} task(s)
                    </span>
                  </div>
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <p className="inline-flex items-center gap-1.5 text-muted-foreground font-medium">
                    <i className="ph ph-file-text text-sm" /> Description
                  </p>
                  <p className="text-sm font-medium text-foreground leading-relaxed">
                    {viewItem.description || "No description provided."}
                  </p>
                </div>
              </div>

              {/* Tasks list inside drawer */}
              <div className="space-y-3 pt-4 border-t border-border/70">
                <p className="text-xs font-bold text-foreground">
                  Check Items ({Array.isArray(viewItem.items) ? viewItem.items.length : 0})
                </p>
                {Array.isArray(viewItem.items) && viewItem.items.length > 0 ? (
                  <div className="divide-y divide-border/60 rounded-lg border border-border/80 bg-muted/20 overflow-hidden">
                    {viewItem.items.map((item: any, idx: number) => (
                      <div key={item.id} className="px-3 py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-foreground">
                              {idx + 1}. {item.title}
                            </span>
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium ${getCategoryBadgeClass(
                                item.category
                              )}`}
                            >
                              {item.category || "General"}
                            </span>
                            {item.isMandatory !== false && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600 text-[10px] font-semibold">
                                Required
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            Due Day +{Number(item.dueOffsetDays ?? 0)}
                            {item.assigneeRole ? ` · Owner: ${item.assigneeRole}` : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          title="Delete task"
                          disabled={deleteTaskMutation.isPending}
                          onClick={() => deleteTaskMutation.mutate(item.id)}
                          className="h-7 w-7 inline-flex items-center justify-center rounded-md text-rose-600 hover:bg-rose-500/10 shrink-0"
                        >
                          <i className="ph ph-trash text-sm" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">No check items yet.</p>
                )}

                {/* Quick inline add inside drawer */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addTaskMutation.mutate({
                      checklistId: viewItem.id,
                      nextSeq: (Array.isArray(viewItem.items) ? viewItem.items.length : 0) + 1,
                    });
                  }}
                  className="rounded-lg border border-border/80 bg-muted/20 p-3.5 space-y-2.5"
                >
                  <p className="text-xs font-semibold text-foreground">Add Task / Check Item</p>
                  <input
                    type="text"
                    value={getDraft(viewItem.id).title}
                    onChange={(e) => updateDraft(viewItem.id, { title: e.target.value })}
                    placeholder="Task title (e.g. Provision corporate laptop)"
                    className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs text-foreground outline-none focus:border-emerald-500"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <select
                      value={getDraft(viewItem.id).category}
                      onChange={(e) => updateDraft(viewItem.id, { category: e.target.value })}
                      className="h-9 px-2.5 rounded-lg border border-border bg-background text-xs text-foreground outline-none focus:border-emerald-500"
                    >
                      {TASK_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      max={365}
                      value={getDraft(viewItem.id).dueDays}
                      onChange={(e) => updateDraft(viewItem.id, { dueDays: e.target.value })}
                      placeholder="Due days"
                      className="h-9 px-2.5 rounded-lg border border-border bg-background text-xs text-foreground outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={getDraft(viewItem.id).isRequired}
                        onChange={(e) => updateDraft(viewItem.id, { isRequired: e.target.checked })}
                        className="h-3.5 w-3.5 rounded accent-emerald-600"
                      />
                      <span>Required task</span>
                    </label>
                    <button
                      type="submit"
                      disabled={addTaskMutation.isPending || !getDraft(viewItem.id).title.trim()}
                      className="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold"
                    >
                      {addTaskMutation.isPending ? "Adding..." : "Add Task"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-stretch justify-end bg-black/40 p-0 *:h-dvh! *:max-h-dvh! *:rounded-none! *:sm:rounded-l-2xl! *:overflow-y-auto! *:animate-in *:slide-in-from-right *:duration-300 *:ease-out">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-border/70 flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">
                {modalMode === "edit" ? "Edit Onboarding Checklist" : "Add New Onboarding Checklist"}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="text-muted-foreground hover:text-foreground"
              >
                <i className="ph ph-x text-base" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveMutation.mutate();
              }}
              className="p-6 space-y-4"
            >
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Checklist Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Software Engineer Onboarding"
                  className="w-full h-10 px-3 rounded-lg border border-border bg-background text-xs text-foreground outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Description</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="e.g. Standard onboarding checklist for new software engineers..."
                  className="w-full p-3 rounded-lg border border-border bg-background text-xs text-foreground outline-none focus:border-emerald-500 resize-y"
                />
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.isDefault}
                  onChange={(e) => setForm((p) => ({ ...p, isDefault: e.target.checked }))}
                  className="h-4 w-4 rounded border-emerald-500 text-emerald-600 accent-emerald-600"
                />
                <span className="text-xs font-semibold text-foreground">Set as Default</span>
              </label>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Status <span className="text-rose-500">*</span>
                </label>
                <select
                  value={form.status}
                  onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as any }))}
                  className="w-full h-10 px-3 rounded-lg border border-border bg-background text-xs text-foreground outline-none focus:border-emerald-500"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>

              <div className="pt-3 border-t border-border/70 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="h-9 px-4 rounded-lg border border-border text-xs font-semibold text-foreground hover:bg-muted/60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold"
                >
                  {saveMutation.isPending ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-stretch justify-end bg-black/40 p-0 *:h-dvh! *:max-h-dvh! *:rounded-none! *:sm:rounded-l-2xl! *:overflow-y-auto! *:animate-in *:slide-in-from-right *:duration-300 *:ease-out">
          <div className="w-full max-w-md rounded-xl border border-border bg-card shadow-lg p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-full bg-rose-500/10 text-rose-600 flex items-center justify-center shrink-0">
                <i className="ph ph-warning text-lg" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-foreground">Delete Onboarding Checklist</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Are you sure you want to delete <span className="font-semibold text-foreground">{deleteTarget.name}</span>?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="h-8 px-3.5 rounded-lg border border-border text-xs font-semibold text-foreground hover:bg-muted/60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(deleteTarget.id)}
                className="h-8 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                {deleteMutation.isPending ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
