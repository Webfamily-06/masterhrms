"use client";

import { useMemo, useState } from "react";
import { Link, useNavigate } from "@/src/lib/router-compat";
import { useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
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
import { ExcelIcon } from "@/components/ui/document-export-icons";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle,
  Loader2,
  Sliders,
  UploadCloud,
} from "lucide-react";
import { AnimatedFileUpload } from "@/components/file-upload";

interface DryRunReport {
  totalRecords: number;
  validCount: number;
  errorCount: number;
  errors: Array<{ row: number; field: string; message: string }>;
  preview: any[];
  canCommit: boolean;
  validatedRows: any[];
}

const TARGET_FIELDS = [
  { key: "skip", label: "— Ignore Column —" },
  { key: "firstName", label: "First Name *" },
  { key: "lastName", label: "Last Name" },
  { key: "email", label: "Work Email *" },
  { key: "employeeCode", label: "Employee ID" },
  { key: "position", label: "Position / Title" },
  { key: "salary", label: "Annual / Base Salary" },
];

function EmployeeImportPage() {
  const navigate = useNavigate();
  const [rawText, setRawText] = useState("");
  const [columnMap, setColumnMap] = useState<Record<string, string>>({});
  const [editableRows, setEditableRows] = useState<Record<string, string>[]>([]);
  const [dryRunReport, setDryRunReport] = useState<DryRunReport | null>(null);

  const parsedCsv = useMemo(() => {
    const lines = rawText.trim().split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return { headers: [] as string[], rows: [] as Record<string, string>[] };
    const headers = lines[0].split(",").map((h) => h.trim());
    const rows = lines.slice(1).map((line) => {
      const vals = line.split(",").map((v) => v.trim());
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = vals[idx] || "";
      });
      return obj;
    });
    return { headers, rows };
  }, [rawText]);

  const handleLoadText = (text: string) => {
    setRawText(text);
    setDryRunReport(null);
    const lines = text.trim().split(/\r?\n/).filter((l) => l.trim());
    if (lines.length >= 2) {
      const hdrs = lines[0].split(",").map((h) => h.trim());
      const autoMap: Record<string, string> = {};
      hdrs.forEach((h) => {
        const low = h.toLowerCase().replace(/[^a-z]/g, "");
        if (low.includes("first")) autoMap[h] = "firstName";
        else if (low.includes("last")) autoMap[h] = "lastName";
        else if (low.includes("email") || low.includes("mail")) autoMap[h] = "email";
        else if (low.includes("code") || low === "id" || low.includes("empid")) autoMap[h] = "employeeCode";
        else if (low.includes("pos") || low.includes("title") || low.includes("role")) autoMap[h] = "position";
        else if (low.includes("sal") || low.includes("ctc")) autoMap[h] = "salary";
        else autoMap[h] = "skip";
      });
      setColumnMap(autoMap);
      const rows = lines.slice(1).map((line) => {
        const vals = line.split(",").map((v) => v.trim());
        const obj: Record<string, string> = {};
        hdrs.forEach((h, idx) => {
          obj[h] = vals[idx] || "";
        });
        return obj;
      });
      setEditableRows(rows);
    }
  };

  const dryRunMutation = useMutation({
    mutationFn: async (rows: any[]) =>
      api.post("/api/v1/figma-suite/employees/import-mapped/dry-run", {
        rawRows: rows,
        columnMap,
      }),
    onSuccess: (res: any) => {
      const data: DryRunReport = res?.data || res;
      setDryRunReport(data);
      if (data.canCommit) {
        toast.success(`Validation passed: ${data.validCount} records ready.`);
      } else {
        toast.warning(`Found ${data.errorCount} validation issue(s). Fix cells inline below.`);
      }
    },
    onError: (err: any) => toast.error(err?.message || "Dry run failed"),
  });

  const commitMutation = useMutation({
    mutationFn: async (validatedRows: any[]) =>
      api.post("/hr/employees/import/commit", { validatedRows }),
    onSuccess: (res: any) => {
      toast.success(`Successfully imported ${res?.importedCount ?? dryRunReport?.validCount ?? 0} employees!`);
      navigate({ to: "/hr/employees" as any });
    },
    onError: (err: any) => toast.error(err?.message || "Commit failed"),
  });

  const handleLoadSample = () => {
    handleLoadText(`Full_First,Full_Last,Work_Mail,Staff_Code,Job_Title,Base_Salary
Aarav,Patel,aarav.patel@company.com,EMP-8001,Product Lead,140000
Meera,Nair,meera.nair@company.com,EMP-8002,UX Designer,110000
Kunal,Verma,kunal.verma@company.com,EMP-8003,Backend Engineer,130000`);
  };

  const handleFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      handleLoadText(String(reader.result || ""));
    };
    reader.readAsText(file);
  };

  const activeRows = editableRows.length > 0 ? editableRows : parsedCsv.rows;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <div className="flex items-center gap-2">
        <Link to="/hr/employees">
          <Button variant="ghost" size="sm" className="gap-1.5 h-8">
            <ArrowLeft className="h-4 w-4" />
            Back to Directory
          </Button>
        </Link>
      </div>

      <PageHeader
        title="Bulk Employee Import & Column Mapper"
        description="Upload any CSV format, map spreadsheet headers to HR fields, fix row errors inline, and validate via dry-run."
        icon={UploadCloud}
        actions={
          <Button variant="outline" size="sm" onClick={handleLoadSample} className="gap-1.5">
            <ExcelIcon className="size-4" />
            Load Sample CSV
          </Button>
        }
      />

      {/* Step 1: Upload / Paste */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <ExcelIcon className="size-4" />
            1. Upload or Paste CSV Data
          </CardTitle>
          <CardDescription className="text-xs">
            Any column names accepted — you can map your headers cleanly in Step 2.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <AnimatedFileUpload
            variant="card"
            accept=".csv,text/csv"
            multiple={false}
            title="Upload Employee CSV"
            subtitle="CSV format · Any column headers accepted"
            hintTitle="Drag & drop employee CSV file here"
            badgeLabel="CSV Parser"
            buttonLabel="Choose CSV File"
            onFileSelect={handleFileUpload}
            onRemoveFile={() => {
              setRawText("");
              setColumnMap({});
              setEditableRows([]);
              setDryRunReport(null);
            }}
            inputId="employee-import-csv-upload"
          />
          <textarea
            value={rawText}
            onChange={(e) => handleLoadText(e.target.value)}
            rows={5}
            className="w-full rounded-md border border-input bg-background p-3 text-xs shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
            placeholder="Paste CSV lines here or upload a .csv file above..."
          />
        </CardContent>
      </Card>

      {/* Step 2: Interactive Column Mapper */}
      {parsedCsv.headers.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Sliders className="h-4 w-4 text-primary" />
              2. Map File Columns to MasterHRMS Fields
            </CardTitle>
            <CardDescription className="text-xs">
              Match each uploaded column header to the corresponding employee directory attribute.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {parsedCsv.headers.map((header) => (
                <div key={header} className="p-3 rounded-lg border border-border/80 bg-muted/20 space-y-1.5">
                  <p className="text-xs font-semibold text-foreground truncate">CSV: {header}</p>
                  <Select
                    value={columnMap[header] || "skip"}
                    onValueChange={(val) => setColumnMap((prev) => ({ ...prev, [header]: val }))}
                  >
                    <SelectTrigger className="h-8 text-xs bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TARGET_FIELDS.map((tf) => (
                        <SelectItem key={tf.key} value={tf.key}>
                          {tf.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <Button
                onClick={() => dryRunMutation.mutate(activeRows)}
                disabled={dryRunMutation.isPending || activeRows.length === 0}
                className="gap-2"
              >
                {dryRunMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                Validate {activeRows.length} Mapped Rows
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 3: Validation Report & Inline Fixer */}
      {dryRunReport && (
        <Card className="border-t-4 border-t-primary">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-sm font-semibold">3. Validation Report & Inline Error Review</CardTitle>
                <CardDescription className="text-xs">
                  Evaluated {dryRunReport.totalRecords} mapped records. Fix any invalid emails or missing names directly in the table below.
                </CardDescription>
              </div>
              <Badge variant={dryRunReport.canCommit ? "success" : "destructive"}>
                {dryRunReport.canCommit ? "Ready to Commit" : `${dryRunReport.errorCount} Errors Detected`}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {dryRunReport.errors.length > 0 && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 space-y-1.5">
                <h4 className="text-xs font-semibold text-destructive flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4" />
                  Row Discrepancies ({dryRunReport.errors.length})
                </h4>
                <ul className="text-xs space-y-0.5 text-destructive/90 max-h-36 overflow-y-auto pl-4 list-disc">
                  {dryRunReport.errors.map((err, idx) => (
                    <li key={idx}>Row {err.row} ({err.field}): {err.message}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="overflow-x-auto rounded-lg border border-border/80">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead className="w-12">#</TableHead>
                    {parsedCsv.headers.slice(0, 6).map((h) => (
                      <TableHead key={h} className="text-xs">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeRows.slice(0, 20).map((row, rIdx) => {
                    const rowErr = dryRunReport.errors.some((e) => e.row === rIdx + 1);
                    return (
                      <TableRow key={rIdx} className={rowErr ? "bg-rose-500/5" : ""}>
                        <TableCell className="text-xs font-semibold">{rIdx + 1}</TableCell>
                        {parsedCsv.headers.slice(0, 6).map((h) => (
                          <TableCell key={h} className="p-1.5">
                            <Input
                              value={row[h] || ""}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEditableRows((prev) =>
                                  prev.map((item, idx) => (idx === rIdx ? { ...item, [h]: val } : item))
                                );
                              }}
                              className="h-7 text-xs"
                            />
                          </TableCell>
                        ))}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            <div className="flex items-center justify-between pt-2 border-t">
              <Button variant="outline" size="sm" onClick={() => dryRunMutation.mutate(activeRows)} disabled={dryRunMutation.isPending}>
                Re-Validate Edits
              </Button>
              <Button
                onClick={() => commitMutation.mutate(dryRunReport.validatedRows)}
                disabled={!dryRunReport.canCommit || commitMutation.isPending}
                className="gap-2 bg-primary text-primary-foreground"
              >
                {commitMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Confirm & Commit {dryRunReport.validCount} Employees
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default EmployeeImportPage;
