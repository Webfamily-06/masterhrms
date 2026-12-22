'use client';

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
  Gift,
  MapPin,
  Percent,
  ShieldCheck,
  Tag,
  Truck,
  User,
  AlertTriangle,
  X,
} from "lucide-react";

interface PosV2ModifiersBarProps {
  customerId: string;
  customerName: string;
  onSelectCustomer: (c: { id: string; name: string; gstin?: string; address?: string }) => void;
  deliveryAddress: string;
  onDeliveryAddressChange: (v: string) => void;
  couponCode: string;
  onCouponCodeChange: (v: string) => void;
  discountPct: number;
  onDiscountPctChange: (pct: number) => void;
  giftCardId: string;
  giftCardCode: string;
  onGiftCardChange: (v: { id: string; code: string }) => void;
  shippingAmt: number;
  onShippingAmtChange: (v: number) => void;
  roundOffEnabled: boolean;
  onRoundOffEnabledChange: (v: boolean) => void;
  evaluation: any;
  discountInputRef?: React.RefObject<HTMLInputElement | null>;
  currencyConfig?: any;
  maxSelfDiscountPct?: number;
}

export function PosV2ModifiersBar({
  customerId,
  customerName,
  onSelectCustomer,
  deliveryAddress,
  onDeliveryAddressChange,
  couponCode,
  onCouponCodeChange,
  discountPct,
  onDiscountPctChange,
  giftCardId,
  giftCardCode,
  onGiftCardChange,
  shippingAmt,
  onShippingAmtChange,
  roundOffEnabled,
  onRoundOffEnabledChange,
  evaluation,
  discountInputRef,
  currencyConfig,
  maxSelfDiscountPct = 15,
}: PosV2ModifiersBarProps) {
  const [couponDraft, setCouponDraft] = useState(couponCode);
  const [giftCardMode, setGiftCardMode] = useState<"select" | "code">("code");
  const [giftCardDraft, setGiftCardDraft] = useState(giftCardCode);
  const [showAddress, setShowAddress] = useState(false);
  const [showMoreModifiers, setShowMoreModifiers] = useState(false);

  // Manager override modal when discount exceeds threshold
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [pendingDiscountPct, setPendingDiscountPct] = useState<number>(0);
  const [overridePin, setOverridePin] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [overrideBusy, setOverrideBusy] = useState(false);

  const { data: customers = [] } = useQuery<any[]>({
    queryKey: ["pos-v2-customers"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/customers?limit=150");
        return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      } catch {
        return [];
      }
    },
    staleTime: 60000,
  });

  const { data: giftCards = [] } = useQuery<any[]>({
    queryKey: ["pos-v2-gift-cards"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/retail-promotions/gift-cards");
        const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
        return list.filter((g: any) => g.status === "active" && Number(g.currentBalance || 0) > 0);
      } catch {
        return [];
      }
    },
    staleTime: 30000,
  });

  const fmt = (n: number) => formatSystemAmount(n, currencyConfig);

  function handleDiscountChange(raw: string) {
    const val = Math.max(0, Math.min(100, Number(raw) || 0));
    if (val > maxSelfDiscountPct) {
      setPendingDiscountPct(val);
      setOverrideOpen(true);
      return;
    }
    onDiscountPctChange(val);
  }

  async function verifyManagerOverride() {
    setOverrideBusy(true);
    try {
      const res: any = await api.post("/sales/approvals/verify-override", {
        actionType: "manual_discount",
        thresholdValue: maxSelfDiscountPct,
        actualValue: pendingDiscountPct,
        reason: overrideReason || `POS discount ${pendingDiscountPct}%`,
        pin: overridePin.trim() || undefined,
      });
      toast.success(`Discount ${pendingDiscountPct}% approved by ${res?.approvedBy || "Manager"}`);
      onDiscountPctChange(pendingDiscountPct);
      setOverridePin("");
      setOverrideReason("");
      setOverrideOpen(false);
    } catch (err: any) {
      toast.error(err?.message || "Manager override verification failed");
    } finally {
      setOverrideBusy(false);
    }
  }

  return (
    <div className="space-y-2.5 text-xs">
      {/* Customer Picker Row */}
      <div className="rounded-xl border bg-muted/20 p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-muted-foreground flex items-center gap-1.5">
            <User className="size-3.5" /> Customer
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAddress((s) => !s)}
              className="text-[11px] font-semibold text-primary hover:underline flex items-center gap-1"
            >
              <MapPin className="size-3" /> {showAddress ? "Hide Address" : "Delivery"}
            </button>
            {customerId && (
              <button
                type="button"
                onClick={() => onSelectCustomer({ id: "", name: "Walk-in Customer", gstin: "" })}
                className="text-[11px] text-muted-foreground hover:text-foreground"
              >
                Walk-in
              </button>
            )}
          </div>
        </div>

        <Select
          value={customerId || "__walkin__"}
          onValueChange={(v) => {
            if (v === "__walkin__") {
              onSelectCustomer({ id: "", name: "Walk-in Customer", gstin: "" });
              return;
            }
            const c = customers.find((x) => x.id === v);
            if (c) {
              onSelectCustomer({
                id: c.id,
                name: c.name,
                gstin: c.gstin || c.taxNumber || "",
                address: c.address || "",
              });
            }
          }}
        >
          <SelectTrigger className="h-9 text-xs bg-background">
            <SelectValue placeholder="Walk-in Customer" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__walkin__" className="text-xs font-semibold">
              Walk-in Customer
            </SelectItem>
            {customers.map((c) => (
              <SelectItem key={c.id} value={c.id} className="text-xs">
                {c.name} {c.phone ? `(${c.phone})` : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {showAddress && (
          <Input
            value={deliveryAddress}
            onChange={(e) => onDeliveryAddressChange(e.target.value)}
            placeholder="Delivery address / drop instructions..."
            className="h-8 text-xs bg-background"
          />
        )}
      </div>

      {/* Discount & Coupon Compact Strip */}
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
            <Percent className="size-3" /> Discount % (F3)
          </Label>
          <Input
            ref={discountInputRef}
            type="number"
            min="0"
            max="100"
            value={discountPct}
            onChange={(e) => handleDiscountChange(e.target.value)}
            className="h-9 text-xs font-mono font-bold"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
            <Tag className="size-3" /> Promo Coupon
          </Label>
          <div className="flex gap-1">
            <Input
              value={couponDraft}
              onChange={(e) => setCouponDraft(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter") onCouponCodeChange(couponDraft.trim());
              }}
              placeholder="SAVE10"
              className="h-9 text-xs font-mono uppercase"
            />
            {couponCode ? (
              <Button aria-label="Close"
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 shrink-0"
                onClick={() => {
                  setCouponDraft("");
                  onCouponCodeChange("");
                }}
              >
                <X className="size-3.5" />
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 px-2.5 text-xs font-bold shrink-0"
                onClick={() => onCouponCodeChange(couponDraft.trim())}
              >
                Apply
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Expandable Gift Card, Shipping & Round-Off */}
      <button
        type="button"
        onClick={() => setShowMoreModifiers((s) => !s)}
        className="text-[11px] font-semibold text-primary hover:underline flex items-center gap-1"
      >
        <Gift className="size-3.5" />
        {showMoreModifiers ? "Hide Gift Card & Shipping" : "Gift Card, Shipping & Round-off"}
        {(giftCardCode || giftCardId || shippingAmt > 0) && (
          <Badge variant="secondary" className="text-[10px] ml-1">Active</Badge>
        )}
      </button>

      {showMoreModifiers && (
        <div className="rounded-xl border bg-muted/20 p-2.5 space-y-2.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-[11px] font-bold flex items-center gap-1">
                <Gift className="size-3" /> Gift Card
              </Label>
              <div className="flex gap-1 text-[10px]">
                <button
                  type="button"
                  onClick={() => setGiftCardMode("code")}
                  className={`px-1.5 py-0.5 rounded ${giftCardMode === "code" ? "bg-primary text-primary-foreground font-bold" : "text-muted-foreground"}`}
                >
                  Enter Code
                </button>
                <button
                  type="button"
                  onClick={() => setGiftCardMode("select")}
                  className={`px-1.5 py-0.5 rounded ${giftCardMode === "select" ? "bg-primary text-primary-foreground font-bold" : "text-muted-foreground"}`}
                >
                  Select ({giftCards.length})
                </button>
              </div>
            </div>

            {giftCardMode === "code" ? (
              <div className="flex gap-1">
                <Input
                  value={giftCardDraft}
                  onChange={(e) => setGiftCardDraft(e.target.value.toUpperCase())}
                  placeholder="Enter Gift Card Code"
                  className="h-8 text-xs font-mono uppercase bg-background"
                />
                {giftCardCode ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={() => {
                      setGiftCardDraft("");
                      onGiftCardChange({ id: "", code: "" });
                    }}
                  >
                    Clear
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs font-bold"
                    onClick={() => onGiftCardChange({ id: "", code: giftCardDraft.trim() })}
                  >
                    Apply
                  </Button>
                )}
              </div>
            ) : (
              <Select
                value={giftCardId || "__none__"}
                onValueChange={(v) =>
                  onGiftCardChange(v === "__none__" ? { id: "", code: "" } : { id: v, code: "" })
                }
              >
                <SelectTrigger className="h-8 text-xs bg-background">
                  <SelectValue placeholder="Choose active gift card" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__" className="text-xs">No Gift Card</SelectItem>
                  {giftCards.map((gc) => (
                    <SelectItem key={gc.id} value={gc.id} className="text-xs font-mono">
                      {gc.code} — Bal {fmt(Number(gc.currentBalance || 0))}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 items-end">
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold flex items-center gap-1">
                <Truck className="size-3" /> Shipping / Delivery Fee
              </Label>
              <Input
                type="number"
                min="0"
                step="any"
                value={shippingAmt}
                onChange={(e) => onShippingAmtChange(Math.max(0, Number(e.target.value) || 0))}
                className="h-8 text-xs font-mono bg-background"
              />
            </div>
            <label className="flex items-center gap-2 h-8 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={roundOffEnabled}
                onChange={(e) => onRoundOffEnabledChange(e.target.checked)}
                className="rounded size-4"
              />
              <span className="text-[11px] font-semibold">Round-off total</span>
            </label>
          </div>
        </div>
      )}

      {/* Live Auto-Promotions, Errors & Stock Issues from /api/sales/validate-cart */}
      {evaluation?.appliedPromotions?.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {evaluation.appliedPromotions.map((p: any) => (
            <Badge key={p.id} variant="secondary" className="text-[10px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20">
              {p.name}: -{fmt(p.discountAmount)}
            </Badge>
          ))}
        </div>
      )}
      {evaluation?.couponError && (
        <div className="text-[11px] text-destructive font-medium">{evaluation.couponError}</div>
      )}
      {evaluation?.giftCardError && (
        <div className="text-[11px] text-destructive font-medium">{evaluation.giftCardError}</div>
      )}
      {evaluation?.stockIssues?.length > 0 && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] text-amber-700 dark:text-amber-300 flex items-start gap-1.5">
          <AlertTriangle className="size-3.5 shrink-0 mt-0.5" />
          <div>
            {evaluation.stockIssues.map((si: any) => (
              <div key={si.productId}>
                <strong>{si.name}</strong>: requested {si.requested}, only {si.available} in stock.
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Manager Override Dialog */}
      <Dialog open={overrideOpen} onOpenChange={setOverrideOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="size-5 text-amber-600" /> Manager Discount Override
            </DialogTitle>
            <DialogDescription className="text-xs">
              Discounts above {maxSelfDiscountPct}% require Store Manager or Admin PIN approval.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="rounded-lg border bg-muted/30 p-2.5 text-xs flex justify-between">
              <span>Requested Discount:</span>
              <span className="font-mono font-bold text-primary">{pendingDiscountPct}%</span>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Manager Override PIN (leave blank if Manager/Admin)</Label>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={overridePin}
                onChange={(e) => setOverridePin(e.target.value.replace(/\D/g, ""))}
                placeholder="4–6 digit Manager PIN"
                className="h-10 font-mono tracking-widest"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Reason</Label>
              <Input
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="e.g. Price match / VIP customer"
                className="h-10 text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOverrideOpen(false)}>Cancel</Button>
            <Button disabled={overrideBusy} onClick={verifyManagerOverride}>
              {overrideBusy ? "Verifying..." : "Approve Override"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
