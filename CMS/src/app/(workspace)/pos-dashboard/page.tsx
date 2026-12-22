'use client';

import { useState, lazy, Suspense, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePermissions } from "@/lib/permissions";
import { AccessDenied } from "@/components/access-denied";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowUpRight,
  Download,
  Loader2,
  Package,
  Plus,
  ShoppingCart,
  Store,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  X,
} from "lucide-react";

const Chart = lazy(() => import("react-apexcharts"));

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const TIME_SLOTS = ["00h", "03h", "06h", "09h", "12h", "15h", "18h", "21h"];

export default function PosDashboardPage() {
  const { canAccessModule, hasPermission, loading } = usePermissions();
  const qc = useQueryClient();
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [restockProduct, setRestockProduct] = useState<any>(null);
  const [restockQty, setRestockQty] = useState("25");

  const { data: posMetrics, isLoading } = useQuery({
    queryKey: ["pos-dashboard-metrics-v2"],
    queryFn: async () => {
      const res: any = await api.get("/dashboard/pos");
      return res?.data ? res.data : res;
    },
    refetchInterval: 30000,
  });

  const restockMutation = useMutation({
    mutationFn: async () => {
      return api.post("/products/stock/set", {
        productId: restockProduct.id,
        quantity: Number(restockQty),
        mode: "add",
        notes: "Quick restock from POS Executive Dashboard",
      });
    },
    onSuccess: () => {
      toast.success(`Added ${restockQty} units to ${restockProduct.name}`);
      setRestockProduct(null);
      qc.invalidateQueries({ queryKey: ["pos-dashboard-metrics-v2"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to add stock"),
  });

  const kpis = posMetrics?.executiveKpis || {
    totalSales: 0,
    totalSalesReturn: 0,
    totalPurchase: 0,
    totalPurchaseReturn: 0,
    incomeLessSpending: 0,
    outstandingOnSales: 0,
    totalExpenses: 0,
    totalPaymentReturns: 0,
  };
  const overallCounts = posMetrics?.overallCounts || {
    suppliers: 0,
    customers: 0,
    orders: 0,
    newCustomers: 0,
    returningCustomers: 0,
  };
  const stockBanner = posMetrics?.stockAlertBanner || {
    outOfStockCount: 0,
    lowStockCount: 0,
    featuredOutOfStock: null,
    lowStockItems: [],
  };
  const topProducts: any[] = posMetrics?.topProducts || [];
  const recentSales: any[] = posMetrics?.recentTransactions || [];
  const recentPurchases: any[] = posMetrics?.recentTabs?.purchases || [];
  const recentQuotations: any[] = posMetrics?.recentTabs?.quotations || [];
  const recentExpenses: any[] = posMetrics?.recentTabs?.expenses || [];
  const heatmap: number[][] = posMetrics?.orderHeatmap || Array.from({ length: 7 }, () => new Array(8).fill(0));
  const maxHeat = Math.max(1, ...heatmap.flat());

  const salesPurchaseChartOptions = useMemo<any>(() => {
    const salesArr = posMetrics?.monthlySeries?.sales || new Array(12).fill(0);
    const purchArr = posMetrics?.monthlySeries?.purchases || new Array(12).fill(0);
    return {
      chart: { type: "bar", height: 260, toolbar: { show: false }, fontFamily: "inherit" },
      series: [
        { name: "Sales", data: salesArr },
        { name: "Purchases", data: purchArr },
      ],
      xaxis: {
        categories: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
        labels: { style: { fontSize: "11px" } },
      },
      yaxis: {
        labels: {
          style: { fontSize: "11px" },
          formatter: (v: number) => (v >= 1000 ? `${Math.round(v / 1000)}K` : String(v)),
        },
      },
      plotOptions: { bar: { columnWidth: "52%", borderRadius: 3 } },
      colors: ["#059669", "#2563EB"],
      dataLabels: { enabled: false },
      legend: { position: "top", horizontalAlign: "right" },
    };
  }, [posMetrics?.monthlySeries]);

  const customerDonutOptions = useMemo<any>(() => ({
    chart: { type: "donut", height: 220, toolbar: { show: false }, fontFamily: "inherit" },
    labels: ["New Customers", "Returning Customers"],
    colors: ["#2563EB", "#059669"],
    dataLabels: { enabled: false },
    legend: { position: "bottom" },
  }), []);

  function exportCsv() {
    const rows = [
      ["KPI", "Amount"],
      ["Total Sales", kpis.totalSales],
      ["Sales Returns", kpis.totalSalesReturn],
      ["Total Purchase", kpis.totalPurchase],
      ["Purchase Returns", kpis.totalPurchaseReturn],
      ["Income Less Spending", kpis.incomeLessSpending],
      ["Outstanding on Sales", kpis.outstandingOnSales],
      ["Total Expenses", kpis.totalExpenses],
      ["Payment Returns", kpis.totalPaymentReturns],
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `POS_Executive_Summary_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Exported POS summary CSV.");
  }

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
        <Loader2 className="size-8 animate-spin text-primary" />
        <p className="text-xs text-muted-foreground font-medium">Loading retail executive dashboard...</p>
      </div>
    );
  }

  if (!canAccessModule("pos") && !canAccessModule("sales")) {
    return <AccessDenied moduleName="POS Dashboard" requiredPermission="pos.sales.view" />;
  }

  const canAddStock = hasPermission("inventory.stock.edit") || hasPermission("inventory.products.edit");

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <BreadcrumbNav />

      <PageHeader
        title="POS & Retail Executive Dashboard"
        description="Live store sales, procurement, stock health, customer retention, and order cadence."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-10 gap-1.5 text-xs font-bold" onClick={exportCsv}>
              <Download className="size-4" /> Export CSV
            </Button>
            <Link href="/pos">
              <Button size="sm" className="h-10 gap-1.5 bg-primary text-primary-foreground font-bold">
                <Store className="size-4" /> Open POS Terminal
              </Button>
            </Link>
          </div>
        }
      />

      {/* Dismissible Out-of-Stock / Low-Stock Alert Banner */}
      {!bannerDismissed && (stockBanner.outOfStockCount > 0 || stockBanner.lowStockCount > 0) && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <AlertTriangle className="size-5 text-amber-600 shrink-0" />
            <div>
              <span className="font-bold text-foreground">
                Stock Attention Needed: {stockBanner.outOfStockCount} out of stock, {stockBanner.lowStockCount} low stock.
              </span>
              {stockBanner.featuredOutOfStock && (
                <span className="text-muted-foreground ml-1.5">
                  Featured: <strong>{stockBanner.featuredOutOfStock.name}</strong> ({stockBanner.featuredOutOfStock.stock} left)
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {canAddStock && stockBanner.featuredOutOfStock && (
              <Button
                size="sm"
                className="h-8 text-xs font-bold gap-1"
                onClick={() => {
                  setRestockProduct(stockBanner.featuredOutOfStock);
                  setRestockQty("25");
                }}
              >
                <Plus className="size-3.5" /> Add stock
              </Button>
            )}
            <Link href="/manage-stock?tab=low-stock">
              <Button variant="outline" size="sm" className="h-8 text-xs font-bold">
                View All Low Stock
              </Button>
            </Link>
            <Button aria-label="Close" variant="ghost" size="icon" className="h-8 w-8" onClick={() => setBannerDismissed(true)}>
              <X className="size-4" />
            </Button>
          </div>
        </div>
      )}

      {/* 8 Executive KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {[
          { label: "Total Sales", value: kpis.totalSales, icon: ShoppingCart, tone: "text-emerald-600" },
          { label: "Sales Returns", value: kpis.totalSalesReturn, icon: TrendingDown, tone: "text-amber-600" },
          { label: "Total Purchase", value: kpis.totalPurchase, icon: Package, tone: "text-blue-600" },
          { label: "Purchase Returns", value: kpis.totalPurchaseReturn, icon: TrendingUp, tone: "text-indigo-600" },
          { label: "Income Less Spending", value: kpis.incomeLessSpending, icon: Wallet, tone: kpis.incomeLessSpending >= 0 ? "text-emerald-600" : "text-destructive" },
          { label: "Outstanding on Sales", value: kpis.outstandingOnSales, icon: AlertTriangle, tone: "text-amber-600" },
          { label: "Total Expenses", value: kpis.totalExpenses, icon: TrendingDown, tone: "text-rose-600" },
          { label: "Payment Returns", value: kpis.totalPaymentReturns, icon: ArrowUpRight, tone: "text-muted-foreground" },
        ].map((card) => (
          <Card key={card.label} className="p-4 border flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{card.label}</p>
              <p className={`text-xl font-black font-mono tabular-nums mt-1 ${card.tone}`}>
                {isLoading ? "—" : formatSystemAmount(Number(card.value || 0))}
              </p>
            </div>
            <div className="size-10 rounded-xl bg-muted/50 border flex items-center justify-center shrink-0">
              <card.icon className={`size-5 ${card.tone}`} />
            </div>
          </Card>
        ))}
      </div>

      {/* Row 2: Sales vs Purchase Monthly Chart + Overall Counts & Customers Donut */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Card className="p-4 border xl:col-span-8">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-base font-bold">Sales & Purchases (Monthly)</h2>
              <p className="text-xs text-muted-foreground">Live ledger comparison across the current year</p>
            </div>
            <Badge variant="outline" className="text-xs font-mono">
              Today: {formatSystemAmount(posMetrics?.todaySales || 0)} ({posMetrics?.todayOrders || 0} orders)
            </Badge>
          </div>
          <Suspense fallback={<div className="h-[260px] flex items-center justify-center text-xs text-muted-foreground">Loading chart...</div>}>
            <Chart
              type="bar"
              height={260}
              options={salesPurchaseChartOptions}
              series={salesPurchaseChartOptions.series}
            />
          </Suspense>
        </Card>

        <Card className="p-4 border xl:col-span-4 flex flex-col justify-between space-y-3">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <Users className="size-4 text-primary" /> Store Overview & Customers
            </h2>
            <div className="grid grid-cols-3 gap-2 mt-3 text-center">
              <div className="rounded-xl border p-2.5 bg-muted/20">
                <div className="text-[10px] font-bold uppercase text-muted-foreground">Suppliers</div>
                <div className="text-lg font-black font-mono">{overallCounts.suppliers}</div>
              </div>
              <div className="rounded-xl border p-2.5 bg-muted/20">
                <div className="text-[10px] font-bold uppercase text-muted-foreground">Customers</div>
                <div className="text-lg font-black font-mono">{overallCounts.customers}</div>
              </div>
              <div className="rounded-xl border p-2.5 bg-muted/20">
                <div className="text-[10px] font-bold uppercase text-muted-foreground">Orders</div>
                <div className="text-lg font-black font-mono">{overallCounts.orders}</div>
              </div>
            </div>
          </div>

          <div className="pt-2">
            {overallCounts.newCustomers + overallCounts.returningCustomers > 0 ? (
              <Suspense fallback={<div className="h-[210px]" />}>
                <Chart
                  type="donut"
                  height={210}
                  options={customerDonutOptions}
                  series={[overallCounts.newCustomers, overallCounts.returningCustomers]}
                />
              </Suspense>
            ) : (
              <EmptyState compact title="No customer orders yet" description="New vs returning breakdown populates after first customer sale." />
            )}
          </div>
        </Card>
      </div>

      {/* Row 3: 7x8 Order Heatmap + Top Products */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Card className="p-4 border xl:col-span-7">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-base font-bold">Order Traffic Heatmap</h2>
              <p className="text-xs text-muted-foreground">Order density by day of week and 3-hour window</p>
            </div>
            <Badge variant="outline" className="text-[11px] font-mono">Peak: {maxHeat} orders</Badge>
          </div>
          <div className="overflow-x-auto">
            <div className="min-w-[440px] space-y-1.5">
              <div className="grid grid-cols-9 gap-1.5 text-[10px] font-mono text-muted-foreground text-center">
                <div />
                {TIME_SLOTS.map((slot) => (
                  <div key={slot}>{slot}</div>
                ))}
              </div>
              {DAY_LABELS.map((day, dIdx) => (
                <div key={day} className="grid grid-cols-9 gap-1.5 items-center">
                  <div className="text-[11px] font-semibold text-muted-foreground">{day}</div>
                  {TIME_SLOTS.map((slot, sIdx) => {
                    const count = heatmap[dIdx]?.[sIdx] || 0;
                    const ratio = count / maxHeat;
                    const bgClass =
                      count === 0
                        ? "bg-muted/40 text-muted-foreground"
                        : ratio > 0.7
                        ? "bg-emerald-600 text-white font-bold"
                        : ratio > 0.35
                        ? "bg-emerald-500/60 text-foreground font-semibold"
                        : "bg-emerald-500/20 text-foreground";
                    return (
                      <div
                        key={slot}
                        title={`${day} ${slot}: ${count} order(s)`}
                        className={`h-8 rounded-md flex items-center justify-center text-[11px] font-mono ${bgClass}`}
                      >
                        {count > 0 ? count : "·"}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="p-4 border xl:col-span-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold">Top Selling Products</h2>
            <Link href="/products">
              <Button variant="outline" size="sm" className="h-8 text-xs">View All</Button>
            </Link>
          </div>
          <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
            {topProducts.length === 0 ? (
              <EmptyState compact title="No products found" description="Add products in Inventory to track top sellers." />
            ) : (
              topProducts.slice(0, 8).map((prod) => (
                <div key={prod.id} className="flex items-center justify-between gap-2 p-2 rounded-xl border bg-muted/10">
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{prod.name}</div>
                    <div className="text-[11px] text-muted-foreground font-mono">
                      {prod.sku} • {prod.quantitySold > 0 ? `${prod.quantitySold} sold` : `${prod.stock} in stock`}
                    </div>
                  </div>
                  <div className="font-mono font-bold text-xs text-emerald-600 shrink-0">
                    {formatSystemAmount(Number(prod.amount || prod.price || 0))}
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Row 4: 5-Tab Recent Transactions */}
      <Card className="p-4 border">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold">Recent Transactions</h2>
          <Link href="/pos-orders">
            <Button variant="outline" size="sm" className="h-8 text-xs">Open Orders Ledger</Button>
          </Link>
        </div>

        <Tabs defaultValue="sales">
          <TabsList className="h-9 mb-3 flex-wrap">
            <TabsTrigger value="sales" className="text-xs">Sales ({recentSales.length})</TabsTrigger>
            <TabsTrigger value="purchases" className="text-xs">Purchases ({recentPurchases.length})</TabsTrigger>
            <TabsTrigger value="quotations" className="text-xs">Quotations ({recentQuotations.length})</TabsTrigger>
            <TabsTrigger value="expenses" className="text-xs">Expenses ({recentExpenses.length})</TabsTrigger>
            <TabsTrigger value="invoices" className="text-xs">Invoices</TabsTrigger>
          </TabsList>

          <TabsContent value="sales">
            <RecentTxTable
              rows={recentSales.map((s) => ({
                id: s.id,
                ref: s.invoiceNo,
                party: s.customerName,
                date: s.createdAt,
                total: s.total,
                status: s.paymentStatus,
                href: `/pos-orders?search=${encodeURIComponent(s.invoiceNo || "")}`,
              }))}
              emptyText="No recent sales recorded."
            />
          </TabsContent>

          <TabsContent value="purchases">
            <RecentTxTable
              rows={recentPurchases.map((p) => ({
                id: p.id,
                ref: p.reference,
                party: p.party,
                date: p.date,
                total: p.total,
                status: p.status,
                href: "/purchases",
              }))}
              emptyText="No recent purchases recorded."
            />
          </TabsContent>

          <TabsContent value="quotations">
            <RecentTxTable
              rows={recentQuotations.map((q) => ({
                id: q.id,
                ref: q.reference,
                party: q.party,
                date: q.date,
                total: q.total,
                status: q.status,
                href: "/sales-quotes",
              }))}
              emptyText="No recent quotations recorded."
            />
          </TabsContent>

          <TabsContent value="expenses">
            <RecentTxTable
              rows={recentExpenses.map((e) => ({
                id: e.id,
                ref: e.reference,
                party: e.party,
                date: e.date,
                total: e.total,
                status: e.status,
                href: "/income-expense",
              }))}
              emptyText="No recent expenses recorded."
            />
          </TabsContent>

          <TabsContent value="invoices">
            <RecentTxTable
              rows={recentSales
                .filter((s) => String(s.invoiceNo || "").startsWith("INV"))
                .map((s) => ({
                  id: s.id,
                  ref: s.invoiceNo,
                  party: s.customerName,
                  date: s.createdAt,
                  total: s.total,
                  status: s.paymentStatus,
                  href: "/invoices",
                }))}
              emptyText="No recent invoices found."
            />
          </TabsContent>
        </Tabs>
      </Card>

      {/* Inline Add Stock Quick Modal */}
      <Dialog open={!!restockProduct} onOpenChange={(o) => !o && setRestockProduct(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Quick Restock</DialogTitle>
            <DialogDescription className="text-xs">
              Add units directly to {restockProduct?.name} ({restockProduct?.sku})
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label className="text-xs font-bold">Quantity to Add</Label>
            <Input
              type="number"
              min="1"
              value={restockQty}
              onChange={(e) => setRestockQty(e.target.value)}
              className="h-11 font-mono font-bold text-base"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRestockProduct(null)}>Cancel</Button>
            <Button disabled={restockMutation.isPending} onClick={() => restockMutation.mutate()}>
              {restockMutation.isPending ? "Saving..." : "Add Stock"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RecentTxTable({
  rows,
  emptyText,
}: {
  rows: Array<{ id: string; ref: string; party: string; date: string; total: number; status: string; href: string }>;
  emptyText: string;
}) {
  if (rows.length === 0) {
    return <EmptyState compact title={emptyText} description="" />;
  }
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-xs">
        <thead className="bg-muted/40 text-muted-foreground">
          <tr>
            <th className="p-2.5 text-left font-semibold">Reference</th>
            <th className="p-2.5 text-left font-semibold">Party</th>
            <th className="p-2.5 text-left font-semibold">Date</th>
            <th className="p-2.5 text-right font-semibold">Total</th>
            <th className="p-2.5 text-center font-semibold">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t hover:bg-muted/20">
              <td className="p-2.5 font-mono font-bold">
                <Link href={r.href} className="text-primary hover:underline">
                  {r.ref}
                </Link>
              </td>
              <td className="p-2.5 font-medium">{r.party}</td>
              <td className="p-2.5 text-muted-foreground">{r.date ? new Date(r.date).toLocaleDateString() : "—"}</td>
              <td className="p-2.5 text-right font-mono font-bold">{formatSystemAmount(Number(r.total || 0))}</td>
              <td className="p-2.5 text-center">
                <Badge variant="outline" className="uppercase text-[10px]">{r.status || "recorded"}</Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
