'use client';

import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DatePickerInput } from "@/components/ui/date-picker-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { EmptyState } from "@/components/system-states/empty-state";

interface LoginHistoryItem {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  ipAddress: string;
  location: string;
  browser: string;
  os: string;
  deviceType: string;
  language: string;
  role: string;
  loginAt: string;
}

interface AdminAuditLogItem {
  id: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  actorId: string | null;
  actorEmail: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  beforeJson?: unknown;
  afterJson?: unknown;
  createdAt: string;
}

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function downloadCsvFile(filename: string, headers: string[], rows: unknown[][]) {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const PRESET_AUDIT_ACTIONS = [
  "AUTH_LOGIN_SUCCESS",
  "AUTH_LOGIN_FAILED",
  "AUTH_LOCKOUT",
  "AUTH_LOGOUT",
  "PASSWORD_CHANGED",
  "PASSWORD_RESET_REQUESTED",
  "PASSWORD_RESET_COMPLETED",
  "ADMIN_PASSWORD_RESET",
  "SESSION_REVOKED",
  "SESSIONS_REVOKED_ALL",
  "REFRESH_TOKEN_REUSE_DETECTED",
  "MFA_VERIFY_FAILED",
  "RBAC_DENIED",
  "RBAC_EXPLICIT_DENY",
  "ROLE_DELETED",
  "USER_DISABLED",
  "USER_ENABLED",
  "USER_DELETED",
  "TENANT_SETTINGS_UPDATED",
  "TENANT_BRAND_UPDATED",
  "TENANT_IP_RESTRICTED",
  "TENANT_HOST_MISMATCH",
  "RATE_LIMIT_EXCEEDED",
];

const PRESET_AUDIT_ENTITIES = [
  "User",
  "Session",
  "DeviceSession",
  "WorkspaceRole",
  "Permission",
  "TenantSystemSettings",
  "TenantBranding",
  "Tenant",
  "Employee",
  "MediaFile",
];

export default function TenantAuditLogsConsoleTab({
  forcedTab,
}: {
  forcedTab?: "admin-audit" | "login-history";
}) {
  const { formatDateTime } = useWorkspaceSettings();

  const [activeTab, setActiveTab] = useState<"admin-audit" | "login-history">(
    forcedTab || "admin-audit"
  );

  useEffect(() => {
    if (forcedTab) {
      setActiveTab(forcedTab);
      return;
    }
    if (typeof window === "undefined") return;
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (tab === "login-history" || tab === "logins") {
      setActiveTab("login-history");
    } else if (tab === "admin-audit" || tab === "audit" || tab === "admin") {
      setActiveTab("admin-audit");
    }
  }, [forcedTab]);

  // Admin Audit Logs state (server-side pagination & filtering — P1-AUDIT-008)
  const [auditSearchInput, setAuditSearchInput] = useState("");
  const [appliedAuditSearch, setAppliedAuditSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("all");
  const [entityFilter, setEntityFilter] = useState("all");
  const [outcomeFilter, setOutcomeFilter] = useState("all");
  const [auditDateFrom, setAuditDateFrom] = useState("");
  const [auditDateTo, setAuditDateTo] = useState("");
  const [auditPage, setAuditPage] = useState(1);
  const [auditPerPage, setAuditPerPage] = useState(25);
  const [selectedAuditLog, setSelectedAuditLog] = useState<AdminAuditLogItem | null>(null);
  const [isExportingCsv, setIsExportingCsv] = useState(false);

  // User Login History state
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [deviceFilter, setDeviceFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [sortKey, setSortKey] = useState<"user" | "ip" | "role" | "time">("time");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  // 1. Admin Audit Logs (P1-AUDIT-008: server-side pagination, search, outcome, & dateFrom/dateTo filters)
  const {
    data: auditData,
    isLoading: isAuditLoading,
    isFetching: isAuditFetching,
    isError: isAuditError,
    error: auditError,
    refetch: refetchAudit,
  } = useQuery<{
    logs: AdminAuditLogItem[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }>({
    queryKey: [
      "tenant-admin-audit-logs",
      auditPage,
      auditPerPage,
      appliedAuditSearch,
      actionFilter,
      entityFilter,
      outcomeFilter,
      auditDateFrom,
      auditDateTo,
    ],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        page: auditPage,
        limit: auditPerPage,
      };
      if (appliedAuditSearch.trim()) params.search = appliedAuditSearch.trim();
      if (actionFilter !== "all") params.action = actionFilter;
      if (entityFilter !== "all") params.entityType = entityFilter;
      if (outcomeFilter !== "all") params.outcome = outcomeFilter;
      if (auditDateFrom) params.dateFrom = new Date(`${auditDateFrom}T00:00:00.000Z`).toISOString();
      if (auditDateTo) params.dateTo = new Date(`${auditDateTo}T23:59:59.999Z`).toISOString();

      const res: any = await api.get("/workspace/audit-logs", { params });
      const raw = res?.data || res || {};
      const logs = Array.isArray(raw.logs)
        ? raw.logs
        : Array.isArray(res?.logs)
          ? res.logs
          : Array.isArray(raw)
            ? raw
            : [];
      const total = Number(raw.total ?? res?.total ?? logs.length);
      const pageNum = Number(raw.page ?? res?.page ?? auditPage);
      const limitNum = Number(raw.limit ?? res?.limit ?? auditPerPage);
      const totalPagesNum = Math.max(
        1,
        Number(raw.totalPages ?? res?.totalPages ?? Math.ceil(total / Math.max(1, limitNum)))
      );
      return {
        logs,
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: totalPagesNum,
      };
    },
  });

  // 2. User Login History
  const {
    data: loginData,
    isLoading: isLoginLoading,
    isFetching: isLoginFetching,
    isError: isLoginError,
    error: loginError,
    refetch: refetchLogin,
  } = useQuery<{ items: LoginHistoryItem[]; total: number }>({
    queryKey: ["tenant-user-login-history"],
    queryFn: async () => {
      const res: any = await api.get("/workspace/login-history");
      const raw = res?.data || res || {};
      return {
        items: Array.isArray(raw.items) ? raw.items : [],
        total: Number(raw.total || 0),
      };
    },
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  const paginatedAuditLogs = auditData?.logs || [];
  const totalAuditCount = auditData?.total ?? paginatedAuditLogs.length;

  const uniqueActions = useMemo(
    () =>
      Array.from(
        new Set([...PRESET_AUDIT_ACTIONS, ...paginatedAuditLogs.map((l) => l.action).filter(Boolean)])
      ).sort(),
    [paginatedAuditLogs]
  );

  const uniqueEntities = useMemo(
    () =>
      Array.from(
        new Set([
          ...PRESET_AUDIT_ENTITIES,
          ...paginatedAuditLogs.map((l) => l.entityType).filter((x): x is string => Boolean(x)),
        ])
      ).sort(),
    [paginatedAuditLogs]
  );

  const auditTotalPages = auditData?.totalPages ?? Math.max(1, Math.ceil(totalAuditCount / auditPerPage));
  const safeAuditPage = Math.min(auditPage, auditTotalPages);
  const auditStartIdx = totalAuditCount === 0 ? 0 : (safeAuditPage - 1) * auditPerPage + 1;
  const auditEndIdx = Math.min(safeAuditPage * auditPerPage, totalAuditCount);
  const activeAuditFilterCount =
    (actionFilter !== "all" ? 1 : 0) +
    (entityFilter !== "all" ? 1 : 0) +
    (outcomeFilter !== "all" ? 1 : 0) +
    (auditDateFrom ? 1 : 0) +
    (auditDateTo ? 1 : 0) +
    (appliedAuditSearch.trim() ? 1 : 0);

  const allItems = loginData?.items || [];

  const uniqueRoles = useMemo(
    () => Array.from(new Set(allItems.map((i) => i.role).filter(Boolean))).sort(),
    [allItems]
  );

  const filteredItems = useMemo(() => {
    const q = appliedSearch.trim().toLowerCase();
    const list = allItems.filter((item) => {
      if (roleFilter !== "all" && item.role.toLowerCase() !== roleFilter.toLowerCase()) return false;
      if (deviceFilter !== "all" && item.deviceType.toLowerCase() !== deviceFilter.toLowerCase()) return false;
      if (!q) return true;
      return (
        item.userName.toLowerCase().includes(q) ||
        item.userEmail.toLowerCase().includes(q) ||
        item.ipAddress.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.browser.toLowerCase().includes(q) ||
        item.os.toLowerCase().includes(q) ||
        item.role.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      if (sortKey === "time") {
        const diff = new Date(a.loginAt).getTime() - new Date(b.loginAt).getTime();
        return sortDir === "asc" ? diff : -diff;
      }
      const getVal = (x: LoginHistoryItem) => {
        if (sortKey === "ip") return x.ipAddress.toLowerCase();
        if (sortKey === "role") return x.role.toLowerCase();
        return x.userName.toLowerCase();
      };
      return sortDir === "asc" ? getVal(a).localeCompare(getVal(b)) : getVal(b).localeCompare(getVal(a));
    });
    return list;
  }, [allItems, appliedSearch, roleFilter, deviceFilter, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / perPage));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = filteredItems.slice((safePage - 1) * perPage, safePage * perPage);
  const startIdx = filteredItems.length === 0 ? 0 : (safePage - 1) * perPage + 1;
  const endIdx = Math.min(safePage * perPage, filteredItems.length);

  const toggleSort = (key: "user" | "ip" | "role" | "time") => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir(key === "time" ? "desc" : "asc");
    }
  };

  const activeFilterCount = (roleFilter !== "all" ? 1 : 0) + (deviceFilter !== "all" ? 1 : 0);

  const handleExportCsv = async () => {
    if (isExportingCsv) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    if (activeTab === "admin-audit") {
      setIsExportingCsv(true);
      try {
        const exportRows: AdminAuditLogItem[] = [];
        const batchSize = 500;
        const maxRows = 5000;
        let currentPage = 1;
        let totalPagesAvailable = 1;

        while (currentPage <= totalPagesAvailable && exportRows.length < maxRows) {
          const params: Record<string, string | number> = {
            page: currentPage,
            limit: batchSize,
          };
          if (appliedAuditSearch.trim()) params.search = appliedAuditSearch.trim();
          if (actionFilter !== "all") params.action = actionFilter;
          if (entityFilter !== "all") params.entityType = entityFilter;
          if (outcomeFilter !== "all") params.outcome = outcomeFilter;
          if (auditDateFrom) params.dateFrom = new Date(`${auditDateFrom}T00:00:00.000Z`).toISOString();
          if (auditDateTo) params.dateTo = new Date(`${auditDateTo}T23:59:59.999Z`).toISOString();

          const res: any = await api.get("/workspace/audit-logs", { params });
          const raw = res?.data || res || {};
          const pageLogs: AdminAuditLogItem[] = Array.isArray(raw.logs)
            ? raw.logs
            : Array.isArray(res?.logs)
              ? res.logs
              : Array.isArray(raw)
                ? raw
                : [];
          exportRows.push(...pageLogs);
          const total = Number(raw.total ?? res?.total ?? exportRows.length);
          totalPagesAvailable = Math.max(
            1,
            Number(raw.totalPages ?? res?.totalPages ?? Math.ceil(total / batchSize))
          );
          if (pageLogs.length < batchSize) break;
          currentPage += 1;
        }

        const boundedRows = exportRows.slice(0, maxRows);
        if (boundedRows.length === 0) {
          toast.info("No admin audit log records match the current filters to export.");
          return;
        }
        downloadCsvFile(
          `tenant-admin-audit-logs-${dateStamp}.csv`,
          [
            "Timestamp",
            "Action",
            "Entity Type",
            "Entity ID",
            "Actor Email",
            "Actor ID",
            "IP Address",
            "Before State",
            "After State / Details",
          ],
          boundedRows.map((log) => [
            log.createdAt,
            log.action,
            log.entityType || "",
            log.entityId || "",
            log.actorEmail || "System",
            log.actorId || "",
            log.ipAddress || "",
            log.beforeJson !== undefined && log.beforeJson !== null ? JSON.stringify(log.beforeJson) : "",
            log.afterJson !== undefined && log.afterJson !== null ? JSON.stringify(log.afterJson) : "",
          ])
        );
        toast.success(`Exported ${boundedRows.length} filtered admin audit log records to CSV.`);
      } catch (err: any) {
        toast.error(err?.message || "Failed to export admin audit logs CSV.");
      } finally {
        setIsExportingCsv(false);
      }
      return;
    }

    if (filteredItems.length === 0) {
      toast.info("No login history records match the current filters to export.");
      return;
    }
    downloadCsvFile(
      `tenant-login-history-${dateStamp}.csv`,
      ["Login Time", "User Name", "Email", "Role", "IP Address", "Location", "Browser", "OS", "Device Type"],
      filteredItems.map((item) => [
        item.loginAt,
        item.userName,
        item.userEmail,
        item.role,
        item.ipAddress,
        item.location,
        item.browser,
        item.os,
        item.deviceType,
      ])
    );
    toast.success(`Exported ${filteredItems.length} login history records to CSV.`);
  };

  const isRefreshing = activeTab === "admin-audit" ? isAuditFetching : isLoginFetching;

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Tenant Audit Logs & Login History"
        description="Inspect administrative actions, entity mutations, login trails, and export compliance CSV reports."
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleExportCsv()}
              disabled={isExportingCsv}
              className="min-h-11 text-xs gap-1.5"
            >
              <i className={cn("ph text-sm", isExportingCsv ? "ph-spinner-gap animate-spin" : "ph-download-simple")} />
              {isExportingCsv ? "Exporting..." : "Export CSV"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => (activeTab === "admin-audit" ? refetchAudit() : refetchLogin())}
              disabled={isRefreshing}
              className="h-9 text-xs gap-1.5"
            >
              <i className={cn("ph ph-arrows-clockwise text-sm", isRefreshing && "animate-spin")} />
              Refresh
            </Button>
          </div>
        }
      />

      {/* Tab Switcher (hidden when parent hub controls tabs) */}
      {!forcedTab && (
      <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-border/80 bg-muted/40">
        <button
          type="button"
          onClick={() => setActiveTab("admin-audit")}
          className={cn(
            "px-4 py-2 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-2 cursor-pointer",
            activeTab === "admin-audit"
              ? "bg-card text-foreground shadow-xs border border-border/60"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <i className="ph ph-shield-check text-sm text-primary" />
          <span>Admin Audit Logs</span>
          <Badge variant="secondary" className="text-[10px] font-mono px-1.5 py-0 h-4">
            {totalAuditCount}
          </Badge>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("login-history")}
          className={cn(
            "px-4 py-2 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-2 cursor-pointer",
            activeTab === "login-history"
              ? "bg-card text-foreground shadow-xs border border-border/60"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <i className="ph ph-sign-in text-sm text-emerald-600" />
          <span>User Login History</span>
          <Badge variant="secondary" className="text-[10px] font-mono px-1.5 py-0 h-4">
            {loginData?.total ?? allItems.length}
          </Badge>
        </button>
      </div>
      )}

      {activeTab === "admin-audit" ? (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 space-y-4">
            {isAuditError && (
              <div
                role="alert"
                className="rounded-lg border border-destructive/40 bg-destructive/10 p-3.5 text-destructive flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-bold">Failed to load admin audit logs</p>
                  <p className="text-destructive/90">
                    {(auditError as any)?.message || "An error occurred while loading workspace audit logs."}
                  </p>
                </div>
                <Button type="button" size="sm" variant="outline" className="min-h-11 shrink-0" onClick={() => refetchAudit()}>
                  Retry
                </Button>
              </div>
            )}
            {/* Admin Audit Logs Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setAppliedAuditSearch(auditSearchInput);
                  setAuditPage(1);
                }}
                className="flex items-center gap-2 flex-1 min-w-[240px] max-w-md"
              >
                <div className="relative flex-1">
                  <i className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm" />
                  <Input
                    value={auditSearchInput}
                    onChange={(e) => {
                      setAuditSearchInput(e.target.value);
                      if (!e.target.value) setAppliedAuditSearch("");
                    }}
                    placeholder="Search actor email, action, entity, IP..."
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                <Button
                  type="submit"
                  size="sm"
                  className="h-9 px-4 text-xs bg-primary hover:bg-primary/90 text-primary-foreground"
                >
                  Search
                </Button>
              </form>

              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={actionFilter}
                  onValueChange={(v) => {
                    setActionFilter(v);
                    setAuditPage(1);
                  }}
                >
                  <SelectTrigger className="h-9 w-[180px] text-xs">
                    <SelectValue placeholder="All Actions" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Actions</SelectItem>
                    {uniqueActions.map((act) => (
                      <SelectItem key={act} value={act}>
                        {act}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={entityFilter}
                  onValueChange={(v) => {
                    setEntityFilter(v);
                    setAuditPage(1);
                  }}
                >
                  <SelectTrigger className="h-9 w-[160px] text-xs">
                    <SelectValue placeholder="All Entities" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Entities</SelectItem>
                    {uniqueEntities.map((ent) => (
                      <SelectItem key={ent} value={ent}>
                        {ent}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={outcomeFilter}
                  onValueChange={(v) => {
                    setOutcomeFilter(v);
                    setAuditPage(1);
                  }}
                >
                  <SelectTrigger className="h-11 w-[144px] text-xs">
                    <SelectValue placeholder="All Outcomes" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Outcomes</SelectItem>
                    <SelectItem value="SUCCESS">Success</SelectItem>
                    <SelectItem value="FAILURE">Failure</SelectItem>
                    <SelectItem value="DENIED">Denied</SelectItem>
                  </SelectContent>
                </Select>

                <Select
                  value={String(auditPerPage)}
                  onValueChange={(v) => {
                    setAuditPerPage(Number(v));
                    setAuditPage(1);
                  }}
                >
                  <SelectTrigger className="h-11 w-[132px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10 per page</SelectItem>
                    <SelectItem value="25">25 per page</SelectItem>
                    <SelectItem value="50">50 per page</SelectItem>
                    <SelectItem value="100">100 per page</SelectItem>
                  </SelectContent>
                </Select>

                {activeAuditFilterCount > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setActionFilter("all");
                      setEntityFilter("all");
                      setOutcomeFilter("all");
                      setAuditDateFrom("");
                      setAuditDateTo("");
                      setAuditSearchInput("");
                      setAppliedAuditSearch("");
                      setAuditPage(1);
                    }}
                    className="h-11 text-xs text-rose-600 hover:bg-rose-500/10"
                  >
                    Reset
                  </Button>
                )}
              </div>
            </div>

            {/* Date Range Filter Row (server-side dateFrom / dateTo) */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted-foreground font-medium">Date Range:</span>
              <DatePickerInput
                aria-label="Audit from date"
                value={auditDateFrom}
                onChange={(e) => {
                  setAuditDateFrom(e.target.value);
                  setAuditPage(1);
                }}
                className="h-11 w-auto text-xs bg-background"
              />
              <span className="text-muted-foreground">to</span>
              <DatePickerInput
                aria-label="Audit to date"
                value={auditDateTo}
                onChange={(e) => {
                  setAuditDateTo(e.target.value);
                  setAuditPage(1);
                }}
                className="h-11 w-auto text-xs bg-background"
              />
            </div>

            {/* Admin Audit Logs Table */}
            <div className="overflow-x-auto border border-border/80 rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border/70">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3.5">
                      Action
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3.5">
                      Entity
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3.5">
                      Actor
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3.5">
                      IP Address
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3.5">
                      Timestamp
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3.5 text-right">
                      Details
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {isAuditLoading ? (
                    <tr>
                      <td colSpan={6} className="p-10 text-center text-muted-foreground">
                        <i className="ph ph-spinner-gap animate-spin text-2xl text-primary block mx-auto mb-2" />
                        Loading administrative audit logs...
                      </td>
                    </tr>
                  ) : paginatedAuditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-10 text-center text-muted-foreground">
                        <EmptyState
                          compact
                          title="No administrative audit logs match your current filters."
                          description=""
                          className="my-0 border-0 rounded-none bg-transparent"
                        />
                      </td>
                    </tr>
                  ) : (
                    paginatedAuditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-muted/35 transition-colors align-middle">
                        <td className="p-3.5">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md font-mono text-[11px] font-semibold bg-primary/10 text-primary">
                            {log.action}
                          </span>
                        </td>
                        <td className="p-3.5">
                          <p className="font-semibold text-foreground leading-tight">
                            {log.entityType || "Workspace"}
                          </p>
                          {log.entityId && (
                            <p className="text-[11px] font-mono text-muted-foreground mt-0.5 truncate max-w-[200px]">
                              {log.entityId}
                            </p>
                          )}
                        </td>
                        <td className="p-3.5">
                          <p className="font-medium text-foreground">{log.actorEmail || "System"}</p>
                        </td>
                        <td className="p-3.5 font-mono text-muted-foreground">
                          {log.ipAddress || "—"}
                        </td>
                        <td className="p-3.5 font-medium text-foreground whitespace-nowrap">
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td className="p-3.5 text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedAuditLog(log)}
                            className="h-7 text-xs text-primary hover:bg-primary/10"
                          >
                            Inspect
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Admin Audit Logs Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border/60 text-xs text-muted-foreground">
              <span>
                Showing {auditStartIdx} to {auditEndIdx} of {totalAuditCount} records (Page {safeAuditPage} of {auditTotalPages})
              </span>
              <div className="inline-flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safeAuditPage <= 1 || isAuditFetching}
                  onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                  className="h-11 text-xs"
                >
                  <i className="ph ph-caret-left mr-1" />
                  Previous
                </Button>
                {Array.from({ length: auditTotalPages }, (_, i) => i + 1)
                  .slice(Math.max(0, safeAuditPage - 3), Math.min(auditTotalPages, safeAuditPage + 2))
                  .map((pNum) => (
                    <Button
                      key={pNum}
                      type="button"
                      size="sm"
                      variant={pNum === safeAuditPage ? "default" : "outline"}
                      disabled={isAuditFetching}
                      onClick={() => setAuditPage(pNum)}
                      className={cn(
                        "h-11 min-w-11 p-0 text-xs",
                        pNum === safeAuditPage && "bg-primary hover:bg-primary/90 text-primary-foreground border-primary"
                      )}
                    >
                      {pNum}
                    </Button>
                  ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safeAuditPage >= auditTotalPages || isAuditFetching}
                  onClick={() => setAuditPage((p) => Math.min(auditTotalPages, p + 1))}
                  className="h-11 text-xs"
                >
                  Next
                  <i className="ph ph-caret-right ml-1" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 space-y-4">
            {isLoginError && (
              <div
                role="alert"
                className="rounded-lg border border-destructive/40 bg-destructive/10 p-3.5 text-destructive flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-bold">Failed to load login history</p>
                  <p className="text-destructive/90">
                    {(loginError as any)?.message || "An error occurred while loading workspace login history."}
                  </p>
                </div>
                <Button type="button" size="sm" variant="outline" className="min-h-11 shrink-0" onClick={() => refetchLogin()}>
                  Retry
                </Button>
              </div>
            )}
            {/* Login History Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setAppliedSearch(searchInput);
                  setPage(1);
                }}
                className="flex items-center gap-2 flex-1 min-w-[240px] max-w-md"
              >
                <div className="relative flex-1">
                  <i className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm" />
                  <Input
                    value={searchInput}
                    onChange={(e) => {
                      setSearchInput(e.target.value);
                      if (!e.target.value) setAppliedSearch("");
                    }}
                    placeholder="Search by user name..."
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                <Button
                  type="submit"
                  size="sm"
                  className="h-9 px-4 text-xs bg-primary hover:bg-primary/90 text-primary-foreground"
                >
                  Search
                </Button>
              </form>

              <div className="flex items-center gap-2">
                <Select
                  value={String(perPage)}
                  onValueChange={(v) => {
                    setPerPage(Number(v));
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="h-9 w-[124px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10 per page</SelectItem>
                    <SelectItem value="25">25 per page</SelectItem>
                    <SelectItem value="50">50 per page</SelectItem>
                  </SelectContent>
                </Select>

                <Popover>
                  <PopoverTrigger asChild>
                    <Button type="button" variant="outline" size="sm" className="h-9 text-xs gap-1.5">
                      <i className="ph ph-funnel text-sm" />
                      Filters
                      {activeFilterCount > 0 && (
                        <span className="size-4 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                          {activeFilterCount}
                        </span>
                      )}
                      <i className="ph ph-caret-down text-xs opacity-70" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-60 p-4 space-y-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Role</Label>
                      <Select
                        value={roleFilter}
                        onValueChange={(v) => {
                          setRoleFilter(v);
                          setPage(1);
                        }}
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Roles</SelectItem>
                          {uniqueRoles.map((r) => (
                            <SelectItem key={r} value={r}>
                              {r}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Device Type</Label>
                      <Select
                        value={deviceFilter}
                        onValueChange={(v) => {
                          setDeviceFilter(v);
                          setPage(1);
                        }}
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Devices</SelectItem>
                          <SelectItem value="desktop">Desktop</SelectItem>
                          <SelectItem value="mobile">Mobile</SelectItem>
                          <SelectItem value="tablet">Tablet</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {activeFilterCount > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setRoleFilter("all");
                          setDeviceFilter("all");
                          setPage(1);
                        }}
                        className="w-full h-8 text-xs text-rose-600 hover:bg-rose-500/10"
                      >
                        Reset Filters
                      </Button>
                    )}
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            {/* Login History Table */}
            <div className="overflow-x-auto border border-border/80 rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border/70">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3.5">
                      <button
                        type="button"
                        onClick={() => toggleSort("user")}
                        className="inline-flex items-center gap-1 cursor-pointer hover:text-foreground"
                      >
                        User <i className="ph ph-arrows-down-up text-xs" />
                      </button>
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3.5">
                      <button
                        type="button"
                        onClick={() => toggleSort("ip")}
                        className="inline-flex items-center gap-1 cursor-pointer hover:text-foreground"
                      >
                        IP Address <i className="ph ph-arrows-down-up text-xs" />
                      </button>
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3.5">
                      Location &amp; Device
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3.5">
                      <button
                        type="button"
                        onClick={() => toggleSort("role")}
                        className="inline-flex items-center gap-1 cursor-pointer hover:text-foreground"
                      >
                        Role <i className="ph ph-arrows-down-up text-xs" />
                      </button>
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3.5">
                      <button
                        type="button"
                        onClick={() => toggleSort("time")}
                        className="inline-flex items-center gap-1 cursor-pointer hover:text-foreground"
                      >
                        Time <i className="ph ph-arrows-down-up text-xs" />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {isLoginLoading ? (
                    <tr>
                      <td colSpan={5} className="p-10 text-center text-muted-foreground">
                        <i className="ph ph-spinner-gap animate-spin text-2xl text-primary block mx-auto mb-2" />
                        Loading real-time login history...
                      </td>
                    </tr>
                  ) : paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-10 text-center text-muted-foreground">
                        <EmptyState
                          compact
                          title="No login history records found for your workspace yet."
                          description=""
                          className="my-0 border-0 rounded-none bg-transparent"
                        />
                      </td>
                    </tr>
                  ) : (
                    paginatedItems.map((item) => (
                      <tr key={item.id} className="hover:bg-muted/35 transition-colors align-middle">
                        <td className="p-3.5">
                          <p className="font-semibold text-foreground leading-tight">{item.userName}</p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">{item.userEmail}</p>
                        </td>
                        <td className="p-3.5 font-medium text-foreground">{item.ipAddress}</td>
                        <td className="p-3.5">
                          <div className="space-y-0.5 leading-snug">
                            <p className="font-semibold text-foreground">{item.location}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {item.browser} on {item.os}
                            </p>
                            <p className="text-[11px] text-muted-foreground">{item.deviceType}</p>
                            <p className="text-[11px] text-muted-foreground">Lang: {item.language}</p>
                          </div>
                        </td>
                        <td className="p-3.5">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            {item.role}
                          </span>
                        </td>
                        <td className="p-3.5 font-medium text-foreground whitespace-nowrap">
                          {formatDateTime(item.loginAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border/60 text-xs text-muted-foreground">
              <span>
                Showing {startIdx} to {endIdx} of {filteredItems.length} results
              </span>
              <div className="inline-flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 text-xs"
                >
                  <i className="ph ph-caret-left mr-1" />
                  Previous
                </Button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .slice(Math.max(0, safePage - 3), Math.min(totalPages, safePage + 2))
                  .map((pNum) => (
                    <Button
                      key={pNum}
                      type="button"
                      size="sm"
                      variant={pNum === safePage ? "default" : "outline"}
                      onClick={() => setPage(pNum)}
                      className={cn(
                        "h-8 w-8 p-0 text-xs",
                        pNum === safePage && "bg-primary hover:bg-primary/90 text-primary-foreground border-primary"
                      )}
                    >
                      {pNum}
                    </Button>
                  ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-8 text-xs"
                >
                  Next
                  <i className="ph ph-caret-right ml-1" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Inspect Audit Payload Modal */}
      <Dialog open={Boolean(selectedAuditLog)} onOpenChange={(o) => !o && setSelectedAuditLog(null)}>
        <DialogContent className="sm:max-w-xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              Audit Record: {selectedAuditLog?.action}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {selectedAuditLog?.entityType || "Workspace"}
              {selectedAuditLog?.entityId ? ` • ID: ${selectedAuditLog.entityId}` : ""} •{" "}
              {selectedAuditLog?.createdAt ? formatDateTime(selectedAuditLog.createdAt) : ""}
            </DialogDescription>
          </DialogHeader>
          {selectedAuditLog && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-border/70 bg-muted/30 p-3">
                <div>
                  <span className="text-[10px] uppercase text-muted-foreground font-semibold">Actor</span>
                  <p className="font-semibold text-foreground mt-0.5">{selectedAuditLog.actorEmail || "System"}</p>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-muted-foreground font-semibold">IP Address</span>
                  <p className="font-mono text-foreground mt-0.5">{selectedAuditLog.ipAddress || "—"}</p>
                </div>
              </div>
              {selectedAuditLog.beforeJson !== undefined && selectedAuditLog.beforeJson !== null && (
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Before State</Label>
                  <pre className="rounded-lg border border-border/70 bg-muted/40 p-3 text-[11px] font-mono overflow-x-auto max-h-48">
                    {JSON.stringify(selectedAuditLog.beforeJson, null, 2)}
                  </pre>
                </div>
              )}
              {selectedAuditLog.afterJson !== undefined && selectedAuditLog.afterJson !== null && (
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">After State / Details</Label>
                  <pre className="rounded-lg border border-border/70 bg-muted/40 p-3 text-[11px] font-mono overflow-x-auto max-h-60">
                    {JSON.stringify(selectedAuditLog.afterJson, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
