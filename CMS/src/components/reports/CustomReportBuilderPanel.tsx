'use client';

import { useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, API_URL, getAuthHeaders } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Download, FileSpreadsheet, FileText, Mail, Play, Save, SlidersHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";

interface FieldMeta {
  key: string;
  label: string;
  type: string;
  sortable?: boolean;
}

interface CatalogEntry {
  label: string;
  description: string;
  fields: FieldMeta[];
}

export function CustomReportBuilderPanel() {
  const qc = useQueryClient();
  const [entitySource, setEntitySource] = useState<string>("employees");
  const [selectedFields, setSelectedFields] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchFilter, setSearchFilter] = useState<string>("");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [sortBy, setSortBy] = useState<string>("");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState<number>(1);
  const [pageSize] = useState<number>(20);

  // Save & Schedule state
  const [reportName, setReportName] = useState<string>("");
  const [scheduleCron, setScheduleCron] = useState<string>("");
  const [recipientsCsv, setRecipientsCsv] = useState<string>("");
  const [previewResult, setPreviewResult] = useState<any | null>(null);
  const [isExporting, setIsExporting] = useState<string | null>(null);

  const { data: catalogRes } = useQuery<{ data: Record<string, CatalogEntry> }>({
    queryKey: ["custom-report-catalog"],
    queryFn: () => api.get("/hr/wave4/report-definitions/catalog"),
  });

  const { data: savedDefsRes } = useQuery<{ data: any[] }>({
    queryKey: ["custom-report-definitions"],
    queryFn: () => api.get("/hr/wave4/report-definitions"),
  });

  const catalog = catalogRes?.data || {};
  const activeSourceMeta = catalog[entitySource];
  const savedDefs = savedDefsRes?.data || [];

  useEffect(() => {
    if (activeSourceMeta?.fields?.length) {
      setSelectedFields(activeSourceMeta.fields.slice(0, 6).map((f) => f.key));
      setSortBy("");
      setPage(1);
    }
  }, [entitySource, activeSourceMeta]);

  const toggleField = (key: string) => {
    setSelectedFields((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const buildSpec = (targetPage = page) => ({
    entitySource,
    selectedFields,
    filters: {
      ...(statusFilter && statusFilter !== "all" ? { status: statusFilter } : {}),
      ...(searchFilter.trim() ? { search: searchFilter.trim() } : {}),
      ...(dateFrom ? { dateFrom } : {}),
      ...(dateTo ? { dateTo } : {}),
    },
    ...(sortBy ? { sortBy, sortDir } : {}),
    page: targetPage,
    pageSize,
  });

  const previewMut = useMutation({
    mutationFn: (targetPage: number) =>
      api.post("/hr/wave4/report-definitions/preview", buildSpec(targetPage)),
    onSuccess: (res: any) => {
      setPreviewResult(res);
    },
    onError: (err: any) => toast.error(err?.message || "Failed to generate preview."),
  });

  const saveDefMut = useMutation({
    mutationFn: () =>
      api.post("/hr/wave4/report-definitions", {
        name: reportName.trim(),
        entitySource,
        selectedFields,
        filters: buildSpec().filters,
        scheduleCron: scheduleCron.trim() || null,
        recipients: recipientsCsv
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    onSuccess: () => {
      toast.success("Custom report definition saved.");
      setReportName("");
      setScheduleCron("");
      setRecipientsCsv("");
      qc.invalidateQueries({ queryKey: ["custom-report-definitions"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save report definition."),
  });

  const deleteDefMut = useMutation({
    mutationFn: (id: string) => api.delete(`/hr/wave4/report-definitions/${id}`),
    onSuccess: () => {
      toast.success("Saved report deleted.");
      qc.invalidateQueries({ queryKey: ["custom-report-definitions"] });
    },
  });

  const dispatchDefMut = useMutation({
    mutationFn: (id: string) => api.post(`/hr/wave4/report-definitions/${id}/dispatch`, {}),
    onSuccess: (res: any) => {
      toast.success(`Scheduled report queued (${res?.dispatched ?? 0} email(s)).`);
    },
    onError: (err: any) => toast.error(err?.message || "Failed to dispatch report email."),
  });

  const handleExport = async (format: "csv" | "pdf") => {
    if (selectedFields.length === 0) {
      toast.error("Select at least one authorized column before exporting.");
      return;
    }
    setIsExporting(format);
    try {
      const exportHeaders = getAuthHeaders({
        "Content-Type": "application/json",
        ...(typeof window !== "undefined" && window.location.host
          ? { "X-App-Host": window.location.host }
          : {}),
      });
      const resp = await fetch(`${API_URL}/hr/wave4/report-definitions/export`, {
        method: "POST",
        credentials: "include",
        headers: exportHeaders,
        body: JSON.stringify({
          ...buildSpec(1),
          format,
          title: reportName.trim() || activeSourceMeta?.label || "MasterHRMS Report",
        }),
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        throw new Error(body?.error || `Export failed (HTTP ${resp.status})`);
      }
      const blob = await resp.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${entitySource}-report-${new Date().toISOString().slice(0, 10)}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success(`Exported ${format.toUpperCase()} report.`);
    } catch (err: any) {
      toast.error(err?.message || `Failed to export ${format.toUpperCase()}.`);
    } finally {
      setIsExporting(null);
    }
  };

  return (
    <Card className="border rounded-xl bg-card">
      <CardHeader className="border-b pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg font-bold flex items-center gap-2">
              <SlidersHorizontal className="size-5 text-primary" /> Custom Report Builder &amp; Scheduler
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              Build tenant-isolated reports from authorized fields, preview with pagination, export PDF/CSV, or schedule email delivery.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              className="min-h-11 gap-1.5 text-xs font-semibold"
              disabled={isExporting !== null || selectedFields.length === 0}
              onClick={() => handleExport("csv")}
            >
              <FileSpreadsheet className="size-4" />
              {isExporting === "csv" ? "Exporting..." : "Export CSV"}
            </Button>
            <Button
              variant="outline"
              className="min-h-11 gap-1.5 text-xs font-semibold"
              disabled={isExporting !== null || selectedFields.length === 0}
              onClick={() => handleExport("pdf")}
            >
              <FileText className="size-4" />
              {isExporting === "pdf" ? "Exporting..." : "Export PDF"}
            </Button>
            <Button
              className="min-h-11 gap-1.5 text-xs font-bold"
              disabled={previewMut.isPending || selectedFields.length === 0}
              onClick={() => {
                setPage(1);
                previewMut.mutate(1);
              }}
            >
              <Play className="size-4" />
              {previewMut.isPending ? "Running..." : "Run Preview"}
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-5 space-y-6">
        {/* Source & Filters */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Data Source</Label>
            <Select value={entitySource} onValueChange={setEntitySource}>
              <SelectTrigger className="min-h-11 text-base">
                <SelectValue placeholder="Select source" />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(catalog).map(([key, meta]) => (
                  <SelectItem key={key} value={key}>
                    {meta.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-semibold">Status Filter</Label>
            <Input
              value={statusFilter === "all" ? "" : statusFilter}
              onChange={(e) => setStatusFilter(e.target.value.trim() || "all")}
              placeholder="e.g. active, approved, open"
              className="min-h-11 text-base"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-semibold">Search Keyword</Label>
            <Input
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter name, code, tag..."
              className="min-h-11 text-base"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-semibold">Sort Order</Label>
            <div className="flex gap-2">
              <Select value={sortBy || "default"} onValueChange={(v) => setSortBy(v === "default" ? "" : v)}>
                <SelectTrigger className="min-h-11 text-sm">
                  <SelectValue placeholder="Default" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">Default</SelectItem>
                  {(activeSourceMeta?.fields || [])
                    .filter((f) => f.sortable)
                    .map((f) => (
                      <SelectItem key={f.key} value={f.key}>
                        {f.label}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <Select value={sortDir} onValueChange={(v: any) => setSortDir(v)}>
                <SelectTrigger className="min-h-11 w-24 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="desc">Desc</SelectItem>
                  <SelectItem value="asc">Asc</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {/* Visual Column Picker */}
        <div className="space-y-2">
          <Label className="text-xs font-semibold">Authorized Columns ({selectedFields.length} selected)</Label>
          <div className="flex flex-wrap gap-2">
            {(activeSourceMeta?.fields || []).map((field) => {
              const checked = selectedFields.includes(field.key);
              return (
                <button
                  key={field.key}
                  type="button"
                  onClick={() => toggleField(field.key)}
                  className={`min-h-11 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                    checked
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-foreground border-border hover:bg-muted"
                  }`}
                >
                  {field.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Save & Schedule Email Delivery */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-3 border-t items-end">
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Save Report Name</Label>
            <Input
              value={reportName}
              onChange={(e) => setReportName(e.target.value)}
              placeholder="Monthly Active Headcount"
              className="min-h-11 text-base"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Cron Schedule (Optional)</Label>
            <Input
              value={scheduleCron}
              onChange={(e) => setScheduleCron(e.target.value)}
              placeholder="0 8 * * 1 (Every Mon 8 AM)"
              className="min-h-11 text-base"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Email Recipients (CSV)</Label>
            <Input
              value={recipientsCsv}
              onChange={(e) => setRecipientsCsv(e.target.value)}
              placeholder="hr@company.com, cfo@company.com"
              className="min-h-11 text-base"
            />
          </div>
          <Button
            variant="secondary"
            className="min-h-11 gap-1.5 font-semibold"
            disabled={saveDefMut.isPending || !reportName.trim() || selectedFields.length === 0}
            onClick={() => saveDefMut.mutate()}
          >
            <Save className="size-4" />
            {saveDefMut.isPending ? "Saving..." : "Save & Schedule"}
          </Button>
        </div>

        {/* Preview Results Table */}
        {previewResult && (
          <div className="space-y-3 pt-3 border-t">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">
                Preview: {previewResult.rows?.length || 0} rows shown (Total {previewResult.total || 0})
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="min-h-11"
                  disabled={page <= 1 || previewMut.isPending}
                  onClick={() => {
                    const p = Math.max(1, page - 1);
                    setPage(p);
                    previewMut.mutate(p);
                  }}
                >
                  Previous
                </Button>
                <span>
                  Page {previewResult.page} / {previewResult.totalPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  className="min-h-11"
                  disabled={page >= (previewResult.totalPages || 1) || previewMut.isPending}
                  onClick={() => {
                    const p = page + 1;
                    setPage(p);
                    previewMut.mutate(p);
                  }}
                >
                  Next
                </Button>
              </div>
            </div>
            <div className="overflow-x-auto border rounded-lg">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    {(previewResult.columns || []).map((col: FieldMeta) => (
                      <TableHead key={col.key} className="text-xs font-bold">
                        {col.label}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {previewResult.rows?.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={(previewResult.columns || []).length || 1} className="text-center py-6 text-xs text-muted-foreground">
                        No matching rows found for current filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    (previewResult.rows || []).map((row: any, idx: number) => (
                      <TableRow key={idx} className="text-xs">
                        {(previewResult.columns || []).map((col: FieldMeta) => (
                          <TableCell key={col.key}>{String(row[col.key] ?? "")}</TableCell>
                        ))}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        {/* Saved Definitions List */}
        {savedDefs.length > 0 && (
          <div className="space-y-2 pt-3 border-t">
            <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              Saved Report Definitions ({savedDefs.length})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {savedDefs.map((def: any) => (
                <div key={def.id} className="flex items-center justify-between p-3 rounded-lg border bg-muted/20 gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{def.name}</div>
                    <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                      <Badge variant="outline" className="text-[10px]">{def.entitySource}</Badge>
                      {def.scheduleCron && <span>Cron: {def.scheduleCron}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {def.scheduleCron && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="min-h-11"
                        title="Send scheduled email now"
                        onClick={() => dispatchDefMut.mutate(def.id)}
                      >
                        <Mail className="size-3.5" />
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="min-h-11 text-rose-600"
                      title="Delete saved report"
                      onClick={() => deleteDefMut.mutate(def.id)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
