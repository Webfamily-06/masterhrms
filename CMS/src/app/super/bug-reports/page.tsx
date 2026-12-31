"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/system-states";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";

interface SuperBugReport {
  id: string;
  referenceId: string;
  tenantId: string | null;
  tenantName?: string;
  userId: string;
  userEmail: string | null;
  title: string;
  description: string;
  category: string;
  severity: "low" | "medium" | "high" | "critical";
  affectedModule: string;
  screenshotUrl: string | null;
  diagnostics: {
    deviceModel: string;
    appVersion: string;
    platform: "android" | "ios" | "web";
    osVersion: string;
    networkStatus: string;
    screenRoute: string;
    viewport?: string;
  };
  status: "open" | "triaged" | "resolved" | "closed";
  resolutionNotes?: string | null;
  createdAt: string;
  updatedAt?: string;
}

function resolveImg(url?: string | null): string | null {
  if (!url || !url.trim()) return null;
  if (/^https?:\/\//i.test(url) || url.startsWith("data:")) return url;
  if (url.startsWith("/uploads/")) return `/api${url}`;
  return url;
}

export default function SuperBugReportsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [platformFilter, setPlatformFilter] = React.useState("all");
  const [severityFilter, setSeverityFilter] = React.useState("all");
  const [selected, setSelected] = React.useState<SuperBugReport | null>(null);
  const [nextStatus, setNextStatus] = React.useState<SuperBugReport["status"]>("triaged");
  const [notes, setNotes] = React.useState("");
  const [currentPage, setCurrentPage] = React.useState(1);
  const pageSize = 15;

  const query = useQuery<SuperBugReport[]>({
    queryKey: ["super-bug-reports"],
    queryFn: async () => {
      const res = await api.get("/super/bug-reports");
      return ((res as any)?.data?.reports || (res as any)?.reports || []) as SuperBugReport[];
    },
    refetchInterval: 30_000,
  });

  const updateMut = useMutation({
    mutationFn: async (payload: { id: string; status: SuperBugReport["status"]; resolutionNotes: string }) => {
      return api.patch(`/super/bug-reports/${payload.id}`, {
        status: payload.status,
        resolutionNotes: payload.resolutionNotes,
      });
    },
    onSuccess: () => {
      toast.success("Bug report updated");
      setSelected(null);
      qc.invalidateQueries({ queryKey: ["super-bug-reports"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Update failed"),
  });

  const reports = query.data || [];
  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (platformFilter !== "all" && r.diagnostics?.platform !== platformFilter) return false;
      if (severityFilter !== "all" && r.severity !== severityFilter) return false;
      if (!q) return true;
      return `${r.referenceId} ${r.title} ${r.description} ${r.tenantName || ""} ${r.userEmail || ""} ${r.category}`
        .toLowerCase()
        .includes(q);
    });
  }, [reports, search, statusFilter, platformFilter, severityFilter]);

  const counts = React.useMemo(
    () => ({
      total: reports.length,
      open: reports.filter((r) => r.status === "open").length,
      triaged: reports.filter((r) => r.status === "triaged").length,
      resolved: reports.filter((r) => r.status === "resolved" || r.status === "closed").length,
      critical: reports.filter((r) => r.severity === "critical" || r.severity === "high").length,
    }),
    [reports]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedReports = React.useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, safePage]);

  const openInspector = (r: SuperBugReport) => {
    setSelected(r);
    setNextStatus(r.status);
    setNotes(r.resolutionNotes || "");
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Platform Bug Reports & Diagnostics"
        description="Review user-submitted issues from Android, iOS, and Web apps along with attached screenshots and sanitized diagnostics."
        actions={
          <Button size="sm" variant="outline" onClick={() => query.refetch()}>
            <i className="ph ph-arrows-clockwise mr-1.5" />
            Refresh
          </Button>
        }
      />

      {/* KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: "Total Bug Reports", value: counts.total, icon: "ph-duotone ph-bug", tone: "text-primary bg-primary/10" },
          { label: "Open / New", value: counts.open, icon: "ph-duotone ph-warning-circle", tone: "text-amber-600 bg-amber-500/10" },
          { label: "Triaged", value: counts.triaged, icon: "ph-duotone ph-magnifying-glass", tone: "text-sky-600 bg-sky-500/10" },
          { label: "Resolved / Closed", value: counts.resolved, icon: "ph-duotone ph-check-circle", tone: "text-emerald-600 bg-emerald-500/10" },
          { label: "High / Critical", value: counts.critical, icon: "ph-duotone ph-warning-octagon", tone: "text-rose-600 bg-rose-500/10" },
        ].map((k) => (
          <Card key={k.label} className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-muted-foreground">{k.label}</span>
                <span className={`h-7 w-7 rounded-lg flex items-center justify-center ${k.tone}`}>
                  <i className={`${k.icon} text-sm`} />
                </span>
              </div>
              <div className="text-xl font-bold text-foreground mt-2">{k.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search ref ID, title, email, tenant..."
          className="max-w-xs h-9 text-xs"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="triaged">Triaged</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>
        <select
          value={platformFilter}
          onChange={(e) => setPlatformFilter(e.target.value)}
          className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
        >
          <option value="all">All Platforms</option>
          <option value="android">Android</option>
          <option value="ios">iOS</option>
          <option value="web">Web</option>
        </select>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
        >
          <option value="all">All Severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>

      {/* Table */}
      {query.isLoading ? (
        <Card className="p-12 text-center text-xs text-muted-foreground">
          <i className="ph ph-spinner-gap animate-spin text-2xl text-primary block mx-auto mb-2" />
          Loading platform bug reports...
        </Card>
      ) : query.isError ? (
        <Card className="p-10 text-center border-destructive/30 bg-destructive/5 space-y-2">
          <p className="text-sm font-semibold text-destructive">Failed to load bug reports</p>
          <p className="text-xs text-muted-foreground">{(query.error as any)?.message || "Request failed"}</p>
          <Button size="sm" variant="outline" onClick={() => query.refetch()}>Retry</Button>
        </Card>
      ) : filtered.length === 0 ? (
        <EmptyState
          illustration="cases"
          title="No bug reports found"
          description="Bug reports submitted by Employees and HR users from Android, iOS, and Web apps will appear here."
        />
      ) : (
        <div className="overflow-x-auto border border-border/80 rounded-lg bg-card">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border/80">
                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Reference &amp; Issue</th>
                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Tenant / Reporter</th>
                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Platform / Version</th>
                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Severity &amp; Status</th>
                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {paginatedReports.map((r) => {
                const shot = resolveImg(r.screenshotUrl);
                return (
                  <tr
                    key={r.id}
                    onClick={() => openInspector(r)}
                    className="hover:bg-muted/40 transition-colors cursor-pointer"
                  >
                    <td className="p-3 max-w-sm">
                      <div className="flex items-start gap-2.5">
                        {shot && (
                          <img
                            src={shot}
                            alt=""
                            className="h-10 w-14 rounded-md object-cover border border-border/80 shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="font-mono text-[11px] font-bold text-primary">{r.referenceId}</div>
                          <div className="font-semibold text-foreground line-clamp-1">{r.title}</div>
                          <div className="text-[11px] text-muted-foreground line-clamp-1">{r.description}</div>
                        </div>
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="font-medium text-foreground">{r.tenantName || "Platform"}</div>
                      <div className="text-[11px] text-muted-foreground">{r.userEmail || r.userId}</div>
                    </td>
                    <td className="p-3">
                      <Badge variant="soft" className="text-[10px] uppercase">
                        {r.diagnostics?.platform || "web"} · v{r.diagnostics?.appVersion || "2.0.6"}
                      </Badge>
                      <div className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                        {r.diagnostics?.screenRoute || "/"}
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1">
                        <Badge
                          variant={
                            r.severity === "critical"
                              ? "destructive"
                              : r.severity === "high"
                              ? "warning"
                              : "info"
                          }
                          className="text-[10px]"
                        >
                          {r.severity}
                        </Badge>
                        <Badge
                          variant={
                            r.status === "resolved" || r.status === "closed"
                              ? "success"
                              : r.status === "triaged"
                              ? "info"
                              : "warning"
                          }
                          className="text-[10px]"
                        >
                          {r.status}
                        </Badge>
                      </div>
                      <div className="text-[10px] text-muted-foreground mt-1">
                        {new Date(r.createdAt).toLocaleString()}
                      </div>
                    </td>
                    <td className="p-3 text-right">
                      <Button size="xs" variant="outline" onClick={() => openInspector(r)}>
                        Review
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-border/60 bg-muted/20 text-xs text-muted-foreground">
              <div>
                Showing {(safePage - 1) * pageSize + 1} to {Math.min(safePage * pageSize, filtered.length)} of {filtered.length} bug reports
              </div>
              <div className="flex items-center gap-1.5">
                <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={safePage <= 1}>
                  Previous
                </Button>
                <span className="text-[11px] px-2 font-medium">Page {safePage} of {totalPages}</span>
                <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={safePage >= totalPages}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Detail & Triage Modal */}
      <Dialog open={Boolean(selected)} onOpenChange={(v) => !v && setSelected(null)}>
        <DialogContent className="sm:max-w-xl rounded-2xl max-h-[90vh] overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2 mb-1">
                  <Badge variant="soft" className="font-mono text-xs">{selected.referenceId}</Badge>
                  <Badge variant={selected.severity === "critical" ? "destructive" : "warning"}>
                    {selected.severity}
                  </Badge>
                  <Badge variant="secondary">{selected.category}</Badge>
                </div>
                <DialogTitle className="text-lg font-bold">{selected.title}</DialogTitle>
                <DialogDescription className="text-xs">
                  Reported by {selected.userEmail || selected.userId} ({selected.tenantName || "Platform"}) on{" "}
                  {new Date(selected.createdAt).toLocaleString()}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2">
                <div className="rounded-xl border border-border/80 bg-muted/20 p-3.5 text-sm whitespace-pre-line">
                  {selected.description}
                </div>

                {resolveImg(selected.screenshotUrl) && (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Attached Screenshot</Label>
                    <a
                      href={resolveImg(selected.screenshotUrl)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block overflow-hidden rounded-xl border border-border/80"
                    >
                      <img
                        src={resolveImg(selected.screenshotUrl)!}
                        alt="Bug screenshot"
                        className="w-full max-h-64 object-contain bg-muted/30"
                      />
                    </a>
                  </div>
                )}

                <div className="rounded-xl border border-border/80 bg-muted/30 p-3.5 grid grid-cols-2 gap-2 text-xs">
                  <div><strong>Platform:</strong> {selected.diagnostics?.platform?.toUpperCase()}</div>
                  <div><strong>App Version:</strong> v{selected.diagnostics?.appVersion}</div>
                  <div><strong>Device:</strong> {selected.diagnostics?.deviceModel}</div>
                  <div><strong>OS:</strong> {selected.diagnostics?.osVersion}</div>
                  <div><strong>Network:</strong> {selected.diagnostics?.networkStatus}</div>
                  <div><strong>Route:</strong> {selected.diagnostics?.screenRoute}</div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <Label className="text-xs">Triage Status</Label>
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as any)}
                      className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
                    >
                      <option value="open">Open</option>
                      <option value="triaged">Triaged</option>
                      <option value="resolved">Resolved</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Engineering Resolution Notes</Label>
                  <Textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Record fix commit, version release, or triage notes..."
                  />
                </div>
              </div>

              <DialogFooter className="gap-2">
                <Button size="sm" variant="outline" onClick={() => setSelected(null)}>
                  Close
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={updateMut.isPending}
                  onClick={() =>
                    updateMut.mutate({
                      id: selected.id,
                      status: nextStatus,
                      resolutionNotes: notes,
                    })
                  }
                >
                  {updateMut.isPending ? "Saving..." : "Save Status"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
