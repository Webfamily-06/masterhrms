'use client';

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  AtSign,
  Ban,
  BookOpen,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  Download,
  Eye,
  EyeOff,
  Fingerprint,
  GitBranch,
  Globe,
  Key,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Settings2,
  Share2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  SlidersHorizontal,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard, StatsOverviewGrid } from "@/components/ui/stat-card";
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
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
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

// ─── TypeScript Domain Contracts (100% aligned with public-api.routes.ts) ───

interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix?: string;
  keyMasked?: string;
  scopes: string[];
  rateLimit?: number;
  rateLimitPerMin?: number;
  status: "active" | "revoked";
  createdAt: string;
  createdBy?: string;
  lastUsedAt?: string | null;
  revokedAt?: string | null;
}

type SsoProviderKey =
  | "google"
  | "microsoft"
  | "outlook"
  | "linkedin"
  | "facebook"
  | "twitter"
  | "github"
  | "slack"
  | "bitbucket"
  | "custom_oidc";

type SsoProtocol = "oidc" | "oauth2";

interface MaskedSsoProviderView {
  providerKey: SsoProviderKey;
  name: string;
  protocol: SsoProtocol;
  authorizeEndpoint: string;
  tokenEndpoint: string;
  defaultScopes: string[];
  supportsPkce: boolean;
  requiredFields: string[];
  configured: boolean;
  enabled: boolean;
  clientId: string | null;
  hasClientSecret: boolean;
  maskedClientSecret: string;
  issuerUrl: string | null;
  authorizeUrl: string | null;
  tokenUrl: string | null;
  allowedDomains: string[];
  autoProvisionRole: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

interface PkceAuthorizationRequestResult {
  providerKey: SsoProviderKey;
  providerName: string;
  protocol: SsoProtocol;
  authorizationUrl: string;
  state: string;
  codeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: "S256";
  nonce: string;
  redirectUri: string;
  returnPath: string;
  scopes: string[];
  expiresAt: string;
}

type AllowedAuthMethod = "password" | "sso" | "api_key" | "passkey";

type ZeroTrustAccessDecision =
  | "ALLOW"
  | "CHALLENGE_2FA"
  | "DENY_IP_RESTRICTED"
  | "DENY_AUTH_METHOD";

interface ZeroTrustSecurityPolicy {
  tenantId?: string;
  enforce2faForAdmins: boolean;
  enforce2faForAllUsers: boolean;
  allowedAuthMethods: AllowedAuthMethod[];
  sessionTimeoutMinutes: number;
  ipAllowlistCidr: string[];
  requireTurnstileOnPublicForms: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

interface EvaluateAccessPolicyResult {
  decision: ZeroTrustAccessDecision;
  reasons: string[];
}

interface SecurityAuditEvent {
  id: string;
  seq: number;
  tenantId: string;
  action: string;
  actorId: string;
  actorEmail: string | null;
  resourceType: string;
  resourceId: string | null;
  ipAddress: string | null;
  metadata: Record<string, unknown>;
  timestamp: string;
  prevHash: string;
  eventHash: string;
}

interface AuditChainVerificationResult {
  valid: boolean;
  totalEvents: number;
  brokenAtSeq: number | null;
  brokenReason: string | null;
  headHash: string;
}

interface RawKeyModalState {
  rawKey: string;
  keyName: string;
  mode: "created" | "rotated";
  rotatedFromKeyId?: string;
}

// ─── Constants & Safe Helpers ────────────────────────────────────────────────

const AVAILABLE_SCOPES = [
  { id: "employees:read", label: "Read Employees", desc: "Query workforce profiles and directory" },
  { id: "employees:write", label: "Write Employees", desc: "Create and update employee records" },
  { id: "attendance:read", label: "Read Attendance", desc: "Query timesheets and biometric punches" },
  { id: "invoices:read", label: "Read Invoices", desc: "Query bills and financial transactions" },
  { id: "webhooks:manage", label: "Manage Webhooks", desc: "Configure event delivery destinations" },
] as const;

const AUTH_METHOD_OPTIONS: {
  id: AllowedAuthMethod;
  label: string;
  desc: string;
}[] = [
  { id: "password", label: "Password", desc: "Standard email + password sign-in" },
  { id: "sso", label: "OAuth / OIDC SSO", desc: "Federated sign-in via configured IdP" },
  { id: "api_key", label: "Scoped API Key", desc: "Programmatic Bearer/X-API-Key gateway access" },
  { id: "passkey", label: "Passkey (WebAuthn)", desc: "Phishing-resistant FIDO2 / hardware credential" },
];

const AUTO_PROVISION_ROLES = [
  { value: "__none__", label: "Disabled (Existing Users Only)" },
  { value: "employee", label: "Employee (employee)" },
  { value: "manager", label: "Manager (manager)" },
  { value: "hr_manager", label: "HR Manager (hr_manager)" },
  { value: "hr_admin", label: "HR Admin (hr_admin)" },
  { value: "tenant_admin", label: "Workspace Admin (tenant_admin)" },
  { value: "security_admin", label: "Security Admin (security_admin)" },
] as const;

const SIMULATOR_ROLE_PROFILES = [
  { value: "tenant_admin", label: "Workspace Admin (tenant_admin)", roles: ["tenant_admin"] },
  { value: "super_admin", label: "Super Admin (super_admin)", roles: ["super_admin"] },
  { value: "hr_admin", label: "HR Admin (hr_admin)", roles: ["hr_admin"] },
  { value: "security_admin", label: "Security Admin (security_admin)", roles: ["security_admin"] },
  { value: "manager", label: "Department Manager (manager)", roles: ["manager"] },
  { value: "employee", label: "Standard Employee (employee)", roles: ["employee"] },
] as const;

const CORE_OPENAPI_ENDPOINTS = [
  {
    method: "GET",
    path: "/api/v1/public-api/employees",
    scope: "employees:read",
    desc: "List workspace employee profiles with pagination",
  },
  {
    method: "GET",
    path: "/api/v1/public-api/attendance",
    scope: "attendance:read",
    desc: "Fetch daily attendance records and punch intervals",
  },
  {
    method: "GET",
    path: "/api/v1/public-api/invoices",
    scope: "invoices:read",
    desc: "Query sales invoices and client transaction ledgers",
  },
  {
    method: "POST",
    path: "/api/v1/public-api/webhooks",
    scope: "webhooks:manage",
    desc: "Register an external HTTP webhook receiver",
  },
];

const DEFAULT_POLICY: ZeroTrustSecurityPolicy = {
  enforce2faForAdmins: false,
  enforce2faForAllUsers: false,
  allowedAuthMethods: ["password", "sso", "api_key", "passkey"],
  sessionTimeoutMinutes: 480,
  ipAllowlistCidr: [],
  requireTurnstileOnPublicForms: false,
  updatedAt: null,
  updatedBy: null,
};

const AUDIT_GENESIS_HASH = "0".repeat(64);

const PROVIDER_META: Record<
  SsoProviderKey,
  {
    Icon: React.ComponentType<{ className?: string }>;
    accentClass: string;
    category: string;
  }
> = {
  google: {
    Icon: Globe,
    accentClass: "bg-sky-500/10 text-sky-600 border-sky-500/20",
    category: "Google Workspace",
  },
  microsoft: {
    Icon: Building2,
    accentClass: "bg-blue-500/10 text-blue-600 border-blue-500/20",
    category: "Enterprise Directory",
  },
  outlook: {
    Icon: Mail,
    accentClass: "bg-indigo-500/10 text-indigo-600 border-indigo-500/20",
    category: "Microsoft Consumer",
  },
  linkedin: {
    Icon: Briefcase,
    accentClass: "bg-sky-600/10 text-sky-700 border-sky-600/20",
    category: "Professional Network",
  },
  facebook: {
    Icon: Share2,
    accentClass: "bg-blue-600/10 text-blue-700 border-blue-600/20",
    category: "Social Identity",
  },
  twitter: {
    Icon: AtSign,
    accentClass: "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20",
    category: "Social Identity",
  },
  github: {
    Icon: Code2,
    accentClass: "bg-slate-800/10 text-slate-800 dark:text-slate-200 border-slate-600/20",
    category: "Developer Identity",
  },
  slack: {
    Icon: MessageSquare,
    accentClass: "bg-purple-500/10 text-purple-600 border-purple-500/20",
    category: "Workplace Identity",
  },
  bitbucket: {
    Icon: GitBranch,
    accentClass: "bg-blue-500/10 text-blue-600 border-blue-500/20",
    category: "Developer Identity",
  },
  custom_oidc: {
    Icon: ShieldCheck,
    accentClass: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    category: "Custom Enterprise IdP",
  },
};

function unwrapPayload<T = Record<string, any>>(res: any): T {
  return ((res && typeof res === "object" && "data" in res && res.data) || res || {}) as T;
}

function getDefaultPublicCallbackUri(providerKey: string): string {
  if (typeof window !== "undefined") {
    const { protocol, hostname, origin } = window.location;
    const isLocal =
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".localhost");
    if (protocol === "https:" && !isLocal) {
      return `${origin}/auth/sso/${providerKey}/callback`;
    }
  }
  return `https://masterhrms.com/auth/sso/${providerKey}/callback`;
}

function isValidIpv4OrCidr(entry: string): boolean {
  const trimmed = entry.trim();
  if (!trimmed) return false;
  const parts = trimmed.split("/");
  if (parts.length > 2) return false;
  const octets = parts[0].split(".");
  if (octets.length !== 4) return false;
  for (const octet of octets) {
    if (!/^(0|[1-9][0-9]{0,2})$/.test(octet)) return false;
    const val = Number.parseInt(octet, 10);
    if (val < 0 || val > 255) return false;
  }
  if (parts.length === 2) {
    if (!/^(0|[1-9][0-9]?)$/.test(parts[1])) return false;
    const prefix = Number.parseInt(parts[1], 10);
    if (prefix < 0 || prefix > 32) return false;
  }
  return true;
}

function formatDateTime(value?: string | null): string {
  if (!value) return "Never";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString();
}

function formatDateShort(value?: string | null): string {
  if (!value) return "N/A";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString();
}

function truncateHash(hash?: string | null, len = 12): string {
  if (!hash) return "N/A";
  if (hash === AUDIT_GENESIS_HASH) return "GENESIS (0000...0000)";
  if (hash.length <= len + 4) return hash;
  return `${hash.slice(0, len)}...`;
}

// ─── Main Workspace Page Component ───────────────────────────────────────────

function PublicApiPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"keys" | "sso" | "policy" | "audit" | "docs">("keys");
  const tabTriggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // ── API Keys State ────────────────────────────────────────────────────────
  const [keyStatusFilter, setKeyStatusFilter] = useState<"all" | "active" | "revoked">("all");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [rawKeyModal, setRawKeyModal] = useState<RawKeyModalState | null>(null);
  const [showRawKey, setShowRawKey] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [rotatingKeyId, setRotatingKeyId] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ApiKeyItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ApiKeyItem | null>(null);

  // Create API Key Form
  const [keyName, setKeyName] = useState("");
  const [selectedScopes, setSelectedScopes] = useState<string[]>([
    "employees:read",
    "attendance:read",
    "invoices:read",
  ]);
  const [rateLimit, setRateLimit] = useState(100);
  const [createKeyFormError, setCreateKeyFormError] = useState<string | null>(null);

  // ── SSO Hub State ─────────────────────────────────────────────────────────
  const [ssoSearch, setSsoSearch] = useState("");
  const [ssoFilter, setSsoFilter] = useState<"all" | "configured" | "oidc" | "oauth2">("all");
  const [editingProvider, setEditingProvider] = useState<MaskedSsoProviderView | null>(null);
  const [ssoClientId, setSsoClientId] = useState("");
  const [ssoClientSecret, setSsoClientSecret] = useState("");
  const [showSsoSecret, setShowSsoSecret] = useState(false);
  const [ssoIssuerUrl, setSsoIssuerUrl] = useState("");
  const [ssoAuthorizeUrl, setSsoAuthorizeUrl] = useState("");
  const [ssoTokenUrl, setSsoTokenUrl] = useState("");
  const [ssoAllowedDomains, setSsoAllowedDomains] = useState("");
  const [ssoAutoProvisionRole, setSsoAutoProvisionRole] = useState<string>("__none__");
  const [ssoEnabled, setSsoEnabled] = useState(true);

  // PKCE Preview Dialog State
  const [pkceProvider, setPkceProvider] = useState<MaskedSsoProviderView | null>(null);
  const [pkceRedirectUri, setPkceRedirectUri] = useState("");
  const [pkceReturnPath, setPkceReturnPath] = useState("/dashboard");
  const [pkceScopesInput, setPkceScopesInput] = useState("");
  const [pkceTtlSeconds, setPkceTtlSeconds] = useState(600);
  const [pkceResult, setPkceResult] = useState<PkceAuthorizationRequestResult | null>(null);
  const [showPkceVerifier, setShowPkceVerifier] = useState(false);

  // ── Zero-Trust Policy State ───────────────────────────────────────────────
  const [policyDraft, setPolicyDraft] = useState<ZeroTrustSecurityPolicy>(DEFAULT_POLICY);
  const [policyDirty, setPolicyDirty] = useState(false);
  const [cidrInput, setCidrInput] = useState("");
  const [cidrError, setCidrError] = useState<string | null>(null);

  // Policy Access Decision Simulator State
  const [simClientIp, setSimClientIp] = useState("203.0.113.42");
  const [simRoleProfile, setSimRoleProfile] = useState<string>("tenant_admin");
  const [simAuthMethod, setSimAuthMethod] = useState<AllowedAuthMethod>("password");
  const [simHasTotp, setSimHasTotp] = useState(false);
  const [simResult, setSimResult] = useState<EvaluateAccessPolicyResult | null>(null);

