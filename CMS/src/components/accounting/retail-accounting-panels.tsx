'use client';
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { usePermissions } from "@/lib/permissions";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
import { BookOpen, CheckCircle2, History, Layers, Save, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

/**
 * Admin-only one-click Retail Chart of Accounts installer (`POST /api/accounting/install-retail-coa`)
 */
export function InstallRetailCoaButton() {
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canInstall = hasPermission("finance.accounts.create") && hasPermission("finance.accounts.delete");

  const installMutation = useMutation({
    mutationFn: () => api.post<any>("/accounting/install-retail-coa", {}),
    onSuccess: (res) => {
      toast.success(res?.message || "Retail Chart of Accounts installed.");
      qc.invalidateQueries({ queryKey: ["accounting-accounts"] });
      qc.invalidateQueries({ queryKey: ["accounting-pos-mappings"] });
    },
    onError: (e: any) => toast.error(e?.message || "Only Workspace Admins can install the Retail Chart of Accounts."),
  });

  if (!canInstall) return null;

  return (
    <Button
      size="sm"
      variant="outline"
      disabled={installMutation.isPending}
      onClick={() => installMutation.mutate()}
      className="h-9 gap-1.5 text-xs font-bold"
    >
      <BookOpen className="size-4 text-primary" />
      {installMutation.isPending ? "Installing..." : "Install Retail Chart"}
    </Button>
  );
}

/**
 * Opening Balances Posting Panel (`GET/POST /api/accounting/opening-balances`)
 */
export function OpeningBalancesPanel() {
  const qc = useQueryClient();
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("Retail Go-Live Opening Balances");
  const [rows, setRows] = useState<Array<{ accountId: string; debit: number; credit: number }>>([
    { accountId: "", debit: 0, credit: 0 },
    { accountId: "", debit: 0, credit: 0 },
  ]);

  const { data } = useQuery<any>({
    queryKey: ["accounting-opening-balances"],
    queryFn: async () => {
      try {
        return await api.get("/accounting/opening-balances");
      } catch {
        return { accounts: [], openingEntries: [] };
      }
    },
  });

  const accounts: any[] = data?.accounts || [];
  const existingEntries: any[] = data?.openingEntries || [];
  const totalDebit = rows.reduce((s, r) => s + Number(r.debit || 0), 0);
  const totalCredit = rows.reduce((s, r) => s + Number(r.credit || 0), 0);
  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01 && totalDebit > 0;

  const postMutation = useMutation({
    mutationFn: () =>
      api.post("/accounting/opening-balances", {
        entryDate,
        notes,
        lines: rows.filter((r) => r.accountId && (r.debit > 0 || r.credit > 0)),
      }),
    onSuccess: () => {
      toast.success("Opening balance journal entry posted!");
      qc.invalidateQueries({ queryKey: ["accounting-opening-balances"] });
      qc.invalidateQueries({ queryKey: ["accounting-audit-log"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to post opening balances"),
  });

  return (
    <Card className="border">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-bold flex items-center gap-2">
          <Layers className="size-4 text-primary" /> Opening Balances
        </CardTitle>
        <CardDescription className="text-xs">
          Post balanced opening debit/credit balances across Cash, Inventory, Receivables, Payables, and Equity.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label className="text-xs font-bold">Opening Date</Label>
            <DatePickerInput value={entryDate} onChange={(e) => setEntryDate(e.target.value)} className="h-9" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-bold">Memo / Description</Label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} className="h-9" />
          </div>
        </div>

        <div className="space-y-2">
          {rows.map((r, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
              <div className="col-span-6">
                <Select
                  value={r.accountId || "__pick__"}
                  onValueChange={(v) =>
                    setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, accountId: v === "__pick__" ? "" : v } : x)))
                  }
                >
                  <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Choose Account" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__pick__" className="text-xs">Select Account...</SelectItem>
                    {accounts.map((a) => (
                      <SelectItem key={a.id} value={a.id} className="text-xs">
                        {a.accountCode} — {a.accountName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-3">
                <Input
                  type="number"
                  min="0"
                  placeholder="Debit"
                  value={r.debit || ""}
                  onChange={(e) =>
                    setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, debit: Number(e.target.value) || 0 } : x)))
                  }
                  className="h-9 font-mono text-xs"
                />
              </div>
              <div className="col-span-3">
                <Input
                  type="number"
                  min="0"
                  placeholder="Credit"
                  value={r.credit || ""}
                  onChange={(e) =>
                    setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, credit: Number(e.target.value) || 0 } : x)))
                  }
                  className="h-9 font-mono text-xs"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
          <div className="flex items-center gap-3 font-mono">
            <Button type="button" variant="outline" size="sm" onClick={() => setRows([...rows, { accountId: "", debit: 0, credit: 0 }])}>
              + Add Line
            </Button>
            <span>Dr: <strong>{formatSystemAmount(totalDebit)}</strong></span>
            <span>Cr: <strong>{formatSystemAmount(totalCredit)}</strong></span>
            <Badge variant={isBalanced ? "default" : "destructive"}>{isBalanced ? "Balanced" : "Out of Balance"}</Badge>
          </div>
          <Button size="sm" disabled={!isBalanced || postMutation.isPending} onClick={() => postMutation.mutate()} className="gap-1.5 font-bold">
            <CheckCircle2 className="size-4" /> Post Opening Balance
          </Button>
        </div>

        {existingEntries.length > 0 && (
          <div className="pt-2 border-t space-y-1">
            <div className="font-bold text-muted-foreground uppercase text-[10px]">Posted Opening Entries ({existingEntries.length})</div>
            {existingEntries.map((e: any) => (
              <div key={e.id} className="flex justify-between rounded-lg border px-3 py-2">
                <span className="font-mono font-semibold">{e.entryNumber}</span>
                <span>{e.description}</span>
                <span className="text-muted-foreground">{new Date(e.entryDate).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Accounting Audit Log Panel (`GET /api/accounting/audit-log`)
 */
export function AccountingAuditLogPanel() {
  const { data: logs = [], isLoading } = useQuery<any[]>({
    queryKey: ["accounting-audit-log"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/accounting/audit-log");
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
  });

  return (
    <Card className="border overflow-hidden">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-bold flex items-center gap-2">
          <History className="size-4 text-primary" /> Accounting Audit Trail ({logs.length})
        </CardTitle>
        <CardDescription className="text-xs">Immutable journal posting & fiscal audit history.</CardDescription>
      </CardHeader>
      <CardContent className="p-0 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead className="text-xs">Timestamp</TableHead>
              <TableHead className="text-xs">Entry / Event</TableHead>
              <TableHead className="text-xs">Description</TableHead>
              <TableHead className="text-right text-xs">Debit</TableHead>
              <TableHead className="text-right text-xs">Credit</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={5} className="h-24 text-center text-xs text-muted-foreground">Loading audit trail...</TableCell></TableRow>
            ) : logs.length === 0 ? (
              <TableRow><TableCell colSpan={5} className="h-24 text-center text-xs text-muted-foreground">No accounting audit events logged yet.</TableCell></TableRow>
            ) : (
              logs.map((row: any) => (
                <TableRow key={row.id} className="text-xs">
                  <TableCell className="font-mono text-muted-foreground">{new Date(row.timestamp || row.createdAt).toLocaleString()}</TableCell>
                  <TableCell className="font-mono font-bold text-primary">{row.entryNumber || row.action}</TableCell>
                  <TableCell>{row.description}</TableCell>
                  <TableCell className="text-right font-mono">{formatSystemAmount(Number(row.totalDebit || 0))}</TableCell>
                  <TableCell className="text-right font-mono">{formatSystemAmount(Number(row.totalCredit || 0))}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

/**
 * POS Auto-Posting Account Mappings Panel (`GET/PUT /api/accounting/pos-mappings`)
 */
const MAPPING_KEYS = [
  { key: "pos_sales_revenue", label: "POS Sales Revenue Account" },
  { key: "pos_cash_drawer", label: "Cash Drawer / Cash on Hand" },
  { key: "pos_card_clearing", label: "Card / UPI Clearing Account" },
  { key: "pos_sales_tax_payable", label: "Sales Tax / GST Payable" },
  { key: "pos_discounts_given", label: "Discounts & Promotions Given" },
  { key: "pos_gift_card_liability", label: "Gift Card Liability" },
  { key: "pos_inventory_asset", label: "Merchandise Inventory Asset" },
  { key: "pos_cogs", label: "Cost of Goods Sold (COGS)" },
];

export function PosAccountMappingsPanel() {
  const qc = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const { data, isLoading } = useQuery<any>({
    queryKey: ["accounting-pos-mappings"],
    queryFn: async () => {
      try {
        return await api.get("/accounting/pos-mappings");
      } catch {
        return { mappings: [], accounts: [] };
      }
    },
  });

  const accounts: any[] = data?.accounts || [];
  const serverMap: Record<string, string> = {};
  (data?.mappings || []).forEach((m: any) => {
    if (m.eventKey && m.accountId) serverMap[m.eventKey] = m.accountId;
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const merged = { ...serverMap, ...drafts };
      const mappings = Object.entries(merged)
        .filter(([, accountId]) => Boolean(accountId))
        .map(([eventKey, accountId]) => ({ eventKey, accountId }));
      return api.put("/accounting/pos-mappings", { mappings });
    },
    onSuccess: () => {
      toast.success("POS GL account mappings saved.");
      qc.invalidateQueries({ queryKey: ["accounting-pos-mappings"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to save POS mappings"),
  });

  return (
    <Card className="border">
      <CardHeader className="pb-3 flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <ShieldCheck className="size-4 text-primary" /> POS & Retail Account Mappings
          </CardTitle>
          <CardDescription className="text-xs">
            Map POS revenue, tender clearing, tax, discounts, gift-card liability, and COGS to your Chart of Accounts.
          </CardDescription>
        </div>
        <Button size="sm" disabled={saveMutation.isPending || isLoading} onClick={() => saveMutation.mutate()} className="h-9 gap-1.5 text-xs font-bold">
          <Save className="size-4" /> Save Mappings
        </Button>
      </CardHeader>
      <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        {MAPPING_KEYS.map((mk) => {
          const currentVal = drafts[mk.key] ?? serverMap[mk.key] ?? "__unset__";
          return (
            <div key={mk.key} className="space-y-1">
              <Label className="text-xs font-semibold">{mk.label}</Label>
              <Select
                value={currentVal}
                onValueChange={(v) => setDrafts((prev) => ({ ...prev, [mk.key]: v === "__unset__" ? "" : v }))}
              >
                <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Choose GL Account" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__unset__" className="text-xs">Default Auto-Detect</SelectItem>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id} className="text-xs">
                      {a.accountCode} — {a.accountName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
