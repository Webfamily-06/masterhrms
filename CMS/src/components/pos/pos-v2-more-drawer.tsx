'use client';

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Banknote,
  Calculator,
  CheckCircle2,
  ClipboardList,
  Clock,
  KeyRound,
  Keyboard,
  Lock,
  PauseCircle,
  PlayCircle,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  TrendingUp,
  Wifi,
  WifiOff,
  Wrench,
} from "lucide-react";
import Link from "next/link";

export type MoreToolId =
  | "menu"
  | "cash-drop"
  | "recent-sales"
  | "price-check"
  | "held-sales"
  | "today-register"
  | "today-sales"
  | "today-finance"
  | "calculator"
  | "shortcuts"
  | "diagnostics"
  | "pin-setup";

interface PosV2MoreDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTool?: MoreToolId;
  shiftStatus: any;
  heldOrders: any[];
  products: any[];
  lastReceipt: any;
  isOnline: boolean;
  offlineQueueCount: number;
  activeStoreName: string;
  activeTerminalName: string;
  currencyConfig?: any;
  onOpenCloseShift: () => void;
  onRecallHeld: (held: any) => void;
  onDeleteHeld: (id: string) => void;
  onReprintReceipt: (sale: any) => void;
  onRefreshData: () => void;
  onSyncOffline: () => void;
  onLockTill: () => void;
  onAddProductToCart: (product: any) => void;
}

const KEYBOARD_SHORTCUTS = [
  { key: "/", desc: "Focus product / SKU search box" },
  { key: "F2 / ⌘B", desc: "Open barcode / SKU scanner modal" },
  { key: "F3", desc: "Focus manual discount control" },
  { key: "F4", desc: "Hold / Park current order" },
  { key: "F8", desc: "Quick Cash Checkout modal" },
  { key: "F9", desc: "Open Full Checkout (Cash / Card / Split)" },
  { key: "?", desc: "Show Keyboard Shortcuts sheet" },
  { key: "Esc", desc: "Close open drawer/dialog or clear search" },
];

