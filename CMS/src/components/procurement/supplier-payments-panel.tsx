'use client';

import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CreditCard, Search } from "lucide-react";

export function SupplierPaymentsPanel() {
  const [search, setSearch] = useState("");
  const { data, isLoading } = useQuery<any>({
    queryKey: ["supplier-payments-ledger"],
    queryFn: async () => {
      try {
        return await api.get("/purchases/payments");
      } catch {
        return { totalPaid: 0, count: 0, payments: [] };
      }
    },
  });

  const rows: any[] = data?.payments || [];
  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return rows.filter(
      (r) =>
        !q ||
        String(r.purchaseNo || "").toLowerCase().includes(q) ||
        String(r.supplierName || "").toLowerCase().includes(q) ||
        String(r.referenceNo || "").toLowerCase().includes(q)
    );
  }, [rows, search]);

  return (
    <Card className="border">
      <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <CreditCard className="size-4 text-primary" /> Supplier Payments Ledger ({rows.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Total Paid Out: <strong className="font-mono text-emerald-600">{formatSystemAmount(Number(data?.totalPaid || 0))}</strong>
          </CardDescription>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="size-4 absolute left-3 top-2.5 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter PO #, supplier, ref..." className="pl-9 h-9 text-xs" />
        </div>
      </CardHeader>
      <CardContent className="p-0 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead className="text-xs">Date</TableHead>
              <TableHead className="text-xs">PO #</TableHead>
              <TableHead className="text-xs">Supplier</TableHead>
              <TableHead className="text-xs">Method</TableHead>
              <TableHead className="text-xs">Ref</TableHead>
              <TableHead className="text-right text-xs">Amount Paid</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={6} className="h-24 text-center text-xs text-muted-foreground">Loading supplier payments...</TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="h-24 text-center text-xs text-muted-foreground">No supplier payments recorded yet.</TableCell></TableRow>
            ) : (
              filtered.map((p) => (
                <TableRow key={p.id} className="text-xs">
                  <TableCell className="text-muted-foreground">{new Date(p.date || p.paidAt).toLocaleDateString()}</TableCell>
                  <TableCell className="font-mono font-bold text-primary">{p.purchaseNo}</TableCell>
                  <TableCell className="font-medium">{p.supplierName}</TableCell>
                  <TableCell><Badge variant="outline" className="text-[10px]">{p.method}</Badge></TableCell>
                  <TableCell className="font-mono text-muted-foreground">{p.referenceNo || "—"}</TableCell>
                  <TableCell className="text-right font-mono font-bold text-emerald-600">{formatSystemAmount(Number(p.amount || 0))}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
