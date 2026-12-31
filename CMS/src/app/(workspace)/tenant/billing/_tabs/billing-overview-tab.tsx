'use client';

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { toast } from "sonner";
import { API_URL, api, getAuthHeaders } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AccessDenied } from "@/components/access-denied";
import { usePermissions } from "@/lib/permissions";
import { EmptyState } from "@/components/system-states/empty-state";

type BillingInvoiceRow = {
  id: string;
  invoiceNo: string | null;
  planId?: string | null;
  amount: number;
  currency: string;
  status: string;
  billingCycle: string;
  paymentMethod?: string | null;
  bankTransferRef?: string | null;
  periodStart: string;
  periodEnd: string;
  paidAt: string | null;
  createdAt: string;
};

function formatINR(val: number) {
  return `₹${Number(val || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function TenantBillingPage() {
  const queryClient = useQueryClient();
  const { isWorkspaceAdmin, isSuperAdmin, loading } = usePermissions();
  const isAuthorized = isWorkspaceAdmin || isSuperAdmin;

  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Bank Transfer / UTR submission form state
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>("__new__");
  const [paymentMethod, setPaymentMethod] = useState<"bank_transfer" | "net_banking">("bank_transfer");
  const [utrReference, setUtrReference] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferNotes, setTransferNotes] = useState("");
  const [receiptDataUrl, setReceiptDataUrl] = useState("");
  const [receiptFileName, setReceiptFileName] = useState("");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["tenant-billing-invoices"],
    queryFn: async () => {
      const res: any = await api.get("/workspace/billing/invoices");
      return res?.data || res || { invoices: [], subscription: null };
    },
    enabled: isAuthorized,
  });

  const invoices: BillingInvoiceRow[] = Array.isArray(data?.invoices) ? data.invoices : [];
  const subscription = data?.subscription || null;

  const openInvoices = useMemo(
    () => invoices.filter((inv) => String(inv.status || "").toLowerCase() !== "paid"),
    [invoices]
  );

  const cycleLower = String(subscription?.billingCycle || "monthly").toLowerCase();
  const isAnnual = cycleLower === "annual" || cycleLower === "yearly" || cycleLower === "1_year";
  const priceMonthly = Number(subscription?.priceMonthly || 0);
  const priceAnnual = Number(subscription?.priceAnnual || 0) || (priceMonthly > 0 ? priceMonthly * 12 : 0);
  const displayedRate = isAnnual ? priceAnnual : priceMonthly;
  const renewalDateRaw = subscription?.currentPeriodEnd || subscription?.expiresAt || null;

  const handleDownloadPdf = async (inv: BillingInvoiceRow) => {
    setDownloadingId(inv.id);
    try {
      const headers = getAuthHeaders() as Record<string, string>;
      delete headers["Content-Type"];
      const res = await fetch(`${API_URL}/billing/invoices/${encodeURIComponent(inv.id)}/download`, {
        method: "GET",
        headers,
        credentials: "include",
      });
      if (!res.ok) {
        let errMsg = `Failed to download invoice PDF (HTTP ${res.status})`;
        try {
          const errJson = await res.json();
          if (errJson?.error) errMsg = errJson.error;
        } catch {}
        throw new Error(errMsg);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Invoice-${inv.invoiceNo || inv.id.slice(0, 10)}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(`Downloaded PDF for ${inv.invoiceNo || inv.id.slice(0, 10)}.`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to download invoice PDF.");
    } finally {
      setDownloadingId(null);
    }
  };

  const handleReceiptFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setReceiptDataUrl("");
      setReceiptFileName("");
      return;
    }
    const allowed = ["image/png", "image/jpeg", "image/jpg", "image/webp", "application/pdf"];
    if (!allowed.includes(file.type)) {
      toast.error("Unsupported receipt format. Please upload PNG, JPG, WEBP, or PDF.");
      e.target.value = "";
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Receipt file must be 10 MB or smaller.");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setReceiptDataUrl(reader.result);
        setReceiptFileName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const submitTransferMutation = useMutation({
    mutationFn: async () => {
      const trimmedRef = utrReference.trim();
      if (!trimmedRef || trimmedRef.length < 4) {
        throw new Error("Please enter a valid Bank Transaction / UTR Reference Number.");
      }
      if (!receiptDataUrl) {
        throw new Error("Please attach your bank transfer payment receipt (PNG, JPG, WEBP, or PDF).");
      }

      const matchedInvoice =
        selectedInvoiceId !== "__new__"
          ? invoices.find((i) => i.id === selectedInvoiceId) || null
          : null;
      const numericAmount = matchedInvoice
        ? Number(matchedInvoice.amount)
        : Number(transferAmount || displayedRate || 0);

      if (!numericAmount || numericAmount <= 0) {
        throw new Error("Please enter a valid payment amount.");
      }

      return await api.post("/billing/submit-offline-payment", {
        invoiceId: matchedInvoice?.id || undefined,
        planId: matchedInvoice?.planId || subscription?.planId || undefined,
        itemName: subscription?.planName || "Workspace Subscription Plan",
        itemType: "plan",
        amount: numericAmount,
        billingCycle: matchedInvoice?.billingCycle || (isAnnual ? "annual" : "monthly"),
        referenceNo: trimmedRef,
        receiptUrl: receiptDataUrl,
        paymentMethod,
        notes: transferNotes.trim() || undefined,
      });
    },
    onSuccess: (res: any) => {
      toast.success(
        res?.message || `Bank transfer UTR ${utrReference.trim()} submitted for verification.`
      );
      setUtrReference("");
      setTransferAmount("");
      setTransferNotes("");
      setReceiptDataUrl("");
      setReceiptFileName("");
      setSelectedInvoiceId("__new__");
      queryClient.invalidateQueries({ queryKey: ["tenant-billing-invoices"] });
      queryClient.invalidateQueries({ queryKey: ["realtime-tenant-invoices"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to submit bank transfer reference.");
    },
  });

  if (!loading && !isAuthorized) {
    return <AccessDenied moduleName="Tenant Billing" requiredPermission="workspace.billing.view" />;
  }

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Tenant Billing, Invoices & Bank Transfers"
        description="View your active SaaS subscription plan, download official GST/platform PDF invoices, and submit NEFT/RTGS/IMPS bank transfer UTR references."
        actions={
          <Link href="/tenant/billing?tab=subscription">
            <Button size="sm" variant="outline" className="gap-1.5">
              <i className="ph ph-crown" />
              Manage Plan
            </Button>
          </Link>
        }
      />

      {isError && (
        <Alert variant="danger">
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            <AlertDescription className="text-xs">
              {(error as any)?.message || "Failed to load billing summary and invoices. Please retry."}
            </AlertDescription>
            <Button size="xs" variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {subscription?.cancelledAt && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300">
          <strong>Subscription Cancellation Scheduled:</strong> Recorded on{" "}
          {new Date(subscription.cancelledAt).toLocaleDateString()}.
          {renewalDateRaw
            ? ` Access remains active through ${new Date(renewalDateRaw).toLocaleDateString()}.`
            : ""}
        </div>
      )}

      {subscription?.scheduledPlanId && !subscription?.cancelledAt && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-300">
          <strong>Scheduled Plan Change:</strong> A plan downgrade is scheduled
          {subscription.scheduledEffectiveDate
            ? ` for ${new Date(subscription.scheduledEffectiveDate).toLocaleDateString()}.`
            : " for the end of your current billing cycle."}
        </div>
      )}

      {/* Subscription Summary */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="text-base">
              {subscription?.planName || "Enterprise Workspace Plan"}
            </CardTitle>
            <CardDescription className="text-xs">
              Billing cycle: <span className="capitalize font-medium">{isAnnual ? "Annual" : "Monthly"}</span>
              {renewalDateRaw
                ? ` • Renews on ${new Date(renewalDateRaw).toLocaleDateString()}`
                : ""}
            </CardDescription>
          </div>
          <Badge variant={subscription?.status === "active" ? "success" : "soft"} className="uppercase text-xs">
            {subscription?.status || "Active"}
          </Badge>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-0">
          <div className="p-3.5 rounded-lg border border-border/70 bg-muted/20">
            <p className="text-[11px] text-muted-foreground">
              {isAnnual ? "Annual Plan Rate" : "Monthly Plan Rate"}
            </p>
            <p className="text-lg font-bold text-foreground mt-0.5">
              {formatINR(displayedRate)}
              <span className="text-xs font-normal text-muted-foreground">
                {isAnnual ? " / year" : " / month"}
              </span>
            </p>
            {isAnnual && priceMonthly > 0 && (
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Equivalent to {formatINR(displayedRate / 12)}/mo (Base monthly: {formatINR(priceMonthly)})
              </p>
            )}
          </div>
          <div className="p-3.5 rounded-lg border border-border/70 bg-muted/20">
            <p className="text-[11px] text-muted-foreground">Total Invoices</p>
            <p className="text-lg font-bold text-foreground mt-0.5">{invoices.length}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {openInvoices.length} pending / open
            </p>
          </div>
          <div className="p-3.5 rounded-lg border border-border/70 bg-muted/20">
            <p className="text-[11px] text-muted-foreground">Currency &amp; Renewal</p>
            <p className="text-lg font-bold text-foreground mt-0.5">INR (₹)</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {renewalDateRaw ? `Period ends ${new Date(renewalDateRaw).toLocaleDateString()}` : "Active cycle"}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Invoices Table */}
      <div className="overflow-x-auto border border-border/80 rounded-lg bg-card">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-border/70">
              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Invoice No</th>
              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Billing Period</th>
              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Cycle</th>
              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Reference</th>
              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Amount</th>
              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Status</th>
              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Invoice PDF</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-muted-foreground">
                  <i className="ph ph-spinner-gap animate-spin text-xl text-primary block mx-auto mb-2" />
                  Loading billing invoices...
                </td>
              </tr>
            ) : invoices.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-muted-foreground">
                  <EmptyState
                    compact
                    title="No billing invoices generated yet for this organization."
                    description=""
                    className="my-0 border-0 rounded-none bg-transparent"
                  />
                </td>
              </tr>
            ) : (
              invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-muted/40 transition-colors">
                  <td className="p-3 font-semibold text-foreground font-mono">
                    {inv.invoiceNo || inv.id.slice(0, 10).toUpperCase()}
                  </td>
                  <td className="p-3 text-muted-foreground">
                    {new Date(inv.periodStart).toLocaleDateString()} – {new Date(inv.periodEnd).toLocaleDateString()}
                  </td>
                  <td className="p-3 capitalize">{inv.billingCycle}</td>
                  <td className="p-3 font-mono text-muted-foreground">
                    {inv.bankTransferRef || inv.paymentMethod || "—"}
                  </td>
                  <td className="p-3 font-semibold text-foreground">{formatINR(inv.amount)}</td>
                  <td className="p-3">
                    <Badge
                      variant={inv.status === "paid" ? "success" : inv.status === "failed" ? "destructive" : "warning"}
                      className="text-[10px] uppercase"
                    >
                      {inv.status}
                    </Badge>
                  </td>
                  <td className="p-3 text-right">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={downloadingId === inv.id}
                      onClick={() => handleDownloadPdf(inv)}
                      className="h-7 text-xs gap-1.5"
                    >
                      <i
                        className={
                          downloadingId === inv.id
                            ? "ph ph-spinner-gap animate-spin"
                            : "ph ph-file-pdf text-rose-600"
                        }
                      />
                      Download Invoice PDF
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Bank Transfer / UTR Reference Submission Card */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <i className="ph ph-bank text-primary text-lg" />
            Submit Bank Transfer / UTR Reference
          </CardTitle>
          <CardDescription className="text-xs">
            Paid via NEFT, RTGS, IMPS, or Corporate Net Banking? Submit your UTR / Transaction Reference and payment receipt for Super Admin verification.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitTransferMutation.mutate();
            }}
            className="grid grid-cols-1 md:grid-cols-2 gap-4"
          >
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Apply to Open Invoice (Optional)</Label>
              <Select
                value={selectedInvoiceId}
                onValueChange={(val) => {
                  setSelectedInvoiceId(val);
                  const found = openInvoices.find((i) => i.id === val);
                  if (found) {
                    setTransferAmount(String(found.amount));
                  }
                }}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Select an open invoice or new payment" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__new__">New Subscription / Renewal Payment</SelectItem>
                  {openInvoices.map((inv) => (
                    <SelectItem key={inv.id} value={inv.id}>
                      {inv.invoiceNo || inv.id.slice(0, 8)} — {formatINR(inv.amount)} ({inv.status})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Payment Channel</Label>
              <Select
                value={paymentMethod}
                onValueChange={(v: "bank_transfer" | "net_banking") => setPaymentMethod(v)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bank_transfer">Bank Transfer (NEFT / RTGS / IMPS)</SelectItem>
                  <SelectItem value="net_banking">Corporate Net Banking</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                UTR / Bank Reference Number <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={utrReference}
                onChange={(e) => setUtrReference(e.target.value)}
                placeholder="e.g. UTRN2026122200123456"
                className="h-9 text-xs font-mono"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                Transferred Amount (INR) <span className="text-rose-500">*</span>
              </Label>
              <Input
                type="number"
                step="0.01"
                min="1"
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                placeholder={displayedRate > 0 ? String(displayedRate) : "Enter amount paid"}
                className="h-9 text-xs font-mono"
                required
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label className="text-xs font-semibold">
                Payment Receipt / Proof (PNG, JPG, WEBP, or PDF — max 10MB) <span className="text-rose-500">*</span>
              </Label>
              <Input
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                onChange={handleReceiptFileChange}
                className="h-9 text-xs file:mr-3 file:text-xs file:font-semibold"
              />
              {receiptFileName && (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                  Attached receipt: {receiptFileName}
                </p>
              )}
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label className="text-xs font-semibold">Notes / Remitter Bank Details (Optional)</Label>
              <Textarea
                rows={2}
                value={transferNotes}
                onChange={(e) => setTransferNotes(e.target.value)}
                placeholder="Remitter bank name, transfer date, or GST remarks..."
                className="text-xs"
              />
            </div>

            <div className="md:col-span-2 flex justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={submitTransferMutation.isPending}
                className="h-9 px-4 text-xs gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground"
              >
                <i
                  className={
                    submitTransferMutation.isPending
                      ? "ph ph-spinner-gap animate-spin"
                      : "ph ph-paper-plane-tilt"
                  }
                />
                Submit Bank Transfer Proof
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