export function PosV2MoreDrawer({
  open,
  onOpenChange,
  initialTool = "menu",
  shiftStatus,
  heldOrders,
  products,
  lastReceipt,
  isOnline,
  offlineQueueCount,
  activeStoreName,
  activeTerminalName,
  currencyConfig,
  onOpenCloseShift,
  onRecallHeld,
  onDeleteHeld,
  onReprintReceipt,
  onRefreshData,
  onSyncOffline,
  onLockTill,
  onAddProductToCart,
}: PosV2MoreDrawerProps) {
  const qc = useQueryClient();
  const [activeTool, setActiveTool] = useState<MoreToolId>(initialTool);

  // Cash In/Out state
  const [dropType, setDropType] = useState<"in" | "out">("out");
  const [dropAmount, setDropAmount] = useState("");
  const [dropReason, setDropReason] = useState("");
  const [dropBusy, setDropBusy] = useState(false);

  // Price check state
  const [priceQuery, setPriceQuery] = useState("");

  // Calculator & Change Counter state
  const [calcExpr, setCalcExpr] = useState("");
  const [calcResult, setCalcResult] = useState("0");
  const [billAmt, setBillAmt] = useState("");
  const [tenderAmt, setTenderAmt] = useState("");

  // PIN setup state
  const [newPin, setNewPin] = useState("");
  const [savingPin, setSavingPin] = useState(false);

  const fmt = (n: number) => formatSystemAmount(n, currencyConfig);

  const handleOpenChange = (next: boolean) => {
    if (next) setActiveTool(initialTool);
    onOpenChange(next);
  };

  const { data: todaySummary, refetch: refetchToday } = useQuery({
    queryKey: ["pos-v2-today-summary"],
    queryFn: async () => {
      try {
        return await api.get<any>("/sales/today-summary");
      } catch {
        return null;
      }
    },
    enabled: open && ["today-sales", "today-finance", "recent-sales", "menu"].includes(activeTool),
  });

  async function handleCashDrop() {
    const amt = Number(dropAmount);
    if (!amt || amt <= 0) return toast.error("Enter a valid positive amount.");
    setDropBusy(true);
    try {
      await api.post("/sales/register/drop", {
        type: dropType,
        amount: amt,
        reason: dropReason || (dropType === "in" ? "Drawer top-up" : "Safe drop"),
      });
      toast.success(`Cash ${dropType === "in" ? "In" : "Out"} of ${fmt(amt)} recorded.`);
      setDropAmount("");
      setDropReason("");
      qc.invalidateQueries({ queryKey: ["pos-register-shift"] });
      setActiveTool("menu");
    } catch (err: any) {
      toast.error(err?.message || "Failed to record cash drop");
    } finally {
      setDropBusy(false);
    }
  }

  async function handleSavePin() {
    if (!/^\d{4,6}$/.test(newPin.trim())) {
      return toast.error("PIN must be 4 to 6 numeric digits.");
    }
    setSavingPin(true);
    try {
      await api.put("/sales/approvals/pin", { pin: newPin.trim() });
      toast.success("Till Lock / Override PIN saved.");
      setNewPin("");
      setActiveTool("menu");
    } catch (err: any) {
      toast.error(err?.message || "Could not save PIN");
    } finally {
      setSavingPin(false);
    }
  }

  function evalCalculator(expr: string) {
    const cleaned = expr.replace(/[^0-9+\-*/.() ]/g, "");
    if (!cleaned.trim()) return "0";
    try {
      // Safe arithmetic parser via Function on strictly numeric/operator charset
      const out = Function(`"use strict"; return (${cleaned})`)();
      if (typeof out === "number" && Number.isFinite(out)) {
        return String(Math.round(out * 10000) / 10000);
      }
      return "Err";
    } catch {
      return "Err";
    }
  }

  const priceMatches = priceQuery.trim()
    ? products
        .filter((p) => {
          const q = priceQuery.trim().toLowerCase();
          return (
            String(p.name || "").toLowerCase().includes(q) ||
            String(p.sku || "").toLowerCase().includes(q)
          );
        })
        .slice(0, 8)
    : [];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <DialogTitle className="text-base font-bold flex items-center gap-2">
                <Wrench className="size-4 text-primary" />
                {activeTool === "menu" ? "POS Register & Cashier Tools" : "POS Operational Tool"}
              </DialogTitle>
              <DialogDescription className="text-xs">
                {activeStoreName} • {activeTerminalName}
              </DialogDescription>
            </div>
            {activeTool !== "menu" && (
              <Button variant="outline" size="sm" onClick={() => setActiveTool("menu")}>
                All 15 Tools
              </Button>
            )}
          </div>
        </DialogHeader>

        {/* TOOL MENU GRID (All 15 Operational Tools) */}
        {activeTool === "menu" && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 py-2">
            <Button
              variant="outline"
              className="h-auto py-3 px-3 flex flex-col items-start gap-1 text-left"
              onClick={() => setActiveTool("cash-drop")}
            >
              <div className="flex items-center gap-1.5 font-bold text-xs">
                <Banknote className="size-4 text-emerald-600" /> 1. Cash In / Out
              </div>
              <span className="text-[11px] text-muted-foreground font-normal">Safe drop or float top-up</span>
            </Button>

            <Button
              variant="outline"
              className="h-auto py-3 px-3 flex flex-col items-start gap-1 text-left"
              onClick={() => {
                onOpenChange(false);
                onOpenCloseShift();
              }}
            >
              <div className="flex items-center gap-1.5 font-bold text-xs">
                <CheckCircle2 className="size-4 text-primary" /> 2. Close Shift
              </div>
              <span className="text-[11px] text-muted-foreground font-normal">Count cash & reconcile</span>
            </Button>

            <Link href="/refunds" onClick={() => onOpenChange(false)} className="block">
              <Button
                variant="outline"
                className="w-full h-full py-3 px-3 flex flex-col items-start gap-1 text-left"
              >
                <div className="flex items-center gap-1.5 font-bold text-xs">
                  <RotateCcw className="size-4 text-amber-600" /> 3. Refund / Return
                </div>
                <span className="text-[11px] text-muted-foreground font-normal">Process customer return</span>
              </Button>
            </Link>

            <Button
              variant="outline"
              className="h-auto py-3 px-3 flex flex-col items-start gap-1 text-left"
              onClick={() => setActiveTool("shortcuts")}
            >
              <div className="flex items-center gap-1.5 font-bold text-xs">
                <Keyboard className="size-4 text-indigo-600" /> 4. Shortcuts (?)
              </div>
              <span className="text-[11px] text-muted-foreground font-normal">Keyboard cheat sheet</span>
            </Button>

            <Button
              variant="outline"
              className="h-auto py-3 px-3 flex flex-col items-start gap-1 text-left"
              onClick={() => {
                refetchToday();
                setActiveTool("recent-sales");
              }}
            >
              <div className="flex items-center gap-1.5 font-bold text-xs">
                <Clock className="size-4 text-blue-600" /> 5. Recent Sales
              </div>
              <span className="text-[11px] text-muted-foreground font-normal">Inspect & reprint bills</span>
            </Button>

            <Button
              variant="outline"
              className="h-auto py-3 px-3 flex flex-col items-start gap-1 text-left"
              disabled={!lastReceipt}
              onClick={() => {
                if (lastReceipt) {
                  onOpenChange(false);
                  onReprintReceipt(lastReceipt);
                }
              }}
            >
              <div className="flex items-center gap-1.5 font-bold text-xs">
                <Printer className="size-4 text-primary" /> 6. Reprint Last
              </div>
              <span className="text-[11px] text-muted-foreground font-normal">
                {lastReceipt ? lastReceipt.receiptNo : "No receipt yet"}
              </span>
            </Button>

            <Button
              variant="outline"
              className="h-auto py-3 px-3 flex flex-col items-start gap-1 text-left"
              onClick={() => setActiveTool("price-check")}
            >
              <div className="flex items-center gap-1.5 font-bold text-xs">
                <Search className="size-4 text-teal-600" /> 7. Price Check
              </div>
              <span className="text-[11px] text-muted-foreground font-normal">Scan SKU without ringing</span>
            </Button>

            <Button
              variant="outline"
              className="h-auto py-3 px-3 flex flex-col items-start gap-1 text-left"
              onClick={() => {
                onRefreshData();
                toast.success("POS catalog, stock & register refreshed.");
              }}
            >
              <div className="flex items-center gap-1.5 font-bold text-xs">
                <RefreshCw className="size-4 text-emerald-600" /> 8. Refresh POS Data
              </div>
              <span className="text-[11px] text-muted-foreground font-normal">Sync latest prices & stock</span>
            </Button>

            <Button
              variant="outline"
              className="h-auto py-3 px-3 flex flex-col items-start gap-1 text-left"
              onClick={() => setActiveTool("diagnostics")}
            >
              <div className="flex items-center gap-1.5 font-bold text-xs">
                {isOnline ? <Wifi className="size-4 text-emerald-600" /> : <WifiOff className="size-4 text-amber-600" />}
                9. POS Diagnostics
              </div>
              <span className="text-[11px] text-muted-foreground font-normal">
                Queue: {offlineQueueCount} pending
              </span>
            </Button>

            <Button
              variant="outline"
              className="h-auto py-3 px-3 flex flex-col items-start gap-1 text-left"
              onClick={() => setActiveTool("held-sales")}
            >
              <div className="flex items-center gap-1.5 font-bold text-xs">
                <PauseCircle className="size-4 text-amber-600" /> 10. Held Sales ({heldOrders.length})
              </div>
              <span className="text-[11px] text-muted-foreground font-normal">Recall parked baskets</span>
            </Button>

            <Button
              variant="outline"
              className="h-auto py-3 px-3 flex flex-col items-start gap-1 text-left"
              onClick={() => {
                onOpenChange(false);
                onLockTill();
              }}
            >
              <div className="flex items-center gap-1.5 font-bold text-xs">
                <Lock className="size-4 text-rose-600" /> 11. Lock Till
              </div>
              <span className="text-[11px] text-muted-foreground font-normal">Step away securely</span>
            </Button>

            <Button
              variant="outline"
              className="h-auto py-3 px-3 flex flex-col items-start gap-1 text-left"
              onClick={() => setActiveTool("today-register")}
            >
              <div className="flex items-center gap-1.5 font-bold text-xs">
                <ClipboardList className="size-4 text-primary" /> 12. Today&apos;s Register
              </div>
              <span className="text-[11px] text-muted-foreground font-normal">Live drawer balance</span>
            </Button>

            <Button
              variant="outline"
              className="h-auto py-3 px-3 flex flex-col items-start gap-1 text-left"
              onClick={() => {
                refetchToday();
                setActiveTool("today-sales");
              }}
            >
              <div className="flex items-center gap-1.5 font-bold text-xs">
                <TrendingUp className="size-4 text-emerald-600" /> 13. Today&apos;s Sales
              </div>
              <span className="text-[11px] text-muted-foreground font-normal">Store totals today</span>
            </Button>

            {todaySummary?.canViewIncomeExpenditure !== false && (
              <Button
                variant="outline"
                className="h-auto py-3 px-3 flex flex-col items-start gap-1 text-left"
                onClick={() => {
                  refetchToday();
                  setActiveTool("today-finance");
                }}
              >
                <div className="flex items-center gap-1.5 font-bold text-xs">
                  <ShieldAlert className="size-4 text-purple-600" /> 14. Income & Expense
                </div>
                <span className="text-[11px] text-muted-foreground font-normal">Manager finance view</span>
              </Button>
            )}

            <Button
              variant="outline"
              className="h-auto py-3 px-3 flex flex-col items-start gap-1 text-left"
              onClick={() => setActiveTool("calculator")}
            >
              <div className="flex items-center gap-1.5 font-bold text-xs">
                <Calculator className="size-4 text-blue-600" /> 15. Calculator & Change
              </div>
              <span className="text-[11px] text-muted-foreground font-normal">Quick math & change tool</span>
            </Button>

            <Button
              variant="outline"
              className="h-auto py-3 px-3 flex flex-col items-start gap-1 text-left"
              onClick={() => setActiveTool("pin-setup")}
            >
              <div className="flex items-center gap-1.5 font-bold text-xs">
                <KeyRound className="size-4 text-muted-foreground" /> Set My POS PIN
              </div>
              <span className="text-[11px] text-muted-foreground font-normal">4–6 digit lock/override PIN</span>
            </Button>
          </div>
        )}

        {/* TOOL: CASH IN / OUT */}
        {activeTool === "cash-drop" && (
          <div className="space-y-4 py-2">
            {!shiftStatus?.isOpen ? (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-700 dark:text-amber-300">
                Open a register shift first before recording Cash In or Cash Out movements.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant={dropType === "in" ? "default" : "outline"}
                    className="h-11 gap-2 font-bold"
                    onClick={() => setDropType("in")}
                  >
                    <ArrowDownCircle className="size-4" /> Cash In (Add Float)
                  </Button>
                  <Button
                    type="button"
                    variant={dropType === "out" ? "default" : "outline"}
                    className="h-11 gap-2 font-bold"
                    onClick={() => setDropType("out")}
                  >
                    <ArrowUpCircle className="size-4" /> Cash Out (Safe Drop)
                  </Button>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Amount</Label>
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    value={dropAmount}
                    onChange={(e) => setDropAmount(e.target.value)}
                    placeholder="0.00"
                    className="h-11 font-mono text-base font-bold"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Reason / Note</Label>
                  <Input
                    value={dropReason}
                    onChange={(e) => setDropReason(e.target.value)}
                    placeholder="e.g. Mid-day safe drop or petty cash change"
                    className="h-11 text-sm"
                  />
                </div>
                <Button className="w-full h-11 font-bold" disabled={dropBusy} onClick={handleCashDrop}>
                  {dropBusy ? "Recording..." : `Record Cash ${dropType === "in" ? "In" : "Out"}`}
                </Button>
              </>
            )}
          </div>
        )}

        {/* TOOL: PRICE CHECK */}
        {activeTool === "price-check" && (
          <div className="space-y-3 py-2">
            <Input
              value={priceQuery}
              onChange={(e) => setPriceQuery(e.target.value)}
              placeholder="Scan barcode or type product name / SKU..."
              className="h-11 font-mono text-sm"
              autoFocus
            />
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {priceMatches.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-sm truncate">{p.name}</div>
                    <div className="text-xs text-muted-foreground font-mono">
                      SKU: {p.sku} • Stock: {p.stock} • Tax: {p.gst_rate}%
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-black text-base text-primary">
                      {fmt(p.price)}
                    </span>
                    <Button
                      size="sm"
                      onClick={() => {
                        onAddProductToCart(p);
                        toast.success(`Added ${p.name} to cart`);
                      }}
                    >
                      Add
                    </Button>
                  </div>
                </div>
              ))}
              {priceQuery.trim() && priceMatches.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-6">
                  No matching product found.
                </p>
              )}
            </div>
          </div>
        )}

        {/* TOOL: HELD SALES */}
        {activeTool === "held-sales" && (
          <div className="space-y-2.5 py-2 max-h-80 overflow-y-auto">
            {heldOrders.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-8">
                No held / parked orders on this terminal.
              </p>
            ) : (
              heldOrders.map((h) => (
                <div key={h.id} className="rounded-xl border p-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm">{h.name || h.label}</div>
                    <div className="text-xs text-muted-foreground">
                      {h.customer || "Walk-in"} • {(h.cart || h.items || []).length} item(s) •{" "}
                      {h.savedAt ? new Date(h.savedAt).toLocaleTimeString() : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      className="gap-1"
                      onClick={() => {
                        onRecallHeld(h);
                        onOpenChange(false);
                      }}
                    >
                      <PlayCircle className="size-3.5" /> Recall
                    </Button>
                    <Button aria-label="Delete"
                      size="icon"
                      variant="ghost"
                      className="text-destructive h-8 w-8"
                      onClick={() => onDeleteHeld(h.id)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TOOL: RECENT SALES */}
        {activeTool === "recent-sales" && (
          <div className="space-y-2 py-2 max-h-80 overflow-y-auto">
            {(todaySummary?.orders || []).length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-8">
                No sales completed today yet.
              </p>
            ) : (
              (todaySummary?.orders || []).map((o: any) => (
                <div key={o.id} className="rounded-xl border p-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-mono font-bold text-primary">{o.invoiceNo}</div>
                    <div className="text-muted-foreground">
                      {o.customerName} • {new Date(o.createdAt).toLocaleTimeString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="uppercase text-[10px]">
                      {o.paymentStatus}
                    </Badge>
                    <span className="font-mono font-bold text-sm">{fmt(o.total)}</span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        onOpenChange(false);
                        onReprintReceipt({
                          id: o.id,
                          receiptNo: o.invoiceNo,
                          customer: o.customerName,
                          paymentMode: o.paymentMethod,
                          items: [],
                          subtotal: o.total,
                          discountAmt: 0,
                          igst: 0,
                          cgst: 0,
                          sgst: 0,
                          total: o.total,
                          date: new Date(o.createdAt).toLocaleString(),
                        });
                      }}
                    >
                      <Printer className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TOOL: TODAY'S REGISTER */}
        {activeTool === "today-register" && (
          <div className="space-y-3 py-2 text-xs">
            {shiftStatus?.isOpen ? (
              <div className="rounded-xl border p-4 space-y-2">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Terminal / Cashier:</span>
                  <span className="font-bold">
                    {shiftStatus.shift?.registerName} ({shiftStatus.shift?.cashierName})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Opening Float:</span>
                  <span className="font-mono font-bold">{fmt(shiftStatus.shift?.openingFloat || 0)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Cash Sales:</span>
                  <span className="font-mono font-bold text-emerald-600">
                    +{fmt(shiftStatus.shift?.cashSales || 0)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Card / Digital Sales:</span>
                  <span className="font-mono font-bold">
                    {fmt((shiftStatus.shift?.cardSales || 0) + (shiftStatus.shift?.upiSales || 0))}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Cash In / Cash Out:</span>
                  <span className="font-mono">
                    +{fmt(shiftStatus.shift?.cashIn || 0)} / -{fmt(shiftStatus.shift?.cashOut || 0)}
                  </span>
                </div>
                <div className="border-t pt-2 flex justify-between text-sm font-black">
                  <span>Expected Cash in Drawer:</span>
                  <span className="font-mono text-primary">{fmt(shiftStatus.shift?.expectedCash || 0)}</span>
                </div>
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-6">No register shift is currently open.</p>
            )}
          </div>
        )}

        {/* TOOL: TODAY'S SALES */}
        {activeTool === "today-sales" && (
          <div className="grid grid-cols-2 gap-3 py-2">
            <div className="rounded-xl border p-3">
              <div className="text-[11px] text-muted-foreground uppercase font-bold">Orders Today</div>
              <div className="text-xl font-black font-mono mt-1">{todaySummary?.ordersCount ?? 0}</div>
              <div className="text-[11px] text-muted-foreground">
                {todaySummary?.paidCount ?? 0} paid • {todaySummary?.unpaidCount ?? 0} unpaid/partial
              </div>
            </div>
            <div className="rounded-xl border p-3">
              <div className="text-[11px] text-muted-foreground uppercase font-bold">Total Sales</div>
              <div className="text-xl font-black font-mono text-emerald-600 mt-1">
                {fmt(todaySummary?.totalSales ?? 0)}
              </div>
              <div className="text-[11px] text-muted-foreground">
                Collected: {fmt(todaySummary?.collected ?? 0)}
              </div>
            </div>
            <div className="rounded-xl border p-3">
              <div className="text-[11px] text-muted-foreground uppercase font-bold">Cash Collected</div>
              <div className="text-lg font-black font-mono mt-1">{fmt(todaySummary?.cashCollected ?? 0)}</div>
            </div>
            <div className="rounded-xl border p-3">
              <div className="text-[11px] text-muted-foreground uppercase font-bold">Card / UPI Collected</div>
              <div className="text-lg font-black font-mono mt-1">
                {fmt(todaySummary?.cardOnlineCollected ?? 0)}
              </div>
            </div>
          </div>
        )}

        {/* TOOL: TODAY'S INCOME & EXPENDITURE (RBAC-GATED) */}
        {activeTool === "today-finance" && (
          <div className="space-y-3 py-2">
            {todaySummary?.canViewIncomeExpenditure ? (
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border p-3">
                  <div className="text-[11px] uppercase font-bold text-muted-foreground">Cash & Card In</div>
                  <div className="text-lg font-black font-mono text-emerald-600 mt-1">
                    {fmt(todaySummary.collected || 0)}
                  </div>
                </div>
                <div className="rounded-xl border p-3">
                  <div className="text-[11px] uppercase font-bold text-muted-foreground">Today&apos;s Expenses</div>
                  <div className="text-lg font-black font-mono text-rose-600 mt-1">
                    {fmt(todaySummary.todayExpenses || 0)}
                  </div>
                </div>
                <div className="rounded-xl border p-3">
                  <div className="text-[11px] uppercase font-bold text-muted-foreground">Net Position</div>
                  <div className="text-lg font-black font-mono text-primary mt-1">
                    {fmt(todaySummary.netIncomeToday || 0)}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs">
                Income & Expenditure summary requires Manager or Finance permissions.
              </div>
            )}
          </div>
        )}

        {/* TOOL: DUAL-TAB CALCULATOR & CHANGE COUNTER */}
        {activeTool === "calculator" && (
          <Tabs defaultValue="calc" className="py-2">
            <TabsList className="grid grid-cols-2 w-full">
              <TabsTrigger value="calc">Calculator</TabsTrigger>
              <TabsTrigger value="change">Change Counter</TabsTrigger>
            </TabsList>
            <TabsContent value="calc" className="space-y-3 mt-3">
              <div className="rounded-xl border bg-muted/30 p-3 text-right font-mono">
                <div className="text-xs text-muted-foreground min-h-4">{calcExpr || "0"}</div>
                <div className="text-2xl font-black">{calcResult}</div>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {["7", "8", "9", "/", "4", "5", "6", "*", "1", "2", "3", "-", "0", ".", "=", "+"].map((k) => (
                  <Button
                    key={k}
                    variant={k === "=" ? "default" : "outline"}
                    className="h-11 font-mono font-bold text-base"
                    onClick={() => {
                      if (k === "=") {
                        const r = evalCalculator(calcExpr);
                        setCalcResult(r);
                        if (r !== "Err") setCalcExpr(r);
                      } else {
                        setCalcExpr((prev) => prev + k);
                      }
                    }}
                  >
                    {k}
                  </Button>
                ))}
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="w-full"
                onClick={() => {
                  setCalcExpr("");
                  setCalcResult("0");
                }}
              >
                Clear
              </Button>
            </TabsContent>
            <TabsContent value="change" className="space-y-3 mt-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Bill Total</Label>
                  <Input
                    type="number"
                    value={billAmt}
                    onChange={(e) => setBillAmt(e.target.value)}
                    placeholder="0.00"
                    className="h-11 font-mono font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Cash Received</Label>
                  <Input
                    type="number"
                    value={tenderAmt}
                    onChange={(e) => setTenderAmt(e.target.value)}
                    placeholder="0.00"
                    className="h-11 font-mono font-bold"
                  />
                </div>
              </div>
              <div className="rounded-xl border p-4 flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-muted-foreground">Change to Give</span>
                <span className="text-2xl font-black font-mono text-emerald-600">
                  {fmt(Math.max(0, Number(tenderAmt || 0) - Number(billAmt || 0)))}
                </span>
              </div>
            </TabsContent>
          </Tabs>
        )}

        {/* TOOL: KEYBOARD SHORTCUTS */}
        {activeTool === "shortcuts" && (
          <div className="divide-y rounded-xl border my-2 text-xs">
            {KEYBOARD_SHORTCUTS.map((s) => (
              <div key={s.key} className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-foreground">{s.desc}</span>
                <kbd className="rounded border bg-muted px-2 py-0.5 font-mono font-bold text-[11px]">
                  {s.key}
                </kbd>
              </div>
            ))}
          </div>
        )}

        {/* TOOL: POS DIAGNOSTICS */}
        {activeTool === "diagnostics" && (
          <div className="space-y-3 py-2 text-xs">
            <div className="rounded-xl border divide-y">
              <div className="flex justify-between p-3">
                <span className="text-muted-foreground">Network Connectivity</span>
                <Badge variant={isOnline ? "default" : "destructive"}>
                  {isOnline ? "Online" : "Offline"}
                </Badge>
              </div>
              <div className="flex justify-between p-3">
                <span className="text-muted-foreground">Active Store / Terminal</span>
                <span className="font-semibold">
                  {activeStoreName} / {activeTerminalName}
                </span>
              </div>
              <div className="flex justify-between p-3">
                <span className="text-muted-foreground">Register Shift</span>
                <span className="font-semibold">{shiftStatus?.isOpen ? "Open" : "Closed"}</span>
              </div>
              <div className="flex justify-between p-3">
                <span className="text-muted-foreground">Offline Queue Pending</span>
                <span className="font-mono font-bold">{offlineQueueCount} sale(s)</span>
              </div>
              <div className="flex justify-between p-3">
                <span className="text-muted-foreground">Dual-Screen Customer Display</span>
                <span className="font-semibold text-emerald-600">BroadcastChannel Ready</span>
              </div>
            </div>
            {offlineQueueCount > 0 && isOnline && (
              <Button className="w-full h-11 font-bold" onClick={onSyncOffline}>
                Sync {offlineQueueCount} Offline Sale(s) Now
              </Button>
            )}
          </div>
        )}

        {/* TOOL: PIN SETUP */}
        {activeTool === "pin-setup" && (
          <div className="space-y-3 py-2">
            <p className="text-xs text-muted-foreground">
              Set your personal 4–6 digit POS PIN for fast Till Unlock and Manager Override approval.
            </p>
            <Input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
              placeholder="Enter 4–6 digit PIN"
              className="h-11 font-mono text-lg tracking-widest"
            />
            <Button className="w-full h-11 font-bold" disabled={savingPin} onClick={handleSavePin}>
              {savingPin ? "Saving..." : "Save POS PIN"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
