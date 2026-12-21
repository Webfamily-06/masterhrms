"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCurrentProfile, useSession } from "@/lib/session";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { PlanGuard } from "@/components/plan-guard";
import { formatSystemAmount, getCurrencySymbol } from "@/lib/currency";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Coins,
  Copy,
  CreditCard,
  DollarSign,
  Eye,
  EyeOff,
  Globe,
  History,
  KeyRound,
  Layers,
  Link2,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Webhook,
  XCircle,
} from "lucide-react";
import { EmptyState } from "@/components/system-states/empty-state";

type PaymentGatewayRegion =
  | "india"
  | "mena_gcc"
  | "africa"
  | "sea_south_asia"
  | "europe_na"
  | "latam"
  | "crypto";

type PaymentGatewayMode = "sandbox" | "live";

type PaymentFlowType =
  | "subscription_plan"
  | "invoice"
  | "retainer"
  | "booking"
  | "beauty_spa_gift_card"
  | "lms"
  | "payroll_disbursement";

type GatewayCredentialField = {
  key: string;
  label: string;
  type: "text" | "password" | "url";
  required: boolean;
  secret: boolean;
  isCustomUrl?: boolean;
  isWebhookSecret?: boolean;
  placeholder?: string;
  helpText?: string;
};

type SafeGatewayConfigView = {
  gatewayId: string;
  scope: "PLATFORM" | "TENANT";
  scopeId: string | null;
  enabled: boolean;
  mode: PaymentGatewayMode;
  defaultCurrency: string;
  configured: boolean;
  sandboxConfigured: boolean;
  liveConfigured: boolean;
  publicConfig: Record<string, string>;
  maskedSecrets: Record<string, string>;
  configuredSecretKeys: string[];
  hasWebhookSecret: boolean;
  updatedAt: string | null;
};

type OrchestratorGateway = {
  id: string;
  name: string;
  region: PaymentGatewayRegion;
  regionLabel: string;
  supportedCurrencies: string[];
  defaultCurrency: string;
  supportedFlows: PaymentFlowType[];
  requiredFields: GatewayCredentialField[];
  supportsRefunds: boolean;
  supportsDisbursement: boolean;
  supportsWebhooks: boolean;
  webhookSignatureHeader: string;
  webhookAlgorithm: string;
  requiresCustomBaseUrl: boolean;
  sandboxBaseUrl: string;
  liveBaseUrl: string;
  sandboxKeyPrefixes?: string[];
  liveKeyPrefixes?: string[];
  description: string;
  config: SafeGatewayConfigView;
};

type RegionSummary = {
  region: PaymentGatewayRegion;
  label: string;
  count: number;
};

type CheckoutIntentResult = {
  transactionId: string;
  providerOrderId: string;
  gatewayId: string;
  gatewayName: string;
  region: PaymentGatewayRegion;
  mode: PaymentGatewayMode;
  flow: PaymentFlowType;
  referenceId: string;
  amountMinor: number;
  amountMajor: string;
  currency: string;
  currencyDecimals: number;
  idempotencyKey: string;
  idempotentReplay: boolean;
  simulated: boolean;
  status: string;
  checkoutUrl: string;
  createdAt: string;
};

