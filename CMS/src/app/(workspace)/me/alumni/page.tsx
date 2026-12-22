"use client";

import { Suspense, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { sanitizeHtml } from "@/lib/html-sanitizer";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useMeHubTab,
  MeHubTabBar,
  MeTabLoader,
  type MeHubTabItem,
} from "../_shared/use-me-hub-tab";
import {
  ShieldCheck,
  FileText,
  Receipt,
  Scale,
  Award,
  Download,
  Eye,
  Send,
  Lock,
  Printer,
  CheckCircle2,
  Clock,
} from "lucide-react";

const ALUMNI_TABS = ["payslips", "tax", "fnf", "letters"] as const;
type AlumniTab = (typeof ALUMNI_TABS)[number];

const TAB_ITEMS: ReadonlyArray<MeHubTabItem<AlumniTab>> = [
  { id: "payslips", label: "Historical Payslips", icon: Receipt },
  { id: "tax", label: "Form 16 & Tax", icon: FileText },
  { id: "fnf", label: "F&F & Adjustments", icon: Scale },
  { id: "letters", label: "Relieving & Experience Letters", icon: Award },
];

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function formatInr(amount: number | string | null | undefined) {
  const num = Number(amount || 0);
  const abs = Math.abs(num).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return num < 0 ? `-₹${abs}` : `₹${abs}`;
}

