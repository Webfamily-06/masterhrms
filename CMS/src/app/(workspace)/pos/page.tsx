'use client';

import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, formatInventoryError } from "@/lib/api";
import { getSocketClient } from "@/lib/socket";
import { useSession, useCurrentProfile } from "@/lib/session";
import { usePermissions } from "@/lib/permissions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { PlanGuard } from "@/components/plan-guard";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";
import { formatSystemAmount } from "@/lib/currency";
import { generateBarcodeSvg, playScannerBeep } from "@/lib/barcode";
import {
  printThermalReceipt,
  triggerCashDrawerKick,
  openThermalPrintWindow,
} from "@/lib/qz-print";
import { DEFAULT_TEMPLATE_CONFIG, normalizePosReceiptRecord } from "@/components/invoice-templates/types";
import { useInvoiceTemplateSettings } from "@/components/invoice-templates/use-invoice-template-settings";
import { ReceiptTemplateRenderer, buildThemedThermalReceiptHtml } from "@/components/invoice-templates/receipt-template-renderer";
import { resolveActivePrimaryHex } from "@/components/proposals/download-proposal-pdf";
import { PosV2CheckoutModal, type CheckoutConfirmPayload } from "@/components/pos/pos-v2-checkout-modal";
import { PosV2MoreDrawer, type MoreToolId } from "@/components/pos/pos-v2-more-drawer";
import { PosV2ModifiersBar } from "@/components/pos/pos-v2-modifiers-bar";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  ShoppingCart,
  Monitor,
  Plus,
  Minus,
  Printer,
  Search,
  Package,
  Loader2,
  Receipt,
  History,
  Barcode,
  PauseCircle,
  BarChart3,
  X,
  Keyboard,
  Wifi,
  WifiOff,
  Camera,
  Download,
  CheckCircle2,
  ScanLine,
  CreditCard,
  Banknote,
  Store,
  Lock,
  Wrench,
  Split,
  Trash2,
  Filter,
} from "lucide-react";
import type { Product } from "../products/page";

export type CartItem = {
  id: string;
  name: string;
  sku?: string;
  hsn_sac?: string;
  unit?: string;
  price: number;
  qty: number;
  quantity?: number;
  gst_rate: number;
  stock?: number;
  image?: string;
};

export type PosSale = {
  id: string;
  receiptNo: string;
  customer: string;
  customerName?: string;
  customerGstin?: string;
  paymentMode: string;
  paymentStatus?: string;
  items: CartItem[];
  subtotal: number;
  discountPct?: number;
  discountAmt: number;
  taxMode?: "igst" | "sgst_cgst";
  taxBase?: number;
  igst: number;
  cgst: number;
  sgst: number;
  total: number;
  paidAmount?: number;
  cashier?: string;
  date: string;
  completedAt?: string;
};

export type HeldOrder = {
  id: string;
  name: string;
  label?: string;
  savedAt: string;
  heldAt?: string;
  customer: string;
  customerName?: string;
  cart: CartItem[];
  items?: CartItem[];
  paymentMode?: string;
  taxMode?: "igst" | "sgst_cgst";
  discountPct?: number;
};

function fmt(n: number, cfg?: any): string {
  return formatSystemAmount(n, cfg);
}

function computeLocalTax(base: number, discountAmt: number, taxMode: "igst" | "sgst_cgst", items: CartItem[]) {
  const discounted = Math.max(0, base - discountAmt);
  let igst = 0;
  let cgst = 0;
  let sgst = 0;
  const totalQty = items.reduce((s, i) => s + i.qty, 0) || 1;

  items.forEach((item) => {
    const itemNet = Math.max(0, item.price * item.qty - (item.qty / totalQty) * discountAmt);
    const rate = Number(item.gst_rate || 0);
    if (taxMode === "igst") {
      igst += Math.round(itemNet * (rate / 100) * 100) / 100;
    } else {
      cgst += Math.round(itemNet * (rate / 2 / 100) * 100) / 100;
      sgst += Math.round(itemNet * (rate / 2 / 100) * 100) / 100;
    }
  });
  const totalTax = Math.round((taxMode === "igst" ? igst : cgst + sgst) * 100) / 100;
  return {
    igst: Math.round(igst * 100) / 100,
    cgst: Math.round(cgst * 100) / 100,
    sgst: Math.round(sgst * 100) / 100,
    totalTax,
    total: Math.round((discounted + totalTax) * 100) / 100,
  };
}

