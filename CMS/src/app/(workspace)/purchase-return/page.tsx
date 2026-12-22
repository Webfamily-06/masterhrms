'use client';

import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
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
import { Building2, DollarSign, Plus, Printer, RotateCcw, Search } from "lucide-react";
import { toast } from "sonner";

export default function PurchaseReturnPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [selectedPurchaseId, setSelectedPurchaseId] = useState("");
  const [reason, setReason] = useState("Damaged goods on arrival");
  const [returnQtyMap, setReturnQtyMap] = useState<Record<string, number>>({});

  const { data: returnsData, isLoading } = useQuery<any>({
    queryKey: ["purchase-returns-list"],
    queryFn: async () => {
      const res: any = await api.get("/returns/purchases?limit=100");
      return res?.data ?? res;
    },
  });

  const { data: purchases = [] } = useQuery<any[]>({
    queryKey: ["purchase-return-sources"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/purchases?limit=100");
        return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      } catch {
        return [];
      }
    },
    enabled: open,
  });

  const returns = Array.isArray(returnsData?.returns) ? returnsData.returns : Array.isArray(returnsData) ? returnsData : [];
  const selectedPurchase = purchases.find((p) => p.id === selectedPurchaseId);

  const createReturnMutation = useMutation({
    mutationFn: async () => {
      if (!selectedPurchase) throw new Error("Select a source purchase order.");
      const items = (selectedPurchase.details || [])
        .map((d: any) => ({
          productId: d.productId,
          quantity: Number(returnQtyMap[d.productId] || 0),
          unitPrice: Number(d.cost || 0),
        }))
        .filter((i: any) => i.quantity > 0);
      if (items.length === 0) throw new Error("Specify at least one quantity > 0 to return.");
      return api.post("/returns/purchases", {
        purchaseId: selectedPurchase.id,
        supplierId: selectedPurchase.supplierId,
        warehouseId: selectedPurchase.warehouseId,
        reason,
        items,
      });
    },
    onSuccess: () => {
      toast.success("Purchase return & supplier debit note recorded.");
      setOpen(false);
      setSelectedPurchaseId("");
      setReturnQtyMap({});
      qc.invalidateQueries({ queryKey: ["purchase-returns-list"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to record purchase return"),
  });

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return returns.filter(
      (r: any) =>
        !q ||
        String(r.returnNumber || "").toLowerCase().includes(q) ||
        String(r.supplier?.name || "").toLowerCase().includes(q)
    );
  }, [returns, search]);

  const totalDebit = useMemo(
    () => returns.reduce((acc: number, r: any) => acc + Number(r.totalAmount || 0), 0),
    [returns]
  );

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <BreadcrumbNav className="mb-1" />

      <PageHeader
        title="Purchase Returns & Debit Notes"
        description="Return damaged or excess inventory to suppliers and recover credit balances."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => window.print()} className="h-9 gap-1.5 text-xs">
              <Printer className="size-4" /> Print
            </Button>
            <Button size="sm" onClick={() => setOpen(true)} className="h-9 gap-1.5 bg-primary text-primary-foreground text-xs font-bold">
              <Plus className="size-4" /> Add Purchase Return
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-border">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase">Total Returns</p>
              <h3 className="text-2xl font-bold font-mono mt-1">{returns.length}</h3>
            </div>
            <RotateCcw className="size-5 text-primary" />
          </CardContent>
        </Card>
        <Card className="border-border">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase">Debit Claimed</p>
              <h3 className="text-2xl font-bold font-mono text-destructive mt-1">{formatSystemAmount(totalDebit)}</h3>
            </div>
            <DollarSign className="size-5 text-destructive" />
          </CardContent>
        </Card>
        <Card className="border-border">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase">Suppliers Impacted</p>
              <h3 className="text-2xl font-bold font-mono mt-1">{new Set(returns.map((r: any) => r.supplierId)).size}</h3>
            </div>
            <Building2 className="size-5 text-indigo-600" />
          </CardContent>
        </Card>
      </div>

      <Card className="border overflow-hidden">
        <div className="p-4 border-b">
          <div className="relative max-w-sm">
            <Search className="size-4 absolute left-3 top-3 text-muted-foreground" />
            <Input placeholder="Search return # or supplier..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 h-10 text-xs" />
          </div>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Return #</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead>PO Ref</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-center">Status</TableHead>
                <TableHead className="text-right">Print</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={7} className="h-28 text-center text-muted-foreground">Loading returns...</TableCell></TableRow>
              ) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="h-28 text-center"><EmptyState compact title="No purchase returns recorded." description="" /></TableCell></TableRow>
              ) : (
                filtered.map((r: any) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono font-bold text-xs text-primary">{r.returnNumber || `PR-${r.id.slice(0, 6)}`}</TableCell>
                    <TableCell className="text-xs font-medium">{r.supplier?.name || "Vendor"}</TableCell>
                    <TableCell className="font-mono text-xs">{r.purchase?.purchaseNo || "—"}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{new Date(r.returnDate || r.createdAt).toLocaleDateString()}</TableCell>
                    <TableCell className="text-right font-mono font-bold text-xs text-destructive">{formatSystemAmount(Number(r.totalAmount || 0))}</TableCell>
                    <TableCell className="text-center"><Badge variant="secondary" className="uppercase text-[10px]">{r.status || "RETURNED"}</Badge></TableCell>
                    <TableCell className="text-right">
                      <Button aria-label="Print" variant="ghost" size="icon" className="h-8 w-8" onClick={() => window.print()}><Printer className="size-3.5" /></Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Record Purchase Return</DialogTitle>
            <DialogDescription className="text-xs">Select a received PO and specify quantities returned to vendor.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Source Purchase Order *</Label>
              <Select value={selectedPurchaseId} onValueChange={(v) => { setSelectedPurchaseId(v); setReturnQtyMap({}); }}>
                <SelectTrigger className="h-10 text-xs"><SelectValue placeholder="Choose PO..." /></SelectTrigger>
                <SelectContent>
                  {purchases.map((p) => (
                    <SelectItem key={p.id} value={p.id} className="text-xs">
                      {p.purchaseNo} — {p.supplier?.name || "Supplier"} ({formatSystemAmount(Number(p.total || 0))})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {selectedPurchase && (
              <div className="space-y-2 border rounded-lg p-2.5">
                {(selectedPurchase.details || []).map((d: any) => (
                  <div key={d.id} className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold">{d.productName || d.product?.name}</div>
                      <div className="text-muted-foreground font-mono">Purchased: {d.quantity} @ {formatSystemAmount(Number(d.cost || 0))}</div>
                    </div>
                    <Input
                      type="number"
                      min="0"
                      max={d.quantity}
                      value={returnQtyMap[d.productId] ?? 0}
                      onChange={(e) => setReturnQtyMap((prev) => ({ ...prev, [d.productId]: Math.max(0, Number(e.target.value) || 0) }))}
                      className="h-9 w-24 text-right font-mono font-bold"
                    />
                  </div>
                ))}
              </div>
            )}
            <div className="space-y-1">
              <Label className="text-xs font-bold">Return Reason</Label>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} className="h-10" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={createReturnMutation.isPending || !selectedPurchaseId} onClick={() => createReturnMutation.mutate()}>
              Confirm Purchase Return
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
