'use client';
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { usePermissions } from "@/lib/permissions";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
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
import { ArrowRight, Ban, CheckCircle2, FileText, Plus, Printer, Search, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";


export default function SalesQuotesPage() {
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [open, setOpen] = useState(false);

  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("Walk-in Customer");
  const [customerEmail, setCustomerEmail] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Array<{ productId: string; productName: string; sku: string; quantity: number; unitPrice: number; taxRate: number }>>([
    { productId: "", productName: "", sku: "", quantity: 1, unitPrice: 0, taxRate: 0 },
  ]);

  const canDelete = hasPermission("crm.quotations.delete");

  const { data: quotes = [], isLoading } = useQuery<any[]>({
    queryKey: ["retail-quotations", statusFilter],
    queryFn: async () => {
      const qs = statusFilter !== "all" ? `?status=${statusFilter}` : "";
      const res: any = await api.get(`/quotations${qs}`);
      return Array.isArray(res) ? res : [];
    },
  });

  const { data: products = [] } = useQuery<any[]>({
    queryKey: ["quotes-products-lookup"],
    queryFn: async () => {
      const res: any = await api.get("/products?limit=200");
      return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
    },
    staleTime: 60000,
  });

  const { data: customers = [] } = useQuery<any[]>({
    queryKey: ["quotes-customers-lookup"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/customers?limit=150");
        return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      } catch {
        return [];
      }
    },
    staleTime: 60000,
  });

  const createMutation = useMutation({
    mutationFn: async () =>
      api.post("/quotations", {
        customerId: customerId || undefined,
        customerName: customerName.trim() || "Walk-in Customer",
        customerEmail: customerEmail.trim() || undefined,
        validUntil: validUntil || undefined,
        notes: notes.trim() || undefined,
        items: lines.filter((l) => l.productName.trim() && l.quantity > 0),
      }),
    onSuccess: () => {
      toast.success("Retail quotation created.");
      setOpen(false);
      setLines([{ productId: "", productName: "", sku: "", quantity: 1, unitPrice: 0, taxRate: 0 }]);
      setNotes("");
      qc.invalidateQueries({ queryKey: ["retail-quotations"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to create quotation"),
  });

  const sendMutation = useMutation({
    mutationFn: (id: string) => api.post(`/quotations/${id}/send`, {}),
    onSuccess: () => {
      toast.success("Quotation marked as Sent.");
      qc.invalidateQueries({ queryKey: ["retail-quotations"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to mark sent"),
  });

  const convertMutation = useMutation({
    mutationFn: (id: string) => api.post(`/quotations/${id}/convert`, {}),
    onSuccess: () => {
      toast.success("Quotation converted to Sales Invoice & stock reserved!");
      qc.invalidateQueries({ queryKey: ["retail-quotations"] });
      qc.invalidateQueries({ queryKey: ["pos-orders-list"] });
    },
    onError: (e: any) => toast.error(e?.message || "Conversion failed"),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => api.post(`/quotations/${id}/cancel`, {}),
    onSuccess: () => {
      toast.success("Quotation cancelled.");
      qc.invalidateQueries({ queryKey: ["retail-quotations"] });
    },
    onError: (e: any) => toast.error(e?.message || "Cancel failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/quotations/${id}`),
    onSuccess: () => {
      toast.success("Quotation deleted.");
      qc.invalidateQueries({ queryKey: ["retail-quotations"] });
    },
    onError: (e: any) => toast.error(e?.message || "Delete failed"),
  });

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return quotes.filter(
      (item) =>
        !q ||
        String(item.quotationNo || "").toLowerCase().includes(q) ||
        String(item.customerName || "").toLowerCase().includes(q)
    );
  }, [quotes, search]);

  const draftTotal = lines.reduce(
    (sum, l) => sum + l.quantity * l.unitPrice * (1 + (l.taxRate || 0) / 100),
    0
  );

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <BreadcrumbNav className="mb-1" />

      <PageHeader
        title="Sales Quotations"
        description="Build SKU-based customer estimates, send quotes, and convert directly into invoiced sales."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => window.print()} className="h-9 gap-1.5 text-xs">
              <Printer className="size-4" /> Print
            </Button>
            <Button size="sm" onClick={() => setOpen(true)} className="h-9 gap-1.5 bg-primary text-primary-foreground text-xs font-bold">
              <Plus className="size-4" /> New Quotation
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="p-4 border flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase text-muted-foreground">Total Quotations</p>
            <p className="text-2xl font-black font-mono mt-1">{quotes.length}</p>
          </div>
          <FileText className="size-5 text-primary" />
        </Card>
        <Card className="p-4 border flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase text-muted-foreground">Open Pipeline</p>
            <p className="text-2xl font-black font-mono text-emerald-600 mt-1">
              {formatSystemAmount(quotes.filter((q) => q.status === "draft" || q.status === "sent").reduce((s, q) => s + Number(q.total || 0), 0))}
            </p>
          </div>
          <Send className="size-5 text-emerald-600" />
        </Card>
        <Card className="p-4 border flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase text-muted-foreground">Converted to Sales</p>
            <p className="text-2xl font-black font-mono text-indigo-600 mt-1">
              {quotes.filter((q) => q.status === "converted").length}
            </p>
          </div>
          <CheckCircle2 className="size-5 text-indigo-600" />
        </Card>
      </div>

      <Card className="border overflow-hidden">
        <div className="p-4 border-b flex flex-wrap items-center gap-2 justify-between">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="size-4 absolute left-3 top-3 text-muted-foreground" />
            <Input placeholder="Search quote # or customer..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 h-10 text-xs" />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40 h-10 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All Statuses</SelectItem>
              <SelectItem value="draft" className="text-xs">Draft</SelectItem>
              <SelectItem value="sent" className="text-xs">Sent</SelectItem>
              <SelectItem value="converted" className="text-xs">Converted</SelectItem>
              <SelectItem value="cancelled" className="text-xs">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Quote #</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead className="text-center">Items</TableHead>
                <TableHead>Valid Until</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-center">Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={7} className="h-28 text-center text-muted-foreground">Loading quotations...</TableCell></TableRow>
              ) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="h-28 text-center"><EmptyState compact title="No quotations yet." description="" /></TableCell></TableRow>
              ) : (
                filtered.map((q) => (
                  <TableRow key={q.id}>
                    <TableCell className="font-mono font-bold text-xs text-primary">{q.quotationNo}</TableCell>
                    <TableCell className="text-xs font-semibold">{q.customerName}</TableCell>
                    <TableCell className="text-center font-mono text-xs">{q.itemsCount || q.items?.length || 0}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{q.validUntil ? new Date(q.validUntil).toLocaleDateString() : "—"}</TableCell>
                    <TableCell className="text-right font-mono font-bold text-xs">{formatSystemAmount(Number(q.total || 0))}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant={q.status === "converted" ? "default" : q.status === "cancelled" ? "destructive" : "secondary"} className="uppercase text-[10px]">
                        {q.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {q.status === "draft" && (
                          <Button variant="outline" size="sm" className="h-8 text-xs gap-1" onClick={() => sendMutation.mutate(q.id)}>
                            <Send className="size-3" /> Send
                          </Button>
                        )}
                        {(q.status === "draft" || q.status === "sent") && (
                          <>
                            <Button size="sm" className="h-8 text-xs gap-1" disabled={convertMutation.isPending} onClick={() => convertMutation.mutate(q.id)}>
                              Convert <ArrowRight className="size-3" />
                            </Button>
                            <Button aria-label="Cancel Quote" variant="ghost" size="icon" className="h-8 w-8 text-amber-600" title="Cancel Quote" onClick={() => cancelMutation.mutate(q.id)}>
                              <Ban className="size-3.5" />
                            </Button>
                          </>
                        )}
                        {canDelete && (
                          <Button aria-label="Delete" variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={async () => await confirmAction(`Delete ${q.quotationNo}?`) && deleteMutation.mutate(q.id)}>
                            <Trash2 className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* CREATE QUOTATION DIALOG */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create Retail Quotation</DialogTitle>
            <DialogDescription className="text-xs">Select customer and add SKU line items.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Customer</Label>
                <Select
                  value={customerId || "__walkin__"}
                  onValueChange={(v) => {
                    if (v === "__walkin__") {
                      setCustomerId("");
                      setCustomerName("Walk-in Customer");
                      setCustomerEmail("");
                      return;
                    }
                    const c = customers.find((x) => x.id === v);
                    if (c) {
                      setCustomerId(c.id);
                      setCustomerName(c.name);
                      setCustomerEmail(c.email || "");
                    }
                  }}
                >
                  <SelectTrigger className="h-10 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__walkin__" className="text-xs">Walk-in Customer</SelectItem>
                    {customers.map((c) => <SelectItem key={c.id} value={c.id} className="text-xs">{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label className="text-xs font-bold">Customer Name</Label><Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="h-10" /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Valid Until</Label><DatePickerInput value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="h-10" /></div>
            </div>

            <div className="space-y-2 border-t pt-3">
              <div className="flex justify-between items-center">
                <Label className="text-xs font-bold">Quotation Line Items</Label>
                <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={() => setLines([...lines, { productId: "", productName: "", sku: "", quantity: 1, unitPrice: 0, taxRate: 0 }])}>
                  + Add Line
                </Button>
              </div>
              {lines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center rounded-lg border p-2">
                  <div className="col-span-5">
                    <Select
                      value={line.productId || "__custom__"}
                      onValueChange={(pid) => {
                        const prod = products.find((p) => p.id === pid);
                        if (!prod) return;
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx
                              ? { ...l, productId: prod.id, productName: prod.name, sku: prod.sku || "", unitPrice: Number(prod.salePrice || prod.price || 0), taxRate: Number(prod.taxRate || 0) }
                              : l
                          )
                        );
                      }}
                    >
                      <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Choose SKU" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__custom__" className="text-xs">Select Product...</SelectItem>
                        {products.map((p) => <SelectItem key={p.id} value={p.id} className="text-xs">{p.name} ({p.sku})</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-2">
                    <Input type="number" min="1" value={line.quantity} onChange={(e) => setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, quantity: Number(e.target.value) || 1 } : l)))} className="h-9 font-mono text-xs" placeholder="Qty" />
                  </div>
                  <div className="col-span-3">
                    <Input type="number" min="0" value={line.unitPrice} onChange={(e) => setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, unitPrice: Number(e.target.value) || 0 } : l)))} className="h-9 font-mono text-xs" placeholder="Unit Price" />
                  </div>
                  <div className="col-span-2 flex justify-end">
                    <Button aria-label="Delete" type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, i) => i !== idx))}>
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
              <div className="flex justify-between items-center pt-2 font-bold text-sm">
                <span>Estimated Total</span>
                <span className="font-mono text-primary">{formatSystemAmount(draftTotal)}</span>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">Notes / Terms</Label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Valid for 14 days..." className="h-10" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={createMutation.isPending || lines.every((l) => !l.productName.trim())} onClick={() => createMutation.mutate()}>
              Save Quotation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
