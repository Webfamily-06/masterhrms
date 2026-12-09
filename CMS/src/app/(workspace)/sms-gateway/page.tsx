'use client';

import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard, StatsOverviewGrid } from "@/components/ui/stat-card";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  MessageSquare,
  MessageCircle,
  Send,
  ShieldCheck,
  Smartphone,
  CheckCircle2,
  Layers,
  Settings,
  Loader2,
  Lock,
  Eye,
  EyeOff,
  Search,
  Inbox,
  Activity,
  Mail,
  RefreshCw,
  ArrowRight,
  Users,
  Clock,
  Ticket,
  Globe,
  SlidersHorizontal,
  Repeat,
  Radio,
  UserCheck,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/system-states/empty-state";

// ─── Types Matching Backend Contracts ────────────────────────────────────────

type ProviderCategory = "sms" | "chat_social" | "helpdesk_email";
type ConversationStatus = "open" | "pending" | "resolved" | "escalated";
type EscalationPriority = "low" | "normal" | "high" | "urgent";

interface SmsGatewayConfig {
  provider: "msg91" | "fast2sms";
  apiKeyMasked?: string;
  senderId?: string;
  templateId?: string;
  route?: string;
  dltEntityId?: string;
}

interface MaskedOmnichannelProvider {
  providerKey: string;
  name: string;
  category: ProviderCategory;
  description: string;
  supportsInbound: boolean;
  supportsBulk: boolean;
  requiredFields: string[];
  secretFields: string[];
  requiresCustomUrl: boolean;
  configured: boolean;
  enabled: boolean;
  sandboxMode: boolean;
  priority: number;
  endpointUrl: string | null;
  webhookUrl: string | null;
  serverUrl: string | null;
  fields: Record<string, string | number | boolean>;
  maskedFields: Record<string, string>;
  configuredSecretFields: string[];
  hasSecrets: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

interface DispatchAttemptTelemetry {
  providerKey: string;
  attempt: number;
  status: "delivered" | "sent" | "failed";
  sandboxMode: boolean;
  externalMessageId?: string;
  error?: string;
  latencyMs: number;
}

interface OmnichannelDispatchResult {
  deliveryId: string;
  channel: string;
  category: ProviderCategory;
  providerKey: string;
  primaryProviderKey: string;
  fallbackProviderKey: string | null;
  failedOver: boolean;
  failoverFrom: string | null;
  failoverTo: string | null;
  duplicate: boolean;
  status: "delivered" | "sent" | "failed";
  sandboxMode: boolean;
  recipientMasked: string;
  bodySanitized: string;
  externalMessageId: string;
  idempotencyKey: string | null;
  batchId: string | null;
  attempts: DispatchAttemptTelemetry[];
  dispatchedAt: string;
}

interface OmnichannelBulkDispatchResult {
  batchId: string;
  total: number;
  sent: number;
  failed: number;
  skipped: number;
  deliveries: Array<{
    recipientMasked: string;
    status: "delivered" | "sent" | "failed" | "skipped";
    providerKey?: string;
    deliveryId?: string;
    failedOver?: boolean;
    reason?: string;
  }>;
}

interface OmnichannelDeliveryLog {
  deliveryId: string;
  channel: string;
  category: ProviderCategory;
  providerKey: string;
  primaryProviderKey: string;
  fallbackProviderKey: string | null;
  failedOver: boolean;
  failoverFrom: string | null;
  failoverTo: string | null;
  status: "delivered" | "sent" | "failed";
  sandboxMode: boolean;
  recipientMasked: string;
  bodyPreview: string;
  externalMessageId: string | null;
  idempotencyKey: string | null;
  batchId: string | null;
  attempts: DispatchAttemptTelemetry[];
  actor: string | null;
  createdAt: string;
}

interface InboxMessage {
  id: string;
  direction: "inbound" | "outbound" | "system";
  senderType: "contact" | "agent" | "system";
  senderId: string | null;
  senderName: string;
  body: string;
  channel: string;
  providerKey: string;
  deliveryId: string | null;
  createdAt: string;
}

interface OmnichannelConversation {
  id: string;
  channel: string;
  category: ProviderCategory;
  providerKey: string;
  externalThreadId: string;
  senderName: string;
  senderHandle: string;
  senderHandleMasked: string;
  status: ConversationStatus;
  priority: EscalationPriority;
  assignedAgentId: string | null;
  assignedAgentName: string | null;
  slaDueAt: string;
  firstResponseAt: string | null;
  resolvedAt: string | null;
  escalatedTicketRef: string | null;
  escalationPriority: EscalationPriority | null;
  escalationSummary: string | null;
  escalatedAt: string | null;
  escalatedBy: string | null;
  messages: InboxMessage[];
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
}

const URL_FIELD_KEYS = ["endpointUrl", "webhookUrl", "serverUrl"] as const;

function humanizeFieldKey(key: string): string {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function formatCategoryLabel(category: ProviderCategory): string {
  if (category === "sms") return "SMS Gateway";
  if (category === "chat_social") return "Chat & Social";
  return "Email & Helpdesk";
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getSlaBadgeMeta(conv: OmnichannelConversation): {
  label: string;
  variant: "success" | "warning" | "destructive" | "secondary";
} {
  if (conv.status === "resolved") {
    return { label: "SLA Met", variant: "success" };
  }
  const dueMs = new Date(conv.slaDueAt).getTime();
  if (Number.isNaN(dueMs)) {
    return { label: "SLA Active", variant: "secondary" };
  }
  const diffMin = Math.round((dueMs - Date.now()) / 60000);
  if (diffMin < 0) {
    return { label: `SLA Overdue (${Math.abs(diffMin)}m)`, variant: "destructive" };
  }
  if (diffMin <= 45) {
    return { label: `SLA Due in ${diffMin}m`, variant: "warning" };
  }
  const hrs = Math.max(1, Math.round(diffMin / 60));
  return { label: `SLA ${hrs}h left`, variant: "success" };
}

function parseTemplateVarsText(raw: string): Record<string, string> | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (v !== undefined && v !== null) out[k] = String(v);
      }
      return Object.keys(out).length > 0 ? out : undefined;
    }
  } catch {
    // Fallback to key=value lines
  }
  const out: Record<string, string> = {};
  for (const line of trimmed.split(/\r?\n/)) {
    const idx = line.indexOf("=");
    if (idx > 0) {
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim();
      if (k) out[k] = v;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function getRecipientHint(provider?: MaskedOmnichannelProvider): {
  label: string;
  placeholder: string;
  helper: string;
} {
  if (!provider || provider.category === "sms" || provider.providerKey === "whatsapp") {
    return {
      label: "Recipient Phone (E.164)",
      placeholder: "+14155552671",
      helper: "ITU-T E.164 format required for SMS and WhatsApp (8-15 digits with country code).",
    };
  }
  if (provider.providerKey === "email_smtp") {
    return {
      label: "Recipient Email Address",
      placeholder: "employee@company.com",
      helper: "Valid email address required for SMTP transactional delivery.",
    };
  }
  return {
    label: "Recipient Handle / Channel ID",
    placeholder: provider.providerKey === "slack" ? "#hr-alerts" : "@recipient_handle",
    helper: `Target channel, handle, or chat identifier for ${provider.name}.`,
  };
}

function SmsGatewayPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState("channels");

  // ── Channels Tab State ───────────────────────────────────────────────────
  const [categoryFilter, setCategoryFilter] = useState<"all" | ProviderCategory>("all");
  const [channelSearch, setChannelSearch] = useState("");
  const [enabledOnlyFilter, setEnabledOnlyFilter] = useState(false);

  // Configure Channel Dialog State
  const [configDialogProvider, setConfigDialogProvider] =
    useState<MaskedOmnichannelProvider | null>(null);
  const [cfgEnabled, setCfgEnabled] = useState(true);
  const [cfgSandbox, setCfgSandbox] = useState(true);
  const [cfgPriority, setCfgPriority] = useState("100");
  const [cfgFields, setCfgFields] = useState<Record<string, string>>({});
  const [cfgSecrets, setCfgSecrets] = useState<Record<string, string>>({});
  const [cfgUrls, setCfgUrls] = useState<Record<string, string>>({});
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, boolean>>({});

  // ── Unified Inbox State ──────────────────────────────────────────────────
  const [inboxStatusFilter, setInboxStatusFilter] = useState<"all" | ConversationStatus>("all");
  const [inboxSearch, setInboxSearch] = useState("");
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [replyFallbackProvider, setReplyFallbackProvider] = useState("__auto__");
  const [replySimulateFailover, setReplySimulateFailover] = useState(false);

  // Simulate Inbound Dialog State
  const [showInboundModal, setShowInboundModal] = useState(false);
  const [inbProviderKey, setInbProviderKey] = useState("whatsapp");
  const [inbExternalThreadId, setInbExternalThreadId] = useState("");
  const [inbSenderName, setInbSenderName] = useState("Jordan Taylor");
  const [inbSenderHandle, setInbSenderHandle] = useState("+14155550199");
  const [inbPriority, setInbPriority] = useState<EscalationPriority>("normal");
  const [inbBody, setInbBody] = useState(
    "Hello HR team, could you confirm my updated payslip and leave balance?"
  );

  // Escalate Dialog State
  const [showEscalateModal, setShowEscalateModal] = useState(false);
  const [escalatePriority, setEscalatePriority] = useState<EscalationPriority>("high");
  const [escalateSummary, setEscalateSummary] = useState("");

  // ── Dispatch & Failover Tab State ────────────────────────────────────────
  const [dispatchPrimary, setDispatchPrimary] = useState("twilio");
  const [dispatchFallback, setDispatchFallback] = useState("__auto__");
  const [dispatchRecipient, setDispatchRecipient] = useState("+14155552671");
  const [dispatchIdempotencyKey, setDispatchIdempotencyKey] = useState("");
  const [dispatchBody, setDispatchBody] = useState(
    "Hello {{name}}, your MasterHRMS security code is {{code}}. Valid for 5 minutes."
  );
  const [dispatchVarsText, setDispatchVarsText] = useState('{"name": "Alex", "code": "482910"}');
  const [dispatchSimulateFailover, setDispatchSimulateFailover] = useState(false);
  const [lastDispatchResult, setLastDispatchResult] =
    useState<OmnichannelDispatchResult | null>(null);

  // Bulk Dispatch State
  const [bulkPrimary, setBulkPrimary] = useState("twilio");
  const [bulkFallback, setBulkFallback] = useState("__auto__");
  const [bulkRecipientsText, setBulkRecipientsText] = useState(
    "+14155550101\n+14155550102\n+14155550101"
  );
  const [bulkBody, setBulkBody] = useState(
    "Shift reminder for {{team}}: morning standup starts at 09:00."
  );
  const [bulkVarsText, setBulkVarsText] = useState('{"team": "Operations"}');
  const [bulkSimulateFailover, setBulkSimulateFailover] = useState(false);
  const [lastBulkResult, setLastBulkResult] = useState<OmnichannelBulkDispatchResult | null>(null);

  // Delivery Logs Filter State
  const [logsFailedOverOnly, setLogsFailedOverOnly] = useState(false);
  const [logsStatusFilter, setLogsStatusFilter] = useState<"all" | "delivered" | "sent" | "failed">(
    "all"
  );

  // ── Legacy SMS Direct State (100% Preserved) ─────────────────────────────
  const [provider, setProvider] = useState<"msg91" | "fast2sms">("msg91");
  const [showTestModal, setShowTestModal] = useState(false);
  const [authKey, setAuthKey] = useState("");
  const [showLegacyAuthKey, setShowLegacyAuthKey] = useState(false);
  const [senderId, setSenderId] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [routeType, setRouteType] = useState("dlt");
  const [dltEntityId, setDltEntityId] = useState("");
  const [testRecipient, setTestRecipient] = useState("+919876543210");
  const [testMessage, setTestMessage] = useState(
    "Your Master ERP verification code is 482910. Valid for 5 minutes."
  );

  // ── Queries ──────────────────────────────────────────────────────────────

  const {
    data: providersPayload,
    isLoading: providersLoading,
    refetch: refetchProviders,
  } = useQuery<{
    providers: MaskedOmnichannelProvider[];
    counts: { sms: number; chat_social: number; helpdesk_email: number };
  }>({
    queryKey: ["omnichannel-providers"],
    queryFn: async () => {
      try {
        const res = await api.get<any>("/sms-gateway/omnichannel/providers");
        const raw = res?.data || res || {};
        const list: MaskedOmnichannelProvider[] = Array.isArray(raw?.providers)
          ? raw.providers
          : Array.isArray(raw)
            ? raw
            : [];
        const counts = raw?.counts || {
          sms: list.filter((p) => p.category === "sms").length,
          chat_social: list.filter((p) => p.category === "chat_social").length,
          helpdesk_email: list.filter((p) => p.category === "helpdesk_email").length,
        };
        return { providers: list, counts };
      } catch {
        return { providers: [], counts: { sms: 0, chat_social: 0, helpdesk_email: 0 } };
      }
    },
    staleTime: 10000,
  });

  const providers = providersPayload?.providers || [];
  const providerCounts = providersPayload?.counts || {
    sms: 11,
    chat_social: 8,
    helpdesk_email: 2,
  };

  const {
    data: conversations = [],
    isLoading: inboxLoading,
    refetch: refetchInbox,
  } = useQuery<OmnichannelConversation[]>({
    queryKey: ["omnichannel-inbox-conversations"],
    queryFn: async () => {
      try {
        const res = await api.get<any>("/sms-gateway/inbox/conversations", {
          params: { limit: 100 },
        });
        const raw = res?.data || res || {};
        return Array.isArray(raw?.conversations)
          ? raw.conversations
          : Array.isArray(raw)
            ? raw
            : [];
      } catch {
        return [];
      }
    },
    staleTime: 5000,
  });

  const {
    data: deliveryLogs = [],
    isLoading: logsLoading,
    refetch: refetchLogs,
  } = useQuery<OmnichannelDeliveryLog[]>({
    queryKey: ["omnichannel-delivery-logs"],
    queryFn: async () => {
      try {
        const res = await api.get<any>("/sms-gateway/omnichannel/logs", {
          params: { limit: 100 },
        });
        const raw = res?.data || res || {};
        return Array.isArray(raw?.logs) ? raw.logs : Array.isArray(raw) ? raw : [];
      } catch {
        return [];
      }
    },
    staleTime: 5000,
  });

  // Legacy SMS Direct Config Query
  const {
    data: legacyConfig,
    isLoading: legacyLoading,
    refetch: refetchLegacyConfig,
  } = useQuery<SmsGatewayConfig>({
    queryKey: ["tenant-sms-gateway-config"],
    queryFn: async () => {
      try {
        const res = await api.get<any>("/sms-gateway/config");
        const raw = res?.data || res || {};
        return raw?.config || { provider: "msg91" };
      } catch {
        return { provider: "msg91" };
      }
    },
    staleTime: 5000,
  });

  useEffect(() => {
    if (legacyConfig) {
      if (legacyConfig.provider) setProvider(legacyConfig.provider);
      if (legacyConfig.senderId) setSenderId(legacyConfig.senderId);
      if (legacyConfig.templateId) setTemplateId(legacyConfig.templateId);
      if (legacyConfig.route) setRouteType(legacyConfig.route);
      if (legacyConfig.dltEntityId) setDltEntityId(legacyConfig.dltEntityId);
    }
  }, [legacyConfig]);

  // ── Derived Metrics & Filtered Views ─────────────────────────────────────

  const activeRailsCount = useMemo(
    () => providers.filter((p) => p.configured && p.enabled).length,
    [providers]
  );
  const configuredRailsCount = useMemo(
    () => providers.filter((p) => p.configured).length,
    [providers]
  );
  const openThreadsCount = useMemo(
    () => conversations.filter((c) => c.status !== "resolved").length,
    [conversations]
  );
  const escalatedCount = useMemo(
    () => conversations.filter((c) => c.status === "escalated" || Boolean(c.escalatedTicketRef)).length,
    [conversations]
  );
  const failedOverLogsCount = useMemo(
    () => deliveryLogs.filter((l) => l.failedOver).length,
    [deliveryLogs]
  );

  const filteredProviders = useMemo(() => {
    const q = channelSearch.trim().toLowerCase();
    return providers.filter((p) => {
      if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
      if (enabledOnlyFilter && !p.enabled) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.providerKey.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [providers, categoryFilter, enabledOnlyFilter, channelSearch]);

  const filteredConversations = useMemo(() => {
    const q = inboxSearch.trim().toLowerCase();
    return conversations.filter((c) => {
      if (inboxStatusFilter !== "all" && c.status !== inboxStatusFilter) return false;
      if (!q) return true;
      return (
        c.senderName.toLowerCase().includes(q) ||
        c.senderHandleMasked.toLowerCase().includes(q) ||
        c.externalThreadId.toLowerCase().includes(q) ||
        c.providerKey.toLowerCase().includes(q) ||
        (c.escalatedTicketRef && c.escalatedTicketRef.toLowerCase().includes(q)) ||
        c.messages.some((m) => m.body.toLowerCase().includes(q))
      );
    });
  }, [conversations, inboxStatusFilter, inboxSearch]);

  const activeConversation = useMemo(() => {
    if (!filteredConversations.length) return null;
    if (selectedConversationId) {
      const match = filteredConversations.find((c) => c.id === selectedConversationId);
      if (match) return match;
    }
    return filteredConversations[0];
  }, [filteredConversations, selectedConversationId]);

  const filteredLogs = useMemo(() => {
    return deliveryLogs.filter((l) => {
      if (logsFailedOverOnly && !l.failedOver) return false;
      if (logsStatusFilter !== "all" && l.status !== logsStatusFilter) return false;
      return true;
    });
  }, [deliveryLogs, logsFailedOverOnly, logsStatusFilter]);

  const selectedPrimaryProviderDef = useMemo(
    () => providers.find((p) => p.providerKey === dispatchPrimary),
    [providers, dispatchPrimary]
  );

  const selectedBulkProviderDef = useMemo(
    () => providers.find((p) => p.providerKey === bulkPrimary),
    [providers, bulkPrimary]
  );

  const selectedInboundProviderDef = useMemo(
    () => providers.find((p) => p.providerKey === inbProviderKey),
    [providers, inbProviderKey]
  );

  // ── Channel Configuration Dialog Open Helper ─────────────────────────────

  const openConfigureChannel = (item: MaskedOmnichannelProvider) => {
    setConfigDialogProvider(item);
    setCfgEnabled(item.configured ? item.enabled : true);
    setCfgSandbox(item.sandboxMode ?? true);
    setCfgPriority(String(item.priority ?? 100));

    const nextFields: Record<string, string> = {};
    const secretSet = new Set(item.secretFields || []);
    for (const key of item.requiredFields || []) {
      if (!secretSet.has(key) && !(URL_FIELD_KEYS as readonly string[]).includes(key)) {
        const existing = item.fields?.[key];
        nextFields[key] = existing !== undefined && existing !== null ? String(existing) : "";
      }
    }
    setCfgFields(nextFields);
    setCfgSecrets({});
    setRevealedSecrets({});
    setCfgUrls({
      endpointUrl: item.endpointUrl || "",
      webhookUrl: item.webhookUrl || "",
      serverUrl: item.serverUrl || "",
    });
  };

  const dialogSchema = useMemo(() => {
    if (!configDialogProvider) {
      return { regularFields: [] as string[], secretFields: [] as string[], urlFields: [] as string[] };
    }
    const secretSet = new Set(configDialogProvider.secretFields || []);
    const urlSet = new Set<string>();
    const regularFields: string[] = [];
    const secretFields: string[] = [];

    for (const key of configDialogProvider.requiredFields || []) {
      if ((URL_FIELD_KEYS as readonly string[]).includes(key)) {
        urlSet.add(key);
      } else if (secretSet.has(key)) {
        if (!secretFields.includes(key)) secretFields.push(key);
      } else if (!regularFields.includes(key)) {
        regularFields.push(key);
      }
    }
    for (const key of configDialogProvider.secretFields || []) {
      if (!secretFields.includes(key)) secretFields.push(key);
    }
    if (configDialogProvider.requiresCustomUrl && urlSet.size === 0) {
      urlSet.add("endpointUrl");
    }
    if (configDialogProvider.endpointUrl) urlSet.add("endpointUrl");
    if (configDialogProvider.webhookUrl) urlSet.add("webhookUrl");
    if (configDialogProvider.serverUrl) urlSet.add("serverUrl");

    return {
      regularFields,
      secretFields,
      urlFields: Array.from(urlSet),
    };
  }, [configDialogProvider]);

  // ── Mutations ────────────────────────────────────────────────────────────

  const saveProviderMutation = useMutation({
    mutationFn: async () => {
      if (!configDialogProvider) return;
      const parsedPriority = Number(cfgPriority);
      const priority =
        Number.isFinite(parsedPriority) && parsedPriority >= 1
          ? Math.min(1000, Math.floor(parsedPriority))
          : 100;

      const secretsPayload: Record<string, string> = {};
      for (const [k, v] of Object.entries(cfgSecrets)) {
        if (v.trim()) secretsPayload[k] = v.trim();
      }

      const payload: Record<string, any> = {
        enabled: cfgEnabled,
        sandboxMode: cfgSandbox,
        priority,
        fields: cfgFields,
        ...(Object.keys(secretsPayload).length > 0 ? { secrets: secretsPayload } : {}),
      };

      for (const urlKey of dialogSchema.urlFields) {
        payload[urlKey] = cfgUrls[urlKey]?.trim() || null;
      }

      return api.put(`/sms-gateway/omnichannel/providers/${configDialogProvider.providerKey}`, payload);
    },
    onSuccess: () => {
      toast.success(
        `${configDialogProvider?.name || "Channel"} configuration saved to encrypted Vault.`
      );
      setConfigDialogProvider(null);
      setCfgSecrets({});
      setRevealedSecrets({});
      qc.invalidateQueries({ queryKey: ["omnichannel-providers"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to save channel configuration.");
    },
  });

  const dispatchMutation = useMutation({
    mutationFn: async () => {
      const templateVars = parseTemplateVarsText(dispatchVarsText);
      const res = await api.post<any>("/sms-gateway/omnichannel/dispatch", {
        providerKey: dispatchPrimary,
        ...(dispatchFallback !== "__auto__" ? { fallbackProviderKey: dispatchFallback } : {}),
        recipient: dispatchRecipient.trim(),
        body: dispatchBody.trim(),
        ...(templateVars ? { templateVars } : {}),
        ...(dispatchIdempotencyKey.trim()
          ? { idempotencyKey: dispatchIdempotencyKey.trim() }
          : {}),
        simulatePrimaryFailure: dispatchSimulateFailover,
      });
      const raw = res?.data || res || {};
      return (raw?.delivery || raw) as OmnichannelDispatchResult;
    },
    onSuccess: (result) => {
      setLastDispatchResult(result);
      if (result.failedOver) {
        toast.success(
          `Failover succeeded: ${result.failoverFrom} -> ${result.failoverTo} (${result.deliveryId})`
        );
      } else if (result.duplicate) {
        toast.info(`Idempotent replay detected: returned cached delivery ${result.deliveryId}`);
      } else {
        toast.success(`Dispatched via ${result.providerKey} (${result.status})`);
      }
      qc.invalidateQueries({ queryKey: ["omnichannel-delivery-logs"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to dispatch omnichannel message.");
      qc.invalidateQueries({ queryKey: ["omnichannel-delivery-logs"] });
    },
  });

  const bulkDispatchMutation = useMutation({
    mutationFn: async () => {
      const recipients = bulkRecipientsText
        .split(/[\r\n,;]+/)
        .map((r) => r.trim())
        .filter(Boolean);
      const templateVars = parseTemplateVarsText(bulkVarsText);
      const res = await api.post<any>("/sms-gateway/omnichannel/bulk-dispatch", {
        providerKey: bulkPrimary,
        ...(bulkFallback !== "__auto__" ? { fallbackProviderKey: bulkFallback } : {}),
        recipients,
        body: bulkBody.trim(),
        ...(templateVars ? { templateVars } : {}),
        simulatePrimaryFailure: bulkSimulateFailover,
      });
      return (res?.data || res || {}) as OmnichannelBulkDispatchResult;
    },
    onSuccess: (result) => {
      setLastBulkResult(result);
      toast.success(
        `Bulk batch ${result.batchId}: ${result.sent} sent, ${result.skipped} skipped, ${result.failed} failed.`
      );
      qc.invalidateQueries({ queryKey: ["omnichannel-delivery-logs"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Bulk dispatch failed.");
    },
  });

  const simulateInboundMutation = useMutation({
    mutationFn: async () => {
      const threadId = inbExternalThreadId.trim() || `thread_${Date.now()}`;
      const res = await api.post<any>("/sms-gateway/inbox/inbound", {
        providerKey: inbProviderKey,
        externalThreadId: threadId,
        senderName: inbSenderName.trim(),
        senderHandle: inbSenderHandle.trim(),
        priority: inbPriority,
        body: inbBody.trim(),
      });
      return res?.data || res || {};
    },
    onSuccess: (data) => {
      const convId = data?.conversation?.id;
      toast.success("Inbound omnichannel message ingested into Unified Inbox.");
      setShowInboundModal(false);
      setInbExternalThreadId("");
      if (convId) setSelectedConversationId(convId);
      setActiveTab("inbox");
      qc.invalidateQueries({ queryKey: ["omnichannel-inbox-conversations"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to simulate inbound message.");
    },
  });

  const replyMutation = useMutation({
    mutationFn: async () => {
      if (!activeConversation) return;
      return api.post<any>(`/sms-gateway/inbox/conversations/${activeConversation.id}/reply`, {
        body: replyBody.trim(),
        ...(replyFallbackProvider !== "__auto__"
          ? { fallbackProviderKey: replyFallbackProvider }
          : {}),
        simulatePrimaryFailure: replySimulateFailover,
      });
    },
    onSuccess: (res) => {
      const raw = res?.data || res || {};
      const failedOver = raw?.dispatch?.failedOver;
      toast.success(
        failedOver
          ? `Reply delivered via failover (${raw?.dispatch?.providerKey}).`
          : "Agent reply dispatched and appended to thread."
      );
      setReplyBody("");
      qc.invalidateQueries({ queryKey: ["omnichannel-inbox-conversations"] });
      qc.invalidateQueries({ queryKey: ["omnichannel-delivery-logs"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to send reply.");
    },
  });

  const updateConversationMutation = useMutation({
    mutationFn: async (payload: {
      id: string;
      status?: ConversationStatus;
      assignedAgentId?: string;
      assignedAgentName?: string;
    }) => {
      return api.patch<any>(`/sms-gateway/inbox/conversations/${payload.id}`, {
        ...(payload.status ? { status: payload.status } : {}),
        ...(payload.assignedAgentId ? { assignedAgentId: payload.assignedAgentId } : {}),
        ...(payload.assignedAgentName ? { assignedAgentName: payload.assignedAgentName } : {}),
      });
    },
    onSuccess: () => {
      toast.success("Conversation updated.");
      qc.invalidateQueries({ queryKey: ["omnichannel-inbox-conversations"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to update conversation.");
    },
  });

  const escalateMutation = useMutation({
    mutationFn: async () => {
      if (!activeConversation) return;
      const res = await api.post<any>(
        `/sms-gateway/inbox/conversations/${activeConversation.id}/escalate`,
        {
          priority: escalatePriority,
          summary: escalateSummary.trim(),
        }
      );
      return res?.data || res || {};
    },
    onSuccess: (data) => {
      toast.success(`Escalated to Helpdesk Ticket ${data?.ticketRef || "created"}.`);
      setShowEscalateModal(false);
      setEscalateSummary("");
      qc.invalidateQueries({ queryKey: ["omnichannel-inbox-conversations"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to escalate conversation.");
    },
  });

  // Legacy SMS Direct Mutations (100% Preserved)
  const saveLegacyMutation = useMutation({
    mutationFn: async () => {
      return api.put("/sms-gateway/config", {
        provider,
        authKey: authKey.trim() || undefined,
        senderId: senderId.trim(),
        templateId: templateId.trim(),
        route: routeType.trim(),
        dltEntityId: dltEntityId.trim(),
      });
    },
    onSuccess: () => {
      toast.success("SMS Gateway configuration saved successfully!");
      setAuthKey("");
      refetchLegacyConfig();
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to update SMS gateway configuration.");
    },
  });

  const testSendMutation = useMutation({
    mutationFn: async () => {
      return api.post<{ success: boolean; messageId: string }>("/sms-gateway/test-send", {
        recipient: testRecipient.trim(),
        message: testMessage.trim(),
      });
    },
    onSuccess: (res) => {
      const raw = (res as any)?.data || res || {};
      toast.success(
        `Test SMS dispatched to sandbox! Message ID: ${raw?.messageId || "simulated"}`
      );
      setShowTestModal(false);
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to dispatch test SMS.");
    },
  });

  const handleRefreshAll = () => {
    refetchProviders();
    refetchInbox();
    refetchLogs();
    refetchLegacyConfig();
    toast.info("Refreshing omnichannel telemetry...");
  };

  const renderCategoryIcon = (category: ProviderCategory, className = "size-4") => {
    if (category === "sms") return <Smartphone className={className} />;
    if (category === "chat_social") return <MessageCircle className={className} />;
    return <Mail className={className} />;
  };

  const recipientHint = getRecipientHint(selectedPrimaryProviderDef);
  const bulkRecipientHint = getRecipientHint(selectedBulkProviderDef);
  const inboundRecipientHint = getRecipientHint(selectedInboundProviderDef);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Omnichannel Messaging & Unified Inbox"
        description="Configure all 21 SMS, chat, social, and helpdesk adapters with Vault AES-256-GCM encryption, automatic failover dispatch, and unified SLA inbox triage."
        icon={MessageSquare}
        badge={
          <Badge variant="soft" className="text-[11px] font-mono">
            21-Provider Broker
          </Badge>
        }
        actions={
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleRefreshAll}
            >
              <RefreshCw className="size-3.5" /> Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowInboundModal(true)}
            >
              <Inbox className="size-3.5 text-primary" /> Simulate Inbound
            </Button>
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={() => setActiveTab("dispatch")}
            >
              <Send className="size-3.5" /> Dispatch & Failover
            </Button>
          </>
        }
      />

      {/* 4 KPI StatCards */}
      <StatsOverviewGrid columns={4}>
        <StatCard
          title="Total Channels"
          value={providers.length || 21}
          icon={Layers}
          variant="primary"
          isLoading={providersLoading}
          description={`${providerCounts.sms} SMS, ${providerCounts.chat_social} Chat/Social, ${providerCounts.helpdesk_email} Email/Desk`}
        />
        <StatCard
          title="Configured Active Rails"
          value={activeRailsCount}
          icon={ShieldCheck}
          variant="success"
          isLoading={providersLoading}
          description={`${configuredRailsCount} stored in Vault AES-256-GCM`}
        />
        <StatCard
          title="Open Inbox Threads"
          value={openThreadsCount}
          icon={Inbox}
          variant="warning"
          isLoading={inboxLoading}
          description={`${escalatedCount} escalated to Helpdesk`}
        />
        <StatCard
          title="Recent Dispatches"
          value={deliveryLogs.length}
          icon={Activity}
          variant="info"
          isLoading={logsLoading}
          description={`${failedOverLogsCount} routed via failover`}
        />
      </StatsOverviewGrid>

      {/* Main 4-Tab Workspace */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList
          aria-label="Omnichannel messaging sections"
          className="flex w-full justify-start flex-nowrap overflow-x-auto h-auto p-1 gap-1"
        >
          <TabsTrigger
            value="channels"
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Radio className="size-3.5" />
            <span>All 21 Channels</span>
            <Badge variant="soft" className="text-[10px] px-1.5 py-0">
              {providers.length || 21}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="inbox"
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Inbox className="size-3.5" />
            <span>Unified Inbox</span>
            <Badge variant={openThreadsCount > 0 ? "warning" : "secondary"} className="text-[10px] px-1.5 py-0">
              {conversations.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="dispatch"
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Repeat className="size-3.5" />
            <span>Dispatch & Failover</span>
          </TabsTrigger>
          <TabsTrigger
            value="legacy"
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Smartphone className="size-3.5" />
            <span>Legacy SMS Direct</span>
          </TabsTrigger>
        </TabsList>

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TAB 1: ALL 21 CHANNELS                                              */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="channels" className="space-y-4">
          <Card className="p-4">
            <search
              aria-label="Filter omnichannel messaging providers"
              className="flex flex-col lg:flex-row lg:items-center justify-between gap-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={categoryFilter === "all" ? "primary" : "outline"}
                  onClick={() => setCategoryFilter("all")}
                >
                  All ({providers.length || 21})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={categoryFilter === "sms" ? "primary" : "outline"}
                  onClick={() => setCategoryFilter("sms")}
                >
                  <Smartphone className="size-3.5" /> SMS Gateways ({providerCounts.sms})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={categoryFilter === "chat_social" ? "primary" : "outline"}
                  onClick={() => setCategoryFilter("chat_social")}
                >
                  <MessageCircle className="size-3.5" /> Chat & Social ({providerCounts.chat_social})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={categoryFilter === "helpdesk_email" ? "primary" : "outline"}
                  onClick={() => setCategoryFilter("helpdesk_email")}
                >
                  <Mail className="size-3.5" /> Email & Helpdesk ({providerCounts.helpdesk_email})
                </Button>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <div className="relative min-w-[230px]">
                  <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                  <Input
                    type="search"
                    aria-label="Search channels"
                    placeholder="Search 21 channels..."
                    value={channelSearch}
                    onChange={(e) => setChannelSearch(e.target.value)}
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="pl-8 h-9 text-xs"
                  />
                </div>
                <div className="flex items-center gap-2 rounded-lg border border-border/80 px-3 py-1.5 bg-muted/20">
                  <Switch
                    id="channels-enabled-only"
                    checked={enabledOnlyFilter}
                    onCheckedChange={setEnabledOnlyFilter}
                  />
                  <Label htmlFor="channels-enabled-only" className="text-xs font-medium cursor-pointer">
                    Enabled only
                  </Label>
                </div>
              </div>
            </search>
          </Card>

          {providersLoading ? (
            <Card className="p-12 text-center">
              <Loader2 className="size-7 animate-spin mx-auto text-primary" />
              <p className="text-xs text-muted-foreground mt-2">
                Loading 21 omnichannel provider adapters...
              </p>
            </Card>
          ) : filteredProviders.length === 0 ? (
            <Card className="p-12 text-center space-y-2">
              <Search className="size-7 mx-auto text-muted-foreground" />
              <p className="text-sm font-semibold text-foreground">No matching messaging channels</p>
              <p className="text-xs text-muted-foreground">
                Adjust your category pill, enabled toggle, or search keyword to view adapters.
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredProviders.map((item) => (
                <Card key={item.providerKey} className="flex flex-col justify-between">
                  <CardHeader className="p-4 pb-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="size-9 rounded-lg bg-primary/10 text-primary border border-primary/20 grid place-items-center shrink-0">
                          {renderCategoryIcon(item.category, "size-4")}
                        </div>
                        <div className="min-w-0">
                          <CardTitle className="text-sm font-bold truncate">{item.name}</CardTitle>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span className="text-[11px] font-mono text-muted-foreground">
                              {item.providerKey}
                            </span>
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                              {formatCategoryLabel(item.category)}
                            </Badge>
                          </div>
                        </div>
                      </div>
                      <Badge
                        variant={
                          item.configured && item.enabled
                            ? "success"
                            : item.configured
                              ? "secondary"
                              : "outline"
                        }
                        className="text-[10px] shrink-0"
                      >
                        {item.configured && item.enabled
                          ? "Active"
                          : item.configured
                            ? "Disabled"
                            : "Unconfigured"}
                      </Badge>
                    </div>
                    <CardDescription className="text-xs leading-relaxed line-clamp-2">
                      {item.description}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="px-4 pb-3 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={item.sandboxMode ? "warning" : "info"}
                        className="text-[10px] px-1.5 py-0"
                      >
                        {item.sandboxMode ? "Sandbox" : "Live"}
                      </Badge>
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-mono">
                        Priority {item.priority}
                      </Badge>
                      {item.supportsInbound && (
                        <Badge variant="soft" className="text-[10px] px-1.5 py-0">
                          Two-Way Inbox
                        </Badge>
                      )}
                      {item.supportsBulk && (
                        <Badge variant="purple" className="text-[10px] px-1.5 py-0">
                          Bulk Ready
                        </Badge>
                      )}
                      {item.requiresCustomUrl && (
                        <Badge variant="info" className="text-[10px] px-1.5 py-0">
                          SSRF HTTPS Guard
                        </Badge>
                      )}
                    </div>

                    <div className="rounded-lg bg-muted/40 border border-border/60 p-2.5 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-muted-foreground flex items-center gap-1">
                          <Lock className="size-3 text-emerald-600" /> Vault Secrets
                        </span>
                        <span className="font-mono font-semibold text-foreground">
                          {item.configuredSecretFields.length} / {item.secretFields.length}
                        </span>
                      </div>
                      {item.configuredSecretFields.length > 0 ? (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {item.configuredSecretFields.slice(0, 3).map((sk) => (
                            <span
                              key={sk}
                              className="text-[10px] font-mono bg-background border border-border/70 rounded px-1.5 py-0.5 text-muted-foreground"
                            >
                              {sk}: {item.maskedFields?.[sk] || "****"}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[10px] text-muted-foreground">
                          Required: {item.requiredFields.join(", ")}
                        </p>
                      )}
                    </div>
                  </CardContent>

                  <CardFooter className="px-4 py-3 border-t border-border/70 flex items-center justify-between gap-2 bg-muted/10">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="flex-1 text-xs"
                      onClick={() => openConfigureChannel(item)}
                    >
                      <Settings className="size-3.5" /> Configure Channel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="soft"
                      className="text-xs"
                      onClick={() => {
                        setDispatchPrimary(item.providerKey);
                        setBulkPrimary(item.providerKey);
                        setActiveTab("dispatch");
                      }}
                    >
                      <Send className="size-3.5" /> Dispatch
                    </Button>
                  </CardFooter>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TAB 2: UNIFIED INBOX                                                */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="inbox" className="space-y-4">
          <Card className="p-4">
            <search
              aria-label="Filter unified inbox conversations"
              className="flex flex-col md:flex-row md:items-center justify-between gap-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                {(["all", "open", "pending", "resolved", "escalated"] as const).map((st) => (
                  <Button
                    key={st}
                    type="button"
                    size="sm"
                    variant={inboxStatusFilter === st ? "primary" : "outline"}
                    onClick={() => setInboxStatusFilter(st)}
                    className="capitalize"
                  >
                    {st === "all" ? `All (${conversations.length})` : st}
                  </Button>
                ))}
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative min-w-[220px]">
                  <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                  <Input
                    type="search"
                    aria-label="Search inbox threads"
                    placeholder="Search sender, thread, ticket..."
                    value={inboxSearch}
                    onChange={(e) => setInboxSearch(e.target.value)}
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="pl-8 h-9 text-xs"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => setShowInboundModal(true)}
                >
                  <Inbox className="size-3.5" /> Simulate Inbound
                </Button>
              </div>
            </search>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Thread List */}
            <Card className="lg:col-span-5 overflow-hidden">
              <CardHeader className="p-4 border-b bg-muted/20">
                <CardTitle className="text-sm font-bold flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Users className="size-4 text-primary" /> Multi-Channel Threads
                  </span>
                  <Badge variant="outline" className="text-[11px] font-mono">
                    {filteredConversations.length}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 max-h-[620px] overflow-y-auto divide-y divide-border/70">
                {inboxLoading ? (
                  <div className="p-10 text-center">
                    <Loader2 className="size-6 animate-spin mx-auto text-primary" />
                    <p className="text-xs text-muted-foreground mt-2">Loading inbox threads...</p>
                  </div>
                ) : filteredConversations.length === 0 ? (
                  <div className="p-10 text-center space-y-3">
                    <Inbox className="size-8 mx-auto text-muted-foreground" />
                    <div>
                      <p className="text-sm font-semibold text-foreground">No inbox conversations</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Simulate an inbound WhatsApp, SMS, Telegram, or Slack thread to test agent triage.
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setShowInboundModal(true)}
                    >
                      <Inbox className="size-3.5" /> Simulate Inbound Message
                    </Button>
                  </div>
                ) : (
                  filteredConversations.map((conv) => {
                    const isSelected = activeConversation?.id === conv.id;
                    const sla = getSlaBadgeMeta(conv);
                    const lastMsg = conv.messages[conv.messages.length - 1];
                    return (
                      <button
                        key={conv.id}
                        type="button"
                        onClick={() => setSelectedConversationId(conv.id)}
                        className={`w-full text-left p-4 transition-colors cursor-pointer space-y-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                          isSelected ? "bg-primary/5 border-l-4 border-l-primary" : "hover:bg-muted/40"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-foreground truncate">
                              {conv.senderName}
                            </p>
                            <p className="text-[11px] font-mono text-muted-foreground truncate">
                              {conv.senderHandleMasked} · {conv.providerKey}
                            </p>
                          </div>
                          <span className="text-[10px] text-muted-foreground shrink-0">
                            {formatDateTime(conv.lastMessageAt)}
                          </span>
                        </div>

                        {lastMsg && (
                          <p className="text-xs text-muted-foreground line-clamp-2">
                            {lastMsg.body}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <Badge
                            variant={
                              conv.status === "resolved"
                                ? "success"
                                : conv.status === "escalated"
                                  ? "destructive"
                                  : conv.status === "pending"
                                    ? "warning"
                                    : "info"
                            }
                            className="text-[10px] capitalize px-1.5 py-0"
                          >
                            {conv.status}
                          </Badge>
                          <Badge variant={sla.variant} className="text-[10px] px-1.5 py-0 gap-1">
                            <Clock className="size-2.5" /> {sla.label}
                          </Badge>
                          {conv.escalatedTicketRef && (
                            <Badge variant="purple" className="text-[10px] font-mono px-1.5 py-0 gap-1">
                              <Ticket className="size-2.5" /> {conv.escalatedTicketRef}
                            </Badge>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </CardContent>
            </Card>

            {/* Thread Detail & Reply Composer */}
            <Card className="lg:col-span-7">
              {!activeConversation ? (
                <CardContent className="p-12 text-center space-y-2">
                  <MessageSquare className="size-8 mx-auto text-muted-foreground" />
                  <p className="text-sm font-semibold text-foreground">Select a conversation thread</p>
                  <p className="text-xs text-muted-foreground">
                    Choose a thread on the left or simulate an inbound customer message to reply or escalate.
                  </p>
                </CardContent>
              ) : (
                <>
                  <CardHeader className="p-4 border-b bg-muted/20 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <CardTitle className="text-base font-bold">
                            {activeConversation.senderName}
                          </CardTitle>
                          <Badge variant="outline" className="text-[11px] font-mono">
                            {activeConversation.providerKey}
                          </Badge>
                          <Badge
                            variant={getSlaBadgeMeta(activeConversation).variant}
                            className="text-[10px] gap-1"
                          >
                            <Clock className="size-3" />
                            {getSlaBadgeMeta(activeConversation).label}
                          </Badge>
                        </div>
                        <CardDescription className="text-xs font-mono">
                          Handle: {activeConversation.senderHandleMasked} · Thread:{" "}
                          {activeConversation.externalThreadId}
                        </CardDescription>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Select
                          value={activeConversation.status}
                          onValueChange={(val) =>
                            updateConversationMutation.mutate({
                              id: activeConversation.id,
                              status: val as ConversationStatus,
                            })
                          }
                        >
                          <SelectTrigger
                            aria-label="Conversation status"
                            className="h-8 w-[130px] text-xs"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="open">Open</SelectItem>
                            <SelectItem value="pending">Pending</SelectItem>
                            <SelectItem value="resolved">Resolved</SelectItem>
                            <SelectItem value="escalated">Escalated</SelectItem>
                          </SelectContent>
                        </Select>

                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={updateConversationMutation.isPending}
                          onClick={() =>
                            updateConversationMutation.mutate({
                              id: activeConversation.id,
                              assignedAgentId: "agent_current",
                              assignedAgentName: "HR Support Agent",
                            })
                          }
                        >
                          <UserCheck className="size-3.5" />{" "}
                          {activeConversation.assignedAgentName
                            ? `Assigned: ${activeConversation.assignedAgentName}`
                            : "Assign Agent"}
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          variant="warning"
                          onClick={() => {
                            setEscalatePriority(activeConversation.priority || "high");
                            setEscalateSummary(
                              activeConversation.escalationSummary ||
                                `Escalated ${activeConversation.providerKey} conversation from ${activeConversation.senderName}`
                            );
                            setShowEscalateModal(true);
                          }}
                        >
                          <Ticket className="size-3.5" /> Escalate to Ticket
                        </Button>
                      </div>
                    </div>

                    {activeConversation.escalatedTicketRef && (
                      <Alert variant="ghost-warning" className="py-2.5 px-3">
                        <AlertTitle className="text-xs flex items-center gap-1.5">
                          <Ticket className="size-3.5" /> Helpdesk Ticket{" "}
                          <span className="font-mono">{activeConversation.escalatedTicketRef}</span>
                        </AlertTitle>
                        <AlertDescription className="text-[11px]">
                          Priority: {activeConversation.escalationPriority || activeConversation.priority} —{" "}
                          {activeConversation.escalationSummary}
                        </AlertDescription>
                      </Alert>
                    )}
                  </CardHeader>

                  {/* Messages Timeline */}
                  <CardContent className="p-4 space-y-3 max-h-[360px] overflow-y-auto bg-muted/10">
                    {activeConversation.messages.map((msg) => {
                      const isOutbound = msg.direction === "outbound";
                      const isSystem = msg.direction === "system";
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${
                            isSystem
                              ? "items-center"
                              : isOutbound
                                ? "items-end"
                                : "items-start"
                          }`}
                        >
                          <div
                            className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs space-y-1 border ${
                              isSystem
                                ? "bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-300 text-center"
                                : isOutbound
                                  ? "bg-primary text-primary-foreground border-primary"
                                  : "bg-card text-foreground border-border/80"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3 text-[10px] opacity-80">
                              <span className="font-semibold">{msg.senderName}</span>
                              <span>{formatDateTime(msg.createdAt)}</span>
                            </div>
                            <p className="whitespace-pre-wrap leading-relaxed break-words">
                              {msg.body}
                            </p>
                            {msg.deliveryId && (
                              <p className="text-[10px] font-mono opacity-80 pt-0.5">
                                Delivery: {msg.deliveryId} ({msg.providerKey})
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </CardContent>

                  {/* Agent Reply Composer */}
                  <CardFooter className="p-4 border-t block">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!replyBody.trim()) {
                          toast.error("Enter a reply message before sending.");
                          return;
                        }
                        replyMutation.mutate();
                      }}
                      className="space-y-3"
                    >
                      <div className="space-y-1.5">
                        <Label htmlFor="inbox-reply-body" className="text-xs font-semibold">
                          Reply via {activeConversation.providerKey}
                        </Label>
                        <Textarea
                          id="inbox-reply-body"
                          name="replyBody"
                          placeholder="Write your sanitized response to the employee or customer... (Ctrl+Enter to send)"
                          value={replyBody}
                          onChange={(e) => setReplyBody(e.target.value)}
                          onKeyDown={(e) => {
                            if (
                              (e.ctrlKey || e.metaKey) &&
                              e.key === "Enter" &&
                              !e.nativeEvent.isComposing &&
                              replyBody.trim() &&
                              !replyMutation.isPending
                            ) {
                              e.preventDefault();
                              replyMutation.mutate();
                            }
                          }}
                          className="text-xs min-h-[82px]"
                        />
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-3">
                          <div className="flex items-center gap-2">
                            <Label
                              htmlFor="inbox-reply-fallback"
                              className="text-[11px] text-muted-foreground whitespace-nowrap"
                            >
                              Fallback rail:
                            </Label>
                            <Select
                              value={replyFallbackProvider}
                              onValueChange={setReplyFallbackProvider}
                            >
                              <SelectTrigger
                                id="inbox-reply-fallback"
                                className="h-8 w-[160px] text-xs"
                              >
                                <SelectValue placeholder="Auto priority" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__auto__">Auto (Priority Order)</SelectItem>
                                {providers.map((p) => (
                                  <SelectItem key={p.providerKey} value={p.providerKey}>
                                    {p.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <Switch
                              id="inbox-reply-sim-failover"
                              checked={replySimulateFailover}
                              onCheckedChange={setReplySimulateFailover}
                            />
                            <Label
                              htmlFor="inbox-reply-sim-failover"
                              className="text-[11px] text-muted-foreground cursor-pointer"
                            >
                              Simulate primary failover
                            </Label>
                          </div>
                        </div>

                        <Button
                          type="submit"
                          size="sm"
                          variant="primary"
                          disabled={replyMutation.isPending}
                        >
                          {replyMutation.isPending ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Send className="size-3.5" />
                          )}
                          Send Reply
                        </Button>
                      </div>
                    </form>
                  </CardFooter>
                </>
              )}
            </Card>
          </div>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TAB 3: DISPATCH & FAILOVER                                          */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="dispatch" className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
            {/* Single Message Dispatch & Failover Simulator */}
            <Card>
              <CardHeader className="p-5 border-b bg-muted/20">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Send className="size-4 text-primary" /> Single Message & Failover Simulator
                </CardTitle>
                <CardDescription className="text-xs">
                  Tests E.164 normalization, template interpolation, idempotency deduplication, and automatic failover routing.
                </CardDescription>
              </CardHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!dispatchRecipient.trim() || !dispatchBody.trim()) {
                    toast.error("Recipient and message body are required.");
                    return;
                  }
                  dispatchMutation.mutate();
                }}
              >
                <CardContent className="p-5 space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="dispatch-primary" className="text-xs font-semibold">
                        Primary Provider
                      </Label>
                      <Select value={dispatchPrimary} onValueChange={setDispatchPrimary}>
                        <SelectTrigger id="dispatch-primary" className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {providers.map((p) => (
                            <SelectItem key={p.providerKey} value={p.providerKey}>
                              {p.name} ({p.category})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="dispatch-fallback" className="text-xs font-semibold">
                        Fallback Provider
                      </Label>
                      <Select value={dispatchFallback} onValueChange={setDispatchFallback}>
                        <SelectTrigger id="dispatch-fallback" className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__auto__">Auto (Priority Order)</SelectItem>
                          {providers.map((p) => (
                            <SelectItem key={p.providerKey} value={p.providerKey}>
                              {p.name} ({p.category})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="dispatch-recipient" className="text-xs font-semibold">
                        {recipientHint.label} <span aria-hidden="true">*</span>
                      </Label>
                      <Input
                        id="dispatch-recipient"
                        name="recipient"
                        required
                        placeholder={recipientHint.placeholder}
                        value={dispatchRecipient}
                        onChange={(e) => setDispatchRecipient(e.target.value)}
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        className="h-9 text-xs font-mono"
                      />
                      <p className="text-[11px] text-muted-foreground">{recipientHint.helper}</p>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="dispatch-idempotency" className="text-xs font-semibold">
                        Idempotency Key (Optional)
                      </Label>
                      <Input
                        id="dispatch-idempotency"
                        name="idempotencyKey"
                        placeholder="otp-req-2026-001"
                        value={dispatchIdempotencyKey}
                        onChange={(e) => setDispatchIdempotencyKey(e.target.value)}
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        className="h-9 text-xs font-mono"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Re-sending the same key returns cached delivery without duplicate billing.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="dispatch-body" className="text-xs font-semibold">
                      Message Body (supports {"{{var}}"} placeholders) <span aria-hidden="true">*</span>
                    </Label>
                    <Textarea
                      id="dispatch-body"
                      name="body"
                      required
                      value={dispatchBody}
                      onChange={(e) => setDispatchBody(e.target.value)}
                      className="text-xs min-h-[78px]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="dispatch-vars" className="text-xs font-semibold">
                      Template Variables (JSON or key=value lines)
                    </Label>
                    <Textarea
                      id="dispatch-vars"
                      name="templateVars"
                      value={dispatchVarsText}
                      onChange={(e) => setDispatchVarsText(e.target.value)}
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      className="text-xs font-mono min-h-[60px]"
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2.5">
                    <div className="space-y-0.5 pr-3">
                      <Label
                        htmlFor="dispatch-sim-failover"
                        className="text-xs font-semibold text-foreground cursor-pointer"
                      >
                        Simulate Primary Provider Failure
                      </Label>
                      <p className="text-[11px] text-muted-foreground">
                        Forces primary attempt to fail so you can verify automatic fallback routing.
                      </p>
                    </div>
                    <Switch
                      id="dispatch-sim-failover"
                      checked={dispatchSimulateFailover}
                      onCheckedChange={setDispatchSimulateFailover}
                    />
                  </div>

                  {lastDispatchResult && (
                    <Alert
                      variant={lastDispatchResult.failedOver ? "ghost-warning" : "ghost-success"}
                      className="p-3"
                    >
                      <AlertTitle className="text-xs flex items-center gap-1.5 flex-wrap">
                        <CheckCircle2 className="size-3.5" />
                        <span>
                          Delivery <span className="font-mono">{lastDispatchResult.deliveryId}</span>
                        </span>
                        {lastDispatchResult.failedOver && (
                          <Badge variant="warning" className="text-[10px] font-mono">
                            {lastDispatchResult.failoverFrom} -&gt; {lastDispatchResult.failoverTo}
                          </Badge>
                        )}
                        {lastDispatchResult.duplicate && (
                          <Badge variant="info" className="text-[10px]">
                            Idempotent Replay
                          </Badge>
                        )}
                      </AlertTitle>
                      <AlertDescription className="text-[11px] space-y-1 mt-1">
                        <p>
                          Provider: <span className="font-mono font-semibold">{lastDispatchResult.providerKey}</span>{" "}
                          · Recipient (PII Masked):{" "}
                          <span className="font-mono">{lastDispatchResult.recipientMasked}</span> ·
                          Status: <span className="font-semibold uppercase">{lastDispatchResult.status}</span>
                        </p>
                        <p className="text-foreground/90">
                          Sanitized Body: {lastDispatchResult.bodySanitized}
                        </p>
                        {Array.isArray(lastDispatchResult.attempts) &&
                          lastDispatchResult.attempts.length > 0 && (
                            <div className="pt-1 flex flex-wrap gap-1.5">
                              {lastDispatchResult.attempts.map((a) => (
                                <Badge
                                  key={`${a.providerKey}-${a.attempt}`}
                                  variant={a.status === "failed" ? "destructive" : "success"}
                                  className="text-[10px] font-mono"
                                >
                                  #{a.attempt} {a.providerKey}: {a.status} ({a.latencyMs}ms)
                                </Badge>
                              ))}
                            </div>
                          )}
                      </AlertDescription>
                    </Alert>
                  )}
                </CardContent>
                <CardFooter className="px-5 py-3.5 border-t flex justify-end">
                  <Button type="submit" size="sm" variant="primary" disabled={dispatchMutation.isPending}>
                    {dispatchMutation.isPending ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Send className="size-3.5" />
                    )}
                    Execute Omnichannel Dispatch
                  </Button>
                </CardFooter>
              </form>
            </Card>

            {/* Bulk Campaign Dispatch */}
            <Card>
              <CardHeader className="p-5 border-b bg-muted/20">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Users className="size-4 text-primary" /> Bulk Campaign Dispatch
                </CardTitle>
                <CardDescription className="text-xs">
                  Normalizes recipients, deduplicates repeated entries automatically, and dispatches in one tracked batch.
                </CardDescription>
              </CardHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!bulkRecipientsText.trim() || !bulkBody.trim()) {
                    toast.error("Recipients list and message body are required.");
                    return;
                  }
                  bulkDispatchMutation.mutate();
                }}
              >
                <CardContent className="p-5 space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="bulk-primary" className="text-xs font-semibold">
                        Primary Provider
                      </Label>
                      <Select value={bulkPrimary} onValueChange={setBulkPrimary}>
                        <SelectTrigger id="bulk-primary" className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {providers.map((p) => (
                            <SelectItem key={p.providerKey} value={p.providerKey}>
                              {p.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="bulk-fallback" className="text-xs font-semibold">
                        Fallback Provider
                      </Label>
                      <Select value={bulkFallback} onValueChange={setBulkFallback}>
                        <SelectTrigger id="bulk-fallback" className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__auto__">Auto (Priority Order)</SelectItem>
                          {providers.map((p) => (
                            <SelectItem key={p.providerKey} value={p.providerKey}>
                              {p.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="bulk-recipients" className="text-xs font-semibold">
                      Recipients (one per line or comma-separated) <span aria-hidden="true">*</span>
                    </Label>
                    <Textarea
                      id="bulk-recipients"
                      name="recipients"
                      required
                      value={bulkRecipientsText}
                      onChange={(e) => setBulkRecipientsText(e.target.value)}
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      className="text-xs font-mono min-h-[82px]"
                    />
                    <p className="text-[11px] text-muted-foreground">{bulkRecipientHint.helper}</p>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="bulk-body" className="text-xs font-semibold">
                      Campaign Message Body <span aria-hidden="true">*</span>
                    </Label>
                    <Textarea
                      id="bulk-body"
                      name="bulkBody"
                      required
                      value={bulkBody}
                      onChange={(e) => setBulkBody(e.target.value)}
                      className="text-xs min-h-[72px]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="bulk-vars" className="text-xs font-semibold">
                      Shared Template Variables (JSON or key=value)
                    </Label>
                    <Input
                      id="bulk-vars"
                      name="bulkVars"
                      value={bulkVarsText}
                      onChange={(e) => setBulkVarsText(e.target.value)}
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      className="h-9 text-xs font-mono"
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-lg border border-border/80 bg-muted/20 px-3 py-2">
                    <Label htmlFor="bulk-sim-failover" className="text-xs font-medium cursor-pointer">
                      Simulate Primary Failure on Batch
                    </Label>
                    <Switch
                      id="bulk-sim-failover"
                      checked={bulkSimulateFailover}
                      onCheckedChange={setBulkSimulateFailover}
                    />
                  </div>

                  {lastBulkResult && (
                    <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 space-y-2">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-xs font-semibold text-foreground">
                          Batch <span className="font-mono">{lastBulkResult.batchId}</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline" className="text-[10px]">
                            Total {lastBulkResult.total}
                          </Badge>
                          <Badge variant="success" className="text-[10px]">
                            Sent {lastBulkResult.sent}
                          </Badge>
                          <Badge variant="warning" className="text-[10px]">
                            Dedup/Skip {lastBulkResult.skipped}
                          </Badge>
                          <Badge variant="destructive" className="text-[10px]">
                            Failed {lastBulkResult.failed}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(lastBulkResult.deliveries || []).slice(0, 8).map((d, idx) => (
                          <Badge
                            key={`${d.recipientMasked}-${idx}`}
                            variant={
                              d.status === "failed"
                                ? "destructive"
                                : d.status === "skipped"
                                  ? "warning"
                                  : "soft"
                            }
                            className="text-[10px] font-mono"
                          >
                            {d.recipientMasked}: {d.status}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
                <CardFooter className="px-5 py-3.5 border-t flex justify-end">
                  <Button
                    type="submit"
                    size="sm"
                    variant="primary"
                    disabled={bulkDispatchMutation.isPending}
                  >
                    {bulkDispatchMutation.isPending ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Users className="size-3.5" />
                    )}
                    Dispatch Bulk Campaign
                  </Button>
                </CardFooter>
              </form>
            </Card>
          </div>

          {/* Delivery Telemetry Logs Table */}
          <Card>
            <CardHeader className="p-4 border-b bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Activity className="size-4 text-primary" /> PII-Masked Delivery Telemetry Logs
                </CardTitle>
                <CardDescription className="text-xs">
                  Every outbound attempt is logged with masked recipient identifiers and failover chain timings.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={logsStatusFilter}
                  onValueChange={(v) => setLogsStatusFilter(v as any)}
                >
                  <SelectTrigger aria-label="Filter logs by status" className="h-8 w-[125px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="delivered">Delivered</SelectItem>
                    <SelectItem value="sent">Sent</SelectItem>
                    <SelectItem value="failed">Failed</SelectItem>
                  </SelectContent>
                </Select>

                <div className="flex items-center gap-2 rounded-lg border border-border/80 px-2.5 py-1 bg-background">
                  <Switch
                    id="logs-failover-only"
                    checked={logsFailedOverOnly}
                    onCheckedChange={setLogsFailedOverOnly}
                  />
                  <Label htmlFor="logs-failover-only" className="text-[11px] cursor-pointer">
                    Failover only
                  </Label>
                </div>

                <Button type="button" size="sm" variant="outline" onClick={() => refetchLogs()}>
                  <RefreshCw className="size-3.5" /> Reload
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-4">
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="omnichannel-delivery-logs-caption"
                className="overflow-x-auto max-h-[440px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-left border-collapse text-xs">
                  <caption id="omnichannel-delivery-logs-caption" className="sr-only">
                    Omnichannel messaging delivery telemetry logs
                  </caption>
                  <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur-xs border-b border-border/80">
                    <tr>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Timestamp
                      </th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Provider / Routing
                      </th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Masked Recipient
                      </th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Message Preview
                      </th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Status
                      </th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Attempts
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {logsLoading ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground">
                          <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
                          Loading delivery telemetry...
                        </td>
                      </tr>
                    ) : filteredLogs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No delivery telemetry logs recorded yet" description="Dispatch a message above to inspect routing telemetry." className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      filteredLogs.map((log) => (
                        <tr key={log.deliveryId} className="hover:bg-muted/40 transition-colors">
                          <td className="p-3 whitespace-nowrap text-muted-foreground font-mono text-[11px]">
                            {formatDateTime(log.createdAt)}
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <Badge variant="outline" className="text-[10px] font-mono">
                                {log.providerKey}
                              </Badge>
                              {log.failedOver && (
                                <Badge variant="warning" className="text-[10px] font-mono gap-1">
                                  {log.failoverFrom}
                                  <ArrowRight className="size-2.5" />
                                  {log.failoverTo}
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="p-3 whitespace-nowrap font-mono text-foreground">
                            {log.recipientMasked}
                          </td>
                          <td className="p-3 max-w-[280px] truncate text-muted-foreground">
                            {log.bodyPreview}
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <Badge
                                variant={
                                  log.status === "failed"
                                    ? "destructive"
                                    : log.status === "delivered"
                                      ? "success"
                                      : "info"
                                }
                                className="text-[10px] uppercase"
                              >
                                {log.status}
                              </Badge>
                              {log.sandboxMode && (
                                <Badge variant="secondary" className="text-[10px]">
                                  Sandbox
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="p-3 whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                            {Array.isArray(log.attempts) ? log.attempts.length : 1} try
                            {Array.isArray(log.attempts) && log.attempts.length > 0
                              ? ` (${log.attempts.reduce((sum, a) => sum + (a.latencyMs || 0), 0)}ms)`
                              : ""}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TAB 4: LEGACY SMS DIRECT (100% PRESERVED MSG91 / FAST2SMS FLOW)     */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="legacy" className="space-y-6">
          {legacyLoading ? (
            <Card className="p-16 text-center">
              <Loader2 className="size-8 animate-spin mx-auto text-primary" />
              <p className="text-xs text-muted-foreground mt-2">Loading SMS configuration...</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <Card className="xl:col-span-8">
                <CardHeader className="border-b bg-muted/20 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-base font-bold flex items-center gap-2">
                      <Settings className="size-4 text-primary" /> Legacy Telecom Provider Settings (MSG91 / Fast2SMS)
                    </CardTitle>
                    <Badge variant="success" className="text-[10px] font-bold">
                      WRITE-ONLY SECRET MASKING ACTIVE
                    </Badge>
                  </div>
                  <CardDescription className="text-xs">
                    Preserves direct `/sms-gateway/config` and `/sms-gateway/test-send` telecom adapters for DLT OTP verification and attendance notices.
                  </CardDescription>
                </CardHeader>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveLegacyMutation.mutate();
                  }}
                >
                  <CardContent className="p-6 space-y-6 text-xs">
                    <div className="space-y-2">
                      <Label className="text-xs font-semibold">Select Telecom Provider</Label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
                        <Button
                          type="button"
                          variant={provider === "msg91" ? "primary" : "outline"}
                          onClick={() => setProvider("msg91")}
                          className="font-bold text-xs h-10 gap-2 justify-start sm:justify-center"
                        >
                          <MessageSquare className="size-4 shrink-0" /> MSG91 (DLT Flow)
                        </Button>
                        <Button
                          type="button"
                          variant={provider === "fast2sms" ? "primary" : "outline"}
                          onClick={() => setProvider("fast2sms")}
                          className="font-bold text-xs h-10 gap-2 justify-start sm:justify-center"
                        >
                          <Smartphone className="size-4 shrink-0" /> Fast2SMS (DLT / Quick)
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1">
                      <div className="space-y-1.5">
                        <Label htmlFor="legacy-auth-key" className="text-xs font-semibold">
                          API Key / Auth Key
                        </Label>
                        <div className="relative">
                          <Input
                            id="legacy-auth-key"
                            name="authKey"
                            type={showLegacyAuthKey ? "text" : "password"}
                            autoComplete="new-password"
                            placeholder={
                              legacyConfig?.apiKeyMasked || "Enter new provider API key..."
                            }
                            value={authKey}
                            onChange={(e) => setAuthKey(e.target.value)}
                            className="text-xs h-9 font-mono pr-10"
                          />
                          <button
                            type="button"
                            aria-pressed={showLegacyAuthKey}
                            aria-label={showLegacyAuthKey ? "Hide API key" : "Show API key"}
                            onClick={() => setShowLegacyAuthKey((v) => !v)}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                          >
                            {showLegacyAuthKey ? (
                              <EyeOff className="size-3.5" />
                            ) : (
                              <Eye className="size-3.5" />
                            )}
                          </button>
                        </div>
                        <p className="text-[10px] text-muted-foreground">
                          Leave blank to retain current encrypted key.
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="legacy-sender-id" className="text-xs font-semibold">
                          Approved DLT Sender ID (6 Characters)
                        </Label>
                        <Input
                          id="legacy-sender-id"
                          name="senderId"
                          placeholder="MSTHRM"
                          maxLength={6}
                          value={senderId}
                          onChange={(e) => setSenderId(e.target.value.toUpperCase())}
                          autoCorrect="off"
                          spellCheck={false}
                          className="text-xs h-9 font-mono font-bold tracking-wider uppercase"
                        />
                        <p className="text-[10px] text-muted-foreground">
                          Header approved on telecom operator portal (e.g. Jio, Airtel).
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="legacy-template-id" className="text-xs font-semibold">
                          Template / Flow ID
                        </Label>
                        <Input
                          id="legacy-template-id"
                          name="templateId"
                          placeholder="61e9b21a0f9b1..."
                          value={templateId}
                          onChange={(e) => setTemplateId(e.target.value)}
                          autoCorrect="off"
                          spellCheck={false}
                          className="text-xs h-9 font-mono"
                        />
                        <p className="text-[10px] text-muted-foreground">
                          DLT registered Content Template ID for OTP/Transactional dispatch.
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="legacy-dlt-entity" className="text-xs font-semibold">
                          DLT Entity / Principal Entity ID (India)
                        </Label>
                        <Input
                          id="legacy-dlt-entity"
                          name="dltEntityId"
                          placeholder="120116000000001"
                          value={dltEntityId}
                          onChange={(e) => setDltEntityId(e.target.value)}
                          autoCorrect="off"
                          spellCheck={false}
                          className="text-xs h-9 font-mono"
                        />
                        <p className="text-[10px] text-muted-foreground">
                          Registered Enterprise / Entity ID on TRAI DLT network.
                        </p>
                      </div>
                    </div>
                  </CardContent>

                  <CardFooter className="pt-4 border-t flex items-center justify-between gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setShowTestModal(true)}
                    >
                      <Send className="size-3.5 text-primary" /> Test SMS Delivery
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      variant="primary"
                      className="font-bold"
                      disabled={saveLegacyMutation.isPending}
                    >
                      {saveLegacyMutation.isPending ? "Saving..." : "Save Gateway Configuration"}
                    </Button>
                  </CardFooter>
                </form>
              </Card>

              <div className="xl:col-span-4 space-y-6">
                <Card>
                  <CardHeader className="pb-3 border-b bg-muted/10 p-4">
                    <CardTitle className="text-sm font-bold flex items-center gap-2 text-foreground">
                      <ShieldCheck className="size-4 text-emerald-600" /> Telecom Compliance (DLT)
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Indian Telecom Regulatory Authority (TRAI) mandate.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-4 space-y-3.5 text-xs text-muted-foreground">
                    <div className="space-y-1">
                      <span className="font-semibold text-foreground flex items-center gap-1.5 text-xs">
                        <CheckCircle2 className="size-3.5 text-primary" /> 6-Character Sender ID (Header)
                      </span>
                      <p className="text-[11px] leading-relaxed">
                        Must represent your registered enterprise brand name or abbreviation exactly as approved.
                      </p>
                    </div>

                    <div className="space-y-1 border-t pt-2.5">
                      <span className="font-semibold text-foreground flex items-center gap-1.5 text-xs">
                        <CheckCircle2 className="size-3.5 text-primary" /> Principal Entity ID (PE ID)
                      </span>
                      <p className="text-[11px] leading-relaxed">
                        14 to 19 digit numerical identifier provided during business KYC on operator portals (Vilpower, Airtel, BSNL).
                      </p>
                    </div>

                    <div className="space-y-1 border-t pt-2.5">
                      <span className="font-semibold text-foreground flex items-center gap-1.5 text-xs">
                        <CheckCircle2 className="size-3.5 text-primary" /> Content Template Binding
                      </span>
                      <p className="text-[11px] leading-relaxed">
                        Every outgoing message must strictly match an approved registered template with registered variables.
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-muted/5">
                  <CardHeader className="pb-3 border-b p-4">
                    <CardTitle className="text-sm font-bold flex items-center gap-2 text-foreground">
                      <Layers className="size-4 text-primary" /> Gateway Operational State
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Active Adapter:</span>
                      <Badge variant="outline" className="font-mono text-[11px] font-bold">
                        {provider.toUpperCase()}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Secret Storage:</span>
                      <Badge variant="success" className="text-[10px] font-bold">
                        AES-256-GCM
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Localhost Mode:</span>
                      <Badge variant="secondary" className="text-[10px] font-bold">
                        Sandbox Mock Double
                      </Badge>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setShowTestModal(true)}
                      className="w-full text-xs font-bold gap-1.5 mt-2"
                    >
                      <Send className="size-3.5 text-primary" /> Test Dispatch Simulation
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* DIALOG 1: CONFIGURE OMNICHANNEL PROVIDER (DYNAMIC SCHEMA)           */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <Dialog
        open={Boolean(configDialogProvider)}
        onOpenChange={(open) => {
          if (!open) {
            setConfigDialogProvider(null);
            setCfgSecrets({});
            setRevealedSecrets({});
          }
        }}
      >
        <DialogContent className="sm:max-w-xl overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <SlidersHorizontal className="size-4 text-primary" /> Configure{" "}
              {configDialogProvider?.name}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Credentials are AES-256-GCM encrypted in Credential Vault bound to your tenant and provider key.
            </DialogDescription>
          </DialogHeader>

          {configDialogProvider && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveProviderMutation.mutate();
              }}
              className="space-y-4 text-xs"
            >
              {/* Status & Priority Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border border-border/80 bg-muted/20 p-3">
                <div className="flex items-center justify-between sm:flex-col sm:items-start gap-1.5">
                  <Label htmlFor="cfg-enabled" className="text-xs font-semibold cursor-pointer">
                    Channel Enabled
                  </Label>
                  <Switch
                    id="cfg-enabled"
                    checked={cfgEnabled}
                    onCheckedChange={setCfgEnabled}
                  />
                </div>
                <div className="flex items-center justify-between sm:flex-col sm:items-start gap-1.5">
                  <Label htmlFor="cfg-sandbox" className="text-xs font-semibold cursor-pointer">
                    Sandbox Mode
                  </Label>
                  <Switch
                    id="cfg-sandbox"
                    checked={cfgSandbox}
                    onCheckedChange={setCfgSandbox}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="cfg-priority" className="text-xs font-semibold">
                    Failover Priority
                  </Label>
                  <Input
                    id="cfg-priority"
                    name="priority"
                    type="text"
                    inputMode="numeric"
                    value={cfgPriority}
                    onChange={(e) => setCfgPriority(e.target.value.replace(/[^0-9]/g, ""))}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              {/* SSRF-Protected URL Fields */}
              {dialogSchema.urlFields.length > 0 && (
                <div className="space-y-3">
                  <Alert variant="ghost-info" className="p-3">
                    <AlertTitle className="text-xs flex items-center gap-1.5">
                      <Globe className="size-3.5" /> SSRF-Safe HTTPS Endpoint Enforcement
                    </AlertTitle>
                    <AlertDescription className="text-[11px]">
                      Custom endpoint, server, and webhook URLs must use public HTTPS origins. Localhost, private RFC 1918 networks, link-local metadata IPs, and non-HTTPS schemes are rejected server-side.
                    </AlertDescription>
                  </Alert>

                  {dialogSchema.urlFields.map((urlKey) => (
                    <div key={urlKey} className="space-y-1">
                      <Label htmlFor={`cfg-url-${urlKey}`} className="text-xs font-semibold">
                        {humanizeFieldKey(urlKey)}
                        {configDialogProvider.requiresCustomUrl && (
                          <span aria-hidden="true"> *</span>
                        )}
                      </Label>
                      <Input
                        id={`cfg-url-${urlKey}`}
                        name={urlKey}
                        type="url"
                        required={configDialogProvider.requiresCustomUrl && cfgEnabled}
                        placeholder="https://api.example.com/v1/messages"
                        value={cfgUrls[urlKey] || ""}
                        onChange={(e) =>
                          setCfgUrls((prev) => ({ ...prev, [urlKey]: e.target.value }))
                        }
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Regular Non-Secret Fields */}
              {dialogSchema.regularFields.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {dialogSchema.regularFields.map((fieldKey) => (
                    <div key={fieldKey} className="space-y-1">
                      <Label htmlFor={`cfg-field-${fieldKey}`} className="text-xs font-semibold">
                        {humanizeFieldKey(fieldKey)}
                      </Label>
                      <Input
                        id={`cfg-field-${fieldKey}`}
                        name={fieldKey}
                        value={cfgFields[fieldKey] || ""}
                        onChange={(e) =>
                          setCfgFields((prev) => ({ ...prev, [fieldKey]: e.target.value }))
                        }
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Vault-Encrypted Secret Fields with Accessible Reveal Toggles */}
              {dialogSchema.secretFields.length > 0 && (
                <fieldset className="space-y-3 rounded-lg border border-border/80 p-3">
                  <legend className="px-1.5 text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Lock className="size-3.5 text-emerald-600" /> Vault-Encrypted Secrets
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {dialogSchema.secretFields.map((secretKey) => {
                      const isRevealed = Boolean(revealedSecrets[secretKey]);
                      const maskedHint = configDialogProvider.maskedFields?.[secretKey];
                      const labelText = humanizeFieldKey(secretKey);
                      return (
                        <div key={secretKey} className="space-y-1">
                          <Label
                            htmlFor={`cfg-secret-${secretKey}`}
                            className="text-xs font-semibold flex items-center justify-between gap-1"
                          >
                            <span>{labelText}</span>
                            {maskedHint && (
                              <Badge variant="success" className="text-[9px] px-1 py-0 font-mono">
                                Stored
                              </Badge>
                            )}
                          </Label>
                          <div className="relative">
                            <Input
                              id={`cfg-secret-${secretKey}`}
                              name={secretKey}
                              type={isRevealed ? "text" : "password"}
                              autoComplete="new-password"
                              placeholder={maskedHint || `Enter ${labelText.toLowerCase()}...`}
                              value={cfgSecrets[secretKey] || ""}
                              onChange={(e) =>
                                setCfgSecrets((prev) => ({ ...prev, [secretKey]: e.target.value }))
                              }
                              className="h-9 text-xs font-mono pr-10"
                            />
                            <button
                              type="button"
                              aria-pressed={isRevealed}
                              aria-label={
                                isRevealed ? `Hide ${labelText}` : `Show ${labelText}`
                              }
                              onClick={() =>
                                setRevealedSecrets((prev) => ({
                                  ...prev,
                                  [secretKey]: !prev[secretKey],
                                }))
                              }
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                            >
                              {isRevealed ? (
                                <EyeOff className="size-3.5" />
                              ) : (
                                <Eye className="size-3.5" />
                              )}
                            </button>
                          </div>
                          <p className="text-[10px] text-muted-foreground">
                            Leave blank to preserve existing encrypted value.
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              <DialogFooter className="gap-2 pt-2 border-t">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setConfigDialogProvider(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  disabled={saveProviderMutation.isPending}
                >
                  {saveProviderMutation.isPending ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Lock className="size-3.5" />
                  )}
                  Save to Vault
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* DIALOG 2: SIMULATE INBOUND MESSAGE                                  */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <Dialog open={showInboundModal} onOpenChange={setShowInboundModal}>
        <DialogContent className="sm:max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Inbox className="size-4 text-primary" /> Simulate Inbound Omnichannel Message
            </DialogTitle>
            <DialogDescription className="text-xs">
              Ingests a sanitized inbound customer or employee message into the Unified Inbox with automatic SLA tracking.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!inbSenderHandle.trim() || !inbBody.trim()) {
                toast.error("Sender handle and message body are required.");
                return;
              }
              simulateInboundMutation.mutate();
            }}
            className="space-y-3.5 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="inb-provider" className="text-xs font-semibold">
                  Channel Provider
                </Label>
                <Select value={inbProviderKey} onValueChange={setInbProviderKey}>
                  <SelectTrigger id="inb-provider" className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {providers.map((p) => (
                      <SelectItem key={p.providerKey} value={p.providerKey}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="inb-priority" className="text-xs font-semibold">
                  SLA Priority
                </Label>
                <Select
                  value={inbPriority}
                  onValueChange={(v) => setInbPriority(v as EscalationPriority)}
                >
                  <SelectTrigger id="inb-priority" className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low (24h SLA)</SelectItem>
                    <SelectItem value="normal">Normal (4h SLA)</SelectItem>
                    <SelectItem value="high">High (2h SLA)</SelectItem>
                    <SelectItem value="urgent">Urgent (1h SLA)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="inb-sender-name" className="text-xs font-semibold">
                  Sender Name <span aria-hidden="true">*</span>
                </Label>
                <Input
                  id="inb-sender-name"
                  name="senderName"
                  required
                  value={inbSenderName}
                  onChange={(e) => setInbSenderName(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="inb-sender-handle" className="text-xs font-semibold">
                  {inboundRecipientHint.label} <span aria-hidden="true">*</span>
                </Label>
                <Input
                  id="inb-sender-handle"
                  name="senderHandle"
                  required
                  placeholder={inboundRecipientHint.placeholder}
                  value={inbSenderHandle}
                  onChange={(e) => setInbSenderHandle(e.target.value)}
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="inb-thread-id" className="text-xs font-semibold">
                External Thread ID (Optional — matches existing thread if reused)
              </Label>
              <Input
                id="inb-thread-id"
                name="externalThreadId"
                placeholder="Auto-generated if left blank"
                value={inbExternalThreadId}
                onChange={(e) => setInbExternalThreadId(e.target.value)}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-9 text-xs font-mono"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="inb-body" className="text-xs font-semibold">
                Inbound Message Body <span aria-hidden="true">*</span>
              </Label>
              <Textarea
                id="inb-body"
                name="body"
                required
                value={inbBody}
                onChange={(e) => setInbBody(e.target.value)}
                className="text-xs min-h-[84px]"
              />
            </div>

            <DialogFooter className="gap-2 pt-2 border-t">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowInboundModal(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                disabled={simulateInboundMutation.isPending}
              >
                {simulateInboundMutation.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Inbox className="size-3.5" />
                )}
                Ingest Inbound Message
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* DIALOG 3: ESCALATE CONVERSATION TO HELPDESK TICKET                  */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <Dialog open={showEscalateModal} onOpenChange={setShowEscalateModal}>
        <DialogContent className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <ShieldAlert className="size-4 text-amber-600" /> Escalate to Helpdesk Ticket
            </DialogTitle>
            <DialogDescription className="text-xs">
              Creates a deterministic Helpdesk reference (`TKT-OMNI-...`) and marks this thread as escalated.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!escalateSummary.trim()) {
                toast.error("Provide an escalation summary.");
                return;
              }
              escalateMutation.mutate();
            }}
            className="space-y-3.5 text-xs"
          >
            <div className="space-y-1">
              <Label htmlFor="escalate-priority" className="text-xs font-semibold">
                Escalation Priority
              </Label>
              <Select
                value={escalatePriority}
                onValueChange={(v) => setEscalatePriority(v as EscalationPriority)}
              >
                <SelectTrigger id="escalate-priority" className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="normal">Normal</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="urgent">Urgent</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="escalate-summary" className="text-xs font-semibold">
                Escalation Summary <span aria-hidden="true">*</span>
              </Label>
              <Textarea
                id="escalate-summary"
                name="summary"
                required
                value={escalateSummary}
                onChange={(e) => setEscalateSummary(e.target.value)}
                placeholder="Describe why this thread requires Level-2 HR/IT helpdesk intervention..."
                className="text-xs min-h-[84px]"
              />
            </div>

            <DialogFooter className="gap-2 pt-2 border-t">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowEscalateModal(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="warning"
                disabled={escalateMutation.isPending}
              >
                {escalateMutation.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Ticket className="size-3.5" />
                )}
                Confirm Escalation
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* DIALOG 4: LEGACY TEST SMS DISPATCH (100% PRESERVED)                 */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <Dialog open={showTestModal} onOpenChange={setShowTestModal}>
        <DialogContent className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Send className="size-4 text-primary" /> Test SMS Delivery (Sandbox Safe)
            </DialogTitle>
            <DialogDescription className="text-xs">
              Simulates carrier dispatch to verify credential validation and payload formatting without live telecom billing.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!testRecipient.trim()) {
                toast.error("Recipient mobile number is required.");
                return;
              }
              testSendMutation.mutate();
            }}
            className="space-y-3 py-2 text-xs"
          >
            <div className="space-y-1">
              <Label htmlFor="legacy-test-recipient" className="text-xs font-semibold">
                Recipient Mobile Number <span aria-hidden="true">*</span>
              </Label>
              <Input
                id="legacy-test-recipient"
                name="testRecipient"
                required
                placeholder="+919876543210"
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                autoCorrect="off"
                spellCheck={false}
                className="text-xs h-9 font-mono"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="legacy-test-message" className="text-xs font-semibold">
                Test Message Body <span aria-hidden="true">*</span>
              </Label>
              <Textarea
                id="legacy-test-message"
                name="testMessage"
                required
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                className="text-xs min-h-[80px]"
              />
            </div>

            <DialogFooter className="gap-2 pt-2 border-t">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowTestModal(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                disabled={testSendMutation.isPending}
                className="font-bold"
              >
                {testSendMutation.isPending ? "Sending..." : "Dispatch Test SMS"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default SmsGatewayPage;
