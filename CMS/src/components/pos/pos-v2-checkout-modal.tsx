'use client';

import { useState, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatSystemAmount } from "@/lib/currency";
import {
  Banknote,
  CreditCard,
  Split,
  QrCode,
  Plus,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

export interface CheckoutPaymentLeg {
  id: string;
  method: string;
  amount: number;
  referenceNo?: string;
}

export interface CheckoutConfirmPayload {
  paymentMode: string;
  payments: Array<{ method: string; amount: number; referenceNo?: string }>;
  paidAmount: number;
  cashTendered?: number;
  changeDue?: number;
  allowPartial?: boolean;
}

interface PosV2CheckoutModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab?: "cash" | "card" | "split";
  grandTotal: number;
  giftCardApplied: number;
  amountDue: number;
  customerName: string;
  currencyConfig?: any;
  isSubmitting?: boolean;
  onConfirm: (payload: CheckoutConfirmPayload) => Promise<void> | void;
}

const SPLIT_METHODS = ["Cash", "Card", "UPI", "Bank Transfer", "Cheque"];

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function PosV2CheckoutModal({
  open,
  onOpenChange,
  initialTab = "cash",
  grandTotal,
  giftCardApplied,
  amountDue,
  customerName,
  currencyConfig,
  isSubmitting = false,
  onConfirm,
}: PosV2CheckoutModalProps) {
  const [tab, setTab] = useState<"cash" | "card" | "split">(initialTab);
  const [cashTenderedStr, setCashTenderedStr] = useState<string>(String(round2(amountDue)));
  const [cardMethod, setCardMethod] = useState<string>("Card");
  const [cardReference, setCardReference] = useState<string>("");
  const [allowPartialCredit, setAllowPartialCredit] = useState<boolean>(false);
  const [splitLegs, setSplitLegs] = useState<CheckoutPaymentLeg[]>([
    { id: "leg-1", method: "Cash", amount: round2(amountDue / 2), referenceNo: "" },
    { id: "leg-2", method: "Card", amount: round2(amountDue - round2(amountDue / 2)), referenceNo: "" },
  ]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setTab(initialTab);
      setCashTenderedStr(String(round2(amountDue)));
      setCardReference("");
      setAllowPartialCredit(false);
      const half = round2(amountDue / 2);
      setSplitLegs([
        { id: "leg-1", method: "Cash", amount: half, referenceNo: "" },
        { id: "leg-2", method: "Card", amount: round2(Math.max(0, amountDue - half)), referenceNo: "" },
      ]);
    }
    onOpenChange(nextOpen);
  };

  const quickTenderOptions = useMemo(() => {
    const exact = round2(amountDue);
    const steps = [10, 50, 100, 500, 1000, 2000];
    const candidates = [exact];
    for (const s of steps) {
      const next = Math.ceil(exact / s) * s;
      if (next > exact && !candidates.includes(next)) {
        candidates.push(next);
      }
      if (candidates.length >= 6) break;
    }
    return candidates;
  }, [amountDue]);

  const cashTendered = Math.max(0, Number(cashTenderedStr || 0));
  const cashChangeDue = Math.max(0, round2(cashTendered - amountDue));
  const cashShortfall = Math.max(0, round2(amountDue - cashTendered));

  const splitTotal = useMemo(
    () => round2(splitLegs.reduce((sum, leg) => sum + Math.max(0, Number(leg.amount) || 0), 0)),
    [splitLegs]
  );
  const splitRemaining = round2(amountDue - splitTotal);

  const fmt = (n: number) => formatSystemAmount(n, currencyConfig);

  function addSplitLeg() {
    const rem = Math.max(0, splitRemaining);
    setSplitLegs((prev) => [
      ...prev,
      {
        id: `leg-${prev.length + 1}-${Date.now()}`,
        method: "UPI",
        amount: rem,
        referenceNo: "",
      },
    ]);
  }

  function updateSplitLeg(id: string, patch: Partial<CheckoutPaymentLeg>) {
    setSplitLegs((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }

  function removeSplitLeg(id: string) {
    setSplitLegs((prev) => (prev.length > 1 ? prev.filter((l) => l.id !== id) : prev));
  }

  function fillRemainingIntoLeg(id: string) {
    const otherTotal = round2(
      splitLegs
        .filter((l) => l.id !== id)
        .reduce((sum, l) => sum + Math.max(0, Number(l.amount) || 0), 0)
    );
    const rem = Math.max(0, round2(amountDue - otherTotal));
    updateSplitLeg(id, { amount: rem });
  }

  const canSubmit = useMemo(() => {
    if (isSubmitting) return false;
    if (amountDue <= 0) return true; // Fully covered by Gift Card
    if (tab === "cash") {
      return allowPartialCredit ? cashTendered >= 0 : cashTendered >= amountDue - 0.009;
    }
    if (tab === "card") {
      return true;
    }
    const validLegs = splitLegs.filter((l) => Number(l.amount) > 0);
    if (validLegs.length === 0) return false;
    if (splitTotal > amountDue + 0.01) return false;
    return allowPartialCredit ? splitTotal > 0 : Math.abs(splitRemaining) <= 0.01;
  }, [isSubmitting, amountDue, tab, allowPartialCredit, cashTendered, splitLegs, splitTotal, splitRemaining]);

  async function handleSubmit() {
    if (amountDue <= 0) {
      await onConfirm({
        paymentMode: "Gift Card",
        payments: [],
        paidAmount: 0,
      });
      return;
    }

    if (tab === "cash") {
      const appliedCash = Math.min(amountDue, round2(cashTendered));
      await onConfirm({
        paymentMode: "Cash",
        payments: appliedCash > 0 ? [{ method: "Cash", amount: appliedCash }] : [],
        paidAmount: appliedCash,
        cashTendered,
        changeDue: cashChangeDue,
        allowPartial: allowPartialCredit,
      });
      return;
    }

    if (tab === "card") {
      await onConfirm({
        paymentMode: cardMethod,
        payments: [
          {
            method: cardMethod,
            amount: round2(amountDue),
            referenceNo: cardReference.trim() || undefined,
          },
        ],
        paidAmount: round2(amountDue),
      });
      return;
    }

    const legs = splitLegs
      .map((l) => ({
        method: l.method,
        amount: round2(Number(l.amount) || 0),
        referenceNo: l.referenceNo?.trim() || undefined,
      }))
      .filter((l) => l.amount > 0);

    await onConfirm({
      paymentMode: legs.length > 1 ? "Split" : legs[0]?.method || "Cash",
      payments: legs,
      paidAmount: round2(legs.reduce((s, l) => s + l.amount, 0)),
      allowPartial: allowPartialCredit,
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between gap-2 text-base font-bold">
            <span>Complete Checkout</span>
            <Badge variant="outline" className="font-mono text-xs">
              {customerName || "Walk-in Customer"}
            </Badge>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Select Cash, Card/Digital, or Split Payment across multiple methods.
          </DialogDescription>
        </DialogHeader>

        {/* Due Summary Banner */}
        <div className="rounded-xl border bg-muted/30 p-3.5 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Amount Due
            </p>
            <p className="text-2xl font-black font-mono tabular-nums text-foreground">
              {fmt(amountDue)}
            </p>
          </div>
          <div className="text-right text-xs space-y-0.5">
            <div className="text-muted-foreground">
              Order Total: <span className="font-mono font-semibold text-foreground">{fmt(grandTotal)}</span>
            </div>
            {giftCardApplied > 0 && (
              <div className="text-emerald-600 font-semibold">
                Gift Card Applied: -{fmt(giftCardApplied)}
              </div>
            )}
          </div>
        </div>

        {amountDue <= 0 ? (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2.5">
            <CheckCircle2 className="size-5 shrink-0" />
            <span>Gift card covers 100% of this order. Confirm to issue receipt immediately.</span>
          </div>
        ) : (
          <Tabs value={tab} onValueChange={(v) => setTab(v as any)} className="w-full">
            <TabsList className="grid grid-cols-3 w-full h-11">
              <TabsTrigger value="cash" className="gap-1.5 text-xs font-bold">
                <Banknote className="size-4" /> Cash
              </TabsTrigger>
              <TabsTrigger value="card" className="gap-1.5 text-xs font-bold">
                <CreditCard className="size-4" /> Card / UPI
              </TabsTrigger>
              <TabsTrigger value="split" className="gap-1.5 text-xs font-bold">
                <Split className="size-4" /> Split Pay
              </TabsTrigger>
            </TabsList>

            {/* CASH TAB */}
            <TabsContent value="cash" className="space-y-4 mt-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Cash Tendered</Label>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={cashTenderedStr}
                  onChange={(e) => setCashTenderedStr(e.target.value)}
                  className="h-12 text-lg font-mono font-black"
                  autoFocus
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] font-semibold text-muted-foreground">Quick Tender</Label>
                <div className="grid grid-cols-3 gap-2">
                  {quickTenderOptions.map((amt, idx) => (
                    <Button
                      key={amt}
                      type="button"
                      variant={Math.abs(cashTendered - amt) < 0.01 ? "default" : "outline"}
                      className="h-11 font-mono font-bold text-xs"
                      onClick={() => setCashTenderedStr(String(amt))}
                    >
                      {idx === 0 ? `Exact (${fmt(amt)})` : fmt(amt)}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border p-3 flex items-center justify-between">
                {cashShortfall > 0.009 ? (
                  <>
                    <span className="text-xs font-semibold text-amber-600 flex items-center gap-1.5">
                      <AlertCircle className="size-4" /> Balance Shortfall
                    </span>
                    <span className="font-mono font-black text-base text-amber-600">
                      {fmt(cashShortfall)}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-xs font-semibold text-emerald-600">Change to Return</span>
                    <span className="font-mono font-black text-lg text-emerald-600">
                      {fmt(cashChangeDue)}
                    </span>
                  </>
                )}
              </div>

              {cashShortfall > 0.009 && (
                <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={allowPartialCredit}
                    onChange={(e) => setAllowPartialCredit(e.target.checked)}
                    className="rounded size-4"
                  />
                  <span>Record as partial payment (remaining {fmt(cashShortfall)} posted to customer due)</span>
                </label>
              )}
            </TabsContent>

            {/* CARD / UPI TAB */}
            <TabsContent value="card" className="space-y-4 mt-4">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "Card", label: "Card / Terminal", icon: CreditCard },
                  { id: "UPI", label: "UPI / QR", icon: QrCode },
                  { id: "Bank Transfer", label: "Bank Transfer", icon: Banknote },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCardMethod(opt.id)}
                    className={`min-h-14 rounded-xl border p-2.5 flex flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors ${
                      cardMethod === opt.id
                        ? "border-2 border-primary bg-primary/10 text-primary"
                        : "border-border bg-card hover:bg-muted/40 text-muted-foreground"
                    }`}
                  >
                    <opt.icon className="size-4" />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Approval / Transaction Reference (Optional)</Label>
                <Input
                  value={cardReference}
                  onChange={(e) => setCardReference(e.target.value)}
                  placeholder="e.g. AUTH-98412 / UPI UTR"
                  className="h-11 text-sm font-mono"
                />
              </div>
            </TabsContent>

            {/* SPLIT PAYMENT TAB */}
            <TabsContent value="split" className="space-y-3 mt-4">
              <div className="space-y-2.5">
                {splitLegs.map((leg, index) => (
                  <div
                    key={leg.id}
                    className="rounded-xl border bg-muted/20 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase text-muted-foreground">
                        Leg #{index + 1}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 text-[11px] font-semibold"
                          onClick={() => fillRemainingIntoLeg(leg.id)}
                        >
                          Fill remaining
                        </Button>
                        {splitLegs.length > 1 && (
                          <Button aria-label="Delete"
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive"
                            onClick={() => removeSplitLeg(leg.id)}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-12 gap-2">
                      <div className="col-span-5">
                        <Select
                          value={leg.method}
                          onValueChange={(v) => updateSplitLeg(leg.id, { method: v })}
                        >
                          <SelectTrigger className="h-10 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {SPLIT_METHODS.map((m) => (
                              <SelectItem key={m} value={m} className="text-xs">
                                {m}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="col-span-4">
                        <Input
                          type="number"
                          min="0"
                          step="any"
                          value={leg.amount}
                          onChange={(e) =>
                            updateSplitLeg(leg.id, { amount: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className="h-10 font-mono font-bold text-sm"
                        />
                      </div>
                      <div className="col-span-3">
                        <Input
                          value={leg.referenceNo || ""}
                          onChange={(e) => updateSplitLeg(leg.id, { referenceNo: e.target.value })}
                          placeholder="Ref #"
                          className="h-10 text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full h-10 gap-1.5 text-xs font-bold"
                onClick={addSplitLeg}
              >
                <Plus className="size-4" /> Add Payment Leg
              </Button>

              <div className="rounded-xl border p-3 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Allocated across {splitLegs.length} legs:</span>
                  <span className="font-mono font-bold">{fmt(splitTotal)}</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>{splitRemaining < -0.01 ? "Over-allocated:" : "Remaining to allocate:"}</span>
                  <span
                    className={`font-mono ${
                      Math.abs(splitRemaining) <= 0.01
                        ? "text-emerald-600"
                        : splitRemaining < 0
                        ? "text-destructive"
                        : "text-amber-600"
                    }`}
                  >
                    {fmt(Math.abs(splitRemaining))}
                  </span>
                </div>
              </div>

              {splitRemaining > 0.01 && (
                <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={allowPartialCredit}
                    onChange={(e) => setAllowPartialCredit(e.target.checked)}
                    className="rounded size-4"
                  />
                  <span>Allow partial payment (remaining {fmt(splitRemaining)} as customer due)</span>
                </label>
              )}
            </TabsContent>
          </Tabs>
        )}

        <DialogFooter className="pt-3 border-t gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className="h-11 font-bold gap-2 bg-primary text-primary-foreground px-6"
            disabled={!canSubmit}
            onClick={handleSubmit}
          >
            {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
            <span>
              {isSubmitting
                ? "Processing..."
                : `Confirm Payment • ${fmt(amountDue)}`}
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
