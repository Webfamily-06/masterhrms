"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/system-states";
import { LiveDataTransition, TableSkeleton } from "@/components/ui/skeleton";
import {
  PaydeskKpiTile,
  PayRunStageBar,
  PaydeskCardHeader,
  PaydeskDetailRow,
  ExplainabilityStrip,
  formatCurrency,
  formatCompactCurrency,
  getStatutoryLabels,
} from "@/components/payroll-ui";
import { toast } from "sonner";

const WITHHOLDING_SECTIONS = [
  { value: "194J", label: "Sec 194J · Professional / Technical (10%)", defaultRate: 10 },
  { value: "194C", label: "Sec 194C · Contractor / Vendor (2%)", defaultRate: 2 },
  { value: "194C-IND", label: "Sec 194C · Individual Contractor (1%)", defaultRate: 1 },
  { value: "194H", label: "Sec 194H · Commission / Brokerage (5%)", defaultRate: 5 },
  { value: "EXEMPT", label: "Lower / Nil Deduction Certificate (0%)", defaultRate: 0 },
];

interface DraftBatchItem {
  key: string;
  contractorId: string;
  contractorName: string;
  serviceLabel: string;
  grossAmount: string;
  taxRatePct: string;
  invoiceRef: string;
}

function getDefaultPayDates() {
  const now = new Date();
  const payIso = now.toISOString().slice(0, 10);
  const deposit = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 7));
  return {
    payDate: payIso,
    depositDueDate: deposit.toISOString().slice(0, 10),
    title: `Contractor Payout ${now.toISOString().slice(0, 7)}`,
  };
}

