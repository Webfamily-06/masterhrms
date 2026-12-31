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
  Download,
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
  { key: "lastName", label: "Last Name *" },
  { key: "email", label: "Work Email *" },
  { key: "employeeCode", label: "Employee Code" },
  { key: "phone", label: "Phone Number" },
  { key: "position", label: "Position / Title" },
  { key: "department", label: "Department" },
  { key: "branch", label: "Branch" },
  { key: "employmentType", label: "Employment Type" },
  { key: "joinedAt", label: "Joined Date (YYYY-MM-DD)" },
  { key: "salary", label: "Monthly Gross Salary (₹)" },
  { key: "status", label: "Status (active / on_leave)" },
  { key: "pan", label: "PAN Number" },
  { key: "aadhaar", label: "Aadhaar Number" },
  { key: "bankName", label: "Bank Name" },
  { key: "bankAccount", label: "Bank Account Number" },
  { key: "bankIfsc", label: "IFSC Code" },
];

const DEMO_CSV_HEADERS = [
  "First_Name",
  "Last_Name",
  "Work_Email",
  "Employee_Code",
  "Phone",
  "Position",
  "Department",
  "Branch",
  "Employment_Type",
  "Joined_Date",
  "Salary",
  "Status",
  "PAN",
  "Aadhaar",
  "Bank_Name",
  "Bank_Account",
  "IFSC",
];

const DEMO_CSV_CONTENT = [
  DEMO_CSV_HEADERS.join(","),
  "Aarav,Patel,aarav.patel@company.com,EMP-8001,+919876543210,Product Lead,,,full_time,2026-01-15,120000,active,ABCDE1234F,234567890123,HDFC Bank,50100234567890,HDFC0001234",
  "Meera,Nair,meera.nair@company.com,EMP-8002,+919876543211,UX Designer,,,full_time,2026-02-01,95000,active,BCDEF2345G,345678901234,ICICI Bank,00040123456789,ICIC0000004",
  "Kunal,Verma,kunal.verma@company.com,EMP-8003,+919876543212,Backend Engineer,,,full_time,2026-02-15,110000,active,CDEFG3456H,456789012345,SBI Bank,30123456789012,SBIN0001234",
].join("\n");

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function autoMapHeader(header: string): string {
  const low = header.toLowerCase().replace(/[^a-z]/g, "");
  if (low.includes("first")) return "firstName";
  if (low.includes("last")) return "lastName";
  if (low.includes("email") || low.includes("mail")) return "email";
  if (low.includes("code") || low === "id" || low.includes("empid") || low.includes("employeecode")) return "employeeCode";
  if (low.includes("phone") || low.includes("mobile") || low.includes("contact")) return "phone";
  if (low.includes("dept") || low.includes("department")) return "department";
  if (low.includes("branch") && !low.includes("bank")) return "branch";
  if (low.includes("pos") || low.includes("title") || low.includes("desig") || low.includes("role")) return "position";
  if (low.includes("employmenttype") || low.includes("emptype") || low === "type") return "employmentType";
  if (low.includes("join") || low.includes("startdate") || low.includes("hiredate")) return "joinedAt";
  if (low.includes("sal") || low.includes("ctc")) return "salary";
  if (low === "status" || low.includes("empstatus")) return "status";
  if (low === "pan" || low.includes("pannumber") || low.includes("taxpayer")) return "pan";
  if (low.includes("aadhaar") || low.includes("aadhar")) return "aadhaar";
  if (low.includes("bankname")) return "bankName";
  if (low.includes("bankaccount") || low.includes("accountno") || low.includes("accountnumber")) return "bankAccount";
  if (low.includes("ifsc")) return "bankIfsc";
  return "skip";
}

function EmployeeImportPage() {
  const navigate = useNavigate();
  const [rawText, setRawText] = useState("");
  const [columnMap, setColumnMap] = useState<Record<string, string>>({});
  const [editableRows, setEditableRows] = useState<Record<string, string>[]>([]);
  const [dryRunReport, setDryRunReport] = useState<DryRunReport | null>(null);

  const parsedCsv = useMemo(() => {
    const lines = rawText.trim().split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return { headers: [] as string[], rows: [] as Record<string, string>[] };
    const headers = parseCsvLine(lines[0]);
    const rows = lines.slice(1).map((line) => {
      const vals = parseCsvLine(line);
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
      const hdrs = parseCsvLine(lines[0]);
      const autoMap: Record<string, string> = {};
      hdrs.forEach((h) => {
        autoMap[h] = autoMapHeader(h);
      });
      setColumnMap(autoMap);
      const rows = lines.slice(1).map((line) => {
        const vals = parseCsvLine(line);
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
    handleLoadText(DEMO_CSV_CONTENT);
  };

  const handleDownloadDemoCsv = () => {
    const blob = new Blob(["\uFEFF" + DEMO_CSV_CONTENT], { type: "text/csv;charset=utf-8;" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "masterhrms-employee-import-demo.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
    toast.success("Demo CSV sheet downloaded with matching import columns.");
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
        description="Download the Demo CSV template, upload your spreadsheet, map headers to HR fields, fix row errors inline, and validate via dry-run."
        icon={UploadCloud}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="outline" size="sm" onClick={handleDownloadDemoCsv} className="gap-1.5">
              <Download className="size-4" />
              Download Demo CSV
            </Button>
            <Button variant="outline" size="sm" onClick={handleLoadSample} className="gap-1.5">
              <ExcelIcon className="size-4" />
              Load Sample CSV
            </Button>
          </div>
        }
      />

      {/* Step 1: Upload / Paste */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <ExcelIcon className="size-4" />
              1. Upload or Paste CSV Data
            </CardTitle>
            <CardDescription className="text-xs">
              Follow the Demo CSV columns (<code className="text-[11px]">First_Name, Last_Name, Work_Email, Employee_Code, Phone, Position, Department, Branch, Employment_Type, Joined_Date, Salary, Status, PAN, Aadhaar, Bank_Name, Bank_Account, IFSC</code>) or upload any custom CSV and map headers in Step 2.
            </CardDescription>
          </div>
          <Button variant="secondary" size="sm" onClick={handleDownloadDemoCsv} className="gap-1.5 shrink-0 h-8 text-xs">
            <Download className="size-3.5" />
            Demo CSV Sheet
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          <AnimatedFileUpload
            variant="card"
            accept=".csv,text/csv"
            multiple={false}
            title="Upload Employee CSV"
            subtitle="CSV format · Demo CSV template & custom column headers supported"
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

            <div className="overflow-x-auto max-h-[520px] overflow-y-auto rounded-lg border border-border/80">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead className="w-12">#</TableHead>
                    {parsedCsv.headers.map((h) => (
                      <TableHead key={h} className="text-xs whitespace-nowrap">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeRows.map((row, rIdx) => {
                    const rowErr = dryRunReport.errors.some((e) => e.row === rIdx + 1);
                    return (
                      <TableRow key={rIdx} className={rowErr ? "bg-rose-500/5" : ""}>
                        <TableCell className="text-xs font-semibold">{rIdx + 1}</TableCell>
                        {parsedCsv.headers.map((h) => (
                          <TableCell key={h} className="p-1.5 min-w-[130px]">
                            <Input
                              value={row[h] || ""}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEditableRows((prev) =>
                                  prev.map((item, idx) => (idx === rIdx ? { ...item, [h]: val } : item))
                                );
                              }}
                              className="h-9 text-sm"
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
