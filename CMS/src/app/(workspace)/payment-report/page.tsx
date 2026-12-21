'use client';

import { useState, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { usePermissions } from "@/lib/permissions";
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
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";
import { ExcelIcon } from "@/components/ui/document-export-icons";
import { CreditCard, Eye, FileText, Plus, Search } from "lucide-react";
import { toast } from "sonner";

export default function PaymentReportPage() {
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();

  const [activeTab, setActiveTab] = useState(
    searchParams?.get("tab") === "statements" ? "statements" : "payments"
  );
  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState("all");
  const [onlyOwes, setOnlyOwes] = useState(false);

  // Record Payment modal
  const [recordOpen, setRecordOpen] = useState(false);
  const [paySaleId, setPaySaleId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("Cash");
  const [payRef, setPayRef] = useState("");

  // Statement drawer
  const [viewingStatement, setViewingStatement] = useState<any>(null);

  const canRecordPayment = hasPermission("pos.sales.edit");

  // 1. Unified Customer Payments Ledger
  const { data: paymentsData, isLoading: paymentsLoading } = useQuery<any>({
    queryKey: ["customer-payments-ledger", methodFilter],
    queryFn: async () => {
      const qs = methodFilter !== "all" ? `?method=${encodeURIComponent(methodFilter)}` : "";
      return api.get(`/sales/customer-payments${qs}`);
    },
  });

  // 2. Customer Balances & Statements
  const { data: statementsData, isLoading: statementsLoading } = useQuery<any>({
    queryKey: ["customer-statements-ledger"],
    queryFn: async () => api.get("/sales/customer-statements"),
  });

  // 3. Unpaid / Partial Sales for Record Payment dropdown
  const { data: openSales = [] } = useQuery<any[]>({
    queryKey: ["open-ar-sales-for-payment"],
    queryFn: async () => {
      const res: any = await api.get("/sales?limit=200");
      const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      return list.filter((s: any) => Number(s.dueAmount || 0) > 0.01 && s.paymentStatus !== "cancelled");
    },
    enabled: recordOpen,
  });

  const recordMutation = useMutation({
    mutationFn: async () =>
      api.post(`/sales/${paySaleId}/payments`, {
        amount: Number(payAmount),
        method: payMethod,
        referenceNo: payRef || undefined,
      }),
    onSuccess: () => {
      toast.success("Customer payment recorded and posted to ledger.");
      setRecordOpen(false);
      setPaySaleId("");
      setPayAmount("");
      setPayRef("");
      qc.invalidateQueries({ queryKey: ["customer-payments-ledger"] });
      qc.invalidateQueries({ queryKey: ["customer-statements-ledger"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to record payment"),
  });

  const payments: any[] = paymentsData?.payments || [];
  const filteredPayments = useMemo(() => {
    const q = search.toLowerCase();
    return payments.filter(
      (p) =>
        !q ||
        String(p.invoiceNo || "").toLowerCase().includes(q) ||
        String(p.customerName || "").toLowerCase().includes(q) ||
        String(p.referenceNo || "").toLowerCase().includes(q)
    );
  }, [payments, search]);

  const balances: any[] = statementsData?.balances || [];
  const filteredBalances = useMemo(() => {
    const q = search.toLowerCase();
    return balances.filter((b) => {
      if (onlyOwes && Number(b.outstanding || 0) <= 0.01) return false;
      return (
        !q ||
        String(b.customerName || "").toLowerCase().includes(q) ||
        String(b.email || "").toLowerCase().includes(q)
      );
    });
  }, [balances, search, onlyOwes]);

  function exportCsv() {
    const rows = [
      ["Date", "Invoice", "Customer", "Method", "Reference", "Amount"],
      ...filteredPayments.map((p) => [
        new Date(p.date).toISOString().slice(0, 10),
        p.invoiceNo,
        p.customerName,
        p.method,
        p.referenceNo,
        p.amount,
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `customer-payments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Exported customer payments CSV.");
  }

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Customer Payments & Statements"
        description="Accounts receivable collections, partial settlements, and per-customer statement ledgers."
        actions={
          <div className="flex items-center gap-2">
            <Button onClick={exportCsv} variant="outline" size="sm" className="h-9 gap-1.5 text-xs font-semibold">
              <ExcelIcon className="size-3.5" /> Export CSV
            </Button>
            {canRecordPayment && (
              <Button size="sm" onClick={() => setRecordOpen(true)} className="h-9 gap-1.5 bg-primary text-primary-foreground text-xs font-bold">
                <Plus className="size-4" /> Record Payment
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4 border">
          <div className="text-[11px] font-bold uppercase text-muted-foreground">Total Collected</div>
          <div className="text-2xl font-black font-mono text-emerald-600 mt-1">
            {formatSystemAmount(Number(paymentsData?.totalCollected || 0))}
          </div>
          <div className="text-xs text-muted-foreground">{paymentsData?.count || 0} receipt(s)</div>
        </Card>
        <Card className="p-4 border">
          <div className="text-[11px] font-bold uppercase text-muted-foreground">Total Outstanding AR</div>
          <div className="text-2xl font-black font-mono text-amber-600 mt-1">
            {formatSystemAmount(Number(statementsData?.summary?.totalOutstanding || 0))}
          </div>
        </Card>
        <Card className="p-4 border">
          <div className="text-[11px] font-bold uppercase text-muted-foreground">Customers with Balance</div>
          <div className="text-2xl font-black font-mono mt-1">
            {statementsData?.summary?.customersWithBalance || 0}
          </div>
        </Card>
        <Card className="p-4 border">
          <div className="text-[11px] font-bold uppercase text-muted-foreground">Open Invoices</div>
          <div className="text-2xl font-black font-mono mt-1">
            {statementsData?.summary?.openInvoices || 0}
          </div>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="h-10">
          <TabsTrigger value="payments" className="gap-1.5 text-xs font-bold">
            <CreditCard className="size-3.5" /> Payment Collections ({filteredPayments.length})
          </TabsTrigger>
          <TabsTrigger value="statements" className="gap-1.5 text-xs font-bold">
            <FileText className="size-3.5" /> Customer Statements ({filteredBalances.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="payments" className="mt-4">
          <Card className="border overflow-hidden">
            <div className="p-4 border-b flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="size-4 absolute left-3 top-3 text-muted-foreground" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice, customer, ref..." className="pl-9 h-10 text-xs" />
              </div>
              <Select value={methodFilter} onValueChange={setMethodFilter}>
                <SelectTrigger className="w-40 h-10 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">All Methods</SelectItem>
                  <SelectItem value="Cash" className="text-xs">Cash</SelectItem>
                  <SelectItem value="Card" className="text-xs">Card</SelectItem>
                  <SelectItem value="UPI" className="text-xs">UPI</SelectItem>
                  <SelectItem value="Bank" className="text-xs">Bank Transfer</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Date</TableHead>
                    <TableHead>Invoice #</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Reference</TableHead>
                    <TableHead className="text-right">Paid Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paymentsLoading ? (
                    <TableRow><TableCell colSpan={6} className="h-28 text-center text-muted-foreground">Loading...</TableCell></TableRow>
                  ) : filteredPayments.length === 0 ? (
                    <TableRow><TableCell colSpan={6} className="h-28 text-center"><EmptyState compact title="No payments recorded." description="" /></TableCell></TableRow>
                  ) : (
                    filteredPayments.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="text-xs text-muted-foreground">{new Date(p.date).toLocaleDateString()}</TableCell>
                        <TableCell className="font-mono font-bold text-xs text-primary">{p.invoiceNo}</TableCell>
                        <TableCell className="text-xs font-semibold">{p.customerName}</TableCell>
                        <TableCell><Badge variant="outline" className="text-[10px]">{p.method}</Badge></TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">{p.referenceNo || "—"}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-xs text-emerald-600">{formatSystemAmount(Number(p.amount || 0))}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="statements" className="mt-4">
          <Card className="border overflow-hidden">
            <div className="p-4 border-b flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="size-4 absolute left-3 top-3 text-muted-foreground" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search customer..." className="pl-9 h-10 text-xs" />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input type="checkbox" checked={onlyOwes} onChange={(e) => setOnlyOwes(e.target.checked)} className="size-4 rounded" />
                <span>Show only customers with balance due</span>
              </label>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Customer</TableHead>
                    <TableHead className="text-center">Open Invoices</TableHead>
                    <TableHead className="text-right">Total Invoiced</TableHead>
                    <TableHead className="text-right">Total Paid</TableHead>
                    <TableHead className="text-right">Balance Due</TableHead>
                    <TableHead className="text-right">Statement</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {statementsLoading ? (
                    <TableRow><TableCell colSpan={6} className="h-28 text-center text-muted-foreground">Loading...</TableCell></TableRow>
                  ) : filteredBalances.length === 0 ? (
                    <TableRow><TableCell colSpan={6} className="h-28 text-center"><EmptyState compact title="No customer statements found." description="" /></TableCell></TableRow>
                  ) : (
                    filteredBalances.map((b, i) => (
                      <TableRow key={b.customerId || i}>
                        <TableCell>
                          <div className="font-semibold text-xs">{b.customerName}</div>
                          <div className="text-[11px] text-muted-foreground">{b.email || b.phone || "—"}</div>
                        </TableCell>
                        <TableCell className="text-center font-mono text-xs">{b.openInvoices}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{formatSystemAmount(b.totalInvoiced)}</TableCell>
                        <TableCell className="text-right font-mono text-xs text-emerald-600">{formatSystemAmount(b.totalPaid)}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-xs text-amber-600">{formatSystemAmount(b.outstanding)}</TableCell>
                        <TableCell className="text-right">
                          <Button variant="outline" size="sm" className="h-8 text-xs gap-1" onClick={() => setViewingStatement(b)}>
                            <Eye className="size-3.5" /> Ledger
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

      {/* RECORD PAYMENT DIALOG */}
      <Dialog open={recordOpen} onOpenChange={setRecordOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record Customer Payment</DialogTitle>
            <DialogDescription className="text-xs">Apply a cash, card, UPI, or bank payment against an open invoice.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Open Invoice *</Label>
              <Select
                value={paySaleId}
                onValueChange={(id) => {
                  setPaySaleId(id);
                  const s = openSales.find((x) => x.id === id);
                  if (s) setPayAmount(String(s.dueAmount || 0));
                }}
              >
                <SelectTrigger className="h-10 text-xs"><SelectValue placeholder="Choose unpaid / partial invoice" /></SelectTrigger>
                <SelectContent>
                  {openSales.map((s) => (
                    <SelectItem key={s.id} value={s.id} className="text-xs">
                      {s.invoiceNo} — {s.customerName} (Due {formatSystemAmount(Number(s.dueAmount || 0))})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Amount *</Label>
                <Input type="number" min="0" step="any" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="h-10 font-mono font-bold" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Method</Label>
                <Select value={payMethod} onValueChange={setPayMethod}>
                  <SelectTrigger className="h-10 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["Cash", "Card", "UPI", "Bank Transfer"].map((m) => <SelectItem key={m} value={m} className="text-xs">{m}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Reference #</Label>
              <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Receipt or bank UTR" className="h-10 font-mono" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRecordOpen(false)}>Cancel</Button>
            <Button disabled={recordMutation.isPending || !paySaleId || Number(payAmount) <= 0} onClick={() => recordMutation.mutate()}>
              Record Payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CUSTOMER STATEMENT LEDGER DIALOG */}
      <Dialog open={!!viewingStatement} onOpenChange={(o) => !o && setViewingStatement(null)}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Customer Statement — {viewingStatement?.customerName}</DialogTitle>
            <DialogDescription className="text-xs">
              Outstanding Balance: <strong>{formatSystemAmount(viewingStatement?.outstanding || 0)}</strong>
            </DialogDescription>
          </DialogHeader>
          {viewingStatement && (
            <div className="rounded-xl border overflow-hidden">
              <Table>
                <TableHeader className="bg-muted/40">
                  <TableRow>
                    <TableHead className="text-xs">Date</TableHead>
                    <TableHead className="text-xs">Type</TableHead>
                    <TableHead className="text-xs">Reference</TableHead>
                    <TableHead className="text-right text-xs">Billed</TableHead>
                    <TableHead className="text-right text-xs">Paid</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(viewingStatement.ledger || []).map((entry: any, i: number) => (
                    <TableRow key={i} className="text-xs">
                      <TableCell className="text-muted-foreground">{new Date(entry.date).toLocaleDateString()}</TableCell>
                      <TableCell><Badge variant={entry.type === "payment" ? "default" : "outline"} className="uppercase text-[10px]">{entry.type}</Badge></TableCell>
                      <TableCell className="font-mono">{entry.reference}</TableCell>
                      <TableCell className="text-right font-mono">{entry.debit ? formatSystemAmount(entry.debit) : "—"}</TableCell>
                      <TableCell className="text-right font-mono text-emerald-600">{entry.credit ? formatSystemAmount(entry.credit) : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