function formatDateLabel(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function ContractorPaymentsPage() {
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currency = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();
  const statutory = useMemo(() => getStatutoryLabels("IN"), []);

  const [selectedBatchId, setSelectedBatchId] = useState<string>("");

  // Add Contractor modal state
  const [addContractorOpen, setAddContractorOpen] = useState(false);
  const [contractorForm, setContractorForm] = useState({
    name: "",
    serviceCategory: "Software & Design Consulting",
    email: "",
    taxId: "",
    bankName: "",
    bankAccount: "",
    ifscOrSwift: "",
    withholdingSection: "194J",
    withholdingRatePct: "10",
  });

  // Create Payout Batch modal state
  const [createBatchOpen, setCreateBatchOpen] = useState(false);
  const [batchTitle, setBatchTitle] = useState("");
  const [batchPayDate, setBatchPayDate] = useState("");
  const [batchDepositDue, setBatchDepositDue] = useState("");
  const [draftItems, setDraftItems] = useState<DraftBatchItem[]>([
    {
      key: "row-1",
      contractorId: "",
      contractorName: "",
      serviceLabel: "Consulting Retainer",
      grossAmount: "",
      taxRatePct: "10",
      invoiceRef: "",
    },
  ]);

  const { data: contractors = [], isLoading: isLoadingContractors } = useQuery<any[]>({
    queryKey: ["paydesk-contractors"],
    queryFn: () => paydeskApi.getContractors(),
    refetchOnWindowFocus: false,
  });

  const { data: batches = [], isLoading: isLoadingBatches } = useQuery<any[]>({
    queryKey: ["paydesk-contractor-batches"],
    queryFn: () => paydeskApi.getContractorBatches(),
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (!selectedBatchId && batches.length > 0) {
      setSelectedBatchId(String(batches[0].id));
    }
  }, [batches, selectedBatchId]);

  const activeBatch = useMemo(
    () => batches.find((b) => String(b.id) === String(selectedBatchId)) || batches[0] || null,
    [batches, selectedBatchId],
  );

  const createContractorMutation = useMutation({
    mutationFn: () =>
      paydeskApi.createContractor({
        name: contractorForm.name.trim(),
        serviceCategory: contractorForm.serviceCategory.trim() || "Professional Services",
        email: contractorForm.email.trim() || undefined,
        taxId: contractorForm.taxId.trim() || undefined,
        bankName: contractorForm.bankName.trim() || undefined,
        bankAccount: contractorForm.bankAccount.trim() || undefined,
        ifscOrSwift: contractorForm.ifscOrSwift.trim() || undefined,
        withholdingSection: contractorForm.withholdingSection,
        withholdingRatePct: Number(contractorForm.withholdingRatePct || 0),
        currency,
      }),
    onSuccess: (created: any) => {
      toast.success(`Contractor "${created?.name || contractorForm.name}" added`);
      setAddContractorOpen(false);
      setContractorForm({
        name: "",
        serviceCategory: "Software & Design Consulting",
        email: "",
        taxId: "",
        bankName: "",
        bankAccount: "",
        ifscOrSwift: "",
        withholdingSection: "194J",
        withholdingRatePct: "10",
      });
      queryClient.invalidateQueries({ queryKey: ["paydesk-contractors"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to add contractor"),
  });

  const createBatchMutation = useMutation({
    mutationFn: () => {
      const validItems = draftItems
        .filter((i) => (i.contractorId || i.contractorName.trim()) && Number(i.grossAmount) > 0)
        .map((i) => {
          const gross = Number(i.grossAmount || 0);
          const rate = Number(i.taxRatePct || 0);
          const taxWithheld = Math.round(((gross * rate) / 100) * 100) / 100;
          return {
            contractorId: i.contractorId || undefined,
            contractorName: i.contractorName.trim() || "Contractor",
            serviceLabel: i.serviceLabel.trim() || "Consulting",
            grossAmount: gross,
            taxRatePct: rate,
            taxWithheld,
            invoiceRef: i.invoiceRef.trim() || undefined,
          };
        });
      if (validItems.length === 0) {
        throw new Error("Add at least one contractor line item with a positive gross amount.");
      }
      return paydeskApi.createContractorBatch({
        title: batchTitle.trim() || "Contractor Payout Batch",
        payDate: batchPayDate,
        depositDueDate: batchDepositDue,
        items: validItems,
      });
    },
    onSuccess: (created: any) => {
      toast.success(`Contractor batch "${created?.title || batchTitle}" created`);
      setCreateBatchOpen(false);
      if (created?.id) setSelectedBatchId(String(created.id));
      queryClient.invalidateQueries({ queryKey: ["paydesk-contractor-batches"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to create payout batch"),
  });

  const approveBatchMutation = useMutation({
    mutationFn: (id: string) => paydeskApi.approveContractorBatch(id),
    onSuccess: () => {
      toast.success("Contractor payout batch approved!");
      queryClient.invalidateQueries({ queryKey: ["paydesk-contractor-batches"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to approve contractor batch"),
  });

  const payBatchMutation = useMutation({
    mutationFn: (id: string) => paydeskApi.payContractorBatch(id),
    onSuccess: () => {
      toast.success("Contractor batch marked as Paid & withholding ledger updated!");
      queryClient.invalidateQueries({ queryKey: ["paydesk-contractor-batches"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to pay contractor batch"),
  });

  // Live Gross -> Tax Withheld -> Net preview in Create Batch modal
  const draftTotals = useMemo(() => {
    let gross = 0;
    let tax = 0;
    let net = 0;
    for (const row of draftItems) {
      const g = Math.max(0, Number(row.grossAmount || 0));
      const r = Math.max(0, Number(row.taxRatePct || 0));
      const t = Math.round(((g * r) / 100) * 100) / 100;
      gross += g;
      tax += t;
      net += Math.max(0, g - t);
    }
    return { gross, tax, net };
  }, [draftItems]);

  const handleOpenCreateBatch = () => {
    const defaults = getDefaultPayDates();
    setBatchTitle(defaults.title);
    setBatchPayDate(defaults.payDate);
    setBatchDepositDue(defaults.depositDueDate);
    if (contractors.length > 0) {
      setDraftItems(
        contractors.slice(0, 3).map((c, idx) => ({
          key: `row-${c.id}-${idx}`,
          contractorId: c.id,
          contractorName: c.name,
          serviceLabel: c.serviceCategory || "Consulting",
          grossAmount: "",
          taxRatePct: String(c.withholdingRatePct ?? 10),
          invoiceRef: "",
        })),
      );
    } else {
      setDraftItems([
        {
          key: "row-1",
          contractorId: "",
          contractorName: "",
          serviceLabel: "Professional Services",
          grossAmount: "",
          taxRatePct: "10",
          invoiceRef: "",
        },
      ]);
    }
    setCreateBatchOpen(true);
  };

  const activeItems: any[] = Array.isArray(activeBatch?.items) ? activeBatch.items : [];
  const batchStatus = String(activeBatch?.status || "draft").toLowerCase();

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Contractor Payments"
        description="Manage freelance & vendor payout batches in INR with automated Section 194J / 194C TDS withholding calculation."
        badge={
          <Link
            href="/hr/payroll/disbursements"
            className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-muted/50 px-2.5 py-0.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <i className="ph ph-arrow-left text-xs" />
            <span>Bulk Payment</span>
          </Link>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" variant="outline" className="h-9 gap-1.5">
              <Link href="/hr/payroll/tax">
                <i className="ph ph-scales text-sm" />
                <span>Tax &amp; Statutory</span>
              </Link>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setAddContractorOpen(true)}
              className="h-9 gap-1.5"
            >
              <i className="ph ph-user-plus text-sm" />
              <span>Add Contractor</span>
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={handleOpenCreateBatch}
              className="h-9 gap-1.5"
            >
              <i className="ph ph-plus-circle text-sm" />
              <span>Create Payout Batch</span>
            </Button>
          </div>
        }
      />

      <PayRunStageBar
        activeStage="pay"
        statusText={`${contractors.length} contractor${contractors.length === 1 ? "" : "s"} · ${batches.length} batch${batches.length === 1 ? "" : "es"}`}
      />

      {/* Top 4 KPI Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <PaydeskKpiTile
          label="Active Contractors"
          value={contractors.length}
          icon="ph ph-briefcase"
          isLoading={isLoadingContractors}
          benchmark="Withholding profiles configured"
        />
        <PaydeskKpiTile
          label="Batch Gross"
          value={formatCompactCurrency(activeBatch?.totalGross || 0, currency)}
          icon="ph ph-receipt"
          isLoading={isLoadingBatches}
          benchmark={
            activeBatch
              ? `${activeItems.length} invoice${activeItems.length === 1 ? "" : "s"} in selected batch`
              : "No active batch yet"
          }
        />
        <PaydeskKpiTile
          label={`${statutory.incomeTax} / Tax Withheld`}
          value={formatCompactCurrency(activeBatch?.totalTaxWithheld || 0, currency)}
          icon="ph ph-percent"
          isLoading={isLoadingBatches}
          benchmark={
            activeBatch?.depositDueDate
              ? `Deposit due ${formatDateLabel(activeBatch.depositDueDate)}`
              : "Auto-calculated by section"
          }
        />
        <PaydeskKpiTile
          label="Net Paid"
          value={formatCompactCurrency(activeBatch?.totalNet || 0, currency)}
          delta={
            activeBatch
              ? {
                  value: batchStatus.toUpperCase(),
                  tone:
                    batchStatus === "paid"
                      ? "success"
                      : batchStatus === "approved"
                        ? "info"
                        : "warning",
                }
              : undefined
          }
          icon="ph ph-wallet"
          isLoading={isLoadingBatches}
          benchmark={activeBatch ? `Pay date ${formatDateLabel(activeBatch.payDate)}` : "Ready for payout"}
        />
      </div>

      {/* 2-Column Layout: Left Contractor Payout Table + Right Compliance Schedule Card */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Contractor Payout Table */}
        <div className="xl:col-span-8 space-y-5">
          <Card className="overflow-hidden">
            <PaydeskCardHeader
              title={activeBatch ? activeBatch.title : "Contractor Payout Table"}
              subtitle={
                activeBatch
                  ? `Pay date ${formatDateLabel(activeBatch.payDate)} · ${activeItems.length} beneficiary payout${activeItems.length === 1 ? "" : "s"}`
                  : "Create a payout batch to calculate withholding tax and disburse contractor invoices"
              }
              icon="ph ph-table"
              badge={
                activeBatch
                  ? {
                      label: batchStatus,
                      variant:
                        batchStatus === "paid"
                          ? "success"
                          : batchStatus === "approved"
                            ? "info"
                            : "warning",
                    }
                  : undefined
              }
              action={
                <div className="flex flex-wrap items-center gap-2">
                  {batches.length > 1 && (
                    <select
                      aria-label="Select contractor payout batch"
                      value={activeBatch?.id || ""}
                      onChange={(e) => setSelectedBatchId(e.target.value)}
                      className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground"
                    >
                      {batches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title} ({b.status})
                        </option>
                      ))}
                    </select>
                  )}
                  {activeBatch && batchStatus === "draft" && (
                    <Button
                      size="xs"
                      variant="soft"
                      disabled={approveBatchMutation.isPending}
                      onClick={() => approveBatchMutation.mutate(activeBatch.id)}
                      className="gap-1"
                    >
                      <i className="ph ph-check-circle text-xs" />
                      <span>{approveBatchMutation.isPending ? "Approving..." : "Approve Batch"}</span>
                    </Button>
                  )}
                  {activeBatch && ["draft", "approved"].includes(batchStatus) && (
                    <Button
                      size="xs"
                      variant="success"
                      disabled={payBatchMutation.isPending}
                      onClick={() => payBatchMutation.mutate(activeBatch.id)}
                      className="gap-1"
                    >
                      <i className="ph ph-paper-plane-tilt text-xs" />
                      <span>{payBatchMutation.isPending ? "Paying..." : "Pay Batch"}</span>
                    </Button>
                  )}
                </div>
              }
            />

            <LiveDataTransition
              isLoading={isLoadingBatches}
              contentKey={activeBatch?.id ?? "none"}
              skeleton={<TableSkeleton rows={5} cols={6} className="border-0 rounded-none shadow-none" />}
            >
            {!activeBatch || activeItems.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  compact
                  illustration="receipts"
                  title="No contractor payout batches yet"
                  description="Add contractors with their TDS withholding section (194J / 194C) and create your first payout batch."
                  actionLabel="Create Payout Batch"
                  onAction={handleOpenCreateBatch}
                  secondaryActionLabel="Add Contractor"
                  onSecondaryAction={() => setAddContractorOpen(true)}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="bg-muted/50 border-b border-border/80 text-[11px] uppercase tracking-wider font-semibold text-muted-foreground">
                      <th className="py-3 px-4">Contractor</th>
                      <th className="py-3 px-3">Service</th>
                      <th className="py-3 px-3 text-right">Gross</th>
                      <th className="py-3 px-3 text-right">Rate</th>
                      <th className="py-3 px-3 text-right">
                        {statutory.incomeTax} / Tax Withheld
                      </th>
                      <th className="py-3 px-4 text-right">Net Paid</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {activeItems.map((item) => (
                      <tr key={item.id} className="hover:bg-muted/30 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-foreground">{item.contractorName}</div>
                          {item.invoiceRef && (
                            <div className="text-[11px] font-mono text-muted-foreground">
                              Inv: {item.invoiceRef}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-muted-foreground">
                          <div className="flex items-center gap-1.5">
                            <span>{item.serviceLabel}</span>
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 capitalize">
                              {item.status || batchStatus}
                            </Badge>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-medium text-foreground whitespace-nowrap">
                          {formatCurrency(item.grossAmount, currency)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-muted-foreground whitespace-nowrap">
                          {Number(item.taxRatePct || 0).toFixed(1)}%
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                          {formatCurrency(item.taxWithheld, currency)}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums font-bold text-primary whitespace-nowrap">
                          {formatCurrency(item.netAmount, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-muted/60 border-t-2 border-border font-bold text-xs">
                      <td className="py-3 px-4" colSpan={2}>
                        BATCH TOTAL ({activeItems.length} contractor
                        {activeItems.length === 1 ? "" : "s"})
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                        {formatCurrency(activeBatch.totalGross, currency)}
                      </td>
                      <td className="py-3 px-3 text-right text-muted-foreground">—</td>
                      <td className="py-3 px-3 text-right tabular-nums text-rose-700 dark:text-rose-400 whitespace-nowrap">
                        {formatCurrency(activeBatch.totalTaxWithheld, currency)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-primary whitespace-nowrap">
                        {formatCurrency(activeBatch.totalNet, currency)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
            </LiveDataTransition>
          </Card>

          {/* Registered Contractors Roster Card */}
          <Card className="overflow-hidden">
            <PaydeskCardHeader
              title="Registered Contractors"
              subtitle="Vendor profiles with tax ID, bank routing, and default withholding section"
              icon="ph ph-address-book"
              badge={{ label: `${contractors.length} saved`, variant: "soft" }}
              action={
                <Button size="xs" variant="outline" onClick={() => setAddContractorOpen(true)}>
                  <i className="ph ph-plus text-xs mr-1" />
                  Add
                </Button>
              }
            />
            <LiveDataTransition
              isLoading={isLoadingContractors}
              skeleton={<TableSkeleton rows={4} cols={3} className="border-0 rounded-none shadow-none" />}
            >
            {contractors.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  compact
                  illustration="teams"
                  title="No contractors registered"
                  description="Add freelance consultants, agencies, or contractors to reuse their tax & bank details across payout batches."
                  actionLabel="Add First Contractor"
                  onAction={() => setAddContractorOpen(true)}
                />
              </div>
            ) : (
              <div>
                {contractors.map((c) => (
                  <PaydeskDetailRow
                    key={c.id}
                    label={c.name}
                    subtitle={`${c.serviceCategory}${c.taxId ? ` · ${statutory.taxIdLabel}: ${c.taxId}` : ""}${c.bankName ? ` · ${c.bankName} ${c.bankAccountMasked || ""}` : ""}`}
                    chip={
                      <Badge variant="soft" className="text-[10px]">
                        {c.withholdingSection} · {Number(c.withholdingRatePct || 0)}%
                      </Badge>
                    }
                    status={c.status === "active" ? "ready" : "hold"}
                  />
                ))}
              </div>
            )}
            </LiveDataTransition>
          </Card>
        </div>

        {/* Right: Compliance Schedule Card */}
        <div className="xl:col-span-4 space-y-4">
          <Card className="overflow-hidden">
            <PaydeskCardHeader
              title="Compliance Schedule"
              subtitle="Contractor tax deposit & statutory return milestones"
              icon="ph ph-calendar-check"
            />
            <div>
              <PaydeskDetailRow
                label="Batch Pay Date"
                subtitle="Scheduled credit to contractor bank accounts"
                value={formatDateLabel(activeBatch?.payDate)}
              />
              <PaydeskDetailRow
                label="Withholding Tax Deposit Due"
                subtitle="Statutory remittance deadline (7th of following month)"
                chip={
                  <Badge variant="warning" className="text-[10px]">
                    {formatCompactCurrency(activeBatch?.totalTaxWithheld || 0, currency)}
                  </Badge>
                }
                value={formatDateLabel(activeBatch?.depositDueDate)}
              />
              <PaydeskDetailRow
                label="Return Filing Reminder"
                subtitle="Non-salary TDS withholding return (Form 26Q)"
                chip={
                  <Badge variant="info" className="text-[10px]">
                    Quarterly / Monthly
                  </Badge>
                }
              />
            </div>
            <CardContent className="p-4 border-t border-border/70 space-y-3">
              <ExplainabilityStrip
                compact
                tone="info"
                title="Automated withholding ledger"
                description="Approved contractor deductions automatically roll into your monthly statutory tax remittance schedule and reconciliation pack."
              />
              <Button asChild size="sm" variant="outline" className="w-full gap-1.5">
                <Link href="/hr/payroll/tax">
                  <i className="ph ph-scales text-sm" />
                  <span>Open Tax &amp; Statutory Center</span>
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Modal 1: Add Contractor */}
      <Dialog open={addContractorOpen} onOpenChange={setAddContractorOpen}>
        <DialogContent className="sm:max-w-[540px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <i className="ph ph-user-plus text-lg text-primary" />
              <span>Add Contractor</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Save contractor bank details and statutory withholding section for automated payout
              batches.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5 py-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Contractor / Vendor Name *</Label>
                <Input
                  placeholder="e.g. Aanya Kapoor Studio"
                  value={contractorForm.name}
                  onChange={(e) => setContractorForm((p) => ({ ...p, name: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Service Category</Label>
                <Input
                  placeholder="e.g. Product Design / Legal Advisory"
                  value={contractorForm.serviceCategory}
                  onChange={(e) =>
                    setContractorForm((p) => ({ ...p, serviceCategory: e.target.value }))
                  }
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">
                  Tax ID ({statutory.taxIdLabel} / GSTIN)
                </Label>
                <Input
                  placeholder="e.g. ABCDE1234F"
                  value={contractorForm.taxId}
                  onChange={(e) =>
                    setContractorForm((p) => ({ ...p, taxId: e.target.value.toUpperCase() }))
                  }
                  className="h-9 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Email (for remittance advice)</Label>
                <Input
                  type="email"
                  placeholder="billing@contractor.com"
                  value={contractorForm.email}
                  onChange={(e) => setContractorForm((p) => ({ ...p, email: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Bank Name</Label>
                <Input
                  placeholder="e.g. HDFC Bank"
                  value={contractorForm.bankName}
                  onChange={(e) => setContractorForm((p) => ({ ...p, bankName: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Account Number</Label>
                <Input
                  placeholder="501002348901"
                  value={contractorForm.bankAccount}
                  onChange={(e) =>
                    setContractorForm((p) => ({ ...p, bankAccount: e.target.value }))
                  }
                  className="h-9 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">IFSC / SWIFT</Label>
                <Input
                  placeholder="HDFC0001234"
                  value={contractorForm.ifscOrSwift}
                  onChange={(e) =>
                    setContractorForm((p) => ({
                      ...p,
                      ifscOrSwift: e.target.value.toUpperCase(),
                    }))
                  }
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-border/60">
              <div className="sm:col-span-2 space-y-1">
                <Label className="text-xs font-semibold">Withholding Section</Label>
                <select
                  value={contractorForm.withholdingSection}
                  onChange={(e) => {
                    const sec = WITHHOLDING_SECTIONS.find((s) => s.value === e.target.value);
                    setContractorForm((p) => ({
                      ...p,
                      withholdingSection: e.target.value,
                      withholdingRatePct:
                        sec !== undefined ? String(sec.defaultRate) : p.withholdingRatePct,
                    }));
                  }}
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs text-foreground"
                >
                  {WITHHOLDING_SECTIONS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Withholding Rate (%)</Label>
                <Input
                  type="number"
                  min={0}
                  max={45}
                  step={0.5}
                  value={contractorForm.withholdingRatePct}
                  onChange={(e) =>
                    setContractorForm((p) => ({ ...p, withholdingRatePct: e.target.value }))
                  }
                  className="h-9 text-xs text-right tabular-nums"
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setAddContractorOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={!contractorForm.name.trim() || createContractorMutation.isPending}
              onClick={() => createContractorMutation.mutate()}
            >
              {createContractorMutation.isPending ? "Saving..." : "Save Contractor"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal 2: Create Payout Batch (Live Gross -> Tax Withheld -> Net Calc) */}
      <Dialog open={createBatchOpen} onOpenChange={setCreateBatchOpen}>
        <DialogContent className="sm:max-w-[740px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <i className="ph ph-plus-circle text-lg text-primary" />
              <span>Create Contractor Payout Batch</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Enter contractor invoices below for live withholding tax calculation (Gross → Tax
              Withheld → Net).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Batch Title</Label>
                <Input
                  value={batchTitle}
                  onChange={(e) => setBatchTitle(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Pay Date</Label>
                <DatePickerInput
                  value={batchPayDate}
                  onChange={(e) => setBatchPayDate(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Tax Deposit Due Date</Label>
                <DatePickerInput
                  value={batchDepositDue}
                  onChange={(e) => setBatchDepositDue(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            {/* Line Items Builder */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold text-foreground">Payout Line Items</Label>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() =>
                    setDraftItems((prev) => [
                      ...prev,
                      {
                        key: `row-${Date.now()}-${prev.length}`,
                        contractorId: "",
                        contractorName: "",
                        serviceLabel: "Professional Services",
                        grossAmount: "",
                        taxRatePct: "10",
                        invoiceRef: "",
                      },
                    ])
                  }
                  className="gap-1"
                >
                  <i className="ph ph-plus text-xs" />
                  <span>Add Row</span>
                </Button>
              </div>

              <div className="space-y-2">
                {draftItems.map((row, idx) => {
                  const gross = Math.max(0, Number(row.grossAmount || 0));
                  const rate = Math.max(0, Number(row.taxRatePct || 0));
                  const tax = Math.round(((gross * rate) / 100) * 100) / 100;
                  const net = Math.max(0, gross - tax);

                  return (
                    <div
                      key={row.key}
                      className="rounded-xl border border-border/80 bg-muted/15 p-3 space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                        <div className="sm:col-span-4 space-y-1">
                          <Label className="text-[11px] text-muted-foreground">Contractor</Label>
                          {contractors.length > 0 ? (
                            <select
                              value={row.contractorId}
                              onChange={(e) => {
                                const cid = e.target.value;
                                const found = contractors.find((c) => c.id === cid);
                                setDraftItems((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? {
                                          ...item,
                                          contractorId: cid,
                                          contractorName: found?.name || item.contractorName,
                                          serviceLabel: found?.serviceCategory || item.serviceLabel,
                                          taxRatePct:
                                            found?.withholdingRatePct !== undefined
                                              ? String(found.withholdingRatePct)
                                              : item.taxRatePct,
                                        }
                                      : item,
                                  ),
                                );
                              }}
                              className="h-8 w-full rounded-lg border border-input bg-background px-2 text-xs"
                            >
                              <option value="">Select contractor...</option>
                              {contractors.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name} ({c.withholdingSection})
                                </option>
                              ))}
                            </select>
                          ) : (
                            <Input
                              placeholder="Contractor name"
                              value={row.contractorName}
                              onChange={(e) =>
                                setDraftItems((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, contractorName: e.target.value } : item,
                                  ),
                                )
                              }
                              className="h-8 text-xs"
                            />
                          )}
                        </div>

                        <div className="sm:col-span-3 space-y-1">
                          <Label className="text-[11px] text-muted-foreground">Service / Inv Ref</Label>
                          <Input
                            placeholder="Consulting / INV-01"
                            value={row.serviceLabel}
                            onChange={(e) =>
                              setDraftItems((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, serviceLabel: e.target.value } : item,
                                ),
                              )
                            }
                            className="h-8 text-xs"
                          />
                        </div>

                        <div className="sm:col-span-2 space-y-1">
                          <Label className="text-[11px] text-muted-foreground">Gross</Label>
                          <Input
                            type="number"
                            min={0}
                            placeholder="50000"
                            value={row.grossAmount}
                            onChange={(e) =>
                              setDraftItems((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, grossAmount: e.target.value } : item,
                                ),
                              )
                            }
                            className="h-8 text-xs text-right tabular-nums"
                          />
                        </div>

                        <div className="sm:col-span-2 space-y-1">
                          <Label className="text-[11px] text-muted-foreground">Rate %</Label>
                          <Input
                            type="number"
                            min={0}
                            max={45}
                            step={0.5}
                            value={row.taxRatePct}
                            onChange={(e) =>
                              setDraftItems((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, taxRatePct: e.target.value } : item,
                                ),
                              )
                            }
                            className="h-8 text-xs text-right tabular-nums"
                          />
                        </div>

                        <div className="sm:col-span-1 flex justify-end">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-8 text-muted-foreground hover:text-rose-600"
                            disabled={draftItems.length === 1}
                            onClick={() =>
                              setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Remove row"
                          >
                            <i className="ph ph-trash text-sm" />
                          </Button>
                        </div>
                      </div>

                      {/* Live Row Calc Strip: Gross -> Tax Withheld -> Net */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1.5 border-t border-border/50 tabular-nums">
                        <span className="text-muted-foreground">
                          Gross:{" "}
                          <strong className="text-foreground">
                            {formatCurrency(gross, currency)}
                          </strong>
                        </span>
                        <span className="text-rose-600 dark:text-rose-400">
                          {statutory.incomeTax} ({rate}%):{" "}
                          <strong>{formatCurrency(-tax, currency, { signed: true })}</strong>
                        </span>
                        <span className="text-primary font-semibold">
                          Net Payout: {formatCurrency(net, currency)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Live Batch Summary Bar */}
            <div className="rounded-xl border border-primary/25 bg-primary/[0.04] p-3.5 grid grid-cols-3 gap-3 text-xs tabular-nums">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Total Gross
                </div>
                <div className="text-sm font-bold text-foreground mt-0.5">
                  {formatCurrency(draftTotals.gross, currency)}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Total Tax Withheld
                </div>
                <div className="text-sm font-bold text-rose-600 dark:text-rose-400 mt-0.5">
                  {formatCurrency(draftTotals.tax, currency)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Net Batch Payout
                </div>
                <div className="text-sm font-bold text-primary mt-0.5">
                  {formatCurrency(draftTotals.net, currency)}
                </div>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setCreateBatchOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={draftTotals.gross <= 0 || createBatchMutation.isPending}
              onClick={() => createBatchMutation.mutate()}
            >
              {createBatchMutation.isPending ? "Creating Batch..." : "Create Payout Batch"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