type OrchestratedTransaction = {
  transactionId: string;
  tenantId: string;
  gatewayId: string;
  region: PaymentGatewayRegion;
  providerOrderId: string;
  providerPaymentId: string | null;
  mode: PaymentGatewayMode;
  flow: PaymentFlowType;
  referenceId: string;
  amountMinor: number;
  amountMajor: string;
  refundedMinor: number;
  refundedMajor: string;
  currency: string;
  currencyDecimals: number;
  status: "pending" | "simulated" | "captured" | "failed" | "partially_refunded" | "refunded";
  idempotencyKey: string;
  checkoutUrl: string;
  customerEmail?: string;
  customerName?: string;
  description?: string;
  simulated: boolean;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type PaymentTransaction = {
  id: string;
  paymentId: string;
  orderId: string;
  customer: string;
  amount: number;
  currency: string;
  status: "captured" | "failed" | "refunded" | "pending";
  method: string;
  timestamp: string;
  invoiceRef: string;
};

const ISO_4217_THREE_DECIMAL = new Set(["KWD", "BHD", "OMR", "JOD", "TND", "IQD", "LYD"]);
const ISO_4217_ZERO_DECIMAL = new Set([
  "JPY",
  "KRW",
  "VND",
  "XOF",
  "XAF",
  "UGX",
  "RWF",
  "CLP",
  "GNF",
  "PYG",
  "BIF",
  "DJF",
  "KMF",
  "MGA",
  "VUV",
  "XPF",
  "SATS",
]);
const CRYPTO_EIGHT_DECIMAL = new Set(["BTC", "LTC"]);

const SHORT_REGION_LABELS: Record<PaymentGatewayRegion, string> = {
  india: "India",
  mena_gcc: "MENA / GCC",
  africa: "Africa",
  sea_south_asia: "SEA & South Asia",
  europe_na: "Europe & NA",
  latam: "LATAM",
  crypto: "Crypto",
};

const FLOW_LABELS: Record<PaymentFlowType, string> = {
  invoice: "Invoice Payment",
  subscription_plan: "Subscription Plan",
  retainer: "Client Retainer",
  booking: "Booking / Appointment",
  beauty_spa_gift_card: "Gift Card / Voucher",
  lms: "LMS Course Checkout",
  payroll_disbursement: "Payroll Disbursement",
};

function getCurrencyPrecision(code: string): { decimals: number; tag: string; variant: "purple" | "info" | "warning" | "outline" } {
  const upper = String(code || "").toUpperCase();
  if (ISO_4217_THREE_DECIMAL.has(upper)) {
    return { decimals: 3, tag: "3dp", variant: "purple" };
  }
  if (ISO_4217_ZERO_DECIMAL.has(upper)) {
    return { decimals: 0, tag: "0dp", variant: "warning" };
  }
  if (CRYPTO_EIGHT_DECIMAL.has(upper)) {
    return { decimals: 8, tag: "8dp", variant: "info" };
  }
  return { decimals: 2, tag: "2dp", variant: "outline" };
}

function formatCurrencyCodeAmount(
  amount: number,
  currencyCode?: string,
  fallbackSettings?: Record<string, any>
): string {
  if (currencyCode && typeof currencyCode === "string" && currencyCode.trim()) {
    const code = currencyCode.trim().toUpperCase();
    return formatSystemAmount(amount, {
      defaultCurrency: code,
      currencySymbol: getCurrencySymbol(code),
    });
  }
  return formatSystemAmount(amount, fallbackSettings);
}

function generateIdempotencyKey(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function RazorpayGatewayPage() {
  const qc = useQueryClient();
  useSession();
  const { data: profile } = useCurrentProfile();
  const tenantId = profile?.tenant_id || "default";

  // Top-level tab state
  const [activeTab, setActiveTab] = useState("all-gateways");

  // ── 60-Gateway Orchestrator Directory State ──
  const [selectedRegion, setSelectedRegion] = useState<string>("all");
  const [gatewaySearch, setGatewaySearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "configured" | "disbursement">("all");

  // ── Configure Gateway Dialog State ──
  const [configGateway, setConfigGateway] = useState<OrchestratorGateway | null>(null);
  const [configMode, setConfigMode] = useState<PaymentGatewayMode>("sandbox");
  const [configEnabled, setConfigEnabled] = useState(false);
  const [configDefaultCurrency, setConfigDefaultCurrency] = useState("USD");
  const [configFieldValues, setConfigFieldValues] = useState<Record<string, string>>({});
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, boolean>>({});
  const [configError, setConfigError] = useState<string | null>(null);

  // ── Simulate Checkout Intent Dialog State ──
  const [isSimModalOpen, setIsSimModalOpen] = useState(false);
  const [simGatewayId, setSimGatewayId] = useState("");
  const [simCurrency, setSimCurrency] = useState("USD");
  const [simAmount, setSimAmount] = useState("19.99");
  const [simFlow, setSimFlow] = useState<PaymentFlowType>("invoice");
  const [simReferenceId, setSimReferenceId] = useState(() => `INV-SIM-${Date.now().toString().slice(-6)}`);
  const [simIdempotencyKey, setSimIdempotencyKey] = useState(() => generateIdempotencyKey("sim"));
  const [simCustomerName, setSimCustomerName] = useState("Enterprise Finance Test");
  const [simCustomerEmail, setSimCustomerEmail] = useState("finance@example.com");
  const [simDescription, setSimDescription] = useState("ISO-4217 Checkout Intent Verification");
  const [simSimulateMode, setSimSimulateMode] = useState(true);
  const [simRoundCinetPay, setSimRoundCinetPay] = useState(false);
  const [simResult, setSimResult] = useState<CheckoutIntentResult | null>(null);
  const [simError, setSimError] = useState<string | null>(null);

  // ── Orchestrator Transactions Filter & Refund State ──
  const [txnRegionFilter, setTxnRegionFilter] = useState<string>("all");
  const [txnStatusFilter, setTxnStatusFilter] = useState<string>("all");
  const [txnModeFilter, setTxnModeFilter] = useState<string>("all");
  const [refundTargetTxn, setRefundTargetTxn] = useState<OrchestratedTransaction | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("Customer requested refund");

  // ── Preserved Razorpay Direct State ──
  const [keyId, setKeyId] = useState("");
  const [keySecret, setKeySecret] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [webhookSecret, setWebhookSecret] = useState("");
  const [testAmount, setTestAmount] = useState("500");
  const [testDesc, setTestDesc] = useState("ERP Enterprise Subscription / Invoice");
  const [testMethod, setTestMethod] = useState("UPI");
  const [isTesting, setIsTesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // ── Query: Platform Settings (for Currency display) ──
  const { data: sysConfig } = useQuery({
    queryKey: ["realtime-platform-settings"],
    queryFn: async () => {
      try {
        const res = await api.get("/cms/pages/system-platform-settings");
        const unwrapped = res?.data || res || {};
        return unwrapped?.content || null;
      } catch {
        return null;
      }
    },
  });

  // ── Query: Unified 60-Gateway Catalog + Masked Tenant Configs ──
  const {
    data: orchestratorCatalog,
    isLoading: isCatalogLoading,
    isFetching: isCatalogFetching,
    refetch: refetchCatalog,
  } = useQuery({
    queryKey: ["payment-orchestrator-gateways", tenantId],
    queryFn: async () => {
      const res = await api.get("/payments/orchestrator/gateways");
      const payload = res?.data || res || {};
      return {
        gateways: (Array.isArray(payload.gateways) ? payload.gateways : []) as OrchestratorGateway[],
        regions: (Array.isArray(payload.regions) ? payload.regions : []) as RegionSummary[],
        catalogTotal: Number(payload.catalogTotal ?? (Array.isArray(payload.gateways) ? payload.gateways.length : 0)),
      };
    },
  });

  const allGateways = orchestratorCatalog?.gateways ?? [];
  const regionSummaries = orchestratorCatalog?.regions ?? [];
  const catalogTotal = orchestratorCatalog?.catalogTotal ?? allGateways.length;

  // ── Query: Orchestrator Transactions ──
  const {
    data: orchestratorTxData,
    isLoading: isOrchTxLoading,
    refetch: refetchOrchTransactions,
  } = useQuery({
    queryKey: ["payment-orchestrator-transactions", tenantId, txnRegionFilter, txnStatusFilter, txnModeFilter],
    queryFn: async () => {
      const params: Record<string, string> = { limit: "100" };
      if (txnRegionFilter !== "all") params.region = txnRegionFilter;
      if (txnStatusFilter !== "all") params.status = txnStatusFilter;
      if (txnModeFilter !== "all") params.mode = txnModeFilter;
      const res = await api.get("/payments/orchestrator/transactions", { params });
      const payload = res?.data || res || {};
      return {
        transactions: (Array.isArray(payload.transactions) ? payload.transactions : []) as OrchestratedTransaction[],
        summary: payload.summary || {
          totalCount: 0,
          capturedCount: 0,
          pendingCount: 0,
          refundedCount: 0,
          failedCount: 0,
          totalsByCurrency: {} as Record<string, { capturedMajor: string; refundedMajor: string; count: number }>,
        },
      };
    },
  });

  const orchestratorTxns = orchestratorTxData?.transactions ?? [];
  const orchestratorSummary = orchestratorTxData?.summary ?? {
    totalCount: 0,
    capturedCount: 0,
    pendingCount: 0,
    refundedCount: 0,
    failedCount: 0,
    totalsByCurrency: {} as Record<string, { capturedMajor: string; refundedMajor: string; count: number }>,
  };

  // ── Query: Fresh Masked Config When Opening Configure Dialog ──
  const { data: liveGatewayConfig } = useQuery({
    queryKey: ["payment-orchestrator-config", tenantId, configGateway?.id],
    queryFn: async () => {
      if (!configGateway?.id) return null;
      const res = await api.get(`/payments/orchestrator/config/${configGateway.id}`);
      const payload = res?.data || res || {};
      return (payload.config || payload) as SafeGatewayConfigView;
    },
    enabled: Boolean(configGateway?.id),
  });

  const activeConfigView = liveGatewayConfig || configGateway?.config || null;

  // Sync dialog form fields when a gateway is opened or fresh masked config arrives
  useEffect(() => {
    if (!configGateway) return;
    const cfg = liveGatewayConfig || configGateway.config;
    setConfigMode(cfg?.mode || "sandbox");
    setConfigEnabled(Boolean(cfg?.enabled));
    setConfigDefaultCurrency(cfg?.defaultCurrency || configGateway.defaultCurrency);
    const initialFields: Record<string, string> = {};
    for (const field of configGateway.requiredFields) {
      if (field.secret) {
        initialFields[field.key] = "";
      } else {
        initialFields[field.key] = cfg?.publicConfig?.[field.key] || "";
      }
    }
    setConfigFieldValues(initialFields);
    setRevealedSecrets({});
    setConfigError(null);
  }, [configGateway, liveGatewayConfig]);

  // ── Preserved Query: Razorpay Direct Config ──
  const { data: configData } = useQuery({
    queryKey: ["razorpay-config", tenantId],
    queryFn: async () => {
      try {
        const res = await api.get("/payments/razorpay/config");
        const payload = res?.data || res || {};
        const cfg = payload?.config || {};
        if (cfg.keyId !== undefined) setKeyId(cfg.keyId || "");
        setWebhookSecret("");
        return cfg;
      } catch {
        return {};
      }
    },
  });

  // ── Preserved Query: Razorpay Direct Transactions ──
  const { data: txnData, refetch: refetchTransactions } = useQuery({
    queryKey: ["razorpay-transactions", tenantId],
    queryFn: async () => {
      try {
        const res = await api.get("/payments/razorpay/transactions");
        const payload = res?.data || res || {};
        return {
          transactions: (Array.isArray(payload?.transactions) ? payload.transactions : []) as PaymentTransaction[],
          metrics: payload?.metrics || { total: 0, count: 0, failed: 0 },
        };
      } catch {
        return {
          transactions: [] as PaymentTransaction[],
          metrics: { total: 0, count: 0, failed: 0 },
        };
      }
    },
  });

  const transactions = txnData?.transactions ?? [];
  const metrics = txnData?.metrics ?? {
    total: transactions.reduce((s, t) => s + (t.status === "captured" ? t.amount : 0), 0),
    count: transactions.filter((t) => t.status === "captured").length,
    failed: transactions.filter((t) => t.status === "failed").length,
  };

  // ── Mutations: Save Orchestrator Gateway Config ──
  const saveOrchestratorConfigMutation = useMutation({
    mutationFn: async () => {
      if (!configGateway) throw new Error("No gateway selected");
      const credentials: Record<string, string> = {};
      for (const field of configGateway.requiredFields) {
        const val = (configFieldValues[field.key] || "").trim();
        if (field.secret) {
          // Only transmit secret if user entered a replacement value
          if (val.length > 0) {
            credentials[field.key] = val;
          }
        } else {
          credentials[field.key] = val;
        }
      }
      const res = await api.put(`/payments/orchestrator/config/${configGateway.id}`, {
        mode: configMode,
        enabled: configEnabled,
        defaultCurrency: configDefaultCurrency,
        credentials,
      });
      return res?.data || res || {};
    },
    onSuccess: (res: any) => {
      setConfigError(null);
      qc.invalidateQueries({ queryKey: ["payment-orchestrator-gateways", tenantId] });
      qc.invalidateQueries({ queryKey: ["payment-orchestrator-config", tenantId, configGateway?.id] });
      toast.success(
        res?.message || `${configGateway?.name || "Gateway"} vaulted configuration saved (${configMode} mode).`
      );
      setConfigGateway(null);
    },
    onError: (err: any) => {
      const msg = err?.message || "Failed to save payment gateway configuration";
      setConfigError(msg);
      toast.error(msg);
    },
  });

  // ── Mutation: Simulate Checkout Intent ──
  const simulateCheckoutMutation = useMutation({
    mutationFn: async () => {
      if (!simGatewayId) throw new Error("Select a payment gateway first.");
      const res = await api.post("/payments/orchestrator/checkout", {
        gatewayId: simGatewayId,
        amount: simAmount,
        currency: simCurrency,
        flow: simFlow,
        referenceId: simReferenceId.trim() || `INV-SIM-${Date.now().toString().slice(-6)}`,
        idempotencyKey: simIdempotencyKey.trim() || undefined,
        customerName: simCustomerName.trim() || undefined,
        customerEmail: simCustomerEmail.trim() || undefined,
        description: simDescription.trim() || undefined,
        simulate: simSimulateMode,
        roundCinetPayXof: simGatewayId === "cinetpay" ? simRoundCinetPay : undefined,
      });
      const payload = res?.data || res || {};
      return (payload.intent || payload) as CheckoutIntentResult;
    },
    onSuccess: (intent) => {
      setSimError(null);
      setSimResult(intent);
      qc.invalidateQueries({ queryKey: ["payment-orchestrator-transactions", tenantId] });
      toast.success(
        intent.idempotentReplay
          ? `Idempotent replay returned existing intent ${intent.providerOrderId}`
          : `Intent created: ${intent.amountMajor} ${intent.currency} (${intent.amountMinor.toLocaleString()} minor units)`
      );
    },
    onError: (err: any) => {
      const msg = err?.message || "Checkout intent creation failed";
      setSimError(msg);
      toast.error(msg);
    },
  });

  // ── Mutation: Execute Orchestrator Refund ──
  const refundMutation = useMutation({
    mutationFn: async () => {
      if (!refundTargetTxn) throw new Error("No transaction selected for refund");
      const res = await api.post("/payments/orchestrator/refunds", {
        transactionId: refundTargetTxn.transactionId,
        amount: refundAmount.trim() || undefined,
        reason: refundReason.trim() || "Customer requested refund",
        idempotencyKey: generateIdempotencyKey("ref"),
      });
      return res?.data || res || {};
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payment-orchestrator-transactions", tenantId] });
      toast.success("Refund executed successfully.");
      setRefundTargetTxn(null);
      setRefundAmount("");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to execute refund");
    },
  });

  // ── Derived Metrics & Filtered Gateways ──
  const configuredCount = useMemo(
    () => allGateways.filter((g) => g.config?.configured || g.config?.sandboxConfigured || g.config?.liveConfigured).length,
    [allGateways]
  );

  const enabledCount = useMemo(
    () => allGateways.filter((g) => g.config?.enabled).length,
    [allGateways]
  );

  const filteredGateways = useMemo(() => {
    const q = gatewaySearch.trim().toLowerCase();
    return allGateways.filter((g) => {
      if (selectedRegion !== "all" && g.region !== selectedRegion) return false;
      if (
        statusFilter === "configured" &&
        !(g.config?.configured || g.config?.enabled || g.config?.sandboxConfigured || g.config?.liveConfigured)
      ) {
        return false;
      }
      if (statusFilter === "disbursement" && !g.supportsDisbursement) return false;
      if (!q) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        g.id.toLowerCase().includes(q) ||
        g.regionLabel.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q) ||
        g.supportedCurrencies.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [allGateways, selectedRegion, statusFilter, gatewaySearch]);

  const simSelectedGateway = useMemo(
    () => allGateways.find((g) => g.id === simGatewayId) || allGateways[0] || null,
    [allGateways, simGatewayId]
  );

  // Helper to open Checkout Simulator pre-bound to a gateway
  function openSimulatorForGateway(gateway?: OrchestratorGateway) {
    const target = gateway || allGateways[0];
    if (target) {
      setSimGatewayId(target.id);
      setSimCurrency(target.config?.defaultCurrency || target.defaultCurrency || "INR");
      setSimFlow(target.supportedFlows[0] || "invoice");
      const prec = getCurrencyPrecision(target.config?.defaultCurrency || target.defaultCurrency);
      setSimAmount(prec.decimals === 3 ? "10.125" : prec.decimals === 0 ? "1500" : "49.99");
    }
    setSimReferenceId(`INV-SIM-${Date.now().toString().slice(-6)}`);
    setSimIdempotencyKey(generateIdempotencyKey("sim"));
    setSimSimulateMode(true);
    setSimRoundCinetPay(false);
    setSimResult(null);
    setSimError(null);
    setIsSimModalOpen(true);
  }

  function applyIsoPreset(preset: { gatewayCandidates: string[]; currency: string; amount: string }) {
    const match =
      allGateways.find((g) => preset.gatewayCandidates.includes(g.id) && g.supportedCurrencies.includes(preset.currency)) ||
      allGateways.find((g) => g.supportedCurrencies.includes(preset.currency));
    if (!match) {
      toast.error(`No loaded gateway supports ${preset.currency}`);
      return;
    }
    setSimGatewayId(match.id);
    setSimCurrency(preset.currency);
    setSimAmount(preset.amount);
    setSimFlow(match.supportedFlows[0] || "invoice");
    setSimIdempotencyKey(generateIdempotencyKey("sim"));
    setSimResult(null);
    setSimError(null);
  }

  // ── Preserved Razorpay Direct Handlers ──
  async function saveConfig() {
    try {
      setIsSaving(true);
      await api.post("/payments/razorpay/config", {
        keyId,
        keySecret: keySecret && !keySecret.includes("••••") ? keySecret : undefined,
        webhookSecret: webhookSecret && !webhookSecret.includes("••••") ? webhookSecret : undefined,
      });
      setKeySecret("");
      setWebhookSecret("");
      qc.invalidateQueries({ queryKey: ["razorpay-config", tenantId] });
      toast.success("Razorpay API credentials saved securely!");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save configuration");
    } finally {
      setIsSaving(false);
    }
  }

  async function runTestPayment() {
    const amount = parseFloat(testAmount);
    if (!amount || amount <= 0) {
      toast.error("Enter a valid test amount");
      return;
    }
    try {
      setIsTesting(true);
      const res = await api.post("/payments/razorpay/test-payment", {
        amount,
        description: testDesc || "ERP Test Payment",
        method: testMethod,
        customerName: profile?.full_name || "Sandbox Customer",
      });
      qc.invalidateQueries({ queryKey: ["razorpay-transactions", tenantId] });
      qc.invalidateQueries({ queryKey: ["accounting-journal-entries"] });
      qc.invalidateQueries({ queryKey: ["sales"] });
      toast.success(res?.message || `Test payment of ${amount} captured and auto-posted to GL Ledger!`);
    } catch (err: any) {
      toast.error(err?.message || "Test payment failed");
    } finally {
      setIsTesting(false);
    }
  }

  function copyText(text: string, label: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text).then(
        () => toast.success(`${label} copied to clipboard`),
        () => toast.error(`Unable to copy ${label}`)
      );
    }
  }

  const webhookBaseUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/payments/orchestrator/webhook`
      : "https://your-domain.com/api/payments/orchestrator/webhook";

  return (
    <PlanGuard moduleName="Stripe & Razorpay Gateway" requiredPlan="starter">
      <div className="w-full min-w-0 space-y-6 page-enter">
        <PageHeader
          title="Payment Gateways & Orchestrator"
          description="Unified 60-gateway multi-regional payment & disbursement hub with AES-256-GCM credential vaulting, SSRF-guarded endpoints, ISO-4217 precision math, and direct Razorpay operations."
          icon={Globe}
          badge={
            <Badge variant="soft" className="font-mono text-[11px]">
              {catalogTotal || 60} Global Rails
            </Badge>
          }
          actions={
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => openSimulatorForGateway()}
                disabled={allGateways.length === 0}
              >
                <Play className="size-3.5 text-emerald-600" />
                Simulate Checkout Intent
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  refetchCatalog();
                  refetchOrchTransactions();
                  refetchTransactions();
                }}
                disabled={isCatalogFetching}
              >
                <RefreshCw className={`size-3.5 ${isCatalogFetching ? "animate-spin" : ""}`} />
                Sync Gateways
              </Button>
            </>
          }
        />

        {/* KPI Overview Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Global Gateway Catalog"
            value={catalogTotal}
            description={`Across ${regionSummaries.length || 7} regional payment networks`}
            icon={Globe}
            variant="primary"
            isLoading={isCatalogLoading}
          />
          <StatCard
            title="Vaulted & Active Rails"
            value={`${enabledCount} Active`}
            description={`${configuredCount} configured with AES-256-GCM vault`}
            icon={ShieldCheck}
            variant="success"
            isLoading={isCatalogLoading}
          />
          <StatCard
            title="Orchestrator Intents"
            value={orchestratorSummary.totalCount}
            description={`${orchestratorSummary.capturedCount} captured · ${orchestratorSummary.pendingCount} pending/sim`}
            icon={Layers}
            variant="info"
            isLoading={isOrchTxLoading}
          />
          <StatCard
            title="Razorpay Direct Collected"
            value={formatSystemAmount(metrics.total, sysConfig?.currency)}
            description={`${metrics.count} captured · ${metrics.failed} failed`}
            icon={DollarSign}
            variant="purple"
          />
        </div>

        {/* Main Workspace Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList
            aria-label="Payment gateway orchestrator views"
            className="flex flex-nowrap overflow-x-auto max-w-full justify-start h-auto p-1 gap-1"
          >
            <TabsTrigger
              value="all-gateways"
              className="shrink-0 gap-1.5 text-xs data-[state=active]:border-b-2 data-[state=active]:border-primary"
            >
              <Globe className="size-3.5" />
              All {catalogTotal || 60} Global Gateways
            </TabsTrigger>
            <TabsTrigger
              value="razorpay-direct"
              className="shrink-0 gap-1.5 text-xs data-[state=active]:border-b-2 data-[state=active]:border-primary"
            >
              <CreditCard className="size-3.5" />
              Razorpay Direct ({transactions.length})
            </TabsTrigger>
            <TabsTrigger
              value="orchestrator-transactions"
              className="shrink-0 gap-1.5 text-xs data-[state=active]:border-b-2 data-[state=active]:border-primary"
            >
              <History className="size-3.5" />
              Orchestrator Transactions ({orchestratorTxns.length})
            </TabsTrigger>
          </TabsList>

          {/* =============================================================== */}
          {/* TAB 1: ALL 60 GLOBAL GATEWAYS                                   */}
          {/* =============================================================== */}
          <TabsContent value="all-gateways" className="space-y-4">
            {/* Search + Filters Bar */}
            <Card className="p-4 space-y-4">
              <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <Input
                    value={gatewaySearch}
                    onChange={(e) => setGatewaySearch(e.target.value)}
                    placeholder="Search 60 gateways by name, ID, currency (KWD, INR, XOF)..."
                    aria-label="Search payment gateways"
                    className="pl-9 h-9 text-xs"
                  />
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="inline-flex items-center rounded-lg border border-border/80 bg-muted/40 p-0.5">
                    {(
                      [
                        { id: "all", label: "All Rails" },
                        { id: "configured", label: `Configured (${configuredCount})` },
                        { id: "disbursement", label: "Payout Ready" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStatusFilter(opt.id)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          statusFilter === opt.id
                            ? "bg-background text-foreground shadow-2xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 7-Region Filter Pills */}
              <div
                role="group"
                aria-label="Filter gateways by region"
                className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-border/60"
              >
                <Button
                  type="button"
                  size="xs"
                  variant={selectedRegion === "all" ? "primary" : "outline"}
                  onClick={() => setSelectedRegion("all")}
                  className="rounded-full"
                >
                  All ({catalogTotal})
                </Button>
                {regionSummaries.map((reg) => (
                  <Button
                    key={reg.region}
                    type="button"
                    size="xs"
                    variant={selectedRegion === reg.region ? "primary" : "outline"}
                    onClick={() => setSelectedRegion(reg.region)}
                    className="rounded-full"
                  >
                    {SHORT_REGION_LABELS[reg.region] || reg.label} ({reg.count})
                  </Button>
                ))}
              </div>
            </Card>

            {/* Directory Status Line */}
            <div className="flex items-center justify-between text-xs text-muted-foreground px-0.5">
              <span>
                Showing <strong className="text-foreground">{filteredGateways.length}</strong> of{" "}
                <strong className="text-foreground">{catalogTotal}</strong> global payment gateways
              </span>
              <span className="hidden sm:inline-flex items-center gap-1.5">
                <Lock className="size-3.5 text-emerald-600" />
                Secrets encrypted at rest via tenant-bound AES-256-GCM vault
              </span>
            </div>

            {/* Gateway Cards Grid */}
            {isCatalogLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <Card key={idx} className="p-5 space-y-3 animate-pulse">
                    <div className="h-5 w-1/2 rounded bg-muted" />
                    <div className="h-3 w-full rounded bg-muted" />
                    <div className="h-3 w-3/4 rounded bg-muted" />
                    <div className="h-8 w-full rounded bg-muted mt-4" />
                  </Card>
                ))}
              </div>
            ) : filteredGateways.length === 0 ? (
              <Card className="p-12 text-center space-y-2">
                <Globe className="size-10 mx-auto text-muted-foreground/40" />
                <p className="text-sm font-semibold text-foreground">No matching gateways found</p>
                <p className="text-xs text-muted-foreground">
                  Try clearing your search query or switching to All regions.
                </p>
                <div className="pt-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSelectedRegion("all");
                      setGatewaySearch("");
                      setStatusFilter("all");
                    }}
                  >
                    Reset Filters
                  </Button>
                </div>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredGateways.map((gw) => {
                  const cfg = gw.config;
                  const isConfigured = Boolean(cfg?.configured);
                  const isEnabled = Boolean(cfg?.enabled);
                  const isLive = cfg?.mode === "live";
                  const visibleCurrencies = gw.supportedCurrencies.slice(0, 5);
                  const remainingCurrencyCount = Math.max(0, gw.supportedCurrencies.length - visibleCurrencies.length);

                  return (
                    <Card
                      key={gw.id}
                      className={`flex flex-col justify-between border ${
                        isEnabled
                          ? "border-emerald-500/40"
                          : isConfigured
                          ? "border-primary/30"
                          : "border-border/80"
                      }`}
                    >
                      <CardHeader className="p-4 pb-2 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <CardTitle className="text-sm font-bold truncate">{gw.name}</CardTitle>
                              <span className="text-[10px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                                {gw.id}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                {SHORT_REGION_LABELS[gw.region] || gw.regionLabel}
                              </Badge>
                              <Badge
                                variant={isLive ? "success" : "warning"}
                                className="text-[10px] px-1.5 py-0 uppercase font-mono"
                              >
                                {isLive ? "Live" : "Sandbox"}
                              </Badge>
                            </div>
                          </div>

                          <Badge
                            variant={isEnabled && isConfigured ? "success" : isConfigured ? "info" : "outline"}
                            className="text-[10px] shrink-0 gap-1"
                          >
                            {isEnabled && isConfigured ? (
                              <>
                                <CheckCircle2 className="size-3" /> Active
                              </>
                            ) : isConfigured ? (
                              <>
                                <ShieldCheck className="size-3" /> Configured
                              </>
                            ) : (
                              "Unconfigured"
                            )}
                          </Badge>
                        </div>

                        <CardDescription className="text-xs leading-relaxed line-clamp-2 min-h-[2.25rem]">
                          {gw.description}
                        </CardDescription>
                      </CardHeader>

                      <CardContent className="p-4 pt-2 space-y-3">
                        {/* ISO-4217 Currency Precision Pills */}
                        <div className="space-y-1">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Supported Currencies & ISO-4217 Precision
                          </div>
                          <div className="flex items-center gap-1 flex-wrap">
                            {visibleCurrencies.map((cur) => {
                              const prec = getCurrencyPrecision(cur);
                              return (
                                <Badge
                                  key={cur}
                                  variant={prec.variant}
                                  className="text-[10px] font-mono px-1.5 py-0 gap-1"
                                  title={`${cur}: ${prec.decimals} decimal places`}
                                >
                                  <span>{cur}</span>
                                  <span className="opacity-70">{prec.tag}</span>
                                </Badge>
                              );
                            })}
                            {remainingCurrencyCount > 0 && (
                              <Badge variant="secondary" className="text-[10px] font-mono px-1.5 py-0">
                                +{remainingCurrencyCount} more
                              </Badge>
                            )}
                            {gw.id === "cinetpay" && (
                              <Badge variant="purple" className="text-[10px] font-mono px-1.5 py-0">
                                XOF/XAF x5
                              </Badge>
                            )}
                          </div>
                        </div>

                        {/* Capabilities Strip */}
                        <div className="flex items-center gap-1.5 flex-wrap text-[10px] text-muted-foreground pt-1 border-t border-border/50">
                          {gw.supportsRefunds && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-muted/60">
                              <RotateCcw className="size-2.5 text-sky-600" /> Refunds
                            </span>
                          )}
                          {gw.supportsDisbursement && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                              <ArrowUpRight className="size-2.5" /> Payouts
                            </span>
                          )}
                          {gw.requiresCustomBaseUrl && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-400">
                              <Link2 className="size-2.5" /> Custom URL (SSRF)
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-muted/60 font-mono uppercase">
                            HMAC-{gw.webhookAlgorithm}
                          </span>
                        </div>
                      </CardContent>

                      <CardFooter className="p-4 pt-2 border-t border-border/50 flex items-center justify-between gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant={isConfigured ? "outline" : "primary"}
                          className="flex-1 text-xs"
                          onClick={() => setConfigGateway(gw)}
                        >
                          <Settings2 className="size-3.5" />
                          Configure Gateway
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="soft"
                          className="text-xs"
                          onClick={() => openSimulatorForGateway(gw)}
                          title={`Simulate checkout intent on ${gw.name}`}
                        >
                          <Play className="size-3.5" />
                          Test
                        </Button>
                      </CardFooter>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {/* =============================================================== */}
          {/* TAB 2: RAZORPAY DIRECT (PRESERVED DIRECT SETUP, TEST & LOGS)    */}
          {/* =============================================================== */}
          <TabsContent value="razorpay-direct" className="space-y-5">
            <Alert variant="ghost-primary" icon={<Shield className="size-4" />}>
              <AlertTitle>Direct Razorpay Checkout & General Ledger Bridge</AlertTitle>
              <AlertDescription>
                Legacy direct Razorpay credentials, webhook secret, sandbox test runner, and automated GL 1020/4010
                posting remain fully intact alongside the unified 60-gateway orchestrator.
              </AlertDescription>
            </Alert>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Direct Credentials & Webhook */}
              <div className="space-y-4">
                <Card className="p-5 space-y-4">
                  <CardHeader className="p-0 pb-3 border-b">
                    <CardTitle className="text-sm font-bold flex items-center gap-2">
                      <Shield className="size-4 text-primary" /> Razorpay API Credentials
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Your credentials are stored securely and synchronized with tenant payment settings.
                    </CardDescription>
                  </CardHeader>
                  <div className="space-y-3 text-xs">
                    <div className="space-y-1">
                      <Label htmlFor="rzp-key-id" className="text-xs font-semibold">
                        Razorpay Key ID
                      </Label>
                      <Input
                        id="rzp-key-id"
                        value={keyId}
                        onChange={(e) => setKeyId(e.target.value)}
                        placeholder="rzp_test_xxxxxxxxxxxx"
                        className="text-xs font-mono"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Live or Test key from Razorpay Dashboard &rarr; Settings &rarr; API Keys
                        {configData?.hasKeySecret ? " (Secret stored)" : ""}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="rzp-key-secret" className="text-xs font-semibold">
                        Razorpay Key Secret
                      </Label>
                      <div className="relative">
                        <Input
                          id="rzp-key-secret"
                          type={showSecret ? "text" : "password"}
                          value={keySecret}
                          onChange={(e) => setKeySecret(e.target.value)}
                          placeholder={configData?.keySecretMasked || "Enter new key secret"}
                          className="text-xs font-mono pr-9"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={showSecret ? "Hide Razorpay key secret" : "Reveal Razorpay key secret"}
                          className="absolute right-0 top-0 h-full px-2.5 text-muted-foreground"
                          onClick={() => setShowSecret(!showSecret)}
                        >
                          {showSecret ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                        </Button>
                      </div>
                    </div>
                    <Button
                      type="button"
                      onClick={saveConfig}
                      disabled={isSaving}
                      variant="primary"
                      size="sm"
                      className="font-semibold gap-2"
                    >
                      {isSaving ? <Loader2 className="size-4 animate-spin" /> : <Shield className="size-4" />}
                      Save API Credentials
                    </Button>
                  </div>
                </Card>

                <Card className="p-5 space-y-3">
                  <CardHeader className="p-0 pb-3 border-b">
                    <CardTitle className="text-sm font-bold flex items-center gap-2">
                      <Webhook className="size-4 text-primary" /> Webhook Configuration
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Add this secret in Razorpay Dashboard &rarr; Webhooks for payment status updates.
                    </CardDescription>
                  </CardHeader>
                  <div className="space-y-2 text-xs">
                    <Label htmlFor="rzp-webhook-secret" className="text-xs font-semibold">
                      Webhook Secret {configData?.hasWebhookSecret ? "(Secret stored)" : ""}
                    </Label>
                    <Input
                      id="rzp-webhook-secret"
                      type="password"
                      value={webhookSecret}
                      onChange={(e) => setWebhookSecret(e.target.value)}
                      placeholder={configData?.webhookSecretMasked || "whs_xxxxxxxxxxxx (enter new to update)"}
                      className="text-xs font-mono"
                    />
                    <div className="p-2.5 rounded-lg bg-muted/50 border font-mono text-[11px] text-muted-foreground break-all">
                      Webhook URL: https://your-domain.com/api/webhooks/razorpay
                    </div>
                    <Button
                      type="button"
                      onClick={saveConfig}
                      disabled={isSaving}
                      variant="outline"
                      size="sm"
                      className="font-semibold gap-2"
                    >
                      Save Webhook Config
                    </Button>
                  </div>
                </Card>
              </div>

              {/* Direct Sandbox Test Runner */}
              <Card className="p-5 space-y-4 h-fit">
                <CardHeader className="p-0 pb-3 border-b">
                  <CardTitle className="text-sm font-bold flex items-center gap-2">
                    <Play className="size-4 text-emerald-600" /> Direct Razorpay Sandbox Test Payment
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Simulate a Razorpay payment and verify automated General Ledger voucher posting.
                  </CardDescription>
                </CardHeader>
                <div className="space-y-3 text-xs">
                  <div className="space-y-1">
                    <Label htmlFor="rzp-test-amount" className="text-xs font-semibold">
                      Test Amount ({configData?.currency || sysConfig?.currency || "INR"})
                    </Label>
                    <Input
                      id="rzp-test-amount"
                      type="number"
                      value={testAmount}
                      onChange={(e) => setTestAmount(e.target.value)}
                      placeholder="500"
                      className="text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="rzp-test-desc" className="text-xs font-semibold">
                      Description
                    </Label>
                    <Input
                      id="rzp-test-desc"
                      value={testDesc}
                      onChange={(e) => setTestDesc(e.target.value)}
                      placeholder="Test Payment"
                      className="text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Payment Instrument</Label>
                    <div className="grid grid-cols-3 gap-2">
                      {["UPI", "Card", "Net Banking"].map((m) => (
                        <Button
                          key={m}
                          type="button"
                          variant={testMethod === m ? "primary" : "outline"}
                          size="sm"
                          onClick={() => setTestMethod(m)}
                          className="text-xs h-8"
                        >
                          {m}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-2 font-medium">
                    <CheckCircle2 className="size-3.5 shrink-0" />
                    Auto-posts double entries to Bank (1020) &amp; Sales Revenue (4010)
                  </div>
                  <Button
                    type="button"
                    onClick={runTestPayment}
                    disabled={isTesting}
                    variant="success"
                    className="w-full font-semibold gap-2 h-10"
                  >
                    {isTesting ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
                    {isTesting ? "Executing Sandbox Payment..." : "Run Sandbox Test Payment"}
                  </Button>
                  {transactions.length > 0 && transactions[0]?.paymentId && (
                    <div className="p-3 rounded-xl border bg-muted/40 space-y-1 text-[11px] font-mono">
                      <div className="font-bold text-xs font-sans">Last Direct Transaction</div>
                      <div className="text-muted-foreground">
                        Payment ID:{" "}
                        <span className="text-foreground font-bold">{transactions[0].paymentId}</span>
                      </div>
                      <div className="text-muted-foreground">
                        Amount:{" "}
                        <span className="text-foreground font-bold">
                          {formatCurrencyCodeAmount(transactions[0].amount, transactions[0].currency, sysConfig?.currency)}
                        </span>
                      </div>
                      <div className="text-muted-foreground flex items-center gap-1.5">
                        Status:
                        <Badge
                          variant={transactions[0].status === "captured" ? "success" : "destructive"}
                          className="text-[10px]"
                        >
                          {transactions[0].status}
                        </Badge>
                      </div>
                    </div>
                  )}
                </div>
              </Card>
            </div>

            {/* Direct Razorpay Transactions Table */}
            <Card className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm flex items-center gap-2">
                    <History className="size-4 text-primary" /> Direct Razorpay Transactions &amp; Ledger Records
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Synchronized with Master ERP Sales, POS, and Double-Entry General Ledger.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => refetchTransactions()}
                  className="gap-1.5 text-xs"
                >
                  <RefreshCw className="size-3.5" /> Refresh
                </Button>
              </div>

              {transactions.length === 0 ? (
                <EmptyState compact title="No direct Razorpay transactions yet" description="Run a sandbox test payment above to verify GL posting." />
              ) : (
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Direct Razorpay transactions"
                  className="overflow-x-auto max-h-[460px] rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Table className="text-xs">
                    <TableHeader className="sticky top-0 z-10 bg-muted/95 backdrop-blur-xs">
                      <TableRow>
                        <TableHead scope="col">Payment ID</TableHead>
                        <TableHead scope="col">Invoice Ref</TableHead>
                        <TableHead scope="col">Order ID</TableHead>
                        <TableHead scope="col">Customer</TableHead>
                        <TableHead scope="col" className="text-right">Amount</TableHead>
                        <TableHead scope="col">Method</TableHead>
                        <TableHead scope="col">Status</TableHead>
                        <TableHead scope="col">Time</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {transactions.map((t) => (
                        <TableRow key={t.id}>
                          <TableCell className="font-mono text-[11px] text-primary font-semibold whitespace-nowrap">
                            {t.paymentId}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                            {t.invoiceRef || "—"}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                            {t.orderId}
                          </TableCell>
                          <TableCell className="font-medium whitespace-nowrap">{t.customer}</TableCell>
                          <TableCell className="text-right font-mono font-bold whitespace-nowrap">
                            {formatCurrencyCodeAmount(t.amount, t.currency, sysConfig?.currency)}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[10px]">
                              {t.method}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                t.status === "captured"
                                  ? "success"
                                  : t.status === "failed"
                                  ? "destructive"
                                  : "warning"
                              }
                              className="text-[10px] gap-1"
                            >
                              {t.status === "captured" ? (
                                <CheckCircle2 className="size-3" />
                              ) : (
                                <XCircle className="size-3" />
                              )}
                              {t.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground whitespace-nowrap">{t.timestamp}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </Card>
          </TabsContent>

          {/* =============================================================== */}
          {/* TAB 3: ORCHESTRATOR TRANSACTIONS                                */}
          {/* =============================================================== */}
          <TabsContent value="orchestrator-transactions" className="space-y-4">
            {/* Multi-Currency Decimal Rollups */}
            {Object.keys(orchestratorSummary.totalsByCurrency || {}).length > 0 && (
              <Card className="p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                  <Coins className="size-3.5 text-primary" />
                  Exact Decimal.js Per-Currency Settlement Rollup
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {(
                    Object.entries(orchestratorSummary.totalsByCurrency || {}) as Array<
                      [string, { capturedMajor: string; refundedMajor: string; count: number }]
                    >
                  ).map(([cur, stats]) => (
                    <div
                      key={cur}
                      className="px-3 py-2 rounded-lg border border-border/80 bg-muted/30 flex items-center gap-3 text-xs"
                    >
                      <Badge variant={getCurrencyPrecision(cur).variant} className="font-mono text-[10px]">
                        {cur}
                      </Badge>
                      <div className="font-mono">
                        <span className="font-bold text-emerald-600">{stats.capturedMajor}</span>
                        <span className="text-muted-foreground mx-1.5">|</span>
                        <span className="text-rose-600">Ref: {stats.refundedMajor}</span>
                        <span className="text-muted-foreground ml-2">({stats.count})</span>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* Filters */}
            <Card className="p-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <SlidersHorizontal className="size-4 text-muted-foreground" />
                  <Select value={txnRegionFilter} onValueChange={setTxnRegionFilter}>
                    <SelectTrigger className="h-8 w-40 text-xs">
                      <SelectValue placeholder="Region" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Regions</SelectItem>
                      {regionSummaries.map((r) => (
                        <SelectItem key={r.region} value={r.region}>
                          {SHORT_REGION_LABELS[r.region] || r.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={txnStatusFilter} onValueChange={setTxnStatusFilter}>
                    <SelectTrigger className="h-8 w-36 text-xs">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Statuses</SelectItem>
                      <SelectItem value="captured">Captured</SelectItem>
                      <SelectItem value="simulated">Simulated</SelectItem>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="partially_refunded">Partially Refunded</SelectItem>
                      <SelectItem value="refunded">Refunded</SelectItem>
                      <SelectItem value="failed">Failed</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={txnModeFilter} onValueChange={setTxnModeFilter}>
                    <SelectTrigger className="h-8 w-32 text-xs">
                      <SelectValue placeholder="Mode" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Modes</SelectItem>
                      <SelectItem value="sandbox">Sandbox</SelectItem>
                      <SelectItem value="live">Live</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openSimulatorForGateway()}
                  >
                    <Play className="size-3.5 text-emerald-600" />
                    New Simulated Intent
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => refetchOrchTransactions()}
                  >
                    <RefreshCw className="size-3.5" />
                    Refresh
                  </Button>
                </div>
              </div>
            </Card>

            {/* Transactions Table */}
            {isOrchTxLoading ? (
              <Card className="p-10 text-center text-xs text-muted-foreground">
                <Loader2 className="size-6 animate-spin mx-auto mb-2 text-primary" />
                Loading orchestrated payment ledger...
              </Card>
            ) : orchestratorTxns.length === 0 ? (
              <Card className="p-12 text-center space-y-2">
                <History className="size-10 mx-auto text-muted-foreground/30" />
                <p className="text-sm font-semibold text-foreground">No orchestrator transactions recorded</p>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Use the Checkout Intent Simulator to test ISO-4217 minor-unit math across any of the 60 global
                  payment gateways.
                </p>
                <div className="pt-2">
                  <Button type="button" size="sm" variant="primary" onClick={() => openSimulatorForGateway()}>
                    <Play className="size-3.5" /> Simulate Checkout Intent
                  </Button>
                </div>
              </Card>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-label="Orchestrator payment transactions"
                className="overflow-x-auto max-h-[520px] rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Table className="text-xs">
                  <TableHeader className="sticky top-0 z-10 bg-muted/95 backdrop-blur-xs">
                    <TableRow>
                      <TableHead scope="col">Order / Reference</TableHead>
                      <TableHead scope="col">Gateway &amp; Region</TableHead>
                      <TableHead scope="col">Mode</TableHead>
                      <TableHead scope="col">Flow</TableHead>
                      <TableHead scope="col" className="text-right">Major Amount</TableHead>
                      <TableHead scope="col" className="text-right">ISO-4217 Minor</TableHead>
                      <TableHead scope="col">Status</TableHead>
                      <TableHead scope="col">Created</TableHead>
                      <TableHead scope="col" className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orchestratorTxns.map((tx) => {
                      const canRefund = tx.status === "captured" || tx.status === "partially_refunded";
                      return (
                        <TableRow key={tx.transactionId}>
                          <TableCell className="whitespace-nowrap">
                            <div className="font-mono text-[11px] font-semibold text-primary">
                              {tx.providerOrderId}
                            </div>
                            <div className="text-[10px] text-muted-foreground font-mono">
                              Ref: {tx.referenceId}
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <div className="font-semibold text-foreground capitalize">{tx.gatewayId}</div>
                            <div className="text-[10px] text-muted-foreground">
                              {SHORT_REGION_LABELS[tx.region] || tx.region}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={tx.mode === "live" ? "success" : "warning"}
                              className="text-[10px] uppercase font-mono"
                            >
                              {tx.mode}
                            </Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <Badge variant="outline" className="text-[10px]">
                              {FLOW_LABELS[tx.flow] || tx.flow}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold whitespace-nowrap">
                            {tx.amountMajor} {tx.currency}
                            {tx.refundedMinor > 0 && (
                              <div className="text-[10px] text-rose-600 font-normal">
                                Refunded: {tx.refundedMajor}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono whitespace-nowrap">
                            <span className="font-semibold">{tx.amountMinor.toLocaleString()}</span>
                            <Badge variant="soft" className="ml-1.5 text-[9px] px-1 py-0">
                              {tx.currencyDecimals}dp
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                tx.status === "captured"
                                  ? "success"
                                  : tx.status === "simulated"
                                  ? "info"
                                  : tx.status === "failed"
                                  ? "destructive"
                                  : tx.status === "refunded" || tx.status === "partially_refunded"
                                  ? "purple"
                                  : "warning"
                              }
                              className="text-[10px] capitalize"
                            >
                              {tx.status.replace("_", " ")}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground whitespace-nowrap font-mono text-[11px]">
                            {new Date(tx.createdAt).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            {canRefund ? (
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                onClick={() => {
                                  setRefundTargetTxn(tx);
                                  setRefundAmount("");
                                  setRefundReason("Customer requested refund");
                                }}
                              >
                                <RotateCcw className="size-3" /> Refund
                              </Button>
                            ) : (
                              <span className="text-[10px] text-muted-foreground">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </TabsContent>
        </Tabs>

        {/* ================================================================= */}
        {/* DIALOG 1: CONFIGURE GATEWAY (DYNAMIC SCHEMA + AES-256-GCM VAULT)  */}
        {/* ================================================================= */}
        <Dialog open={Boolean(configGateway)} onOpenChange={(open) => !open && setConfigGateway(null)}>
          <DialogContent className="sm:max-w-xl overscroll-contain">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base">
                <KeyRound className="size-4 text-primary" />
                Configure {configGateway?.name}
                {configGateway && (
                  <Badge variant="outline" className="text-[10px] font-mono">
                    {SHORT_REGION_LABELS[configGateway.region] || configGateway.regionLabel}
                  </Badge>
                )}
              </DialogTitle>
              <DialogDescription className="text-xs">
                Credentials are encrypted at rest via AES-256-GCM. Sandbox and Live environments are strictly isolated.
              </DialogDescription>
            </DialogHeader>

            {configGateway && (
              <div className="space-y-4 py-1 text-xs">
                {configError && (
                  <Alert variant="ghost-danger" icon={<AlertCircle className="size-4" />}>
                    <AlertTitle>Configuration Rejected</AlertTitle>
                    <AlertDescription>{configError}</AlertDescription>
                  </Alert>
                )}

                {/* Mode & Enable Switches */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl border bg-muted/30">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <Label htmlFor="gw-mode-switch" className="text-xs font-semibold">
                        Environment Mode
                      </Label>
                      <p className="text-[11px] text-muted-foreground">
                        {configMode === "live" ? "Live production processing" : "Sandbox testing isolation"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={configMode === "live" ? "success" : "warning"}
                        className="text-[10px] uppercase font-mono"
                      >
                        {configMode}
                      </Badge>
                      <Switch
                        id="gw-mode-switch"
                        checked={configMode === "live"}
                        onCheckedChange={(checked) => {
                          setConfigMode(checked ? "live" : "sandbox");
                          setConfigError(null);
                          // Clear unsaved secret inputs when switching environment so sandbox/live keys never leak across modes
                          setConfigFieldValues((prev) => {
                            const next = { ...prev };
                            for (const f of configGateway.requiredFields) {
                              if (f.secret) next[f.key] = "";
                            }
                            return next;
                          });
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 sm:border-l sm:pl-3 border-border/60">
                    <div>
                      <Label htmlFor="gw-enabled-switch" className="text-xs font-semibold">
                        Enable Gateway
                      </Label>
                      <p className="text-[11px] text-muted-foreground">
                        Allow checkout routing for this tenant
                      </p>
                    </div>
                    <Switch
                      id="gw-enabled-switch"
                      checked={configEnabled}
                      onCheckedChange={setConfigEnabled}
                    />
                  </div>
                </div>

                {/* Default Settlement Currency */}
                <div className="space-y-1">
                  <Label htmlFor="gw-default-currency" className="text-xs font-semibold">
                    Default Settlement Currency
                  </Label>
                  <Select value={configDefaultCurrency} onValueChange={setConfigDefaultCurrency}>
                    <SelectTrigger id="gw-default-currency" className="h-9 text-xs font-mono">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {configGateway.supportedCurrencies.map((cur) => {
                        const prec = getCurrencyPrecision(cur);
                        return (
                          <SelectItem key={cur} value={cur} className="text-xs font-mono">
                            {cur} ({prec.decimals} decimals)
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>

                {/* Dynamic Required & Optional Credential Fields */}
                <div className="space-y-3 border-t pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Gateway Credentials ({configGateway.requiredFields.length} Fields)
                    </span>
                    <div className="flex items-center gap-1.5">
                      {activeConfigView?.sandboxConfigured && (
                        <Badge variant="warning" className="text-[10px]">
                          Sandbox Ready
                        </Badge>
                      )}
                      {activeConfigView?.liveConfigured && (
                        <Badge variant="success" className="text-[10px]">
                          Live Ready
                        </Badge>
                      )}
                    </div>
                  </div>

                  {configGateway.requiredFields.map((field) => {
                    const isSecret = field.secret || field.type === "password";
                    const isRevealed = Boolean(revealedSecrets[field.key]);
                    const maskedVal = activeConfigView?.maskedSecrets?.[field.key];
                    const hasStoredSecret =
                      isSecret &&
                      (Boolean(maskedVal) || Boolean(activeConfigView?.configuredSecretKeys?.includes(field.key)));
                    const inputId = `gw-field-${configGateway.id}-${field.key}`;

                    return (
                      <div key={field.key} className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <Label htmlFor={inputId} className="text-xs font-semibold flex items-center gap-1.5">
                            <span>
                              {field.label}
                              {field.required ? " *" : " (optional)"}
                            </span>
                            {isSecret && (
                              <Badge variant="soft" className="text-[9px] px-1.5 py-0">
                                AES-256-GCM
                              </Badge>
                            )}
                            {field.isCustomUrl && (
                              <Badge variant="warning" className="text-[9px] px-1.5 py-0">
                                SSRF Guarded
                              </Badge>
                            )}
                          </Label>
                          {hasStoredSecret && (
                            <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                              Vaulted: {maskedVal || "••••••••"}
                            </span>
                          )}
                        </div>

                        <div className="relative">
                          <Input
                            id={inputId}
                            type={isSecret ? (isRevealed ? "text" : "password") : field.type === "url" ? "url" : "text"}
                            value={configFieldValues[field.key] ?? ""}
                            onChange={(e) =>
                              setConfigFieldValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                            }
                            placeholder={
                              hasStoredSecret
                                ? `${maskedVal || "••••••••"} (leave blank to retain)`
                                : field.placeholder || `Enter ${field.label}`
                            }
                            autoComplete={isSecret ? "new-password" : "off"}
                            className={`h-9 text-xs font-mono ${isSecret ? "pr-9" : ""}`}
                          />
                          {isSecret && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={isRevealed ? `Hide ${field.label}` : `Reveal ${field.label}`}
                              className="absolute right-0 top-0 h-9 w-9 text-muted-foreground"
                              onClick={() =>
                                setRevealedSecrets((prev) => ({ ...prev, [field.key]: !prev[field.key] }))
                              }
                            >
                              {isRevealed ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                            </Button>
                          )}
                        </div>

                        {field.helpText && (
                          <p className="text-[11px] text-muted-foreground">{field.helpText}</p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Webhook Ingress Telemetry Box */}
                <div className="p-3 rounded-xl bg-muted/40 border border-border/70 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold flex items-center gap-1.5 text-foreground">
                      <Webhook className="size-3.5 text-primary" /> Inbound HMAC Webhook Endpoint
                    </span>
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={() => copyText(`${webhookBaseUrl}/${configGateway.id}`, "Webhook URL")}
                    >
                      <Copy className="size-3" /> Copy
                    </Button>
                  </div>
                  <div className="font-mono text-[11px] text-muted-foreground break-all">
                    POST {webhookBaseUrl}/{configGateway.id}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    Header: <code className="font-mono text-foreground">{configGateway.webhookSignatureHeader}</code>{" "}
                    &middot; Algorithm:{" "}
                    <code className="font-mono text-foreground uppercase">HMAC-{configGateway.webhookAlgorithm}</code>
                  </div>
                </div>
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setConfigGateway(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={saveOrchestratorConfigMutation.isPending}
                onClick={() => saveOrchestratorConfigMutation.mutate()}
              >
                {saveOrchestratorConfigMutation.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Lock className="size-3.5" />
                )}
                Save Vaulted Config
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ================================================================= */}
        {/* DIALOG 2: SIMULATE CHECKOUT INTENT (ISO-4217 MINOR-UNIT VERIFIER) */}
        {/* ================================================================= */}
        <Dialog open={isSimModalOpen} onOpenChange={setIsSimModalOpen}>
          <DialogContent className="sm:max-w-xl overscroll-contain">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base">
                <Play className="size-4 text-emerald-600" />
                Simulate Checkout Intent &amp; ISO-4217 Precision
              </DialogTitle>
              <DialogDescription className="text-xs">
                Verify live minor-unit Decimal.js conversion (KWD 3dp, USD/INR 2dp, XOF 0dp x5) against{" "}
                <code className="font-mono">POST /payments/orchestrator/checkout</code>.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-1 text-xs">
              {/* Quick ISO-4217 Verification Presets */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Quick ISO-4217 Test Presets
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      applyIsoPreset({ gatewayCandidates: ["tap", "myfatoorah", "paytabs"], currency: "KWD", amount: "10.125" })
                    }
                  >
                    KWD 10.125 (3dp)
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      applyIsoPreset({ gatewayCandidates: ["stripe", "paypal", "adyen"], currency: "USD", amount: "19.99" })
                    }
                  >
                    USD 19.99 (2dp)
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      applyIsoPreset({ gatewayCandidates: ["razorpay", "cashfree", "paytm"], currency: "INR", amount: "500.00" })
                    }
                  >
                    INR 500.00 (2dp)
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      applyIsoPreset({ gatewayCandidates: ["cinetpay", "fedapay", "paystack"], currency: "XOF", amount: "1500" })
                    }
                  >
                    XOF 1500 (0dp)
                  </Button>
                </div>
              </div>

              {simError && (
                <Alert variant="ghost-danger" icon={<AlertCircle className="size-4" />}>
                  <AlertTitle>Checkout Intent Error</AlertTitle>
                  <AlertDescription>{simError}</AlertDescription>
                </Alert>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="sim-gateway" className="text-xs font-semibold">
                    Payment Gateway *
                  </Label>
                  <Select
                    value={simGatewayId}
                    onValueChange={(val) => {
                      setSimGatewayId(val);
                      const gw = allGateways.find((g) => g.id === val);
                      if (gw) {
                        if (!gw.supportedCurrencies.includes(simCurrency)) {
                          setSimCurrency(gw.defaultCurrency);
                        }
                        if (!gw.supportedFlows.includes(simFlow)) {
                          setSimFlow(gw.supportedFlows[0] || "invoice");
                        }
                      }
                    }}
                  >
                    <SelectTrigger id="sim-gateway" className="h-9 text-xs">
                      <SelectValue placeholder="Choose gateway" />
                    </SelectTrigger>
                    <SelectContent className="max-h-64">
                      {allGateways.map((g) => (
                        <SelectItem key={g.id} value={g.id} className="text-xs">
                          {g.name} ({SHORT_REGION_LABELS[g.region] || g.regionLabel})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="sim-currency" className="text-xs font-semibold">
                    Currency (ISO-4217) *
                  </Label>
                  <Select value={simCurrency} onValueChange={setSimCurrency}>
                    <SelectTrigger id="sim-currency" className="h-9 text-xs font-mono">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(simSelectedGateway?.supportedCurrencies || ["USD"]).map((cur) => {
                        const prec = getCurrencyPrecision(cur);
                        return (
                          <SelectItem key={cur} value={cur} className="text-xs font-mono">
                            {cur} ({prec.decimals} decimals)
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="sim-amount" className="text-xs font-semibold">
                    Major Amount ({simCurrency}) *
                  </Label>
                  <Input
                    id="sim-amount"
                    type="text"
                    inputMode="decimal"
                    value={simAmount}
                    onChange={(e) => setSimAmount(e.target.value)}
                    placeholder="10.125"
                    className="h-9 text-xs font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="sim-flow" className="text-xs font-semibold">
                    Payment Flow
                  </Label>
                  <Select value={simFlow} onValueChange={(v) => setSimFlow(v as PaymentFlowType)}>
                    <SelectTrigger id="sim-flow" className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(simSelectedGateway?.supportedFlows || ["invoice"]).map((flow) => (
                        <SelectItem key={flow} value={flow} className="text-xs">
                          {FLOW_LABELS[flow] || flow}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="sim-ref" className="text-xs font-semibold">
                    Reference ID *
                  </Label>
                  <Input
                    id="sim-ref"
                    value={simReferenceId}
                    onChange={(e) => setSimReferenceId(e.target.value)}
                    className="h-9 text-xs font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="sim-idem" className="text-xs font-semibold">
                      Idempotency Key
                    </Label>
                    <button
                      type="button"
                      onClick={() => setSimIdempotencyKey(generateIdempotencyKey("sim"))}
                      className="text-[10px] text-primary hover:underline cursor-pointer"
                    >
                      New Key
                    </button>
                  </div>
                  <Input
                    id="sim-idem"
                    value={simIdempotencyKey}
                    onChange={(e) => setSimIdempotencyKey(e.target.value)}
                    className="h-9 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="sim-cust-name" className="text-xs font-semibold">
                    Customer Name
                  </Label>
                  <Input
                    id="sim-cust-name"
                    value={simCustomerName}
                    onChange={(e) => setSimCustomerName(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="sim-cust-email" className="text-xs font-semibold">
                    Customer Email
                  </Label>
                  <Input
                    id="sim-cust-email"
                    type="email"
                    value={simCustomerEmail}
                    onChange={(e) => setSimCustomerEmail(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2 p-3 rounded-xl border bg-muted/30">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <Label htmlFor="sim-flag-switch" className="text-xs font-semibold">
                      Sandbox Simulation Mode
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      Allows testing ISO-4217 conversion without requiring saved credentials first.
                    </p>
                  </div>
                  <Switch
                    id="sim-flag-switch"
                    checked={simSimulateMode}
                    onCheckedChange={setSimSimulateMode}
                  />
                </div>

                {simGatewayId === "cinetpay" && (simCurrency === "XOF" || simCurrency === "XAF") && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
                    <div>
                      <Label htmlFor="sim-cinetpay-round" className="text-xs font-semibold">
                        Auto-Round CinetPay {simCurrency} to Multiple of 5
                      </Label>
                      <p className="text-[11px] text-muted-foreground">
                        CinetPay strictly enforces multiple-of-5 amounts for XOF/XAF.
                      </p>
                    </div>
                    <Switch
                      id="sim-cinetpay-round"
                      checked={simRoundCinetPay}
                      onCheckedChange={setSimRoundCinetPay}
                    />
                  </div>
                )}
              </div>

              {/* Live Intent Output */}
              {simResult && (
                <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="size-4" />
                      Checkout Intent Verified ({simResult.gatewayName})
                    </span>
                    <div className="flex items-center gap-1.5">
                      {simResult.idempotentReplay && (
                        <Badge variant="info" className="text-[10px]">
                          Idempotent Replay
                        </Badge>
                      )}
                      <Badge variant="success" className="text-[10px] uppercase font-mono">
                        {simResult.status}
                      </Badge>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-[11px]">
                    <div className="p-2 rounded-lg bg-background border">
                      <div className="text-[10px] text-muted-foreground font-sans">Major Amount</div>
                      <div className="font-bold text-foreground">
                        {simResult.amountMajor} {simResult.currency}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-background border">
                      <div className="text-[10px] text-muted-foreground font-sans">ISO-4217 Minor Units</div>
                      <div className="font-bold text-primary">
                        {simResult.amountMinor.toLocaleString()} ({simResult.currencyDecimals}dp)
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-background border col-span-2 sm:col-span-1">
                      <div className="text-[10px] text-muted-foreground font-sans">Provider Order ID</div>
                      <div className="font-bold truncate" title={simResult.providerOrderId}>
                        {simResult.providerOrderId}
                      </div>
                    </div>
                  </div>

                  <div className="text-[11px] font-mono text-muted-foreground break-all">
                    Checkout URL: <span className="text-foreground">{simResult.checkoutUrl}</span>
                  </div>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setIsSimModalOpen(false)}>
                Close
              </Button>
              <Button
                type="button"
                variant="success"
                size="sm"
                disabled={simulateCheckoutMutation.isPending || !simGatewayId || !simAmount}
                onClick={() => simulateCheckoutMutation.mutate()}
              >
                {simulateCheckoutMutation.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Play className="size-3.5" />
                )}
                Execute Checkout Intent
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ================================================================= */}
        {/* DIALOG 3: ORCHESTRATOR REFUND                                     */}
        {/* ================================================================= */}
        <Dialog open={Boolean(refundTargetTxn)} onOpenChange={(open) => !open && setRefundTargetTxn(null)}>
          <DialogContent className="sm:max-w-md overscroll-contain">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base">
                <RotateCcw className="size-4 text-primary" />
                Issue Idempotent Refund
              </DialogTitle>
              <DialogDescription className="text-xs">
                Process a full or partial ISO-4217 Decimal.js refund for order{" "}
                <span className="font-mono font-semibold text-foreground">{refundTargetTxn?.providerOrderId}</span>.
              </DialogDescription>
            </DialogHeader>

            {refundTargetTxn && (
              <div className="space-y-3 py-1 text-xs">
                <div className="p-3 rounded-lg bg-muted/40 border font-mono text-[11px] flex justify-between">
                  <span>Captured: {refundTargetTxn.amountMajor} {refundTargetTxn.currency}</span>
                  <span>Refunded: {refundTargetTxn.refundedMajor} {refundTargetTxn.currency}</span>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="refund-amount" className="text-xs font-semibold">
                    Refund Amount ({refundTargetTxn.currency}) — leave blank for full remaining
                  </Label>
                  <Input
                    id="refund-amount"
                    type="text"
                    inputMode="decimal"
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(e.target.value)}
                    placeholder="Full remaining refundable balance"
                    className="h-9 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="refund-reason" className="text-xs font-semibold">
                    Reason
                  </Label>
                  <Input
                    id="refund-reason"
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setRefundTargetTxn(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={refundMutation.isPending}
                onClick={() => refundMutation.mutate()}
              >
                {refundMutation.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" />}
                Confirm Refund
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </PlanGuard>
  );
}

export default RazorpayGatewayPage;