  // ── Audit Stream State ────────────────────────────────────────────────────
  const [auditLimit, setAuditLimit] = useState<number>(100);
  const [auditSearch, setAuditSearch] = useState("");
  const [auditSortOrder, setAuditSortOrder] = useState<"desc" | "asc">("desc");
  const [manualVerifyResult, setManualVerifyResult] = useState<AuditChainVerificationResult | null>(
    null,
  );
  const [lastVerifiedAt, setLastVerifiedAt] = useState<string | null>(null);

  // ── Queries ───────────────────────────────────────────────────────────────

  // 1. Fetch API Keys
  const {
    data: keys = [],
    isLoading: keysLoading,
    isFetching: keysFetching,
    refetch: refetchKeys,
  } = useQuery<ApiKeyItem[]>({
    queryKey: ["tenant-api-keys"],
    queryFn: async () => {
      try {
        const res = await api.get("/public-api/keys");
        const payload = unwrapPayload<any>(res);
        if (Array.isArray(payload)) return payload;
        if (Array.isArray(payload.keys)) return payload.keys;
        return [];
      } catch {
        return [];
      }
    },
    staleTime: 5000,
  });

  // 2. Fetch SSO Providers (9 WorkDo OAuth/OIDC + Custom OIDC)
  const {
    data: ssoProviders = [],
    isLoading: ssoLoading,
    isFetching: ssoFetching,
    refetch: refetchSso,
  } = useQuery<MaskedSsoProviderView[]>({
    queryKey: ["zero-trust-sso-providers"],
    queryFn: async () => {
      try {
        const res = await api.get("/public-api/sso/providers");
        const payload = unwrapPayload<any>(res);
        if (Array.isArray(payload)) return payload;
        if (Array.isArray(payload.providers)) return payload.providers;
        return [];
      } catch {
        return [];
      }
    },
    staleTime: 10000,
  });

  // 3. Fetch Zero-Trust Security Policy
  const {
    data: securityPolicy = DEFAULT_POLICY,
    isLoading: policyLoading,
    isFetching: policyFetching,
    refetch: refetchPolicy,
  } = useQuery<ZeroTrustSecurityPolicy>({
    queryKey: ["zero-trust-security-policy"],
    queryFn: async () => {
      try {
        const res = await api.get("/public-api/security-policy");
        const payload = unwrapPayload<any>(res);
        const rawPolicy = payload.policy || payload;
        return {
          ...DEFAULT_POLICY,
          ...rawPolicy,
          allowedAuthMethods: Array.isArray(rawPolicy?.allowedAuthMethods)
            ? rawPolicy.allowedAuthMethods
            : DEFAULT_POLICY.allowedAuthMethods,
          ipAllowlistCidr: Array.isArray(rawPolicy?.ipAllowlistCidr)
            ? rawPolicy.ipAllowlistCidr
            : [],
          sessionTimeoutMinutes:
            typeof rawPolicy?.sessionTimeoutMinutes === "number"
              ? rawPolicy.sessionTimeoutMinutes
              : DEFAULT_POLICY.sessionTimeoutMinutes,
        };
      } catch {
        return DEFAULT_POLICY;
      }
    },
    staleTime: 10000,
  });

  // Sync draft when server policy updates and user has no unsaved edits
  useEffect(() => {
    if (!policyDirty) {
      setPolicyDraft(securityPolicy);
    }
  }, [securityPolicy, policyDirty]);

  // 4. Fetch Hash-Chained Security Audit Stream
  const {
    data: auditStreamData,
    isLoading: auditLoading,
    isFetching: auditFetching,
    refetch: refetchAudit,
  } = useQuery<{
    events: SecurityAuditEvent[];
    total: number;
    integrity: AuditChainVerificationResult | null;
  }>({
    queryKey: ["zero-trust-audit-stream", auditLimit],
    queryFn: async () => {
      try {
        const res = await api.get("/public-api/audit-stream", {
          params: { limit: auditLimit },
        });
        const payload = unwrapPayload<any>(res);
        const events = Array.isArray(payload)
          ? payload
          : Array.isArray(payload.events)
          ? payload.events
          : [];
        const integrity =
          payload && typeof payload.integrity === "object" && payload.integrity !== null
            ? (payload.integrity as AuditChainVerificationResult)
            : null;
        return {
          events,
          total: typeof payload.total === "number" ? payload.total : events.length,
          integrity,
        };
      } catch {
        return { events: [], total: 0, integrity: null };
      }
    },
    staleTime: 5000,
  });

  // 5. Fetch OpenAPI 3.0 Spec
  const {
    data: openApiSpec,
    isLoading: docsLoading,
    refetch: refetchDocs,
  } = useQuery<Record<string, any> | null>({
    queryKey: ["public-api-openapi-spec"],
    queryFn: async () => {
      try {
        const res = await api.get("/public-api/specs/openapi.json");
        const payload = unwrapPayload<Record<string, any>>(res);
        return payload && Object.keys(payload).length > 0 ? payload : null;
      } catch {
        return null;
      }
    },
    enabled: activeTab === "docs",
    staleTime: 60 * 1000,
  });

  const auditEvents = auditStreamData?.events ?? [];
  const effectiveIntegrity = manualVerifyResult ?? auditStreamData?.integrity ?? null;

  // ── Mutations ─────────────────────────────────────────────────────────────

