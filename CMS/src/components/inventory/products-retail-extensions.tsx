'use client';

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { usePermissions } from "@/lib/permissions";
import { formatSystemAmount } from "@/lib/currency";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/system-states/empty-state";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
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
import { Plus, ShieldCheck, Sliders, Trash2, CheckSquare } from "lucide-react";
import { toast } from "sonner";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";


/**
 * 6-KPI Executive Summary Strip for Products page (automatically masks Cost Value for Cashiers)
 */
export function ProductsRetailSummaryStrip() {
  const { hasPermission } = usePermissions();
  const canViewCosts = hasPermission("inventory.costs.view");

  const { data: summary } = useQuery<any>({
    queryKey: ["products-retail-summary"],
    queryFn: async () => {
      try {
        return await api.get("/products/summary");
      } catch {
        return null;
      }
    },
    staleTime: 30000,
  });

  if (!summary) return null;

  const cards = [
    { label: "Total SKUs", value: String(summary.totalProducts ?? 0) },
    { label: "Active", value: String(summary.activeProducts ?? 0), tone: "text-emerald-600" },
    { label: "Low Stock", value: String(summary.lowStockCount ?? 0), tone: "text-amber-600" },
    { label: "Out of Stock", value: String(summary.outOfStockCount ?? 0), tone: "text-destructive" },
    { label: "Retail Stock Value", value: formatSystemAmount(Number(summary.stockValueAtRetail ?? 0)), tone: "text-primary" },
    ...(canViewCosts && summary.stockValueAtCost !== undefined
      ? [{ label: "Stock Value at Cost", value: formatSystemAmount(Number(summary.stockValueAtCost ?? 0)) }]
      : []),
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      {cards.map((c) => (
        <Card key={c.label} className="p-3.5 border">
          <div className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{c.label}</div>
          <div className={`text-lg font-black font-mono mt-1 ${c.tone || "text-foreground"}`}>{c.value}</div>
        </Card>
      ))}
    </div>
  );
}

/**
 * Bulk Actions Toolbar for Products (Price adjust %, Status toggle, Featured toggle, Delete)
 */
