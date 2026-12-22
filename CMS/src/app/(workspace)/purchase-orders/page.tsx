'use client';

import { useState, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";
import { Card, CardContent } from "@/components/ui/card";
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
import { Ban, CheckCircle2, Eye, Plus, Printer, Search, ShoppingCart, Trash2, Truck } from "lucide-react";
import { toast } from "sonner";
import { usePermissions } from "@/lib/permissions";
import { AccessDenied } from "@/components/access-denied";

export default function PurchaseOrdersPage() {
  const { can, loading } = usePermissions();
  if (!loading && !can("procurement.purchase_orders.view")) {
    return <AccessDenied moduleName="Purchase Orders" requiredPermission="procurement.purchase_orders.view" />;
  }
  return <PurchaseOrdersPageContent />;
}

function PurchaseOrdersPageContent() {
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const reorderProductId = searchParams?.get("reorderProductId") || "";

  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(Boolean(reorderProductId));
  const [supplierId, setSupplierId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [notes, setNotes] = useState("");
  const [poItems, setPoItems] = useState<Array<{ productId: string; quantity: number; cost: number }>>([
    { productId: reorderProductId, quantity: 20, cost: 0 },
  ]);

  const { data: purchases = [], isLoading } = useQuery<any[]>({
    queryKey: ["purchase-orders-list"],
    queryFn: async () => {
      const res: any = await api.get("/purchases?limit=150");
      return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
    },
  });

  const { data: suppliers = [] } = useQuery<any[]>({
    queryKey: ["po-suppliers-lookup"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/suppliers?limit=150");
        return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      } catch {
        return [];
      }
    },
  });

  const { data: warehouses = [] } = useQuery<any[]>({
    queryKey: ["po-warehouses-lookup"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/products/warehouses");
        return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      } catch {
        return [];
      }
    },
  });

  const { data: products = [] } = useQuery<any[]>({
    queryKey: ["po-products-lookup"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/products?limit=250");
        return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      } catch {
        return [];
      }
    },
  });

  // Pre-fill cost for reorderProductId once products load (via memoized default fallback on submit)
  const resolvedItems = useMemo(
    () =>
      poItems.map((it) => {
        const p = products.find((x) => x.id === it.productId);
        return {
          ...it,
          cost: it.cost > 0 ? it.cost : Number(p?.purchasePrice || p?.salePrice || 0),
          productName: p?.name || "Product",
        };
      }),
    [poItems, products]
  );

  const createPoMutation = useMutation({
    mutationFn: async () => {
      const valid = resolvedItems.filter((i) => i.productId && i.quantity > 0);
      return api.post("/purchases", {
        supplierId: supplierId || suppliers[0]?.id,
        warehouseId: warehouseId || warehouses[0]?.id,
        status: "ordered",
        notes: notes || (reorderProductId ? "Low-stock replenishment order" : ""),
        items: valid.map((v) => ({
          productId: v.productId,
          productName: v.productName,
          quantity: v.quantity,
          cost: v.cost,
          taxRate: 0,
        })),
      });
    },
    onSuccess: () => {
      toast.success("Purchase order created.");
      setCreateOpen(false);
      setNotes("");
      setPoItems([{ productId: "", quantity: 10, cost: 0 }]);
      qc.invalidateQueries({ queryKey: ["purchase-orders-list"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to create purchase order"),
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
      api.patch(`/purchases/${id}/status`, { status }),
    onSuccess: (_, vars) => {
      toast.success(`Purchase order marked as ${vars.status.toUpperCase()}.`);
      qc.invalidateQueries({ queryKey: ["purchase-orders-list"] });
    },
    onError: (e: any) => toast.error(e?.message || "Status update failed"),
  });

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return purchases.filter(
      (p) =>
        !q ||
        String(p.purchaseNo || "").toLowerCase().includes(q) ||
        String(p.supplier?.name || p.supplierName || "").toLowerCase().includes(q)
    );
  }, [purchases, search]);

  const totalProcured = useMemo(
    () => purchases.reduce((acc, p) => acc + Number(p.total || 0), 0),
    [purchases]
  );

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <BreadcrumbNav className="mb-1" />

      <PageHeader
        title="Purchase Orders (PO)"
        description="Create supplier replenishment orders, receive stock into warehouses, and monitor vendor payables."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => window.print()} className="h-9 gap-1.5 text-xs">
              <Printer className="size-4" /> Print
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)} className="h-9 gap-1.5 bg-primary text-primary-foreground text-xs font-bold">
              <Plus className="size-4" /> New Purchase Order
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-border">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase">Total POs</p>
              <h3 className="text-2xl font-bold font-mono mt-1">{purchases.length}</h3>
            </div>
            <ShoppingCart className="size-5 text-primary" />
          </CardContent>
        </Card>
        <Card className="border-border">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase">Procurement Volume</p>
              <h3 className="text-2xl font-bold font-mono text-emerald-600 mt-1">{formatSystemAmount(totalProcured)}</h3>
            </div>
            <Truck className="size-5 text-emerald-600" />
          </CardContent>
        </Card>
        <Card className="border-border">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase">Received POs</p>
              <h3 className="text-2xl font-bold font-mono mt-1">
                {purchases.filter((p) => String(p.status || "").toLowerCase() === "received").length}
              </h3>
            </div>
            <CheckCircle2 className="size-5 text-indigo-600" />
          </CardContent>
        </Card>
      </div>

      <Card className="border overflow-hidden">
        <div className="p-4 border-b">
          <div className="relative max-w-sm">
            <Search className="size-4 absolute left-3 top-3 text-muted-foreground" />
            <Input placeholder="Search PO # or supplier..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 h-10 text-xs" />
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>PO #</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-center">Status</TableHead>
                <TableHead className="text-right">Lifecycle</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={7} className="h-28 text-center text-muted-foreground">Loading POs...</TableCell></TableRow>
              ) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="h-28 text-center"><EmptyState compact title="No purchase orders found." description="" /></TableCell></TableRow>
              ) : (
                filtered.map((p) => {
                  const st = String(p.status || "ordered").toLowerCase();
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono font-bold text-xs text-primary">{p.purchaseNo}</TableCell>
                      <TableCell className="text-xs font-medium">{p.supplier?.name || p.supplierName || "Supplier"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{new Date(p.date || p.createdAt).toLocaleDateString()}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-xs">{formatSystemAmount(Number(p.total || 0))}</TableCell>
                      <TableCell className="text-right font-mono text-xs text-emerald-600">{formatSystemAmount(Number(p.paidAmount || 0))}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant={st === "received" ? "default" : st === "cancelled" ? "destructive" : "secondary"} className="uppercase text-[10px]">
                          {st}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {st === "ordered" && (
                            <>
                              <Button size="sm" variant="outline" className="h-8 text-xs text-emerald-600" disabled={statusMutation.isPending} onClick={() => statusMutation.mutate({ id: p.id, status: "received" })}>
                                Receive Stock
                              </Button>
                              <Button aria-label="Ban" size="icon" variant="ghost" className="h-8 w-8 text-destructive" disabled={statusMutation.isPending} onClick={() => statusMutation.mutate({ id: p.id, status: "cancelled" })}>
                                <Ban className="size-3.5" />
                              </Button>
                            </>
                          )}
                          <Link href="/purchases">
                            <Button aria-label="View details" variant="ghost" size="icon" className="h-8 w-8"><Eye className="size-3.5" /></Button>
                          </Link>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* CREATE PO MODAL */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create Purchase Order</DialogTitle>
            <DialogDescription className="text-xs">Select supplier, receiving warehouse, and items to procure.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Supplier *</Label>
                <Select value={supplierId || suppliers[0]?.id || ""} onValueChange={setSupplierId}>
                  <SelectTrigger className="h-10 text-xs"><SelectValue placeholder="Choose supplier" /></SelectTrigger>
                  <SelectContent>
                    {suppliers.map((s) => <SelectItem key={s.id} value={s.id} className="text-xs">{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Destination Warehouse *</Label>
                <Select value={warehouseId || warehouses[0]?.id || ""} onValueChange={setWarehouseId}>
                  <SelectTrigger className="h-10 text-xs"><SelectValue placeholder="Choose warehouse" /></SelectTrigger>
                  <SelectContent>
                    {warehouses.map((w) => <SelectItem key={w.id} value={w.id} className="text-xs">{w.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2 border-t pt-3">
              <div className="flex justify-between items-center">
                <Label className="text-xs font-bold">Items to Order</Label>
                <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={() => setPoItems([...poItems, { productId: "", quantity: 10, cost: 0 }])}>
                  + Add Line
                </Button>
              </div>
              {resolvedItems.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center border rounded-lg p-2">
                  <div className="col-span-6">
                    <Select
                      value={it.productId || "__pick__"}
                      onValueChange={(pid) => {
                        const prod = products.find((x) => x.id === pid);
                        setPoItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, productId: pid, cost: Number(prod?.purchasePrice || prod?.salePrice || 0) } : row
                          )
                        );
                      }}
                    >
                      <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Choose Product" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__pick__" className="text-xs">Select Product...</SelectItem>
                        {products.map((p) => <SelectItem key={p.id} value={p.id} className="text-xs">{p.name} ({p.sku})</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-2">
                    <Input type="number" min="1" value={it.quantity} onChange={(e) => setPoItems((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: Number(e.target.value) || 1 } : r)))} className="h-9 font-mono text-xs" placeholder="Qty" />
                  </div>
                  <div className="col-span-3">
                    <Input type="number" min="0" value={it.cost} onChange={(e) => setPoItems((prev) => prev.map((r, i) => (i === idx ? { ...r, cost: Number(e.target.value) || 0 } : r)))} className="h-9 font-mono text-xs" placeholder="Unit Cost" />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    <Button aria-label="Delete" type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive" disabled={poItems.length === 1} onClick={() => setPoItems(poItems.filter((_, i) => i !== idx))}>
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">Notes / Delivery Instructions</Label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Expected delivery window..." className="h-10" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button disabled={createPoMutation.isPending || resolvedItems.every((i) => !i.productId)} onClick={() => createPoMutation.mutate()}>
              Submit Purchase Order
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