function formatDate(val?: string | null) {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function AlumniPortalContent() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useMeHubTab(ALUMNI_TABS, "payslips");
  const [previewLetter, setPreviewLetter] = useState<any | null>(null);
  const [requestOpen, setRequestOpen] = useState(false);
  const [reqDocType, setReqDocType] = useState<string>("FORM_16");
  const [reqFy, setReqFy] = useState<string>("2026-27");
  const [reqEmail, setReqEmail] = useState<string>("");
  const [reqNotes, setReqNotes] = useState<string>("");

  const { data: overview, isLoading, error } = useQuery<any>({
    queryKey: ["me-alumni-overview"],
    queryFn: async () => {
      const res: any = await api.get("/me/lifecycle/alumni/overview");
      return res?.data ?? res;
    },
  });

  const requestMutation = useMutation({
    mutationFn: async () =>
      api.post("/me/lifecycle/alumni/tax-pack-request", {
        documentType: reqDocType,
        financialYear: reqFy || undefined,
        deliveryEmail: reqEmail.trim() || undefined,
        purpose: reqNotes.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success("Re-issuance request submitted to HR/Payroll.");
      setRequestOpen(false);
      setReqNotes("");
      queryClient.invalidateQueries({ queryKey: ["me-alumni-overview"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to submit document re-issuance request.");
    },
  });

  const handleDownloadFile = async (url: string, filename: string) => {
    try {
      await api.download(url, filename);
      toast.success(`Downloaded ${filename}`);
    } catch (err: any) {
      toast.error(err?.message || "Download failed.");
    }
  };

  const openReissueDialog = (defaultDocType: string) => {
    setReqDocType(defaultDocType);
    setReqEmail(overview?.profile?.email || "");
    setRequestOpen(true);
  };

  const handlePrintLetter = (letter: any) => {
    if (typeof window === "undefined" || !letter) return;
    const win = window.open("", "_blank", "width=820,height=920");
    if (!win) return;
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${String(letter.title || "Official Letter").replace(/</g, "&lt;")}</title>
          <style>
            body { font-family: system-ui, -apple-system, sans-serif; padding: 40px; color: #111827; line-height: 1.6; }
            h1 { font-size: 20px; margin-bottom: 16px; border-bottom: 1px solid #e5e7eb; padding-bottom: 8px; }
          </style>
        </head>
        <body>
          <h1>${String(letter.title || "Official Letter").replace(/</g, "&lt;")}</h1>
          ${letter.contentHtml || "<p>No content available.</p>"}
        </body>
      </html>
    `);
    win.document.close();
    win.focus();
    win.print();
  };

  if (isLoading) {
    return <MeTabLoader label="Loading Read-Only Alumni Portal..." />;
  }

  if (error || !overview) {
    return (
      <Card className="border-border/80">
        <CardContent className="py-12 text-center space-y-2">
          <Lock className="size-8 mx-auto text-muted-foreground" />
          <p className="text-sm font-semibold">Alumni Records Unavailable</p>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            {(error as any)?.message ||
              "We could not resolve an alumni or employee historical profile for this session."}
          </p>
        </CardContent>
      </Card>
    );
  }

  const profile = overview.profile || {};
  const exitSummary = overview.exitSummary || null;
  const payslips: any[] = overview.historicalPayslips || [];
  const declarations: any[] = overview.taxAndForm16?.declarations || [];
  const statutoryDownloads: any[] = overview.taxAndForm16?.statutoryDownloads || [];
  const fnf = overview.fnfAndPostAdjustments?.fnfSettlement || null;
  const postAdjustments: any[] = overview.fnfAndPostAdjustments?.postFnfAdjustments || [];
  const postSummary = overview.fnfAndPostAdjustments?.summary || null;
  const letters: any[] = overview.letters || [];
  const docRequests: any[] = overview.documentRequests || [];

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* Calm Read-Only Alumni Banner — Zero Active Employee Mutation Controls */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-gradient-to-br from-slate-50 via-background to-slate-50/60 dark:from-slate-900/60 dark:via-background dark:to-slate-900/30 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className="bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold"
              >
                <Lock className="size-3" />
                Read-Only Alumni Access
              </Badge>
              {exitSummary?.exitCode && (
                <Badge variant="outline" className="text-[11px] font-mono">
                  {exitSummary.exitCode}
                </Badge>
              )}
              {overview.isAlumni ? (
                <Badge variant="outline" className="text-[11px] bg-emerald-500/10 text-emerald-700 border-emerald-500/30">
                  Former Employee Archive
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[11px] bg-sky-500/10 text-sky-700 border-sky-500/30">
                  Historical Archive Preview
                </Badge>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              {profile.fullName || "Alumni Archive"}
            </h1>
            <p className="text-xs text-muted-foreground max-w-2xl">
              {overview.readOnlyNotice}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-2 gap-3 rounded-xl border border-border/70 bg-background/80 p-3.5 text-xs min-w-[260px]">
            <div>
              <span className="text-muted-foreground block text-[11px]">Employee Code</span>
              <span className="font-semibold font-mono">{profile.employeeCode || "—"}</span>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px]">Department / Role</span>
              <span className="font-semibold">
                {profile.departmentName || "—"}
                {profile.designationName ? ` · ${profile.designationName}` : ""}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px]">Tenure</span>
              <span className="font-semibold tabular-nums">
                {formatDate(profile.joinedAt)} → {formatDate(exitSummary?.lastWorkingDay)}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px]">PAN / UAN</span>
              <span className="font-semibold font-mono">
                {profile.maskedPan || "—"} {profile.uan ? `· ${profile.uan}` : ""}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Clean Read-Only Artifact Tabs */}
      <MeHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={(t) => setActiveTab(t)} />

      {/* TAB 1: HISTORICAL PAYSLIPS */}
      {activeTab === "payslips" && (
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Receipt className="size-4 text-primary" />
                Published Historical Payslips ({payslips.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Only finalized, published salary statements are shown. Download official PDF copies anytime.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {payslips.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                No published historical payslips are on file for this account.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pay Period</TableHead>
                    <TableHead className="text-right">Gross Earnings</TableHead>
                    <TableHead className="text-right">Deductions</TableHead>
                    <TableHead className="text-right">Net Paid</TableHead>
                    <TableHead>Published On</TableHead>
                    <TableHead className="text-right">Download</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payslips.map((p: any) => {
                    const monthLabel = MONTHS[(Number(p.periodMonth) || 1) - 1] || `Month ${p.periodMonth}`;
                    return (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium text-sm">
                          {monthLabel} {p.periodYear}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-xs">
                          {formatInr(p.grossSalary)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-xs text-muted-foreground">
                          {formatInr(p.deductions)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                          {formatInr(p.netSalary)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDate(p.publishedAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 gap-1.5 text-xs"
                            onClick={() =>
                              handleDownloadFile(
                                p.downloadPdfUrl,
                                `Payslip_${profile.employeeCode || "Alumni"}_${p.periodYear}_${String(p.periodMonth).padStart(2, "0")}.pdf`
                              )
                            }
                          >
                            <Download className="size-3.5" /> PDF
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 2: FORM 16 & TAX */}
      {activeTab === "tax" && (
        <div className="space-y-5">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <FileText className="size-4 text-primary" />
                  Form 16 &amp; Statutory Tax Downloads
                </CardTitle>
                <CardDescription className="text-xs">
                  Download annual Form 16 / Form 12BB tax certificates or request signed re-issuance for ITR filing.
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => openReissueDialog("FORM_16")}>
                <Send className="size-3.5" />
                Request Form 16 Re-issuance
              </Button>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {statutoryDownloads.map((item: any, idx: number) => (
                <div
                  key={`${item.code}-${item.financialYear}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/80 p-3.5 bg-muted/20"
                >
                  <div>
                    <div className="font-semibold text-sm">{item.title}</div>
                    <div className="text-xs text-muted-foreground">
                      FY {item.financialYear} · Statutory PDF Certificate
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1.5 text-xs shrink-0"
                    onClick={() =>
                      handleDownloadFile(
                        item.downloadUrl,
                        `${item.code}_${item.financialYear}_${profile.employeeCode || "Alumni"}.pdf`
                      )
                    }
                  >
                    <Download className="size-3.5" /> Download
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Historical Tax Declarations</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {declarations.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4">No historical tax declarations archived.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Financial Year</TableHead>
                      <TableHead>Tax Regime</TableHead>
                      <TableHead className="text-right">Declared Deductions</TableHead>
                      <TableHead className="text-right">Approved Deductions</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {declarations.map((d: any) => (
                      <TableRow key={d.id}>
                        <TableCell className="font-medium text-xs">{d.financialYear}</TableCell>
                        <TableCell className="text-xs uppercase">{d.taxRegime}</TableCell>
                        <TableCell className="text-right tabular-nums text-xs">
                          {formatInr(d.totalDeductionClaimed)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-xs font-semibold">
                          {formatInr(d.totalDeductionApproved)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="capitalize text-[11px]">
                            {d.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: F&F & POST-F&F ADJUSTMENTS */}
      {activeTab === "fnf" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card>
              <CardContent className="pt-5">
                <div className="text-xs text-muted-foreground">Closed F&amp;F Settlement</div>
                <div className="text-xl font-bold tabular-nums mt-1">
                  {formatInr(fnf?.netPayable ?? 0)}
                </div>
                <div className="text-[11px] text-muted-foreground mt-1">
                  Status: <span className="capitalize font-medium">{fnf?.status || "Not finalized"}</span>
                  {fnf?.payoutDate ? ` · Paid ${formatDate(fnf.payoutDate)}` : ""}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <div className="text-xs text-muted-foreground">Post-F&amp;F Adjustments Net</div>
                <div
                  className={`text-xl font-bold tabular-nums mt-1 ${
                    Number(postSummary?.netAdjustmentDelta || 0) >= 0
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-rose-600"
                  }`}
                >
                  {Number(postSummary?.netAdjustmentDelta || 0) >= 0 ? "+" : ""}
                  {formatInr(postSummary?.netAdjustmentDelta || 0)}
                </div>
                <div className="text-[11px] text-muted-foreground mt-1">
                  {postAdjustments.length} approved/paid additional settlement(s)
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <div className="text-xs text-muted-foreground">Combined Effective Settled Total</div>
                <div className="text-xl font-bold tabular-nums text-primary mt-1">
                  {formatInr(postSummary?.combinedEffectiveSettlement ?? fnf?.netPayable ?? 0)}
                </div>
                <div className="text-[11px] text-muted-foreground mt-1">
                  Original F&amp;F preserved immutably
                </div>
              </CardContent>
            </Card>
          </div>

          {fnf && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">Full &amp; Final (F&amp;F) Statement Summary</CardTitle>
                    <CardDescription className="text-xs">
                      LWD: {formatDate(fnf.lastWorkingDay)} · Read-only final settlement record
                    </CardDescription>
                  </div>
                  <Badge variant="outline" className="capitalize">
                    {fnf.isClosed ? "Closed & Settled" : fnf.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-lg border p-3 bg-muted/20">
                    <span className="text-muted-foreground block">Prorated Salary</span>
                    <span className="font-semibold tabular-nums">{formatInr(fnf.proratedSalary)}</span>
                  </div>
                  <div className="rounded-lg border p-3 bg-muted/20">
                    <span className="text-muted-foreground block">Leave Encashment</span>
                    <span className="font-semibold tabular-nums">{formatInr(fnf.leaveEncashment)}</span>
                  </div>
                  <div className="rounded-lg border p-3 bg-muted/20">
                    <span className="text-muted-foreground block">Statutory Gratuity</span>
                    <span className="font-semibold tabular-nums">{formatInr(fnf.gratuityAmount)}</span>
                  </div>
                  <div className="rounded-lg border p-3 bg-muted/20">
                    <span className="text-muted-foreground block">Total Deductions / Tax</span>
                    <span className="font-semibold tabular-nums text-rose-600">
                      -{formatInr(fnf.totalDeducted)}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Post-F&amp;F Additional Settlements</CardTitle>
              <CardDescription className="text-xs">
                Approved and disbursed trailing bonuses, commissions, delayed reimbursements, or recoveries issued after F&amp;F closure.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {postAdjustments.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">
                  No post-settlement adjustments have been issued.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Description &amp; Type</TableHead>
                      <TableHead>Tax Treatment</TableHead>
                      <TableHead className="text-right">Net Impact</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Payout Reference</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {postAdjustments.map((adj: any) => (
                      <TableRow key={adj.id}>
                        <TableCell>
                          <div className="font-medium text-sm">{adj.title}</div>
                          <Badge variant="outline" className="text-[10px] capitalize mt-0.5">
                            {String(adj.type || "").replace(/_/g, " ")}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs capitalize text-muted-foreground">
                          {String(adj.taxTreatment || "").replace(/_/g, " ")}
                          {Number(adj.taxAmount || 0) > 0 && (
                            <div className="text-[11px]">TDS: {formatInr(adj.taxAmount)}</div>
                          )}
                        </TableCell>
                        <TableCell
                          className={`text-right tabular-nums font-semibold text-sm ${
                            Number(adj.signedNetImpact) >= 0
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-rose-600"
                          }`}
                        >
                          {Number(adj.signedNetImpact) >= 0 ? "+" : ""}
                          {formatInr(adj.signedNetImpact)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={adj.status === "paid" ? "default" : "secondary"}
                            className="capitalize text-[11px]"
                          >
                            {adj.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs font-mono text-muted-foreground">
                          {adj.payoutReference || "Pending disbursement"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: RELIEVING & EXPERIENCE LETTERS */}
      {activeTab === "letters" && (
        <div className="space-y-5">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Award className="size-4 text-primary" />
                  Issued Relieving, Experience &amp; HR Letters ({letters.length})
                </CardTitle>
                <CardDescription className="text-xs">
                  View and print official organization letters issued during or after your tenure.
                </CardDescription>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5"
                onClick={() => openReissueDialog("RELIEVING_LETTER")}
              >
                <Send className="size-3.5" />
                Request Relieving Letter Re-issue
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {letters.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  No generated HR letters found yet. Use &quot;Request Relieving Letter Re-issue&quot; to ask HR for a copy.
                </div>
              ) : (
                letters.map((letter: any) => (
                  <div
                    key={letter.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border/80 p-4 bg-muted/15"
                  >
                    <div>
                      <div className="font-semibold text-sm">{letter.title}</div>
                      <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                        <Badge variant="outline" className="text-[10px] capitalize">
                          {String(letter.letterType || "letter").replace(/_/g, " ")}
                        </Badge>
                        <span>Issued {formatDate(letter.issuedAt)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1.5 text-xs"
                        onClick={() => setPreviewLetter(letter)}
                      >
                        <Eye className="size-3.5" /> Preview
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1.5 text-xs"
                        onClick={() => handlePrintLetter(letter)}
                      >
                        <Printer className="size-3.5" /> Print / PDF
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" />
                Tracked Re-issuance Requests ({docRequests.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {docRequests.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4">
                  No document re-issuance requests submitted yet.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Document Type</TableHead>
                      <TableHead>Purpose / Notes</TableHead>
                      <TableHead>Requested On</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {docRequests.map((reqItem: any) => (
                      <TableRow key={reqItem.id}>
                        <TableCell className="text-xs font-semibold">
                          {String(reqItem.letterType || "").replace(/_/g, " ")}
                          {reqItem.financialYear ? ` (FY ${reqItem.financialYear})` : ""}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-md">
                          {reqItem.purpose}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDate(reqItem.createdAt)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={reqItem.status === "ISSUED" ? "default" : "secondary"}
                            className="text-[10px] gap-1"
                          >
                            {reqItem.status === "ISSUED" ? (
                              <CheckCircle2 className="size-3" />
                            ) : (
                              <Clock className="size-3" />
                            )}
                            {reqItem.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Letter Preview Modal */}
      <Dialog open={!!previewLetter} onOpenChange={(o) => !o && setPreviewLetter(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{previewLetter?.title}</DialogTitle>
            <DialogDescription>
              Issued on {formatDate(previewLetter?.issuedAt)} · Read-only verified copy
            </DialogDescription>
          </DialogHeader>
          <div
            className="max-h-[60vh] overflow-y-auto rounded-lg border bg-background p-5 prose prose-sm dark:prose-invert max-w-none"
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(previewLetter?.contentHtml || "") }}
          />
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => handlePrintLetter(previewLetter)}>
              <Printer className="size-3.5 mr-1.5" /> Print / Save PDF
            </Button>
            <Button size="sm" onClick={() => setPreviewLetter(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Form 16 / Relieving Letter Re-issuance Request Modal */}
      <Dialog open={requestOpen} onOpenChange={setRequestOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Request Alumni Document Re-issuance</DialogTitle>
            <DialogDescription className="text-xs">
              Creates a tracked request routed directly to HR &amp; Payroll for signed re-issuance.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Document Type</Label>
              <Select value={reqDocType} onValueChange={setReqDocType}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="FORM_16">Form 16 Annual Tax Certificate</SelectItem>
                  <SelectItem value="TAX_PACK">Full Annual Tax Pack (Form 16 + 12BB)</SelectItem>
                  <SelectItem value="RELIEVING_LETTER">Relieving Letter</SelectItem>
                  <SelectItem value="EXPERIENCE_LETTER">Experience Certificate</SelectItem>
                  <SelectItem value="FNF_STATEMENT">Signed F&amp;F Settlement Statement</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {(reqDocType === "FORM_16" || reqDocType === "TAX_PACK") && (
              <div className="space-y-1.5">
                <Label className="text-xs">Financial Year</Label>
                <Input
                  value={reqFy}
                  onChange={(e) => setReqFy(e.target.value)}
                  placeholder="e.g. 2025-26 or 2026-27"
                  className="h-9 text-xs"
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label className="text-xs">Personal Delivery Email</Label>
              <Input
                type="email"
                value={reqEmail}
                onChange={(e) => setReqEmail(e.target.value)}
                placeholder="personal@example.com"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Notes / Reason (Optional)</Label>
              <Textarea
                value={reqNotes}
                onChange={(e) => setReqNotes(e.target.value)}
                placeholder="e.g. Required for FY 2026-27 ITR filing or background verification"
                rows={3}
                className="text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setRequestOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={requestMutation.isPending}
              onClick={() => requestMutation.mutate()}
            >
              {requestMutation.isPending ? "Submitting..." : "Submit Request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function MeAlumniPortalPage() {
  return (
    <Suspense fallback={<MeTabLoader label="Loading Read-Only Alumni Portal..." />}>
      <AlumniPortalContent />
    </Suspense>
  );
}