export function ProductsBulkActionsBar({
  selectedIds,
  onClear,
}: {
  selectedIds: string[];
  onClear: () => void;
}) {
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const [pctDelta, setPctDelta] = useState("5");
  const [busy, setBusy] = useState(false);

  if (selectedIds.length === 0) return null;
  const canEdit = hasPermission("inventory.products.edit");
  const canDelete = hasPermission("inventory.products.delete");
  if (!canEdit && !canDelete) return null;

  async function runBulk(endpoint: string, payload: any, msg: string) {
    setBusy(true);
    try {
      await api.post(endpoint, { ids: selectedIds, ...payload });
      toast.success(msg);
      onClear();
      qc.invalidateQueries({ queryKey: ["catalog-items-v2"] });
      qc.invalidateQueries({ queryKey: ["products-retail-summary"] });
    } catch (e: any) {
      toast.error(e?.message || "Bulk action failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-primary/40 bg-primary/5 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex items-center gap-2 font-bold text-primary">
        <CheckSquare className="size-4" />
        <span>{selectedIds.length} product(s) selected</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {canEdit && (
          <>
            <div className="flex items-center gap-1">
              <Input
                type="number"
                value={pctDelta}
                onChange={(e) => setPctDelta(e.target.value)}
                className="h-8 w-16 text-xs font-mono bg-background"
                placeholder="%"
              />
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                className="h-8 text-xs"
                onClick={() =>
                  runBulk(
                    "/products/bulk-price",
                    { mode: "percent", value: Number(pctDelta) || 0 },
                    `Adjusted price by ${pctDelta}% for ${selectedIds.length} products.`
                  )
                }
              >
                Adjust Price %
              </Button>
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              className="h-8 text-xs"
              onClick={() => runBulk("/products/bulk-status", { isActive: true }, "Activated selected products.")}
            >
              Set Active
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              className="h-8 text-xs"
              onClick={() => runBulk("/products/bulk-status", { isActive: false }, "Deactivated selected products.")}
            >
              Set Inactive
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              className="h-8 text-xs"
              onClick={() => runBulk("/products/bulk-featured", { isFeatured: true }, "Marked selected as Featured.")}
            >
              Mark Featured
            </Button>
          </>
        )}
        {canDelete && (
          <Button
            size="sm"
            variant="destructive"
            disabled={busy}
            className="h-8 text-xs"
            onClick={async () => {
              if (await confirmAction(`Delete ${selectedIds.length} selected products?`)) {
                runBulk("/products/bulk-delete", {}, "Deleted selected products.");
              }
            }}
          >
            Delete Selected
          </Button>
        )}
        <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={onClear}>
          Clear
        </Button>
      </div>
    </div>
  );
}

/**
 * Variant Attributes Management Panel (/products/variant-attributes)
 */
export function VariantAttributesPanel() {
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("inventory.products.create") || hasPermission("inventory.products.edit");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [optionsText, setOptionsText] = useState("");

  const { data: attrs = [], isLoading } = useQuery<any[]>({
    queryKey: ["product-variant-attributes"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/products/variant-attributes");
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
  });

  const createMutation = useMutation({
    mutationFn: async () =>
      api.post("/products/variant-attributes", {
        name: name.trim(),
        options: optionsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    onSuccess: () => {
      toast.success("Variant attribute created.");
      setName("");
      setOptionsText("");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["product-variant-attributes"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to save attribute"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/products/variant-attributes/${id}`),
    onSuccess: () => {
      toast.success("Variant attribute deleted.");
      qc.invalidateQueries({ queryKey: ["product-variant-attributes"] });
    },
    onError: (e: any) => toast.error(e?.message || "Delete failed"),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <Sliders className="size-4 text-primary" /> Variant Attributes (Size, Color, Material, Storage)
          </h3>
          <p className="text-xs text-muted-foreground">Define reusable option axes for multi-variant retail products.</p>
        </div>
        {canManage && (
          <Button size="sm" className="h-9 gap-1.5 text-xs font-bold" onClick={() => setOpen(true)}>
            <Plus className="size-4" /> Add Attribute
          </Button>
        )}
      </div>

      <Card className="border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead>Attribute Name</TableHead>
              <TableHead>Options</TableHead>
              {canManage && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={3} className="h-24 text-center text-muted-foreground">Loading...</TableCell></TableRow>
            ) : attrs.length === 0 ? (
              <TableRow><TableCell colSpan={3} className="h-24 text-center"><EmptyState compact title="No variant attributes defined." description="Create Size, Color, or Capacity to generate product variants." /></TableCell></TableRow>
            ) : (
              attrs.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="font-semibold text-xs">{a.name}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {(a.options || []).map((opt: any) => (
                        <Badge key={opt.id || opt.value} variant="secondary" className="text-[11px]">
                          {opt.value || opt}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  {canManage && (
                    <TableCell className="text-right">
                      <Button aria-label="Delete" variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={async () => await confirmAction(`Delete ${a.name}?`) && deleteMutation.mutate(a.id)}>
                        <Trash2 className="size-3.5" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Create Variant Attribute</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Attribute Name *</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Size, Color, Storage" className="h-10" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Options (comma-separated)</Label>
              <Input value={optionsText} onChange={(e) => setOptionsText(e.target.value)} placeholder="S, M, L, XL" className="h-10" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={createMutation.isPending || !name.trim()} onClick={() => createMutation.mutate()}>Save Attribute</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/**
 * Product Warranties Management Panel (/products/warranties)
 */
export function ProductWarrantiesPanel() {
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("inventory.products.create") || hasPermission("inventory.products.edit");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", durationValue: "12", durationUnit: "months", description: "" });

  const { data: warranties = [], isLoading } = useQuery<any[]>({
    queryKey: ["product-warranties"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/products/warranties");
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
  });

  const createMutation = useMutation({
    mutationFn: async () =>
      api.post("/products/warranties", {
        name: form.name.trim(),
        durationValue: Number(form.durationValue || 12),
        durationUnit: form.durationUnit,
        description: form.description.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success("Warranty policy created.");
      setForm({ name: "", durationValue: "12", durationUnit: "months", description: "" });
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["product-warranties"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to create warranty"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/products/warranties/${id}`),
    onSuccess: () => {
      toast.success("Warranty deleted.");
      qc.invalidateQueries({ queryKey: ["product-warranties"] });
    },
    onError: (e: any) => toast.error(e?.message || "Delete failed"),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <ShieldCheck className="size-4 text-primary" /> Product Warranties
          </h3>
          <p className="text-xs text-muted-foreground">Attach standard manufacturer or store warranty terms to retail items.</p>
        </div>
        {canManage && (
          <Button size="sm" className="h-9 gap-1.5 text-xs font-bold" onClick={() => setOpen(true)}>
            <Plus className="size-4" /> Add Warranty
          </Button>
        )}
      </div>

      <Card className="border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead>Warranty Name</TableHead>
              <TableHead>Duration</TableHead>
              <TableHead>Terms / Notes</TableHead>
              {canManage && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={4} className="h-24 text-center text-muted-foreground">Loading...</TableCell></TableRow>
            ) : warranties.length === 0 ? (
              <TableRow><TableCell colSpan={4} className="h-24 text-center"><EmptyState compact title="No warranty policies created." description="" /></TableCell></TableRow>
            ) : (
              warranties.map((w) => (
                <TableRow key={w.id}>
                  <TableCell className="font-semibold text-xs">{w.name}</TableCell>
                  <TableCell className="font-mono text-xs">{w.durationValue} {w.durationUnit}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{w.description || "—"}</TableCell>
                  {canManage && (
                    <TableCell className="text-right">
                      <Button aria-label="Delete" variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={async () => await confirmAction(`Delete ${w.name}?`) && deleteMutation.mutate(w.id)}>
                        <Trash2 className="size-3.5" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Create Product Warranty</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Warranty Name *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="1 Year Replacement Warranty" className="h-10" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Duration</Label>
                <Input type="number" min="1" value={form.durationValue} onChange={(e) => setForm({ ...form, durationValue: e.target.value })} className="h-10 font-mono" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Unit</Label>
                <Select value={form.durationUnit} onValueChange={(v) => setForm({ ...form, durationUnit: v })}>
                  <SelectTrigger className="h-10 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="days" className="text-xs">Days</SelectItem>
                    <SelectItem value="months" className="text-xs">Months</SelectItem>
                    <SelectItem value="years" className="text-xs">Years</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Description / Coverage</Label>
              <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Covers manufacturing defects" className="h-10" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={createMutation.isPending || !form.name.trim()} onClick={() => createMutation.mutate()}>Save Warranty</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
