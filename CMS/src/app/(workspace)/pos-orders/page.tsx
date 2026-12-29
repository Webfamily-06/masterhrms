'use client';

import { useState, useMemo } from "react";
import { useSearchParams } from "next/navigation";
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
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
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
import {
  Store,
  Printer,
  Receipt,
  Search,
  Eye,
  CreditCard,
  Ban,
  Clock,
  AlertTriangle,
  Edit3,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

function paymentStatusBadgeVariant(status: string): "default" | "secondary" | "destructive" | "outline" {
  const s = String(status || "").toLowerCase();
  if (s === "paid") return "default";
  if (s === "partial") return "secondary";
  if (s === "cancelled" || s === "unpaid") return "destructive";
  return "outline";
}

export default function PosOrdersPage() {
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();

  const initialTab = searchParams?.get("tab") === "shifts" ? "shifts" : "orders";
  const initialSearch = searchParams?.get("search") || "";
  const [activeTab, setActiveTab] = useState<string>(initialTab);

  // Orders filters
  const [orderSearch, setOrderSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState("all");
  const [methodFilter, setMethodFilter] = useState("all");

  // Shifts filters
  const [shiftStatusFilter, setShiftStatusFilter] = useState("all");
  const [shiftSearch, setShiftSearch] = useState("");

  // Modals
  const [selectedSale, setSelectedSale] = useState<any>(null);
  const [editNotes, setEditNotes] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editOpen, setEditOpen] = useState(false);

  const [paySale, setPaySale] = useState<any>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("Cash");
  const [payRef, setPayRef] = useState("");

  const [cancelSale, setCancelSale] = useState<any>(null);
  const [cancelReason, setCancelReason] = useState("");

  const [selectedShift, setSelectedShift] = useState<any>(null);

  const canDeleteOrCancel = hasPermission("pos.sales.delete");
  const canEditSale = hasPermission("pos.sales.edit");

  // 1. Orders query (canonical /sales)
  const { data: sales = [], isLoading: ordersLoading } = useQuery<any[]>({
    queryKey: ["pos-orders-list", statusFilter],
    queryFn: async () => {
      const qs = statusFilter !== "all" ? `?paymentStatus=${statusFilter}` : "";
      const res: any = await api.get(`/sales${qs}`);
      return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
    },
  });

  // 2. Shift History Overview KPIs
  const { data: shiftOverview } = useQuery<any>({
    queryKey: ["pos-shift-overview"],
    queryFn: async () => {
      try {
        return await api.get("/sales/register/history/overview");
      } catch {
        return { total: 0, open: 0, closed: 0, withVariance: 0, totalVarianceNet: 0 };
      }
    },
    enabled: activeTab === "shifts",
  });

  // 3. Shift History Table
  const { data: shifts = [], isLoading: shiftsLoading } = useQuery<any[]>({
    queryKey: ["pos-shift-history", shiftStatusFilter, shiftSearch],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (shiftStatusFilter !== "all") params.set("status", shiftStatusFilter);
      if (shiftSearch.trim()) params.set("search", shiftSearch.trim());
      const res: any = await api.get(`/sales/register/history?${params.toString()}`);
      return Array.isArray(res) ? res : [];
    },
    enabled: activeTab === "shifts",
  });

  const filteredSales = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return sales.filter((s) => {
      const matchSearch =
        !q ||
        String(s.invoiceNo || "").toLowerCase().includes(q) ||
        String(s.customerName || "").toLowerCase().includes(q) ||
        String(s.cashier || "").toLowerCase().includes(q);
      const matchMethod =
        methodFilter === "all" ||
        String(s.paymentMode || s.paymentMethod || "").toLowerCase().includes(methodFilter.toLowerCase());
      return matchSearch && matchMethod;
    });
  }, [sales, orderSearch, methodFilter]);

  const orderKpis = useMemo(() => {
    let total = 0;
    let paid = 0;
    let partialCount = 0;
    let unpaidCount = 0;
    for (const s of filteredSales) {
      if (String(s.paymentStatus).toLowerCase() === "cancelled") continue;
      total += Number(s.total || 0);
      paid += Number(s.paidAmount ?? s.total ?? 0);
      if (String(s.paymentStatus).toLowerCase() === "partial") partialCount++;
      if (String(s.paymentStatus).toLowerCase() === "unpaid") unpaidCount++;
    }
    return {
      count: filteredSales.length,
      total,
      paid,
      due: Math.max(0, total - paid),
      partialCount,
      unpaidCount,
    };
  }, [filteredSales]);

  const editMutation = useMutation({
    mutationFn: async () => {
      return api.put(`/sales/${selectedSale.id}`, {
        notes: editNotes,
        deliveryAddress: editAddress,
      });
    },
    onSuccess: () => {
      toast.success("Sale details updated.");
      setEditOpen(false);
      qc.invalidateQueries({ queryKey: ["pos-orders-list"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to update sale"),
  });

  const paymentMutation = useMutation({
    mutationFn: async () => {
      return api.post(`/sales/${paySale.id}/payments`, {
        amount: Number(payAmount),
        method: payMethod,
        referenceNo: payRef || undefined,
      });
    },
    onSuccess: () => {
      toast.success("Payment recorded.");
      setPaySale(null);
      setPayAmount("");
      setPayRef("");
      qc.invalidateQueries({ queryKey: ["pos-orders-list"] });
    },
    onError: (e: any) => toast.error(e?.message || "Payment recording failed"),
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      return api.post(`/sales/${cancelSale.id}/cancel`, {
        reason: cancelReason || "Cancelled from POS Orders",
      });
    },
    onSuccess: () => {
      toast.success("Sale cancelled and inventory restored.");
      setCancelSale(null);
      setCancelReason("");
      qc.invalidateQueries({ queryKey: ["pos-orders-list"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to cancel sale"),
  });

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <BreadcrumbNav className="mb-1" />

      <PageHeader
        title="POS Orders & Shift History"
        description="Counter sales receipts, payment collections, cancellations, and register shift variance audits."
        actions={
          <Link href="/pos">
            <Button size="sm" className="h-10 gap-1.5 bg-primary text-primary-foreground font-bold">
              <Store className="size-4" /> Open POS Terminal
            </Button>
          </Link>
        }
      />

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="h-10">
          <TabsTrigger value="orders" className="gap-1.5 text-xs font-bold">
            <Receipt className="size-3.5" /> POS Orders ({filteredSales.length})
          </TabsTrigger>
          <TabsTrigger value="shifts" className="gap-1.5 text-xs font-bold">
            <Clock className="size-3.5" /> Shift History & Variance
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: POS ORDERS */}
        <TabsContent value="orders" className="space-y-4 mt-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card className="p-4 border">
              <span className="text-[11px] font-bold uppercase text-muted-foreground">Gross Sales</span>
              <div className="text-xl font-black font-mono mt-1">{formatSystemAmount(orderKpis.total)}</div>
              <span className="text-xs text-muted-foreground">{orderKpis.count} receipts</span>
            </Card>
            <Card className="p-4 border">
              <span className="text-[11px] font-bold uppercase text-muted-foreground">Collected</span>
              <div className="text-xl font-black font-mono text-emerald-600 mt-1">{formatSystemAmount(orderKpis.paid)}</div>
            </Card>
            <Card className="p-4 border">
              <span className="text-[11px] font-bold uppercase text-muted-foreground">Outstanding Due</span>
              <div className="text-xl font-black font-mono text-amber-600 mt-1">{formatSystemAmount(orderKpis.due)}</div>
            </Card>
            <Card className="p-4 border">
              <span className="text-[11px] font-bold uppercase text-muted-foreground">Partial / Unpaid</span>
              <div className="text-xl font-black font-mono mt-1">
                {orderKpis.partialCount} / {orderKpis.unpaidCount}
              </div>
            </Card>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
              <Input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search receipt #, customer, cashier..."
                className="pl-9 h-10 text-xs"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-40 h-10 text-xs"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">All Statuses</SelectItem>
                <SelectItem value="paid" className="text-xs">Paid</SelectItem>
                <SelectItem value="partial" className="text-xs">Partly Paid</SelectItem>
                <SelectItem value="unpaid" className="text-xs">Unpaid</SelectItem>
                <SelectItem value="cancelled" className="text-xs">Cancelled</SelectItem>
              </SelectContent>
            </Select>
            <Select value={methodFilter} onValueChange={setMethodFilter}>
              <SelectTrigger className="w-40 h-10 text-xs"><SelectValue placeholder="Method" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">All Methods</SelectItem>
                <SelectItem value="cash" className="text-xs">Cash</SelectItem>
                <SelectItem value="card" className="text-xs">Card</SelectItem>
                <SelectItem value="upi" className="text-xs">UPI</SelectItem>
                <SelectItem value="split" className="text-xs">Split</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Card className="border-border overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Receipt No</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Cashier</TableHead>
                    <TableHead>Date & Time</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Paid</TableHead>
                    <TableHead className="text-center">Method</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ordersLoading ? (
                    <TableRow>
                      <TableCell colSpan={9} className="h-32 text-center text-muted-foreground">
                        Loading POS orders...
                      </TableCell>
                    </TableRow>
                  ) : filteredSales.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="h-32 text-center">
                        <EmptyState compact title="No POS orders match your filters." description="" className="my-0 border-0 bg-transparent" />
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredSales.map((s) => {
                      const status = String(s.paymentStatus || "paid").toLowerCase();
                      const due = Math.max(0, Number(s.total || 0) - Number(s.paidAmount ?? s.total ?? 0));
                      return (
                        <TableRow key={s.id}>
                          <TableCell className="font-mono font-semibold text-primary">{s.invoiceNo}</TableCell>
                          <TableCell className="font-medium">{s.customerName || "Walk-in Customer"}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{s.cashier || "Cashier"}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {new Date(s.date || s.completedAt || s.createdAt).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold">
                            {formatSystemAmount(Number(s.total) || 0)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs">
                            {formatSystemAmount(Number(s.paidAmount ?? s.total ?? 0))}
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge variant="outline" className="text-[10px] font-mono uppercase">
                              {s.paymentMode || s.paymentMethod || "CASH"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge variant={paymentStatusBadgeVariant(status)} className="uppercase text-[10px]">
                              {status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button aria-label="View Receipt Details"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                title="View Receipt Details"
                                onClick={() => setSelectedSale(s)}
                              >
                                <Eye className="size-4" />
                              </Button>
                              {canEditSale && status !== "cancelled" && due > 0.01 && (
                                <Button aria-label="Record Payment"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-emerald-600"
                                  title="Record Payment"
                                  onClick={() => {
                                    setPaySale(s);
                                    setPayAmount(String(due));
                                  }}
                                >
                                  <CreditCard className="size-4" />
                                </Button>
                              )}
                              {canEditSale && status !== "cancelled" && (
                                <Button aria-label="Edit Notes / Delivery"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  title="Edit Notes / Delivery"
                                  onClick={() => {
                                    setSelectedSale(s);
                                    setEditNotes(s.notes || "");
                                    setEditAddress(s.deliveryAddress || "");
                                    setEditOpen(true);
                                  }}
                                >
                                  <Edit3 className="size-4" />
                                </Button>
                              )}
                              <Button aria-label="Print"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                title="Print"
                                onClick={() => window.print()}
                              >
                                <Printer className="size-4" />
                              </Button>
                              {canDeleteOrCancel && status !== "cancelled" && (
                                <Button aria-label="Cancel & Restock"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-destructive"
                                  title="Cancel & Restock"
                                  onClick={() => setCancelSale(s)}
                                >
                                  <Ban className="size-4" />
                                </Button>
                              )}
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
        </TabsContent>

        {/* TAB 2: SHIFT HISTORY & VARIANCE AUDIT */}
        <TabsContent value="shifts" className="space-y-4 mt-4">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Card className="p-4 border">
              <span className="text-[11px] font-bold uppercase text-muted-foreground">Total Shifts</span>
              <div className="text-xl font-black font-mono mt-1">{shiftOverview?.total ?? 0}</div>
            </Card>
            <Card className="p-4 border">
              <span className="text-[11px] font-bold uppercase text-muted-foreground">Currently Open</span>
              <div className="text-xl font-black font-mono text-emerald-600 mt-1">{shiftOverview?.open ?? 0}</div>
            </Card>
            <Card className="p-4 border">
              <span className="text-[11px] font-bold uppercase text-muted-foreground">Closed</span>
              <div className="text-xl font-black font-mono mt-1">{shiftOverview?.closed ?? 0}</div>
            </Card>
            <Card className="p-4 border">
              <span className="text-[11px] font-bold uppercase text-muted-foreground">With Variance</span>
              <div className="text-xl font-black font-mono text-amber-600 mt-1">{shiftOverview?.withVariance ?? 0}</div>
            </Card>
            <Card className="p-4 border">
              <span className="text-[11px] font-bold uppercase text-muted-foreground">Net Variance</span>
              <div
                className={`text-xl font-black font-mono mt-1 ${
                  (shiftOverview?.totalVarianceNet || 0) < 0 ? "text-destructive" : "text-emerald-600"
                }`}
              >
                {formatSystemAmount(shiftOverview?.totalVarianceNet ?? 0)}
              </div>
            </Card>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
              <Input
                value={shiftSearch}
                onChange={(e) => setShiftSearch(e.target.value)}
                placeholder="Search cashier, terminal, store..."
                className="pl-9 h-10 text-xs"
              />
            </div>
            <Select value={shiftStatusFilter} onValueChange={setShiftStatusFilter}>
              <SelectTrigger className="w-48 h-10 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">All Shifts</SelectItem>
                <SelectItem value="open" className="text-xs">Open Now</SelectItem>
                <SelectItem value="closed" className="text-xs">Closed</SelectItem>
                <SelectItem value="closed_with_variance" className="text-xs">Closed with Variance</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Card className="border-border overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Store / Terminal</TableHead>
                    <TableHead>Cashier</TableHead>
                    <TableHead>Opened</TableHead>
                    <TableHead>Closed</TableHead>
                    <TableHead className="text-right">Expected Cash</TableHead>
                    <TableHead className="text-right">Counted Cash</TableHead>
                    <TableHead className="text-right">Variance</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                    <TableHead className="text-right">Inspect</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shiftsLoading ? (
                    <TableRow>
                      <TableCell colSpan={9} className="h-32 text-center text-muted-foreground">
                        Loading shift history...
                      </TableCell>
                    </TableRow>
                  ) : shifts.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="h-32 text-center">
                        <EmptyState compact title="No register shifts recorded yet." description="" className="my-0 border-0 bg-transparent" />
                      </TableCell>
                    </TableRow>
                  ) : (
                    shifts.map((sh) => (
                      <TableRow key={sh.id}>
                        <TableCell>
                          <div className="font-semibold text-xs">{sh.registerName}</div>
                          <div className="text-[11px] text-muted-foreground">{sh.storeName}</div>
                        </TableCell>
                        <TableCell className="text-xs font-medium">{sh.cashierName}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{new Date(sh.openedAt).toLocaleString()}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {sh.closedAt ? new Date(sh.closedAt).toLocaleString() : "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">{formatSystemAmount(sh.expectedCash)}</TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          {sh.actualCash !== null ? formatSystemAmount(sh.actualCash) : "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-bold">
                          {sh.variance !== null ? (
                            <span className={sh.variance < 0 ? "text-destructive" : sh.variance > 0 ? "text-amber-600" : "text-emerald-600"}>
                              {sh.variance > 0 ? "+" : ""}
                              {formatSystemAmount(sh.variance)}
                            </span>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant={sh.status === "open" ? "default" : sh.hasVariance ? "destructive" : "secondary"} className="uppercase text-[10px]">
                            {sh.status === "open" ? "Open" : sh.hasVariance ? "Variance" : "Balanced"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button aria-label="View details" variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelectedShift(sh)}>
                            <Eye className="size-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      {/* SALE DETAIL DIALOG */}
      <Dialog open={!!selectedSale && !editOpen} onOpenChange={(o) => !o && setSelectedSale(null)}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-mono">{selectedSale?.invoiceNo}</DialogTitle>
            <DialogDescription className="text-xs">
              {selectedSale?.customerName} • Cashier: {selectedSale?.cashier}
            </DialogDescription>
          </DialogHeader>
          {selectedSale && (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl border divide-y">
                {(selectedSale.items || []).map((it: any, idx: number) => (
                  <div key={idx} className="flex justify-between p-2.5">
                    <div>
                      <div className="font-semibold">{it.name}</div>
                      <div className="text-muted-foreground font-mono">
                        {it.qty} × {formatSystemAmount(it.price)}
                      </div>
                    </div>
                    <div className="font-mono font-bold">{formatSystemAmount(it.subtotal || it.price * it.qty)}</div>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border p-3 space-y-1">
                <div className="flex justify-between"><span>Subtotal</span><span className="font-mono">{formatSystemAmount(selectedSale.subtotal || 0)}</span></div>
                <div className="flex justify-between"><span>Discount</span><span className="font-mono">-{formatSystemAmount(selectedSale.discountAmt || 0)}</span></div>
                <div className="flex justify-between"><span>Tax</span><span className="font-mono">{formatSystemAmount(selectedSale.totalTax || 0)}</span></div>
                <div className="flex justify-between font-bold text-sm border-t pt-1.5">
                  <span>Total</span><span className="font-mono">{formatSystemAmount(selectedSale.total || 0)}</span>
                </div>
                <div className="flex justify-between text-emerald-600">
                  <span>Paid</span><span className="font-mono">{formatSystemAmount(selectedSale.paidAmount ?? selectedSale.total ?? 0)}</span>
                </div>
              </div>
              {(selectedSale.payments || []).length > 0 && (
                <div className="space-y-1">
                  <div className="font-bold uppercase text-[11px] text-muted-foreground">Payment Legs</div>
                  {selectedSale.payments.map((p: any) => (
                    <div key={p.id} className="flex justify-between rounded-lg border px-3 py-2">
                      <span>{p.method} {p.referenceNo ? `(${p.referenceNo})` : ""}</span>
                      <span className="font-mono font-bold">{formatSystemAmount(p.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
              {selectedSale.deliveryAddress && (
                <div className="rounded-lg border p-2.5">
                  <span className="text-muted-foreground">Delivery Address:</span> {selectedSale.deliveryAddress}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* EDIT SALE METADATA */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Sale {selectedSale?.invoiceNo}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Delivery Address</Label>
              <Input value={editAddress} onChange={(e) => setEditAddress(e.target.value)} className="h-10 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Order Notes</Label>
              <Input value={editNotes} onChange={(e) => setEditNotes(e.target.value)} className="h-10 text-xs" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button disabled={editMutation.isPending} onClick={() => editMutation.mutate()}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* RECORD PAYMENT */}
      <Dialog open={!!paySale} onOpenChange={(o) => !o && setPaySale(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record Payment — {paySale?.invoiceNo}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Amount</Label>
              <Input type="number" min="0" step="any" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="h-11 font-mono font-bold" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Method</Label>
              <Select value={payMethod} onValueChange={setPayMethod}>
                <SelectTrigger className="h-10 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Cash", "Card", "UPI", "Bank Transfer"].map((m) => (
                    <SelectItem key={m} value={m} className="text-xs">{m}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Reference #</Label>
              <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Optional receipt / UTR" className="h-10 text-xs font-mono" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPaySale(null)}>Cancel</Button>
            <Button disabled={paymentMutation.isPending} onClick={() => paymentMutation.mutate()}>Record Payment</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CANCEL SALE (ADMIN / STORE MANAGER ONLY) */}
      <Dialog open={!!cancelSale} onOpenChange={(o) => !o && setCancelSale(null)}>
        <DialogContent variant="modal" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="size-5" /> Cancel Sale & Restock
            </DialogTitle>
            <DialogDescription className="text-xs">
              Cancelling {cancelSale?.invoiceNo} marks it cancelled and restores sold stock back into warehouse inventory.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label className="text-xs font-bold">Cancellation Reason</Label>
            <Input
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g. Duplicate ring-up / Customer changed mind"
              className="h-10 text-xs"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelSale(null)}>Keep Sale</Button>
            <Button variant="destructive" disabled={cancelMutation.isPending} onClick={() => cancelMutation.mutate()}>
              Confirm Cancel & Restock
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* SHIFT RECONCILIATION DETAIL DIALOG */}
      <Dialog open={!!selectedShift} onOpenChange={(o) => !o && setSelectedShift(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Shift Reconciliation Detail</DialogTitle>
            <DialogDescription className="text-xs">
              {selectedShift?.storeName} • {selectedShift?.registerName} ({selectedShift?.cashierName})
            </DialogDescription>
          </DialogHeader>
          {selectedShift && (
            <div className="space-y-2 text-xs rounded-xl border p-4">
              <div className="flex justify-between"><span className="text-muted-foreground">Opening Float</span><span className="font-mono">{formatSystemAmount(selectedShift.openingFloat)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Cash Sales</span><span className="font-mono text-emerald-600">+{formatSystemAmount(selectedShift.cashSales)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Card Sales</span><span className="font-mono">{formatSystemAmount(selectedShift.cardSales)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">UPI / Digital</span><span className="font-mono">{formatSystemAmount(selectedShift.upiSales)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Cash In / Out</span><span className="font-mono">+{formatSystemAmount(selectedShift.cashIn)} / -{formatSystemAmount(selectedShift.cashOut)}</span></div>
              <div className="flex justify-between border-t pt-2 font-bold"><span>Expected Cash</span><span className="font-mono">{formatSystemAmount(selectedShift.expectedCash)}</span></div>
              <div className="flex justify-between"><span>Actual Counted</span><span className="font-mono">{selectedShift.actualCash !== null ? formatSystemAmount(selectedShift.actualCash) : "Still Open"}</span></div>
              <div className="flex justify-between font-bold">
                <span>Variance</span>
                <span className={`font-mono ${(selectedShift.variance || 0) < 0 ? "text-destructive" : "text-emerald-600"}`}>
                  {selectedShift.variance !== null ? formatSystemAmount(selectedShift.variance) : "—"}
                </span>
              </div>
              {selectedShift.notes && <div className="pt-2 border-t text-muted-foreground">Notes: {selectedShift.notes}</div>}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
