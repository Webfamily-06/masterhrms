'use client';
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { usePermissions } from "@/lib/permissions";
import { formatSystemAmount } from "@/lib/currency";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";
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
import { Gift, Percent, Plus, Tag, Trash2, Users, Wallet } from "lucide-react";
import { toast } from "sonner";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";


const TAB_ALIAS: Record<string, string> = {
  plans: "plans",
  "discount-plans": "plans",
  discounts: "discounts",
  coupons: "coupons",
  "gift-cards": "gift-cards",
};

export default function RetailPromotionsPage() {
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();

  const initialTab = TAB_ALIAS[searchParams?.get("tab") || ""] || "plans";
  const [activeTab, setActiveTab] = useState(initialTab);

  // Permissions (Cashier can create/edit plans/discounts/coupons without delete; cannot create/reveal gift cards)
  const canCreatePlan = hasPermission("promotions.plans.create");
  const canDeletePlan = hasPermission("promotions.plans.delete");
  const canCreateDiscount = hasPermission("promotions.discounts.create");
  const canDeleteDiscount = hasPermission("promotions.discounts.delete");
  const canCreateCoupon = hasPermission("promotions.coupons.create");
  const canDeleteCoupon = hasPermission("promotions.coupons.delete");
  const canCreateGiftCard = hasPermission("promotions.gift_cards.create");
  const canEditGiftCard = hasPermission("promotions.gift_cards.edit");

  // Modal state
  const [planOpen, setPlanOpen] = useState(false);
  const [planForm, setPlanForm] = useState({ name: "", description: "" });

  const [discountOpen, setDiscountOpen] = useState(false);
  const [discountForm, setDiscountForm] = useState({
    name: "",
    mode: "automatic",
    discountPlanId: "",
    discountType: "percentage",
    discountValue: "10",
    appliesTo: "all",
    minQuantity: "1",
    endsAt: "",
  });

  const [couponOpen, setCouponOpen] = useState(false);
  const [couponForm, setCouponForm] = useState({
    code: "",
    name: "",
    discountType: "percentage",
    discountValue: "10",
    minPurchaseAmt: "0",
    maxUses: "",
    endsAt: "",
  });

  const [gcOpen, setGcOpen] = useState(false);
  const [gcForm, setGcForm] = useState({ code: "", initialBalance: "500", customerId: "", expiresAt: "", notes: "" });

  const [topupCard, setTopupCard] = useState<any>(null);
  const [topupAmount, setTopupAmount] = useState("250");

  // Queries (ALL wired to /api/retail-promotions/* — decoupled from HR /api/promotions)
  const { data: plans = [], isLoading: plansLoading } = useQuery<any[]>({
    queryKey: ["retail-promo-plans"],
    queryFn: async () => {
      const res: any = await api.get("/retail-promotions/discount-plans");
      return Array.isArray(res) ? res : [];
    },
  });

  const { data: discounts = [], isLoading: discountsLoading } = useQuery<any[]>({
    queryKey: ["retail-promo-discounts"],
    queryFn: async () => {
      const res: any = await api.get("/retail-promotions/discounts");
      return Array.isArray(res) ? res : [];
    },
  });

  const { data: coupons = [], isLoading: couponsLoading } = useQuery<any[]>({
    queryKey: ["retail-promo-coupons"],
    queryFn: async () => {
      const res: any = await api.get("/retail-promotions/coupons");
      return Array.isArray(res) ? res : [];
    },
  });

  const { data: giftCards = [], isLoading: gcLoading } = useQuery<any[]>({
    queryKey: ["retail-promo-gift-cards"],
    queryFn: async () => {
      const res: any = await api.get("/retail-promotions/gift-cards");
      return Array.isArray(res) ? res : [];
    },
  });

  const { data: customers = [] } = useQuery<any[]>({
    queryKey: ["retail-promo-customers"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/customers?limit=100");
        return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      } catch {
        return [];
      }
    },
    staleTime: 60000,
  });

  // Mutations
  const createPlan = useMutation({
    mutationFn: () => api.post("/retail-promotions/discount-plans", planForm),
    onSuccess: () => {
      toast.success("Discount plan created.");
      setPlanForm({ name: "", description: "" });
      setPlanOpen(false);
      qc.invalidateQueries({ queryKey: ["retail-promo-plans"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to create plan"),
  });

  const deletePlan = useMutation({
    mutationFn: (id: string) => api.delete(`/retail-promotions/discount-plans/${id}`),
    onSuccess: () => {
      toast.success("Discount plan removed.");
      qc.invalidateQueries({ queryKey: ["retail-promo-plans"] });
    },
    onError: (e: any) => toast.error(e?.message || "Delete failed"),
  });

  const createDiscount = useMutation({
    mutationFn: () =>
      api.post("/retail-promotions/discounts", {
        ...discountForm,
        discountPlanId: discountForm.mode === "plan" ? discountForm.discountPlanId || null : null,
        discountValue: Number(discountForm.discountValue || 0),
        minQuantity: Number(discountForm.minQuantity || 1),
        endsAt: discountForm.endsAt || undefined,
      }),
    onSuccess: () => {
      toast.success("Retail promotion created.");
      setDiscountOpen(false);
      setDiscountForm({ name: "", mode: "automatic", discountPlanId: "", discountType: "percentage", discountValue: "10", appliesTo: "all", minQuantity: "1", endsAt: "" });
      qc.invalidateQueries({ queryKey: ["retail-promo-discounts"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to create discount"),
  });

  const deleteDiscount = useMutation({
    mutationFn: (id: string) => api.delete(`/retail-promotions/discounts/${id}`),
    onSuccess: () => {
      toast.success("Discount removed.");
      qc.invalidateQueries({ queryKey: ["retail-promo-discounts"] });
    },
    onError: (e: any) => toast.error(e?.message || "Delete failed"),
  });

  const createCoupon = useMutation({
    mutationFn: () =>
      api.post("/retail-promotions/coupons", {
        code: couponForm.code.trim().toUpperCase(),
        name: couponForm.name.trim() || couponForm.code.trim().toUpperCase(),
        discountType: couponForm.discountType,
        discountValue: Number(couponForm.discountValue || 0),
        minPurchaseAmt: Number(couponForm.minPurchaseAmt || 0),
        maxUses: couponForm.maxUses ? Number(couponForm.maxUses) : null,
        endsAt: couponForm.endsAt || undefined,
      }),
    onSuccess: () => {
      toast.success("Retail coupon created.");
      setCouponOpen(false);
      setCouponForm({ code: "", name: "", discountType: "percentage", discountValue: "10", minPurchaseAmt: "0", maxUses: "", endsAt: "" });
      qc.invalidateQueries({ queryKey: ["retail-promo-coupons"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to create coupon"),
  });

  const deleteCoupon = useMutation({
    mutationFn: (id: string) => api.delete(`/retail-promotions/coupons/${id}`),
    onSuccess: () => {
      toast.success("Coupon deleted.");
      qc.invalidateQueries({ queryKey: ["retail-promo-coupons"] });
    },
    onError: (e: any) => toast.error(e?.message || "Delete failed"),
  });

  const createGiftCard = useMutation({
    mutationFn: () =>
      api.post("/retail-promotions/gift-cards", {
        code: gcForm.code.trim() || undefined,
        initialBalance: Number(gcForm.initialBalance || 0),
        customerId: gcForm.customerId || undefined,
        expiresAt: gcForm.expiresAt || undefined,
        notes: gcForm.notes || undefined,
      }),
    onSuccess: () => {
      toast.success("Gift card issued.");
      setGcOpen(false);
      setGcForm({ code: "", initialBalance: "500", customerId: "", expiresAt: "", notes: "" });
      qc.invalidateQueries({ queryKey: ["retail-promo-gift-cards"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to issue gift card"),
  });

  const topupGiftCard = useMutation({
    mutationFn: () =>
      api.post(`/retail-promotions/gift-cards/${topupCard.id}/topup`, {
        amount: Number(topupAmount || 0),
      }),
    onSuccess: () => {
      toast.success("Gift card balance topped up.");
      setTopupCard(null);
      qc.invalidateQueries({ queryKey: ["retail-promo-gift-cards"] });
    },
    onError: (e: any) => toast.error(e?.message || "Top-up failed"),
  });

  const activeGiftBalance = giftCards
    .filter((g) => g.status === "active")
    .reduce((sum, g) => sum + Number(g.currentBalance || 0), 0);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <BreadcrumbNav className="mb-1" />

      <PageHeader
        title="Promotions, Coupons & Gift Cards"
        description="Manage customer discount plans, automatic POS rules, promo coupon codes, and stored-value gift cards."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4 border">
          <div className="text-[11px] font-bold uppercase text-muted-foreground">Discount Plans</div>
          <div className="text-2xl font-black font-mono mt-1">{plans.length}</div>
        </Card>
        <Card className="p-4 border">
          <div className="text-[11px] font-bold uppercase text-muted-foreground">Active Promos</div>
          <div className="text-2xl font-black font-mono text-emerald-600 mt-1">
            {discounts.filter((d) => d.isActive).length}
          </div>
        </Card>
        <Card className="p-4 border">
          <div className="text-[11px] font-bold uppercase text-muted-foreground">Retail Coupons</div>
          <div className="text-2xl font-black font-mono text-primary mt-1">{coupons.length}</div>
        </Card>
        <Card className="p-4 border">
          <div className="text-[11px] font-bold uppercase text-muted-foreground">Live Gift Card Liability</div>
          <div className="text-2xl font-black font-mono text-indigo-600 mt-1">
            {formatSystemAmount(activeGiftBalance)}
          </div>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="h-auto flex-wrap p-1 gap-1">
          <TabsTrigger value="plans" className="gap-1.5 text-xs font-bold h-9">
            <Users className="size-3.5" /> Discount Plans ({plans.length})
          </TabsTrigger>
          <TabsTrigger value="discounts" className="gap-1.5 text-xs font-bold h-9">
            <Percent className="size-3.5" /> Discounts ({discounts.length})
          </TabsTrigger>
          <TabsTrigger value="coupons" className="gap-1.5 text-xs font-bold h-9">
            <Tag className="size-3.5" /> Retail Coupons ({coupons.length})
          </TabsTrigger>
          <TabsTrigger value="gift-cards" className="gap-1.5 text-xs font-bold h-9">
            <Gift className="size-3.5" /> Gift Cards ({giftCards.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: DISCOUNT PLANS */}
        <TabsContent value="plans" className="space-y-3 mt-4">
          <div className="flex justify-end">
            {canCreatePlan && (
              <Button size="sm" className="h-9 gap-1.5 font-bold text-xs" onClick={() => setPlanOpen(true)}>
                <Plus className="size-4" /> New Discount Plan
              </Button>
            )}
          </div>
          <Card className="border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Plan Name</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-center">Members</TableHead>
                  <TableHead className="text-center">Linked Rules</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  {canDeletePlan && <TableHead className="text-right">Action</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {plansLoading ? (
                  <TableRow><TableCell colSpan={6} className="h-24 text-center text-muted-foreground">Loading...</TableCell></TableRow>
                ) : plans.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="h-24 text-center"><EmptyState compact title="No customer discount plans yet." description="Create VIP, Wholesale, or Staff tiers." /></TableCell></TableRow>
                ) : (
                  plans.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-bold text-xs">{p.name}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{p.description || "—"}</TableCell>
                      <TableCell className="text-center font-mono text-xs">{p.members?.length || 0}</TableCell>
                      <TableCell className="text-center font-mono text-xs">{p.promotions?.length || 0}</TableCell>
                      <TableCell className="text-center"><Badge variant={p.isActive ? "default" : "secondary"}>{p.isActive ? "Active" : "Paused"}</Badge></TableCell>
                      {canDeletePlan && (
                        <TableCell className="text-right">
                          <Button aria-label="Delete" variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={async () => await confirmAction(`Delete ${p.name}?`) && deletePlan.mutate(p.id)}>
                            <Trash2 className="size-3.5" />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        {/* TAB 2: DISCOUNTS */}
        <TabsContent value="discounts" className="space-y-3 mt-4">
          <div className="flex justify-end">
            {canCreateDiscount && (
              <Button size="sm" className="h-9 gap-1.5 font-bold text-xs" onClick={() => setDiscountOpen(true)}>
                <Plus className="size-4" /> New Discount Rule
              </Button>
            )}
          </div>
          <Card className="border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Rule Name</TableHead>
                  <TableHead>Mode</TableHead>
                  <TableHead>Offer</TableHead>
                  <TableHead>Applies To</TableHead>
                  <TableHead>Expiry</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  {canDeleteDiscount && <TableHead className="text-right">Action</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {discountsLoading ? (
                  <TableRow><TableCell colSpan={7} className="h-24 text-center text-muted-foreground">Loading...</TableCell></TableRow>
                ) : discounts.length === 0 ? (
                  <TableRow><TableCell colSpan={7} className="h-24 text-center"><EmptyState compact title="No automatic discounts configured." description="Automatic rules apply live at POS checkout." /></TableCell></TableRow>
                ) : (
                  discounts.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="font-bold text-xs">{d.name}</TableCell>
                      <TableCell className="text-xs capitalize">{d.mode === "plan" ? `Plan: ${d.discountPlan?.name || ""}` : "Automatic"}</TableCell>
                      <TableCell className="font-mono font-bold text-xs text-emerald-600">
                        {d.discountType === "fixed" ? formatSystemAmount(Number(d.discountValue)) : `${d.discountValue}% OFF`}
                      </TableCell>
                      <TableCell className="text-xs capitalize">{d.appliesTo}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{d.endsAt ? new Date(d.endsAt).toLocaleDateString() : "No end"}</TableCell>
                      <TableCell className="text-center"><Badge variant={d.isActive ? "default" : "secondary"}>{d.isActive ? "Active" : "Inactive"}</Badge></TableCell>
                      {canDeleteDiscount && (
                        <TableCell className="text-right">
                          <Button aria-label="Delete" variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={async () => await confirmAction(`Delete ${d.name}?`) && deleteDiscount.mutate(d.id)}>
                            <Trash2 className="size-3.5" />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        {/* TAB 3: RETAIL COUPONS */}
        <TabsContent value="coupons" className="space-y-3 mt-4">
          <div className="flex justify-end">
            {canCreateCoupon && (
              <Button size="sm" className="h-9 gap-1.5 font-bold text-xs" onClick={() => setCouponOpen(true)}>
                <Plus className="size-4" /> New Coupon Code
              </Button>
            )}
          </div>
          <Card className="border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Discount</TableHead>
                  <TableHead className="text-right">Min Basket</TableHead>
                  <TableHead className="text-center">Usage</TableHead>
                  <TableHead>Expires</TableHead>
                  {canDeleteCoupon && <TableHead className="text-right">Action</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {couponsLoading ? (
                  <TableRow><TableCell colSpan={7} className="h-24 text-center text-muted-foreground">Loading...</TableCell></TableRow>
                ) : coupons.length === 0 ? (
                  <TableRow><TableCell colSpan={7} className="h-24 text-center"><EmptyState compact title="No retail coupons created." description="Cashiers can apply active codes directly inside POS." /></TableCell></TableRow>
                ) : (
                  coupons.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-mono font-black text-xs text-primary">{c.code}</TableCell>
                      <TableCell className="text-xs font-medium">{c.name}</TableCell>
                      <TableCell className="font-mono font-bold text-xs text-emerald-600">
                        {c.discountType === "fixed" ? formatSystemAmount(Number(c.discountValue)) : `${c.discountValue}%`}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">{formatSystemAmount(Number(c.minPurchaseAmt || 0))}</TableCell>
                      <TableCell className="text-center font-mono text-xs">{c.usedCount || 0} / {c.maxUses ?? "∞"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{c.endsAt ? new Date(c.endsAt).toLocaleDateString() : "No expiry"}</TableCell>
                      {canDeleteCoupon && (
                        <TableCell className="text-right">
                          <Button aria-label="Delete" variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={async () => await confirmAction(`Delete coupon ${c.code}?`) && deleteCoupon.mutate(c.id)}>
                            <Trash2 className="size-3.5" />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        {/* TAB 4: GIFT CARDS */}
        <TabsContent value="gift-cards" className="space-y-3 mt-4">
          <div className="flex justify-between items-center">
            <p className="text-xs text-muted-foreground">
              {canCreateGiftCard ? "Full gift card code visibility enabled." : "Gift card codes are masked for counter security."}
            </p>
            {canCreateGiftCard && (
              <Button size="sm" className="h-9 gap-1.5 font-bold text-xs" onClick={() => setGcOpen(true)}>
                <Plus className="size-4" /> Issue Gift Card
              </Button>
            )}
          </div>
          <Card className="border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Card Code</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead className="text-right">Issued Value</TableHead>
                  <TableHead className="text-right">Remaining Balance</TableHead>
                  <TableHead>Expires</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  {canEditGiftCard && <TableHead className="text-right">Top-Up</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {gcLoading ? (
                  <TableRow><TableCell colSpan={7} className="h-24 text-center text-muted-foreground">Loading...</TableCell></TableRow>
                ) : giftCards.length === 0 ? (
                  <TableRow><TableCell colSpan={7} className="h-24 text-center"><EmptyState compact title="No gift cards issued." description="" /></TableCell></TableRow>
                ) : (
                  giftCards.map((g) => (
                    <TableRow key={g.id}>
                      <TableCell className="font-mono font-bold text-xs">{g.code}</TableCell>
                      <TableCell className="text-xs">{g.customer?.name || "Bearer / Walk-in"}</TableCell>
                      <TableCell className="text-right font-mono text-xs">{formatSystemAmount(Number(g.initialBalance || 0))}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-xs text-emerald-600">{formatSystemAmount(Number(g.currentBalance || 0))}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{g.expiresAt ? new Date(g.expiresAt).toLocaleDateString() : "Never"}</TableCell>
                      <TableCell className="text-center"><Badge variant={g.status === "active" ? "default" : "secondary"} className="uppercase text-[10px]">{g.status}</Badge></TableCell>
                      {canEditGiftCard && (
                        <TableCell className="text-right">
                          <Button variant="outline" size="sm" className="h-8 text-xs gap-1" onClick={() => { setTopupCard(g); setTopupAmount("250"); }}>
                            <Wallet className="size-3.5" /> Top Up
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>
      </Tabs>

      {/* PLAN DIALOG */}
      <Dialog open={planOpen} onOpenChange={setPlanOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Create Discount Plan</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1"><Label className="text-xs font-bold">Plan Name *</Label><Input value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} placeholder="VIP Gold Tier" className="h-10" /></div>
            <div className="space-y-1"><Label className="text-xs font-bold">Description</Label><Input value={planForm.description} onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })} placeholder="10% automatic member savings" className="h-10" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPlanOpen(false)}>Cancel</Button>
            <Button disabled={createPlan.isPending || !planForm.name.trim()} onClick={() => createPlan.mutate()}>Save Plan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DISCOUNT DIALOG */}
      <Dialog open={discountOpen} onOpenChange={setDiscountOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Create Promotion Rule</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1"><Label className="text-xs font-bold">Promotion Name *</Label><Input value={discountForm.name} onChange={(e) => setDiscountForm({ ...discountForm, name: e.target.value })} placeholder="Weekend 15% Off" className="h-10" /></div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Trigger Mode</Label>
                <Select value={discountForm.mode} onValueChange={(v) => setDiscountForm({ ...discountForm, mode: v })}>
                  <SelectTrigger className="h-10 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="automatic" className="text-xs">Automatic (All Customers)</SelectItem>
                    <SelectItem value="plan" className="text-xs">Discount Plan Members</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Discount Type</Label>
                <Select value={discountForm.discountType} onValueChange={(v) => setDiscountForm({ ...discountForm, discountType: v })}>
                  <SelectTrigger className="h-10 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percentage" className="text-xs">Percentage (%)</SelectItem>
                    <SelectItem value="fixed" className="text-xs">Fixed Amount</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {discountForm.mode === "plan" && (
              <div className="space-y-1">
                <Label className="text-xs font-bold">Linked Discount Plan</Label>
                <Select value={discountForm.discountPlanId} onValueChange={(v) => setDiscountForm({ ...discountForm, discountPlanId: v })}>
                  <SelectTrigger className="h-10 text-xs"><SelectValue placeholder="Choose plan" /></SelectTrigger>
                  <SelectContent>
                    {plans.map((p) => <SelectItem key={p.id} value={p.id} className="text-xs">{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1"><Label className="text-xs font-bold">Value *</Label><Input type="number" value={discountForm.discountValue} onChange={(e) => setDiscountForm({ ...discountForm, discountValue: e.target.value })} className="h-10 font-mono" /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Min Qty</Label><Input type="number" min="1" value={discountForm.minQuantity} onChange={(e) => setDiscountForm({ ...discountForm, minQuantity: e.target.value })} className="h-10 font-mono" /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">End Date</Label><DatePickerInput value={discountForm.endsAt} onChange={(e) => setDiscountForm({ ...discountForm, endsAt: e.target.value })} className="h-10" /></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDiscountOpen(false)}>Cancel</Button>
            <Button disabled={createDiscount.isPending || !discountForm.name.trim()} onClick={() => createDiscount.mutate()}>Save Rule</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* COUPON DIALOG */}
      <Dialog open={couponOpen} onOpenChange={setCouponOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Create Retail Coupon</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1"><Label className="text-xs font-bold">Code *</Label><Input value={couponForm.code} onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })} placeholder="WELCOME10" className="h-10 font-mono uppercase" /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Label</Label><Input value={couponForm.name} onChange={(e) => setCouponForm({ ...couponForm, name: e.target.value })} placeholder="Welcome Offer" className="h-10" /></div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Type</Label>
                <Select value={couponForm.discountType} onValueChange={(v) => setCouponForm({ ...couponForm, discountType: v })}>
                  <SelectTrigger className="h-10 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percentage" className="text-xs">Percent (%)</SelectItem>
                    <SelectItem value="fixed" className="text-xs">Fixed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label className="text-xs font-bold">Value *</Label><Input type="number" value={couponForm.discountValue} onChange={(e) => setCouponForm({ ...couponForm, discountValue: e.target.value })} className="h-10 font-mono" /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Max Uses</Label><Input type="number" value={couponForm.maxUses} onChange={(e) => setCouponForm({ ...couponForm, maxUses: e.target.value })} placeholder="∞" className="h-10 font-mono" /></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1"><Label className="text-xs font-bold">Min Purchase</Label><Input type="number" value={couponForm.minPurchaseAmt} onChange={(e) => setCouponForm({ ...couponForm, minPurchaseAmt: e.target.value })} className="h-10 font-mono" /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Expiry Date</Label><DatePickerInput value={couponForm.endsAt} onChange={(e) => setCouponForm({ ...couponForm, endsAt: e.target.value })} className="h-10" /></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCouponOpen(false)}>Cancel</Button>
            <Button disabled={createCoupon.isPending || !couponForm.code.trim()} onClick={() => createCoupon.mutate()}>Create Coupon</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* GIFT CARD DIALOG */}
      <Dialog open={gcOpen} onOpenChange={setGcOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Issue Stored-Value Gift Card</DialogTitle>
            <DialogDescription className="text-xs">Leave code blank to auto-generate a secure 12-character card code.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1"><Label className="text-xs font-bold">Card Code (Optional)</Label><Input value={gcForm.code} onChange={(e) => setGcForm({ ...gcForm, code: e.target.value.toUpperCase() })} placeholder="Auto-generated" className="h-10 font-mono" /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Initial Balance *</Label><Input type="number" min="1" value={gcForm.initialBalance} onChange={(e) => setGcForm({ ...gcForm, initialBalance: e.target.value })} className="h-10 font-mono font-bold" /></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Customer (Optional)</Label>
                <Select value={gcForm.customerId || "__bearer__"} onValueChange={(v) => setGcForm({ ...gcForm, customerId: v === "__bearer__" ? "" : v })}>
                  <SelectTrigger className="h-10 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__bearer__" className="text-xs">Bearer / Any Customer</SelectItem>
                    {customers.map((c) => <SelectItem key={c.id} value={c.id} className="text-xs">{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label className="text-xs font-bold">Expiry Date</Label><DatePickerInput value={gcForm.expiresAt} onChange={(e) => setGcForm({ ...gcForm, expiresAt: e.target.value })} className="h-10" /></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGcOpen(false)}>Cancel</Button>
            <Button disabled={createGiftCard.isPending} onClick={() => createGiftCard.mutate()}>Issue Card</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* GIFT CARD TOP-UP */}
      <Dialog open={!!topupCard} onOpenChange={(o) => !o && setTopupCard(null)}>
        <DialogContent className="sm:max-w-xs">
          <DialogHeader><DialogTitle>Top Up Gift Card {topupCard?.code}</DialogTitle></DialogHeader>
          <div className="space-y-2 py-2">
            <Label className="text-xs font-bold">Amount to Add</Label>
            <Input type="number" min="1" value={topupAmount} onChange={(e) => setTopupAmount(e.target.value)} className="h-11 font-mono font-bold" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTopupCard(null)}>Cancel</Button>
            <Button disabled={topupGiftCard.isPending} onClick={() => topupGiftCard.mutate()}>Add Funds</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
