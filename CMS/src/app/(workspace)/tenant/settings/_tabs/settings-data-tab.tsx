"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { format } from "date-fns";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/ui/stat-card";
import { Download, RefreshCw, ShieldCheck, Database, Users, Building2, FileText, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

interface SnapshotLog {
  id: string;
  action: string;
  actorEmail?: string | null;
  createdAt?: string;
  afterJson?: {
    employees?: number;
    departments?: number;
    branches?: number;
    payrollRuns?: number;
  } | null;
}

interface DataSummaryResponse {
  counts?: {
    employees?: number;
    departments?: number;
    branches?: number;
    leaveRequests?: number;
    payrollRuns?: number;
    documents?: number;
  };
  recentSnapshots?: SnapshotLog[];
  data?: DataSummaryResponse;
}

export default function TenantDataPage() {
  const qc = useQueryClient();
  const [exporting, setExporting] = useState<"export" | "snapshot" | null>(null);

  const { data: summaryData, isLoading, isError, error, refetch } = useQuery<DataSummaryResponse>({
    queryKey: ["tenant-data-summary"],
    queryFn: async () => {
      const res = await api.get<DataSummaryResponse>("/api/workspace/data-summary");
      return res?.data || res || {};
    },
  });

  const summaryErrorMessage =
    error instanceof Error ? error.message : "Unable to load workspace data summary right now.";

  const counts = summaryData?.counts || {};
  const recentSnapshots: SnapshotLog[] = Array.isArray(summaryData?.recentSnapshots)
    ? summaryData.recentSnapshots
    : [];

  const handleDownloadExport = async (mode: "export" | "snapshot") => {
    setExporting(mode);
    try {
      const bundle = await api.get<Record<string, unknown>>("/api/workspace/data-export", {
        params: { mode },
      });
      const jsonStr = JSON.stringify(bundle, null, 2);
      const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const dateStamp = new Date().toISOString().slice(0, 10);
      a.download = `workspace-${mode}-${dateStamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast.success(
        mode === "snapshot"
          ? "Workspace backup snapshot created and downloaded."
          : "Full workspace JSON export downloaded."
      );
      qc.invalidateQueries({ queryKey: ["tenant-data-summary"] });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to generate workspace export.";
      toast.error(msg);
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Data Export & Backups"
        description="Inspect live tenant record counts and download audited JSON backups of workforce, org, and payroll data."
        actions={
          <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5">
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Counts
          </Button>
        }
      />

      {isError && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Failed to load workspace data summary</p>
              <p className="text-xs text-destructive/90 mt-0.5">{summaryErrorMessage}</p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5 shrink-0 border-destructive/40 text-destructive hover:bg-destructive/10">
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Employees"
          value={isLoading || isError ? "—" : String(counts.employees ?? 0)}
          description="Active & archived records"
          icon={<Users className="h-4 w-4 text-primary" />}
        />
        <StatCard
          title="Departments & Branches"
          value={isLoading || isError ? "—" : `${counts.departments ?? 0} / ${counts.branches ?? 0}`}
          description="Org hierarchy units"
          icon={<Building2 className="h-4 w-4 text-emerald-600" />}
        />
        <StatCard
          title="Payroll Runs"
          value={isLoading || isError ? "—" : String(counts.payrollRuns ?? 0)}
          description="Processed pay batches"
          icon={<Database className="h-4 w-4 text-sky-600" />}
        />
        <StatCard
          title="HR Documents"
          value={isLoading || isError ? "—" : String(counts.documents ?? 0)}
          description="Vault & policy files"
          icon={<FileText className="h-4 w-4 text-amber-600" />}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Download className="h-4 w-4 text-primary" />
              Full Workspace Data Export
            </CardTitle>
            <CardDescription className="text-xs">
              Generate and download a live JSON archive of branches, departments, designations, employees, leave rules, holidays, and payroll summaries.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              variant="primary"
              size="sm"
              disabled={exporting !== null}
              onClick={() => handleDownloadExport("export")}
              className="gap-2 w-full"
            >
              <Download className="h-4 w-4" />
              {exporting === "export" ? "Generating Export..." : "Download Live Export (.JSON)"}
            </Button>
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              On-Demand Audited Snapshot
            </CardTitle>
            <CardDescription className="text-xs">
              Creates a signed audit trail entry and exports an immediate point-in-time workspace snapshot.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              variant="outline"
              size="sm"
              disabled={exporting !== null}
              onClick={() => handleDownloadExport("snapshot")}
              className="gap-2 w-full"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {exporting === "snapshot" ? "Creating Snapshot..." : "Create & Download Snapshot"}
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Recent Export &amp; Snapshot Audit Trail</CardTitle>
          <CardDescription className="text-xs">
            Live database log of workspace data exports and snapshot downloads.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {recentSnapshots.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4">No exports or snapshots recorded yet.</p>
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Action</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Triggered By</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Records Included</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {recentSnapshots.map((snap) => (
                    <tr key={snap.id} className="border-b border-border/60 last:border-0 hover:bg-muted/40 transition-colors text-xs">
                      <td className="p-3">
                        <Badge variant="soft">
                          {snap.action === "WORKSPACE_BACKUP_SNAPSHOT" ? "Snapshot" : "Data Export"}
                        </Badge>
                      </td>
                      <td className="p-3 font-medium text-foreground">{snap.actorEmail || "Admin"}</td>
                      <td className="p-3 text-muted-foreground">
                        {snap.afterJson
                          ? `${snap.afterJson.employees ?? 0} employees · ${snap.afterJson.departments ?? 0} depts`
                          : "—"}
                      </td>
                      <td className="p-3 text-muted-foreground">
                        {snap.createdAt ? format(new Date(snap.createdAt), "dd MMM yyyy, hh:mm a") : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
