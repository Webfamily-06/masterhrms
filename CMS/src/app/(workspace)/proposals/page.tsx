"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  Search,
  List,
  LayoutGrid,
  Filter,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  Calendar,
  Send,
  Eye,
  Pencil,
  Trash2,
  Check,
  X,
  Receipt,
  Loader2,
} from "lucide-react";
import { api } from "@/lib/api";
import { useSession, useCurrentProfile } from "@/lib/session";
import { formatSystemAmount } from "@/lib/currency";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { PlanGuard } from "@/components/plan-guard";
import { EmptyState } from "@/components/system-states";
import { toast } from "sonner";
import {
  type SalesProposal,
  type ProposalLookupsResponse,
  getInitials,
  getAvatarAccent,
  getProposalStatusBadgeClass,
  getProposalStatusLabel,
} from "@/components/proposals/types";
import { downloadProposalPdf } from "@/components/proposals/download-proposal-pdf";
import { SendProposalDialog } from "@/components/proposals/send-proposal-dialog";
import { DeleteProposalDialog } from "@/components/proposals/delete-proposal-dialog";
import { PdfIcon } from "@/components/ui/document-export-icons";

type ViewMode = "list" | "grid";
type SortField =
  | "proposalNo"
  | "clientName"
  | "proposalDate"
  | "dueDate"
  | "subtotal"
  | "taxTotal"
  | "totalAmount"
  | "balance"
  | "status"
  | "createdAt";

