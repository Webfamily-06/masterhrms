"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { useRootPrimaryHex } from "@/components/humanizen/hz-ui";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Download, FileText, HelpCircle, Send, ShieldCheck, Wallet } from "lucide-react";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

const formatINR = (val: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(val) || 0);

export default function MeEmployeePayslipsPage() {
  const [tab, setTab] = useState<"latest" | "history" | "tax">("latest");
  const [askOpen, setAskOpen] = useState(false);
  const [askText, setAskText] = useState("");
  const [selectedSlip, setSelectedSlip] = useState<any | null>(null);

  const { data: slipsRes, isLoading } = useQuery<any>({
    queryKey: ["me-payroll-payslips-ess"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/payroll/payslips");
      const raw = res?.data?.payslips || res?.payslips || res?.data || res || [];
      return Array.isArray(raw) ? raw : [];
    },
  });

  const { data: formsData } = useQuery<any>({
    queryKey: ["me-payroll-statutory-forms"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/api/v1/me/payroll/statutory-forms");
        return res?.data || res || {};
      } catch {
        return {};
      }
    },
  });

  const payslips: any[] = slipsRes || [];
  const latest = selectedSlip || payslips[0] || null;

  const { data: askMessages = [], refetch: refetchAsk } = useQuery<any[]>({
    queryKey: ["me-ask-payroll", latest?.id],
    enabled: Boolean(askOpen && latest?.id),
    queryFn: async () => {
      const res: any = await api.get(`/api/v1/figma-suite/me/payslips/${latest.id}/ask`);
      return res?.messages || res?.data?.messages || [];
    },
  });

  const askMutation = useMutation({
    mutationFn: async () =>
      api.post(`/api/v1/figma-suite/me/payslips/${latest.id}/ask`, {
        message: askText,
        role: "employee",
      }),
    onSuccess: () => {
      setAskText("");
      refetchAsk();
      toast.success("Sent question to Payroll team");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to send message"),
  });

  const ytd = useMemo(() => {
    return payslips.reduce(
      (acc, p) => {
        acc.gross += Number(p.grossSalary || p.basicSalary || 0);
        acc.deductions += Number(p.deductions || 0);
        acc.net += Number(p.netSalary || 0);
        return acc;
      },
      { gross: 0, deductions: 0, net: 0 }
    );
  }, [payslips]);

  const splitChartData = useMemo(() => {
    const net = Number(latest?.netSalary || 0);
    const tax = Number(latest?.tds || latest?.taxDeduction || 0);
    const statutory = Math.max(0, Number(latest?.deductions || 0) - tax);
    return [net, statutory, tax];
  }, [latest]);

  const rootPrimary = useRootPrimaryHex();

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="My Payslips & Tax Center"
        description="Inspect net pay split, month-over-month variances, statutory Form 16 certificates, or ask Payroll directly."
        actions={
          <div className="flex items-center gap-2">
            {latest && (
              <>
                <Button size="sm" variant="outline" onClick={() => setAskOpen(true)} className="gap-1.5">
                  <HelpCircle className="size-3.5 text-primary" /> Ask Payroll
                </Button>
                <Button
                  size="sm"
                  onClick={() =>
                    api.download(
                      `/api/v1/me/payroll/payslips/${latest.id}/download/pdf`,
                      `Payslip-${latest.periodYear || "2026"}-${latest.periodMonth || "01"}.pdf`
                    )
                  }
                  className="gap-1.5"
                >
                  <Download className="size-3.5" /> Download PDF
                </Button>
              </>
            )}
          </div>
        }
      />

      {/* Tabs */}
      <div className="flex items-center gap-1.5 border-b border-border/80 pb-3">
        {[
          { id: "latest", label: "Latest Payslip Breakdown" },
          { id: "history", label: `Pay History (${payslips.length})` },
          { id: "tax", label: "Statutory & Tax Forms" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as any)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tab === t.id ? "bg-primary text-primary-foreground" : "bg-card border border-border/80 text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: LATEST PAYSLIP */}
      {tab === "latest" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2 border-border/80">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Wallet className="size-4 text-primary" />
                    {latest ? `Pay Period ${latest.periodMonth}/${latest.periodYear}` : "No Published Payslip Yet"}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {latest ? "Verified bank transfer breakdown and earnings components." : "Your published monthly slips will appear here."}
                  </CardDescription>
                </div>
                {latest && <Badge variant="success">Published</Badge>}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {isLoading ? (
                <div className="h-44 rounded-lg bg-muted animate-pulse" />
              ) : !latest ? (
                <p className="text-sm text-muted-foreground py-8 text-center">No payslips found for your employee record yet.</p>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3 rounded-lg border border-border/80 bg-muted/20">
                      <p className="text-xs text-muted-foreground">Gross Earnings</p>
                      <p className="text-xl font-bold mt-0.5">{formatINR(latest.grossSalary || latest.basicSalary)}</p>
                    </div>
                    <div className="p-3 rounded-lg border border-border/80 bg-muted/20">
                      <p className="text-xs text-muted-foreground">Total Deductions</p>
                      <p className="text-xl font-bold text-rose-600 mt-0.5">−{formatINR(latest.deductions)}</p>
                    </div>
                    <div className="p-3 rounded-lg border border-primary/30 bg-primary/5">
                      <p className="text-xs text-primary font-semibold">Net Take-Home</p>
                      <p className="text-xl font-bold text-primary mt-0.5">{formatINR(latest.netSalary)}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                    <div className="p-3.5 rounded-lg border border-border/70 space-y-2 text-xs">
                      <p className="font-bold text-foreground uppercase tracking-wider text-[11px]">Earnings</p>
                      <div className="flex justify-between"><span>Basic Salary</span><span className="font-semibold">{formatINR(latest.basicSalary)}</span></div>
                      <div className="flex justify-between"><span>Allowances & Bonus</span><span className="font-semibold">{formatINR(Number(latest.grossSalary || 0) - Number(latest.basicSalary || 0))}</span></div>
                    </div>
                    <div className="p-3.5 rounded-lg border border-border/70 space-y-2 text-xs">
                      <p className="font-bold text-foreground uppercase tracking-wider text-[11px]">Deductions & Tax</p>
                      <div className="flex justify-between"><span>Income Tax / TDS</span><span className="font-semibold text-rose-600">−{formatINR(latest.tds || 0)}</span></div>
                      <div className="flex justify-between"><span>PF / ESI / Statutory</span><span className="font-semibold text-rose-600">−{formatINR(Math.max(0, Number(latest.deductions || 0) - Number(latest.tds || 0)))}</span></div>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="border-border/80">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold">Take-Home vs. Statutory Split</CardTitle>
              <CardDescription className="text-xs">YTD Net Received: {formatINR(ytd.net)}</CardDescription>
            </CardHeader>
            <CardContent>
              <Chart
                type="donut"
                height={230}
                options={{
                  chart: { type: "donut", fontFamily: "inherit", toolbar: { show: false } },
                  labels: ["Net Take-Home", "PF / Statutory", "Tax / TDS"],
                  colors: [rootPrimary, "#f59e0b", "#e11d48"],
                  legend: { position: "bottom", fontSize: "11px" },
                  dataLabels: { enabled: false },
                }}
                series={splitChartData.some((n) => n > 0) ? splitChartData : [1, 0, 0]}
              />
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: HISTORY */}
      {tab === "history" && (
        <Card className="border-border/80">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Period</TableHead>
                  <TableHead>Gross</TableHead>
                  <TableHead>Deductions</TableHead>
                  <TableHead>Net Pay</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payslips.map((p: any) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-semibold text-xs">{p.periodMonth}/{p.periodYear}</TableCell>
                    <TableCell className="text-xs">{formatINR(p.grossSalary || p.basicSalary)}</TableCell>
                    <TableCell className="text-xs text-rose-600">−{formatINR(p.deductions)}</TableCell>
                    <TableCell className="text-xs font-bold text-primary">{formatINR(p.netSalary)}</TableCell>
                    <TableCell className="text-right space-x-1">
                      <Button size="xs" variant="outline" onClick={() => { setSelectedSlip(p); setTab("latest"); }}>
                        Inspect
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() => api.download(`/api/v1/me/payroll/payslips/${p.id}/download/pdf`, `Payslip-${p.periodYear}-${p.periodMonth}.pdf`)}
                      >
                        <Download className="size-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {/* TAB 3: STATUTORY & TAX CERTIFICATES */}
      {tab === "tax" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="border-border/80">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" /> Employee Tax Profile
              </CardTitle>
              <CardDescription className="text-xs">Masked identity details linked to statutory filings.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between py-1.5 border-b border-border/60">
                <span className="text-muted-foreground">Employee Name</span>
                <span className="font-semibold">{formsData?.employeeInfo?.name || "—"}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-border/60">
                <span className="text-muted-foreground">Employee Code</span>
                <span className="font-semibold">{formsData?.employeeInfo?.code || "—"}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-border/60">
                <span className="text-muted-foreground">PAN (Masked)</span>
                <span className="font-mono font-semibold">{formsData?.employeeInfo?.pan || "Not provided"}</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground">EPF UAN</span>
                <span className="font-mono font-semibold">{formsData?.employeeInfo?.uan || "Not provided"}</span>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/80">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <FileText className="size-4 text-primary" /> Downloadable Tax Certificates
              </CardTitle>
              <CardDescription className="text-xs">Form 16 / 12BB & EPF declarations generated directly from verified payroll data.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {(formsData?.availableForms || []).map((f: any) => (
                <div key={f.code} className="flex items-center justify-between p-3 rounded-lg border border-border/70">
                  <div>
                    <p className="text-xs font-semibold text-foreground">{f.title}</p>
                    <p className="text-[11px] text-muted-foreground">{f.year ? `Assessment ${f.year}` : "Statutory filing"}</p>
                  </div>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      api.download(`/api/v1/me/payroll/statutory-forms/${f.code}/download`, `${f.code}.pdf`)
                    }
                    className="gap-1"
                  >
                    <Download className="size-3" /> PDF
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* IN-DRAWER ASK PAYROLL DIALOG (HumaniZen 15.4–15.7) */}
      <Dialog open={askOpen} onOpenChange={setAskOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Ask Payroll About This Payslip</DialogTitle>
            <DialogDescription>
              Send a direct inquiry regarding deductions, overtime, or tax withholding on pay period {latest?.periodMonth}/{latest?.periodYear}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 max-h-60 overflow-y-auto py-2">
            {askMessages.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6">No questions yet. Type your query below.</p>
            ) : (
              askMessages.map((m: any) => (
                <div key={m.id} className="p-2.5 rounded-lg border border-border/70 bg-muted/30 text-xs">
                  <div className="flex justify-between text-[10px] text-muted-foreground mb-1">
                    <span className="font-semibold text-foreground">{m.sender}</span>
                    <span>{new Date(m.createdAt).toLocaleString()}</span>
                  </div>
                  <p>{m.message}</p>
                </div>
              ))
            )}
          </div>
          <div className="flex gap-2">
            <Input
              value={askText}
              onChange={(e) => setAskText(e.target.value)}
              placeholder="e.g., Why did TDS increase this month?"
              className="text-xs"
            />
            <Button size="sm" onClick={() => askMutation.mutate()} disabled={!askText.trim() || askMutation.isPending}>
              <Send className="size-3.5" />
            </Button>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setAskOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
