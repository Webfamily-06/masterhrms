"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  Building2,
  Clock,
  Calculator,
  FileText,
  Check,
  X,
  Send,
  User,
  Pencil,
  Trash2,
  Receipt,
  Copy,
  ExternalLink,
  Package,
  Loader2,
  MailCheck,
} from "lucide-react";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PlanGuard } from "@/components/plan-guard";
import { EmptyState } from "@/components/system-states";
import { toast } from "sonner";
import {
  type SalesProposal,
  getInitials,
  getAvatarAccent,
  getProposalStatusBadgeClass,
  getProposalStatusLabel,
} from "./types";
import { downloadProposalPdf } from "./download-proposal-pdf";
import { PdfIcon } from "@/components/ui/document-export-icons";
import { SendProposalDialog } from "./send-proposal-dialog";
import { DeleteProposalDialog } from "./delete-proposal-dialog";

interface ProposalDetailViewProps {
  proposalId: string;
}

export function ProposalDetailView({ proposalId }: ProposalDetailViewProps) {
  const router = useRouter();
  const qc = useQueryClient();
  const [sendOpen, setSendOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  async function handleDownloadPdf() {
    if (!proposal) return;
    setDownloadingPdf(true);
    try {
      await downloadProposalPdf(proposal, orgName, sysConfig);
    } finally {
      setDownloadingPdf(false);
    }
  }

  const { data: sysConfig } = useQuery({
    queryKey: ["realtime-platform-settings"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/cms/pages/system-platform-settings");
        return res?.content || res?.data?.content || null;
      } catch {
        return null;
      }
    },
  });

  const { data, isLoading, isError } = useQuery<{
    proposal: SalesProposal;
    organization?: { name: string; logoUrl?: string | null };
  } | null>({
    queryKey: ["proposal-detail", proposalId],
    enabled: Boolean(proposalId),
    queryFn: async () => {
      const res = await api.get<{
        data?: {
          proposal?: SalesProposal;
          organization?: { name: string; logoUrl?: string | null };
          shareToken?: string;
          publicUrl?: string;
        };
        proposal?: SalesProposal;
        organization?: { name: string; logoUrl?: string | null };
        shareToken?: string;
        publicUrl?: string;
      }>(`/crm/proposals/${proposalId}`);
      const payload = res?.data || res || {};
      if (!payload?.proposal) return null;
      const mergedProposal: SalesProposal = {
        ...payload.proposal,
        shareToken: payload.proposal.shareToken || payload.shareToken,
        publicUrl: payload.proposal.publicUrl || payload.publicUrl,
      };
      return {
        proposal: mergedProposal,
        organization: payload.organization,
      };
    },
  });

  const proposal = data?.proposal || null;
  const orgName = data?.organization?.name || "Master HRMS";

  function invalidateAll() {
    qc.invalidateQueries({ queryKey: ["proposal-detail", proposalId] });
    qc.invalidateQueries({ queryKey: ["realtime-tenant-proposals"] });
  }

  async function handleStatusAction(action: "accept" | "reject") {
    if (!proposal) return;
    setActionBusy(action);
    try {
      const res: any = await api.post(`/crm/proposals/${proposal.id}/${action}`, {});
      const payload = res?.data || res || {};
      toast.success(
        payload.message ||
          `Proposal ${proposal.proposalNo} ${action === "accept" ? "accepted" : "rejected"}.`,
      );
      invalidateAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || `Failed to ${action} proposal`);
    } finally {
      setActionBusy(null);
    }
  }

  async function handleConvertToInvoice() {
    if (!proposal) return;
    setActionBusy("convert");
    try {
      const res: any = await api.post(`/crm/proposals/${proposal.id}/convert`, {});
      const payload = res?.data || res || {};
      toast.success(payload.message || `Proposal ${proposal.proposalNo} converted to invoice!`);
      invalidateAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to convert proposal to invoice");
    } finally {
      setActionBusy(null);
    }
  }

  function getPublicProposalPath(item: SalesProposal): string {
    if (item.publicUrl) {
      return item.publicUrl;
    }
    const basePath = `/portal/proposals/${encodeURIComponent(item.id)}`;
    return item.shareToken ? `${basePath}?token=${encodeURIComponent(item.shareToken)}` : basePath;
  }

  function handleCopyPublicLink() {
    if (!proposal || typeof window === "undefined") return;
    const rawTarget = getPublicProposalPath(proposal);
    const url = /^https?:\/\//i.test(rawTarget)
      ? rawTarget
      : `${window.location.origin}${rawTarget.startsWith("/") ? rawTarget : `/${rawTarget}`}`;
    navigator.clipboard.writeText(url);
    toast.success("Public customer proposal link copied to clipboard!");
  }

  if (isLoading) {
    return (
      <div className="w-full min-w-0 py-20 flex flex-col items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="size-7 animate-spin text-primary" />
        <p className="text-xs font-medium">Loading sales proposal details...</p>
      </div>
    );
  }

  if (isError || !proposal) {
    return (
      <div className="w-full min-w-0 space-y-6 page-enter">
        <PageHeader
          breadcrumbs={[
            { label: "Dashboard", href: "/" },
            { label: "Sales Proposals", href: "/proposals" },
            { label: "Not Found" },
          ]}
          title="Sales Proposal Details"
          actions={
            <Button variant="outline" asChild>
              <Link href="/proposals">
                <ArrowLeft className="size-4" />
                Back
              </Link>
            </Button>
          }
        />
        <Card className="border border-border/80 rounded-xl bg-card p-6">
          <EmptyState
            appearance="filled"
            accent="primary"
            backdrop="floor"
            illustration="receipts"
            title="Sales proposal not found"
            description="This proposal may have been deleted or belongs to a different workspace."
            actionLabel="Back to Proposals"
            onAction={() => router.push("/proposals")}
          />
        </Card>
      </div>
    );
  }

  const displayItems =
    Array.isArray(proposal.items) && proposal.items.length > 0
      ? proposal.items
      : [
          {
            id: "legacy-row",
            name: proposal.title,
            sku: "",
            description: "",
            imageUrl: null,
            quantity: 1,
            unitPrice: proposal.subtotal || proposal.totalAmount,
            discountPercent: 0,
            discountAmount: 0,
            taxes: [],
            taxRate: 0,
            taxAmount: proposal.taxTotal,
            lineSubtotal: proposal.subtotal || proposal.totalAmount,
            lineTotal: proposal.totalAmount,
          },
        ];

  return (
    <PlanGuard moduleName="Proposals & Quotations" requiredPlan="starter">
      <div className="w-full min-w-0 space-y-6 page-enter">
        <PageHeader
          breadcrumbs={[
            { label: "Dashboard", href: "/" },
            { label: "Sales Proposals", href: "/proposals" },
            { label: "Sales Proposal Details" },
          ]}
          title={`Sales Proposal #${proposal.proposalNo}`}
          description="View details, items, and conversion options for this sales proposal."
          actions={
            <div className="flex items-center gap-2">
              {(proposal.status === "draft" || proposal.status === "sent") && (
                <Button variant="outline" asChild>
                  <Link href={`/proposals/${proposal.id}/edit`}>
                    <Pencil className="size-3.5" />
                    Edit
                  </Link>
                </Button>
              )}
              <Button variant="outline" asChild>
                <Link href="/proposals">
                  <ArrowLeft className="size-4" />
                  Back
                </Link>
              </Button>
            </div>
          }
        />

        {/* Two-Column Layout (8 / 4 Split matching reference screenshots) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column */}
          <div className="lg:col-span-8 space-y-6">
            {/* Proposal Details Card */}
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-3.5 border-b border-border/60">
                <CardTitle className="flex items-center gap-2.5 text-sm font-bold">
                  <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
                    <Calendar className="size-4" />
                  </span>
                  Proposal Details
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-5 gap-x-8 text-xs">
                  <div className="flex items-start gap-3">
                    <Calendar className="size-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div>
                      <span className="text-muted-foreground block">Proposal Date</span>
                      <span className="font-bold text-foreground text-sm mt-0.5 block tabular-nums">
                        {proposal.proposalDate}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Building2 className="size-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div>
                      <span className="text-muted-foreground block">Warehouse</span>
                      <span className="inline-flex items-center mt-1 rounded-md border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                        {proposal.warehouseName || "Main Fulfillment Center"}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Calendar
                      className={`size-4 mt-0.5 shrink-0 ${
                        proposal.isOverdue ? "text-rose-600" : "text-muted-foreground"
                      }`}
                    />
                    <div>
                      <span className="text-muted-foreground block">Due Date</span>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span
                          className={`font-bold text-sm tabular-nums ${
                            proposal.isOverdue ? "text-rose-600" : "text-foreground"
                          }`}
                        >
                          {proposal.dueDate || "Not specified"}
                        </span>
                        {proposal.isOverdue && (
                          <Badge
                            variant="outline"
                            className="text-[10px] bg-rose-500/10 text-rose-600 border-rose-500/20"
                          >
                            Overdue
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Clock className="size-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div>
                      <span className="text-muted-foreground block">Terms</span>
                      <span className="font-bold text-foreground text-sm mt-0.5 block">
                        {proposal.terms || "Standard"}
                      </span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Proposal Items Card */}
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
              <CardHeader className="pb-3.5 border-b border-border/60">
                <CardTitle className="flex items-center gap-2.5 text-sm font-bold">
                  <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
                    <Calculator className="size-4" />
                  </span>
                  Proposal Items
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-border/70 bg-muted/40 text-[11px] uppercase tracking-wider text-muted-foreground">
                        <th className="p-3.5">Product</th>
                        <th className="p-3.5 text-center">Qty</th>
                        <th className="p-3.5 text-right">Unit Price</th>
                        <th className="p-3.5 text-right">Discount</th>
                        <th className="p-3.5 text-right">Tax</th>
                        <th className="p-3.5 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70 text-xs">
                      {displayItems.map((item) => (
                        <tr key={item.id} className="hover:bg-muted/20 transition-colors align-top">
                          <td className="p-3.5 min-w-[240px]">
                            <div className="flex items-start gap-3">
                              {item.imageUrl && item.imageUrl !== "/images/no-image.png" ? (
                                <img
                                  src={item.imageUrl}
                                  alt={item.name}
                                  className="size-11 rounded-lg object-cover border border-border/80 shrink-0 bg-muted/30"
                                />
                              ) : (
                                <div className="size-11 rounded-lg border border-border/80 bg-muted/40 flex items-center justify-center text-muted-foreground shrink-0">
                                  <Package className="size-5" />
                                </div>
                              )}
                              <div className="min-w-0 space-y-1">
                                <p className="font-bold text-foreground text-xs">{item.name}</p>
                                {item.sku && (
                                  <span className="inline-block rounded border border-border/80 bg-muted/40 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                                    SKU: {item.sku}
                                  </span>
                                )}
                                {item.description && (
                                  <p className="text-[11px] text-muted-foreground leading-snug max-w-md">
                                    {item.description}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="p-3.5 text-center font-semibold text-foreground tabular-nums">
                            {item.quantity}
                          </td>

                          <td className="p-3.5 text-right font-medium text-foreground tabular-nums">
                            {formatSystemAmount(item.unitPrice, sysConfig)}
                          </td>

                          <td className="p-3.5 text-right text-muted-foreground tabular-nums">
                            {item.discountPercent > 0 ? (
                              <div>
                                <span className="text-rose-600 font-medium">{item.discountPercent}%</span>
                                <span className="block text-[10px]">
                                  -{formatSystemAmount(item.discountAmount, sysConfig)}
                                </span>
                              </div>
                            ) : (
                              "-"
                            )}
                          </td>

                          <td className="p-3.5 text-right tabular-nums">
                            {Array.isArray(item.taxes) && item.taxes.length > 0 ? (
                              <div className="space-y-0.5 text-[11px]">
                                {item.taxes.map((t, idx) => (
                                  <div key={`${t.name}-${idx}`} className="whitespace-nowrap">
                                    <span className="font-semibold text-foreground">{t.name}</span>{" "}
                                    <span className="text-muted-foreground">({t.rate.toFixed(2)}%)</span>
                                  </div>
                                ))}
                                <div className="text-muted-foreground font-medium pt-0.5">
                                  {formatSystemAmount(item.taxAmount, sysConfig)}
                                </div>
                              </div>
                            ) : item.taxAmount > 0 ? (
                              <span className="text-muted-foreground">
                                {formatSystemAmount(item.taxAmount, sysConfig)}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </td>

                          <td className="p-3.5 text-right font-bold text-foreground tabular-nums">
                            {formatSystemAmount(item.lineTotal, sysConfig)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Right-Aligned Totals Summary Footer */}
                <div className="p-5 border-t border-border/70 flex justify-end">
                  <div className="w-full sm:w-72 space-y-2 text-xs">
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span>Subtotal</span>
                      <span className="font-semibold text-foreground tabular-nums">
                        {formatSystemAmount(proposal.subtotal, sysConfig)}
                      </span>
                    </div>
                    {proposal.discountTotal > 0 && (
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span>Discount</span>
                        <span className="font-semibold text-rose-600 tabular-nums">
                          -{formatSystemAmount(proposal.discountTotal, sysConfig)}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span>Tax</span>
                      <span className="font-semibold text-foreground tabular-nums">
                        {formatSystemAmount(proposal.taxTotal, sysConfig)}
                      </span>
                    </div>
                    <div className="border-t border-border/70 pt-3 mt-2 flex items-center justify-between">
                      <span className="text-sm font-bold text-foreground">Total Amount</span>
                      <span className="text-xl font-extrabold text-primary tabular-nums">
                        {formatSystemAmount(proposal.totalAmount, sysConfig)}
                      </span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Additional Notes Card */}
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-3.5 border-b border-border/60">
                <CardTitle className="flex items-center gap-2.5 text-sm font-bold">
                  <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
                    <FileText className="size-4" />
                  </span>
                  Additional Notes
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-line">
                  {proposal.notes || "No additional notes provided for this proposal."}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Right Sticky Column */}
          <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-6">
            {/* Summary & Actions Card */}
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-3.5 border-b border-border/60">
                <CardTitle className="flex items-center gap-2.5 text-sm font-bold">
                  <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
                    <Receipt className="size-4" />
                  </span>
                  Summary &amp; Actions
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4 space-y-4">
                <div>
                  <span className="text-xs text-muted-foreground block">Proposal Total</span>
                  <p className="text-2xl font-extrabold text-foreground tracking-tight tabular-nums mt-0.5">
                    {formatSystemAmount(proposal.totalAmount, sysConfig)}
                  </p>
                  <div className="mt-2 flex items-center gap-2 flex-wrap">
                    <Badge
                      variant="outline"
                      className={`text-[11px] font-semibold px-2.5 py-0.5 border ${getProposalStatusBadgeClass(
                        proposal.status,
                      )}`}
                    >
                      {getProposalStatusLabel(proposal.status)}
                    </Badge>
                    {proposal.convertedInvoiceNo && (
                      <Badge
                        variant="outline"
                        className="text-[11px] font-mono bg-violet-500/10 text-violet-600 border-violet-500/20"
                      >
                        Invoice: {proposal.convertedInvoiceNo}
                      </Badge>
                    )}
                  </div>
                  {proposal.sentAt && (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <MailCheck className="size-3.5 text-primary" />
                      Sent to {proposal.sentToEmail || proposal.clientEmail} on{" "}
                      {new Date(proposal.sentAt).toLocaleDateString()}
                    </p>
                  )}
                </div>

                <div className="space-y-2 pt-1">
                  {/* Download PDF */}
                  <Button
                    type="button"
                    variant="outline"
                    disabled={downloadingPdf}
                    className="w-full justify-center"
                    onClick={handleDownloadPdf}
                  >
                    {downloadingPdf ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Generating PDF...
                      </>
                    ) : (
                      <>
                        <PdfIcon className="size-4" />
                        Download PDF
                      </>
                    )}
                  </Button>

                  {/* Send Proposal Email */}
                  {(proposal.status === "draft" || proposal.status === "sent") && (
                    <Button
                      type="button"
                      variant="primary"
                      className="w-full justify-center"
                      onClick={() => setSendOpen(true)}
                    >
                      <Send className="size-4" />
                      {proposal.status === "draft" ? "Send Proposal to Customer" : "Resend Proposal Email"}
                    </Button>
                  )}

                  {/* Accept & Reject Buttons */}
                  {(proposal.status === "sent" || proposal.status === "draft") && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={Boolean(actionBusy)}
                        onClick={() => handleStatusAction("accept")}
                        className="w-full justify-center bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20"
                      >
                        {actionBusy === "accept" ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Check className="size-4" />
                        )}
                        Accept Proposal
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        disabled={Boolean(actionBusy)}
                        onClick={() => handleStatusAction("reject")}
                        className="w-full justify-center bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30 hover:bg-rose-500/20"
                      >
                        {actionBusy === "reject" ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <X className="size-4" />
                        )}
                        Reject Proposal
                      </Button>
                    </>
                  )}

                  {/* Convert to Invoice when Accepted */}
                  {proposal.status === "accepted" && (
                    <Button
                      type="button"
                      variant="primary"
                      disabled={Boolean(actionBusy)}
                      onClick={handleConvertToInvoice}
                      className="w-full justify-center"
                    >
                      {actionBusy === "convert" ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Receipt className="size-4" />
                      )}
                      Convert to Invoice
                    </Button>
                  )}

                  {/* Secondary utility actions */}
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/60">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCopyPublicLink}
                      className="text-xs"
                    >
                      <Copy className="size-3.5" />
                      Copy Link
                    </Button>
                    <Button type="button" variant="outline" size="sm" asChild className="text-xs">
                      <a href={getPublicProposalPath(proposal)} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="size-3.5" />
                        Client View
                      </a>
                    </Button>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteOpen(true)}
                    className="w-full justify-center text-rose-600 hover:text-rose-700 hover:bg-rose-500/10"
                  >
                    <Trash2 className="size-3.5" />
                    Delete Proposal
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Customer Info Card */}
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-3.5 border-b border-border/60">
                <CardTitle className="flex items-center gap-2.5 text-sm font-bold">
                  <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
                    <User className="size-4" />
                  </span>
                  Customer Info
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="flex items-center gap-3">
                  {proposal.customerAvatar ? (
                    <img
                      src={proposal.customerAvatar}
                      alt={proposal.clientName}
                      className="size-11 rounded-lg object-cover border border-border/80 shrink-0"
                    />
                  ) : (
                    <div
                      className={`size-11 rounded-lg border text-sm font-bold flex items-center justify-center shrink-0 ${getAvatarAccent(
                        proposal.clientName,
                      )}`}
                    >
                      {getInitials(proposal.clientName)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-foreground truncate">{proposal.clientName}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {proposal.clientEmail || "No email provided"}
                    </p>
                    {proposal.clientGstin && (
                      <p className="text-[11px] font-mono text-muted-foreground mt-0.5">
                        GSTIN: {proposal.clientGstin}
                      </p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Send Proposal Dialog */}
        <SendProposalDialog
          open={sendOpen}
          onOpenChange={setSendOpen}
          proposal={proposal}
          currencyConfig={sysConfig}
          onSent={() => invalidateAll()}
        />

        {/* Delete Proposal Dialog */}
        <DeleteProposalDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          proposal={proposal}
          onDeleted={() => {
            qc.invalidateQueries({ queryKey: ["realtime-tenant-proposals"] });
            router.push("/proposals");
          }}
        />
      </div>
    </PlanGuard>
  );
}
