"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  Package,
  Plus,
  Trash2,
  Calculator,
  Clock,
  FileText,
  CheckCircle2,
  Loader2,
  Send,
  Mail,
  User,
} from "lucide-react";
import { api } from "@/lib/api";
import { useSession, useCurrentProfile } from "@/lib/session";
import { formatSystemAmount } from "@/lib/currency";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { PlanGuard } from "@/components/plan-guard";
import { toast } from "sonner";
import {
  type ProposalDraftLine,
  type ProposalLookupsResponse,
  type SalesProposal,
  computeDraftLine,
  computeDraftSummary,
} from "./types";

interface ProposalFormProps {
  mode: "create" | "edit";
  proposalId?: string;
}

function createEmptyLine(): ProposalDraftLine {
  return {
    id: `line-${Math.random().toString(36).slice(2, 10)}`,
    productId: "",
    isCustom: false,
    name: "",
    sku: "",
    description: "",
    imageUrl: null,
    quantity: 1,
    unitPrice: 0,
    discountPercent: 0,
    taxes: [],
  };
}

function getTodayDateString() {
  return new Date().toISOString().slice(0, 10);
}

function getDefaultDueDateString() {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return d.toISOString().slice(0, 10);
}

export function ProposalForm({ mode, proposalId }: ProposalFormProps) {
  const router = useRouter();
  const qc = useQueryClient();
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const tenantId = profile?.tenant_id;

  const [proposalDate, setProposalDate] = useState(getTodayDateString);
  const [dueDate, setDueDate] = useState(getDefaultDueDateString);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");
  const [customCustomerMode, setCustomCustomerMode] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [warehouseName, setWarehouseName] = useState("");
  const [terms, setTerms] = useState("");
  const [notes, setNotes] = useState("");
  const [title, setTitle] = useState("");
  const [lines, setLines] = useState<ProposalDraftLine[]>(() => [createEmptyLine()]);
  const [initializedEdit, setInitializedEdit] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingAndSending, setIsSavingAndSending] = useState(false);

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

  const { data: lookups, isLoading: loadingLookups } = useQuery<ProposalLookupsResponse | null>({
    queryKey: ["proposal-lookups", tenantId],
    queryFn: async () => {
      try {
        const res: any = await api.get("/crm/proposals/lookups");
        return (res?.data || res || null) as ProposalLookupsResponse;
      } catch {
        return null;
      }
    },
  });

  const { data: existingProposal, isLoading: loadingExisting } = useQuery<SalesProposal | null>({
    queryKey: ["proposal-edit-record", proposalId],
    enabled: mode === "edit" && Boolean(proposalId),
    queryFn: async () => {
      const res: any = await api.get(`/crm/proposals/${proposalId}`);
      const payload = res?.data || res || {};
      return (payload.proposal || payload) as SalesProposal;
    },
  });

  // Auto-select default warehouse on Create when lookups arrive
  useEffect(() => {
    if (mode === "create" && !warehouseId && lookups?.warehouses?.length) {
      const def = lookups.warehouses.find((w) => w.isDefault) || lookups.warehouses[0];
      setWarehouseId(def.id);
      setWarehouseName(def.name);
    }
    if (mode === "create" && lookups && lookups.customers.length === 0) {
      setCustomCustomerMode(true);
    }
  }, [mode, warehouseId, lookups]);

  // Hydrate Edit Form once proposal loads
  useEffect(() => {
    if (mode !== "edit" || !existingProposal || initializedEdit) return;
    const prop = ((existingProposal as any)?.proposal || existingProposal) as SalesProposal;
    if (!prop?.id) return;

    setProposalDate(prop.proposalDate || getTodayDateString());
    setDueDate(prop.dueDate || "");
    setCustomerName(prop.clientName || "");
    setCustomerEmail(prop.clientEmail || "");
    setTitle(prop.title || "");
    setTerms(prop.terms || "");
    setNotes(prop.notes || "");

    const propEmailLower = String(prop.clientEmail || "").toLowerCase();
    const propNameLower = String(prop.clientName || "").toLowerCase();

    const matchedCustomer = lookups?.customers?.find(
      (c) =>
        (prop.customerId && c.id === prop.customerId) ||
        (propEmailLower && String(c.email || "").toLowerCase() === propEmailLower) ||
        (propNameLower && String(c.name || "").toLowerCase() === propNameLower),
    );

    if (matchedCustomer) {
      setSelectedCustomerId(matchedCustomer.id);
      setCustomCustomerMode(false);
    } else {
      setSelectedCustomerId("__custom__");
      setCustomCustomerMode(true);
    }

    if (prop.warehouseId) {
      setWarehouseId(prop.warehouseId);
      setWarehouseName(prop.warehouseName || "");
    } else if (lookups?.warehouses?.length) {
      const propWhLower = String(prop.warehouseName || "").toLowerCase();
      const matchedWh = lookups.warehouses.find(
        (w) => String(w.name || "").toLowerCase() === propWhLower,
      );
      if (matchedWh) {
        setWarehouseId(matchedWh.id);
        setWarehouseName(matchedWh.name);
      } else {
        setWarehouseId(lookups.warehouses[0].id);
        setWarehouseName(lookups.warehouses[0].name);
      }
    }

    if (Array.isArray(prop.items) && prop.items.length > 0) {
      setLines(
        prop.items.map((it) => ({
          id: it.id || `line-${Math.random().toString(36).slice(2, 10)}`,
          productId: it.productId || "",
          isCustom: !it.productId,
          name: it.name || "",
          sku: it.sku || "",
          description: it.description || "",
          imageUrl: it.imageUrl || null,
          quantity: Number(it.quantity ?? it.qty ?? 1),
          unitPrice: Number(it.unitPrice ?? it.rate ?? 0),
          discountPercent: Number(it.discountPercent ?? 0),
          taxes:
            Array.isArray(it.taxes) && it.taxes.length > 0
              ? it.taxes.map((t) => ({ name: t.name, rate: Number(t.rate) }))
              : Number(it.taxRate || 0) > 0
                ? [{ name: "Tax", rate: Number(it.taxRate) }]
                : [],
        })),
      );
    } else {
      setLines([
        {
          ...createEmptyLine(),
          isCustom: true,
          name: prop.title || "Sales Proposal Item",
          quantity: 1,
          unitPrice: prop.subtotal || prop.totalAmount || 0,
        },
      ]);
    }

    setInitializedEdit(true);
  }, [mode, existingProposal, initializedEdit, lookups]);

  const summary = useMemo(() => computeDraftSummary(lines), [lines]);
  const validItemCount = useMemo(
    () => lines.filter((l) => l.name.trim().length > 0 && Number(l.quantity) > 0).length,
    [lines],
  );

  // Build available tax options (tenant DB tax rates + standard fallbacks if tenant has none configured)
  const availableTaxRates = useMemo(() => {
    if (lookups?.taxRates && lookups.taxRates.length > 0) {
      return lookups.taxRates;
    }
    return [
      { id: "std-gst-18", name: "GST", rate: 18 },
      { id: "std-gst-12", name: "GST", rate: 12 },
      { id: "std-gst-5", name: "GST", rate: 5 },
      { id: "std-vat-10", name: "VAT", rate: 10 },
      { id: "std-svc-15", name: "Service Tax", rate: 15 },
    ];
  }, [lookups?.taxRates]);

  function handleCustomerSelect(value: string) {
    setSelectedCustomerId(value);
    if (value === "__custom__") {
      setCustomCustomerMode(true);
      setCustomerName("");
      setCustomerEmail("");
      return;
    }
    setCustomCustomerMode(false);
    const found = lookups?.customers?.find((c) => c.id === value);
    if (found) {
      setCustomerName(found.name);
      setCustomerEmail(found.email || "");
    }
  }

  function handleWarehouseSelect(value: string) {
    setWarehouseId(value);
    const found = lookups?.warehouses?.find((w) => w.id === value);
    setWarehouseName(found?.name || "");
  }

  function handleAddLine() {
    setLines((prev) => [...prev, createEmptyLine()]);
  }

  function handleRemoveLine(id: string) {
    setLines((prev) => {
      if (prev.length <= 1) return [createEmptyLine()];
      return prev.filter((l) => l.id !== id);
    });
  }

  function updateLine(id: string, patch: Partial<ProposalDraftLine>) {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }

  function handleProductSelect(lineId: string, selectedVal: string) {
    if (selectedVal === "__custom__") {
      updateLine(lineId, {
        productId: "",
        isCustom: true,
        name: "",
        sku: "",
        description: "",
        imageUrl: null,
      });
      return;
    }

    const product = lookups?.products?.find((p) => p.id === selectedVal);
    if (!product) {
      updateLine(lineId, { productId: "", isCustom: false });
      return;
    }

    const defaultTaxes =
      product.taxRate > 0
        ? [{ name: product.taxName || "GST", rate: Number(product.taxRate) }]
        : [];

    updateLine(lineId, {
      productId: product.id,
      isCustom: false,
      name: product.name,
      sku: product.sku || "",
      description: product.shortDescription || product.description || "",
      imageUrl: product.image || null,
      unitPrice: Number(product.salePrice || 0),
      taxes: defaultTaxes,
    });
  }

  function handleTaxSelect(lineId: string, taxValue: string) {
    if (!taxValue || taxValue === "none") {
      updateLine(lineId, { taxes: [] });
      return;
    }
    const found = availableTaxRates.find((t) => `${t.name}:${t.rate}` === taxValue);
    if (found) {
      updateLine(lineId, { taxes: [{ name: found.name, rate: Number(found.rate) }] });
    }
  }

  function validateForm(requireEmailForSend: boolean): string | null {
    if (!proposalDate) return "Proposal Date is required.";
    if (!dueDate) return "Due Date is required.";
    if (!customerName.trim()) return "Please select or enter a customer.";
    if (requireEmailForSend) {
      const em = customerEmail.trim();
      if (!em || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
        return "A valid Customer Email is required to send the proposal.";
      }
    }
    if (lines.length === 0 || validItemCount === 0) {
      return "Please add at least one valid product or item with quantity > 0.";
    }
    return null;
  }

  async function submitProposal(sendAfterSave: boolean) {
    const err = validateForm(sendAfterSave);
    if (err) {
      toast.error(err);
      return;
    }

    if (sendAfterSave) {
      setIsSavingAndSending(true);
    } else {
      setIsSubmitting(true);
    }

    try {
      const preparedItems = lines
        .filter((l) => l.name.trim().length > 0 && Number(l.quantity) > 0)
        .map((l) => {
          const c = computeDraftLine(l);
          return {
            id: l.id,
            productId: l.productId || null,
            name: l.name.trim(),
            sku: l.sku.trim(),
            description: l.description.trim(),
            imageUrl: l.imageUrl,
            quantity: Number(l.quantity),
            unitPrice: Number(l.unitPrice),
            discountPercent: Number(l.discountPercent),
            taxes: c.taxes,
            taxRate: c.taxRate,
          };
        });

      const payload = {
        title: title.trim() || `Sales Proposal for ${customerName.trim()}`,
        proposalDate,
        dueDate,
        customerId: customCustomerMode ? null : selectedCustomerId || null,
        clientName: customerName.trim(),
        clientEmail: customerEmail.trim() || null,
        warehouseId: warehouseId || null,
        warehouseName: warehouseName || "Main Fulfillment Center",
        terms: terms.trim(),
        notes: notes.trim(),
        items: preparedItems,
        status: mode === "edit" ? existingProposal?.status || "draft" : "draft",
      };

      let savedProposal: SalesProposal;
      if (mode === "edit" && proposalId) {
        const res: any = await api.put(`/crm/proposals/${proposalId}`, payload);
        const data = res?.data || res || {};
        savedProposal = (data.proposal || data) as SalesProposal;
      } else {
        const res: any = await api.post("/crm/proposals", payload);
        const data = res?.data || res || {};
        savedProposal = (data.proposal || data) as SalesProposal;
      }

      if (sendAfterSave && savedProposal?.id) {
        try {
          const sendRes: any = await api.post(`/crm/proposals/${savedProposal.id}/send`, {
            email: customerEmail.trim(),
            originUrl: typeof window !== "undefined" ? window.location.origin : undefined,
            currencySymbol: sysConfig?.currencySymbol || "₹",
          });
          const sendData = sendRes?.data || sendRes || {};
          if (sendData.emailSent === false || sendData.success === false) {
            toast.warning(
              `Proposal ${savedProposal.proposalNo} saved as Draft, but email failed: ${
                sendData.error || "Check SMTP configuration."
              }`,
            );
          } else {
            toast.success(
              sendData.message || `Proposal ${savedProposal.proposalNo} saved and emailed to ${customerEmail.trim()}!`,
            );
          }
        } catch (sendErr: any) {
          toast.warning(
            `Proposal ${savedProposal.proposalNo} saved, but email failed: ${
              sendErr?.response?.data?.error || sendErr?.message || "SMTP error"
            }`,
          );
        }
      } else {
        toast.success(
          mode === "edit"
            ? `Proposal ${savedProposal.proposalNo} updated successfully!`
            : `Proposal ${savedProposal.proposalNo} created successfully!`,
        );
      }

      qc.invalidateQueries({ queryKey: ["realtime-tenant-proposals"] });
      if (savedProposal?.id) {
        qc.invalidateQueries({ queryKey: ["proposal-detail", savedProposal.id] });
        qc.invalidateQueries({ queryKey: ["proposal-edit-record", savedProposal.id] });
        router.push(`/proposals/${savedProposal.id}`);
      } else {
        router.push("/proposals");
      }
    } catch (e: any) {
      toast.error(e?.response?.data?.error || e?.message || "Failed to save sales proposal");
    } finally {
      setIsSubmitting(false);
      setIsSavingAndSending(false);
    }
  }

  if (mode === "edit" && loadingExisting) {
    return (
      <div className="w-full min-w-0 py-20 flex flex-col items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="size-7 animate-spin text-primary" />
        <p className="text-xs font-medium">Loading proposal for editing...</p>
      </div>
    );
  }

  const pageTitle =
    mode === "edit"
      ? `Edit Sales Proposal ${existingProposal?.proposalNo ? `#${existingProposal.proposalNo}` : ""}`
      : "Create Sales Proposal";
  const pageDescription =
    mode === "edit"
      ? "Update proposal details, line items, taxes, and customer delivery email."
      : "Fill in the details below to create a new sales proposal.";

  return (
    <PlanGuard moduleName="Proposals & Quotations" requiredPlan="starter">
      <div className="w-full min-w-0 space-y-6 page-enter">
        <PageHeader
          breadcrumbs={[
            { label: "Dashboard", href: "/" },
            { label: "Sales Proposals", href: "/proposals" },
            { label: mode === "edit" ? "Edit Proposal" : "Create Sales Proposal" },
          ]}
          title={pageTitle}
          description={pageDescription}
          actions={
            <Button variant="outline" asChild>
              <Link href={mode === "edit" && proposalId ? `/proposals/${proposalId}` : "/proposals"}>
                <ArrowLeft className="size-4" />
                Back
              </Link>
            </Button>
          }
        />

        {/* Two-Column Layout (8 / 4 Split matching reference screenshot) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Main Column */}
          <div className="lg:col-span-8 space-y-6">
            {/* Proposal Details Card */}
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-4 border-b border-border/60">
                <CardTitle className="flex items-center gap-2.5 text-sm font-bold">
                  <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
                    <Calendar className="size-4" />
                  </span>
                  Proposal Details
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-5 space-y-4">
                {/* Row 1: Proposal Date & Due Date */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">
                      Proposal Date <span className="text-rose-600">*</span>
                    </label>
                    <DatePickerInput
                      value={proposalDate}
                      onChange={(e) => setProposalDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">
                      Due Date <span className="text-rose-600">*</span>
                    </label>
                    <DatePickerInput
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                {/* Row 2: Customer & Warehouse */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-foreground">
                        Customer <span className="text-rose-600">*</span>
                      </label>
                      {lookups?.customers && lookups.customers.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            if (customCustomerMode) {
                              setCustomCustomerMode(false);
                              setSelectedCustomerId("");
                            } else {
                              setCustomCustomerMode(true);
                              setSelectedCustomerId("__custom__");
                            }
                          }}
                          className="text-[11px] font-medium text-primary hover:underline"
                        >
                          {customCustomerMode ? "Select Existing" : "+ Custom Customer"}
                        </button>
                      )}
                    </div>

                    {!customCustomerMode && lookups?.customers && lookups.customers.length > 0 ? (
                      <select
                        value={selectedCustomerId}
                        onChange={(e) => handleCustomerSelect(e.target.value)}
                        aria-label="Select Customer"
                        className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground shadow-xs focus:outline-none focus:ring-2 focus:ring-ring"
                      >
                        <option value="">Select Customer</option>
                        {lookups.customers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} {c.email ? `(${c.email})` : ""}
                          </option>
                        ))}
                        <option value="__custom__">+ Enter Custom Customer...</option>
                      </select>
                    ) : (
                      <div className="relative">
                        <User className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <Input
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="Enter customer / company name"
                          className="pl-9"
                        />
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">
                      Warehouse <span className="text-rose-600">*</span>
                    </label>
                    <select
                      value={warehouseId}
                      onChange={(e) => handleWarehouseSelect(e.target.value)}
                      aria-label="Select Warehouse"
                      className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground shadow-xs focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      <option value="">Select Warehouse</option>
                      {(lookups?.warehouses || []).map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} {w.city ? `— ${w.city}` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Row 3: Customer Email (for sending proposal directly) & Proposal Title */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">
                      Customer Email (For Proposal Delivery)
                    </label>
                    <div className="relative">
                      <Mail className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <Input
                        type="email"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="customer@client.com"
                        className="pl-9"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">Proposal Subject / Reference</label>
                    <Input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g., Q4 Enterprise Package Proposal"
                    />
                  </div>
                </div>

                {/* Row 4: Payment Terms & Notes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">Payment Terms</label>
                    <Input
                      value={terms}
                      onChange={(e) => setTerms(e.target.value)}
                      placeholder="e.g., Net 30"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">Notes</label>
                    <Input
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Additional notes..."
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Sales Proposal Items Card */}
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-4 border-b border-border/60 flex flex-row items-center justify-between gap-3">
                <CardTitle className="flex items-center gap-2.5 text-sm font-bold">
                  <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
                    <Package className="size-4" />
                  </span>
                  Sales Proposal Items
                </CardTitle>
                <Button type="button" variant="primary" size="sm" onClick={handleAddLine}>
                  <Plus className="size-3.5" />
                  Add Item
                </Button>
              </CardHeader>

              <CardContent className="pt-4 space-y-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[680px]">
                    <thead>
                      <tr className="border-b border-border/70 text-[11px] font-semibold text-muted-foreground">
                        <th className="pb-2.5 pr-3 w-[32%]">
                          Product <span className="text-rose-600">*</span>
                        </th>
                        <th className="pb-2.5 px-2 w-[9%]">
                          Qty <span className="text-rose-600">*</span>
                        </th>
                        <th className="pb-2.5 px-2 w-[14%]">
                          Unit Price <span className="text-rose-600">*</span>
                        </th>
                        <th className="pb-2.5 px-2 w-[11%]">Discount %</th>
                        <th className="pb-2.5 px-2 w-[18%]">Tax</th>
                        <th className="pb-2.5 px-2 w-[12%] text-right">Total</th>
                        <th className="pb-2.5 pl-2 w-[4%] text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {lines.map((line) => {
                        const computed = computeDraftLine(line);
                        const activeTaxKey =
                          line.taxes.length > 0 ? `${line.taxes[0].name}:${line.taxes[0].rate}` : "none";
                        const hasProducts = Boolean(lookups?.products && lookups.products.length > 0);

                        return (
                          <tr key={line.id} className="align-top">
                            {/* Product Selector or Custom Item Input */}
                            <td className="py-3 pr-3 space-y-1.5">
                              {hasProducts && !line.isCustom ? (
                                <select
                                  value={line.productId}
                                  onChange={(e) => handleProductSelect(line.id, e.target.value)}
                                  aria-label="Select product"
                                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs text-foreground shadow-xs focus:outline-none focus:ring-2 focus:ring-ring"
                                >
                                  <option value="">Select Product...</option>
                                  {lookups!.products.map((prod) => (
                                    <option key={prod.id} value={prod.id}>
                                      {prod.name} {prod.sku ? `(${prod.sku})` : ""}
                                    </option>
                                  ))}
                                  <option value="__custom__">+ Custom Item / Service</option>
                                </select>
                              ) : (
                                <div className="space-y-1.5">
                                  <Input
                                    value={line.name}
                                    onChange={(e) => updateLine(line.id, { name: e.target.value, isCustom: true })}
                                    placeholder="Item or service name"
                                    className="h-9 text-xs"
                                  />
                                  <div className="flex items-center gap-1.5">
                                    <Input
                                      value={line.sku}
                                      onChange={(e) => updateLine(line.id, { sku: e.target.value })}
                                      placeholder="SKU (optional)"
                                      className="h-7 text-[11px]"
                                    />
                                    {hasProducts && (
                                      <button
                                        type="button"
                                        onClick={() => updateLine(line.id, { isCustom: false, productId: "" })}
                                        className="text-[10px] text-primary hover:underline whitespace-nowrap px-1"
                                      >
                                        Catalog
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )}
                              {line.sku && !line.isCustom && (
                                <span className="inline-block text-[10px] text-muted-foreground font-mono">
                                  SKU: {line.sku}
                                </span>
                              )}
                            </td>

                            {/* Quantity */}
                            <td className="py-3 px-2">
                              <Input
                                type="number"
                                min={1}
                                step="any"
                                value={line.quantity}
                                onChange={(e) =>
                                  updateLine(line.id, { quantity: Math.max(0, Number(e.target.value)) })
                                }
                                className="h-9 text-xs tabular-nums"
                                aria-label="Quantity"
                              />
                            </td>

                            {/* Unit Price */}
                            <td className="py-3 px-2">
                              <Input
                                type="number"
                                min={0}
                                step="0.01"
                                value={line.unitPrice}
                                onChange={(e) =>
                                  updateLine(line.id, { unitPrice: Math.max(0, Number(e.target.value)) })
                                }
                                className="h-9 text-xs tabular-nums"
                                aria-label="Unit Price"
                              />
                            </td>

                            {/* Discount % */}
                            <td className="py-3 px-2">
                              <Input
                                type="number"
                                min={0}
                                max={100}
                                step="0.1"
                                value={line.discountPercent}
                                onChange={(e) =>
                                  updateLine(line.id, {
                                    discountPercent: Math.min(100, Math.max(0, Number(e.target.value))),
                                  })
                                }
                                className="h-9 text-xs tabular-nums"
                                aria-label="Discount percent"
                              />
                            </td>

                            {/* Tax */}
                            <td className="py-3 px-2">
                              <select
                                value={activeTaxKey}
                                onChange={(e) => handleTaxSelect(line.id, e.target.value)}
                                aria-label="Tax rate"
                                className="h-9 w-full rounded-lg border border-input bg-background px-2 text-xs text-foreground shadow-xs focus:outline-none focus:ring-2 focus:ring-ring"
                              >
                                <option value="none">No tax</option>
                                {availableTaxRates.map((tr) => (
                                  <option key={`${tr.name}:${tr.rate}`} value={`${tr.name}:${tr.rate}`}>
                                    {tr.name.includes("%") ? tr.name : `${tr.name} (${tr.rate}%)`}
                                  </option>
                                ))}
                              </select>
                              {computed.taxAmount > 0 && (
                                <span className="block text-[10px] text-muted-foreground mt-1 tabular-nums">
                                  +{formatSystemAmount(computed.taxAmount, sysConfig)}
                                </span>
                              )}
                            </td>

                            {/* Line Total */}
                            <td className="py-3 px-2 text-right font-bold text-xs text-foreground tabular-nums pt-5">
                              {formatSystemAmount(computed.lineTotal, sysConfig)}
                            </td>

                            {/* Remove Line */}
                            <td className="py-3 pl-2 text-center pt-4">
                              <button
                                type="button"
                                onClick={() => handleRemoveLine(line.id)}
                                title="Remove item"
                                aria-label="Remove item"
                                className="inline-flex size-8 items-center justify-center rounded-md text-rose-600 hover:bg-rose-500/10 transition-colors"
                              >
                                <Trash2 className="size-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Add Another Item Dashed Full-Width Button */}
                <button
                  type="button"
                  onClick={handleAddLine}
                  className="w-full py-2.5 rounded-lg border border-dashed border-primary/40 bg-primary/5 hover:bg-primary/10 text-primary text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="size-3.5" />
                  Add another item
                </button>
              </CardContent>
            </Card>
          </div>

          {/* Right Summary Rail */}
          <div className="lg:col-span-4 space-y-5 lg:sticky lg:top-6">
            {/* Proposal Summary Card */}
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-3.5 border-b border-border/60">
                <CardTitle className="flex items-center gap-2.5 text-sm font-bold">
                  <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
                    <Calculator className="size-4" />
                  </span>
                  Proposal Summary
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {formatSystemAmount(summary.subtotal, sysConfig)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>Discount</span>
                  <span className="font-semibold text-rose-600 tabular-nums">
                    -{formatSystemAmount(summary.discountTotal, sysConfig)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>Tax</span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {formatSystemAmount(summary.taxTotal, sysConfig)}
                  </span>
                </div>
                <div className="border-t border-border/70 pt-3 mt-2 flex items-center justify-between">
                  <span className="text-sm font-bold text-foreground">Total</span>
                  <span className="text-xl font-extrabold text-primary tabular-nums">
                    {formatSystemAmount(summary.totalAmount, sysConfig)}
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* Payment Terms Preview Card */}
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-3 border-b border-border/60">
                <CardTitle className="flex items-center gap-2.5 text-sm font-bold">
                  <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
                    <Clock className="size-4" />
                  </span>
                  Payment Terms
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-3.5">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {terms.trim() || "No payment terms specified."}
                </p>
              </CardContent>
            </Card>

            {/* Additional Notes Preview Card */}
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-3 border-b border-border/60">
                <CardTitle className="flex items-center gap-2.5 text-sm font-bold">
                  <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
                    <FileText className="size-4" />
                  </span>
                  Additional Notes
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-3.5">
                <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-line">
                  {notes.trim() || "No additional notes."}
                </p>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Bottom Action Footer Bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-border/70 pt-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-primary">
            <CheckCircle2 className="size-4" />
            <span>
              {lines.length} {lines.length === 1 ? "item" : "items"} added
            </span>
            {loadingLookups && (
              <Badge variant="outline" className="text-[10px] ml-2">
                Syncing catalog...
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2.5 justify-end flex-wrap">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                router.push(mode === "edit" && proposalId ? `/proposals/${proposalId}` : "/proposals")
              }
              disabled={isSubmitting || isSavingAndSending}
            >
              Cancel
            </Button>

            <Button
              type="button"
              variant="soft"
              onClick={() => submitProposal(true)}
              disabled={isSubmitting || isSavingAndSending}
            >
              {isSavingAndSending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Saving &amp; Sending...
                </>
              ) : (
                <>
                  <Send className="size-4" />
                  {mode === "edit" ? "Update & Send Email" : "Create & Send Email"}
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="primary"
              onClick={() => submitProposal(false)}
              disabled={isSubmitting || isSavingAndSending}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Saving...
                </>
              ) : mode === "edit" ? (
                "Update Proposal"
              ) : (
                "Create Proposal"
              )}
            </Button>
          </div>
        </div>
      </div>
    </PlanGuard>
  );
}