export default function ProposalsPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const tenantId = profile?.tenant_id;

  // View, Search, Sort & Pagination State
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);

  // Filter Draft vs Applied State (matches Apply / Clear pattern in reference)
  const [draftCustomer, setDraftCustomer] = useState("all");
  const [draftStatus, setDraftStatus] = useState("all");
  const [draftDateFrom, setDraftDateFrom] = useState("");
  const [draftDateTo, setDraftDateTo] = useState("");

  const [appliedCustomer, setAppliedCustomer] = useState("all");
  const [appliedStatus, setAppliedStatus] = useState("all");
  const [appliedDateFrom, setAppliedDateFrom] = useState("");
  const [appliedDateTo, setAppliedDateTo] = useState("");

  const [sortBy, setSortBy] = useState<SortField>("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);

  // Action Dialogs & Busy States
  const [sendTarget, setSendTarget] = useState<SalesProposal | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SalesProposal | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);

  async function handleDownloadPdf(p: SalesProposal) {
    setDownloadingPdfId(p.id);
    try {
      await downloadProposalPdf(p, orgName, sysConfig);
    } finally {
      setDownloadingPdfId(null);
    }
  }

  const { data: sysConfig } = useQuery({
    queryKey: ["realtime-platform-settings"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/cms/pages/system-platform-settings");
        return res?.content || res?.data?.content || null;
      } catch {
        return null;
      }
    },
  });

  const { data: lookups } = useQuery<ProposalLookupsResponse | null>({
    queryKey: ["proposal-lookups", tenantId],
    queryFn: async () => {
      try {
        const res: any = await api.get("/crm/proposals/lookups");
        return (res?.data || res || null) as ProposalLookupsResponse;
      } catch {
        return null;
      }
    },
  });

  const { data: proposals = [], isLoading } = useQuery<SalesProposal[]>({
    queryKey: [
      "realtime-tenant-proposals",
      tenantId,
      appliedSearch,
      appliedCustomer,
      appliedStatus,
      appliedDateFrom,
      appliedDateTo,
      sortBy,
      sortDir,
    ],
    queryFn: async () => {
      try {
        const params: Record<string, string> = {
          sortBy,
          sortDir,
        };
        if (appliedSearch) params.search = appliedSearch;
        if (appliedCustomer && appliedCustomer !== "all") params.customer = appliedCustomer;
        if (appliedStatus && appliedStatus !== "all") params.status = appliedStatus;
        if (appliedDateFrom) params.dateFrom = appliedDateFrom;
        if (appliedDateTo) params.dateTo = appliedDateTo;

        const res: any = await api.get("/crm/proposals", { params });
        const unwrapped = res?.data ?? res;
        if (Array.isArray(unwrapped)) return unwrapped as SalesProposal[];
        if (Array.isArray(unwrapped?.data)) return unwrapped.data as SalesProposal[];
        return [];
      } catch {
        return [];
      }
    },
  });

  // Merge customers from lookups + current proposals for Filter Dropdown
  const customerFilterOptions = useMemo(() => {
    const map = new Map<string, { value: string; label: string }>();
    for (const c of lookups?.customers || []) {
      const key = c.name.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { value: c.name, label: c.email ? `${c.name} (${c.email})` : c.name });
      }
    }
    for (const p of proposals) {
      const key = (p.clientName || "").toLowerCase();
      if (key && !map.has(key)) {
        map.set(key, {
          value: p.clientName,
          label: p.clientEmail ? `${p.clientName} (${p.clientEmail})` : p.clientName,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [lookups?.customers, proposals]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (appliedCustomer !== "all") count += 1;
    if (appliedStatus !== "all") count += 1;
    if (appliedDateFrom || appliedDateTo) count += 1;
    return count;
  }, [appliedCustomer, appliedStatus, appliedDateFrom, appliedDateTo]);

  const hasActiveSearchOrFilter = Boolean(appliedSearch || activeFilterCount > 0);

  // Pagination calculation
  const totalResults = proposals.length;
  const totalPages = Math.max(1, Math.ceil(totalResults / perPage));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * perPage;
  const paginatedProposals = useMemo(
    () => proposals.slice(startIndex, startIndex + perPage),
    [proposals, startIndex, perPage],
  );

  const showingFrom = totalResults === 0 ? 0 : startIndex + 1;
  const showingTo = Math.min(startIndex + perPage, totalResults);

  function handleSearchSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setAppliedSearch(searchInput.trim());
    setPage(1);
  }

  function handleApplyFilters() {
    setAppliedCustomer(draftCustomer);
    setAppliedStatus(draftStatus);
    setAppliedDateFrom(draftDateFrom);
    setAppliedDateTo(draftDateTo);
    setPage(1);
  }

  function handleClearFilters() {
    setDraftCustomer("all");
    setDraftStatus("all");
    setDraftDateFrom("");
    setDraftDateTo("");
    setAppliedCustomer("all");
    setAppliedStatus("all");
    setAppliedDateFrom("");
    setAppliedDateTo("");
    setSearchInput("");
    setAppliedSearch("");
    setPage(1);
  }

  function toggleSort(field: SortField) {
    if (sortBy === field) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDir("asc");
    }
    setPage(1);
  }

  function refreshProposals() {
    qc.invalidateQueries({ queryKey: ["realtime-tenant-proposals"] });
  }

  async function handleStatusAction(proposal: SalesProposal, action: "accept" | "reject") {
    setBusyActionId(proposal.id);
    try {
      const res: any = await api.post(`/crm/proposals/${proposal.id}/${action}`, {});
      const data = res?.data || res || {};
      toast.success(data.message || `Proposal ${proposal.proposalNo} ${action === "accept" ? "accepted" : "rejected"}.`);
      refreshProposals();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || `Failed to ${action} proposal`);
    } finally {
      setBusyActionId(null);
    }
  }

  async function handleConvertToInvoice(proposal: SalesProposal) {
    setBusyActionId(proposal.id);
    try {
      const res: any = await api.post(`/crm/proposals/${proposal.id}/convert`, {});
      const data = res?.data || res || {};
      toast.success(data.message || `Proposal ${proposal.proposalNo} converted to invoice!`);
      refreshProposals();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to convert proposal to invoice");
    } finally {
      setBusyActionId(null);
    }
  }

  const orgName = lookups?.organization?.name || "Master HRMS";

  function renderSortButton(label: string, field: SortField, alignRight = false) {
    const isActive = sortBy === field;
    return (
      <button
        type="button"
        onClick={() => toggleSort(field)}
        className={`inline-flex items-center gap-1 font-semibold hover:text-foreground transition-colors ${
          alignRight ? "ml-auto" : ""
        } ${isActive ? "text-primary" : ""}`}
      >
        <span>{label}</span>
        <ArrowUpDown className={`size-3 ${isActive ? "text-primary" : "text-muted-foreground/60"}`} />
      </button>
    );
  }

  function renderActionIcons(p: SalesProposal, compact = false) {
    const isBusy = busyActionId === p.id;
    const btnCls = compact
      ? "inline-flex size-7 items-center justify-center rounded-md transition-colors hover:bg-muted disabled:opacity-50"
      : "inline-flex size-7 items-center justify-center rounded-md transition-colors hover:bg-muted disabled:opacity-50";

    return (
      <div className="inline-flex items-center gap-1">
        {/* Download PDF */}
        <button
          type="button"
          title="Download PDF"
          aria-label={`Download PDF for ${p.proposalNo}`}
          disabled={downloadingPdfId === p.id}
          className={`${btnCls} text-amber-600 hover:bg-amber-500/10`}
          onClick={() => handleDownloadPdf(p)}
        >
          {downloadingPdfId === p.id ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <PdfIcon className="size-3.5" />
          )}
        </button>

        {/* Send Email (Draft or Resend when Sent) */}
        {(p.status === "draft" || p.status === "sent") && (
          <button
            type="button"
            title={p.status === "draft" ? "Send Proposal to Customer" : "Resend Proposal Email"}
            aria-label={`Send proposal ${p.proposalNo}`}
            className={`${btnCls} text-sky-600 hover:bg-sky-500/10`}
            onClick={() => setSendTarget(p)}
          >
            <Send className="size-3.5" />
          </button>
        )}

        {/* Accept / Reject when Sent */}
        {p.status === "sent" && (
          <>
            <button
              type="button"
              title="Accept Proposal"
              aria-label={`Accept proposal ${p.proposalNo}`}
              disabled={isBusy}
              className={`${btnCls} text-emerald-600 hover:bg-emerald-500/10`}
              onClick={() => handleStatusAction(p, "accept")}
            >
              {isBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
            </button>
            <button
              type="button"
              title="Reject Proposal"
              aria-label={`Reject proposal ${p.proposalNo}`}
              disabled={isBusy}
              className={`${btnCls} text-rose-600 hover:bg-rose-500/10`}
              onClick={() => handleStatusAction(p, "reject")}
            >
              <X className="size-3.5" />
            </button>
          </>
        )}

        {/* Convert to Invoice when Accepted */}
        {p.status === "accepted" && (
          <button
            type="button"
            title="Convert to Invoice"
            aria-label={`Convert ${p.proposalNo} to invoice`}
            disabled={isBusy}
            className={`${btnCls} text-primary hover:bg-primary/10`}
            onClick={() => handleConvertToInvoice(p)}
          >
            {isBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Receipt className="size-3.5" />}
          </button>
        )}

        {/* View Details */}
        <Link
          href={`/proposals/${p.id}`}
          title="View Proposal Details"
          aria-label={`View proposal ${p.proposalNo}`}
          className={`${btnCls} text-primary hover:bg-primary/10`}
        >
          <Eye className="size-3.5" />
        </Link>

        {/* Edit Proposal */}
        {(p.status === "draft" || p.status === "sent") && (
          <Link
            href={`/proposals/${p.id}/edit`}
            title="Edit Proposal"
            aria-label={`Edit proposal ${p.proposalNo}`}
            className={`${btnCls} text-sky-600 hover:bg-sky-500/10`}
          >
            <Pencil className="size-3.5" />
          </Link>
        )}

        {/* Delete Proposal */}
        <button
          type="button"
          title="Delete Proposal"
          aria-label={`Delete proposal ${p.proposalNo}`}
          className={`${btnCls} text-rose-600 hover:bg-rose-500/10`}
          onClick={() => setDeleteTarget(p)}
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    );
  }

  return (
    <PlanGuard moduleName="Proposals & Quotations" requiredPlan="starter">
      <div className="w-full min-w-0 space-y-6 page-enter">
        <PageHeader
          title="Manage Proposals"
          description="Manage and track your sales proposals, statuses, and values."
          actions={
            <Button variant="primary" asChild>
              <Link href="/proposals/create" title="Create Sales Proposal">
                <Plus className="size-4" />
                <span>Create Proposal</span>
              </Link>
            </Button>
          }
        />

        {/* Main Workspace Card */}
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
          {/* Toolbar */}
          <div className="p-4 border-b border-border/70 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            {/* Search Form */}
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full md:max-w-md">
              <div className="relative flex-1">
                <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search proposals..."
                  className="pl-9 h-9"
                  aria-label="Search proposals"
                />
              </div>
              <Button type="submit" variant="primary" size="default" className="shrink-0">
                Search
              </Button>
            </form>

            {/* Right Controls: List/Grid Toggle, Per-Page, Filters */}
            <div className="flex items-center gap-2 flex-wrap justify-end">
              {/* List / Grid View Segmented Toggle */}
              <div
                className="inline-flex items-center rounded-lg border border-border/80 bg-background p-0.5"
                role="group"
                aria-label="Toggle view mode"
              >
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  title="List View"
                  aria-label="List View"
                  aria-pressed={viewMode === "list"}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                    viewMode === "list"
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  }`}
                >
                  <List className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  title="Grid View"
                  aria-label="Grid View"
                  aria-pressed={viewMode === "grid"}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                    viewMode === "grid"
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  }`}
                >
                  <LayoutGrid className="size-4" />
                </button>
              </div>

              {/* Per Page Selector */}
              <select
                value={perPage}
                onChange={(e) => {
                  setPerPage(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Results per page"
                className="h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground shadow-xs focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value={10}>10 per page</option>
                <option value={25}>25 per page</option>
                <option value={50}>50 per page</option>
              </select>

              {/* Expandable Filters Toggle */}
              <Button
                type="button"
                variant={showFilters || activeFilterCount > 0 ? "soft" : "outline"}
                onClick={() => setShowFilters((v) => !v)}
                className="gap-1.5"
                aria-expanded={showFilters}
              >
                <Filter className="size-3.5" />
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span className="inline-flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                    {activeFilterCount}
                  </span>
                )}
                {showFilters ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
              </Button>
            </div>
          </div>

          {/* Collapsible Filter Panel */}
          {showFilters && (
            <div className="px-4 py-4 border-b border-border/70 bg-muted/20">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                {/* Customer Filter */}
                <div className="lg:col-span-3 space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Customer</label>
                  <select
                    value={draftCustomer}
                    onChange={(e) => setDraftCustomer(e.target.value)}
                    aria-label="Filter by customer"
                    className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs text-foreground shadow-xs focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="all">All Customers</option>
                    {customerFilterOptions.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Date Range Filter */}
                <div className="lg:col-span-4 space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Date Range</label>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="relative">
                      <DatePickerInput
                        value={draftDateFrom}
                        onChange={(e) => setDraftDateFrom(e.target.value)}
                        aria-label="Proposal date from"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="relative">
                      <DatePickerInput
                        value={draftDateTo}
                        onChange={(e) => setDraftDateTo(e.target.value)}
                        aria-label="Proposal date to"
                        className="h-9 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Status Filter */}
                <div className="lg:col-span-3 space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Status</label>
                  <select
                    value={draftStatus}
                    onChange={(e) => setDraftStatus(e.target.value)}
                    aria-label="Filter by status"
                    className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs text-foreground shadow-xs focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="all">All Status</option>
                    <option value="draft">Draft</option>
                    <option value="sent">Sent</option>
                    <option value="accepted">Accepted</option>
                    <option value="rejected">Rejected</option>
                    <option value="converted">Converted</option>
                  </select>
                </div>

                {/* Apply & Clear */}
                <div className="lg:col-span-2 flex items-center gap-2">
                  <Button type="button" variant="primary" className="flex-1 h-9" onClick={handleApplyFilters}>
                    Apply
                  </Button>
                  <Button type="button" variant="outline" className="h-9" onClick={handleClearFilters}>
                    Clear
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Content Area */}
          {isLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-muted-foreground">
              <Loader2 className="size-6 animate-spin text-primary" />
              <p className="text-xs font-medium">Loading sales proposals...</p>
            </div>
          ) : paginatedProposals.length === 0 ? (
            <div className="py-10 px-4">
              {hasActiveSearchOrFilter ? (
                <EmptyState
                  appearance="filled"
                  accent="primary"
                  backdrop="floor"
                  illustration="queries"
                  title="No proposals match your filters"
                  description="Try broadening your search query, date range, customer, or status filters."
                  actionLabel="Clear Filters"
                  onAction={handleClearFilters}
                />
              ) : (
                <EmptyState
                  appearance="filled"
                  accent="primary"
                  backdrop="floor"
                  illustration="receipts"
                  title="No sales proposals yet"
                  description="Create your first itemized sales proposal to email customers, track approvals, and convert to invoices."
                  actionLabel="Create Proposal"
                  onAction={() => router.push("/proposals/create")}
                />
              )}
            </div>
          ) : viewMode === "list" ? (
            /* LIST VIEW */
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border/80 bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th className="p-3 whitespace-nowrap">{renderSortButton("Proposal Number", "proposalNo")}</th>
                    <th className="p-3 whitespace-nowrap">{renderSortButton("Customer", "clientName")}</th>
                    <th className="p-3 whitespace-nowrap">{renderSortButton("Proposal Date", "proposalDate")}</th>
                    <th className="p-3 whitespace-nowrap">{renderSortButton("Due Date", "dueDate")}</th>
                    <th className="p-3 whitespace-nowrap text-right">{renderSortButton("Subtotal", "subtotal", true)}</th>
                    <th className="p-3 whitespace-nowrap text-right">{renderSortButton("Tax", "taxTotal", true)}</th>
                    <th className="p-3 whitespace-nowrap text-right">{renderSortButton("Total Amount", "totalAmount", true)}</th>
                    <th className="p-3 whitespace-nowrap text-right">{renderSortButton("Balance", "balance", true)}</th>
                    <th className="p-3 whitespace-nowrap">{renderSortButton("Status", "status")}</th>
                    <th className="p-3 whitespace-nowrap text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70 text-xs">
                  {paginatedProposals.map((p) => (
                    <tr key={p.id} className="hover:bg-muted/40 transition-colors">
                      {/* Proposal Number Pill */}
                      <td className="p-3 whitespace-nowrap">
                        <Link
                          href={`/proposals/${p.id}`}
                          className="inline-flex items-center rounded-md border border-primary/20 bg-primary/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-primary hover:bg-primary/15 transition-colors"
                        >
                          {p.proposalNo}
                        </Link>
                      </td>

                      {/* Customer */}
                      <td className="p-3 min-w-[210px]">
                        <div className="flex items-center gap-2.5">
                          {p.customerAvatar ? (
                            <img
                              src={p.customerAvatar}
                              alt={p.clientName}
                              className="size-8 rounded-lg object-cover border border-border/80 shrink-0"
                            />
                          ) : (
                            <div
                              className={`size-8 rounded-lg border text-[11px] font-bold flex items-center justify-center shrink-0 ${getAvatarAccent(
                                p.clientName,
                              )}`}
                            >
                              {getInitials(p.clientName)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <Link
                              href={`/proposals/${p.id}`}
                              className="font-semibold text-foreground hover:text-primary transition-colors block truncate"
                            >
                              {p.clientName}
                            </Link>
                            <span className="text-[11px] text-muted-foreground block truncate">
                              {p.clientEmail || "No email provided"}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Proposal Date */}
                      <td className="p-3 whitespace-nowrap text-muted-foreground tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="size-3.5 text-muted-foreground/70" />
                          {p.proposalDate}
                        </span>
                      </td>

                      {/* Due Date + Overdue Badge */}
                      <td className="p-3 whitespace-nowrap tabular-nums">
                        {p.dueDate ? (
                          <div className={p.isOverdue ? "text-rose-600 font-medium" : "text-muted-foreground"}>
                            <span className="inline-flex items-center gap-1.5">
                              <Calendar
                                className={`size-3.5 ${p.isOverdue ? "text-rose-600" : "text-muted-foreground/70"}`}
                              />
                              {p.dueDate}
                            </span>
                            {p.isOverdue && (
                              <span className="block text-[10px] font-semibold text-rose-600 pl-5">Overdue</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>

                      {/* Subtotal */}
                      <td className="p-3 whitespace-nowrap text-right text-muted-foreground tabular-nums">
                        {formatSystemAmount(p.subtotal, sysConfig)}
                      </td>

                      {/* Tax */}
                      <td className="p-3 whitespace-nowrap text-right text-muted-foreground tabular-nums">
                        {formatSystemAmount(p.taxTotal, sysConfig)}
                      </td>

                      {/* Total Amount */}
                      <td className="p-3 whitespace-nowrap text-right font-bold text-foreground tabular-nums">
                        {formatSystemAmount(p.totalAmount, sysConfig)}
                      </td>

                      {/* Balance */}
                      <td className="p-3 whitespace-nowrap text-right text-foreground/90 tabular-nums">
                        {formatSystemAmount(p.balance, sysConfig)}
                      </td>

                      {/* Status */}
                      <td className="p-3 whitespace-nowrap">
                        <Badge
                          variant="outline"
                          className={`text-[11px] font-medium px-2.5 py-0.5 border ${getProposalStatusBadgeClass(
                            p.status,
                          )}`}
                        >
                          {getProposalStatusLabel(p.status)}
                        </Badge>
                      </td>

                      {/* Actions */}
                      <td className="p-3 whitespace-nowrap text-right">{renderActionIcons(p)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            /* GRID VIEW (5-Column Responsive Cards matching reference screenshots) */
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              {paginatedProposals.map((p) => {
                const isBusy = busyActionId === p.id;
                return (
                  <div
                    key={p.id}
                    className="rounded-xl border border-border/80 bg-card shadow-xs hover:border-primary/40 hover:shadow-sm transition-all flex flex-col justify-between overflow-hidden"
                  >
                    <div className="p-3.5 space-y-3">
                      {/* Card Header: Customer */}
                      <div className="flex items-center gap-2.5">
                        {p.customerAvatar ? (
                          <img
                            src={p.customerAvatar}
                            alt={p.clientName}
                            className="size-9 rounded-lg object-cover border border-border/80 shrink-0"
                          />
                        ) : (
                          <div
                            className={`size-9 rounded-lg border text-xs font-bold flex items-center justify-center shrink-0 ${getAvatarAccent(
                              p.clientName,
                            )}`}
                          >
                            {getInitials(p.clientName)}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/proposals/${p.id}`}
                            className="text-xs font-bold text-foreground hover:text-primary transition-colors block truncate"
                          >
                            {p.clientName}
                          </Link>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {p.clientEmail || "No email"}
                          </p>
                        </div>
                      </div>

                      {/* Proposal No + Status */}
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <Link
                          href={`/proposals/${p.id}`}
                          className="inline-flex items-center rounded-md border border-primary/20 bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-primary hover:bg-primary/15 transition-colors truncate"
                        >
                          {p.proposalNo}
                        </Link>
                        <Badge
                          variant="outline"
                          className={`text-[10px] font-medium px-2 py-0.5 border shrink-0 ${getProposalStatusBadgeClass(
                            p.status,
                          )}`}
                        >
                          {getProposalStatusLabel(p.status)}
                        </Badge>
                      </div>

                      {/* Proposal Date & Due Date */}
                      <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                        <div>
                          <span className="text-muted-foreground block text-[10px]">Proposal Date</span>
                          <span className="inline-flex items-center gap-1 font-medium text-foreground mt-0.5 tabular-nums">
                            <Calendar className="size-3 text-muted-foreground" />
                            {p.proposalDate}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-muted-foreground block text-[10px]">Due Date</span>
                          <span
                            className={`inline-flex items-center justify-end gap-1 font-medium mt-0.5 tabular-nums ${
                              p.isOverdue ? "text-rose-600" : "text-foreground"
                            }`}
                          >
                            <Calendar className={`size-3 ${p.isOverdue ? "text-rose-600" : "text-muted-foreground"}`} />
                            {p.dueDate || "—"}
                          </span>
                          {p.isOverdue && (
                            <span className="block text-[10px] font-semibold text-rose-600">Overdue</span>
                          )}
                        </div>
                      </div>

                      {/* Totals */}
                      <div className="border-t border-border/70 pt-2.5 space-y-1 text-[11px]">
                        <div className="flex items-center justify-between text-muted-foreground">
                          <span>Subtotal</span>
                          <span className="tabular-nums font-medium text-foreground/90">
                            {formatSystemAmount(p.subtotal, sysConfig)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-muted-foreground">
                          <span>Tax</span>
                          <span className="tabular-nums font-medium text-foreground/90">
                            {formatSystemAmount(p.taxTotal, sysConfig)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between pt-1 font-bold text-xs text-foreground">
                          <span>Total</span>
                          <span className="tabular-nums">{formatSystemAmount(p.totalAmount, sysConfig)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Bottom Card Actions Bar */}
                    <div className="px-3.5 py-2.5 border-t border-border/70 bg-muted/20 flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          title="Download PDF"
                          aria-label={`Download PDF for ${p.proposalNo}`}
                          disabled={downloadingPdfId === p.id}
                          className="inline-flex size-7 items-center justify-center rounded-md text-amber-600 hover:bg-amber-500/10 transition-colors disabled:opacity-50"
                          onClick={() => handleDownloadPdf(p)}
                        >
                          {downloadingPdfId === p.id ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <PdfIcon className="size-3.5" />
                          )}
                        </button>
                        <Link
                          href={`/proposals/${p.id}`}
                          title="View Details"
                          className="inline-flex size-7 items-center justify-center rounded-md text-primary hover:bg-primary/10 transition-colors"
                        >
                          <Eye className="size-3.5" />
                        </Link>
                      </div>

                      <div className="flex items-center gap-1">
                        {(p.status === "draft" || p.status === "sent") && (
                          <button
                            type="button"
                            title="Send Proposal Email"
                            className="inline-flex size-7 items-center justify-center rounded-md text-sky-600 hover:bg-sky-500/10 transition-colors"
                            onClick={() => setSendTarget(p)}
                          >
                            <Send className="size-3.5" />
                          </button>
                        )}
                        {p.status === "sent" && (
                          <>
                            <button
                              type="button"
                              title="Accept Proposal"
                              disabled={isBusy}
                              className="inline-flex size-7 items-center justify-center rounded-md text-emerald-600 hover:bg-emerald-500/10 transition-colors"
                              onClick={() => handleStatusAction(p, "accept")}
                            >
                              <Check className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Reject Proposal"
                              disabled={isBusy}
                              className="inline-flex size-7 items-center justify-center rounded-md text-rose-600 hover:bg-rose-500/10 transition-colors"
                              onClick={() => handleStatusAction(p, "reject")}
                            >
                              <X className="size-3.5" />
                            </button>
                          </>
                        )}
                        {p.status === "accepted" && (
                          <button
                            type="button"
                            title="Convert to Invoice"
                            disabled={isBusy}
                            className="inline-flex size-7 items-center justify-center rounded-md text-primary hover:bg-primary/10 transition-colors"
                            onClick={() => handleConvertToInvoice(p)}
                          >
                            <Receipt className="size-3.5" />
                          </button>
                        )}
                        {(p.status === "draft" || p.status === "sent") && (
                          <Link
                            href={`/proposals/${p.id}/edit`}
                            title="Edit Proposal"
                            className="inline-flex size-7 items-center justify-center rounded-md text-sky-600 hover:bg-sky-500/10 transition-colors"
                          >
                            <Pencil className="size-3.5" />
                          </Link>
                        )}
                        <button
                          type="button"
                          title="Delete Proposal"
                          className="inline-flex size-7 items-center justify-center rounded-md text-rose-600 hover:bg-rose-500/10 transition-colors"
                          onClick={() => setDeleteTarget(p)}
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Footer Pagination */}
          {totalResults > 0 && (
            <div className="px-4 py-3 border-t border-border/70 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs text-muted-foreground">
              <div>
                Showing <span className="font-semibold text-foreground">{showingFrom}</span> to{" "}
                <span className="font-semibold text-foreground">{showingTo}</span> of{" "}
                <span className="font-semibold text-foreground">{totalResults}</span> results
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="gap-1"
                >
                  <ChevronLeft className="size-3.5" />
                  Previous
                </Button>

                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((pNum) => {
                    if (totalPages <= 7) return true;
                    return pNum === 1 || pNum === totalPages || Math.abs(pNum - safePage) <= 1;
                  })
                  .map((pNum, idx, arr) => {
                    const prev = arr[idx - 1];
                    const showEllipsis = prev && pNum - prev > 1;
                    return (
                      <div key={pNum} className="inline-flex items-center gap-1.5">
                        {showEllipsis && <span className="px-1 text-muted-foreground">…</span>}
                        <Button
                          type="button"
                          variant={pNum === safePage ? "primary" : "outline"}
                          size="sm"
                          className="w-8 px-0 tabular-nums"
                          onClick={() => setPage(pNum)}
                        >
                          {pNum}
                        </Button>
                      </div>
                    );
                  })}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="gap-1"
                >
                  Next
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
          )}
        </Card>

        {/* Send Proposal Email Modal */}
        <SendProposalDialog
          open={Boolean(sendTarget)}
          onOpenChange={(open) => {
            if (!open) setSendTarget(null);
          }}
          proposal={sendTarget}
          currencyConfig={sysConfig}
          onSent={() => refreshProposals()}
        />

        {/* Delete Proposal Confirmation Modal */}
        <DeleteProposalDialog
          open={Boolean(deleteTarget)}
          onOpenChange={(open) => {
            if (!open) setDeleteTarget(null);
          }}
          proposal={deleteTarget}
          onDeleted={() => refreshProposals()}
        />
      </div>
    </PlanGuard>
  );
}
