'use client';

import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatSystemAmount } from '@/lib/currency';
import { BreadcrumbNav } from '@/components/ui/breadcrumb-nav';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Receipt,
  Search,
  Printer,
  RotateCcw,
  Clock,
  CheckCircle2,
} from 'lucide-react';

import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";
export default function CreditNotesPage() {
  const [search, setSearch] = useState('');

  const { data: returnsData, isLoading } = useQuery<any>({
    queryKey: ['credit-notes-list'],
    queryFn: async () => {
      const res = await api.get<any>('/api/returns/sales?limit=50');
      return (res as any)?.data ?? res;
    },
  });

  const returns = Array.isArray(returnsData?.returns) ? returnsData.returns : [];

  const filtered = useMemo(() => {
    return returns.filter((r: any) => {
      const q = search.toLowerCase();
      return (
        (r.returnNumber && r.returnNumber.toLowerCase().includes(q)) ||
        (r.customer?.name && r.customer.name.toLowerCase().includes(q)) ||
        (r.sale?.invoiceNo && r.sale.invoiceNo.toLowerCase().includes(q))
      );
    });
  }, [returns, search]);

  const totalCredit = useMemo(() => {
    return returns.reduce((acc: number, r: any) => acc + (Number(r.totalAmount) || 0), 0);
  }, [returns]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <BreadcrumbNav className="mb-2" />

      <PageHeader title="Credit Notes (Sales Returns)" description="Manage customer credit adjustments, return balances, and ledger settlements." actions={<><Button variant="outline" size="sm" onClick={() => window.print()} className="gap-1.5">
          <Printer className="w-4 h-4" /> Print
        </Button></>} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-border">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase">Total Credit Notes</p>
              <h3 className="text-2xl font-bold mt-1">{returns.length}</h3>
            </div>
            <div className="p-2.5 bg-blue-50 dark:bg-blue-950/40 rounded-lg text-blue-600">
              <Receipt className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="border-border">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase">Total Credited Value</p>
              <h3 className="text-2xl font-bold mt-1 text-red-600">{formatSystemAmount(totalCredit)}</h3>
            </div>
            <div className="p-2.5 bg-red-50 dark:bg-red-950/40 rounded-lg text-red-600">
              <RotateCcw className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="border-border">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase">Approved & Reconciled</p>
              <h3 className="text-2xl font-bold mt-1 text-emerald-600">
                {returns.filter((r: any) => r.status === 'APPROVED' || r.status === 'COMPLETED').length}
              </h3>
            </div>
            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg text-emerald-600">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-border">
        <div className="p-4 border-b border-border">
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
            <Input
              placeholder="Search credit note #, customer, invoice..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Note ID</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Invoice Ref</TableHead>
                <TableHead>Issue Date</TableHead>
                <TableHead className="text-right">Credited Amount</TableHead>
                <TableHead className="text-center">Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">Loading credit notes...</TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-32 text-center text-muted-foreground"><EmptyState compact title="No credit notes on record." description="" className="my-0 border-0 rounded-none bg-transparent" /></TableCell>
                </TableRow>
              ) : (
                filtered.map((r: any) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono font-semibold text-primary">
                      {r.returnNumber || `CN-${r.id.slice(0, 6)}`}
                    </TableCell>
                    <TableCell className="font-medium">{r.customer?.name || 'Valued Customer'}</TableCell>
                    <TableCell className="font-mono text-xs">{r.sale?.invoiceNo || 'Direct Return'}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {new Date(r.returnDate || r.createdAt).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-red-600">
                      {formatSystemAmount(Number(r.totalAmount) || 0)}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant={r.status === 'COMPLETED' ? 'default' : 'secondary'}>
                        {r.status || 'PENDING'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button aria-label="Print" variant="ghost" size="icon" className="h-7 w-7" onClick={() => window.print()}>
                        <Printer className="w-3.5 h-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
