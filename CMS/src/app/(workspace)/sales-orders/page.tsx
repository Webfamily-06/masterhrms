'use client';

import { useState, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CheckCircle2, Eye, Plus, Printer, Search, ShoppingCart, TrendingUp } from "lucide-react";

export default function SalesOrdersPage() {
  const searchParams = useSearchParams();
  const initialChannel = searchParams?.get("channel") === "online" ? "online" : searchParams?.get("channel") === "pos" ? "pos" : "all";
  const [channelTab, setChannelTab] = useState(initialChannel);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const { data: sales = [], isLoading } = useQuery<any[]>({
    queryKey: ["sales-orders-list", channelTab],
    queryFn: async () => {
      const qs = channelTab !== "all" ? `?channel=${channelTab}&limit=150` : "?limit=150";
      const res: any = await api.get(`/sales${qs}`);
      return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
    },
  });

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return sales.filter((s) => {
      const matchesSearch =
        !q ||
        String(s.invoiceNo || "").toLowerCase().includes(q) ||
        String(s.customerName || "").toLowerCase().includes(q);
      const matchesStatus = statusFilter === "all" || String(s.paymentStatus || "").toLowerCase() === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [sales, search, statusFilter]);

  const totalRevenue = useMemo(
    () => filtered.filter((s) => String(s.paymentStatus).toLowerCase() !== "cancelled").reduce((acc, s) => acc + Number(s.total || 0), 0),
    [filtered]
  );

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <BreadcrumbNav className="mb-1" />

      <PageHeader
        title="Sales Orders (All Channels)"
        description="Unified ledger across POS counter checkouts, online store orders, and direct invoices."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => window.print()} className="h-9 gap-1.5 text-xs">
              <Printer className="size-4" /> Print
            </Button>
            <Link href="/pos">
              <Button size="sm" className="h-9 gap-1.5 bg-primary text-primary-foreground text-xs font-bold">
                <Plus className="size-4" /> New POS Order
              </Button>
            </Link>
          </div>
        }
      />

      <Tabs value={channelTab} onValueChange={setChannelTab}>
        <TabsList className="h-10">
          <TabsTrigger value="all" className="text-xs font-bold">All Orders</TabsTrigger>
          <TabsTrigger value="pos" className="text-xs font-bold">POS Counter</TabsTrigger>
          <TabsTrigger value="online" className="text-xs font-bold">Online Orders</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-border">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase">Orders Shown</p>
              <h3 className="text-2xl font-bold font-mono mt-1">{filtered.length}</h3>
            </div>
            <ShoppingCart className="size-5 text-primary" />
          </CardContent>
        </Card>
        <Card className="border-border">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase">Gross Bookings</p>
              <h3 className="text-2xl font-bold font-mono text-emerald-600 mt-1">{formatSystemAmount(totalRevenue)}</h3>
            </div>
            <TrendingUp className="size-5 text-emerald-600" />
          </CardContent>
        </Card>
        <Card className="border-border">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase">Paid Orders</p>
              <h3 className="text-2xl font-bold font-mono mt-1">
                {filtered.filter((s) => String(s.paymentStatus || "").toLowerCase() === "paid").length}
              </h3>
            </div>
            <CheckCircle2 className="size-5 text-indigo-600" />
          </CardContent>
        </Card>
      </div>

      <Card className="border overflow-hidden">
        <div className="p-4 border-b flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="size-4 absolute left-3 top-3 text-muted-foreground" />
            <Input placeholder="Search order ID or customer..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 h-10 text-xs" />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40 h-10 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All Status</SelectItem>
              <SelectItem value="paid" className="text-xs">Paid</SelectItem>
              <SelectItem value="partial" className="text-xs">Partial</SelectItem>
              <SelectItem value="unpaid" className="text-xs">Unpaid</SelectItem>
              <SelectItem value="cancelled" className="text-xs">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Order #</TableHead>
                <TableHead>Channel</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Method</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-center">Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={8} className="h-28 text-center text-muted-foreground">Loading orders...</TableCell></TableRow>
              ) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="h-28 text-center"><EmptyState compact title="No orders found for this channel." description="" /></TableCell></TableRow>
              ) : (
                filtered.map((s) => {
                  const st = String(s.paymentStatus || "paid").toLowerCase();
                  return (
                    <TableRow key={s.id}>
                      <TableCell className="font-mono font-bold text-xs text-primary">{s.invoiceNo}</TableCell>
                      <TableCell><Badge variant="outline" className="uppercase text-[10px]">{s.channel || s.type || "pos"}</Badge></TableCell>
                      <TableCell className="text-xs font-medium">{s.customerName || "Walk-in Customer"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{new Date(s.date || s.createdAt).toLocaleDateString()}</TableCell>
                      <TableCell className="text-xs">{s.paymentMode || s.paymentMethod || "Cash"}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-xs">{formatSystemAmount(Number(s.total || 0))}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant={st === "paid" ? "default" : st === "partial" ? "secondary" : "destructive"} className="uppercase text-[10px]">
                          {st}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Link href={`/pos-orders?search=${encodeURIComponent(s.invoiceNo || "")}`}>
                          <Button aria-label="View details" variant="ghost" size="icon" className="h-8 w-8"><Eye className="size-4" /></Button>
                        </Link>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
