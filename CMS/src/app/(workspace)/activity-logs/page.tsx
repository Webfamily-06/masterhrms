'use client';
import {  createFileRoute  } from "@/src/lib/router-compat";
import { Fragment, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  MonthYearFilterBar,
  TablePaginationBar,
  extractAvailableYears,
  groupItemsByMonthYear,
} from "@/components/ui/month-year-pagination";
import { api } from "@/lib/api";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  ShieldAlert,
  Search,
  Download,
  Filter,
  Eye,
  Calendar,
  User,
  Activity,
  Layers,
  Loader2,
} from "lucide-react";
import { ExcelIcon } from "@/components/ui/document-export-icons";
import { toast } from "sonner";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";



import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";
interface ActivityLogItem {
  id: string;
  source: "audit_log" | "setting_audit";
  timestamp: string;
  actorId: string;
  actorEmail?: string;
  action: string;
  entityType: string;
  entityId?: string;
  ipAddress?: string;
  userAgent?: string;
  beforeJson?: unknown;
  afterJson?: unknown;
  details?: Record<string, any>;
  metadata?: unknown;
  metadataJson?: unknown;
}

function ActivityLogsPage() {
  const [search, setSearch] = useState("");
  const [selectedEntityType, setSelectedEntityType] = useState("all");
  const [yearFilter, setYearFilter] = useState("ALL");
  const [monthFilter, setMonthFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [isExporting, setIsExporting] = useState(false);
  const [selectedLogForDetails, setSelectedLogForDetails] = useState<ActivityLogItem | null>(null);

  const dateRange = useMemo(() => {
    if (yearFilter === "ALL" && monthFilter === "ALL") return { dateFrom: undefined, dateTo: undefined };
    const yr = yearFilter !== "ALL" ? Number(yearFilter) : new Date().getFullYear();
    if (monthFilter !== "ALL") {
      const m = Number(monthFilter);
      const from = new Date(yr, m - 1, 1);
      const to = new Date(yr, m, 0, 23, 59, 59, 999);
      return { dateFrom: from.toISOString(), dateTo: to.toISOString() };
    }
    return {
      dateFrom: new Date(yr, 0, 1).toISOString(),
      dateTo: new Date(yr, 11, 31, 23, 59, 59, 999).toISOString(),
    };
  }, [yearFilter, monthFilter]);

  // 1. Fetch activity logs
  const { data: logsResponse, isLoading, isError, error, refetch } = useQuery<{
    logs: ActivityLogItem[];
    pagination: { total: number; page: number; limit: number; totalPages: number };
  }>({
    queryKey: ["tenant-activity-logs", page, pageSize, selectedEntityType, search, dateRange.dateFrom, dateRange.dateTo],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(pageSize),
      });
      if (selectedEntityType !== "all") params.append("entityType", selectedEntityType);
      if (search.trim()) params.append("search", search.trim());
      if (dateRange.dateFrom) params.append("dateFrom", dateRange.dateFrom);
      if (dateRange.dateTo) params.append("dateTo", dateRange.dateTo);

      const res = await api.get<{
        logs: ActivityLogItem[];
        pagination: { total: number; page: number; limit: number; totalPages: number };
      }>(`/activity-logs?${params.toString()}`);
      return res || { logs: [], pagination: { total: 0, page: 1, limit: pageSize, totalPages: 1 } };
    },
    staleTime: 5000,
    retry: false,
  });

  const logs = logsResponse?.logs || (logsResponse as any)?.items || [];
  const availableYears = useMemo(() => {
    const curYear = new Date().getFullYear();
    return extractAvailableYears([
      `${curYear}-01-01`,
      `${curYear - 1}-01-01`,
      `${curYear - 2}-01-01`,
      ...logs.map((l: any) => l.timestamp || l.createdAt),
    ]);
  }, [logs]);
  const groupedLogs = useMemo(
    () => groupItemsByMonthYear(logs, (l: any) => l.timestamp || l.createdAt),
    [logs]
  );
  const pagination = logsResponse?.pagination || {
    total: (logsResponse as any)?.total || logs.length,
    page: (logsResponse as any)?.page || 1,
    limit: (logsResponse as any)?.limit || pageSize,
    totalPages: (logsResponse as any)?.totalPages || 1,
  };

  // P1-AUDIT-008: Authenticated blob download using consistent `search` filter (works with Bearer & cross-origin sessions)
  const handleExportCsv = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (selectedEntityType && selectedEntityType !== "all") params.set("entityType", selectedEntityType);
      if (dateRange.dateFrom) params.set("dateFrom", dateRange.dateFrom);
      if (dateRange.dateTo) params.set("dateTo", dateRange.dateTo);

      const blob = await api.get<Blob>("/activity-logs/export/csv", {
        params: Object.fromEntries(params.entries()),
        responseType: "blob",
      });
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `activity_logs_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(objectUrl);
      toast.success("Downloaded filtered RFC 4180 Activity Log CSV export.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to export activity logs CSV.");
    } finally {
      setIsExporting(false);
    }
  };

  const ENTITY_OPTIONS = [
    "all",
    "Employee",
    "Department",
    "LeaveApplication",
    "Invoice",
    "WebhookEndpoint",
    "Backup",
    "Setting",
    "User",
  ];

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* Header */}
      <PageHeader title="Activity & Audit Logs" description="Immutable, tenant-scoped ledger tracking all administrative mutations with automatic credential & PII redaction." badge={<><Badge variant="outline" className="text-xs font-mono">
              E10 Audit Engine
            </Badge></>} actions={<><Button
          size="sm"
          variant="outline"
          className="font-bold gap-1.5 self-start sm:self-auto text-xs min-h-11 px-4"
          onClick={handleExportCsv}
          disabled={isExporting}
        >
          {isExporting ? <Loader2 className="size-4 animate-spin" /> : <ExcelIcon className="size-4" />}
          {isExporting ? "Exporting..." : "Export CSV (RFC 4180)"}
        </Button></>} />

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            placeholder="Search action (e.g. employee.created, setting.updated)..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9 text-xs h-9"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider shrink-0 flex items-center gap-1">
            <Filter className="size-3" /> Entity:
          </span>
          <div className="flex gap-1">
            {ENTITY_OPTIONS.map((opt) => (
              <Button
                key={opt}
                variant={selectedEntityType === opt ? "default" : "outline"}
                size="sm"
                className="h-7 text-xs px-2.5 rounded-lg font-semibold capitalize"
                onClick={() => {
                  setSelectedEntityType(opt);
                  setPage(1);
                }}
              >
                {opt}
              </Button>
            ))}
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
      </div>

      {/* Error Banner */}
      {isError && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-destructive flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="size-4 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold">Unable to load activity logs</p>
              <p className="text-destructive/90">
                {(error as any)?.status === 403
                  ? "Access denied (403): Administrator or audit-log permission is required to view workspace activity logs."
                  : (error as any)?.message || "An unexpected error occurred while fetching activity logs."}
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" className="min-h-11 shrink-0" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      )}

      {/* Table Card */}
      <Card className="border shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="p-16 text-center">
            <Loader2 className="size-8 animate-spin mx-auto text-primary" />
            <p className="text-xs text-muted-foreground mt-2">Loading audit trail...</p>
          </div>
        ) : logs.length === 0 ? (
          <EmptyState compact title="No Audit Logs Found" description="No matching activity records recorded for the current filter criteria." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/50 border-b font-bold uppercase text-[10px] text-muted-foreground tracking-wider">
                <tr>
                  <th className="p-3">Timestamp</th>
                  <th className="p-3">Action</th>
                  <th className="p-3">Entity Type</th>
                  <th className="p-3">Actor</th>
                  <th className="p-3">IP Address</th>
                  <th className="p-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y font-mono text-[11px]">
                {groupedLogs.map((group) => (
                  <Fragment key={group.key}>
                    <tr className="bg-muted/30 font-sans">
                      <td colSpan={6} className="py-1.5 px-3">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                            {group.label}
                          </span>
                          <span className="text-[11px] text-muted-foreground tabular-nums">
                            {group.items.length} {group.items.length === 1 ? "event" : "events"}
                          </span>
                        </div>
                      </td>
                    </tr>
                    {group.items.map((log: any) => (
                      <tr key={log.id} className="hover:bg-muted/20 transition-colors">
                        <td className="p-3 text-muted-foreground whitespace-nowrap">
                          {new Date(log.timestamp || (log as any).createdAt).toLocaleString(undefined, {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </td>
                        <td className="p-3">
                          <Badge variant="outline" className="font-mono text-[10px] font-bold bg-card">
                            {log.action}
                          </Badge>
                        </td>
                        <td className="p-3 font-semibold text-foreground">{log.entityType}</td>
                        <td className="p-3 text-muted-foreground truncate max-w-[140px]">
                          {log.actorEmail || log.actorId}
                        </td>
                        <td className="p-3 text-muted-foreground">
                          {log.ipAddress || "Internal"}
                        </td>
                        <td className="p-3 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs font-semibold gap-1 text-primary hover:bg-primary/10"
                            onClick={() => setSelectedLogForDetails(log)}
                          >
                            <Eye className="size-3.5" /> Inspect
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        <TablePaginationBar
          page={pagination.page}
          pageSize={pageSize}
          totalItems={pagination.total}
          onPageChange={setPage}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
          pageSizeOptions={[10, 25, 50]}
          itemLabel="events"
        />
      </Card>

      {/* DETAIL INSPECTION MODAL */}
      <Dialog open={!!selectedLogForDetails} onOpenChange={(open) => !open && setSelectedLogForDetails(null)}>
        <DialogContent className="sm:max-w-xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Activity className="size-5 text-primary" /> Audit Record Inspection
            </DialogTitle>
            <DialogDescription className="text-xs">
              Raw state snapshot with automatic secret & PII sanitization.
            </DialogDescription>
          </DialogHeader>

          {selectedLogForDetails && (
            <div className="space-y-4 text-xs py-2">
              <div className="grid grid-cols-2 gap-2 p-3 rounded-lg border bg-muted/20 font-mono text-[11px]">
                <div>
                  <span className="text-muted-foreground text-[10px] uppercase font-bold">Action:</span>
                  <div className="font-bold text-foreground">{selectedLogForDetails.action}</div>
                </div>
                <div>
                  <span className="text-muted-foreground text-[10px] uppercase font-bold">Entity:</span>
                  <div className="font-bold text-foreground">{selectedLogForDetails.entityType} ({selectedLogForDetails.entityId || "N/A"})</div>
                </div>
                <div>
                  <span className="text-muted-foreground text-[10px] uppercase font-bold">Actor:</span>
                  <div className="text-foreground truncate">{selectedLogForDetails.actorEmail || selectedLogForDetails.actorId}</div>
                </div>
                <div>
                  <span className="text-muted-foreground text-[10px] uppercase font-bold">IP Address:</span>
                  <div className="text-foreground">{selectedLogForDetails.ipAddress || "Internal"}</div>
                </div>
              </div>

              {selectedLogForDetails.beforeJson !== undefined && selectedLogForDetails.beforeJson !== null && (
                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Before State (beforeJson)
                  </span>
                  <pre className="p-3 rounded-xl border bg-card text-[11px] font-mono overflow-x-auto max-h-48 leading-relaxed">
                    {JSON.stringify(selectedLogForDetails.beforeJson, null, 2)}
                  </pre>
                </div>
              )}

              {selectedLogForDetails.afterJson !== undefined && selectedLogForDetails.afterJson !== null && (
                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    After State (afterJson)
                  </span>
                  <pre className="p-3 rounded-xl border bg-card text-[11px] font-mono overflow-x-auto max-h-56 leading-relaxed">
                    {JSON.stringify(selectedLogForDetails.afterJson, null, 2)}
                  </pre>
                </div>
              )}

              {(selectedLogForDetails.details !== undefined ||
                (selectedLogForDetails as any).metadata !== undefined ||
                (selectedLogForDetails as any).metadataJson !== undefined ||
                (selectedLogForDetails.beforeJson == null && selectedLogForDetails.afterJson == null)) && (
                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Payload &amp; Redacted Metadata
                  </span>
                  <pre className="p-3 rounded-xl border bg-card text-[11px] font-mono overflow-x-auto max-h-64 leading-relaxed">
                    {JSON.stringify(
                      selectedLogForDetails.details ??
                        (selectedLogForDetails as any).metadata ??
                        (selectedLogForDetails as any).metadataJson ??
                        {},
                      null,
                      2
                    )}
                  </pre>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="pt-2 border-t">
            <Button size="sm" variant="outline" onClick={() => setSelectedLogForDetails(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default ActivityLogsPage;
