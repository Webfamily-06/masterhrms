'use client';

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/system-states";

interface VendorSummaryResponse {
  vendor?: {
    id: string;
    name: string;
    email?: string;
    gstin?: string;
  };
  stats?: {
    totalOrders: number;
    totalBilled: number;
    totalPaid: number;
    outstandingBalance: number;
    returnsCount: number;
    debitNotesCount: number;
  };
  recentPurchases?: Array<{
    id: string;
    reference: string;
    status: string;
    paymentStatus: string;
    total: number;
    paidAmount: number;
    createdAt: string;
  }>;
}

const fmtCurrency = (val: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(val || 0);

export default function VendorPaymentsPage() {
  const { data, isLoading, refetch } = useQuery<VendorSummaryResponse>({
    queryKey: ["vendor-portal-payments"],
    queryFn: async () => {
      const res: any = await api.get("/vendor-portal/my-summary");
      return (res?.data || res || {}) as VendorSummaryResponse;
    },
    staleTime: 30_000,
  });

  const stats = data?.stats;
  const purchases = data?.recentPurchases || [];

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Vendor Payments & Settlements"
        description="Track billed purchase orders, settled amounts, and remaining balances linked to your vendor account."
        actions={
          <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>
            <i className="ph ph-arrows-clockwise mr-1.5" />
            Refresh
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Total Billed</p>
              <p className="text-xl font-bold text-foreground mt-1">{fmtCurrency(stats?.totalBilled || 0)}</p>
            </div>
            <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <i className="ph-duotone ph-receipt text-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Total Settled</p>
              <p className="text-xl font-bold text-emerald-600 mt-1">{fmtCurrency(stats?.totalPaid || 0)}</p>
            </div>
            <div className="size-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <i className="ph-duotone ph-check-circle text-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Outstanding Balance</p>
              <p className="text-xl font-bold text-amber-600 mt-1">{fmtCurrency(stats?.outstandingBalance || 0)}</p>
            </div>
            <div className="size-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
              <i className="ph-duotone ph-clock-countdown text-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Purchase Orders</p>
              <p className="text-xl font-bold text-foreground mt-1">{stats?.totalOrders || 0}</p>
            </div>
            <div className="size-10 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center">
              <i className="ph-duotone ph-package text-xl" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <div className="px-5 py-4 border-b border-border/70 flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground">Settlement Ledger</h2>
          <Badge variant="soft" className="text-xs">
            {purchases.length} Records
          </Badge>
        </div>
        {isLoading ? (
          <CardContent className="p-6 text-sm text-muted-foreground">Loading vendor payment records...</CardContent>
        ) : purchases.length === 0 ? (
          <CardContent className="p-6">
            <EmptyState
              illustration="receipts"
              title="No vendor payments yet"
              description="Purchase orders and payment settlements issued to your vendor account will appear here."
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/80">
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">
                    Reference
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">
                    Date
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                    Billed
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                    Paid
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                    Balance
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">
                    Payment Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {purchases.map((p) => {
                  const bal = Math.max(0, Number(p.total || 0) - Number(p.paidAmount || 0));
                  const status = String(p.paymentStatus || "pending").toLowerCase();
                  return (
                    <tr key={p.id} className="hover:bg-muted/40 transition-colors">
                      <td className="p-3 font-mono text-xs font-semibold text-foreground">{p.reference}</td>
                      <td className="p-3 text-xs text-muted-foreground">
                        {p.createdAt ? new Date(p.createdAt).toLocaleDateString() : "—"}
                      </td>
                      <td className="p-3 text-right font-medium">{fmtCurrency(p.total)}</td>
                      <td className="p-3 text-right text-emerald-600 font-medium">{fmtCurrency(p.paidAmount)}</td>
                      <td className="p-3 text-right font-medium">{fmtCurrency(bal)}</td>
                      <td className="p-3 text-center">
                        <Badge
                          variant={status === "paid" ? "success" : status === "partial" ? "info" : "warning"}
                          className="text-[10px] uppercase"
                        >
                          {status}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