  // Create API Key
  const createKeyMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post("/public-api/keys", {
        name: keyName.trim(),
        scopes: selectedScopes,
        rateLimit: Number(rateLimit),
        rateLimitPerMin: Number(rateLimit),
      });
      return unwrapPayload<{ key: ApiKeyItem; rawKey: string }>(res);
    },
    onSuccess: (data) => {
      toast.success("Scoped API key generated successfully.");
      setShowCreateModal(false);
      const createdName = data?.key?.name || keyName.trim();
      setKeyName("");
      if (data?.rawKey) {
        setShowRawKey(false);
        setRawKeyModal({
          rawKey: data.rawKey,
          keyName: createdName,
          mode: "created",
        });
      }
      queryClient.invalidateQueries({ queryKey: ["tenant-api-keys"] });
      queryClient.invalidateQueries({ queryKey: ["zero-trust-audit-stream"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to generate API key.");
    },
  });

  // Rotate API Key
  const rotateKeyMutation = useMutation({
    mutationFn: async (keyItem: ApiKeyItem) => {
      setRotatingKeyId(keyItem.id);
      const res = await api.post(`/public-api/keys/${keyItem.id}/rotate`, {});
      return {
        payload: unwrapPayload<{
          rawKey: string;
          key: ApiKeyItem;
          rotatedFromKeyId?: string;
        }>(res),
        previousName: keyItem.name,
      };
    },
    onSuccess: ({ payload, previousName }) => {
      toast.success(`API key "${previousName}" rotated and logged to audit chain.`);
      if (payload?.rawKey) {
        setShowRawKey(false);
        setRawKeyModal({
          rawKey: payload.rawKey,
          keyName: payload?.key?.name || previousName,
          mode: "rotated",
          rotatedFromKeyId: payload?.rotatedFromKeyId,
        });
      }
      setManualVerifyResult(null);
      queryClient.invalidateQueries({ queryKey: ["tenant-api-keys"] });
      queryClient.invalidateQueries({ queryKey: ["zero-trust-audit-stream"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to rotate API key.");
    },
    onSettled: () => {
      setRotatingKeyId(null);
    },
  });

  // Revoke API Key
  const revokeKeyMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.post(`/public-api/keys/${id}/revoke`, {});
      return unwrapPayload(res);
    },
    onSuccess: () => {
      toast.success("API key revoked immediately.");
      setRevokeTarget(null);
      queryClient.invalidateQueries({ queryKey: ["tenant-api-keys"] });
      queryClient.invalidateQueries({ queryKey: ["zero-trust-audit-stream"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to revoke API key.");
    },
  });

  // Delete API Key
  const deleteKeyMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.delete(`/public-api/keys/${id}`);
      return unwrapPayload(res);
    },
    onSuccess: () => {
      toast.success("API key permanently deleted.");
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["tenant-api-keys"] });
      queryClient.invalidateQueries({ queryKey: ["zero-trust-audit-stream"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to delete API key.");
    },
  });

  // Save SSO Provider Configuration
  const saveSsoMutation = useMutation({
    mutationFn: async () => {
      if (!editingProvider) throw new Error("No provider selected.");
      const domains = ssoAllowedDomains
        .split(/[\n,;]+/)
        .map((d) => d.trim())
        .filter(Boolean);

      const body: Record<string, unknown> = {
        clientId: ssoClientId.trim(),
        allowedDomains: domains,
        autoProvisionRole: ssoAutoProvisionRole === "__none__" ? null : ssoAutoProvisionRole,
        enabled: ssoEnabled,
      };

      if (ssoClientSecret.trim().length > 0) {
        body.clientSecret = ssoClientSecret.trim();
      }
      const isCustomOidc = editingProvider.providerKey === "custom_oidc";
      if (
        ssoIssuerUrl.trim().length > 0 &&
        (isCustomOidc || ssoIssuerUrl.trim() !== (editingProvider.issuerUrl || ""))
      ) {
        body.issuerUrl = ssoIssuerUrl.trim();
      }
      if (
        ssoAuthorizeUrl.trim().length > 0 &&
        (isCustomOidc || ssoAuthorizeUrl.trim() !== (editingProvider.authorizeUrl || ""))
      ) {
        body.authorizeUrl = ssoAuthorizeUrl.trim();
      }
      if (
        ssoTokenUrl.trim().length > 0 &&
        (isCustomOidc || ssoTokenUrl.trim() !== (editingProvider.tokenUrl || ""))
      ) {
        body.tokenUrl = ssoTokenUrl.trim();
      }

      const res = await api.put(`/public-api/sso/providers/${editingProvider.providerKey}`, body);
      return unwrapPayload<{ provider: MaskedSsoProviderView }>(res);
    },
    onSuccess: (data) => {
      const providerName = data?.provider?.name || editingProvider?.name || "SSO Provider";
      toast.success(`${providerName} saved and encrypted in Credential Vault.`);
      closeSsoEditor();
      setManualVerifyResult(null);
      queryClient.invalidateQueries({ queryKey: ["zero-trust-sso-providers"] });
      queryClient.invalidateQueries({ queryKey: ["zero-trust-audit-stream"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to save SSO provider configuration.");
    },
  });

  // Test PKCE S256 Preview
  const pkcePreviewMutation = useMutation({
    mutationFn: async () => {
      if (!pkceProvider) throw new Error("No SSO provider selected.");
      const scopes = pkceScopesInput
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await api.post(`/public-api/sso/providers/${pkceProvider.providerKey}/pkce-preview`, {
        redirectUri: pkceRedirectUri.trim(),
        returnPath: pkceReturnPath.trim() || "/",
        scopes: scopes.length > 0 ? scopes : undefined,
        stateTtlSeconds: Number(pkceTtlSeconds) || 600,
      });
      return unwrapPayload<PkceAuthorizationRequestResult>(res);
    },
    onSuccess: (data) => {
      setShowPkceVerifier(false);
      setPkceResult(data);
      toast.success("PKCE S256 authorization preview generated.");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to generate PKCE S256 preview.");
    },
  });

  // Save Zero-Trust Security Policy
  const savePolicyMutation = useMutation({
    mutationFn: async () => {
      const res = await api.put("/public-api/security-policy", {
        enforce2faForAdmins: policyDraft.enforce2faForAdmins,
        enforce2faForAllUsers: policyDraft.enforce2faForAllUsers,
        allowedAuthMethods: policyDraft.allowedAuthMethods,
        sessionTimeoutMinutes: Number(policyDraft.sessionTimeoutMinutes),
        ipAllowlistCidr: policyDraft.ipAllowlistCidr,
        requireTurnstileOnPublicForms: policyDraft.requireTurnstileOnPublicForms,
      });
      return unwrapPayload<{ policy: ZeroTrustSecurityPolicy }>(res);
    },
    onSuccess: (data) => {
      const updated = data?.policy || policyDraft;
      setPolicyDraft(updated);
      setPolicyDirty(false);
      setManualVerifyResult(null);
      toast.success("Zero-Trust security policy saved and recorded in audit chain.");
      queryClient.invalidateQueries({ queryKey: ["zero-trust-security-policy"] });
      queryClient.invalidateQueries({ queryKey: ["zero-trust-audit-stream"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to update security policy.");
    },
  });

  // Evaluate Access Decision Simulator
  const evaluatePolicyMutation = useMutation({
    mutationFn: async () => {
      const profile = SIMULATOR_ROLE_PROFILES.find((r) => r.value === simRoleProfile);
      const res = await api.post("/public-api/security-policy/evaluate", {
        clientIp: simClientIp.trim(),
        roles: profile ? [...profile.roles] : [simRoleProfile],
        hasTotpEnabled: simHasTotp,
        authMethod: simAuthMethod,
      });
      return unwrapPayload<EvaluateAccessPolicyResult>(res);
    },
    onSuccess: (data) => {
      setSimResult({
        decision: data.decision || "ALLOW",
        reasons: Array.isArray(data.reasons) ? data.reasons : [],
      });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to simulate access policy.");
    },
  });

  // Verify Cryptographic Audit Chain
  const verifyAuditMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post("/public-api/audit-stream/verify", {});
      return unwrapPayload<AuditChainVerificationResult>(res);
    },
    onSuccess: (data) => {
      setManualVerifyResult(data);
      setLastVerifiedAt(new Date().toISOString());
      if (data?.valid) {
        toast.success(`Cryptographic audit chain intact (${data.totalEvents} events verified).`);
      } else {
        toast.error(
          `Tampering detected at sequence #${data?.brokenAtSeq ?? "unknown"}: ${
            data?.brokenReason || "Hash mismatch"
          }`,
        );
      }
      queryClient.invalidateQueries({ queryKey: ["zero-trust-audit-stream"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to verify cryptographic audit chain.");
    },
  });

  // ── UI Handlers ───────────────────────────────────────────────────────────

  const handleTabChange = (nextTab: string) => {
    const typed = nextTab as "keys" | "sso" | "policy" | "audit" | "docs";
    setActiveTab(typed);
    const triggerEl = tabTriggerRefs.current[typed];
    if (triggerEl && typeof triggerEl.scrollIntoView === "function") {
      try {
        triggerEl.scrollIntoView({
          block: "nearest",
          inline: "nearest",
          ...({ container: "nearest" } as Record<string, string>),
        });
      } catch {
        triggerEl.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    }
  };

  const handleCopyText = async (text: string, id: string, label: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
      toast.success(`${label} copied to clipboard.`);
    } catch {
      toast.error("Unable to copy to clipboard.");
    }
  };

  const handleRefreshAll = () => {
    refetchKeys();
    refetchSso();
    refetchPolicy();
    refetchAudit();
    if (activeTab === "docs") {
      refetchDocs();
    }
    toast.success("Zero-Trust console telemetry refreshed.");
  };

  const toggleCreateScope = (scopeId: string) => {
    setSelectedScopes((prev) =>
      prev.includes(scopeId) ? prev.filter((s) => s !== scopeId) : [...prev, scopeId],
    );
  };

  const closeRawKeyModal = () => {
    setRawKeyModal(null);
    setShowRawKey(false);
  };

  const openSsoEditor = (provider: MaskedSsoProviderView) => {
    setEditingProvider(provider);
    setSsoClientId(provider.clientId || "");
    setSsoClientSecret("");
    setShowSsoSecret(false);
    setSsoIssuerUrl(provider.issuerUrl || "");
    setSsoAuthorizeUrl(provider.authorizeUrl || "");
    setSsoTokenUrl(provider.tokenUrl || "");
    setSsoAllowedDomains((provider.allowedDomains || []).join(", "));
    setSsoAutoProvisionRole(provider.autoProvisionRole || "__none__");
    setSsoEnabled(provider.configured ? provider.enabled : true);
  };

  const closeSsoEditor = () => {
    setEditingProvider(null);
    setSsoClientSecret("");
    setShowSsoSecret(false);
  };

  const openPkcePreview = (provider: MaskedSsoProviderView) => {
    setPkceProvider(provider);
    setPkceRedirectUri(getDefaultPublicCallbackUri(provider.providerKey));
    setPkceReturnPath("/dashboard");
    setPkceScopesInput((provider.defaultScopes || []).join(" "));
    setPkceTtlSeconds(600);
    setPkceResult(null);
    setShowPkceVerifier(false);
  };

  const closePkcePreview = () => {
    setPkceProvider(null);
    setPkceResult(null);
    setShowPkceVerifier(false);
  };

  const updatePolicyField = <K extends keyof ZeroTrustSecurityPolicy>(
    field: K,
    value: ZeroTrustSecurityPolicy[K],
  ) => {
    setPolicyDraft((prev) => ({ ...prev, [field]: value }));
    setPolicyDirty(true);
  };

  const toggleAllowedAuthMethod = (method: AllowedAuthMethod) => {
    setPolicyDraft((prev) => {
      const exists = prev.allowedAuthMethods.includes(method);
      if (exists && prev.allowedAuthMethods.length <= 1) {
        toast.error("At least one authentication method must remain enabled.");
        return prev;
      }
      const nextMethods = exists
        ? prev.allowedAuthMethods.filter((m) => m !== method)
        : [...prev.allowedAuthMethods, method];
      setPolicyDirty(true);
      return { ...prev, allowedAuthMethods: nextMethods };
    });
  };

  const handleAddCidrEntries = () => {
    const rawEntries = cidrInput
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (rawEntries.length === 0) {
      setCidrError("Enter an IPv4 address (e.g., 198.51.100.42) or CIDR block (e.g., 203.0.113.0/24).");
      return;
    }

    const invalid = rawEntries.filter((entry) => !isValidIpv4OrCidr(entry));
    if (invalid.length > 0) {
      setCidrError(
        `Invalid IPv4/CIDR format: ${invalid.join(", ")}. Expected e.g. 203.0.113.0/24 or 198.51.100.42.`,
      );
      return;
    }

    setCidrError(null);
    setPolicyDraft((prev) => {
      const merged = Array.from(new Set([...prev.ipAllowlistCidr, ...rawEntries]));
      return { ...prev, ipAllowlistCidr: merged };
    });
    setPolicyDirty(true);
    setCidrInput("");
  };

  const handleRemoveCidrEntry = (target: string) => {
    setPolicyDraft((prev) => ({
      ...prev,
      ipAllowlistCidr: prev.ipAllowlistCidr.filter((c) => c !== target),
    }));
    setPolicyDirty(true);
  };

  const handleDownloadOpenApi = () => {
    if (!openApiSpec) return;
    const blob = new Blob([JSON.stringify(openApiSpec, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "masterhrms-openapi-3.0.json";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("OpenAPI 3.0 specification downloaded.");
  };

  // ── Derived KPIs & Filtered Collections ───────────────────────────────────

  const activeKeysCount = useMemo(
    () => keys.filter((k) => k.status === "active").length,
    [keys],
  );
  const revokedKeysCount = keys.length - activeKeysCount;

  const filteredKeys = useMemo(() => {
    if (keyStatusFilter === "all") return keys;
    return keys.filter((k) => k.status === keyStatusFilter);
  }, [keys, keyStatusFilter]);

  const configuredSsoCount = useMemo(
    () => ssoProviders.filter((p) => p.configured).length,
    [ssoProviders],
  );
  const enabledSsoCount = useMemo(
    () => ssoProviders.filter((p) => p.configured && p.enabled).length,
    [ssoProviders],
  );

  const filteredSsoProviders = useMemo(() => {
    const q = ssoSearch.trim().toLowerCase();
    return ssoProviders.filter((p) => {
      if (ssoFilter === "configured" && !p.configured) return false;
      if (ssoFilter === "oidc" && p.protocol !== "oidc") return false;
      if (ssoFilter === "oauth2" && p.protocol !== "oauth2") return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.providerKey.toLowerCase().includes(q) ||
        p.protocol.toLowerCase().includes(q) ||
        (p.allowedDomains || []).some((d) => d.toLowerCase().includes(q))
      );
    });
  }, [ssoProviders, ssoSearch, ssoFilter]);

  const displayedAuditEvents = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    const list = auditSortOrder === "desc" ? [...auditEvents].reverse() : [...auditEvents];
    if (!q) return list;
    return list.filter((ev) => {
      return (
        String(ev.seq).includes(q) ||
        ev.action.toLowerCase().includes(q) ||
        (ev.actorEmail || "").toLowerCase().includes(q) ||
        ev.actorId.toLowerCase().includes(q) ||
        ev.resourceType.toLowerCase().includes(q) ||
        (ev.resourceId || "").toLowerCase().includes(q) ||
        ev.eventHash.toLowerCase().includes(q) ||
        ev.prevHash.toLowerCase().includes(q)
      );
    });
  }, [auditEvents, auditSearch, auditSortOrder]);

  const openApiEndpoints = useMemo(() => {
    const seen = new Set<string>();
    const combined: { method: string; path: string; scope: string; desc: string }[] = [];

    if (openApiSpec?.paths && typeof openApiSpec.paths === "object") {
      const basePath =
        Array.isArray(openApiSpec.servers) && openApiSpec.servers[0]?.url
          ? String(openApiSpec.servers[0].url).replace(/\/+$/, "")
          : "/api/v1/public-api";

      for (const [pathKey, methodsObj] of Object.entries(openApiSpec.paths)) {
        if (!methodsObj || typeof methodsObj !== "object") continue;
        for (const [methodKey, op] of Object.entries(methodsObj as Record<string, any>)) {
          const method = methodKey.toUpperCase();
          const fullPath = `${basePath}${pathKey.startsWith("/") ? pathKey : `/${pathKey}`}`;
          const dedupKey = `${method} ${fullPath}`;
          if (seen.has(dedupKey)) continue;
          seen.add(dedupKey);
          const matchingCore = CORE_OPENAPI_ENDPOINTS.find(
            (ep) => ep.method === method && ep.path === fullPath,
          );
          combined.push({
            method,
            path: fullPath,
            scope: matchingCore?.scope || "scoped:api_key",
            desc: op?.description || op?.summary || matchingCore?.desc || "Workspace API endpoint",
          });
        }
      }
    }

    for (const coreEp of CORE_OPENAPI_ENDPOINTS) {
      const dedupKey = `${coreEp.method} ${coreEp.path}`;
      if (!seen.has(dedupKey)) {
        seen.add(dedupKey);
        combined.push(coreEp);
      }
    }

    return combined;
  }, [openApiSpec]);

  const publicOrigin =
    typeof window !== "undefined" ? window.location.origin : "https://masterhrms.com";

  const quickStartCurl = `curl -X GET "${publicOrigin}/api/v1/public-api/employees" \\\n  -H "Authorization: Bearer YOUR_API_KEY" \\\n  -H "Content-Type: application/json"`;

  const verifyKeyCurl = `curl -X POST "${publicOrigin}/api/v1/public-api/verify" \\\n  -H "Content-Type: application/json" \\\n  -d '{"rawKey":"mhr_live_...","requiredScope":"employees:read"}'`;

  const isAnyFetching = keysFetching || ssoFetching || policyFetching || auditFetching;

  const twoFaKpiValue = securityPolicy.enforce2faForAllUsers
    ? "All Users"
    : securityPolicy.enforce2faForAdmins
    ? "Admins Only"
    : "Optional";

  const twoFaKpiVariant = securityPolicy.enforce2faForAllUsers
    ? "success"
    : securityPolicy.enforce2faForAdmins
    ? "warning"
    : "default";

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* Authoritative Root Page Header */}
      <PageHeader
        title="Zero-Trust SSO & Public API Portal"
        icon={ShieldCheck}
        badge={
          <Badge variant="soft" className="font-mono text-[11px]">
            Zero-Trust Security Suite
          </Badge>
        }
        description="Manage cryptographically scoped developer API keys with one-click rotation, 9+ OAuth/OIDC SSO identity providers, deterministic 2FA & IPv4 CIDR policies, and tamper-evident SHA-256 audit chains."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefreshAll}
              disabled={isAnyFetching}
              className="gap-1.5"
            >
              <RefreshCw className={`size-3.5 ${isAnyFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setShowCreateModal(true)}
              className="gap-1.5 font-semibold"
            >
              <Plus className="size-4" />
              Create API Key
            </Button>
          </div>
        }
      />

      {/* 4 Root KPI StatCards */}
      <StatsOverviewGrid columns={4}>
        <StatCard
          title="Active Scoped API Keys"
          value={activeKeysCount}
          description={`${keys.length} total (${revokedKeysCount} revoked)`}
          icon={Key}
          variant="primary"
          isLoading={keysLoading}
        />
        <StatCard
          title="Configured SSO Providers"
          value={`${configuredSsoCount} / ${ssoProviders.length || 10}`}
          description={`${enabledSsoCount} active for federated login`}
          icon={Globe}
          variant={enabledSsoCount > 0 ? "info" : "default"}
          isLoading={ssoLoading}
        />
        <StatCard
          title="2FA Enforcement Status"
          value={twoFaKpiValue}
          description={`${
            securityPolicy.ipAllowlistCidr.length > 0
              ? `${securityPolicy.ipAllowlistCidr.length} CIDR allowlist rule${
                  securityPolicy.ipAllowlistCidr.length === 1 ? "" : "s"
                }`
              : "Unrestricted IPv4"
          } | ${securityPolicy.sessionTimeoutMinutes}m session`}
          icon={Lock}
          variant={twoFaKpiVariant}
          isLoading={policyLoading}
        />
        <StatCard
          title="Audit Chain Integrity"
          value={
            effectiveIntegrity
              ? effectiveIntegrity.valid
                ? "Chain Intact"
                : "Tampered"
              : "Unverified"
          }
          description={
            effectiveIntegrity
              ? `${effectiveIntegrity.totalEvents} SHA-256 linked event${
                  effectiveIntegrity.totalEvents === 1 ? "" : "s"
                }`
              : "Run cryptographic verification"
          }
          icon={effectiveIntegrity?.valid === false ? ShieldAlert : ShieldCheck}
          variant={effectiveIntegrity?.valid === false ? "rose" : "success"}
          isLoading={auditLoading}
        />
      </StatsOverviewGrid>

      {/* Single-Row Horizontally Scrollable 5-Tab Console */}
      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-5">
        <TabsList
          aria-label="Zero-Trust SSO and Public API sections"
          className="flex w-full flex-nowrap justify-start overflow-x-auto h-auto rounded-none border-x-0 border-t-0 border-b border-border bg-transparent p-0 gap-1 scroll-smooth [scroll-snap-type:inline_proximity]"
        >
          <TabsTrigger
            ref={(el) => {
              tabTriggerRefs.current.keys = el;
            }}
            value="keys"
            className="relative flex-none snap-start rounded-none rounded-t-lg border-b-2 border-transparent px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-muted-foreground shadow-none bg-transparent hover:text-foreground hover:bg-muted/40 data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary gap-2"
          >
            <Key className="size-4 shrink-0" />
            <span>Scoped API Keys</span>
            <Badge variant="soft" className="px-1.5 py-0 text-[10px] font-mono">
              {keys.length}
            </Badge>
          </TabsTrigger>

          <TabsTrigger
            ref={(el) => {
              tabTriggerRefs.current.sso = el;
            }}
            value="sso"
            className="relative flex-none snap-start rounded-none rounded-t-lg border-b-2 border-transparent px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-muted-foreground shadow-none bg-transparent hover:text-foreground hover:bg-muted/40 data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary gap-2"
          >
            <Fingerprint className="size-4 shrink-0" />
            <span>SSO Identity Hub (9+ Providers)</span>
            <Badge variant="info" className="px-1.5 py-0 text-[10px] font-mono">
              {configuredSsoCount}/{ssoProviders.length || 10}
            </Badge>
          </TabsTrigger>

          <TabsTrigger
            ref={(el) => {
              tabTriggerRefs.current.policy = el;
            }}
            value="policy"
            className="relative flex-none snap-start rounded-none rounded-t-lg border-b-2 border-transparent px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-muted-foreground shadow-none bg-transparent hover:text-foreground hover:bg-muted/40 data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary gap-2"
          >
            <Shield className="size-4 shrink-0" />
            <span>Zero-Trust Policy</span>
          </TabsTrigger>

          <TabsTrigger
            ref={(el) => {
              tabTriggerRefs.current.audit = el;
            }}
            value="audit"
            className="relative flex-none snap-start rounded-none rounded-t-lg border-b-2 border-transparent px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-muted-foreground shadow-none bg-transparent hover:text-foreground hover:bg-muted/40 data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary gap-2"
          >
            <Link2 className="size-4 shrink-0" />
            <span>Hash-Chained Audit</span>
            <Badge
              variant={effectiveIntegrity?.valid === false ? "destructive" : "success"}
              className="px-1.5 py-0 text-[10px] font-mono"
            >
              {auditEvents.length}
            </Badge>
          </TabsTrigger>

          <TabsTrigger
            ref={(el) => {
              tabTriggerRefs.current.docs = el;
            }}
            value="docs"
            className="relative flex-none snap-start rounded-none rounded-t-lg border-b-2 border-transparent px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-muted-foreground shadow-none bg-transparent hover:text-foreground hover:bg-muted/40 data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary gap-2"
          >
            <BookOpen className="size-4 shrink-0" />
            <span>OpenAPI &amp; Docs</span>
          </TabsTrigger>
        </TabsList>

        {/* ══════════════════════════════════════════════════════════════════
            TAB 1: SCOPED API KEYS & ONE-CLICK ROTATION
        ══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="keys" className="space-y-4 mt-0">
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-4">
              <div className="space-y-1">
                <CardTitle id="api-keys-table-heading" className="text-base font-semibold flex items-center gap-2">
                  <Key className="size-4 text-primary" />
                  Scoped Developer API Keys
                </CardTitle>
                <CardDescription className="text-xs">
                  Keys are generated with 256-bit entropy, hashed with SHA-256 at rest, and support zero-downtime scope-preserving rotation.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="inline-flex rounded-lg border border-border/80 bg-muted/40 p-0.5">
                  {(["all", "active", "revoked"] as const).map((statusOpt) => (
                    <button
                      key={statusOpt}
                      type="button"
                      onClick={() => setKeyStatusFilter(statusOpt)}
                      aria-pressed={keyStatusFilter === statusOpt}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer capitalize ${
                        keyStatusFilter === statusOpt
                          ? "bg-background text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {statusOpt}
                    </button>
                  ))}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => setShowCreateModal(true)}
                  className="gap-1.5"
                >
                  <Plus className="size-3.5" />
                  Create API Key
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-4 sm:p-6">
              {keysLoading ? (
                <div className="py-14 text-center space-y-2">
                  <Loader2 className="size-7 animate-spin mx-auto text-primary" />
                  <p className="text-xs text-muted-foreground">Loading scoped API credentials...</p>
                </div>
              ) : keys.length === 0 ? (
                <div className="py-14 px-4 text-center border-2 border-dashed border-border/80 rounded-xl space-y-3">
                  <Key className="size-10 text-muted-foreground/40 mx-auto" />
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold text-foreground">
                      No API Keys Generated Yet
                    </h3>
                    <p className="text-xs text-muted-foreground max-w-md mx-auto">
                      Generate a scoped API key to securely connect Master HRMS with Zapier, ERP middleware, BI pipelines, or custom internal services.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() => setShowCreateModal(true)}
                    className="gap-1.5"
                  >
                    <Plus className="size-4" />
                    Generate First API Key
                  </Button>
                </div>
              ) : filteredKeys.length === 0 ? (
                <div className="py-10 text-center text-xs text-muted-foreground border border-dashed border-border rounded-lg">
                  No API keys match the selected status filter ({keyStatusFilter}).
                </div>
              ) : (
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby="api-keys-table-heading"
                  className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-border/80">
                        <th
                          scope="col"
                          className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap"
                        >
                          Key Name &amp; Prefix
                        </th>
                        <th
                          scope="col"
                          className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap"
                        >
                          Status
                        </th>
                        <th
                          scope="col"
                          className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap"
                        >
                          Permission Scopes
                        </th>
                        <th
                          scope="col"
                          className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap"
                        >
                          Rate Limit
                        </th>
                        <th
                          scope="col"
                          className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap"
                        >
                          Created / Last Used
                        </th>
                        <th
                          scope="col"
                          className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap text-right"
                        >
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {filteredKeys.map((k) => {
                        const displayPrefix = k.keyPrefix || k.keyMasked || "mhr_live_...";
                        const displayRate = k.rateLimit ?? k.rateLimitPerMin ?? 60;
                        const isRotating = rotatingKeyId === k.id && rotateKeyMutation.isPending;

                        return (
                          <tr
                            key={k.id}
                            className={`hover:bg-muted/40 transition-colors ${
                              k.status === "revoked" ? "opacity-70 bg-muted/15" : ""
                            }`}
                          >
                            <th scope="row" className="p-3 font-medium text-foreground align-top">
                              <div className="space-y-1 min-w-[180px]">
                                <div className="font-semibold text-sm text-foreground">{k.name}</div>
                                <code className="inline-block font-mono text-[11px] bg-muted/60 px-2 py-0.5 rounded border border-border/60 text-muted-foreground">
                                  {displayPrefix}
                                </code>
                              </div>
                            </th>
                            <td className="p-3 align-top whitespace-nowrap">
                              {k.status === "active" ? (
                                <Badge variant="success" className="gap-1 text-[10px] font-bold">
                                  <CheckCircle2 className="size-3" />
                                  ACTIVE
                                </Badge>
                              ) : (
                                <Badge variant="destructive" className="gap-1 text-[10px] font-bold">
                                  <Ban className="size-3" />
                                  REVOKED
                                </Badge>
                              )}
                            </td>
                            <td className="p-3 align-top">
                              <div className="flex flex-wrap gap-1 max-w-xs">
                                {(Array.isArray(k.scopes) ? k.scopes : []).map((scope) => (
                                  <Badge
                                    key={scope}
                                    variant="outline"
                                    className="font-mono text-[10px] px-1.5 py-0"
                                  >
                                    {scope}
                                  </Badge>
                                ))}
                              </div>
                            </td>
                            <td className="p-3 align-top whitespace-nowrap tabular-nums">
                              <span className="font-semibold text-foreground">{displayRate}</span>{" "}
                              <span className="text-muted-foreground">req/min</span>
                            </td>
                            <td className="p-3 align-top whitespace-nowrap text-[11px] text-muted-foreground space-y-0.5">
                              <div>Created: {formatDateShort(k.createdAt)}</div>
                              <div>Last used: {formatDateTime(k.lastUsedAt)}</div>
                              {k.revokedAt && (
                                <div className="text-rose-600 dark:text-rose-400">
                                  Revoked: {formatDateShort(k.revokedAt)}
                                </div>
                              )}
                            </td>
                            <td className="p-3 align-top text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {k.status === "active" && (
                                  <>
                                    <Button
                                      type="button"
                                      size="xs"
                                      variant="soft"
                                      disabled={isRotating || rotateKeyMutation.isPending}
                                      onClick={() => rotateKeyMutation.mutate(k)}
                                      className="gap-1"
                                    >
                                      {isRotating ? (
                                        <Loader2 className="size-3 animate-spin" />
                                      ) : (
                                        <RefreshCw className="size-3" />
                                      )}
                                      Rotate Key
                                    </Button>
                                    <Button
                                      type="button"
                                      size="xs"
                                      variant="outline"
                                      onClick={() => setRevokeTarget(k)}
                                      className="gap-1 text-amber-700 border-amber-500/30 hover:bg-amber-500/10 dark:text-amber-400"
                                    >
                                      <Ban className="size-3" />
                                      Revoke
                                    </Button>
                                  </>
                                )}
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="ghost"
                                  onClick={() => setDeleteTarget(k)}
                                  aria-label={`Delete API key ${k.name}`}
                                  className="gap-1 text-rose-600 hover:text-rose-700 hover:bg-rose-500/10 dark:text-rose-400"
                                >
                                  <Trash2 className="size-3" />
                                  Delete
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ══════════════════════════════════════════════════════════════════
            TAB 2: SSO IDENTITY HUB (9 WORKDO PROVIDERS + CUSTOM OIDC)
        ══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="sso" className="space-y-4 mt-0">
          <Alert
            variant="border-primary"
            icon={<ShieldCheck className="size-5 text-primary" />}
          >
            <AlertTitle>Enterprise OAuth 2.0 / OIDC Federation &amp; Vault Protection</AlertTitle>
            <AlertDescription>
              All 9 WorkDo sign-in providers plus Custom OIDC enforce RFC-7636 PKCE S256 challenges, HMAC-SHA256 signed anti-CSRF state tokens, AES-256-GCM per-tenant Credential Vault encryption, and SSRF egress validation on custom endpoints.
            </AlertDescription>
          </Alert>

          {/* Search & Protocol Filter Toolbar */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <search className="relative flex-1 max-w-md">
                <Label htmlFor="sso-provider-search" className="sr-only">
                  Search SSO identity providers
                </Label>
                <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  id="sso-provider-search"
                  type="search"
                  value={ssoSearch}
                  onChange={(e) => setSsoSearch(e.target.value)}
                  placeholder="Filter by provider, protocol, or allowed domain..."
                  className="pl-9 text-xs h-9"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              </search>
              <div className="inline-flex rounded-lg border border-border/80 bg-muted/40 p-0.5 flex-wrap">
                {(
                  [
                    { id: "all", label: `All (${ssoProviders.length})` },
                    { id: "configured", label: `Configured (${configuredSsoCount})` },
                    { id: "oidc", label: "OIDC" },
                    { id: "oauth2", label: "OAuth 2.0" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSsoFilter(item.id)}
                    aria-pressed={ssoFilter === item.id}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      ssoFilter === item.id
                        ? "bg-background text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {ssoLoading ? (
            <Card className="p-14 text-center border border-border/80 rounded-xl bg-card">
              <Loader2 className="size-7 animate-spin mx-auto text-primary" />
              <p className="text-xs text-muted-foreground mt-2">
                Loading OAuth 2.0 &amp; OIDC identity providers...
              </p>
            </Card>
          ) : filteredSsoProviders.length === 0 ? (
            <Card className="p-12 text-center border border-dashed border-border/80 rounded-xl bg-card">
              <Globe className="size-8 text-muted-foreground/40 mx-auto mb-2" />
              <p className="text-sm font-semibold text-foreground">No Matching SSO Providers</p>
              <p className="text-xs text-muted-foreground mt-1">
                Try clearing your search query or switching the protocol filter.
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredSsoProviders.map((provider) => {
                const meta = PROVIDER_META[provider.providerKey] || {
                  Icon: Globe,
                  accentClass: "bg-primary/10 text-primary border-primary/20",
                  category: "Identity Provider",
                };
                const ProviderIcon = meta.Icon;
                const canTestPkce = provider.configured && provider.enabled;

                return (
                  <Card
                    key={provider.providerKey}
                    className="border border-border/80 rounded-xl bg-card shadow-xs flex flex-col justify-between transition-all hover:shadow-sm"
                  >
                    <CardHeader className="pb-3 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`size-10 rounded-xl border grid place-items-center shrink-0 ${meta.accentClass}`}
                            aria-hidden="true"
                          >
                            <ProviderIcon className="size-5" />
                          </div>
                          <div className="min-w-0">
                            <CardTitle className="text-sm font-bold text-foreground truncate">
                              {provider.name}
                            </CardTitle>
                            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                              <code className="text-[10px] font-mono text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded">
                                {provider.providerKey}
                              </code>
                              <span className="text-[11px] text-muted-foreground">
                                {meta.category}
                              </span>
                            </div>
                          </div>
                        </div>
                        <Badge
                          variant={provider.protocol === "oidc" ? "info" : "purple"}
                          className="text-[10px] uppercase shrink-0"
                        >
                          {provider.protocol === "oidc" ? "OIDC" : "OAuth 2.0"}
                        </Badge>
                      </div>

                      {/* Status Badges (Non-color-only with icons + labels) */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {provider.configured ? (
                          <Badge variant="soft" className="gap-1 text-[10px]">
                            <ShieldCheck className="size-3" />
                            Configured
                          </Badge>
                        ) : (
                          <Badge variant="warning" className="gap-1 text-[10px]">
                            <AlertTriangle className="size-3" />
                            Not Configured
                          </Badge>
                        )}
                        {provider.configured && (
                          <Badge
                            variant={provider.enabled ? "success" : "secondary"}
                            className="gap-1 text-[10px]"
                          >
                            {provider.enabled ? (
                              <CheckCircle2 className="size-3" />
                            ) : (
                              <Ban className="size-3" />
                            )}
                            {provider.enabled ? "Enabled" : "Disabled"}
                          </Badge>
                        )}
                        {provider.supportsPkce && (
                          <Badge variant="outline" className="gap-1 text-[10px] font-mono">
                            <Lock className="size-2.5" />
                            PKCE S256
                          </Badge>
                        )}
                      </div>
                    </CardHeader>

                    <CardContent className="pb-3 space-y-2 text-xs">
                      <div className="rounded-lg border border-border/60 bg-muted/25 p-2.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">Client ID</span>
                          <code className="font-mono text-[11px] text-foreground truncate max-w-[175px]">
                            {provider.clientId || "Not set"}
                          </code>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">Vault Secret</span>
                          <code className="font-mono text-[11px] text-foreground">
                            {provider.hasClientSecret
                              ? provider.maskedClientSecret || "****...vault"
                              : "Not set"}
                          </code>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">Auto-Provision</span>
                          <span className="font-medium text-foreground truncate max-w-[160px]">
                            {provider.autoProvisionRole || "Disabled"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">Allowed Domains</span>
                          <span className="font-medium text-foreground truncate max-w-[160px]">
                            {provider.allowedDomains?.length > 0
                              ? provider.allowedDomains.join(", ")
                              : "Any domain"}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 flex-wrap pt-0.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">
                          Scopes:
                        </span>
                        {(provider.defaultScopes || []).map((sc) => (
                          <Badge
                            key={sc}
                            variant="outline"
                            className="text-[10px] font-mono px-1.5 py-0"
                          >
                            {sc}
                          </Badge>
                        ))}
                      </div>
                    </CardContent>

                    <CardFooter className="pt-3 border-t border-border/60 flex items-center justify-between gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={provider.configured ? "outline" : "primary"}
                        onClick={() => openSsoEditor(provider)}
                        className="gap-1.5 flex-1"
                      >
                        <Settings2 className="size-3.5" />
                        Configure SSO
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="soft"
                        disabled={!canTestPkce}
                        title={
                          canTestPkce
                            ? "Generate RFC-7636 PKCE S256 authorization preview"
                            : "Configure and enable this provider first to preview PKCE S256"
                        }
                        onClick={() => openPkcePreview(provider)}
                        className="gap-1.5"
                      >
                        <KeyRound className="size-3.5" />
                        Test PKCE S256
                      </Button>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* ══════════════════════════════════════════════════════════════════
            TAB 3: ZERO-TRUST 2FA / CIDR POLICY & ACCESS SIMULATOR
        ══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="policy" className="mt-0">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Panel: Policy Configuration Editor */}
            <Card className="lg:col-span-7 border border-border/80 rounded-xl bg-card shadow-xs">
              <form
                aria-labelledby="zero-trust-policy-heading"
                onSubmit={(e) => {
                  e.preventDefault();
                  savePolicyMutation.mutate();
                }}
              >
                <CardHeader className="border-b border-border/60 pb-4">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="space-y-1">
                      <CardTitle
                        id="zero-trust-policy-heading"
                        className="text-base font-semibold flex items-center gap-2"
                      >
                        <SlidersHorizontal className="size-4 text-primary" />
                        Zero-Trust Security Policy
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Enforce workspace-wide TOTP two-factor authentication, allowed credential types, session lifetimes, and IPv4 CIDR network perimeters.
                      </CardDescription>
                    </div>
                    {policyDirty && (
                      <Badge variant="warning" className="text-[10px]">
                        Unsaved Changes
                      </Badge>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="p-4 sm:p-6 space-y-6">
                  {/* 2FA & Public Form Protection Switches */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Authentication &amp; Perimeter Controls
                    </h3>

                    <div className="flex items-center justify-between gap-4 p-3 rounded-lg border border-border/70 bg-muted/20">
                      <div className="space-y-0.5">
                        <Label htmlFor="policy-2fa-admins" className="text-sm font-semibold cursor-pointer">
                          Enforce 2FA for Admins
                        </Label>
                        <p className="text-xs text-muted-foreground">
                          Require TOTP multi-factor verification for Workspace, HR, Security, and Super Admins.
                        </p>
                      </div>
                      <Switch
                        id="policy-2fa-admins"
                        checked={policyDraft.enforce2faForAdmins}
                        onCheckedChange={(checked) =>
                          updatePolicyField("enforce2faForAdmins", checked)
                        }
                      />
                    </div>

                    <div className="flex items-center justify-between gap-4 p-3 rounded-lg border border-border/70 bg-muted/20">
                      <div className="space-y-0.5">
                        <Label htmlFor="policy-2fa-all" className="text-sm font-semibold cursor-pointer">
                          Enforce 2FA for All Users
                        </Label>
                        <p className="text-xs text-muted-foreground">
                          Challenge every human sign-in (except scoped API keys) when TOTP is not enrolled.
                        </p>
                      </div>
                      <Switch
                        id="policy-2fa-all"
                        checked={policyDraft.enforce2faForAllUsers}
                        onCheckedChange={(checked) =>
                          updatePolicyField("enforce2faForAllUsers", checked)
                        }
                      />
                    </div>

                    <div className="flex items-center justify-between gap-4 p-3 rounded-lg border border-border/70 bg-muted/20">
                      <div className="space-y-0.5">
                        <Label htmlFor="policy-turnstile" className="text-sm font-semibold cursor-pointer">
                          Turnstile on Public Forms
                        </Label>
                        <p className="text-xs text-muted-foreground">
                          Require Cloudflare Turnstile bot verification on public career, onboarding, and login forms.
                        </p>
                      </div>
                      <Switch
                        id="policy-turnstile"
                        checked={policyDraft.requireTurnstileOnPublicForms}
                        onCheckedChange={(checked) =>
                          updatePolicyField("requireTurnstileOnPublicForms", checked)
                        }
                      />
                    </div>
                  </div>

                  {/* Allowed Auth Methods Checkboxes */}
                  <fieldset className="space-y-2.5">
                    <legend className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Allowed Authentication Methods
                    </legend>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {AUTH_METHOD_OPTIONS.map((method) => {
                        const checked = policyDraft.allowedAuthMethods.includes(method.id);
                        const inputId = `policy-method-${method.id}`;
                        return (
                          <div
                            key={method.id}
                            className={`flex items-start gap-2.5 p-3 rounded-lg border transition-colors ${
                              checked
                                ? "border-primary/40 bg-primary/5"
                                : "border-border/70 bg-background hover:bg-muted/30"
                            }`}
                          >
                            <input
                              id={inputId}
                              name="allowedAuthMethods"
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleAllowedAuthMethod(method.id)}
                              className="mt-1 size-4 accent-primary rounded cursor-pointer"
                            />
                            <Label htmlFor={inputId} className="space-y-0.5 cursor-pointer flex-1">
                              <span className="block text-xs font-semibold text-foreground">
                                {method.label}{" "}
                                <code className="font-mono text-[10px] text-muted-foreground">
                                  ({method.id})
                                </code>
                              </span>
                              <span className="block text-[11px] font-normal text-muted-foreground">
                                {method.desc}
                              </span>
                            </Label>
                          </div>
                        );
                      })}
                    </div>
                  </fieldset>

                  {/* Session Timeout */}
                  <div className="space-y-2">
                    <Label htmlFor="policy-session-timeout" className="text-xs font-semibold">
                      Session Idle Timeout (Minutes)
                    </Label>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                      <Input
                        id="policy-session-timeout"
                        name="sessionTimeoutMinutes"
                        type="number"
                        min={15}
                        max={1440}
                        value={policyDraft.sessionTimeoutMinutes}
                        onChange={(e) => {
                          const num = Number.parseInt(e.target.value, 10);
                          updatePolicyField("sessionTimeoutMinutes", Number.isFinite(num) ? num : 480);
                        }}
                        className="w-full sm:w-40 font-mono text-xs h-9"
                        aria-describedby="session-timeout-hint"
                      />
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {[30, 120, 480, 1440].map((preset) => (
                          <Button
                            key={preset}
                            type="button"
                            size="xs"
                            variant={policyDraft.sessionTimeoutMinutes === preset ? "soft" : "outline"}
                            onClick={() => updatePolicyField("sessionTimeoutMinutes", preset)}
                            className="font-mono"
                          >
                            {preset}m
                          </Button>
                        ))}
                      </div>
                    </div>
                    <p id="session-timeout-hint" className="text-[11px] text-muted-foreground">
                      Clamped between 15 minutes and 1440 minutes (24 hours) by the server policy engine.
                    </p>
                  </div>

                  {/* IPv4 CIDR Allowlist Editor */}
                  <div className="space-y-2.5">
                    <Label htmlFor="policy-cidr-input" className="text-xs font-semibold">
                      IPv4 / CIDR Network Allowlist
                    </Label>
                    <div className="flex items-center gap-2">
                      <Input
                        id="policy-cidr-input"
                        type="text"
                        value={cidrInput}
                        onChange={(e) => {
                          setCidrInput(e.target.value);
                          if (cidrError) setCidrError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            handleAddCidrEntries();
                          }
                        }}
                        placeholder="203.0.113.0/24 or 198.51.100.42"
                        aria-invalid={cidrError ? "true" : undefined}
                        aria-describedby={cidrError ? "cidr-error-msg" : "cidr-help-msg"}
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        className="font-mono text-xs h-9 flex-1"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleAddCidrEntries}
                        className="gap-1 shrink-0"
                      >
                        <Plus className="size-3.5" />
                        Add CIDR
                      </Button>
                    </div>
                    {cidrError ? (
                      <p
                        id="cidr-error-msg"
                        role="alert"
                        className="text-xs text-rose-600 dark:text-rose-400"
                      >
                        {cidrError}
                      </p>
                    ) : (
                      <p id="cidr-help-msg" className="text-[11px] text-muted-foreground">
                        Restrict access to specific corporate VPN or office IPv4 CIDR blocks. Leave empty to permit all IPv4 addresses.
                      </p>
                    )}

                    {policyDraft.ipAllowlistCidr.length === 0 ? (
                      <div className="p-3 rounded-lg border border-dashed border-border/80 bg-muted/20 text-xs text-muted-foreground">
                        No IPv4 CIDR restrictions configured — client access is permitted from any network.
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {policyDraft.ipAllowlistCidr.map((cidr) => (
                          <Badge
                            key={cidr}
                            variant="soft"
                            className="font-mono text-xs gap-1.5 pr-1.5 py-1"
                          >
                            <span>{cidr}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveCidrEntry(cidr)}
                              aria-label={`Remove CIDR rule ${cidr}`}
                              className="rounded-sm p-0.5 hover:bg-primary/20 cursor-pointer transition-colors"
                            >
                              <X className="size-3" />
                            </button>
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>

                <CardFooter className="border-t border-border/60 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                    <Clock className="size-3.5" />
                    <span>
                      Last updated:{" "}
                      {securityPolicy.updatedAt
                        ? formatDateTime(securityPolicy.updatedAt)
                        : "Default policy (never modified)"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!policyDirty || savePolicyMutation.isPending}
                      onClick={() => {
                        setPolicyDraft(securityPolicy);
                        setPolicyDirty(false);
                        setCidrError(null);
                      }}
                      className="gap-1.5"
                    >
                      <RotateCcw className="size-3.5" />
                      Reset
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      variant="primary"
                      disabled={savePolicyMutation.isPending || policyDraft.allowedAuthMethods.length === 0}
                      className="gap-1.5 font-semibold"
                    >
                      {savePolicyMutation.isPending ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <ShieldCheck className="size-3.5" />
                      )}
                      {savePolicyMutation.isPending ? "Saving Policy..." : "Save Zero-Trust Policy"}
                    </Button>
                  </div>
                </CardFooter>
              </form>
            </Card>

            {/* Right Panel: Interactive Simulate Access Decision Tester */}
            <Card className="lg:col-span-5 border border-border/80 rounded-xl bg-card shadow-xs">
              <form
                aria-labelledby="simulate-policy-heading"
                onSubmit={(e) => {
                  e.preventDefault();
                  evaluatePolicyMutation.mutate();
                }}
              >
                <CardHeader className="border-b border-border/60 pb-4">
                  <CardTitle
                    id="simulate-policy-heading"
                    className="text-base font-semibold flex items-center gap-2"
                  >
                    <Play className="size-4 text-primary" />
                    Simulate Access Decision
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Run a deterministic dry-run against the active Zero-Trust policy engine before rolling out stricter 2FA or CIDR rules.
                  </CardDescription>
                </CardHeader>

                <CardContent className="p-4 sm:p-6 space-y-4">
                  {policyDirty && (
                    <Alert
                      variant="ghost-warning"
                      icon={<AlertTriangle className="size-4 text-amber-600" />}
                    >
                      <AlertDescription>
                        You have unsaved policy edits. Save the policy on the left first to simulate your new rules.
                      </AlertDescription>
                    </Alert>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="sim-client-ip" className="text-xs font-semibold">
                      Client IPv4 Address
                    </Label>
                    <Input
                      id="sim-client-ip"
                      name="clientIp"
                      type="text"
                      value={simClientIp}
                      onChange={(e) => setSimClientIp(e.target.value)}
                      placeholder="203.0.113.42"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      className="font-mono text-xs h-9"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="sim-role-profile" className="text-xs font-semibold">
                      Actor Role Profile
                    </Label>
                    <Select value={simRoleProfile} onValueChange={setSimRoleProfile}>
                      <SelectTrigger id="sim-role-profile" className="h-9 text-xs">
                        <SelectValue placeholder="Select actor role" />
                      </SelectTrigger>
                      <SelectContent>
                        {SIMULATOR_ROLE_PROFILES.map((profile) => (
                          <SelectItem key={profile.value} value={profile.value} className="text-xs">
                            {profile.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Radio group for 4 mutually exclusive options (Modern Web Guidance forms matrix) */}
                  <fieldset className="space-y-2">
                    <legend className="text-xs font-semibold text-foreground">
                      Authentication Method
                    </legend>
                    <div className="grid grid-cols-2 gap-2">
                      {AUTH_METHOD_OPTIONS.map((opt) => {
                        const radioId = `sim-auth-${opt.id}`;
                        const isSelected = simAuthMethod === opt.id;
                        return (
                          <div
                            key={opt.id}
                            className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border transition-colors ${
                              isSelected
                                ? "border-primary bg-primary/10 text-primary"
                                : "border-border/70 bg-background hover:bg-muted/40"
                            }`}
                          >
                            <input
                              id={radioId}
                              name="simAuthMethod"
                              type="radio"
                              value={opt.id}
                              checked={isSelected}
                              onChange={() => setSimAuthMethod(opt.id)}
                              className="accent-primary cursor-pointer"
                            />
                            <Label
                              htmlFor={radioId}
                              className="text-xs font-medium cursor-pointer flex-1"
                            >
                              {opt.label}
                            </Label>
                          </div>
                        );
                      })}
                    </div>
                  </fieldset>

                  <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-border/70 bg-muted/20">
                    <div className="space-y-0.5">
                      <Label htmlFor="sim-has-totp" className="text-xs font-semibold cursor-pointer">
                        Actor Has TOTP 2FA Enrolled
                      </Label>
                      <p className="text-[11px] text-muted-foreground">
                        Toggle off to test 2FA enrollment challenges.
                      </p>
                    </div>
                    <Switch
                      id="sim-has-totp"
                      checked={simHasTotp}
                      onCheckedChange={setSimHasTotp}
                    />
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={evaluatePolicyMutation.isPending}
                    className="w-full gap-2 font-semibold"
                  >
                    {evaluatePolicyMutation.isPending ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Play className="size-4" />
                    )}
                    {evaluatePolicyMutation.isPending
                      ? "Evaluating Policy..."
                      : "Simulate Access Decision"}
                  </Button>

                  {/* Live Verdict Output Region */}
                  <div role="status" aria-live="polite" className="pt-1">
                    {simResult && (
                      <Alert
                        variant={
                          simResult.decision === "ALLOW"
                            ? "border-success"
                            : simResult.decision === "CHALLENGE_2FA"
                            ? "border-warning"
                            : "border-danger"
                        }
                        icon={
                          simResult.decision === "ALLOW" ? (
                            <CheckCircle2 className="size-5 text-emerald-600" />
                          ) : simResult.decision === "CHALLENGE_2FA" ? (
                            <ShieldAlert className="size-5 text-amber-600" />
                          ) : simResult.decision === "DENY_IP_RESTRICTED" ? (
                            <ShieldOff className="size-5 text-rose-600" />
                          ) : (
                            <Ban className="size-5 text-rose-600" />
                          )
                        }
                      >
                        <AlertTitle className="flex items-center gap-2 flex-wrap">
                          <span>Policy Verdict:</span>
                          <Badge
                            variant={
                              simResult.decision === "ALLOW"
                                ? "success"
                                : simResult.decision === "CHALLENGE_2FA"
                                ? "warning"
                                : "destructive"
                            }
                            className="font-mono text-[11px]"
                          >
                            {simResult.decision}
                          </Badge>
                        </AlertTitle>
                        <AlertDescription className="mt-1.5">
                          <ul className="list-disc pl-4 space-y-1 text-xs">
                            {(simResult.reasons.length > 0
                              ? simResult.reasons
                              : ["Evaluation completed."]).map((reason, idx) => (
                              <li key={idx}>{reason}</li>
                            ))}
                          </ul>
                        </AlertDescription>
                      </Alert>
                    )}
                  </div>
                </CardContent>
              </form>
            </Card>
          </div>
        </TabsContent>

        {/* ══════════════════════════════════════════════════════════════════
            TAB 4: TAMPER-EVIDENT HASH-CHAINED SECURITY AUDIT STREAM
        ══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="audit" className="space-y-4 mt-0">
          {/* Chain Integrity Verification Banner */}
          <div role="status" aria-live="polite">
            {effectiveIntegrity ? (
              effectiveIntegrity.valid ? (
                <Alert
                  variant="border-success"
                  icon={<ShieldCheck className="size-5 text-emerald-600" />}
                >
                  <AlertTitle className="flex items-center gap-2 flex-wrap">
                    <span>Chain Intact</span>
                    <Badge variant="success" className="font-mono text-[10px]">
                      SHA-256 VERIFIED
                    </Badge>
                    {lastVerifiedAt && (
                      <span className="text-[11px] font-normal text-muted-foreground">
                        Verified at {formatDateTime(lastVerifiedAt)}
                      </span>
                    )}
                  </AlertTitle>
                  <AlertDescription className="space-y-1 mt-1">
                    <p>
                      All <strong>{effectiveIntegrity.totalEvents}</strong> audit records satisfy sequential continuity (1..N) and cryptographic SHA-256 chaining from genesis.
                    </p>
                    <div className="flex items-center gap-2 flex-wrap pt-0.5">
                      <span className="text-[11px] text-muted-foreground">Head Digest:</span>
                      <code className="font-mono text-[11px] bg-muted/60 px-2 py-0.5 rounded border border-border/60 break-all">
                        {effectiveIntegrity.headHash}
                      </code>
                    </div>
                  </AlertDescription>
                </Alert>
              ) : (
                <Alert
                  variant="border-danger"
                  icon={<ShieldAlert className="size-5 text-rose-600" />}
                >
                  <AlertTitle className="flex items-center gap-2 flex-wrap">
                    <span>Tampering Detected</span>
                    <Badge variant="destructive" className="font-mono text-[10px]">
                      BROKEN AT SEQ #{effectiveIntegrity.brokenAtSeq ?? "?"}
                    </Badge>
                  </AlertTitle>
                  <AlertDescription className="space-y-1 mt-1">
                    <p className="font-medium">
                      {effectiveIntegrity.brokenReason ||
                        "Cryptographic audit chain continuity check failed."}
                    </p>
                    <p className="text-[11px]">
                      Inspected {effectiveIntegrity.totalEvents} total events. Head digest:{" "}
                      <code className="font-mono">{truncateHash(effectiveIntegrity.headHash, 16)}</code>
                    </p>
                  </AlertDescription>
                </Alert>
              )
            ) : (
              <Alert variant="border-primary" icon={<Link2 className="size-5 text-primary" />}>
                <AlertTitle>Tamper-Evident Security Ledger</AlertTitle>
                <AlertDescription>
                  Every SSO credential update, Zero-Trust policy edit, and API key rotation is linked with SHA-256 hashes. Click Verify Cryptographic Chain to run a full integrity walk.
                </AlertDescription>
              </Alert>
            )}
          </div>

          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-border/60 pb-4">
              <div className="space-y-1">
                <CardTitle
                  id="audit-stream-table-heading"
                  className="text-base font-semibold flex items-center gap-2"
                >
                  <Link2 className="size-4 text-primary" />
                  Hash-Chained Security Audit Stream
                </CardTitle>
                <CardDescription className="text-xs">
                  Each record cryptographically binds <code className="font-mono">prevHash</code>, sequence number, action, timestamp, and canonical metadata.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={verifyAuditMutation.isPending}
                  onClick={() => verifyAuditMutation.mutate()}
                  className="gap-1.5 font-semibold"
                >
                  {verifyAuditMutation.isPending ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="size-3.5" />
                  )}
                  {verifyAuditMutation.isPending
                    ? "Verifying Chain..."
                    : "Verify Cryptographic Chain"}
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-4 sm:p-6 space-y-4">
              {/* Filter & Display Controls */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <search className="relative flex-1 max-w-md">
                  <Label htmlFor="audit-stream-search" className="sr-only">
                    Search audit stream events
                  </Label>
                  <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    id="audit-stream-search"
                    type="search"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Filter by action, actor, resource, or hash prefix..."
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="pl-9 text-xs h-9"
                  />
                </search>

                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      setAuditSortOrder((prev) => (prev === "desc" ? "asc" : "desc"))
                    }
                    className="font-mono"
                  >
                    Order: {auditSortOrder === "desc" ? "Newest First" : "Genesis -> Head"}
                  </Button>
                  <Select
                    value={String(auditLimit)}
                    onValueChange={(val) => setAuditLimit(Number(val) || 100)}
                  >
                    <SelectTrigger
                      aria-label="Maximum audit events to display"
                      className="h-8 w-32 text-xs"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="50" className="text-xs">
                        Last 50
                      </SelectItem>
                      <SelectItem value="100" className="text-xs">
                        Last 100
                      </SelectItem>
                      <SelectItem value="250" className="text-xs">
                        Last 250
                      </SelectItem>
                      <SelectItem value="500" className="text-xs">
                        Last 500
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {auditLoading ? (
                <div className="py-14 text-center space-y-2">
                  <Loader2 className="size-7 animate-spin mx-auto text-primary" />
                  <p className="text-xs text-muted-foreground">
                    Reading hash-chained security audit ledger...
                  </p>
                </div>
              ) : displayedAuditEvents.length === 0 ? (
                <div className="py-12 px-4 text-center border border-dashed border-border/80 rounded-lg space-y-1.5">
                  <Link2 className="size-8 text-muted-foreground/40 mx-auto" />
                  <p className="text-sm font-semibold text-foreground">
                    {auditEvents.length === 0
                      ? "No Security Audit Events Recorded Yet"
                      : "No Audit Events Match Your Search"}
                  </p>
                  <p className="text-xs text-muted-foreground max-w-md mx-auto">
                    {auditEvents.length === 0
                      ? "Rotate an API key, save an SSO provider, or update your Zero-Trust policy to append the genesis SHA-256 linked audit record."
                      : "Adjust your search filter to inspect other audit entries."}
                  </p>
                </div>
              ) : (
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby="audit-stream-table-heading"
                  className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-border/80">
                        <th
                          scope="col"
                          className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap"
                        >
                          Seq #
                        </th>
                        <th
                          scope="col"
                          className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap"
                        >
                          Action
                        </th>
                        <th
                          scope="col"
                          className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap"
                        >
                          Actor
                        </th>
                        <th
                          scope="col"
                          className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap"
                        >
                          Resource
                        </th>
                        <th
                          scope="col"
                          className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap"
                        >
                          Hash Chain (prevHash -&gt; eventHash)
                        </th>
                        <th
                          scope="col"
                          className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap"
                        >
                          Timestamp
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {displayedAuditEvents.map((ev) => {
                        const isBrokenRow =
                          effectiveIntegrity?.valid === false &&
                          effectiveIntegrity.brokenAtSeq === ev.seq;

                        const actionVariant =
                          ev.action === "API_KEY_ROTATED"
                            ? "info"
                            : ev.action === "SSO_PROVIDER_UPDATED"
                            ? "purple"
                            : ev.action === "SECURITY_POLICY_UPDATED"
                            ? "warning"
                            : "soft";

                        return (
                          <tr
                            key={ev.id}
                            className={`hover:bg-muted/40 transition-colors ${
                              isBrokenRow ? "bg-rose-500/10" : ""
                            }`}
                          >
                            <th
                              scope="row"
                              className="p-3 font-mono font-bold text-foreground whitespace-nowrap tabular-nums"
                            >
                              #{ev.seq}
                            </th>
                            <td className="p-3 whitespace-nowrap">
                              <Badge variant={actionVariant} className="font-mono text-[10px]">
                                {ev.action}
                              </Badge>
                            </td>
                            <td className="p-3 whitespace-nowrap">
                              <div className="space-y-0.5">
                                <div className="font-medium text-foreground">
                                  {ev.actorEmail || ev.actorId}
                                </div>
                                {ev.ipAddress && (
                                  <div className="font-mono text-[10px] text-muted-foreground">
                                    IP: {ev.ipAddress}
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="p-3 whitespace-nowrap">
                              <div className="space-y-0.5">
                                <div className="font-medium text-foreground">{ev.resourceType}</div>
                                {ev.resourceId && (
                                  <code className="font-mono text-[10px] text-muted-foreground">
                                    {ev.resourceId}
                                  </code>
                                )}
                              </div>
                            </td>
                            <td className="p-3 whitespace-nowrap">
                              <div className="flex items-center gap-1.5 font-mono text-[11px]">
                                <span
                                  title={ev.prevHash}
                                  className="px-1.5 py-0.5 rounded bg-muted/60 border border-border/60 text-muted-foreground"
                                >
                                  {truncateHash(ev.prevHash, 10)}
                                </span>
                                <ArrowRight
                                  className="size-3 text-muted-foreground shrink-0"
                                  aria-hidden="true"
                                />
                                <span
                                  title={ev.eventHash}
                                  className={`px-1.5 py-0.5 rounded border ${
                                    isBrokenRow
                                      ? "bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300"
                                      : "bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400"
                                  }`}
                                >
                                  {truncateHash(ev.eventHash, 10)}
                                </span>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="size-6"
                                  aria-label={`Copy full event hash for sequence ${ev.seq}`}
                                  onClick={() =>
                                    handleCopyText(ev.eventHash, `hash-${ev.id}`, `Seq #${ev.seq} event hash`)
                                  }
                                >
                                  {copiedId === `hash-${ev.id}` ? (
                                    <Check className="size-3 text-emerald-600" />
                                  ) : (
                                    <Copy className="size-3" />
                                  )}
                                </Button>
                              </div>
                            </td>
                            <td className="p-3 whitespace-nowrap text-[11px] text-muted-foreground tabular-nums">
                              {formatDateTime(ev.timestamp)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ══════════════════════════════════════════════════════════════════
            TAB 5: OPENAPI 3.0 SPECIFICATION & DEVELOPER DOCS
        ══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="docs" className="space-y-4 mt-0">
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="border-b border-border/60 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <CardTitle className="text-base font-semibold flex items-center gap-2 flex-wrap">
                  <Terminal className="size-5 text-primary" />
                  <span>{openApiSpec?.info?.title || "OpenAPI 3.0 Specification Reference"}</span>
                  <Badge variant="soft" className="font-mono text-[10px]">
                    OpenAPI {openApiSpec?.openapi || "3.0.3"}
                  </Badge>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    v{openApiSpec?.info?.version || "1.0.0"}
                  </Badge>
                </CardTitle>
                <CardDescription className="text-xs">
                  {openApiSpec?.info?.description ||
                    "Direct REST integration endpoints authenticated via Authorization: Bearer mhr_live_... or X-API-Key."}
                </CardDescription>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!openApiSpec}
                  onClick={() =>
                    openApiSpec &&
                    handleCopyText(
                      JSON.stringify(openApiSpec, null, 2),
                      "openapi-json",
                      "OpenAPI 3.0 JSON",
                    )
                  }
                  className="gap-1.5"
                >
                  {copiedId === "openapi-json" ? (
                    <Check className="size-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                  Copy Spec JSON
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="soft"
                  disabled={!openApiSpec}
                  onClick={handleDownloadOpenApi}
                  className="gap-1.5"
                >
                  <Download className="size-3.5" />
                  Download JSON
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-4 sm:p-6 space-y-6">
              {/* Quick Start Copyable cURL Examples */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-border/80 bg-muted/25 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-xs uppercase tracking-wider text-foreground">
                      Quick Start cURL Example
                    </span>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => handleCopyText(quickStartCurl, "curl-quickstart", "cURL snippet")}
                      className="gap-1"
                    >
                      {copiedId === "curl-quickstart" ? (
                        <Check className="size-3 text-emerald-600" />
                      ) : (
                        <Copy className="size-3" />
                      )}
                      Copy
                    </Button>
                  </div>
                  <pre className="p-3 bg-slate-950 text-emerald-400 rounded-lg text-xs font-mono overflow-x-auto">
                    {quickStartCurl}
                  </pre>
                </div>

                <div className="p-4 rounded-xl border border-border/80 bg-muted/25 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-xs uppercase tracking-wider text-foreground">
                      Verify Key &amp; Scope Endpoint
                    </span>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => handleCopyText(verifyKeyCurl, "curl-verify", "Verify cURL snippet")}
                      className="gap-1"
                    >
                      {copiedId === "curl-verify" ? (
                        <Check className="size-3 text-emerald-600" />
                      ) : (
                        <Copy className="size-3" />
                      )}
                      Copy
                    </Button>
                  </div>
                  <pre className="p-3 bg-slate-950 text-sky-300 rounded-lg text-xs font-mono overflow-x-auto">
                    {verifyKeyCurl}
                  </pre>
                </div>
              </div>

              {/* Core Workspace Endpoints Table */}
              <div className="space-y-2.5">
                <h3
                  id="openapi-endpoints-heading"
                  className="text-sm font-semibold text-foreground flex items-center gap-2"
                >
                  <Server className="size-4 text-primary" />
                  Core Workspace Endpoints
                </h3>
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby="openapi-endpoints-heading"
                  className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-border/80">
                        <th
                          scope="col"
                          className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold"
                        >
                          Method
                        </th>
                        <th
                          scope="col"
                          className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold"
                        >
                          Endpoint Path
                        </th>
                        <th
                          scope="col"
                          className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold"
                        >
                          Required Scope
                        </th>
                        <th
                          scope="col"
                          className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold"
                        >
                          Description
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {openApiEndpoints.map((ep, idx) => (
                        <tr key={`${ep.method}-${ep.path}-${idx}`} className="hover:bg-muted/40 transition-colors">
                          <td className="p-3 whitespace-nowrap">
                            <Badge
                              variant={ep.method === "POST" ? "success" : "soft"}
                              className="font-mono text-[10px]"
                            >
                              {ep.method}
                            </Badge>
                          </td>
                          <th scope="row" className="p-3 font-mono font-semibold text-foreground whitespace-nowrap">
                            {ep.path}
                          </th>
                          <td className="p-3 whitespace-nowrap">
                            <Badge variant="outline" className="font-mono text-[10px]">
                              {ep.scope}
                            </Badge>
                          </td>
                          <td className="p-3 text-muted-foreground">{ep.desc}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Live OpenAPI 3.0 Raw JSON Document */}
              <div className="space-y-2">
                <h3
                  id="openapi-raw-spec-heading"
                  className="text-sm font-semibold text-foreground"
                >
                  Live OpenAPI 3.0 Schema Document (<code>GET /public-api/specs/openapi.json</code>)
                </h3>
                {docsLoading ? (
                  <div className="p-8 text-center border border-border/80 rounded-lg">
                    <Loader2 className="size-6 animate-spin mx-auto text-primary" />
                    <p className="text-xs text-muted-foreground mt-2">Fetching OpenAPI 3.0 specification...</p>
                  </div>
                ) : openApiSpec ? (
                  <div
                    tabIndex={0}
                    role="region"
                    aria-labelledby="openapi-raw-spec-heading"
                    className="max-h-96 overflow-auto rounded-lg border border-border/80 bg-slate-950 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <pre className="text-xs font-mono text-slate-200 whitespace-pre">
                      {JSON.stringify(openApiSpec, null, 2)}
                    </pre>
                  </div>
                ) : (
                  <Alert variant="ghost-warning" icon={<AlertTriangle className="size-4 text-amber-600" />}>
                    <AlertDescription>
                      Live OpenAPI specification could not be loaded from <code>/public-api/specs/openapi.json</code>. Core endpoint documentation above remains available.
                    </AlertDescription>
                  </Alert>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ══════════════════════════════════════════════════════════════════
          MODAL 1: CREATE SCOPED API KEY
      ══════════════════════════════════════════════════════════════════ */}
      <Dialog
        open={showCreateModal}
        onOpenChange={(open) => {
          setShowCreateModal(open);
          if (!open) setCreateKeyFormError(null);
        }}
      >
        <DialogContent className="sm:max-w-md overscroll-contain">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!keyName.trim()) {
                setCreateKeyFormError("Enter a descriptive key name before generating.");
                return;
              }
              if (selectedScopes.length === 0) {
                setCreateKeyFormError("Select at least one permission scope.");
                return;
              }
              setCreateKeyFormError(null);
              createKeyMutation.mutate();
            }}
          >
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base font-bold">
                <Key className="size-4 text-primary" />
                Generate New Scoped API Key
              </DialogTitle>
              <DialogDescription className="text-xs">
                Keys are generated with 256-bit cryptographically secure entropy and stored only as SHA-256 digests.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              {createKeyFormError && (
                <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4 text-rose-600" />}>
                  <AlertDescription>{createKeyFormError}</AlertDescription>
                </Alert>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="create-key-name" className="text-xs font-semibold">
                  Key Name / Integration Label
                </Label>
                <Input
                  id="create-key-name"
                  name="keyName"
                  placeholder="Zapier Sync or Payroll ERP Bridge"
                  value={keyName}
                  onChange={(e) => {
                    setKeyName(e.target.value);
                    if (createKeyFormError) setCreateKeyFormError(null);
                  }}
                  aria-invalid={createKeyFormError && !keyName.trim() ? "true" : undefined}
                  className="text-xs h-9"
                  required
                  autoFocus
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="create-key-rate-limit" className="text-xs font-semibold">
                  Rate Limit (Requests / minute)
                </Label>
                <Input
                  id="create-key-rate-limit"
                  name="rateLimit"
                  type="number"
                  min={10}
                  max={1000}
                  value={rateLimit}
                  onChange={(e) => setRateLimit(Number.parseInt(e.target.value, 10) || 100)}
                  className="text-xs h-9 font-mono"
                />
              </div>

              <fieldset className="space-y-2">
                <legend className="text-xs font-semibold text-foreground">Permission Scopes</legend>
                <div className="space-y-1.5 border border-border/80 rounded-xl p-2.5 max-h-52 overflow-y-auto">
                  {AVAILABLE_SCOPES.map((sc) => {
                    const checked = selectedScopes.includes(sc.id);
                    const scId = `scope-checkbox-${sc.id}`;
                    return (
                      <div
                        key={sc.id}
                        className="flex items-start gap-2.5 p-2 rounded-lg hover:bg-muted/40 transition-colors"
                      >
                        <input
                          id={scId}
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCreateScope(sc.id)}
                          className="mt-0.5 size-4 accent-primary rounded cursor-pointer"
                        />
                        <Label htmlFor={scId} className="cursor-pointer flex-1 space-y-0.5">
                          <span className="block font-semibold text-foreground font-mono text-[11px]">
                            {sc.label} ({sc.id})
                          </span>
                          <span className="block text-[10px] font-normal text-muted-foreground">
                            {sc.desc}
                          </span>
                        </Label>
                      </div>
                    );
                  })}
                </div>
              </fieldset>
            </div>

            <DialogFooter className="gap-2 pt-3 border-t border-border/60">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowCreateModal(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                disabled={createKeyMutation.isPending}
                className="font-semibold gap-1.5"
              >
                {createKeyMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                {createKeyMutation.isPending ? "Generating..." : "Generate Key"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ══════════════════════════════════════════════════════════════════
          MODAL 2: ONE-TIME RAW SECRET DISPLAY (CREATE & ROTATE)
      ══════════════════════════════════════════════════════════════════ */}
      <Dialog open={!!rawKeyModal} onOpenChange={(open) => !open && closeRawKeyModal()}>
        <DialogContent className="sm:max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="size-5" />
              {rawKeyModal?.mode === "rotated"
                ? "API Key Rotated Successfully"
                : "API Key Created Successfully"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Copy this credential immediately. For Zero-Trust compliance, this raw secret is hashed at rest and will{" "}
              <strong>never be displayed again</strong> once you dismiss this dialog.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <Alert
              variant="ghost-warning"
              icon={<AlertTriangle className="size-4 text-amber-600" />}
            >
              <AlertDescription>
                {rawKeyModal?.mode === "rotated" ? (
                  <>
                    Previous key{" "}
                    <code className="font-mono font-semibold">
                      {rawKeyModal.rotatedFromKeyId || "record"}
                    </code>{" "}
                    was revoked and <strong>API_KEY_ROTATED</strong> was appended to the hash-chained audit stream. Update your integrations with the replacement key below.
                  </>
                ) : (
                  <>
                    Anyone possessing this secret for <strong>{rawKeyModal?.keyName}</strong> can query workspace endpoints matching its scopes. Store it in a vault or environment secret.
                  </>
                )}
              </AlertDescription>
            </Alert>

            <div className="space-y-1.5">
              <Label htmlFor="one-time-raw-api-key" className="text-xs font-semibold">
                One-Time Raw API Secret ({rawKeyModal?.keyName})
              </Label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Input
                    id="one-time-raw-api-key"
                    readOnly
                    type={showRawKey ? "text" : "password"}
                    value={rawKeyModal?.rawKey || ""}
                    className="font-mono text-xs font-bold bg-muted/40 pr-10 select-all"
                  />
                  <button
                    type="button"
                    aria-pressed={showRawKey}
                    aria-label={showRawKey ? "Hide raw API key" : "Show raw API key"}
                    aria-describedby="raw-key-reveal-warning"
                    onClick={() => setShowRawKey((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showRawKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                  <span id="raw-key-reveal-warning" className="sr-only">
                    Revealing displays your one-time secret API key in plain text on screen.
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="shrink-0 font-semibold gap-1.5 text-xs"
                  onClick={() =>
                    rawKeyModal?.rawKey &&
                    handleCopyText(rawKeyModal.rawKey, "modal-raw-key", "Raw API key")
                  }
                >
                  {copiedId === "modal-raw-key" ? (
                    <Check className="size-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                  Copy Key
                </Button>
              </div>
            </div>
          </div>

          <DialogFooter className="pt-3 border-t border-border/60">
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={closeRawKeyModal}
              className="font-semibold"
            >
              I Have Stored the Key Securely
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ══════════════════════════════════════════════════════════════════
          MODAL 3: DESTRUCTIVE REVOKE API KEY CONFIRMATION (autoFocus Cancel)
      ══════════════════════════════════════════════════════════════════ */}
      <Dialog open={!!revokeTarget} onOpenChange={(open) => !open && setRevokeTarget(null)}>
        <DialogContent variant="modal" className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-amber-700 dark:text-amber-400">
              <Ban className="size-5" />
              Revoke API Key?
            </DialogTitle>
            <DialogDescription className="text-xs">
              Revoking <strong>{revokeTarget?.name}</strong> immediately invalidates all incoming requests authenticated with this credential. Its audit record will be preserved.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="gap-2 pt-3 border-t border-border/60">
            <Button
              type="button"
              size="sm"
              variant="outline"
              autoFocus
              onClick={() => setRevokeTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              variant="warning"
              disabled={revokeKeyMutation.isPending}
              onClick={() => revokeTarget && revokeKeyMutation.mutate(revokeTarget.id)}
              className="gap-1.5 font-semibold"
            >
              {revokeKeyMutation.isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Ban className="size-3.5" />
              )}
              {revokeKeyMutation.isPending ? "Revoking..." : "Revoke API Key"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ══════════════════════════════════════════════════════════════════
          MODAL 4: DESTRUCTIVE DELETE API KEY CONFIRMATION (autoFocus Cancel)
      ══════════════════════════════════════════════════════════════════ */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent variant="modal" className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-rose-600 dark:text-rose-400">
              <Trash2 className="size-5" />
              Permanently Delete API Key?
            </DialogTitle>
            <DialogDescription className="text-xs">
              Deleting <strong>{deleteTarget?.name}</strong> permanently removes this API key record from your workspace and cannot be undone. Any active clients using it will immediately receive HTTP 401.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="gap-2 pt-3 border-t border-border/60">
            <Button
              type="button"
              size="sm"
              variant="outline"
              autoFocus
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={deleteKeyMutation.isPending}
              onClick={() => deleteTarget && deleteKeyMutation.mutate(deleteTarget.id)}
              className="gap-1.5 font-semibold"
            >
              {deleteKeyMutation.isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Trash2 className="size-3.5" />
              )}
              {deleteKeyMutation.isPending ? "Deleting..." : "Delete Permanently"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ══════════════════════════════════════════════════════════════════
          MODAL 5: CONFIGURE SSO PROVIDER (VAULT ENCRYPTED + SSRF GUARDED)
      ══════════════════════════════════════════════════════════════════ */}
      <Dialog open={!!editingProvider} onOpenChange={(open) => !open && closeSsoEditor()}>
        <DialogContent className="sm:max-w-xl overscroll-contain">
          {editingProvider && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveSsoMutation.mutate();
              }}
            >
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-base font-bold flex-wrap">
                  <Settings2 className="size-4 text-primary" />
                  <span>Configure {editingProvider.name}</span>
                  <Badge
                    variant={editingProvider.protocol === "oidc" ? "info" : "purple"}
                    className="text-[10px] uppercase"
                  >
                    {editingProvider.protocol === "oidc" ? "OIDC" : "OAuth 2.0"}
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Credentials are encrypted with AES-256-GCM bound to tenant and provider AAD. Secret values are never returned in plaintext after saving.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-4 text-xs">
                {/* Enable Switch */}
                <div className="flex items-center justify-between gap-4 p-3 rounded-lg border border-border/70 bg-muted/20">
                  <div className="space-y-0.5">
                    <Label htmlFor="sso-provider-enabled" className="text-xs font-semibold cursor-pointer">
                      Enable {editingProvider.name} Sign-In
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      Allow tenant users to initiate PKCE S256 login flows with this provider.
                    </p>
                  </div>
                  <Switch
                    id="sso-provider-enabled"
                    checked={ssoEnabled}
                    onCheckedChange={setSsoEnabled}
                  />
                </div>

                {/* Client ID */}
                <div className="space-y-1.5">
                  <Label htmlFor="sso-client-id" className="text-xs font-semibold">
                    OAuth Client ID <span aria-hidden="true" className="text-rose-600">*</span>
                  </Label>
                  <Input
                    id="sso-client-id"
                    name="clientId"
                    value={ssoClientId}
                    onChange={(e) => setSsoClientId(e.target.value)}
                    placeholder={`Enter ${editingProvider.name} OAuth Client ID`}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="font-mono text-xs h-9"
                    required
                  />
                </div>

                {/* Client Secret with Accessible Reveal Toggle */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <Label htmlFor="sso-client-secret" className="text-xs font-semibold">
                      Vault Client Secret (AES-256-GCM)
                      {!editingProvider.hasClientSecret && (
                        <span aria-hidden="true" className="text-rose-600"> *</span>
                      )}
                    </Label>
                    {editingProvider.hasClientSecret && (
                      <Badge variant="success" className="font-mono text-[10px] gap-1">
                        <Lock className="size-2.5" />
                        Stored: {editingProvider.maskedClientSecret || "****...vault"}
                      </Badge>
                    )}
                  </div>
                  <div className="relative">
                    <Input
                      id="sso-client-secret"
                      name="clientSecret"
                      type={showSsoSecret ? "text" : "password"}
                      value={ssoClientSecret}
                      onChange={(e) => setSsoClientSecret(e.target.value)}
                      placeholder={
                        editingProvider.hasClientSecret
                          ? "Leave blank to keep existing Vault secret, or enter new secret"
                          : "Enter OAuth Client Secret"
                      }
                      autoComplete="new-password"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      aria-describedby="sso-secret-helper"
                      className="font-mono text-xs h-9 pr-10"
                      required={!editingProvider.hasClientSecret}
                    />
                    <button
                      type="button"
                      aria-pressed={showSsoSecret}
                      aria-label={showSsoSecret ? "Hide client secret" : "Show client secret"}
                      aria-describedby="sso-secret-toggle-note"
                      onClick={() => setShowSsoSecret((prev) => !prev)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {showSsoSecret ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                    <span id="sso-secret-toggle-note" className="sr-only">
                      Warning: toggling visibility displays the OAuth client secret in plain text on screen.
                    </span>
                  </div>
                  <p id="sso-secret-helper" className="text-[11px] text-muted-foreground">
                    {editingProvider.hasClientSecret
                      ? "Leave blank to preserve the encrypted Vault secret currently stored on the server."
                      : "Encrypted immediately on save via CredentialVaultService."}
                  </p>
                </div>

                {/* SSRF-Safe OIDC / Custom Endpoints Section */}
                {(editingProvider.providerKey === "custom_oidc" ||
                  editingProvider.protocol === "oidc") && (
                  <div className="space-y-3 p-3.5 rounded-xl border border-border/80 bg-muted/20">
                    <Alert
                      variant="ghost-info"
                      icon={<Shield className="size-4 text-sky-600" />}
                    >
                      <AlertDescription>
                        <strong>SSRF-Safe OIDC Validation:</strong> Issuer, Authorize, and Token URLs must resolve to public{" "}
                        <code className="font-mono">https://</code> hosts. Loopback, RFC-1918 private networks, and cloud metadata endpoints are blocked.
                      </AlertDescription>
                    </Alert>

                    <div className="space-y-1.5">
                      <Label htmlFor="sso-issuer-url" className="text-xs font-semibold">
                        OIDC Issuer URL
                        {editingProvider.providerKey === "custom_oidc" && (
                          <span aria-hidden="true" className="text-rose-600"> *</span>
                        )}
                      </Label>
                      <Input
                        id="sso-issuer-url"
                        name="issuerUrl"
                        type="url"
                        value={ssoIssuerUrl}
                        onChange={(e) => setSsoIssuerUrl(e.target.value)}
                        placeholder="https://idp.company.com/oauth2/default"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        className="font-mono text-xs h-9"
                        required={
                          editingProvider.providerKey === "custom_oidc" &&
                          (!ssoAuthorizeUrl.trim() || !ssoTokenUrl.trim())
                        }
                      />
                    </div>

                    {editingProvider.providerKey === "custom_oidc" && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label htmlFor="sso-authorize-url" className="text-xs font-semibold">
                            Authorize Endpoint URL
                          </Label>
                          <Input
                            id="sso-authorize-url"
                            name="authorizeUrl"
                            type="url"
                            value={ssoAuthorizeUrl}
                            onChange={(e) => setSsoAuthorizeUrl(e.target.value)}
                            placeholder="https://idp.company.com/oauth2/authorize"
                            autoCorrect="off"
                            autoCapitalize="none"
                            spellCheck={false}
                            className="font-mono text-xs h-9"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="sso-token-url" className="text-xs font-semibold">
                            Token Endpoint URL
                          </Label>
                          <Input
                            id="sso-token-url"
                            name="tokenUrl"
                            type="url"
                            value={ssoTokenUrl}
                            onChange={(e) => setSsoTokenUrl(e.target.value)}
                            placeholder="https://idp.company.com/oauth2/token"
                            autoCorrect="off"
                            autoCapitalize="none"
                            spellCheck={false}
                            className="font-mono text-xs h-9"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Allowed Email Domains */}
                <div className="space-y-1.5">
                  <Label htmlFor="sso-allowed-domains" className="text-xs font-semibold">
                    Allowed Email Domains (Optional)
                  </Label>
                  <Input
                    id="sso-allowed-domains"
                    name="allowedDomains"
                    value={ssoAllowedDomains}
                    onChange={(e) => setSsoAllowedDomains(e.target.value)}
                    placeholder="acme.com, engineering.acme.com"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="font-mono text-xs h-9"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Comma-separated email domains permitted to authenticate via this IdP. Leave empty for any verified email domain.
                  </p>
                </div>

                {/* Auto-Provision Role */}
                <div className="space-y-1.5">
                  <Label htmlFor="sso-auto-provision-role" className="text-xs font-semibold">
                    JIT Auto-Provision Role
                  </Label>
                  <Select value={ssoAutoProvisionRole} onValueChange={setSsoAutoProvisionRole}>
                    <SelectTrigger id="sso-auto-provision-role" className="h-9 text-xs">
                      <SelectValue placeholder="Select auto-provision role" />
                    </SelectTrigger>
                    <SelectContent>
                      {AUTO_PROVISION_ROLES.map((roleOpt) => (
                        <SelectItem key={roleOpt.value} value={roleOpt.value} className="text-xs">
                          {roleOpt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <DialogFooter className="gap-2 pt-3 border-t border-border/60">
                <Button type="button" size="sm" variant="outline" onClick={closeSsoEditor}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  disabled={!ssoClientId.trim() || saveSsoMutation.isPending}
                  className="gap-1.5 font-semibold"
                >
                  {saveSsoMutation.isPending ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="size-3.5" />
                  )}
                  {saveSsoMutation.isPending ? "Encrypting & Saving..." : "Save SSO Configuration"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* ══════════════════════════════════════════════════════════════════
          MODAL 6: PKCE S256 AUTHORIZATION PREVIEW
      ══════════════════════════════════════════════════════════════════ */}
      <Dialog open={!!pkceProvider} onOpenChange={(open) => !open && closePkcePreview()}>
        <DialogContent className="sm:max-w-2xl overscroll-contain">
          {pkceProvider && (
            <div className="space-y-4">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-base font-bold flex-wrap">
                  <KeyRound className="size-4 text-primary" />
                  <span>PKCE S256 Preview — {pkceProvider.name}</span>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    RFC-7636 S256
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Generate a live cryptographically signed OAuth/OIDC authorization URL with 256-bit PKCE challenge and HMAC-SHA256 anti-CSRF state.
                </DialogDescription>
              </DialogHeader>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  pkcePreviewMutation.mutate();
                }}
                className="space-y-3 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="pkce-redirect-uri" className="text-xs font-semibold">
                      Callback Redirect URI (Public HTTPS)
                    </Label>
                    <Input
                      id="pkce-redirect-uri"
                      type="url"
                      value={pkceRedirectUri}
                      onChange={(e) => setPkceRedirectUri(e.target.value)}
                      placeholder="https://masterhrms.com/auth/sso/google/callback"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      className="font-mono text-xs h-9"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="pkce-return-path" className="text-xs font-semibold">
                      Post-Login Return Path
                    </Label>
                    <Input
                      id="pkce-return-path"
                      type="text"
                      value={pkceReturnPath}
                      onChange={(e) => setPkceReturnPath(e.target.value)}
                      placeholder="/dashboard"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      className="font-mono text-xs h-9"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="pkce-ttl" className="text-xs font-semibold">
                      State TTL (Seconds, 30–3600)
                    </Label>
                    <Input
                      id="pkce-ttl"
                      type="number"
                      min={30}
                      max={3600}
                      value={pkceTtlSeconds}
                      onChange={(e) =>
                        setPkceTtlSeconds(Number.parseInt(e.target.value, 10) || 600)
                      }
                      className="font-mono text-xs h-9"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="pkce-scopes" className="text-xs font-semibold">
                      Requested OAuth Scopes (Space-separated)
                    </Label>
                    <Input
                      id="pkce-scopes"
                      type="text"
                      value={pkceScopesInput}
                      onChange={(e) => setPkceScopesInput(e.target.value)}
                      placeholder={(pkceProvider.defaultScopes || []).join(" ")}
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      className="font-mono text-xs h-9"
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  disabled={pkcePreviewMutation.isPending || !pkceRedirectUri.trim()}
                  className="gap-1.5 font-semibold"
                >
                  {pkcePreviewMutation.isPending ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="size-3.5" />
                  )}
                  {pkcePreviewMutation.isPending
                    ? "Generating PKCE Request..."
                    : "Generate PKCE S256 Preview"}
                </Button>
              </form>

              {pkceResult && (
                <div
                  role="status"
                  aria-live="polite"
                  className="space-y-3 pt-3 border-t border-border/60 text-xs"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="success" className="gap-1 font-mono text-[10px]">
                      <CheckCircle2 className="size-3" />
                      {pkceResult.codeChallengeMethod} READY
                    </Badge>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      Protocol: {pkceResult.protocol.toUpperCase()}
                    </Badge>
                    <span className="text-[11px] text-muted-foreground">
                      Expires: {formatDateTime(pkceResult.expiresAt)}
                    </span>
                  </div>

                  {/* Authorization URL */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="pkce-auth-url" className="text-xs font-semibold">
                        Generated Authorization URL
                      </Label>
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        onClick={() =>
                          handleCopyText(
                            pkceResult.authorizationUrl,
                            "pkce-auth-url",
                            "Authorization URL",
                          )
                        }
                        className="gap-1"
                      >
                        {copiedId === "pkce-auth-url" ? (
                          <Check className="size-3 text-emerald-600" />
                        ) : (
                          <Copy className="size-3" />
                        )}
                        Copy URL
                      </Button>
                    </div>
                    <pre
                      id="pkce-auth-url"
                      className="p-2.5 rounded-lg border border-border/80 bg-muted/40 font-mono text-[11px] break-all whitespace-pre-wrap max-h-28 overflow-y-auto"
                    >
                      {pkceResult.authorizationUrl}
                    </pre>
                  </div>

                  {/* PKCE Code Verifier (Masked + Reveal Toggle) & Challenge */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="pkce-code-verifier" className="text-xs font-semibold">
                        PKCE Code Verifier (Secret)
                      </Label>
                      <div className="relative">
                        <Input
                          id="pkce-code-verifier"
                          readOnly
                          type={showPkceVerifier ? "text" : "password"}
                          value={pkceResult.codeVerifier}
                          className="font-mono text-[11px] h-8 pr-9 bg-muted/40"
                        />
                        <button
                          type="button"
                          aria-pressed={showPkceVerifier}
                          aria-label={
                            showPkceVerifier ? "Hide PKCE code verifier" : "Show PKCE code verifier"
                          }
                          onClick={() => setShowPkceVerifier((prev) => !prev)}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                        >
                          {showPkceVerifier ? (
                            <EyeOff className="size-3.5" />
                          ) : (
                            <Eye className="size-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="pkce-code-challenge" className="text-xs font-semibold">
                        PKCE Code Challenge (S256)
                      </Label>
                      <Input
                        id="pkce-code-challenge"
                        readOnly
                        value={pkceResult.codeChallenge}
                        className="font-mono text-[11px] h-8 bg-muted/40"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="pkce-signed-state" className="text-xs font-semibold">
                        Signed Anti-CSRF State (HMAC-SHA256)
                      </Label>
                      <Input
                        id="pkce-signed-state"
                        readOnly
                        value={pkceResult.state}
                        className="font-mono text-[11px] h-8 bg-muted/40"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="pkce-nonce" className="text-xs font-semibold">
                        OIDC Nonce
                      </Label>
                      <Input
                        id="pkce-nonce"
                        readOnly
                        value={pkceResult.nonce}
                        className="font-mono text-[11px] h-8 bg-muted/40"
                      />
                    </div>
                  </div>
                </div>
              )}

              <DialogFooter className="pt-2 border-t border-border/60">
                <Button type="button" size="sm" variant="outline" onClick={closePkcePreview}>
                  Close Preview
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default PublicApiPage;
