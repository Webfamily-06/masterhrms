'use client';
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useState, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { api } from "@/lib/api";
import { usePermissions } from "@/lib/permissions";
import { formatSystemAmount } from "@/lib/currency";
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
  AlertTriangle,
  Boxes,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  History,
  Package,
  Plus,
  Printer,
  Search,
  ShoppingBag,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";

const TAB_MAP: Record<string, string> = {
  "on-hand": "on-hand",
  "low-stock": "low-stock",
  batches: "batches",
  "stock-takes": "stock-takes",
  history: "history",
};

export default function ManageStockPage() {
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();

  const initialTab = TAB_MAP[searchParams?.get("tab") || ""] || "on-hand";
  const [activeTab, setActiveTab] = useState(initialTab);
  const [search, setSearch] = useState("");
  const [batchStatusFilter, setBatchStatusFilter] = useState("all");
  const [stockTakeStatusFilter, setStockTakeStatusFilter] = useState("all");

  // Inline Set / Add Stock Modal
  const [editStockProduct, setEditStockProduct] = useState<any>(null);
  const [stockMode, setStockMode] = useState<"add" | "set">("add");
  const [stockQty, setStockQty] = useState("10");
  const [stockNotes, setStockNotes] = useState("");

  // New Batch Modal
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchForm, setBatchForm] = useState({
    productId: "",
    batchNumber: "",
    expiresAt: "",
    quantity: "10",
    purchaseCost: "0",
    sellingPrice: "0",
  });

  // Active Stock Take Modal
  const [activeStockTake, setActiveStockTake] = useState<any>(null);
  const [countedEdits, setCountedEdits] = useState<Record<string, number>>({});

  const canEditStock = hasPermission("inventory.stock.edit") || hasPermission("inventory.products.edit");
  const canViewCosts = hasPermission("inventory.costs.view");
  const canManageBatches = hasPermission("inventory.batches.create");
  const canManageStockTakes = hasPermission("inventory.stock_takes.create");
  const canApproveStockTakes = hasPermission("inventory.stock_takes.approve");

  // 1. Products & On-Hand Stock
  const { data: products = [], isLoading: productsLoading } = useQuery<any[]>({
    queryKey: ["manage-stock-products"],
    queryFn: async () => {
      const res: any = await api.get("/products?limit=250");
      return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : res?.products || [];
    },
  });

  // 2. Batches & Counts
  const { data: batchCounts } = useQuery<any>({
    queryKey: ["batches-counts"],
    queryFn: async () => {
      try {
        return await api.get("/batches/counts");
      } catch {
        return { total: 0, live: 0, expiringSoon: 0, expired: 0, noExpiry: 0, expiringSoonWindowDays: 30 };
      }
    },
    enabled: activeTab === "batches",
  });

  const { data: batches = [], isLoading: batchesLoading } = useQuery<any[]>({
    queryKey: ["batches-list", batchStatusFilter, search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (batchStatusFilter !== "all") params.set("status", batchStatusFilter);
      if (search.trim()) params.set("search", search.trim());
      const res: any = await api.get(`/batches?${params.toString()}`);
      return Array.isArray(res) ? res : [];
    },
    enabled: activeTab === "batches",
  });

  // 3. Stock Takes & Counts
  const { data: stockTakeCounts } = useQuery<any>({
    queryKey: ["stock-takes-counts"],
    queryFn: async () => {
      try {
        return await api.get("/stock-takes/status-counts");
      } catch {
        return { total: 0, counting: 0, inReview: 0, posted: 0 };
      }
    },
    enabled: activeTab === "stock-takes",
  });

  const { data: stockTakes = [], isLoading: stockTakesLoading } = useQuery<any[]>({
    queryKey: ["stock-takes-list", stockTakeStatusFilter],
    queryFn: async () => {
      const qs = stockTakeStatusFilter !== "all" ? `?status=${stockTakeStatusFilter}` : "";
      const res: any = await api.get(`/stock-takes${qs}`);
      return Array.isArray(res) ? res : [];
    },
    enabled: activeTab === "stock-takes",
  });

  // 4. Stock Movement History Ledger
  const { data: stockHistory = [], isLoading: historyLoading } = useQuery<any[]>({
    queryKey: ["products-stock-history"],
    queryFn: async () => {
      const res: any = await api.get("/products/stock-history?limit=150");
      return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
    },
    enabled: activeTab === "history",
  });

  // Mutations
  const setStockMutation = useMutation({
    mutationFn: async () =>
      api.post("/products/stock/set", {
        productId: editStockProduct.id,
        quantity: Number(stockQty),
        mode: stockMode,
        notes: stockNotes || `Inline stock ${stockMode}`,
      }),
    onSuccess: () => {
      toast.success("Stock level updated.");
      setEditStockProduct(null);
      setStockNotes("");
      qc.invalidateQueries({ queryKey: ["manage-stock-products"] });
      qc.invalidateQueries({ queryKey: ["products-stock-history"] });
    },
    onError: (e: any) => toast.error(e?.message || "Stock update failed"),
  });

  const createBatchMutation = useMutation({
    mutationFn: async () =>
      api.post("/batches", {
        productId: batchForm.productId,
        batchNumber: batchForm.batchNumber,
        expiresAt: batchForm.expiresAt || undefined,
        quantity: Number(batchForm.quantity || 0),
        purchaseCost: Number(batchForm.purchaseCost || 0),
        sellingPrice: Number(batchForm.sellingPrice || 0),
      }),
    onSuccess: () => {
      toast.success("Product batch created.");
      setBatchModalOpen(false);
      setBatchForm({ productId: "", batchNumber: "", expiresAt: "", quantity: "10", purchaseCost: "0", sellingPrice: "0" });
      qc.invalidateQueries({ queryKey: ["batches-list"] });
      qc.invalidateQueries({ queryKey: ["batches-counts"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to create batch"),
  });

  const startStockTakeMutation = useMutation({
    mutationFn: async () => api.post<any>("/stock-takes", { notes: `Cycle count started ${new Date().toLocaleDateString()}` }),
    onSuccess: (created) => {
      toast.success(`Stock take ${created?.referenceNo || ""} started.`);
      qc.invalidateQueries({ queryKey: ["stock-takes-list"] });
      qc.invalidateQueries({ queryKey: ["stock-takes-counts"] });
      if (created?.lines) {
        const init: Record<string, number> = {};
        created.lines.forEach((l: any) => {
          init[l.id] = Number(l.countedQty);
        });
        setCountedEdits(init);
        setActiveStockTake(created);
      }
    },
    onError: (e: any) => toast.error(e?.message || "Failed to start stock take"),
  });

  const saveCountsMutation = useMutation({
    mutationFn: async () => {
      const lines = Object.entries(countedEdits).map(([id, countedQty]) => ({ id, countedQty }));
      return api.put<any>(`/stock-takes/${activeStockTake.id}/counts`, { lines });
    },
    onSuccess: (updated) => {
      toast.success("Physical counts saved.");
      setActiveStockTake(updated);
      qc.invalidateQueries({ queryKey: ["stock-takes-list"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to save counts"),
  });

  const submitReviewMutation = useMutation({
    mutationFn: async (id: string) => api.post(`/stock-takes/${id}/submit-review`, {}),
    onSuccess: () => {
      toast.success("Submitted for manager review.");
      setActiveStockTake(null);
      qc.invalidateQueries({ queryKey: ["stock-takes-list"] });
      qc.invalidateQueries({ queryKey: ["stock-takes-counts"] });
    },
    onError: (e: any) => toast.error(e?.message || "Submit review failed"),
  });

  const postStockTakeMutation = useMutation({
    mutationFn: async (id: string) => api.post(`/stock-takes/${id}/post`, {}),
    onSuccess: () => {
      toast.success("Stock take variances posted to live inventory!");
      setActiveStockTake(null);
      qc.invalidateQueries({ queryKey: ["stock-takes-list"] });
      qc.invalidateQueries({ queryKey: ["stock-takes-counts"] });
      qc.invalidateQueries({ queryKey: ["manage-stock-products"] });
      qc.invalidateQueries({ queryKey: ["products-stock-history"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to post stock take"),
  });

  const getProductQty = (p: any) => {
    if (Array.isArray(p.warehouseStocks)) {
      return p.warehouseStocks.reduce((s: number, st: any) => s + Number(st.quantity || 0), 0);
    }
    if (Array.isArray(p.stocks)) {
      return p.stocks.reduce((s: number, st: any) => s + Number(st.quantity || 0), 0);
    }
    return Number(p.quantity ?? p.stock ?? 0);
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(
      (p) =>
        !q ||
        String(p.name || "").toLowerCase().includes(q) ||
        String(p.sku || "").toLowerCase().includes(q) ||
        String(p.barcode || "").toLowerCase().includes(q)
    );
  }, [products, search]);

  const lowStockProducts = useMemo(
    () =>
      filteredProducts.filter((p) => {
        const qty = getProductQty(p);
        return qty <= Number(p.lowStockThreshold || 5);
      }),
    [filteredProducts]
  );

  const totalUnits = products.reduce((acc, p) => acc + getProductQty(p), 0);
  const outCount = products.filter((p) => getProductQty(p) <= 0).length;
  const lowCount = products.filter((p) => {
    const q = getProductQty(p);
    return q > 0 && q <= Number(p.lowStockThreshold || 5);
  }).length;

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <BreadcrumbNav className="mb-1" />

      <PageHeader
        title="Stock Command Center"
        description="On-hand inventory, low-stock reorder triage, FEFO expiry batches, physical shelf counts, and movement ledger."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="outline" size="sm" onClick={() => window.print()} className="h-9 gap-1.5 text-xs font-bold">
              <Printer className="size-4" /> Print
            </Button>
            {canEditStock && (
              <Link href="/adjustments">
                <Button size="sm" className="h-9 gap-1.5 bg-primary text-primary-foreground text-xs font-bold">
                  <SlidersHorizontal className="size-4" /> Stock Adjustments
                </Button>
              </Link>
            )}
          </div>
        }
      />

      {/* Top KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4 border flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase text-muted-foreground">Tracked SKUs</p>
            <p className="text-2xl font-black font-mono mt-1">{products.length}</p>
          </div>
          <Package className="size-6 text-primary" />
        </Card>
        <Card className="p-4 border flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase text-muted-foreground">Total Units On Hand</p>
            <p className="text-2xl font-black font-mono text-emerald-600 mt-1">{totalUnits.toLocaleString()}</p>
          </div>
          <Boxes className="size-6 text-emerald-600" />
        </Card>
        <Card className="p-4 border flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase text-muted-foreground">Low Stock</p>
            <p className="text-2xl font-black font-mono text-amber-600 mt-1">{lowCount}</p>
          </div>
          <AlertTriangle className="size-6 text-amber-600" />
        </Card>
        <Card className="p-4 border flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase text-muted-foreground">Out of Stock</p>
            <p className="text-2xl font-black font-mono text-destructive mt-1">{outCount}</p>
          </div>
          <AlertTriangle className="size-6 text-destructive" />
        </Card>
      </div>

      {/* 5-Tab Stock Hub */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="h-auto flex-wrap p-1 gap-1">
          <TabsTrigger value="on-hand" className="gap-1.5 text-xs font-bold h-9">
            <Boxes className="size-3.5" /> On-Hand Stock
          </TabsTrigger>
          <TabsTrigger value="low-stock" className="gap-1.5 text-xs font-bold h-9">
            <AlertTriangle className="size-3.5" /> Low & Out of Stock ({lowCount + outCount})
          </TabsTrigger>
          <TabsTrigger value="batches" className="gap-1.5 text-xs font-bold h-9">
            <CalendarClock className="size-3.5" /> Batches & Expiry
          </TabsTrigger>
          <TabsTrigger value="stock-takes" className="gap-1.5 text-xs font-bold h-9">
            <ClipboardCheck className="size-3.5" /> Stock Takes
          </TabsTrigger>
          <TabsTrigger value="history" className="gap-1.5 text-xs font-bold h-9">
            <History className="size-3.5" /> Movement Ledger
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: ON-HAND INVENTORY */}
        <TabsContent value="on-hand" className="mt-4">
          <Card className="border overflow-hidden">
            <div className="p-4 border-b flex items-center justify-between gap-3 flex-wrap">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="size-4 absolute left-3 top-3 text-muted-foreground" />
                <Input
                  placeholder="Search product name, SKU, barcode..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-10 text-xs"
                />
              </div>
              {!canEditStock && <Badge variant="secondary" className="text-[11px]">Read-Only Access</Badge>}
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Product</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead className="text-right">On Hand</TableHead>
                    <TableHead className="text-right">Reorder Level</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                    {canEditStock && <TableHead className="text-right">Quick Adjust</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {productsLoading ? (
                    <TableRow><TableCell colSpan={7} className="h-28 text-center text-muted-foreground">Loading stock...</TableCell></TableRow>
                  ) : filteredProducts.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="h-28 text-center"><EmptyState compact title="No products found." description="" /></TableCell></TableRow>
                  ) : (
                    filteredProducts.map((p) => {
                      const qty = getProductQty(p);
                      const threshold = Number(p.lowStockThreshold || 5);
                      return (
                        <TableRow key={p.id}>
                          <TableCell className="font-semibold text-xs">{p.name}</TableCell>
                          <TableCell className="font-mono text-xs">{p.sku}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{p.categoryName || p.category?.name || "General"}</TableCell>
                          <TableCell className="text-right font-mono font-bold">{qty}</TableCell>
                          <TableCell className="text-right font-mono text-xs text-muted-foreground">{threshold}</TableCell>
                          <TableCell className="text-center">
                            {qty <= 0 ? (
                              <Badge variant="destructive" className="text-[10px]">Out of Stock</Badge>
                            ) : qty <= threshold ? (
                              <Badge variant="outline" className="text-amber-600 border-amber-400 text-[10px]">Low Stock</Badge>
                            ) : (
                              <Badge variant="default" className="text-[10px]">In Stock</Badge>
                            )}
                          </TableCell>
                          {canEditStock && (
                            <TableCell className="text-right">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 text-xs font-semibold"
                                onClick={() => {
                                  setEditStockProduct(p);
                                  setStockMode("add");
                                  setStockQty("10");
                                }}
                              >
                                Add / Set Qty
                              </Button>
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </TabsContent>

        {/* TAB 2: LOW & OUT OF STOCK */}
        <TabsContent value="low-stock" className="mt-4">
          <Card className="border overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Product</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead className="text-right">Current Qty</TableHead>
                    <TableHead className="text-right">Alert Level</TableHead>
                    <TableHead className="text-center">Urgency</TableHead>
                    <TableHead className="text-right">Replenishment</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lowStockProducts.length === 0 ? (
                    <TableRow><TableCell colSpan={6} className="h-28 text-center"><EmptyState compact title="All inventory levels are healthy!" description="" /></TableCell></TableRow>
                  ) : (
                    lowStockProducts.map((p) => {
                      const qty = getProductQty(p);
                      return (
                        <TableRow key={p.id}>
                          <TableCell className="font-semibold text-xs">{p.name}</TableCell>
                          <TableCell className="font-mono text-xs">{p.sku}</TableCell>
                          <TableCell className="text-right font-mono font-bold text-destructive">{qty}</TableCell>
                          <TableCell className="text-right font-mono text-xs">{p.lowStockThreshold || 5}</TableCell>
                          <TableCell className="text-center">
                            <Badge variant={qty <= 0 ? "destructive" : "secondary"} className="text-[10px]">
                              {qty <= 0 ? "Out of Stock" : "Reorder Soon"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {canEditStock && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 text-xs"
                                  onClick={() => {
                                    setEditStockProduct(p);
                                    setStockMode("add");
                                    setStockQty("25");
                                  }}
                                >
                                  Quick Add
                                </Button>
                              )}
                              <Link href={`/purchase-orders?reorderProductId=${encodeURIComponent(p.id)}`}>
                                <Button size="sm" className="h-8 text-xs font-bold gap-1">
                                  <ShoppingBag className="size-3.5" /> Order this product
                                </Button>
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
        </TabsContent>

        {/* TAB 3: BATCHES & EXPIRY (FEFO) */}
        <TabsContent value="batches" className="mt-4 space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card className="p-3.5 border">
              <div className="text-[11px] font-bold uppercase text-muted-foreground">Active Batches</div>
              <div className="text-xl font-black font-mono mt-1">{batchCounts?.live ?? 0}</div>
            </Card>
            <Card className="p-3.5 border">
              <div className="text-[11px] font-bold uppercase text-muted-foreground">
                Expiring (&le;{batchCounts?.expiringSoonWindowDays || 30}d)
              </div>
              <div className="text-xl font-black font-mono text-amber-600 mt-1">{batchCounts?.expiringSoon ?? 0}</div>
            </Card>
            <Card className="p-3.5 border">
              <div className="text-[11px] font-bold uppercase text-muted-foreground">Expired Batches</div>
              <div className="text-xl font-black font-mono text-destructive mt-1">{batchCounts?.expired ?? 0}</div>
            </Card>
            <Card className="p-3.5 border">
              <div className="text-[11px] font-bold uppercase text-muted-foreground">No Expiry</div>
              <div className="text-xl font-black font-mono mt-1">{batchCounts?.noExpiry ?? 0}</div>
            </Card>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Select value={batchStatusFilter} onValueChange={setBatchStatusFilter}>
                <SelectTrigger className="w-44 h-10 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">All Batches</SelectItem>
                  <SelectItem value="live" className="text-xs">Live / Fresh</SelectItem>
                  <SelectItem value="expiring_soon" className="text-xs">Expiring Soon</SelectItem>
                  <SelectItem value="expired" className="text-xs">Expired</SelectItem>
                  <SelectItem value="no_expiry" className="text-xs">No Expiry</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {canManageBatches && (
              <Button size="sm" className="h-10 gap-1.5 font-bold text-xs" onClick={() => setBatchModalOpen(true)}>
                <Plus className="size-4" /> Add Batch
              </Button>
            )}
          </div>

          <Card className="border overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Batch #</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Warehouse</TableHead>
                    <TableHead>Expiry Date</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    {canViewCosts && <TableHead className="text-right">Unit Cost</TableHead>}
                    <TableHead className="text-right">Selling Price</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {batchesLoading ? (
                    <TableRow><TableCell colSpan={8} className="h-28 text-center text-muted-foreground">Loading batches...</TableCell></TableRow>
                  ) : batches.length === 0 ? (
                    <TableRow><TableCell colSpan={8} className="h-28 text-center"><EmptyState compact title="No product batches tracked yet." description="Create batches to activate FEFO checkout deduction and expiry alerts." /></TableCell></TableRow>
                  ) : (
                    batches.map((b) => (
                      <TableRow key={b.id}>
                        <TableCell className="font-mono font-bold text-xs text-primary">{b.batchNumber}</TableCell>
                        <TableCell>
                          <div className="font-semibold text-xs">{b.productName}</div>
                          <div className="text-[11px] text-muted-foreground font-mono">{b.sku}</div>
                        </TableCell>
                        <TableCell className="text-xs">{b.warehouseName}</TableCell>
                        <TableCell className="text-xs font-mono">
                          {b.expiresAt ? new Date(b.expiresAt).toLocaleDateString() : "No Expiry"}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold">{b.quantity}</TableCell>
                        {canViewCosts && (
                          <TableCell className="text-right font-mono text-xs">
                            {b.purchaseCost !== undefined ? formatSystemAmount(Number(b.purchaseCost)) : "—"}
                          </TableCell>
                        )}
                        <TableCell className="text-right font-mono text-xs font-semibold">
                          {formatSystemAmount(Number(b.sellingPrice || 0))}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant={
                              b.computedStatus === "expired"
                                ? "destructive"
                                : b.computedStatus === "expiring_soon"
                                ? "secondary"
                                : "default"
                            }
                            className="uppercase text-[10px]"
                          >
                            {String(b.computedStatus || b.status).replace("_", " ")}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </TabsContent>

        {/* TAB 4: STOCK RECONCILIATION / STOCK TAKES */}
        <TabsContent value="stock-takes" className="mt-4 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-xs">
              <Badge variant="outline">Counting: {stockTakeCounts?.counting ?? 0}</Badge>
              <Badge variant="outline">In Review: {stockTakeCounts?.inReview ?? 0}</Badge>
              <Badge variant="outline">Posted: {stockTakeCounts?.posted ?? 0}</Badge>
              <Select value={stockTakeStatusFilter} onValueChange={setStockTakeStatusFilter}>
                <SelectTrigger className="w-40 h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">All Counts</SelectItem>
                  <SelectItem value="counting" className="text-xs">Counting</SelectItem>
                  <SelectItem value="in_review" className="text-xs">In Review</SelectItem>
                  <SelectItem value="posted" className="text-xs">Posted</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {canManageStockTakes && (
              <Button
                size="sm"
                className="h-10 gap-1.5 font-bold text-xs"
                disabled={startStockTakeMutation.isPending}
                onClick={() => startStockTakeMutation.mutate()}
              >
                <Plus className="size-4" /> Start Physical Stock Take
              </Button>
            )}
          </div>

          <Card className="border overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Reference #</TableHead>
                    <TableHead>Warehouse</TableHead>
                    <TableHead className="text-center">Lines</TableHead>
                    <TableHead className="text-center">Variances</TableHead>
                    <TableHead className="text-right">Net Diff</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stockTakesLoading ? (
                    <TableRow><TableCell colSpan={7} className="h-28 text-center text-muted-foreground">Loading stock takes...</TableCell></TableRow>
                  ) : stockTakes.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="h-28 text-center"><EmptyState compact title="No physical stock counts yet." description="Start a stock take to count shelves and post net variances." /></TableCell></TableRow>
                  ) : (
                    stockTakes.map((st) => (
                      <TableRow key={st.id}>
                        <TableCell className="font-mono font-bold text-xs text-primary">{st.referenceNo}</TableCell>
                        <TableCell className="text-xs">{st.warehouseName}</TableCell>
                        <TableCell className="text-center font-mono text-xs">{st.totalLines}</TableCell>
                        <TableCell className="text-center font-mono text-xs">{st.varianceLines}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-xs">
                          <span className={st.netVariance < 0 ? "text-destructive" : st.netVariance > 0 ? "text-emerald-600" : ""}>
                            {st.netVariance > 0 ? `+${st.netVariance}` : st.netVariance}
                          </span>
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant={st.status === "posted" ? "default" : "secondary"} className="uppercase text-[10px]">
                            {String(st.status).replace("_", " ")}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs font-semibold"
                            onClick={() => {
                              const init: Record<string, number> = {};
                              (st.lines || []).forEach((l: any) => {
                                init[l.id] = Number(l.countedQty);
                              });
                              setCountedEdits(init);
                              setActiveStockTake(st);
                            }}
                          >
                            {st.status === "posted" ? "Inspect" : "Count / Post"}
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

        {/* TAB 5: STOCK MOVEMENT LEDGER */}
        <TabsContent value="history" className="mt-4">
          <Card className="border overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Date & Time</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Warehouse</TableHead>
                    <TableHead>Movement Type</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">After Balance</TableHead>
                    <TableHead>Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {historyLoading ? (
                    <TableRow><TableCell colSpan={7} className="h-28 text-center text-muted-foreground">Loading ledger...</TableCell></TableRow>
                  ) : stockHistory.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="h-28 text-center"><EmptyState compact title="No stock movements logged yet." description="" /></TableCell></TableRow>
                  ) : (
                    stockHistory.map((m) => (
                      <TableRow key={m.id} className="text-xs">
                        <TableCell className="font-mono text-[11px] text-muted-foreground">
                          {new Date(m.createdAt).toLocaleString()}
                        </TableCell>
                        <TableCell className="font-semibold">{m.productName || m.product?.name || "Product"}</TableCell>
                        <TableCell>{m.warehouseName || m.warehouse?.name || "Warehouse"}</TableCell>
                        <TableCell><Badge variant="outline" className="font-mono text-[10px]">{m.movementType}</Badge></TableCell>
                        <TableCell className="text-right font-mono font-bold">{Number(m.quantity || 0)}</TableCell>
                        <TableCell className="text-right font-mono">{m.afterQuantity ?? "—"}</TableCell>
                        <TableCell className="text-muted-foreground max-w-xs truncate">{m.notes || "—"}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      {/* INLINE ADD / SET STOCK MODAL */}
      <Dialog open={!!editStockProduct} onOpenChange={(o) => !o && setEditStockProduct(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Update Stock — {editStockProduct?.name}</DialogTitle>
            <DialogDescription className="text-xs">Current on-hand: {editStockProduct ? getProductQty(editStockProduct) : 0}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-2">
              <Button variant={stockMode === "add" ? "default" : "outline"} size="sm" onClick={() => setStockMode("add")}>
                Add Units (+)
              </Button>
              <Button variant={stockMode === "set" ? "default" : "outline"} size="sm" onClick={() => setStockMode("set")}>
                Set Exact Qty (=)
              </Button>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Quantity</Label>
              <Input type="number" min="0" step="any" value={stockQty} onChange={(e) => setStockQty(e.target.value)} className="h-11 font-mono font-bold" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Reason / Note</Label>
              <Input value={stockNotes} onChange={(e) => setStockNotes(e.target.value)} placeholder="e.g. Received shelf restock" className="h-10 text-xs" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditStockProduct(null)}>Cancel</Button>
            <Button disabled={setStockMutation.isPending} onClick={() => setStockMutation.mutate()}>Save Stock</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CREATE BATCH MODAL */}
      <Dialog open={batchModalOpen} onOpenChange={setBatchModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Product Batch (FEFO)</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Product *</Label>
              <Select value={batchForm.productId} onValueChange={(v) => setBatchForm({ ...batchForm, productId: v })}>
                <SelectTrigger className="h-10 text-xs"><SelectValue placeholder="Choose product" /></SelectTrigger>
                <SelectContent>
                  {products.map((p) => (
                    <SelectItem key={p.id} value={p.id} className="text-xs">{p.name} ({p.sku})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Batch / Lot Number *</Label>
                <Input value={batchForm.batchNumber} onChange={(e) => setBatchForm({ ...batchForm, batchNumber: e.target.value })} placeholder="LOT-2026-01" className="h-10 font-mono" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Expiry Date</Label>
                <DatePickerInput value={batchForm.expiresAt} onChange={(e) => setBatchForm({ ...batchForm, expiresAt: e.target.value })} className="h-10" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Quantity</Label>
                <Input type="number" min="0" value={batchForm.quantity} onChange={(e) => setBatchForm({ ...batchForm, quantity: e.target.value })} className="h-10 font-mono" />
              </div>
              {canViewCosts && (
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Unit Cost</Label>
                  <Input type="number" min="0" value={batchForm.purchaseCost} onChange={(e) => setBatchForm({ ...batchForm, purchaseCost: e.target.value })} className="h-10 font-mono" />
                </div>
              )}
              <div className="space-y-1">
                <Label className="text-xs font-bold">Sell Price</Label>
                <Input type="number" min="0" value={batchForm.sellingPrice} onChange={(e) => setBatchForm({ ...batchForm, sellingPrice: e.target.value })} className="h-10 font-mono" />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBatchModalOpen(false)}>Cancel</Button>
            <Button disabled={createBatchMutation.isPending || !batchForm.productId || !batchForm.batchNumber} onClick={() => createBatchMutation.mutate()}>
              Create Batch
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* STOCK TAKE COUNTING & POSTING MODAL */}
      <Dialog open={!!activeStockTake} onOpenChange={(o) => !o && setActiveStockTake(null)}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-mono">{activeStockTake?.referenceNo}</DialogTitle>
            <DialogDescription className="text-xs">
              Warehouse: {activeStockTake?.warehouseName || activeStockTake?.warehouse?.name} • Status:{" "}
              <strong className="uppercase">{activeStockTake?.status}</strong>
            </DialogDescription>
          </DialogHeader>
          {activeStockTake && (
            <div className="space-y-3">
              <div className="rounded-xl border overflow-hidden max-h-96 overflow-y-auto">
                <Table>
                  <TableHeader className="bg-muted/40 sticky top-0">
                    <TableRow>
                      <TableHead className="text-xs">Product</TableHead>
                      <TableHead className="text-right text-xs">System Qty</TableHead>
                      <TableHead className="text-right text-xs">Counted Qty</TableHead>
                      <TableHead className="text-right text-xs">Variance</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(activeStockTake.lines || []).map((line: any) => {
                      const counted = countedEdits[line.id] ?? Number(line.countedQty);
                      const diff = Math.round((counted - Number(line.systemQty)) * 1000) / 1000;
                      return (
                        <TableRow key={line.id}>
                          <TableCell className="text-xs">
                            <div className="font-semibold">{line.product?.name || line.productId}</div>
                            <div className="text-[10px] font-mono text-muted-foreground">{line.product?.sku}</div>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs">{Number(line.systemQty)}</TableCell>
                          <TableCell className="text-right">
                            <Input
                              type="number"
                              min="0"
                              step="any"
                              disabled={activeStockTake.status === "posted"}
                              value={counted}
                              onChange={(e) =>
                                setCountedEdits((prev) => ({ ...prev, [line.id]: Number(e.target.value) || 0 }))
                              }
                              className="h-8 w-24 ml-auto text-right font-mono text-xs"
                            />
                          </TableCell>
                          <TableCell className={`text-right font-mono font-bold text-xs ${diff < 0 ? "text-destructive" : diff > 0 ? "text-emerald-600" : "text-muted-foreground"}`}>
                            {diff > 0 ? `+${diff}` : diff}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              {activeStockTake.status !== "posted" && (
                <DialogFooter className="gap-2 flex-wrap">
                  <Button variant="outline" disabled={saveCountsMutation.isPending} onClick={() => saveCountsMutation.mutate()}>
                    Save Counts
                  </Button>
                  {activeStockTake.status === "counting" && (
                    <Button variant="secondary" disabled={submitReviewMutation.isPending} onClick={() => submitReviewMutation.mutate(activeStockTake.id)}>
                      Submit for Review
                    </Button>
                  )}
                  {canApproveStockTakes && (
                    <Button className="gap-1.5 font-bold" disabled={postStockTakeMutation.isPending} onClick={() => postStockTakeMutation.mutate(activeStockTake.id)}>
                      <CheckCircle2 className="size-4" /> Approve & Post Variances
                    </Button>
                  )}
                </DialogFooter>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
