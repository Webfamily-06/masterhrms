"use client";

import { MeQueryErrorBanner } from "../../_shared/use-me-hub-tab";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  AlertCircle,
  CheckCircle2,
  Gift,
  Landmark,
  Loader2,
  Plus,
  Receipt,
  Save,
  Trash2,
} from "lucide-react";

const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

const formatINR = (val: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(
    Number(val) || 0
  );

interface SplitRow {
  id: string;
  accountHolder: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  splitType: "percentage" | "fixed";
  value: number;
  isPrimary: boolean;
}

function computeClientSplitPreview(netPay: number, splits: SplitRow[]) {
  const safeNet = Math.max(0, Number(netPay) || 0);
  if (splits.length === 0) return [];
  const hasFixed = splits.some((s) => s.splitType === "fixed");
  const primaryIdx = Math.max(0, splits.findIndex((s) => s.isPrimary));
  const amounts = new Array<number>(splits.length).fill(0);

  if (!hasFixed) {
    let allocated = 0;
    splits.forEach((s, idx) => {
      if (idx === primaryIdx) return;
      const amt = Math.round(((safeNet * (Number(s.value) || 0)) / 100) * 100) / 100;
      amounts[idx] = amt;
      allocated += amt;
    });
    amounts[primaryIdx] = Math.max(0, Math.round((safeNet - allocated) * 100) / 100);
  } else {
    let remaining = safeNet;
    const pctIndices: number[] = [];
    splits.forEach((s, idx) => {
      if (s.splitType === "fixed" && !s.isPrimary) {
        const wanted = Math.max(0, Number(s.value) || 0);
        const take = Math.min(remaining, wanted);
        amounts[idx] = Math.round(take * 100) / 100;
        remaining = Math.round((remaining - take) * 100) / 100;
      } else if (s.splitType === "percentage") {
        pctIndices.push(idx);
      }
    });
    if (pctIndices.length > 0) {
      let pctAlloc = 0;
      const anchor = pctIndices.includes(primaryIdx) ? primaryIdx : pctIndices[0];
      for (const idx of pctIndices) {
        if (idx === anchor) continue;
        const amt = Math.round(((remaining * (Number(splits[idx].value) || 0)) / 100) * 100) / 100;
        amounts[idx] = amt;
        pctAlloc += amt;
      }
      amounts[anchor] = Math.max(0, Math.round((remaining - pctAlloc) * 100) / 100);
    } else {
      amounts[primaryIdx] = remaining;
    }
  }

  return splits.map((s, idx) => ({
    ...s,
    payoutAmount: amounts[idx],
    sharePct: safeNet > 0 ? Math.round((amounts[idx] / safeNet) * 10000) / 100 : 0,
  }));
}

export default function MeFbpAndBankSplitTab() {
  const queryClient = useQueryClient();
  const [section, setSection] = useState<"fbp" | "bank-splits">("fbp");

  // ---- FBP Queries & State ----
  const { data: fbpData, isLoading: fbpLoading, isError: isFbpErr, refetch: refetchFbp } = useQuery<any>({
    queryKey: ["me-payroll-phase3-fbp"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/payroll/phase3/fbp");
      return res?.data ?? res ?? null;
    },
  });

  const [allocDraft, setAllocDraft] = useState<Record<string, number>>({});
  const [claimComp, setClaimComp] = useState("FUEL");
  const [claimAmount, setClaimAmount] = useState("");
  const [claimBillNumber, setClaimBillNumber] = useState("");
  const [claimReceiptUrl, setClaimReceiptUrl] = useState("");
  const [claimNotes, setClaimNotes] = useState("");

  useEffect(() => {
    const balances = fbpData?.componentBalances;
    if (!Array.isArray(balances)) return;
    const next: Record<string, number> = {};
    for (const b of balances) {
      next[b.code] = Number(b.declaredAnnual || 0);
    }
    setAllocDraft(next);
    if (balances.length > 0 && !balances.some((b: any) => b.code === claimComp)) {
      setClaimComp(balances[0].code);
    }
  }, [fbpData?.componentBalances]);

  const saveDeclMutation = useMutation({
    mutationFn: () => {
      const allocations = Object.entries(allocDraft).map(([componentCode, annualAmount]) => ({
        componentCode,
        annualAmount: Number(annualAmount) || 0,
      }));
      return api.put("/api/v1/me/payroll/phase3/fbp/declaration", {
        financialYear: fbpData?.financialYear,
        allocations,
      });
    },
    onSuccess: () => {
      toast.success("FBP annual declaration saved");
      queryClient.invalidateQueries({ queryKey: ["me-payroll-phase3-fbp"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to save FBP declaration"),
  });

  const submitClaimMutation = useMutation({
    mutationFn: () =>
      api.post("/api/v1/me/payroll/phase3/fbp/claims", {
        financialYear: fbpData?.financialYear,
        componentCode: claimComp,
        amount: Number(claimAmount),
        billNumber: claimBillNumber.trim(),
        receiptUrl: claimReceiptUrl.trim() || undefined,
        notes: claimNotes.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success("FBP claim submitted for HR verification");
      setClaimAmount("");
      setClaimBillNumber("");
      setClaimReceiptUrl("");
      setClaimNotes("");
      queryClient.invalidateQueries({ queryKey: ["me-payroll-phase3-fbp"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to submit FBP claim"),
  });

  // ---- Multi-Bank Splits Query & State ----
  const { data: splitData, isLoading: splitLoading } = useQuery<any>({
    queryKey: ["me-payroll-phase3-bank-splits"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/payroll/phase3/bank-splits");
      return res?.data ?? res ?? null;
    },
  });

  const [splits, setSplits] = useState<SplitRow[]>([]);
  const [previewNetPay, setPreviewNetPay] = useState<string>("85000");

  useEffect(() => {
    if (!splitData) return;
    if (Array.isArray(splitData.splits) && splitData.splits.length > 0) {
      setSplits(
        splitData.splits.map((s: any) => ({
          id: s.id,
          accountHolder: s.accountHolder || "",
          bankName: s.bankName || "",
          accountNumber: s.accountNumberMasked || s.accountNumber || "",
          ifsc: s.ifsc || "",
          splitType: s.splitType === "fixed" ? "fixed" : "percentage",
          value: Number(s.value || 0),
          isPrimary: Boolean(s.isPrimary),
        }))
      );
    } else {
      setSplits([
        {
          id: "acc-1",
          accountHolder: splitData.employeeName || "",
          bankName: "",
          accountNumber: "",
          ifsc: "",
          splitType: "percentage",
          value: 100,
          isPrimary: true,
        },
      ]);
    }
    if (Number(splitData.latestNetPay || 0) > 0) {
      setPreviewNetPay(String(splitData.latestNetPay));
    }
  }, [splitData]);

  const saveSplitsMutation = useMutation({
    mutationFn: () =>
      api.put("/api/v1/me/payroll/phase3/bank-splits", {
        splits: splits.map((s) => ({
          ...s,
          ifsc: s.ifsc.trim().toUpperCase(),
          value: Number(s.value) || 0,
        })),
      }),
    onSuccess: () => {
      toast.success("Multi-bank paycheck split saved securely");
      queryClient.invalidateQueries({ queryKey: ["me-payroll-phase3-bank-splits"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to save bank splits"),
  });

  const livePreviewLines = useMemo(
    () => computeClientSplitPreview(Number(previewNetPay) || 0, splits),
    [previewNetPay, splits]
  );

  const envelope = fbpData?.envelope || {
    annualEnvelope: 0,
    totalDeclared: 0,
    remainingUnallocated: 0,
    monthlyTaxExemptEstimate: 0,
  };
  const draftDeclaredTotal = Object.values(allocDraft).reduce((s, v) => s + (Number(v) || 0), 0);
  const exceedsEnvelope = envelope.annualEnvelope > 0 && draftDeclaredTotal > envelope.annualEnvelope;

  const addSplitRow = () => {
    if (splits.length >= 3) return;
    setSplits((prev) => [
      ...prev,
      {
        id: `acc-${Date.now()}`,
        accountHolder: splitData?.employeeName || "",
        bankName: "",
        accountNumber: "",
        ifsc: "",
        splitType: "fixed",
        value: 10000,
        isPrimary: prev.length === 0,
      },
    ]);
  };

  return (
    <div className="space-y-5">
      {isFbpErr && <MeQueryErrorBanner message="Unable to load flexible benefits & bank split settings." onRetry={() => void refetchFbp()} />}
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant={section === "fbp" ? "default" : "outline"}
          onClick={() => setSection("fbp")}
          className="gap-1.5"
        >
          <Gift className="h-3.5 w-3.5" /> Flexible Benefit Plan (FBP)
        </Button>
        <Button
          size="sm"
          variant={section === "bank-splits" ? "default" : "outline"}
          onClick={() => setSection("bank-splits")}
          className="gap-1.5"
        >
          <Landmark className="h-3.5 w-3.5" /> Multi-Bank Paycheck Split
        </Button>
      </div>

      {/* SECTION 1: FBP DECLARATION & CLAIMS */}
      {section === "fbp" && (
        <div className="space-y-5">
          {fbpLoading ? (
            <div className="rounded-xl border p-8 text-center text-xs text-muted-foreground">
              Loading Flexible Benefit Plan envelope...
            </div>
          ) : !fbpData ? (
            <div className="rounded-xl border p-8 text-center text-xs text-muted-foreground">
              FBP profile unavailable for this account. Ensure your employee profile is linked.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs text-muted-foreground">Annual FBP Envelope</div>
                    <div className="text-xl font-bold tabular-nums mt-1">{formatINR(envelope.annualEnvelope)}</div>
                    <div className="text-[11px] text-muted-foreground">FY {fbpData.financialYear}</div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs text-muted-foreground">Draft / Active Declared</div>
                    <div
                      className={`text-xl font-bold tabular-nums mt-1 ${
                        exceedsEnvelope ? "text-rose-600" : "text-primary"
                      }`}
                    >
                      {formatINR(draftDeclaredTotal)}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {exceedsEnvelope ? "Exceeds FBP envelope!" : `Unallocated: ${formatINR(Math.max(0, envelope.annualEnvelope - draftDeclaredTotal))}`}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs text-muted-foreground">Monthly Tax-Exempt Est.</div>
                    <div className="text-xl font-bold text-emerald-600 tabular-nums mt-1">
                      {formatINR(envelope.monthlyTaxExemptEstimate)}/mo
                    </div>
                    <div className="text-[11px] text-muted-foreground">Subject to approved receipts</div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs text-muted-foreground">Remaining Claimable</div>
                    <div className="text-xl font-bold tabular-nums mt-1">{formatINR(envelope.remainingClaimable || 0)}</div>
                    <div className="text-[11px] text-muted-foreground">
                      Approved: {formatINR(envelope.totalClaimedApproved || 0)}
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Annual Declaration Editor */}
                <Card className="lg:col-span-7">
                  <CardHeader>
                    <CardTitle className="text-base">Annual FBP Declaration</CardTitle>
                    <CardDescription>
                      Allocate your tax-exempt flexible benefits across eligible components within your annual envelope.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {(fbpData.componentBalances || []).map((comp: any) => {
                      const val = Number(allocDraft[comp.code] || 0);
                      const overCap = val > Number(comp.annualCap || 0);
                      return (
                        <div key={comp.code} className="rounded-lg border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold">{comp.name}</span>
                              <Badge variant="outline" className="text-[10px] font-mono">{comp.code}</Badge>
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              Cap: {formatINR(comp.annualCap)}/yr · Balance left: {formatINR(comp.remainingBalance)}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <Input
                              type="number"
                              min={0}
                              max={comp.annualCap}
                              step={500}
                              value={val}
                              onChange={(e) =>
                                setAllocDraft((p) => ({ ...p, [comp.code]: Number(e.target.value) || 0 }))
                              }
                              className={`h-9 w-32 text-right text-xs tabular-nums ${overCap ? "border-rose-500" : ""}`}
                            />
                            <span className="text-[11px] text-muted-foreground w-16 text-right tabular-nums">
                              {formatINR(val / 12)}/mo
                            </span>
                          </div>
                        </div>
                      );
                    })}

                    <Button
                      type="button"
                      size="sm"
                      disabled={exceedsEnvelope || saveDeclMutation.isPending}
                      onClick={() => saveDeclMutation.mutate()}
                      className="gap-1.5"
                    >
                      {saveDeclMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                      Save FBP Declaration
                    </Button>
                  </CardContent>
                </Card>

                {/* Submit Monthly Claim */}
                <Card className="lg:col-span-5">
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-1.5">
                      <Receipt className="h-4 w-4 text-primary" /> Submit Monthly FBP Claim
                    </CardTitle>
                    <CardDescription>Claim reimbursement against your declared FBP buckets.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="space-y-1">
                      <Label className="text-xs">FBP Component</Label>
                      <select
                        value={claimComp}
                        onChange={(e) => setClaimComp(e.target.value)}
                        className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs"
                      >
                        {(fbpData.componentBalances || []).map((c: any) => (
                          <option key={c.code} value={c.code}>
                            {c.name} (Remaining: {formatINR(c.remainingBalance)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <Label className="text-xs">Amount (₹)</Label>
                        <Input
                          type="number"
                          min={1}
                          value={claimAmount}
                          onChange={(e) => setClaimAmount(e.target.value)}
                          placeholder="2000"
                          className="h-9 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Bill / Invoice #</Label>
                        <Input
                          value={claimBillNumber}
                          onChange={(e) => setClaimBillNumber(e.target.value)}
                          placeholder="INV-2026-01"
                          className="h-9 text-xs"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Receipt URL (optional if bill # entered)</Label>
                      <Input
                        value={claimReceiptUrl}
                        onChange={(e) => setClaimReceiptUrl(e.target.value)}
                        placeholder="/uploads/fbp/fuel-bill.pdf"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Notes</Label>
                      <Input
                        value={claimNotes}
                        onChange={(e) => setClaimNotes(e.target.value)}
                        placeholder="Monthly fuel receipt"
                        className="h-9 text-xs"
                      />
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      className="w-full gap-1.5"
                      disabled={!claimAmount || submitClaimMutation.isPending}
                      onClick={() => submitClaimMutation.mutate()}
                    >
                      {submitClaimMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                      Submit FBP Claim
                    </Button>

                    {/* Recent My Claims */}
                    {Array.isArray(fbpData.claims) && fbpData.claims.length > 0 && (
                      <div className="border-t pt-3 space-y-1.5">
                        <div className="text-xs font-semibold">Recent Claims ({fbpData.claims.length})</div>
                        {fbpData.claims.slice(0, 5).map((cl: any) => (
                          <div key={cl.id} className="flex items-center justify-between rounded border px-2.5 py-1.5 text-xs">
                            <div>
                              <span className="font-semibold">{cl.componentCode}</span> · {formatINR(cl.amount)}
                              <div className="text-[10px] text-muted-foreground">{cl.billDate} {cl.billNumber ? `· ${cl.billNumber}` : ""}</div>
                            </div>
                            <Badge
                              variant={cl.status === "approved" ? "default" : cl.status === "rejected" ? "destructive" : "secondary"}
                              className="capitalize text-[10px]"
                            >
                              {cl.status}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </div>
      )}

      {/* SECTION 2: MULTI-BANK PAYCHECK SPLITTING */}
      {section === "bank-splits" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-7">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Multi-Bank Paycheck Splitting (Up to 3 Accounts)</CardTitle>
                <CardDescription>
                  Split your monthly net salary across up to 3 Indian bank accounts by % (sum = 100%) or fixed ₹ + remainder to Primary.
                </CardDescription>
              </div>
              <Button
                type="button"
                size="xs"
                variant="outline"
                disabled={splits.length >= 3}
                onClick={addSplitRow}
                className="gap-1"
              >
                <Plus className="h-3.5 w-3.5" /> Add Bank ({splits.length}/3)
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {splitLoading ? (
                <div className="py-6 text-xs text-muted-foreground">Loading bank accounts...</div>
              ) : (
                <>
                  {splits.map((row, idx) => {
                    const ifscValid = !row.ifsc || IFSC_REGEX.test(row.ifsc.trim().toUpperCase());
                    return (
                      <div key={row.id} className="rounded-lg border p-3.5 space-y-3 bg-muted/15">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold">Bank Account #{idx + 1}</span>
                            {row.isPrimary ? (
                              <Badge className="bg-emerald-600 text-white text-[10px]">Primary Account</Badge>
                            ) : (
                              <Button
                                type="button"
                                size="xs"
                                variant="ghost"
                                onClick={() =>
                                  setSplits((prev) => prev.map((s, i) => ({ ...s, isPrimary: i === idx })))
                                }
                                className="text-[11px] h-6 px-2"
                              >
                                Make Primary
                              </Button>
                            )}
                          </div>
                          {splits.length > 1 && (
                            <Button
                              type="button"
                              size="xs"
                              variant="ghost"
                              className="text-rose-600 h-7 px-2"
                              onClick={() =>
                                setSplits((prev) => {
                                  const next = prev.filter((_, i) => i !== idx);
                                  if (next.length > 0 && !next.some((x) => x.isPrimary)) {
                                    next[0].isPrimary = true;
                                  }
                                  return next;
                                })
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="space-y-1">
                            <Label className="text-[11px]">Account Holder Name</Label>
                            <Input
                              value={row.accountHolder}
                              onChange={(e) =>
                                setSplits((prev) =>
                                  prev.map((s, i) => (i === idx ? { ...s, accountHolder: e.target.value } : s))
                                )
                              }
                              className="h-9 text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[11px]">Bank Name</Label>
                            <Input
                              value={row.bankName}
                              placeholder="HDFC Bank / ICICI / SBI"
                              onChange={(e) =>
                                setSplits((prev) =>
                                  prev.map((s, i) => (i === idx ? { ...s, bankName: e.target.value } : s))
                                )
                              }
                              className="h-9 text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[11px]">Account Number (masked on read)</Label>
                            <Input
                              value={row.accountNumber}
                              placeholder="Enter account number"
                              onChange={(e) =>
                                setSplits((prev) =>
                                  prev.map((s, i) => (i === idx ? { ...s, accountNumber: e.target.value } : s))
                                )
                              }
                              className="h-9 text-xs font-mono"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[11px] flex items-center justify-between">
                              <span>IFSC Code</span>
                              {row.ifsc && (
                                <span className={ifscValid ? "text-emerald-600" : "text-rose-600"}>
                                  {ifscValid ? "Valid IFSC" : "Invalid IFSC"}
                                </span>
                              )}
                            </Label>
                            <Input
                              value={row.ifsc}
                              placeholder="HDFC0001234"
                              onChange={(e) =>
                                setSplits((prev) =>
                                  prev.map((s, i) => (i === idx ? { ...s, ifsc: e.target.value.toUpperCase() } : s))
                                )
                              }
                              className={`h-9 text-xs font-mono ${!ifscValid ? "border-rose-500" : ""}`}
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[11px]">Split Mode</Label>
                            <select
                              value={row.splitType}
                              onChange={(e) =>
                                setSplits((prev) =>
                                  prev.map((s, i) =>
                                    i === idx ? { ...s, splitType: e.target.value as "percentage" | "fixed" } : s
                                  )
                                )
                              }
                              className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs"
                            >
                              <option value="percentage">Percentage (%)</option>
                              <option value="fixed">Fixed Amount (₹)</option>
                            </select>
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[11px]">
                              {row.splitType === "percentage"
                                ? "Percentage (%)"
                                : row.isPrimary
                                  ? "Remainder (auto)"
                                  : "Fixed Amount (₹)"}
                            </Label>
                            <Input
                              type="number"
                              min={0}
                              value={row.value}
                              onChange={(e) =>
                                setSplits((prev) =>
                                  prev.map((s, i) => (i === idx ? { ...s, value: Number(e.target.value) || 0 } : s))
                                )
                              }
                              className="h-9 text-xs tabular-nums"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  <Button
                    type="button"
                    size="sm"
                    disabled={saveSplitsMutation.isPending}
                    onClick={() => saveSplitsMutation.mutate()}
                    className="gap-1.5"
                  >
                    {saveSplitsMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    Save Multi-Bank Split
                  </Button>
                </>
              )}
            </CardContent>
          </Card>

          {/* Live Net-Pay Split Preview */}
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="text-base">Live Net-Pay Split Preview</CardTitle>
              <CardDescription>Simulate exact monthly bank payouts before saving.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <Label className="text-xs">Sample Monthly Net Pay (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  step={1000}
                  value={previewNetPay}
                  onChange={(e) => setPreviewNetPay(e.target.value)}
                  className="h-9 text-xs font-bold tabular-nums"
                />
              </div>

              <div className="space-y-2.5">
                {livePreviewLines.map((line, i) => (
                  <div key={line.id || i} className="rounded-lg border p-3 flex items-center justify-between gap-2 bg-card">
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">
                        {line.bankName || `Bank #${i + 1}`} {line.isPrimary && <Badge variant="outline" className="ml-1 text-[9px]">Primary</Badge>}
                      </div>
                      <div className="text-[11px] text-muted-foreground font-mono">
                        {line.ifsc || "IFSC pending"} · {line.splitType === "percentage" ? `${line.value}%` : line.isPrimary ? "Remainder" : `Fixed ${formatINR(line.value)}`}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-black text-emerald-600 tabular-nums">{formatINR(line.payoutAmount)}</div>
                      <div className="text-[10px] text-muted-foreground tabular-nums">{line.sharePct}% share</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-lg bg-muted/40 p-3 text-xs flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  {livePreviewLines.length > 0 ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                  )}
                  Total Disbursed
                </span>
                <span className="font-bold tabular-nums">
                  {formatINR(livePreviewLines.reduce((s, l) => s + l.payoutAmount, 0))}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
