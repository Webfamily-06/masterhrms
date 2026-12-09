"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Link } from "@/lib/router-compat";

interface VendorSummaryResponse {
  vendor: {
    id: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    gstin?: string | null;
    city?: string | null;
    country?: string | null;
  };
  stats: {
    totalOrders: number;
    totalBilled: number;
    totalPaid: number;
    outstandingBalance: number;
    returnsCount: number;
    debitNotesCount: number;
  };
  recentPurchases: Array<{
    id: string;
    reference: string;
    status: string;
    paymentStatus: string;
    total: number;
    paidAmount: number;
    createdAt: string;
  }>;
}

export default function VendorDashboardPage() {
  const { data, isLoading, error, refetch } = useQuery<VendorSummaryResponse>({
    queryKey: ["vendor-portal-summary"],
    queryFn: async () => {
      const res = await api.get<any>("/api/vendor-portal/my-summary");
      return (res?.data || res || {}) as VendorSummaryResponse;
    },
  });

  const vendor = data?.vendor;
  const stats = data?.stats || {
    totalOrders: 0,
    totalBilled: 0,
    totalPaid: 0,
    outstandingBalance: 0,
    returnsCount: 0,
    debitNotesCount: 0,
  };
  const recentPurchases = data?.recentPurchases || [];

  const fmt = (n: number) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(
      Number(n || 0),
    );

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title={vendor?.name ? `Welcome, ${vendor.name}` : "Vendor Portal"}
        description="View your approved workspace purchase bills, settlement balances, returns, and support requests."
        badge={
          <Badge variant="success" className="gap-1.5">
            <i className="ph-duotone ph-seal-check text-xs" />
            <span>Approved Vendor</span>
          </Badge>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              <i className="ph ph-arrows-clockwise me-1.5" />
              Refresh
            </Button>
            <Button variant="primary" size="sm" asChild>
              <Link to="/vendor/tickets">
                <i className="ph ph-lifebuoy me-1.5" />
                Support Desk
              </Link>
            </Button>
          </div>
        }
      />

      {error ? (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="p-6 flex items-center gap-3 text-sm text-destructive">
            <i className="ph-duotone ph-warning-circle text-xl shrink-0" />
            <span>{(error as any)?.message || "Unable to load your vendor portal summary."}</span>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Purchase Orders</p>
              <p className="text-2xl font-bold text-foreground mt-1">{isLoading ? "..." : stats.totalOrders}</p>
            </div>
            <div className="size-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center">
              <i className="ph-duotone ph-shopping-bag text-xl" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Total Billed</p>
              <p className="text-2xl font-bold text-foreground mt-1">{isLoading ? "..." : fmt(stats.totalBilled)}</p>
            </div>
            <div className="size-10 rounded-xl bg-sky-500/10 text-sky-600 border border-sky-500/20 flex items-center justify-center">
              <i className="ph-duotone ph-receipt text-xl" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Paid Settled</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">{isLoading ? "..." : fmt(stats.totalPaid)}</p>
            </div>
            <div className="size-10 rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 flex items-center justify-center">
              <i className="ph-duotone ph-check-circle text-xl" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Outstanding Payable</p>
              <p className="text-2xl font-bold text-amber-600 mt-1">
                {isLoading ? "..." : fmt(stats.outstandingBalance)}
              </p>
            </div>
            <div className="size-10 rounded-xl bg-amber-500/10 text-amber-600 border border-amber-500/20 flex items-center justify-center">
              <i className="ph-duotone ph-clock text-xl" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold">Recent Purchase Invoices</CardTitle>
          <CardDescription>Bills and payment status associated with your vendor account.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto border border-border/80 rounded-lg">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
                    Reference
                  </TableHead>
                  <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
                    Date
                  </TableHead>
                  <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
                    Status
                  </TableHead>
                  <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground text-right">
                    Total
                  </TableHead>
                  <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground text-right">
                    Paid
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentPurchases.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-sm text-muted-foreground">
                      {isLoading ? "Loading purchase history..." : "No purchase invoices recorded yet."}
                    </TableCell>
                  </TableRow>
                ) : (
                  recentPurchases.map((p) => (
                    <TableRow key={p.id} className="hover:bg-muted/40 transition-colors">
                      <TableCell className="font-medium text-foreground">{p.reference}</TableCell>
                      <TableCell className="text-muted-foreground text-xs">
                        {p.createdAt ? new Date(p.createdAt).toLocaleDateString() : "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={p.paymentStatus === "paid" ? "success" : "warning"}>
                          {p.paymentStatus || p.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-medium">{fmt(p.total)}</TableCell>
                      <TableCell className="text-right text-emerald-600">{fmt(p.paidAmount)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