function PosPage() {
  const qc = useQueryClient();
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const { hasPermission } = usePermissions();
  const tenantId = profile?.tenant_id || "default";

  const [cart, setCart] = useState<CartItem[]>([]);
  const [flashedLineId, setFlashedLineId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  // Store & Terminal Selection
  const [selectedStoreId, setSelectedStoreId] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    return localStorage.getItem("masterhrms_active_store_id") || "";
  });
  const [selectedTerminalId, setSelectedTerminalId] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    return localStorage.getItem("masterhrms_default_terminal_id") || "";
  });

  // Modifiers State
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerGstin, setCustomerGstin] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [discountPct, setDiscountPct] = useState(0);
  const [giftCardId, setGiftCardId] = useState("");
  const [giftCardCode, setGiftCardCode] = useState("");
  const [shippingAmt, setShippingAmt] = useState(0);
  const [roundOffEnabled, setRoundOffEnabled] = useState(false);
  const [taxMode, setTaxMode] = useState<"igst" | "sgst_cgst">("sgst_cgst");

  // Modals & Drawers
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutInitialTab, setCheckoutInitialTab] = useState<"cash" | "card" | "split">("cash");
  const [moreDrawerOpen, setMoreDrawerOpen] = useState(false);
  const [moreInitialTool, setMoreInitialTool] = useState<MoreToolId>("menu");
  const [isTillLocked, setIsTillLocked] = useState(false);
  const [unlockPin, setUnlockPin] = useState("");
  const [unlockBusy, setUnlockBusy] = useState(false);

  const [lastReceipt, setLastReceipt] = useState<PosSale | null>(null);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [receiptPaperSize, setReceiptPaperSize] = useState<"80mm" | "58mm">("80mm");
  const { data: templateSettings } = useInvoiceTemplateSettings();
  const effectivePaperSize = templateSettings?.config?.receiptPaperWidth || receiptPaperSize;

  const [isHeldOpen, setIsHeldOpen] = useState(false);
  const [holdName, setHoldName] = useState("");
  const [barcodeInput, setBarcodeInput] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const discountInputRef = useRef<HTMLInputElement>(null);

  // Barcode Scanner Modal
  const [isScannerModalOpen, setIsScannerModalOpen] = useState(false);
  const scannerModalInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (isScannerModalOpen) {
      const t = setTimeout(() => scannerModalInputRef.current?.focus(), 80);
      return () => clearTimeout(t);
    }
  }, [isScannerModalOpen]);

  // Barcode Label Studio Modal
  const [isBarcodeStudioOpen, setIsBarcodeStudioOpen] = useState(false);
  const [selectedBarcodeProduct, setSelectedBarcodeProduct] = useState<string>("all");
  const [barcodeCopies, setBarcodeCopies] = useState<number>(24);
  const [showPriceOnLabel, setShowPriceOnLabel] = useState<boolean>(true);
  const [showStoreOnLabel, setShowStoreOnLabel] = useState<boolean>(true);

  // Camera Scanner
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);

  // Offline Queue
  const [isOnline, setIsOnline] = useState(typeof navigator !== "undefined" ? navigator.onLine : true);
  const [offlineQueue, setOfflineQueue] = useState<PosSale[]>(() => {
    try {
      const stored = localStorage.getItem(`pos_offline_sales_${tenantId}`);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  // Register Shift Modals
  const [isRegisterOpenModalOpen, setIsRegisterOpenModalOpen] = useState(false);
  const [isRegisterCloseModalOpen, setIsRegisterCloseModalOpen] = useState(false);
  const [openingFloatInput, setOpeningFloatInput] = useState("1000");
  const [actualCashInput, setActualCashInput] = useState("");
  const [shiftCloseNotes, setShiftCloseNotes] = useState("");

  // Load Stores & Terminals
  const { data: myStoresData } = useQuery({
    queryKey: ["pos-my-stores", tenantId],
    queryFn: async () => {
      try {
        return await api.get<any>("/stores/mine");
      } catch {
        return { stores: [] };
      }
    },
    staleTime: 60000,
  });

  const { data: terminals = [] } = useQuery<any[]>({
    queryKey: ["pos-terminals", tenantId, selectedStoreId],
    queryFn: async () => {
      try {
        const res = await api.get<any>("/sales/registers");
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
    staleTime: 60000,
  });

  const storesList: any[] = myStoresData?.stores || [];
  const activeStore = storesList.find((s) => s.id === selectedStoreId) || storesList[0] || null;
  const activeTerminal = terminals.find((t) => t.id === selectedTerminalId) || terminals[0] || null;

  const { data: shiftStatus, refetch: refetchShift } = useQuery({
    queryKey: ["pos-register-shift", tenantId, activeTerminal?.id],
    queryFn: async () => {
      try {
        const res = await api.get("/sales/register/current");
        return res || { isOpen: false };
      } catch {
        return { isOpen: false };
      }
    },
  });

  const { data: sysConfig } = useQuery({
    queryKey: ["pos-tenant-settings"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/v1/settings/effective");
        return res?.settings || res || null;
      } catch {
        return null;
      }
    },
    staleTime: 120000,
  });

  const { data: dbCategories = [] } = useQuery({
    queryKey: ["pos-db-categories", tenantId],
    queryFn: async () => {
      try {
        const res = await api.get("/products/categories");
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
  });

  const categoryImageMap = useMemo(() => {
    const map: Record<string, string> = {};
    (dbCategories as any[]).forEach((cat: any) => {
      if (cat?.name) map[cat.name] = cat.image || "/images/no-image.webp";
    });
    return map;
  }, [dbCategories]);

  // Load Products purely from canonical /api/products (zero legacy /cms/pages fallbacks)
  const { data: products = [], isLoading: productsLoading } = useQuery<Product[]>({
    queryKey: ["pos-products-catalog", tenantId, activeStore?.id],
    queryFn: async () => {
      try {
        const relProducts = await api.get<any>("/products");
        const arr = Array.isArray(relProducts) ? relProducts : Array.isArray(relProducts?.data) ? relProducts.data : [];
        const mapped = arr.map((item: any) => ({
          id: item.id,
          name: item.name,
          price: Number(item.salePrice ?? item.price ?? 0),
          stock: Number(item.quantity ?? item.stock ?? 0),
          sku: item.sku || `PRD-${String(item.id).slice(0, 6)}`,
          hsn_sac: item.hsn_sac || "8471",
          gst_rate: Number(item.taxRate ?? item.gst_rate ?? 0),
          unit: item.unit || "Pcs",
          low_stock_threshold: Number(item.lowStockThreshold ?? 5),
          category: item.categoryName || item.category?.name || (typeof item.category === "string" ? item.category : "General"),
          description: item.shortDescription || item.description || "",
          salePrice: Number(item.salePrice ?? item.price ?? 0),
          image: item.image || "/images/no-image.webp",
        })) as Product[];
        try {
          localStorage.setItem(`pos_offline_catalog_${tenantId}`, JSON.stringify(mapped));
        } catch {}
        return mapped;
      } catch {
        try {
          const cached = localStorage.getItem(`pos_offline_catalog_${tenantId}`);
          if (cached) return JSON.parse(cached);
        } catch {}
        return [];
      }
    },
  });

  // Sales History from canonical /api/sales
  const { data: salesHistory = [] } = useQuery<PosSale[]>({
    queryKey: ["pos-sales", tenantId, activeStore?.id],
    queryFn: async () => {
      try {
        const res: any = await api.get("/sales?type=pos&limit=50");
        const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
        try {
          localStorage.setItem(`pos_cached_sales_${tenantId}`, JSON.stringify(list));
        } catch {}
        return list as PosSale[];
      } catch {
        try {
          const cached = localStorage.getItem(`pos_cached_sales_${tenantId}`);
          if (cached) return JSON.parse(cached);
        } catch {}
        return [] as PosSale[];
      }
    },
  });

  // Held orders from canonical /api/sales/held
  const { data: heldOrders = [] } = useQuery<HeldOrder[]>({
    queryKey: ["pos-held", tenantId],
    queryFn: async () => {
      try {
        const res = await api.get("/sales/held");
        return Array.isArray(res) ? (res as HeldOrder[]) : [];
      } catch {
        return [] as HeldOrder[];
      }
    },
  });

  // Live Pre-Checkout Server Evaluation (/api/sales/validate-cart)
  const { data: cartEvaluation } = useQuery({
    queryKey: [
      "pos-validate-cart",
      cart.map((c) => `${c.id}:${c.qty}:${c.price}`).join(","),
      customerId,
      couponCode,
      giftCardId,
      giftCardCode,
      discountPct,
      shippingAmt,
      roundOffEnabled,
      activeStore?.warehouseId,
    ],
    queryFn: async () => {
      if (cart.length === 0 || !isOnline) return null;
      try {
        return await api.post<any>("/sales/validate-cart", {
          warehouseId: activeStore?.warehouseId || undefined,
          customerId: customerId || undefined,
          items: cart.map((c) => ({
            productId: c.id,
            quantity: c.qty,
            unitPrice: c.price,
            taxRate: c.gst_rate,
          })),
          couponCode: couponCode || undefined,
          giftCardId: giftCardId || undefined,
          giftCardCode: giftCardCode || undefined,
          manualDiscountPct: discountPct,
          shippingAmt,
          roundOffEnabled,
        });
      } catch {
        return null;
      }
    },
    enabled: cart.length > 0 && isOnline,
  });

  // Sync offline sales using canonical /api/sales/sync-offline
  const syncOfflineQueue = useCallback(async () => {
    try {
      const stored = localStorage.getItem(`pos_offline_sales_${tenantId}`);
      const queue: PosSale[] = stored ? JSON.parse(stored) : [];
      if (queue.length === 0) return;
      toast.info(`Syncing ${queue.length} offline sale(s) to server...`);
      const res: any = await api.post("/sales/sync-offline", {
        sales: queue.map((s) => ({
          offlineId: s.id,
          invoiceNo: s.receiptNo,
          customerName: s.customer,
          paymentMethod: s.paymentMode,
          total: s.total,
          tax: (s.igst || 0) + (s.cgst || 0) + (s.sgst || 0),
          discount: s.discountAmt || 0,
          items: s.items.map((it) => ({
            productId: it.id,
            productName: it.name,
            quantity: it.qty,
            unitPrice: it.price,
          })),
        })),
      });
      if (!res?.failedCount) {
        localStorage.removeItem(`pos_offline_sales_${tenantId}`);
        setOfflineQueue([]);
        toast.success(`Synced ${res?.syncedCount ?? queue.length} offline sale(s)!`);
      } else {
        toast.warning(`${res.syncedCount} synced, ${res.failedCount} failed.`);
      }
      qc.invalidateQueries({ queryKey: ["pos-sales", tenantId] });
      qc.invalidateQueries({ queryKey: ["pos-products-catalog", tenantId] });
    } catch (err: any) {
      toast.error(err?.message || "Offline sync failed");
    }
  }, [tenantId, qc]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      toast.success("Network connection restored!");
      syncOfflineQueue();
    };
    const handleOffline = () => {
      setIsOnline(false);
      toast.warning("Offline mode active. Sales will queue locally.");
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [syncOfflineQueue]);

  // Checkout Mutation -> canonical POST /api/sales
  const checkoutMutation = useMutation({
    mutationFn: async (payload: any) => api.post<any>("/sales", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pos-sales", tenantId] });
      qc.invalidateQueries({ queryKey: ["pos-products-catalog", tenantId] });
      qc.invalidateQueries({ queryKey: ["pos-register-shift"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["pos-v2-gift-cards"] });
    },
    onError: (e: any) => toast.error(formatInventoryError(e, "POS checkout failed")),
  });

  const addToCart = useCallback((p: Product) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.id === p.id);
      if (existing) {
        return prev.map((i) => (i.id === p.id ? { ...i, qty: i.qty + 1 } : i));
      }
      const itemPrice = Number((p as any).salePrice ?? p.price ?? 0);
      const itemTax = Number((p as any).taxRate ?? p.gst_rate ?? 0);
      return [
        ...prev,
        {
          id: p.id,
          name: p.name,
          price: itemPrice,
          qty: 1,
          gst_rate: itemTax,
          hsn_sac: p.hsn_sac || "8471",
          unit: p.unit || "Pcs",
          sku: p.sku,
          image: (p as any).image || "/images/no-image.webp",
        },
      ];
    });
    setFlashedLineId(p.id);
    setTimeout(() => setFlashedLineId((curr) => (curr === p.id ? null : curr)), 450);
  }, []);

  const handleBarcodeSearch = useCallback(
    (skuQuery: string) => {
      const trimmed = skuQuery.trim().toUpperCase();
      if (!trimmed) return;
      const product = products.find(
        (p) =>
          (p.sku && p.sku.toUpperCase() === trimmed) ||
          (p.id && p.id.toUpperCase() === trimmed) ||
          (p.name && p.name.toUpperCase().includes(trimmed))
      );
      if (product) {
        playScannerBeep();
        addToCart(product);
        toast.success(`Scanned & added "${product.name}"`);
      } else {
        toast.error(`No product found for Barcode/SKU: "${trimmed}"`);
      }
      setBarcodeInput("");
    },
    [products, addToCart]
  );

  // Comprehensive Keyboard Engine (/, F2, F3, F4, F8, F9, ?, Esc + USB Barcode Burst)
  useEffect(() => {
    let keyBuffer = "";
    let lastTime = 0;

    function onGlobalKeyDown(e: KeyboardEvent) {
      if (isTillLocked) return;

      const target = e.target as HTMLElement;
      const inInput = target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable;

      if (e.key === "F2" || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b")) {
        e.preventDefault();
        setIsScannerModalOpen(true);
        return;
      }
      if (e.key === "F3") {
        e.preventDefault();
        discountInputRef.current?.focus();
        discountInputRef.current?.select();
        return;
      }
      if (e.key === "F4") {
        e.preventDefault();
        if (cart.length > 0) setIsHeldOpen(true);
        return;
      }
      if (e.key === "F8") {
        e.preventDefault();
        if (cart.length > 0) {
          setCheckoutInitialTab("cash");
          setCheckoutOpen(true);
        }
        return;
      }
      if (e.key === "F9") {
        e.preventDefault();
        if (cart.length > 0) {
          setCheckoutInitialTab("split");
          setCheckoutOpen(true);
        }
        return;
      }
      if (!inInput && e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (!inInput && e.key === "?") {
        e.preventDefault();
        setMoreInitialTool("shortcuts");
        setMoreDrawerOpen(true);
        return;
      }
      if (e.key === "Escape") {
        if (search) setSearch("");
        return;
      }

      if (inInput) return;

      const now = Date.now();
      if (now - lastTime > 120) keyBuffer = "";
      lastTime = now;

      if (e.key === "Enter") {
        if (keyBuffer.length >= 3) {
          e.preventDefault();
          handleBarcodeSearch(keyBuffer);
          keyBuffer = "";
        }
      } else if (e.key.length === 1) {
        keyBuffer += e.key;
      }
    }

    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  }, [handleBarcodeSearch, cart.length, isTillLocked, search]);

  // Socket.IO live stock & sales sync
  useEffect(() => {
    const socket = getSocketClient();
    function onInventoryUpdated(payload: any) {
      if (payload?.items && Array.isArray(payload.items)) {
        qc.setQueryData<Product[]>(["pos-products-catalog", tenantId, activeStore?.id], (old) => {
          if (!old) return old;
          const map = new Map(payload.items.map((i: any) => [i.productId, i.quantityDecremented || 1]));
          return old.map((p) => {
            const dec = map.get(p.id);
            return dec !== undefined ? { ...p, stock: Math.max(0, p.stock - Number(dec)) } : p;
          });
        });
      }
    }
    function onRefreshSales() {
      qc.invalidateQueries({ queryKey: ["pos-sales", tenantId] });
      qc.invalidateQueries({ queryKey: ["pos-held", tenantId] });
    }
    socket.on("inventory:stock_updated", onInventoryUpdated);
    socket.on("pos:sale_created", onRefreshSales);
    socket.on("pos:held_updated", onRefreshSales);
    return () => {
      socket.off("inventory:stock_updated", onInventoryUpdated);
      socket.off("pos:sale_created", onRefreshSales);
      socket.off("pos:held_updated", onRefreshSales);
    };
  }, [tenantId, activeStore?.id, qc]);

  // Pricing Calculations (prefer server cartEvaluation when online, fallback seamlessly to local math)
  const localSubtotal = useMemo(() => Math.round(cart.reduce((s, i) => s + i.price * i.qty, 0) * 100) / 100, [cart]);
  const localDiscountAmt = Math.round(localSubtotal * (discountPct / 100) * 100) / 100;
  const localTax = useMemo(
    () => (cart.length ? computeLocalTax(localSubtotal, localDiscountAmt, taxMode, cart) : { igst: 0, cgst: 0, sgst: 0, totalTax: 0, total: 0 }),
    [cart, localSubtotal, localDiscountAmt, taxMode]
  );

  const subtotal = cartEvaluation?.subtotal ?? localSubtotal;
  const totalDiscount = cartEvaluation?.totalDiscount ?? localDiscountAmt;
  const totalTax = cartEvaluation?.taxAmount ?? localTax.totalTax;
  const giftCardApplied = cartEvaluation?.giftCardApplied ?? 0;
  const roundOffAmt = cartEvaluation?.roundOff ?? 0;
  const grandTotal = cartEvaluation?.grandTotal ?? Math.round((localTax.total + shippingAmt) * 100) / 100;
  const amountDue = cartEvaluation?.amountDue ?? Math.max(0, Math.round((grandTotal - giftCardApplied) * 100) / 100);

  // Dual-Screen Customer Display BroadcastChannel + Socket.IO (preserved 100%!)
  useEffect(() => {
    const payload = {
      type: "CART_UPDATE",
      cart,
      subtotal,
      discountAmt: totalDiscount,
      tax: { igst: localTax.igst, cgst: localTax.cgst, sgst: localTax.sgst, total: grandTotal },
      total: grandTotal,
      customerName: customerName || "Walk-in Customer",
      currency: sysConfig?.currency || "INR",
    };
    try {
      const channel = new BroadcastChannel("stocky_pos_display");
      channel.postMessage(payload);
      channel.close();
    } catch {}
    try {
      const socket = getSocketClient();
      if (socket.connected) socket.emit("pos:cart_update", { tenantId, ...payload });
    } catch {}
  }, [cart, subtotal, totalDiscount, localTax, grandTotal, customerName, tenantId, sysConfig?.currency]);

  function updateQty(id: string, delta: number) {
    setCart((prev) =>
      prev
        .map((i) => (i.id === id ? { ...i, qty: Number((i.qty + delta).toFixed(3)) } : i))
        .filter((i) => i.qty > 0)
    );
  }

  function setDirectQty(id: string, qty: number) {
    setCart((prev) =>
      prev.map((i) => (i.id === id ? { ...i, qty: Math.max(0.001, Number(Number(qty).toFixed(3))) } : i))
    );
  }

  function clearCartAndModifiers() {
    setCart([]);
    setCustomerId("");
    setCustomerName("");
    setCustomerGstin("");
    setDeliveryAddress("");
    setCouponCode("");
    setDiscountPct(0);
    setGiftCardId("");
    setGiftCardCode("");
    setShippingAmt(0);
  }

  async function handleConfirmCheckout(checkout: CheckoutConfirmPayload): Promise<void> {
    if (cart.length === 0) {
      toast.error("Cart is empty");
      return;
    }
    const receiptNo = `POS-${Math.floor(100000 + Math.random() * 900000)}`;
    const salePreview: PosSale = {
      id: `SALE-${Date.now()}`,
      receiptNo,
      customer: customerName || "Walk-in Customer",
      customerGstin: customerGstin || undefined,
      paymentMode: checkout.paymentMode,
      items: cart,
      subtotal,
      discountPct,
      discountAmt: totalDiscount,
      taxMode,
      igst: taxMode === "igst" ? totalTax : 0,
      cgst: taxMode === "sgst_cgst" ? Math.round((totalTax / 2) * 100) / 100 : 0,
      sgst: taxMode === "sgst_cgst" ? Math.round((totalTax / 2) * 100) / 100 : 0,
      total: grandTotal,
      paidAmount: checkout.paidAmount + giftCardApplied,
      cashier: profile?.full_name || profile?.email || "Cashier",
      date: new Date().toLocaleString(),
    };

    if (checkout.paymentMode.toLowerCase().includes("cash")) {
      try {
        triggerCashDrawerKick();
      } catch {}
    }

    if (!isOnline) {
      const updatedQueue = [salePreview, ...offlineQueue];
      setOfflineQueue(updatedQueue);
      localStorage.setItem(`pos_offline_sales_${tenantId}`, JSON.stringify(updatedQueue));
      setLastReceipt(salePreview);
      setCheckoutOpen(false);
      setIsReceiptOpen(true);
      clearCartAndModifiers();
      toast.warning(`Offline: Sale ${receiptNo} cached locally for sync.`);
      return;
    }

    try {
      const res = await checkoutMutation.mutateAsync({
        type: "pos",
        channel: "pos",
        receiptNo,
        storeId: activeStore?.id || undefined,
        warehouseId: activeStore?.warehouseId || undefined,
        registerId: activeTerminal?.id || undefined,
        shiftId: shiftStatus?.shift?.id || undefined,
        customerId: customerId || undefined,
        customerName: customerName || "Walk-in Customer",
        customerGstin: customerGstin || undefined,
        deliveryAddress: deliveryAddress || undefined,
        paymentMode: checkout.paymentMode,
        payments: checkout.payments,
        paidAmount: checkout.paidAmount,
        subtotal,
        discountPct,
        discountAmt: totalDiscount,
        taxMode,
        cgst: salePreview.cgst,
        sgst: salePreview.sgst,
        igst: salePreview.igst,
        total: grandTotal,
        shippingAmt,
        roundOff: roundOffAmt,
        couponCode: couponCode || undefined,
        couponDiscount: cartEvaluation?.couponDiscount || 0,
        giftCardId: cartEvaluation?.giftCard?.id || giftCardId || undefined,
        giftCardCode: giftCardCode || undefined,
        giftCardAmt: giftCardApplied,
        appliedPromotions: cartEvaluation?.appliedPromotions || undefined,
        items: cart,
      });

      const finalReceiptNo = res?.receiptNo || receiptNo;
      setLastReceipt({ ...salePreview, id: res?.sale?.id || salePreview.id, receiptNo: finalReceiptNo });
      setCheckoutOpen(false);
      setIsReceiptOpen(true);
      clearCartAndModifiers();
      toast.success(`Sale ${finalReceiptNo} completed (${fmt(grandTotal, sysConfig)})`);
      try {
        const ch = new BroadcastChannel("stocky_pos_display");
        ch.postMessage({ type: "SALE_COMPLETED", receiptNo: finalReceiptNo });
        ch.close();
      } catch {}
    } catch {
      // Error surfaced by checkoutMutation.onError
    }
  }

  async function holdOrder() {
    if (cart.length === 0) return toast.error("Cart is empty");
    try {
      await api.post("/sales/held", {
        label: holdName || `Order #${heldOrders.length + 1}`,
        customerName: customerName || "Walk-in Customer",
        cart,
      });
      qc.invalidateQueries({ queryKey: ["pos-held", tenantId] });
      clearCartAndModifiers();
      setHoldName("");
      setIsHeldOpen(false);
      toast.success("Order parked on register.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to park order");
    }
  }

  async function deleteHeldOrder(id: string) {
    try {
      await api.delete(`/sales/held/${id}`);
      qc.invalidateQueries({ queryKey: ["pos-held", tenantId] });
      toast.success("Held order removed.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to remove held order");
    }
  }

  function recallHeldOrder(h: HeldOrder) {
    setCart(Array.isArray(h.cart) ? h.cart : Array.isArray(h.items) ? h.items : []);
    setCustomerName(h.customer || h.customerName || "");
    deleteHeldOrder(h.id);
    toast.success(`Recalled "${h.name || h.label}"`);
  }

  async function handleOpenShift() {
    try {
      const floatAmt = Number(openingFloatInput || 0);
      await api.post("/sales/register/open", {
        registerId: activeTerminal?.id || undefined,
        openingFloat: floatAmt,
        notes: "Shift opened from POS v2 terminal",
      });
      toast.success(`Shift opened with float ${fmt(floatAmt, sysConfig)}`);
      refetchShift();
      setIsRegisterOpenModalOpen(false);
    } catch (err: any) {
      toast.error(err?.message || "Failed to open register shift");
    }
  }

  async function handleCloseShift() {
    try {
      const counted = Number(actualCashInput || 0);
      const res: any = await api.post("/sales/register/close", {
        actualCash: counted,
        notes: shiftCloseNotes,
      });
      toast.success(res?.message || "Shift closed and reconciled.");
      setActualCashInput("");
      setShiftCloseNotes("");
      setIsRegisterCloseModalOpen(false);
      refetchShift();
    } catch (err: any) {
      toast.error(err?.message || "Failed to close shift");
    }
  }

  async function handleUnlockTill() {
    if (!unlockPin.trim()) {
      setIsTillLocked(false);
      return;
    }
    setUnlockBusy(true);
    try {
      await api.post("/sales/approvals/verify-override", {
        actionType: "till_unlock",
        pin: unlockPin.trim(),
        reason: "Cashier till unlock",
      });
      setIsTillLocked(false);
      setUnlockPin("");
      toast.success("Till unlocked.");
    } catch (err: any) {
      toast.error(err?.message || "Invalid PIN");
    } finally {
      setUnlockBusy(false);
    }
  }

  async function startCameraScanner() {
    setIsCameraScannerOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      setCameraStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch {
      toast.error("Camera unavailable. Use manual SKU/barcode search.");
    }
  }

  function stopCameraScanner() {
    cameraStream?.getTracks().forEach((t) => t.stop());
    setCameraStream(null);
    setIsCameraScannerOpen(false);
  }

  const filteredProducts = useMemo(
    () =>
      products.filter((p) => {
        const q = search.toLowerCase();
        const matchSearch = !q || p.name.toLowerCase().includes(q) || (p.sku && p.sku.toLowerCase().includes(q));
        const matchCat = categoryFilter === "all" || p.category === categoryFilter;
        return matchSearch && matchCat;
      }),
    [products, search, categoryFilter]
  );

  const categories = useMemo(() => ["all", ...new Set(products.map((p) => p.category || "General"))], [products]);
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    products.forEach((p) => {
      const cat = p.category || "General";
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return counts;
  }, [products]);

  const barcodeItemsToPrint = useMemo(
    () => (selectedBarcodeProduct === "all" ? products : products.filter((p) => p.id === selectedBarcodeProduct)),
    [products, selectedBarcodeProduct]
  );

  const todaySalesList = useMemo(() => {
    const todayPrefix = new Date().toISOString().slice(0, 10);
    return salesHistory.filter((s) => String(s.date || s.completedAt || "").startsWith(todayPrefix));
  }, [salesHistory]);
  const todayRevenue = todaySalesList.reduce((s, t) => s + Number(t.total || 0), 0);

  return (
    <PlanGuard moduleName="Point of Sale (POS)" requiredPlan="free">
      <div className="w-full min-w-0 space-y-4 page-enter">
        <PageHeader
          title="Point of Sale Terminal"
          description="Unified retail checkout with live promos, split payments, shift tracking, and dual-screen display."
          actions={
            <div className="flex items-center gap-2 flex-wrap">
              {/* Store Selector */}
              {storesList.length > 0 && (
                <Select
                  value={activeStore?.id || ""}
                  onValueChange={(val) => {
                    setSelectedStoreId(val);
                    localStorage.setItem("masterhrms_active_store_id", val);
                    qc.invalidateQueries({ queryKey: ["pos-products-catalog"] });
                    qc.invalidateQueries({ queryKey: ["pos-sales"] });
                    toast.success("Switched active POS store.");
                  }}
                >
                  <SelectTrigger className="h-10 w-40 text-xs font-semibold">
                    <Store className="size-3.5 mr-1 text-primary shrink-0" />
                    <SelectValue placeholder="Store" />
                  </SelectTrigger>
                  <SelectContent>
                    {storesList.map((st) => (
                      <SelectItem key={st.id} value={st.id} className="text-xs">
                        {st.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {/* Terminal Selector */}
              {terminals.length > 0 && (
                <Select
                  value={activeTerminal?.id || ""}
                  onValueChange={(val) => {
                    setSelectedTerminalId(val);
                    localStorage.setItem("masterhrms_default_terminal_id", val);
                  }}
                >
                  <SelectTrigger className="h-10 w-40 text-xs font-semibold">
                    <SelectValue placeholder="Terminal" />
                  </SelectTrigger>
                  <SelectContent>
                    {terminals.map((t) => (
                      <SelectItem key={t.id} value={t.id} className="text-xs">
                        {t.name} ({t.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {/* Shift Status Button */}
              {shiftStatus?.isOpen ? (
                <Button
                  onClick={() => setIsRegisterCloseModalOpen(true)}
                  className="h-10 text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <Banknote className="size-4" /> Shift Open ({fmt(shiftStatus?.shift?.expectedCash || 0, sysConfig)})
                </Button>
              ) : (
                <Button
                  onClick={() => setIsRegisterOpenModalOpen(true)}
                  className="h-10 text-xs font-bold gap-1.5 bg-amber-600 hover:bg-amber-700 text-white"
                >
                  <Banknote className="size-4" /> Open Shift
                </Button>
              )}

              {/* More (15 Operational Tools) */}
              <Button
                variant="outline"
                onClick={() => {
                  setMoreInitialTool("menu");
                  setMoreDrawerOpen(true);
                }}
                className="h-10 text-xs font-bold gap-1.5"
              >
                <Wrench className="size-4" /> More Tools
              </Button>

              {/* Sync Health Badge */}
              <Badge
                variant={isOnline ? "default" : "destructive"}
                className={`h-8 text-xs gap-1.5 font-bold px-2.5 ${isOnline ? "bg-emerald-600 text-white" : "bg-amber-600 text-white"}`}
              >
                <span className={`size-2 rounded-full ${isOnline ? "bg-white pos-v2-pulse" : "bg-white"}`} />
                {isOnline ? "Live" : `Offline (${offlineQueue.length})`}
              </Badge>
            </div>
          }
        />

        <Tabs defaultValue="pos">
          <TabsList className="w-full sm:w-auto grid grid-cols-4 sm:flex h-10 p-1 bg-muted/60">
            <TabsTrigger value="pos" className="gap-1.5 text-xs font-bold">
              <ShoppingCart className="size-3.5" /> Sale Terminal
            </TabsTrigger>
            <TabsTrigger value="catalog" className="gap-1.5 text-xs font-bold">
              <Package className="size-3.5" /> Catalog & Barcodes
            </TabsTrigger>
            <TabsTrigger value="history" className="gap-1.5 text-xs font-bold">
              <History className="size-3.5" /> Recent ({salesHistory.length})
            </TabsTrigger>
            <TabsTrigger value="analytics" className="gap-1.5 text-xs font-bold">
              <BarChart3 className="size-3.5" /> Today
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: POS TERMINAL */}
          <TabsContent value="pos" className="mt-4 space-y-4">
            {/* Search & Scanner Toolbar */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-card border rounded-2xl p-3">
              <div className="relative flex-1 max-w-xl">
                <Search className="absolute left-3.5 top-3.5 size-4 text-muted-foreground" />
                <Input
                  ref={searchInputRef}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Press / to search product, category, or SKU..."
                  className="pl-10 h-11 text-sm rounded-xl"
                />
                {search && (
                  <Button aria-label="Close"
                    size="icon"
                    variant="ghost"
                    className="absolute right-1.5 top-1.5 size-8 text-muted-foreground"
                    onClick={() => setSearch("")}
                  >
                    <X className="size-4" />
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => window.open("/customer-display", "CustomerDisplay", "width=1024,height=768")}
                  className="h-11 text-xs font-bold gap-1.5 rounded-xl"
                >
                  <Monitor className="size-4 text-primary" />
                  <span className="hidden sm:inline">Customer Display</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setMoreInitialTool("shortcuts");
                    setMoreDrawerOpen(true);
                  }}
                  className="h-11 text-xs font-bold gap-1.5 rounded-xl"
                >
                  <Keyboard className="size-4" /> ?
                </Button>
                <Button
                  onClick={() => setIsScannerModalOpen(true)}
                  className="h-11 text-xs font-bold gap-2 bg-primary text-primary-foreground rounded-xl px-4"
                >
                  <ScanLine className="size-4" />
                  <span>Scan SKU</span>
                  <kbd className="bg-white/20 px-1.5 py-0.5 rounded text-[10px] font-mono">F2</kbd>
                </Button>
              </div>
            </div>

            {/* Category Rail */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {categories.map((c) => {
                const isActive = categoryFilter === c;
                const count = c === "all" ? products.length : categoryCounts[c] || 0;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategoryFilter(c)}
                    className={cn(
                      "h-11 px-3.5 rounded-xl border text-xs font-bold flex items-center gap-2 shrink-0 transition-colors",
                      isActive
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card hover:bg-muted/40 text-foreground"
                    )}
                  >
                    {c !== "all" && categoryImageMap[c] && (
                      <img src={categoryImageMap[c]} alt="" className="size-5 rounded object-cover" />
                    )}
                    <span>{c === "all" ? "All Items" : c}</span>
                    <span className={cn("text-[10px] px-1.5 py-0.5 rounded-full font-mono", isActive ? "bg-white/20" : "bg-muted")}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Main 2-Column Workspace */}
            <div className="grid lg:grid-cols-12 gap-5 items-start">
              {/* LEFT: Product Grid */}
              <div className="lg:col-span-7 xl:col-span-8 space-y-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-bold text-foreground text-sm">
                    Catalog ({filteredProducts.length})
                  </span>
                  <span>Tap item or scan barcode to add</span>
                </div>

                {productsLoading ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="h-52 rounded-2xl border bg-muted/30 animate-pulse" />
                    ))}
                  </div>
                ) : filteredProducts.length === 0 ? (
                  <EmptyState compact title="No matching products" description="Try clearing the search or category filter." />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {filteredProducts.map((p) => {
                      const isOut = p.stock <= 0;
                      const isLow = !isOut && p.low_stock_threshold > 0 && p.stock <= p.low_stock_threshold;
                      return (
                        <Card
                          key={p.id}
                          onClick={() => {
                            playScannerBeep();
                            addToCart(p);
                          }}
                          className="rounded-2xl border bg-card p-3 hover:border-primary transition-colors cursor-pointer flex flex-col justify-between select-none"
                        >
                          <div className="h-32 w-full rounded-xl overflow-hidden bg-muted/30 relative mb-2.5 border flex items-center justify-center">
                            <img
                              src={(p as any).image || "/images/no-image.webp"}
                              alt={p.name}
                              className="size-full object-cover"
                              onError={(e) => {
                                (e.target as HTMLImageElement).src = "/images/no-image.webp";
                              }}
                              loading="lazy"
                            />
                            {p.gst_rate > 0 && (
                              <span className="absolute top-2 left-2 bg-foreground/85 text-background font-bold text-[10px] rounded px-1.5 py-0.5 font-mono">
                                {p.gst_rate}% Tax
                              </span>
                            )}
                            {isOut ? (
                              <span className="absolute top-2 right-2 bg-destructive text-destructive-foreground font-bold text-[10px] rounded px-1.5 py-0.5">
                                Out of Stock
                              </span>
                            ) : isLow ? (
                              <span className="absolute top-2 right-2 bg-amber-600 text-white font-bold text-[10px] rounded px-1.5 py-0.5">
                                Low ({p.stock})
                              </span>
                            ) : null}
                          </div>

                          <div className="space-y-0.5">
                            <h4 className="font-bold text-sm text-foreground leading-tight line-clamp-1">
                              {p.name}
                            </h4>
                            <div className="text-[11px] text-muted-foreground flex items-center justify-between font-mono">
                              <span>{p.stock} {p.unit || "Pcs"}</span>
                              <span>{p.sku}</span>
                            </div>
                          </div>

                          <div className="mt-2.5 flex items-center justify-between pt-2 border-t border-dashed">
                            <div className="font-black text-base font-mono text-foreground">
                              {fmt(p.price, sysConfig)}
                            </div>
                            <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                              <Plus className="size-4" />
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* RIGHT: Cart & Modifiers Panel */}
              <div className="lg:col-span-5 xl:col-span-4">
                <Card className="rounded-2xl border bg-card p-4 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-base flex items-center gap-2">
                      Current Basket
                      {cart.length > 0 && <Badge variant="secondary" className="font-mono">{cart.length}</Badge>}
                    </h3>
                    {cart.length > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs text-destructive h-8"
                        onClick={clearCartAndModifiers}
                      >
                        Clear
                      </Button>
                    )}
                  </div>

                  {/* Modifiers Bar: Customer, Delivery, Discount + Override, Coupon, Gift Card, Shipping */}
                  <PosV2ModifiersBar
                    customerId={customerId}
                    customerName={customerName}
                    onSelectCustomer={(c) => {
                      setCustomerId(c.id);
                      setCustomerName(c.name);
                      setCustomerGstin(c.gstin || "");
                      if (c.address) setDeliveryAddress(c.address);
                    }}
                    deliveryAddress={deliveryAddress}
                    onDeliveryAddressChange={setDeliveryAddress}
                    couponCode={couponCode}
                    onCouponCodeChange={setCouponCode}
                    discountPct={discountPct}
                    onDiscountPctChange={setDiscountPct}
                    giftCardId={giftCardId}
                    giftCardCode={giftCardCode}
                    onGiftCardChange={({ id, code }) => {
                      setGiftCardId(id);
                      setGiftCardCode(code);
                    }}
                    shippingAmt={shippingAmt}
                    onShippingAmtChange={setShippingAmt}
                    roundOffEnabled={roundOffEnabled}
                    onRoundOffEnabledChange={setRoundOffEnabled}
                    evaluation={cartEvaluation}
                    discountInputRef={discountInputRef}
                    currencyConfig={sysConfig}
                    maxSelfDiscountPct={hasPermission("pos.approvals.override") ? 100 : 15}
                  />

                  {/* Cart Items */}
                  {cart.length === 0 ? (
                    <div className="py-8 text-center text-muted-foreground text-xs space-y-1.5 border rounded-xl border-dashed">
                      <ShoppingCart className="size-8 mx-auto opacity-25" />
                      <p className="font-bold">Basket is empty</p>
                      <p className="text-[11px]">Click a product or press F2 to scan</p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                      {cart.map((item) => (
                        <div
                          key={item.id}
                          className={cn(
                            "p-2.5 rounded-xl bg-muted/30 border flex items-center gap-2.5",
                            flashedLineId === item.id && "pos-v2-flash"
                          )}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-bold text-foreground truncate">{item.name}</div>
                            <div className="text-[11px] text-muted-foreground font-mono">
                              {fmt(item.price, sysConfig)} × {item.qty}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <Button aria-label="Minus"
                              size="icon"
                              variant="outline"
                              className="size-8 rounded-lg"
                              onClick={() => updateQty(item.id, -1)}
                            >
                              <Minus className="size-3.5" />
                            </Button>
                            <input
                              type="number"
                              step="0.001"
                              min="0.001"
                              value={item.qty}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                if (!isNaN(val) && val > 0) setDirectQty(item.id, val);
                              }}
                              className="text-xs font-bold w-11 text-center font-mono bg-background border rounded-lg h-8"
                            />
                            <Button aria-label="Add"
                              size="icon"
                              variant="outline"
                              className="size-8 rounded-lg"
                              onClick={() => updateQty(item.id, 1)}
                            >
                              <Plus className="size-3.5" />
                            </Button>
                            <Button aria-label="Delete"
                              size="icon"
                              variant="ghost"
                              className="size-8 text-destructive"
                              onClick={() => setCart((prev) => prev.filter((x) => x.id !== item.id))}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Order Totals */}
                  <div className="border-t pt-3 space-y-1.5 text-xs">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Subtotal ({cart.reduce((s, i) => s + i.qty, 0)} qty)</span>
                      <span className="font-mono">{fmt(subtotal, sysConfig)}</span>
                    </div>
                    {totalDiscount > 0 && (
                      <div className="flex justify-between text-emerald-600 font-semibold">
                        <span>Discounts & Promos</span>
                        <span className="font-mono">-{fmt(totalDiscount, sysConfig)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        Tax
                        <button
                          type="button"
                          onClick={() => setTaxMode((m) => (m === "sgst_cgst" ? "igst" : "sgst_cgst"))}
                          className="text-[10px] underline text-primary"
                        >
                          ({taxMode === "igst" ? "IGST" : "CGST+SGST"})
                        </button>
                      </span>
                      <span className="font-mono">+{fmt(totalTax, sysConfig)}</span>
                    </div>
                    {shippingAmt > 0 && (
                      <div className="flex justify-between text-muted-foreground">
                        <span>Shipping</span>
                        <span className="font-mono">+{fmt(shippingAmt, sysConfig)}</span>
                      </div>
                    )}
                    {giftCardApplied > 0 && (
                      <div className="flex justify-between text-emerald-600 font-semibold">
                        <span>Gift Card</span>
                        <span className="font-mono">-{fmt(giftCardApplied, sysConfig)}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-baseline pt-2 border-t text-foreground">
                      <span className="font-bold text-sm">Amount Due</span>
                      <span className="font-black text-2xl font-mono tabular-nums text-primary">
                        {fmt(amountDue, sysConfig)}
                      </span>
                    </div>
                  </div>

                  {/* Primary Checkout Actions (Cash F8 / Split F9 / Card) */}
                  <div className="space-y-2 pt-1">
                    <Button
                      onClick={() => {
                        setCheckoutInitialTab("cash");
                        setCheckoutOpen(true);
                      }}
                      disabled={cart.length === 0 || checkoutMutation.isPending}
                      className="w-full h-12 bg-primary text-primary-foreground font-black text-sm rounded-xl gap-2"
                    >
                      {checkoutMutation.isPending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Receipt className="size-4" />
                      )}
                      <span>Pay Now (F8) • {fmt(amountDue, sysConfig)}</span>
                    </Button>

                    <div className="grid grid-cols-3 gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={cart.length === 0}
                        className="h-11 text-xs font-bold gap-1"
                        onClick={() => {
                          setCheckoutInitialTab("card");
                          setCheckoutOpen(true);
                        }}
                      >
                        <CreditCard className="size-3.5" /> Card/UPI
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={cart.length === 0}
                        className="h-11 text-xs font-bold gap-1"
                        onClick={() => {
                          setCheckoutInitialTab("split");
                          setCheckoutOpen(true);
                        }}
                      >
                        <Split className="size-3.5" /> Split (F9)
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={cart.length === 0}
                        className="h-11 text-xs font-bold gap-1"
                        onClick={() => setIsHeldOpen(true)}
                      >
                        <PauseCircle className="size-3.5" /> Hold (F4)
                      </Button>
                    </div>
                  </div>

                  {heldOrders.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreInitialTool("held-sales");
                        setMoreDrawerOpen(true);
                      }}
                      className="w-full text-center text-xs font-bold text-amber-600 hover:underline pt-1"
                    >
                      View {heldOrders.length} Held / Parked Order(s)
                    </button>
                  )}
                </Card>
              </div>
            </div>
          </TabsContent>

          {/* TAB 2: CATALOG & BARCODES */}
          <TabsContent value="catalog" className="mt-4 space-y-3">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
              <div className="text-sm font-bold">{products.length} Products & Barcodes</div>
              <Button
                size="sm"
                onClick={() => {
                  setSelectedBarcodeProduct("all");
                  setIsBarcodeStudioOpen(true);
                }}
                className="gap-1.5 text-xs font-bold"
              >
                <Printer className="size-3.5" /> Print Barcode Labels Sheet
              </Button>
            </div>
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="p-2.5 text-left font-semibold">SKU</th>
                    <th className="p-2.5 text-left font-semibold">Barcode</th>
                    <th className="p-2.5 text-left font-semibold">Product</th>
                    <th className="p-2.5 text-left font-semibold">Category</th>
                    <th className="p-2.5 text-right font-semibold">Price</th>
                    <th className="p-2.5 text-center font-semibold">Stock</th>
                    <th className="p-2.5 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p.id} className="border-t hover:bg-muted/20">
                      <td className="p-2.5 font-mono font-bold text-primary">{p.sku}</td>
                      <td className="p-2.5">
                        <div
                          className="bg-white p-1 rounded border inline-block cursor-pointer"
                          onClick={() => {
                            setSelectedBarcodeProduct(p.id);
                            setIsBarcodeStudioOpen(true);
                          }}
                          dangerouslySetInnerHTML={{
                            __html: generateBarcodeSvg(p.sku, { width: 100, height: 28, showText: false }),
                          }}
                        />
                      </td>
                      <td className="p-2.5 font-semibold">{p.name}</td>
                      <td className="p-2.5"><Badge variant="outline" className="text-[10px]">{p.category}</Badge></td>
                      <td className="p-2.5 font-mono font-bold text-right">{fmt(p.price, sysConfig)}</td>
                      <td className="p-2.5 font-mono text-center">{p.stock}</td>
                      <td className="p-2.5 text-right">
                        <Button
                          size="sm"
                          onClick={() => {
                            playScannerBeep();
                            addToCart(p);
                            toast.success(`Added ${p.name}`);
                          }}
                          className="h-8 text-xs font-bold gap-1"
                        >
                          <Plus className="size-3.5" /> Sell
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </TabsContent>

          {/* TAB 3: RECENT POS HISTORY */}
          <TabsContent value="history" className="mt-4 space-y-3">
            {salesHistory.length === 0 ? (
              <EmptyState compact title="No sales recorded yet" description="Complete a sale in the POS terminal." />
            ) : (
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="p-2.5 text-left font-semibold">Receipt #</th>
                      <th className="p-2.5 text-left font-semibold">Customer</th>
                      <th className="p-2.5 text-right font-semibold">Total</th>
                      <th className="p-2.5 text-center font-semibold">Payment</th>
                      <th className="p-2.5 text-center font-semibold">Status</th>
                      <th className="p-2.5 text-right font-semibold">Reprint</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salesHistory.map((s) => (
                      <tr key={s.id} className="border-t hover:bg-muted/20">
                        <td className="p-2.5 font-mono font-bold text-primary">{s.receiptNo}</td>
                        <td className="p-2.5 font-semibold">{s.customer}</td>
                        <td className="p-2.5 font-mono font-bold text-right">{fmt(s.total, sysConfig)}</td>
                        <td className="p-2.5 text-center"><Badge variant="outline" className="text-[10px]">{s.paymentMode}</Badge></td>
                        <td className="p-2.5 text-center">
                          <Badge variant={s.paymentStatus === "paid" ? "default" : "secondary"} className="uppercase text-[10px]">
                            {s.paymentStatus || "paid"}
                          </Badge>
                        </td>
                        <td className="p-2.5 text-right">
                          <Button aria-label="Print"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            onClick={() => {
                              setLastReceipt(s);
                              setIsReceiptOpen(true);
                            }}
                          >
                            <Printer className="size-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>

          {/* TAB 4: TODAY ANALYTICS */}
          <TabsContent value="analytics" className="mt-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Card className="p-4 border">
                <span className="text-[11px] font-bold uppercase text-muted-foreground">Today&apos;s POS Revenue</span>
                <div className="text-2xl font-black font-mono text-emerald-600 mt-1">{fmt(todayRevenue, sysConfig)}</div>
                <span className="text-xs text-muted-foreground">{todaySalesList.length} bill(s) today</span>
              </Card>
              <Card className="p-4 border">
                <span className="text-[11px] font-bold uppercase text-muted-foreground">Recent POS Orders</span>
                <div className="text-2xl font-black font-mono mt-1">{salesHistory.length}</div>
                <span className="text-xs text-muted-foreground">Loaded in terminal history</span>
              </Card>
              <Card className="p-4 border">
                <span className="text-[11px] font-bold uppercase text-muted-foreground">Active Catalog</span>
                <div className="text-2xl font-black font-mono mt-1">{products.length}</div>
                <span className="text-xs text-muted-foreground">Live store products</span>
              </Card>
            </div>
          </TabsContent>
        </Tabs>

        {/* POS v2 Checkout Modal (Cash / Card-UPI / Split Payment) */}
        <PosV2CheckoutModal
          open={checkoutOpen}
          onOpenChange={setCheckoutOpen}
          initialTab={checkoutInitialTab}
          grandTotal={grandTotal}
          giftCardApplied={giftCardApplied}
          amountDue={amountDue}
          customerName={customerName || "Walk-in Customer"}
          currencyConfig={sysConfig}
          isSubmitting={checkoutMutation.isPending}
          onConfirm={handleConfirmCheckout}
        />

        {/* POS v2 More Operational Tools Drawer (All 15 Tools) */}
        <PosV2MoreDrawer
          open={moreDrawerOpen}
          onOpenChange={setMoreDrawerOpen}
          initialTool={moreInitialTool}
          shiftStatus={shiftStatus}
          heldOrders={heldOrders}
          products={products}
          lastReceipt={lastReceipt}
          isOnline={isOnline}
          offlineQueueCount={offlineQueue.length}
          activeStoreName={activeStore?.name || "Default Store"}
          activeTerminalName={activeTerminal?.name || "Counter #1"}
          currencyConfig={sysConfig}
          onOpenCloseShift={() => setIsRegisterCloseModalOpen(true)}
          onRecallHeld={recallHeldOrder}
          onDeleteHeld={deleteHeldOrder}
          onReprintReceipt={(sale) => {
            setLastReceipt(sale);
            setIsReceiptOpen(true);
          }}
          onRefreshData={() => {
            qc.invalidateQueries({ queryKey: ["pos-products-catalog"] });
            qc.invalidateQueries({ queryKey: ["pos-register-shift"] });
            qc.invalidateQueries({ queryKey: ["pos-held"] });
            qc.invalidateQueries({ queryKey: ["pos-sales"] });
          }}
          onSyncOffline={syncOfflineQueue}
          onLockTill={() => setIsTillLocked(true)}
          onAddProductToCart={addToCart}
        />

        {/* TILL LOCK FULL-SCREEN OVERLAY */}
        {isTillLocked && (
          <div className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm flex items-center justify-center p-4">
            <Card className="w-full max-w-sm p-6 space-y-4 border-2">
              <div className="flex items-center gap-3">
                <div className="size-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <Lock className="size-5" />
                </div>
                <div>
                  <h2 className="font-bold text-base">POS Till Locked</h2>
                  <p className="text-xs text-muted-foreground">
                    {activeStore?.name || "Store"} • {activeTerminal?.name || "Terminal"}
                  </p>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Enter POS PIN to Unlock (or leave blank if unset)</Label>
                <Input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={unlockPin}
                  onChange={(e) => setUnlockPin(e.target.value.replace(/\D/g, ""))}
                  onKeyDown={(e) => e.key === "Enter" && handleUnlockTill()}
                  placeholder="4–6 digit PIN"
                  className="h-12 font-mono text-lg tracking-widest text-center"
                  autoFocus
                />
              </div>
              <Button className="w-full h-11 font-bold" disabled={unlockBusy} onClick={handleUnlockTill}>
                {unlockBusy ? "Verifying..." : "Unlock Terminal"}
              </Button>
            </Card>
          </div>
        )}

        {/* MODAL: HOLD ORDER */}
        <Dialog open={isHeldOpen} onOpenChange={setIsHeldOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <PauseCircle className="size-5 text-amber-500" /> Hold / Park Order
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-3 text-xs">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Order Label</Label>
                <Input
                  value={holdName}
                  onChange={(e) => setHoldName(e.target.value)}
                  placeholder="e.g. Counter 2, Customer waiting..."
                  className="h-10 text-xs"
                />
              </div>
              <div className="p-3 bg-muted/40 rounded-lg border">
                {cart.length} item(s) • Total: <strong>{fmt(grandTotal, sysConfig)}</strong>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsHeldOpen(false)}>Cancel</Button>
              <Button onClick={holdOrder} className="font-bold gap-2 bg-amber-600 hover:bg-amber-700 text-white">
                <PauseCircle className="size-4" /> Park Order
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* MODAL: BARCODE SCANNER */}
        <Dialog open={isScannerModalOpen} onOpenChange={setIsScannerModalOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base">
                <ScanLine className="size-5 text-primary" /> Barcode / SKU Scanner
              </DialogTitle>
              <DialogDescription className="text-xs">
                Scan with USB/Bluetooth laser scanner or type SKU and press Enter.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <div className="flex gap-2">
                <Input
                  ref={scannerModalInputRef}
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleBarcodeSearch(barcodeInput);
                    }
                  }}
                  placeholder="Scan barcode or enter SKU..."
                  className="h-11 font-mono text-sm"
                />
                <Button className="h-11 font-bold" onClick={() => handleBarcodeSearch(barcodeInput)}>
                  Add
                </Button>
              </div>
              <Button
                variant="outline"
                className="w-full h-10 gap-2 text-xs font-bold"
                onClick={() => {
                  setIsScannerModalOpen(false);
                  startCameraScanner();
                }}
              >
                <Camera className="size-4" /> Open Camera Scanner
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* MODAL: CAMERA SCANNER */}
        <Dialog open={isCameraScannerOpen} onOpenChange={(o) => !o && stopCameraScanner()}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base">
                <Camera className="size-5 text-primary" /> Camera Barcode Scanner
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="relative h-60 rounded-xl border overflow-hidden bg-black flex items-center justify-center">
                <video ref={videoRef} autoPlay playsInline muted className="size-full object-cover" />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {products.slice(0, 4).map((p) => (
                  <Button
                    key={p.id}
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      handleBarcodeSearch(p.sku);
                      stopCameraScanner();
                    }}
                    className="text-xs font-mono"
                  >
                    {p.sku}
                  </Button>
                ))}
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={stopCameraScanner}>Close</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* MODAL: BARCODE LABEL STUDIO */}
        <Dialog open={isBarcodeStudioOpen} onOpenChange={setIsBarcodeStudioOpen}>
          <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base">
                <Barcode className="size-5 text-primary" /> Barcode Label Studio
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-muted/30 border">
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Product</Label>
                  <Select value={selectedBarcodeProduct} onValueChange={setSelectedBarcodeProduct}>
                    <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all" className="text-xs">All Products</SelectItem>
                      {products.map((p) => (
                        <SelectItem key={p.id} value={p.id} className="text-xs">{p.name} ({p.sku})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Copies</Label>
                  <Select value={String(barcodeCopies)} onValueChange={(v) => setBarcodeCopies(Number(v))}>
                    <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {[1, 6, 12, 24, 30].map((c) => (
                        <SelectItem key={c} value={String(c)} className="text-xs">{c} Labels</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-3 pt-4">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={showPriceOnLabel} onChange={(e) => setShowPriceOnLabel(e.target.checked)} />
                    <span>Price</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={showStoreOnLabel} onChange={(e) => setShowStoreOnLabel(e.target.checked)} />
                    <span>Store</span>
                  </label>
                </div>
              </div>
              <div id="printable-barcode-sheet" className="p-4 bg-white text-black rounded-xl border max-h-72 overflow-y-auto">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {Array.from({
                    length: selectedBarcodeProduct === "all" ? barcodeItemsToPrint.length : barcodeCopies,
                  }).map((_, idx) => {
                    const item = selectedBarcodeProduct === "all" ? barcodeItemsToPrint[idx] : barcodeItemsToPrint[0];
                    if (!item) return null;
                    return (
                      <div key={idx} className="border border-dashed border-gray-300 p-2 text-center rounded bg-white space-y-1">
                        {showStoreOnLabel && (
                          <div className="text-[9px] font-bold uppercase text-gray-700">
                            {activeStore?.name || sysConfig?.appName || "STORE"}
                          </div>
                        )}
                        <div className="text-[11px] font-bold text-gray-900 truncate">{item.name}</div>
                        <div
                          className="flex justify-center"
                          dangerouslySetInnerHTML={{
                            __html: generateBarcodeSvg(item.sku, { width: 130, height: 36, showText: true }),
                          }}
                        />
                        {showPriceOnLabel && (
                          <div className="text-xs font-black text-gray-900 font-mono">{fmt(item.price, sysConfig)}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
            <DialogFooter className="gap-2">
              <Button variant="outline" size="sm" onClick={() => setIsBarcodeStudioOpen(false)}>Close</Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const item = barcodeItemsToPrint[0] || products[0];
                  if (!item) return;
                  const svg = generateBarcodeSvg(item.sku, { width: 220, height: 70, showText: true });
                  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `barcode-${item.sku}.svg`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                <Download className="size-3.5 mr-1" /> SVG
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  const html = document.getElementById("printable-barcode-sheet")?.innerHTML;
                  if (!html) return;
                  const w = window.open("", "_blank");
                  if (w) {
                    w.document.write(`<html><body style="font-family:sans-serif">${html}<script>window.onload=function(){window.print();window.close();}<\/script></body></html>`);
                    w.document.close();
                  }
                }}
              >
                <Printer className="size-3.5 mr-1" /> Print Labels
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* MODAL: RECEIPT */}
        <Dialog open={isReceiptOpen} onOpenChange={setIsReceiptOpen}>
          <DialogContent className="sm:max-w-[440px] max-h-[90vh] overflow-y-auto">
            <DialogHeader className="pb-1">
              <div className="flex items-center justify-between">
                <DialogTitle className="flex items-center gap-2 text-base">
                  <Receipt className="size-5 text-primary" /> POS Tax Receipt
                </DialogTitle>
                <div className="flex items-center gap-1 bg-muted p-0.5 rounded-md border text-[11px]">
                  {(["80mm", "58mm"] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setReceiptPaperSize(sz)}
                      className={cn(
                        "px-2 py-0.5 rounded font-semibold",
                        effectivePaperSize === sz ? "bg-background text-foreground font-bold" : "text-muted-foreground"
                      )}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
            </DialogHeader>
            {lastReceipt && (
              <div className="my-2">
                <ReceiptTemplateRenderer
                  receipt={normalizePosReceiptRecord(lastReceipt)}
                  organization={
                    templateSettings?.organization || {
                      name: activeStore?.name || sysConfig?.appName || "MasterHRMS POS",
                      address: activeStore?.address || "",
                      phone: activeStore?.phone || "",
                      email: activeStore?.email || "",
                      gstin: "",
                      logoUrl: null,
                    }
                  }
                  config={templateSettings?.config || DEFAULT_TEMPLATE_CONFIG}
                  currencyConfig={sysConfig}
                  paperWidth={effectivePaperSize}
                />
              </div>
            )}
            <DialogFooter className="gap-1.5 pt-2 border-t flex-wrap">
              <Button variant="outline" size="sm" onClick={() => setIsReceiptOpen(false)}>Close</Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  try {
                    triggerCashDrawerKick();
                    toast.success("Cash drawer kick pulse sent.");
                  } catch {
                    toast.error("Drawer kick unavailable.");
                  }
                }}
              >
                Kick Drawer
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={async () => {
                  if (!lastReceipt) return;
                  try {
                    await printThermalReceipt(lastReceipt, { appName: activeStore?.name }, "Receipt Printer", false, effectivePaperSize);
                    toast.success(`Thermal print dispatched (${effectivePaperSize})`);
                  } catch {
                    toast.info(`Print queued (${effectivePaperSize})`);
                  }
                }}
              >
                QZ Print
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!lastReceipt) return;
                  const tplCfg = templateSettings?.config || DEFAULT_TEMPLATE_CONFIG;
                  const orgInfo = templateSettings?.organization || {
                    name: activeStore?.name || "MasterHRMS POS",
                    address: "",
                    phone: "",
                    email: "",
                    gstin: "",
                    logoUrl: null,
                  };
                  const accentHex = tplCfg.accentColorMode === "custom" ? tplCfg.customAccentColor : resolveActivePrimaryHex("#0D6EFD");
                  const html = buildThemedThermalReceiptHtml({
                    receipt: normalizePosReceiptRecord(lastReceipt),
                    organization: orgInfo,
                    config: tplCfg,
                    accentHex,
                    currencyConfig: sysConfig,
                    paperWidth: effectivePaperSize,
                  });
                  openThermalPrintWindow(html, `Receipt_${lastReceipt.receiptNo}`);
                }}
                className="gap-1.5 font-bold"
              >
                <Printer className="size-4" /> Print Receipt
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* MODAL: OPEN REGISTER SHIFT */}
        <Dialog open={isRegisterOpenModalOpen} onOpenChange={setIsRegisterOpenModalOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Banknote className="size-5 text-amber-500" /> Open Cash Register Shift
              </DialogTitle>
              <DialogDescription>
                Terminal: {activeTerminal?.name || "Main Counter"} — Enter starting drawer float.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <Label className="text-xs font-bold">Starting Float Amount</Label>
              <Input
                type="number"
                min="0"
                step="any"
                value={openingFloatInput}
                onChange={(e) => setOpeningFloatInput(e.target.value)}
                className="h-12 font-bold text-lg font-mono"
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsRegisterOpenModalOpen(false)}>Cancel</Button>
              <Button onClick={handleOpenShift} className="bg-amber-600 hover:bg-amber-700 text-white font-bold gap-1.5">
                <CheckCircle2 className="size-4" /> Open Register
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* MODAL: CLOSE REGISTER SHIFT */}
        <Dialog open={isRegisterCloseModalOpen} onOpenChange={setIsRegisterCloseModalOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Receipt className="size-5 text-emerald-600" /> End Shift & Cash Drawer Reconciliation
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2 text-xs">
              <div className="p-3 rounded-xl border bg-muted/20 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Opening Float:</span>
                  <span className="font-mono font-semibold">{fmt(shiftStatus?.shift?.openingFloat || 0, sysConfig)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Cash Sales:</span>
                  <span className="font-mono font-semibold text-emerald-600">+{fmt(shiftStatus?.shift?.cashSales || 0, sysConfig)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Card / UPI Sales:</span>
                  <span className="font-mono font-semibold">
                    {fmt((shiftStatus?.shift?.cardSales || 0) + (shiftStatus?.shift?.upiSales || 0), sysConfig)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Cash In / Out:</span>
                  <span className="font-mono">
                    +{fmt(shiftStatus?.shift?.cashIn || 0, sysConfig)} / -{fmt(shiftStatus?.shift?.cashOut || 0, sysConfig)}
                  </span>
                </div>
                <div className="border-t pt-2 flex justify-between font-bold text-sm">
                  <span>Expected Cash in Drawer:</span>
                  <span className="font-mono text-primary">{fmt(shiftStatus?.shift?.expectedCash || 0, sysConfig)}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Counted Cash in Drawer</Label>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={actualCashInput}
                  onChange={(e) => setActualCashInput(e.target.value)}
                  placeholder="Enter physical cash counted..."
                  className="h-12 font-bold text-lg font-mono"
                />
                {actualCashInput !== "" && !isNaN(Number(actualCashInput)) && (
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-muted-foreground">Variance (Over / Short):</span>
                    <span
                      className={`font-mono font-bold ${
                        Number(actualCashInput) - (shiftStatus?.shift?.expectedCash || 0) >= 0 ? "text-emerald-600" : "text-destructive"
                      }`}
                    >
                      {fmt(Number(actualCashInput) - (shiftStatus?.shift?.expectedCash || 0), sysConfig)}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Closing Notes / Variance Reason</Label>
                <Input
                  value={shiftCloseNotes}
                  onChange={(e) => setShiftCloseNotes(e.target.value)}
                  placeholder="e.g. Balanced drawer, safe drop verified"
                  className="h-10 text-xs"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsRegisterCloseModalOpen(false)}>Cancel</Button>
              <Button onClick={handleCloseShift} className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5">
                <CheckCircle2 className="size-4" /> Close Shift & Settle
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </PlanGuard>
  );
}

export default PosPage;
