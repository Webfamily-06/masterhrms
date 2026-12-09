'use client';

import { useState, useMemo, useEffect, type FormEvent } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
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
  Blocks,
  Layers,
  Building2,
  PackageCheck,
  Database,
  Search,
  RefreshCw,
  Plus,
  Trash2,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Eye,
  EyeOff,
  Copy,
  Check,
  QrCode,
  Globe,
  GitBranch,
  Play,
  Wrench,
  Factory,
  Store,
  CalendarCheck,
  Users,
  Camera,
  Briefcase,
  UserCheck,
  Landmark,
  Receipt,
  Calculator,
  Sparkles,
  Loader2,
  SlidersHorizontal,
  Download,
  ExternalLink,
  Send,
  KeyRound,
  History,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/system-states/empty-state";

// ─── Domain Types Matching server/src/services/verticals/vertical-pack-engine.service.ts ──

const VERTICAL_PACK_FIELD_TYPES = [
  "string",
  "number",
  "decimal",
  "boolean",
  "date",
  "email",
  "enum",
  "employee_ref",
] as const;

type VerticalPackFieldType = (typeof VERTICAL_PACK_FIELD_TYPES)[number];

const COMPOSABLE_ARCHETYPES = [
  "manufacturing_agri",
  "retail_rental",
  "booking_events_rec",
  "automotive_maintenance",
  "community_civic",
  "media_creative",
  "specialized_b2b",
] as const;

type VerticalPackArchetype = "tier1_dedicated" | (typeof COMPOSABLE_ARCHETYPES)[number];
type ComposableArchetype = (typeof COMPOSABLE_ARCHETYPES)[number];
type VerticalPackDeliveryMode = "tier1_dedicated" | "composable_pack";

interface VerticalPackFieldDef {
  key: string;
  label: string;
  type: VerticalPackFieldType;
  required?: boolean;
  sensitive?: boolean;
  enumOptions?: string[];
  defaultValue?: string | number | boolean;
  placeholder?: string;
  publicBookingVisible?: boolean;
}

interface VerticalPackStateMachine {
  states: string[];
  initialState: string;
  terminalStates?: string[];
  transitions: Record<string, string[]>;
}

interface VerticalPackEntitySchema {
  key: string;
  label: string;
  pluralLabel: string;
  codePrefix?: string;
  priceField?: string;
  quantityField?: string;
  fields: VerticalPackFieldDef[];
  stateMachine: VerticalPackStateMachine;
}

interface VerticalPackStorefrontItem {
  id: string;
  name: string;
  description: string;
  price: string;
  unit: string;
}

interface VerticalPackStorefrontTemplate {
  enabled: boolean;
  title: string;
  tagline: string;
  primaryEntityKey: string;
  ctaLabel: string;
  currency: string;
  catalogItems: VerticalPackStorefrontItem[];
}

interface VerticalPackBindings {
  hrmsEmployeeField: string;
  accountingRevenueAccount: string;
  accountingExpenseAccount: string;
  autoInvoiceOnStates: string[];
}

interface VerticalPackBlueprintSummary {
  slug: string;
  name: string;
  headline: string;
  archetype: VerticalPackArchetype;
  archetypeLabel: string;
  deliveryMode: VerticalPackDeliveryMode;
  dedicatedRoute?: string;
  icon: string;
  tags: string[];
  entityCount: number;
  entities: Array<{
    key: string;
    label: string;
    fieldCount: number;
    stateCount: number;
    hasSensitiveFields: boolean;
  }>;
  storefrontEnabled: boolean;
  bindings: VerticalPackBindings;
}

interface CatalogBlueprintsResult {
  packs: VerticalPackBlueprintSummary[];
  filteredTotal: number;
  total: number;
  tier1Count: number;
  composableCount: number;
  archetypeCounts: Record<VerticalPackArchetype, number>;
  archetypeMeta?: Record<
    VerticalPackArchetype,
    { label: string; description: string; icon: string }
  >;
}

interface InstalledVerticalPackWithStats {
  slug: string;
  name: string;
  headline: string;
  archetype: VerticalPackArchetype;
  deliveryMode: VerticalPackDeliveryMode;
  dedicatedRoute?: string;
  icon: string;
  tags: string[];
  entities: VerticalPackEntitySchema[];
  storefront: VerticalPackStorefrontTemplate;
  bindings: VerticalPackBindings;
  tenantId: string;
  source: "blueprint" | "custom";
  version: number;
  installedAt: string;
  installedBy: string;
  qrBookingUrl: string | null;
  recordCounts: Record<string, number>;
  totalRecords: number;
}

interface PackRecordStateHistoryEntry {
  fromState: string | null;
  toState: string;
  note: string;
  actorId: string;
  timestamp: string;
}

interface PackHrmsBindingSummary {
  employeeField: string;
  employeeRef: string | null;
  linked: boolean;
}

interface PackAccountingBindingSummary {
  revenueAccount: string;
  expenseAccount: string;
  autoInvoiceOnStates: string[];
  currency: string;
  computedTotal: string | null;
  invoiceEligible: boolean;
}

interface AccountingPostingPreview {
  referenceCode: string;
  packSlug: string;
  entityKey: string;
  triggerState: string;
  currency: string;
  amount: string;
  debitAccount: string;
  creditAccount: string;
  expenseAccount: string;
  generatedAt: string;
  memo: string;
}

interface SafePackRecord {
  id: string;
  code: string;
  tenantId: string;
  packSlug: string;
  entityKey: string;
  currentState: string;
  data: Record<string, string | number | boolean>;
  maskedSensitiveFields: Record<string, string>;
  sensitiveFieldKeys: string[];
  hasSensitiveFields: boolean;
  computedTotal: string | null;
  hrmsBinding: PackHrmsBindingSummary;
  accountingBinding: PackAccountingBindingSummary;
  accountingPostings: AccountingPostingPreview[];
  stateHistory: PackRecordStateHistoryEntry[];
  source: "workspace" | "public_storefront";
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface DecryptedPackSensitiveView {
  recordId: string;
  recordCode: string;
  packSlug: string;
  entityKey: string;
  aadNamespace: string;
  fields: Record<string, unknown>;
  decryptedAt: string;
  accessedBy: string;
}

interface TransitionPackRecordResult {
  record: SafePackRecord;
  transition: PackRecordStateHistoryEntry;
  accountingPostingPreview: AccountingPostingPreview | null;
}

interface PublicStorefrontView {
  tenantId: string;
  packSlug: string;
  packName: string;
  archetype: VerticalPackArchetype;
  title: string;
  tagline: string;
  ctaLabel: string;
  currency: string;
  primaryEntityKey: string;
  primaryEntityLabel: string;
  bookingFields: VerticalPackFieldDef[];
  catalogItems: VerticalPackStorefrontItem[];
  qrBookingUrl: string;
  qrSubmitUrl: string;
  qrPayload: string;
}

interface PublicBookingConfirmation {
  confirmed: true;
  referenceCode: string;
  recordId: string;
  packSlug: string;
  packName: string;
  entityKey: string;
  status: string;
  computedTotal: string | null;
  currency: string;
  submittedAt: string;
  summary: Record<string, string | number | boolean>;
}

// ─── Custom Pack Builder Draft Types ─────────────────────────────────────────

interface BuilderFieldDraft {
  id: string;
  key: string;
  label: string;
  type: VerticalPackFieldType;
  required: boolean;
  sensitive: boolean;
  publicBookingVisible: boolean;
  enumOptionsText: string;
  defaultValue: string;
  placeholder: string;
}

interface BuilderCatalogItemDraft {
  id: string;
  name: string;
  description: string;
  price: string;
  unit: string;
}

// ─── Constants & Helpers ─────────────────────────────────────────────────────

const FORBIDDEN_KEYS = new Set([
  "__proto__",
  "constructor",
  "prototype",
  "toString",
  "valueOf",
  "hasOwnProperty",
]);

const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,99}$/;
const IDENTIFIER_REGEX = /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/;

interface ArchetypeFilterOption {
  key: "all" | VerticalPackArchetype;
  label: string;
}

const ARCHETYPE_FILTERS: ArchetypeFilterOption[] = [
  { key: "all", label: "All" },
  { key: "tier1_dedicated", label: "Tier-1 Dedicated (18)" },
  { key: "manufacturing_agri", label: "Manufacturing & Agri" },
  { key: "retail_rental", label: "Retail & Rental" },
  { key: "booking_events_rec", label: "Booking & Events" },
  { key: "automotive_maintenance", label: "Automotive & Services" },
  { key: "community_civic", label: "Community & Civic" },
  { key: "media_creative", label: "Media & Creative" },
  { key: "specialized_b2b", label: "Specialized B2B" },
];

const ARCHETYPE_LABELS: Record<VerticalPackArchetype, string> = {
  tier1_dedicated: "Tier-1 Dedicated Suites",
  manufacturing_agri: "Manufacturing & Agri",
  retail_rental: "Retail & Rental",
  booking_events_rec: "Booking & Events",
  automotive_maintenance: "Automotive & Services",
  community_civic: "Community & Civic",
  media_creative: "Media & Creative",
  specialized_b2b: "Specialized B2B",
};

function getArchetypeIcon(archetype: VerticalPackArchetype) {
  switch (archetype) {
    case "tier1_dedicated":
      return Building2;
    case "manufacturing_agri":
      return Factory;
    case "retail_rental":
      return Store;
    case "booking_events_rec":
      return CalendarCheck;
    case "automotive_maintenance":
      return Wrench;
    case "community_civic":
      return Users;
    case "media_creative":
      return Camera;
    case "specialized_b2b":
      return Briefcase;
    default:
      return Blocks;
  }
}

function getArchetypeBadgeVariant(
  archetype: VerticalPackArchetype
): "info" | "success" | "purple" | "warning" | "soft" | "secondary" {
  switch (archetype) {
    case "tier1_dedicated":
      return "info";
    case "manufacturing_agri":
      return "success";
    case "retail_rental":
      return "purple";
    case "booking_events_rec":
      return "warning";
    case "automotive_maintenance":
      return "soft";
    case "community_civic":
      return "info";
    case "media_creative":
      return "purple";
    case "specialized_b2b":
      return "secondary";
    default:
      return "soft";
  }
}

function formatStateLabel(state: string): string {
  return state
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function getStateBadgeVariant(
  state: string,
  terminalStates?: string[],
  autoInvoiceStates?: string[]
): "success" | "destructive" | "warning" | "info" | "purple" | "soft" {
  const lower = state.toLowerCase();
  if (lower.includes("cancel") || lower.includes("reject") || lower.includes("void")) {
    return "destructive";
  }
  if (
    lower.includes("invoiced") ||
    lower.includes("completed") ||
    lower.includes("delivered") ||
    lower.includes("settled") ||
    lower.includes("approved") ||
    lower.includes("verified")
  ) {
    return "success";
  }
  if (autoInvoiceStates?.includes(state)) {
    return "purple";
  }
  if (terminalStates?.includes(state)) {
    return "info";
  }
  if (lower.includes("progress") || lower.includes("active") || lower.includes("dispatch")) {
    return "warning";
  }
  return "soft";
}

function formatDateDisplay(iso: string | undefined | null): string {
  if (!iso) return "--";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getTodayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function extractApiError(
  err: unknown,
  fallback: string
): { message: string; code?: string; status?: number; details?: Record<string, any> } {
  if (err instanceof ApiError) {
    return {
      message: err.message || fallback,
      code: err.code,
      status: err.status,
      details: err.details && typeof err.details === "object" ? err.details : undefined,
    };
  }
  if (err && typeof err === "object") {
    const anyErr = err as any;
    const payload = anyErr.response?.data || anyErr.data || anyErr;
    return {
      message: payload?.error || anyErr.message || fallback,
      code: payload?.code || anyErr.code,
      status: payload?.status || anyErr.status,
      details: payload?.details || anyErr.details,
    };
  }
  return { message: err instanceof Error ? err.message : fallback };
}

function buildInitialFieldValues(
  fields: VerticalPackFieldDef[]
): Record<string, string | boolean> {
  const initial: Record<string, string | boolean> = {};
  for (const field of fields) {
    if (field.type === "boolean") {
      initial[field.key] = Boolean(field.defaultValue ?? false);
    } else if (field.defaultValue !== undefined && field.defaultValue !== null) {
      initial[field.key] = String(field.defaultValue);
    } else if (field.type === "enum" && field.enumOptions && field.enumOptions.length > 0) {
      initial[field.key] = field.enumOptions[0];
    } else if (field.type === "date") {
      initial[field.key] = getTodayDateInput();
    } else {
      initial[field.key] = "";
    }
  }
  return initial;
}

function createSampleSolarDraft(): {
  slug: string;
  name: string;
  headline: string;
  archetype: ComposableArchetype;
  tagsText: string;
  entityKey: string;
  entityLabel: string;
  pluralLabel: string;
  codePrefix: string;
  priceField: string;
  quantityField: string;
  fields: BuilderFieldDraft[];
  states: string[];
  initialState: string;
  terminalStates: string[];
  transitions: Record<string, string[]>;
  hrmsEmployeeField: string;
  accountingRevenueAccount: string;
  accountingExpenseAccount: string;
  autoInvoiceOnStates: string[];
  storefrontEnabled: boolean;
  storefrontTitle: string;
  storefrontTagline: string;
  storefrontCta: string;
  storefrontCurrency: string;
  catalogItems: BuilderCatalogItemDraft[];
} {
  return {
    slug: "solar-farm-ops",
    name: "Solar Farm & Inverter Operations",
    headline:
      "Declarative PV array inspections, inverter maintenance work orders, and client energy audit bookings.",
    archetype: "specialized_b2b",
    tagsText: "solar, energy, inspection, maintenance",
    entityKey: "inspection_order",
    entityLabel: "Site Inspection Order",
    pluralLabel: "Site Inspection Orders",
    codePrefix: "SOL",
    priceField: "inspectionFee",
    quantityField: "arrayCount",
    fields: [
      {
        id: "f-site",
        key: "siteName",
        label: "Solar Array / Site Name",
        type: "string",
        required: true,
        sensitive: false,
        publicBookingVisible: true,
        enumOptionsText: "",
        defaultValue: "",
        placeholder: "Mojave North Array B",
      },
      {
        id: "f-email",
        key: "clientEmail",
        label: "Site Manager Email",
        type: "email",
        required: true,
        sensitive: false,
        publicBookingVisible: true,
        enumOptionsText: "",
        defaultValue: "",
        placeholder: "ops@solarsite.example",
      },
      {
        id: "f-tier",
        key: "serviceTier",
        label: "Inspection Tier",
        type: "enum",
        required: true,
        sensitive: false,
        publicBookingVisible: true,
        enumOptionsText: "standard_audit, thermal_drone, full_commissioning",
        defaultValue: "standard_audit",
        placeholder: "",
      },
      {
        id: "f-date",
        key: "scheduledDate",
        label: "Scheduled Inspection Date",
        type: "date",
        required: true,
        sensitive: false,
        publicBookingVisible: true,
        enumOptionsText: "",
        defaultValue: "",
        placeholder: "",
      },
      {
        id: "f-fee",
        key: "inspectionFee",
        label: "Unit Fee per Array",
        type: "decimal",
        required: true,
        sensitive: false,
        publicBookingVisible: true,
        enumOptionsText: "",
        defaultValue: "325.00",
        placeholder: "325.00",
      },
      {
        id: "f-qty",
        key: "arrayCount",
        label: "Arrays Inspected",
        type: "number",
        required: true,
        sensitive: false,
        publicBookingVisible: true,
        enumOptionsText: "",
        defaultValue: "1",
        placeholder: "1",
      },
      {
        id: "f-grid",
        key: "gridExportCertified",
        label: "Grid Export Certified",
        type: "boolean",
        required: false,
        sensitive: false,
        publicBookingVisible: false,
        enumOptionsText: "",
        defaultValue: "false",
        placeholder: "",
      },
      {
        id: "f-emp",
        key: "leadEngineerId",
        label: "Assigned HRMS Field Engineer",
        type: "employee_ref",
        required: false,
        sensitive: false,
        publicBookingVisible: false,
        enumOptionsText: "",
        defaultValue: "",
        placeholder: "EMP-402",
      },
      {
        id: "f-pin",
        key: "scadaAccessCode",
        label: "SCADA Gate / Telemetry PIN",
        type: "string",
        required: false,
        sensitive: true,
        publicBookingVisible: false,
        enumOptionsText: "",
        defaultValue: "",
        placeholder: "Encrypted in AES-256-GCM Vault",
      },
    ],
    states: ["scheduled", "in_field", "verified", "invoiced", "cancelled"],
    initialState: "scheduled",
    terminalStates: ["invoiced", "cancelled"],
    transitions: {
      scheduled: ["in_field", "cancelled"],
      in_field: ["verified", "cancelled"],
      verified: ["invoiced"],
      invoiced: [],
      cancelled: [],
    },
    hrmsEmployeeField: "leadEngineerId",
    accountingRevenueAccount: "4180-SOLAR-SERVICES-REVENUE",
    accountingExpenseAccount: "5180-FIELD-INSPECTION-COST",
    autoInvoiceOnStates: ["invoiced"],
    storefrontEnabled: true,
    storefrontTitle: "Solar Array Inspection Booking",
    storefrontTagline: "Book certified PV thermal & inverter audits via QR or direct portal.",
    storefrontCta: "Schedule Site Inspection",
    storefrontCurrency: "USD",
    catalogItems: [
      {
        id: "solar-std",
        name: "Standard Array Audit",
        description: "Inverter diagnostics, string voltage check, and compliance log",
        price: "325.00",
        unit: "array",
      },
      {
        id: "solar-drone",
        name: "Thermal Drone Flyover",
        description: "IR hotspot imaging and automated panel yield report",
        price: "680.00",
        unit: "array",
      },
    ],
  };
}

// ─── Main Workspace Component ────────────────────────────────────────────────

export default function ComposableVerticalPackBuilderPage() {
  const qc = useQueryClient();

  // Active workspace tab
  const [activeTab, setActiveTab] = useState("gallery");

  // ── Tab 1: 93-Industry Gallery state ───────────────────────────────────────
  const [gallerySearch, setGallerySearch] = useState("");
  const [selectedArchetype, setSelectedArchetype] = useState<"all" | VerticalPackArchetype>("all");
  const [installingSlug, setInstallingSlug] = useState<string | null>(null);
  const [galleryError, setGalleryError] = useState<string | null>(null);

  // ── Tab 2: Installed Pack Runtime state ────────────────────────────────────
  const [selectedPackSlug, setSelectedPackSlug] = useState<string>("");
  const [selectedEntityKey, setSelectedEntityKey] = useState<string>("");
  const [recordStateFilter, setRecordStateFilter] = useState<string>("__all__");
  const [recordSearch, setRecordSearch] = useState<string>("");
  const [lastPostingPreview, setLastPostingPreview] = useState<AccountingPostingPreview | null>(
    null
  );

  // New Record Modal
  const [newRecordOpen, setNewRecordOpen] = useState(false);
  const [newRecordValues, setNewRecordValues] = useState<Record<string, string | boolean>>({});
  const [newRecordError, setNewRecordError] = useState<string | null>(null);

  // Transition Modal
  const [transitionTarget, setTransitionTarget] = useState<SafePackRecord | null>(null);
  const [transitionNextState, setTransitionNextState] = useState<string>("");
  const [transitionNote, setTransitionNote] = useState<string>("");
  const [showAllStatesForGuardrail, setShowAllStatesForGuardrail] = useState(false);
  const [transitionError, setTransitionError] = useState<{
    message: string;
    code?: string;
    status?: number;
    details?: Record<string, any>;
  } | null>(null);

  // Vault Sensitive Fields Modal
  const [sensitiveTarget, setSensitiveTarget] = useState<SafePackRecord | null>(null);
  const [decryptedSensitive, setDecryptedSensitive] = useState<DecryptedPackSensitiveView | null>(
    null
  );
  const [sensitiveError, setSensitiveError] = useState<string | null>(null);
  const [revealPlaintext, setRevealPlaintext] = useState(true);

  // Destructive Uninstall Pack Modal
  const [uninstallTarget, setUninstallTarget] = useState<InstalledVerticalPackWithStats | null>(
    null
  );
  const [uninstallError, setUninstallError] = useState<string | null>(null);

  // ── Tab 3: Custom Pack Builder state ───────────────────────────────────────
  const sampleInit = useMemo(() => createSampleSolarDraft(), []);
  const [customSlug, setCustomSlug] = useState(sampleInit.slug);
  const [customName, setCustomName] = useState(sampleInit.name);
  const [customHeadline, setCustomHeadline] = useState(sampleInit.headline);
  const [customArchetype, setCustomArchetype] = useState<ComposableArchetype>(sampleInit.archetype);
  const [customTagsText, setCustomTagsText] = useState(sampleInit.tagsText);
  const [customEntityKey, setCustomEntityKey] = useState(sampleInit.entityKey);
  const [customEntityLabel, setCustomEntityLabel] = useState(sampleInit.entityLabel);
  const [customPluralLabel, setCustomPluralLabel] = useState(sampleInit.pluralLabel);
  const [customCodePrefix, setCustomCodePrefix] = useState(sampleInit.codePrefix);
  const [customPriceField, setCustomPriceField] = useState(sampleInit.priceField);
  const [customQuantityField, setCustomQuantityField] = useState(sampleInit.quantityField);
  const [customFields, setCustomFields] = useState<BuilderFieldDraft[]>(sampleInit.fields);
  const [customStates, setCustomStates] = useState<string[]>(sampleInit.states);
  const [newStateDraft, setNewStateDraft] = useState("");
  const [customInitialState, setCustomInitialState] = useState(sampleInit.initialState);
  const [customTerminalStates, setCustomTerminalStates] = useState<string[]>(
    sampleInit.terminalStates
  );
  const [customTransitions, setCustomTransitions] = useState<Record<string, string[]>>(
    sampleInit.transitions
  );
  const [customHrmsField, setCustomHrmsField] = useState(sampleInit.hrmsEmployeeField);
  const [customRevenueAccount, setCustomRevenueAccount] = useState(
    sampleInit.accountingRevenueAccount
  );
  const [customExpenseAccount, setCustomExpenseAccount] = useState(
    sampleInit.accountingExpenseAccount
  );
  const [customAutoInvoiceStates, setCustomAutoInvoiceStates] = useState<string[]>(
    sampleInit.autoInvoiceOnStates
  );
  const [customStorefrontEnabled, setCustomStorefrontEnabled] = useState(
    sampleInit.storefrontEnabled
  );
  const [customStorefrontTitle, setCustomStorefrontTitle] = useState(sampleInit.storefrontTitle);
  const [customStorefrontTagline, setCustomStorefrontTagline] = useState(
    sampleInit.storefrontTagline
  );
  const [customStorefrontCta, setCustomStorefrontCta] = useState(sampleInit.storefrontCta);
  const [customStorefrontCurrency, setCustomStorefrontCurrency] = useState(
    sampleInit.storefrontCurrency
  );
  const [customCatalogItems, setCustomCatalogItems] = useState<BuilderCatalogItemDraft[]>(
    sampleInit.catalogItems
  );
  const [customSubmitError, setCustomSubmitError] = useState<{
    message: string;
    violations?: string[];
  } | null>(null);

  // ── Tab 4: Public Storefront & QR state ────────────────────────────────────
  const [selectedStorefrontSlug, setSelectedStorefrontSlug] = useState<string>("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [bookingCatalogItemId, setBookingCatalogItemId] = useState<string>("__none__");
  const [bookingFormValues, setBookingFormValues] = useState<Record<string, string | boolean>>({});
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingConfirmation, setBookingConfirmation] =
    useState<PublicBookingConfirmation | null>(null);

  // ─── Queries ───────────────────────────────────────────────────────────────

  const {
    data: catalogData,
    isLoading: catalogLoading,
    refetch: refetchCatalog,
  } = useQuery({
    queryKey: ["verticals-packs-catalog", gallerySearch.trim(), selectedArchetype],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/packs/catalog", {
        params: {
          ...(gallerySearch.trim() ? { search: gallerySearch.trim() } : {}),
          ...(selectedArchetype !== "all" ? { archetype: selectedArchetype } : {}),
        },
      });
      const raw = res?.data || res || {};
      const packs = Array.isArray(raw.packs) ? raw.packs : [];
      return {
        packs,
        filteredTotal: typeof raw.filteredTotal === "number" ? raw.filteredTotal : packs.length,
        total: typeof raw.total === "number" ? raw.total : 93,
        tier1Count: typeof raw.tier1Count === "number" ? raw.tier1Count : 18,
        composableCount: typeof raw.composableCount === "number" ? raw.composableCount : 75,
        archetypeCounts: (raw.archetypeCounts || {}) as Record<VerticalPackArchetype, number>,
        archetypeMeta: raw.archetypeMeta,
      } as CatalogBlueprintsResult;
    },
  });

  const {
    data: installedPacks = [],
    isLoading: installedLoading,
    refetch: refetchInstalled,
  } = useQuery({
    queryKey: ["verticals-packs-installed"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/packs/installed");
      const raw = res?.data || res || {};
      const list = Array.isArray(raw) ? raw : Array.isArray(raw.packs) ? raw.packs : [];
      return list as InstalledVerticalPackWithStats[];
    },
  });

  const installedBySlug = useMemo(() => {
    const map = new Map<string, InstalledVerticalPackWithStats>();
    for (const p of installedPacks) {
      map.set(p.slug, p);
    }
    return map;
  }, [installedPacks]);

  const storefrontEnabledPacks = useMemo(
    () => installedPacks.filter((p) => p.storefront?.enabled),
    [installedPacks]
  );

  // Keep selected runtime pack & entity synced with installedPacks
  const activePack = useMemo(() => {
    if (installedPacks.length === 0) return null;
    return installedPacks.find((p) => p.slug === selectedPackSlug) || installedPacks[0];
  }, [installedPacks, selectedPackSlug]);

  useEffect(() => {
    if (activePack && activePack.slug !== selectedPackSlug) {
      setSelectedPackSlug(activePack.slug);
    }
  }, [activePack, selectedPackSlug]);

  const activeEntity = useMemo(() => {
    if (!activePack || !Array.isArray(activePack.entities) || activePack.entities.length === 0) {
      return null;
    }
    return activePack.entities.find((e) => e.key === selectedEntityKey) || activePack.entities[0];
  }, [activePack, selectedEntityKey]);

  useEffect(() => {
    if (activeEntity && activeEntity.key !== selectedEntityKey) {
      setSelectedEntityKey(activeEntity.key);
      setRecordStateFilter("__all__");
    }
  }, [activeEntity, selectedEntityKey]);

  // Keep selected storefront pack synced
  const activeStorefrontPack = useMemo(() => {
    if (storefrontEnabledPacks.length === 0) return null;
    return (
      storefrontEnabledPacks.find((p) => p.slug === selectedStorefrontSlug) ||
      storefrontEnabledPacks[0]
    );
  }, [storefrontEnabledPacks, selectedStorefrontSlug]);

  useEffect(() => {
    if (activeStorefrontPack && activeStorefrontPack.slug !== selectedStorefrontSlug) {
      setSelectedStorefrontSlug(activeStorefrontPack.slug);
    }
  }, [activeStorefrontPack, selectedStorefrontSlug]);

  // Installed Pack Records Query
  const {
    data: entityRecords = [],
    isLoading: recordsLoading,
    refetch: refetchRecords,
  } = useQuery({
    queryKey: [
      "verticals-pack-records",
      activePack?.slug || "",
      activeEntity?.key || "",
      recordStateFilter,
      recordSearch.trim(),
    ],
    enabled: Boolean(activePack?.slug && activeEntity?.key),
    queryFn: async () => {
      if (!activePack || !activeEntity) return [];
      const res = await api.get<any>(
        `/verticals/packs/installed/${encodeURIComponent(activePack.slug)}/entities/${encodeURIComponent(activeEntity.key)}/records`,
        {
          params: {
            ...(recordStateFilter !== "__all__" ? { state: recordStateFilter } : {}),
            ...(recordSearch.trim() ? { search: recordSearch.trim() } : {}),
          },
        }
      );
      const raw = res?.data || res || {};
      const list = Array.isArray(raw) ? raw : Array.isArray(raw.records) ? raw.records : [];
      return list as SafePackRecord[];
    },
  });

  // Public Storefront Query (unauthenticated metadata endpoint)
  const {
    data: publicStorefront,
    isLoading: storefrontLoading,
    error: storefrontLoadError,
    refetch: refetchStorefront,
  } = useQuery({
    queryKey: [
      "verticals-pack-public-storefront",
      activeStorefrontPack?.tenantId || "",
      activeStorefrontPack?.slug || "",
    ],
    enabled: Boolean(activeStorefrontPack?.tenantId && activeStorefrontPack?.slug),
    queryFn: async () => {
      if (!activeStorefrontPack) return null;
      const res = await api.get<any>(
        `/verticals/packs/public/storefront/${encodeURIComponent(activeStorefrontPack.tenantId)}/${encodeURIComponent(activeStorefrontPack.slug)}`
      );
      const raw = res?.data || res || {};
      return raw as PublicStorefrontView;
    },
  });

  // Hydrate public booking test form whenever storefront changes
  useEffect(() => {
    if (publicStorefront && Array.isArray(publicStorefront.bookingFields)) {
      setBookingFormValues(buildInitialFieldValues(publicStorefront.bookingFields));
      setBookingCatalogItemId(publicStorefront.catalogItems?.[0]?.id || "__none__");
      setBookingError(null);
      setBookingConfirmation(null);
    }
  }, [publicStorefront?.packSlug, publicStorefront?.tenantId]);

  // ─── Derived KPI Metrics ───────────────────────────────────────────────────

  const catalogTotal = catalogData?.total ?? 93;
  const tier1Count = catalogData?.tier1Count ?? 18;
  const composableCount = catalogData?.composableCount ?? 75;
  const catalogPacks = catalogData?.packs ?? [];
  const archetypeCounts = catalogData?.archetypeCounts ?? ({} as Record<VerticalPackArchetype, number>);

  const totalActiveRecords = useMemo(
    () => installedPacks.reduce((sum, p) => sum + (Number(p.totalRecords) || 0), 0),
    [installedPacks]
  );

  const totalDeclaredEntities = useMemo(
    () => installedPacks.reduce((sum, p) => sum + (p.entities?.length || 0), 0),
    [installedPacks]
  );

  const customPackCount = useMemo(
    () => installedPacks.filter((p) => p.source === "custom").length,
    [installedPacks]
  );

  // ─── Mutations ─────────────────────────────────────────────────────────────

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["verticals-packs-catalog"] });
    qc.invalidateQueries({ queryKey: ["verticals-packs-installed"] });
    qc.invalidateQueries({ queryKey: ["verticals-pack-records"] });
    qc.invalidateQueries({ queryKey: ["verticals-pack-public-storefront"] });
  };

  const installPackMutation = useMutation({
    mutationFn: async (packSlug: string) => {
      setGalleryError(null);
      setInstallingSlug(packSlug);
      const res = await api.post<any>(
        `/verticals/packs/install/${encodeURIComponent(packSlug)}`
      );
      const raw = res?.data || res?.pack || res || {};
      return raw as InstalledVerticalPackWithStats;
    },
    onSuccess: (installed) => {
      toast.success(`Installed vertical pack "${installed.name}". Ready in Installed Pack Runtime.`);
      setInstallingSlug(null);
      setSelectedPackSlug(installed.slug);
      if (installed.entities?.[0]?.key) {
        setSelectedEntityKey(installed.entities[0].key);
      }
      if (installed.storefront?.enabled) {
        setSelectedStorefrontSlug(installed.slug);
      }
      invalidateAll();
    },
    onError: (err) => {
      const info = extractApiError(err, "Failed to install vertical blueprint pack.");
      setInstallingSlug(null);
      setGalleryError(info.message);
      toast.error(info.message);
    },
  });

  const uninstallPackMutation = useMutation({
    mutationFn: async (packSlug: string) => {
      setUninstallError(null);
      const res = await api.delete<any>(
        `/verticals/packs/installed/${encodeURIComponent(packSlug)}`
      );
      return (res?.data || res || {}) as {
        uninstalled: boolean;
        packSlug: string;
        removedRecords: number;
      };
    },
    onSuccess: (result) => {
      toast.success(
        `Uninstalled "${result.packSlug}" and removed ${result.removedRecords ?? 0} tenant record(s).`
      );
      setUninstallTarget(null);
      setLastPostingPreview(null);
      invalidateAll();
    },
    onError: (err) => {
      const info = extractApiError(err, "Failed to uninstall vertical pack.");
      setUninstallError(info.message);
      toast.error(info.message);
    },
  });

  const createRecordMutation = useMutation({
    mutationFn: async () => {
      if (!activePack || !activeEntity) {
        throw new Error("Select an installed vertical pack and entity first.");
      }
      setNewRecordError(null);
      const payload: Record<string, unknown> = {};
      for (const field of activeEntity.fields) {
        const val = newRecordValues[field.key];
        if (field.type === "boolean") {
          payload[field.key] = Boolean(val);
        } else if (field.type === "number") {
          const strVal = typeof val === "string" ? val.trim() : "";
          if (strVal !== "") {
            payload[field.key] = Number(strVal);
          }
        } else {
          const strVal = typeof val === "string" ? val.trim() : "";
          if (strVal !== "") {
            payload[field.key] = strVal;
          }
        }
      }
      const res = await api.post<any>(
        `/verticals/packs/installed/${encodeURIComponent(activePack.slug)}/entities/${encodeURIComponent(activeEntity.key)}/records`,
        { data: payload }
      );
      return (res?.data || res?.record || res || {}) as SafePackRecord;
    },
    onSuccess: (created) => {
      toast.success(
        `Created record ${created.code} in state "${formatStateLabel(created.currentState)}".`
      );
      setNewRecordOpen(false);
      if (created.accountingPostings && created.accountingPostings.length > 0) {
        setLastPostingPreview(created.accountingPostings[created.accountingPostings.length - 1]);
      }
      invalidateAll();
    },
    onError: (err) => {
      const info = extractApiError(err, "Failed to create vertical pack record.");
      setNewRecordError(info.message);
      toast.error(info.message);
    },
  });

  const transitionRecordMutation = useMutation({
    mutationFn: async ({
      recordId,
      targetState,
      note,
    }: {
      recordId: string;
      targetState: string;
      note: string;
    }) => {
      if (!activePack || !activeEntity) {
        throw new Error("Active vertical pack and entity are required.");
      }
      setTransitionError(null);
      const res = await api.post<any>(
        `/verticals/packs/installed/${encodeURIComponent(activePack.slug)}/entities/${encodeURIComponent(activeEntity.key)}/records/${encodeURIComponent(recordId)}/transition`,
        {
          targetState,
          ...(note.trim() ? { note: note.trim() } : {}),
        }
      );
      return (res?.data || res || {}) as TransitionPackRecordResult;
    },
    onSuccess: (result) => {
      const rec = result.record;
      toast.success(
        `Transitioned ${rec?.code || "record"} to "${formatStateLabel(rec?.currentState || transitionNextState)}".`
      );
      if (result.accountingPostingPreview) {
        setLastPostingPreview(result.accountingPostingPreview);
        toast.info(
          `Auto-invoice GL preview emitted: ${result.accountingPostingPreview.currency} ${result.accountingPostingPreview.amount} (${result.accountingPostingPreview.creditAccount}).`
        );
      }
      setTransitionTarget(null);
      setTransitionNote("");
      setShowAllStatesForGuardrail(false);
      invalidateAll();
    },
    onError: (err) => {
      const info = extractApiError(err, "State-machine transition blocked.");
      setTransitionError(info);
      toast.error(info.message);
    },
  });

  const decryptSensitiveMutation = useMutation({
    mutationFn: async (record: SafePackRecord) => {
      if (!activePack || !activeEntity) {
        throw new Error("Active vertical pack and entity are required.");
      }
      setSensitiveError(null);
      const res = await api.get<any>(
        `/verticals/packs/installed/${encodeURIComponent(activePack.slug)}/entities/${encodeURIComponent(activeEntity.key)}/records/${encodeURIComponent(record.id)}/sensitive`
      );
      return (res?.data || res || {}) as DecryptedPackSensitiveView;
    },
    onSuccess: (view) => {
      setDecryptedSensitive(view);
      setRevealPlaintext(true);
    },
    onError: (err) => {
      const info = extractApiError(err, "Failed to decrypt Vault sensitive fields.");
      setSensitiveError(info.message);
      toast.error(info.message);
    },
  });

  const createCustomPackMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      setCustomSubmitError(null);
      const res = await api.post<any>("/verticals/packs/custom", payload);
      return (res?.data || res?.pack || res || {}) as InstalledVerticalPackWithStats;
    },
    onSuccess: (created) => {
      toast.success(`Custom vertical pack "${created.name}" published and installed.`);
      setSelectedPackSlug(created.slug);
      if (created.entities?.[0]?.key) {
        setSelectedEntityKey(created.entities[0].key);
      }
      if (created.storefront?.enabled) {
        setSelectedStorefrontSlug(created.slug);
      }
      invalidateAll();
      setActiveTab("runtime");
    },
    onError: (err) => {
      const info = extractApiError(err, "Custom vertical pack schema rejected.");
      const violations = Array.isArray(info.details?.violations)
        ? (info.details.violations as string[])
        : undefined;
      setCustomSubmitError({ message: info.message, violations });
      toast.error(info.message);
    },
  });

  const submitPublicBookingMutation = useMutation({
    mutationFn: async () => {
      if (!publicStorefront) {
        throw new Error("Load a public storefront first.");
      }
      setBookingError(null);
      const payload: Record<string, unknown> = {};
      for (const field of publicStorefront.bookingFields) {
        const val = bookingFormValues[field.key];
        if (field.type === "boolean") {
          payload[field.key] = Boolean(val);
        } else if (field.type === "number") {
          const strVal = typeof val === "string" ? val.trim() : "";
          if (strVal !== "") payload[field.key] = Number(strVal);
        } else {
          const strVal = typeof val === "string" ? val.trim() : "";
          if (strVal !== "") payload[field.key] = strVal;
        }
      }
      if (bookingCatalogItemId !== "__none__") {
        payload.catalogItemId = bookingCatalogItemId;
      }

      const res = await api.post<any>(
        `/verticals/packs/public/storefront/${encodeURIComponent(publicStorefront.tenantId)}/${encodeURIComponent(publicStorefront.packSlug)}/book`,
        payload
      );
      return (res?.data || res?.booking || res || {}) as PublicBookingConfirmation;
    },
    onSuccess: (confirmation) => {
      setBookingConfirmation(confirmation);
      toast.success(`Public booking confirmed: ${confirmation.referenceCode}.`);
      invalidateAll();
    },
    onError: (err) => {
      const info = extractApiError(err, "Public storefront booking failed.");
      setBookingError(info.message);
      toast.error(info.message);
    },
  });

  // ─── Custom Pack Builder Live Validation & Payload Builder ─────────────────

  const customPackBuildResult = useMemo(() => {
    const violations: string[] = [];
    const cleanSlug = customSlug.trim().toLowerCase();
    if (!cleanSlug || !SLUG_REGEX.test(cleanSlug) || FORBIDDEN_KEYS.has(cleanSlug)) {
      violations.push(
        "Pack slug must be lowercase kebab-case (2-100 chars, letters/numbers/hyphens) and cannot use reserved keys."
      );
    }
    if (!customName.trim()) {
      violations.push("Pack name is required.");
    }
    const cleanEntityKey = customEntityKey.trim();
    if (!cleanEntityKey || !IDENTIFIER_REGEX.test(cleanEntityKey) || FORBIDDEN_KEYS.has(cleanEntityKey)) {
      violations.push("Entity key must start with a letter and contain only letters, digits, underscores, or hyphens.");
    }
    if (!customEntityLabel.trim()) {
      violations.push("Entity label is required.");
    }

    const fieldKeySet = new Set<string>();
    const normalizedFields: VerticalPackFieldDef[] = [];

    if (customFields.length === 0) {
      violations.push("Declare at least one entity field.");
    } else {
      for (const f of customFields) {
        const fk = f.key.trim();
        if (!fk || !IDENTIFIER_REGEX.test(fk) || FORBIDDEN_KEYS.has(fk)) {
          violations.push(`Field key "${fk || "(blank)"}" is invalid or uses a forbidden prototype key.`);
          continue;
        }
        if (fieldKeySet.has(fk)) {
          violations.push(`Duplicate field key "${fk}".`);
          continue;
        }
        fieldKeySet.add(fk);
        if (!f.label.trim()) {
          violations.push(`Field "${fk}" requires a non-empty label.`);
        }
        let enumOptions: string[] | undefined;
        if (f.type === "enum") {
          enumOptions = f.enumOptionsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
          if (enumOptions.length === 0) {
            violations.push(`Enum field "${fk}" must declare at least one option.`);
          }
        }
        let parsedDefault: string | number | boolean | undefined;
        if (f.defaultValue.trim() !== "") {
          if (f.type === "boolean") {
            parsedDefault = f.defaultValue.trim().toLowerCase() === "true";
          } else if (f.type === "number") {
            const num = Number(f.defaultValue.trim());
            parsedDefault = Number.isFinite(num) ? num : undefined;
          } else {
            parsedDefault = f.defaultValue.trim();
          }
        }
        normalizedFields.push({
          key: fk,
          label: f.label.trim() || fk,
          type: f.type,
          required: f.required,
          sensitive: f.sensitive,
          publicBookingVisible: f.publicBookingVisible,
          ...(enumOptions ? { enumOptions } : {}),
          ...(parsedDefault !== undefined ? { defaultValue: parsedDefault } : {}),
          ...(f.placeholder.trim() ? { placeholder: f.placeholder.trim() } : {}),
        });
      }
    }

    const numericOrDecimalKeys = new Set(
      normalizedFields
        .filter((f) => f.type === "decimal" || f.type === "number")
        .map((f) => f.key)
    );

    if (customPriceField !== "__none__" && customPriceField && !numericOrDecimalKeys.has(customPriceField)) {
      violations.push(`priceField "${customPriceField}" must match a declared decimal or number field.`);
    }
    if (
      customQuantityField !== "__none__" &&
      customQuantityField &&
      !numericOrDecimalKeys.has(customQuantityField)
    ) {
      violations.push(
        `quantityField "${customQuantityField}" must match a declared number or decimal field.`
      );
    }

    const cleanStates = customStates
      .map((s) => s.trim())
      .filter((s) => Boolean(s) && !FORBIDDEN_KEYS.has(s));
    const stateSet = new Set(cleanStates);

    if (cleanStates.length === 0) {
      violations.push("State machine must declare at least one state.");
    }
    if (!customInitialState || !stateSet.has(customInitialState)) {
      violations.push("State machine initialState must match one of the declared states.");
    }

    const normalizedTransitions: Record<string, string[]> = {};
    for (const s of cleanStates) {
      const targets = (customTransitions[s] || []).filter((t) => stateSet.has(t));
      normalizedTransitions[s] = targets;
    }

    if (!customRevenueAccount.trim()) {
      violations.push("Accounting revenue GL account is required.");
    }
    if (!customExpenseAccount.trim()) {
      violations.push("Accounting expense GL account is required.");
    }

    const cleanAutoInvoice = customAutoInvoiceStates.filter((s) => stateSet.has(s));
    const cleanTerminal = customTerminalStates.filter((s) => stateSet.has(s));

    const currencyClean = customStorefrontCurrency.trim().toUpperCase();
    if (customStorefrontEnabled && !/^[A-Z]{3}$/.test(currencyClean)) {
      violations.push("Storefront currency must be a 3-letter ISO code (e.g. USD, EUR).");
    }

    const payload = {
      slug: cleanSlug,
      name: customName.trim(),
      headline: customHeadline.trim() || customName.trim(),
      archetype: customArchetype,
      deliveryMode: "composable_pack" as const,
      icon: "ph-cube",
      tags: customTagsText
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
      entities: [
        {
          key: cleanEntityKey,
          label: customEntityLabel.trim(),
          pluralLabel: customPluralLabel.trim() || `${customEntityLabel.trim()}s`,
          codePrefix: customCodePrefix.trim().toUpperCase().slice(0, 6) || "VP",
          ...(customPriceField && customPriceField !== "__none__"
            ? { priceField: customPriceField }
            : {}),
          ...(customQuantityField && customQuantityField !== "__none__"
            ? { quantityField: customQuantityField }
            : {}),
          fields: normalizedFields,
          stateMachine: {
            states: cleanStates,
            initialState: customInitialState,
            terminalStates: cleanTerminal,
            transitions: normalizedTransitions,
          },
        },
      ],
      storefront: {
        enabled: customStorefrontEnabled,
        title: customStorefrontTitle.trim() || `${customName.trim()} Storefront`,
        tagline: customStorefrontTagline.trim() || customHeadline.trim(),
        primaryEntityKey: cleanEntityKey,
        ctaLabel: customStorefrontCta.trim() || "Book Now",
        currency: /^[A-Z]{3}$/.test(currencyClean) ? currencyClean : "USD",
        catalogItems: customCatalogItems
          .filter((item) => item.name.trim())
          .map((item, idx) => ({
            id: item.id.trim() || `${cleanSlug || "custom"}-item-${idx + 1}`,
            name: item.name.trim(),
            description: item.description.trim(),
            price: item.price.trim() || "0.00",
            unit: item.unit.trim() || "unit",
          })),
      },
      bindings: {
        hrmsEmployeeField: customHrmsField === "__none__" ? "" : customHrmsField.trim(),
        accountingRevenueAccount: customRevenueAccount.trim(),
        accountingExpenseAccount: customExpenseAccount.trim(),
        autoInvoiceOnStates: cleanAutoInvoice,
      },
    };

    return { violations, payload };
  }, [
    customSlug,
    customName,
    customHeadline,
    customArchetype,
    customTagsText,
    customEntityKey,
    customEntityLabel,
    customPluralLabel,
    customCodePrefix,
    customPriceField,
    customQuantityField,
    customFields,
    customStates,
    customInitialState,
    customTerminalStates,
    customTransitions,
    customHrmsField,
    customRevenueAccount,
    customExpenseAccount,
    customAutoInvoiceStates,
    customStorefrontEnabled,
    customStorefrontTitle,
    customStorefrontTagline,
    customStorefrontCta,
    customStorefrontCurrency,
    customCatalogItems,
  ]);

  // ─── Action Handlers ───────────────────────────────────────────────────────

  const scrollTabIntoView = (el: HTMLElement | null) => {
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  const handleRefreshAll = () => {
    refetchCatalog();
    refetchInstalled();
    if (activePack && activeEntity) refetchRecords();
    if (activeStorefrontPack) refetchStorefront();
    toast.success("Synchronized 93-vertical catalog and installed pack runtime.");
  };

  const openRuntimeForPack = (packSlug: string) => {
    const installed = installedBySlug.get(packSlug);
    setSelectedPackSlug(packSlug);
    if (installed?.entities?.[0]?.key) {
      setSelectedEntityKey(installed.entities[0].key);
    }
    setActiveTab("runtime");
  };

  const openStorefrontForPack = (packSlug: string) => {
    setSelectedStorefrontSlug(packSlug);
    setActiveTab("storefront");
  };

  const handleOpenNewRecordModal = () => {
    if (!activeEntity) return;
    setNewRecordValues(buildInitialFieldValues(activeEntity.fields));
    setNewRecordError(null);
    setNewRecordOpen(true);
  };

  const handleOpenTransitionModal = (record: SafePackRecord) => {
    if (!activeEntity) return;
    const allowed = activeEntity.stateMachine.transitions[record.currentState] || [];
    setTransitionTarget(record);
    setTransitionNextState(allowed[0] || "");
    setTransitionNote("");
    setShowAllStatesForGuardrail(false);
    setTransitionError(null);
  };

  const handleOpenSensitiveModal = (record: SafePackRecord) => {
    setSensitiveTarget(record);
    setDecryptedSensitive(null);
    setSensitiveError(null);
    setRevealPlaintext(true);
    decryptSensitiveMutation.mutate(record);
  };

  const handleCopyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success(`Copied ${label} to clipboard.`);
      setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 2200);
    } catch {
      toast.error(`Unable to copy ${label}. Select and copy manually.`);
    }
  };

  // Custom Pack Builder mutators
  const addCustomField = () => {
    const nextIdx = customFields.length + 1;
    setCustomFields((prev) => [
      ...prev,
      {
        id: `f-${Date.now()}-${nextIdx}`,
        key: `customField${nextIdx}`,
        label: `Custom Field ${nextIdx}`,
        type: "string",
        required: false,
        sensitive: false,
        publicBookingVisible: true,
        enumOptionsText: "",
        defaultValue: "",
        placeholder: "",
      },
    ]);
  };

  const updateCustomField = (id: string, patch: Partial<BuilderFieldDraft>) => {
    setCustomFields((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  const removeCustomField = (id: string) => {
    setCustomFields((prev) => prev.filter((f) => f.id !== id));
  };

  const addCustomState = () => {
    const clean = newStateDraft
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_")
      .replace(/^_+|_+$/g, "");
    if (!clean) return;
    if (FORBIDDEN_KEYS.has(clean)) {
      toast.error(`State name "${clean}" is reserved and cannot be used.`);
      return;
    }
    if (customStates.includes(clean)) {
      toast.error(`State "${clean}" already exists.`);
      return;
    }
    setCustomStates((prev) => [...prev, clean]);
    setCustomTransitions((prev) => ({ ...prev, [clean]: [] }));
    if (!customInitialState) setCustomInitialState(clean);
    setNewStateDraft("");
  };

  const removeCustomState = (stateName: string) => {
    if (customStates.length <= 1) {
      toast.error("State machine must keep at least one state.");
      return;
    }
    const remaining = customStates.filter((s) => s !== stateName);
    setCustomStates(remaining);
    if (customInitialState === stateName) {
      setCustomInitialState(remaining[0] || "");
    }
    setCustomTerminalStates((prev) => prev.filter((s) => s !== stateName));
    setCustomAutoInvoiceStates((prev) => prev.filter((s) => s !== stateName));
    setCustomTransitions((prev) => {
      const next: Record<string, string[]> = {};
      for (const s of remaining) {
        next[s] = (prev[s] || []).filter((t) => t !== stateName);
      }
      return next;
    });
  };

  const toggleTransitionEdge = (fromState: string, toState: string) => {
    setCustomTransitions((prev) => {
      const current = prev[fromState] || [];
      const exists = current.includes(toState);
      return {
        ...prev,
        [fromState]: exists ? current.filter((t) => t !== toState) : [...current, toState],
      };
    });
  };

  const toggleStateListMembership = (
    stateName: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setter((prev) =>
      prev.includes(stateName) ? prev.filter((s) => s !== stateName) : [...prev, stateName]
    );
  };

  const loadSampleTemplate = () => {
    const sample = createSampleSolarDraft();
    setCustomSlug(sample.slug);
    setCustomName(sample.name);
    setCustomHeadline(sample.headline);
    setCustomArchetype(sample.archetype);
    setCustomTagsText(sample.tagsText);
    setCustomEntityKey(sample.entityKey);
    setCustomEntityLabel(sample.entityLabel);
    setCustomPluralLabel(sample.pluralLabel);
    setCustomCodePrefix(sample.codePrefix);
    setCustomPriceField(sample.priceField);
    setCustomQuantityField(sample.quantityField);
    setCustomFields(sample.fields);
    setCustomStates(sample.states);
    setCustomInitialState(sample.initialState);
    setCustomTerminalStates(sample.terminalStates);
    setCustomTransitions(sample.transitions);
    setCustomHrmsField(sample.hrmsEmployeeField);
    setCustomRevenueAccount(sample.accountingRevenueAccount);
    setCustomExpenseAccount(sample.accountingExpenseAccount);
    setCustomAutoInvoiceStates(sample.autoInvoiceOnStates);
    setCustomStorefrontEnabled(sample.storefrontEnabled);
    setCustomStorefrontTitle(sample.storefrontTitle);
    setCustomStorefrontTagline(sample.storefrontTagline);
    setCustomStorefrontCta(sample.storefrontCta);
    setCustomStorefrontCurrency(sample.storefrontCurrency);
    setCustomCatalogItems(sample.catalogItems);
    setCustomSubmitError(null);
    toast.success("Loaded Solar Farm & Inverter Operations sample template.");
  };

  const handleSubmitCustomPack = (e: FormEvent) => {
    e.preventDefault();
    if (customPackBuildResult.violations.length > 0) {
      setCustomSubmitError({
        message: customPackBuildResult.violations[0],
        violations: customPackBuildResult.violations,
      });
      toast.error(customPackBuildResult.violations[0]);
      return;
    }
    createCustomPackMutation.mutate(customPackBuildResult.payload);
  };

  // Estimated Decimal preview inside New Record modal
  const newRecordEstimatedTotal = useMemo(() => {
    if (!activeEntity?.priceField) return null;
    const rawPrice = newRecordValues[activeEntity.priceField];
    const priceNum = Number(typeof rawPrice === "string" ? rawPrice.trim() : rawPrice);
    if (!Number.isFinite(priceNum)) return null;
    const rawQty = activeEntity.quantityField ? newRecordValues[activeEntity.quantityField] : "1";
    const qtyNum = activeEntity.quantityField
      ? Number(typeof rawQty === "string" ? rawQty.trim() || "1" : rawQty)
      : 1;
    if (!Number.isFinite(qtyNum)) return null;
    return (priceNum * qtyNum).toFixed(2);
  }, [activeEntity, newRecordValues]);

  // Public booking URL resolved against current window origin
  const resolvedPublicUrl = useMemo(() => {
    if (!publicStorefront?.qrBookingUrl) return "";
    if (typeof window !== "undefined" && window.location?.origin) {
      return `${window.location.origin}${publicStorefront.qrBookingUrl}`;
    }
    return publicStorefront.qrBookingUrl;
  }, [publicStorefront?.qrBookingUrl]);

  // Dynamic typed input renderer shared by New Record Dialog & Public Storefront Booking Tester
  const renderDynamicFieldControl = (
    field: VerticalPackFieldDef,
    value: string | boolean | undefined,
    onChange: (nextVal: string | boolean) => void,
    idPrefix: string,
    isFirstControl = false
  ) => {
    const inputId = `${idPrefix}-${field.key}`;
    const descId = `${idPrefix}-${field.key}-hint`;

    if (field.type === "boolean") {
      return (
        <div
          key={field.key}
          className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-muted/20 px-3 py-2.5"
        >
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Label htmlFor={inputId} className="text-xs font-semibold cursor-pointer">
                {field.label}
                {field.required && <span className="text-rose-600 ml-0.5">*</span>}
              </Label>
              {field.sensitive && (
                <Badge variant="warning" className="text-[10px] gap-1 px-1.5 py-0">
                  <Lock className="size-2.5" /> Vault
                </Badge>
              )}
            </div>
            <p id={descId} className="text-[11px] text-muted-foreground">
              Boolean flag ({Boolean(value) ? "Enabled / Yes" : "Disabled / No"})
            </p>
          </div>
          <Switch
            id={inputId}
            checked={Boolean(value)}
            onCheckedChange={(checked) => onChange(checked)}
            aria-describedby={descId}
          />
        </div>
      );
    }

    if (field.type === "enum") {
      const options = Array.isArray(field.enumOptions) ? field.enumOptions : [];
      const currentVal = typeof value === "string" && options.includes(value) ? value : options[0] || "";
      return (
        <div key={field.key} className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <Label htmlFor={inputId} className="text-xs font-semibold">
              {field.label}
              {field.required && <span className="text-rose-600 ml-0.5">*</span>}
            </Label>
            <div className="flex items-center gap-1">
              <Badge variant="outline" className="text-[10px] font-mono px-1.5 py-0">
                enum
              </Badge>
              {field.sensitive && (
                <Badge variant="warning" className="text-[10px] gap-1 px-1.5 py-0">
                  <Lock className="size-2.5" /> Vault AES-256
                </Badge>
              )}
            </div>
          </div>
          <Select value={currentVal} onValueChange={(next) => onChange(next)}>
            <SelectTrigger id={inputId} aria-label={field.label}>
              <SelectValue placeholder={`Select ${field.label}`} />
            </SelectTrigger>
            <SelectContent>
              {options.map((opt) => (
                <SelectItem key={opt} value={opt}>
                  {opt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      );
    }

    const stringVal = typeof value === "string" ? value : value !== undefined ? String(value) : "";
    const inputType =
      field.type === "email"
        ? "email"
        : field.type === "date"
        ? "date"
        : field.type === "number"
        ? "number"
        : "text";

    const isIdentifierLike =
      field.type === "email" || field.type === "employee_ref" || field.type === "decimal";

    return (
      <div key={field.key} className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <Label htmlFor={inputId} className="text-xs font-semibold">
            {field.label}
            {field.required && <span className="text-rose-600 ml-0.5">*</span>}
          </Label>
          <div className="flex items-center gap-1">
            <Badge variant="outline" className="text-[10px] font-mono px-1.5 py-0">
              {field.type}
            </Badge>
            {field.type === "employee_ref" && (
              <Badge variant="info" className="text-[10px] gap-1 px-1.5 py-0">
                <UserCheck className="size-2.5" /> HRMS Staff
              </Badge>
            )}
            {field.sensitive && (
              <Badge variant="warning" className="text-[10px] gap-1 px-1.5 py-0">
                <Lock className="size-2.5" /> Vault AES-256
              </Badge>
            )}
          </div>
        </div>
        <Input
          id={inputId}
          name={field.key}
          type={inputType}
          value={stringVal}
          required={Boolean(field.required)}
          autoFocus={isFirstControl}
          inputMode={
            field.type === "decimal"
              ? "decimal"
              : field.type === "number"
              ? "numeric"
              : field.type === "email"
              ? "email"
              : undefined
          }
          autoComplete={field.type === "email" ? "email" : undefined}
          autoCorrect={isIdentifierLike ? "off" : undefined}
          autoCapitalize={isIdentifierLike ? "none" : undefined}
          spellCheck={isIdentifierLike ? false : undefined}
          placeholder={
            field.placeholder ||
            (field.type === "decimal"
              ? "0.00"
              : field.type === "employee_ref"
              ? "EMP-1001"
              : field.type === "email"
              ? "contact@example.com"
              : `Enter ${field.label.toLowerCase()}`)
          }
          aria-describedby={field.sensitive || field.type === "decimal" ? descId : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        {field.sensitive && (
          <p id={descId} className="text-[11px] text-amber-700 dark:text-amber-400">
            Encrypted at rest via AES-256-GCM bound to tenant and record AAD; masked on table views.
          </p>
        )}
        {!field.sensitive && field.type === "decimal" && (
          <p id={descId} className="text-[11px] text-muted-foreground">
            Validated with Decimal.js exact fixed-point precision for accounting previews.
          </p>
        )}
      </div>
    );
  };

  // Allowed next states for currently open Transition modal
  const transitionAllowedNextStates = useMemo(() => {
    if (!transitionTarget || !activeEntity) return [];
    return activeEntity.stateMachine.transitions[transitionTarget.currentState] || [];
  }, [transitionTarget, activeEntity]);

  const numericFieldOptions = useMemo(
    () => customFields.filter((f) => (f.type === "decimal" || f.type === "number") && f.key.trim()),
    [customFields]
  );

  const employeeRefFieldOptions = useMemo(
    () => customFields.filter((f) => f.type === "employee_ref" && f.key.trim()),
    [customFields]
  );

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Composable Vertical Pack Studio"
        description="Activate any of 93 industrial vertical blueprints or compose custom entity schemas, state machines, and QR booking storefronts."
        icon={Blocks}
        badge={
          <Badge variant="soft" className="text-[11px] font-mono">
            93-Vertical Engine
          </Badge>
        }
        actions={
          <>
            <Button type="button" size="sm" variant="outline" onClick={handleRefreshAll}>
              <RefreshCw className="size-3.5" /> Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setActiveTab("storefront")}
            >
              <QrCode className="size-3.5 text-primary" /> Public QR Storefronts
            </Button>
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={() => setActiveTab("builder")}
            >
              <Plus className="size-3.5" /> Author Custom Pack
            </Button>
          </>
        }
      />

      {/* 4 KPI StatCards */}
      <StatsOverviewGrid columns={4}>
        <StatCard
          title="Total 93 Industry Catalog"
          value={catalogTotal}
          icon={Layers}
          variant="primary"
          isLoading={catalogLoading}
          description={`${tier1Count} Tier-1 Suites · ${composableCount} Composable`}
        />
        <StatCard
          title="Tier-1 Dedicated Suites"
          value={tier1Count}
          icon={Building2}
          variant="info"
          isLoading={catalogLoading}
          description="Clinical, Academic, Hospitality & Fleet"
        />
        <StatCard
          title="Installed Composable Packs"
          value={installedPacks.length}
          icon={PackageCheck}
          variant="success"
          isLoading={installedLoading}
          description={`${storefrontEnabledPacks.length} QR storefronts · ${customPackCount} custom`}
        />
        <StatCard
          title="Active Entity Records"
          value={totalActiveRecords}
          icon={Database}
          variant="purple"
          isLoading={installedLoading}
          description={`Across ${totalDeclaredEntities} active entity schemas`}
        />
      </StatsOverviewGrid>

      {/* Main 4-Tab Workspace */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList
          aria-label="Composable Vertical Pack Studio sections"
          className="flex w-full justify-start flex-nowrap overflow-x-auto h-auto p-1 gap-1 [scroll-snap-type:inline_proximity]"
        >
          <TabsTrigger
            value="gallery"
            onClick={(e) => scrollTabIntoView(e.currentTarget)}
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent [scroll-snap-align:start] data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Layers className="size-3.5" />
            <span>93-Industry Gallery</span>
            <Badge variant="soft" className="text-[10px] px-1.5 py-0">
              {catalogTotal}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="runtime"
            onClick={(e) => scrollTabIntoView(e.currentTarget)}
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent [scroll-snap-align:start] data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Play className="size-3.5" />
            <span>Installed Pack Runtime</span>
            <Badge variant="success" className="text-[10px] px-1.5 py-0">
              {installedPacks.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="builder"
            onClick={(e) => scrollTabIntoView(e.currentTarget)}
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent [scroll-snap-align:start] data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <SlidersHorizontal className="size-3.5" />
            <span>Custom Pack Builder</span>
            <Badge variant="info" className="text-[10px] px-1.5 py-0">
              Studio
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="storefront"
            onClick={(e) => scrollTabIntoView(e.currentTarget)}
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent [scroll-snap-align:start] data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <QrCode className="size-3.5" />
            <span>Public Storefront & QR</span>
            <Badge variant="purple" className="text-[10px] px-1.5 py-0">
              {storefrontEnabledPacks.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        {/* ═══════════════════════════════════════════════════════════════════
            TAB 1: 93-INDUSTRY GALLERY
           ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="gallery" className="space-y-5">
          <Card>
            <CardContent className="p-4 sm:p-5 space-y-4">
              <search aria-label="Search and filter 93 industrial vertical blueprints">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    refetchCatalog();
                  }}
                  className="space-y-3"
                >
                  <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
                    <div className="relative flex-1 max-w-xl">
                      <Label htmlFor="gallery-search-input" className="sr-only">
                        Search 93 industrial vertical blueprints
                      </Label>
                      <Search
                        aria-hidden="true"
                        className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      />
                      <Input
                        id="gallery-search-input"
                        name="search"
                        type="search"
                        value={gallerySearch}
                        onChange={(e) => setGallerySearch(e.target.value)}
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        enterKeyHint="search"
                        placeholder="Search all 93 industrial verticals by name, slug, or capability (e.g. bakery, dairy, salon, legal, crane)..."
                        className="pl-9"
                      />
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground shrink-0">
                      <span role="status" aria-live="polite" className="font-medium tabular-nums">
                        Showing <strong className="text-foreground">{catalogPacks.length}</strong> of{" "}
                        <strong className="text-foreground">{catalogTotal}</strong> verticals
                      </span>
                      {(gallerySearch.trim() || selectedArchetype !== "all") && (
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          onClick={() => {
                            setGallerySearch("");
                            setSelectedArchetype("all");
                          }}
                        >
                          <X className="size-3" /> Clear
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Archetype Filter Pills */}
                  <div
                    role="group"
                    aria-label="Filter blueprints by archetype"
                    className="flex flex-wrap gap-1.5"
                  >
                    {ARCHETYPE_FILTERS.map((filter) => {
                      const isActive = selectedArchetype === filter.key;
                      const count =
                        filter.key === "all"
                          ? catalogTotal
                          : archetypeCounts[filter.key] ??
                            (filter.key === "tier1_dedicated" ? tier1Count : undefined);
                      const labelText =
                        filter.key === "tier1_dedicated"
                          ? `Tier-1 Dedicated (${count ?? 18})`
                          : filter.label;
                      return (
                        <Button
                          key={filter.key}
                          type="button"
                          size="xs"
                          variant={isActive ? "primary" : "outline"}
                          aria-pressed={isActive}
                          onClick={() => setSelectedArchetype(filter.key)}
                          className="gap-1.5 rounded-full"
                        >
                          <span>{labelText}</span>
                          {filter.key !== "tier1_dedicated" && count !== undefined && (
                            <span
                              className={
                                isActive
                                  ? "rounded-full bg-white/20 px-1.5 text-[10px] tabular-nums"
                                  : "rounded-full bg-muted px-1.5 text-[10px] text-muted-foreground tabular-nums"
                              }
                            >
                              {count}
                            </span>
                          )}
                        </Button>
                      );
                    })}
                  </div>
                </form>
              </search>
            </CardContent>
          </Card>

          {galleryError && (
            <Alert
              variant="destructive"
              onDismiss={() => setGalleryError(null)}
              icon={<ShieldAlert className="size-4" />}
            >
              <AlertTitle>Catalog Action Error</AlertTitle>
              <AlertDescription>{galleryError}</AlertDescription>
            </Alert>
          )}

          {catalogLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, idx) => (
                <Card key={idx} className="p-5 space-y-3 animate-pulse">
                  <div className="h-5 w-2/3 rounded bg-muted" />
                  <div className="h-4 w-full rounded bg-muted" />
                  <div className="h-4 w-4/5 rounded bg-muted" />
                  <div className="h-8 w-full rounded bg-muted mt-4" />
                </Card>
              ))}
            </div>
          ) : catalogPacks.length === 0 ? (
            <Card className="p-8 text-center space-y-3">
              <div className="mx-auto size-11 rounded-xl bg-muted grid place-items-center text-muted-foreground">
                <Search className="size-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-foreground">
                  No matching industrial verticals
                </h3>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Adjust your search query or archetype filter, or compose a bespoke industry
                  blueprint in the Custom Pack Builder.
                </p>
              </div>
              <div className="flex justify-center gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setGallerySearch("");
                    setSelectedArchetype("all");
                  }}
                >
                  Reset Filters
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => setActiveTab("builder")}
                >
                  <Plus className="size-3.5" /> Create Custom Pack
                </Button>
              </div>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {catalogPacks.map((pack) => {
                const ArchIcon = getArchetypeIcon(pack.archetype);
                const isTier1 = pack.deliveryMode === "tier1_dedicated";
                const installedRecord = installedBySlug.get(pack.slug);
                const isInstalled = Boolean(installedRecord);
                const totalStates = pack.entities.reduce((acc, e) => acc + e.stateCount, 0);
                const hasVaultFields = pack.entities.some((e) => e.hasSensitiveFields);
                const isInstallingThis =
                  installPackMutation.isPending && installingSlug === pack.slug;

                return (
                  <Card
                    key={pack.slug}
                    className="flex flex-col justify-between border border-border/80 bg-card hover:border-primary/40 transition-all"
                  >
                    <CardHeader className="p-4 pb-3 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="size-9 rounded-lg bg-primary/10 text-primary grid place-items-center shrink-0">
                            <ArchIcon className="size-4.5" />
                          </div>
                          <div className="min-w-0">
                            <CardTitle className="text-sm font-bold leading-snug truncate">
                              {pack.name}
                            </CardTitle>
                            <p className="text-[11px] font-mono text-muted-foreground truncate">
                              {pack.slug}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          {isTier1 ? (
                            <Badge variant="info" className="text-[10px]">
                              Tier-1 Suite
                            </Badge>
                          ) : isInstalled ? (
                            <Badge variant="success" className="text-[10px] gap-1">
                              <CheckCircle2 className="size-2.5" /> Installed
                            </Badge>
                          ) : (
                            <Badge
                              variant={getArchetypeBadgeVariant(pack.archetype)}
                              className="text-[10px]"
                            >
                              {pack.archetypeLabel}
                            </Badge>
                          )}
                        </div>
                      </div>
                      <CardDescription className="text-xs leading-relaxed line-clamp-2">
                        {pack.headline}
                      </CardDescription>
                    </CardHeader>

                    <CardContent className="px-4 pb-3 space-y-3 flex-1">
                      {/* Entity / State / Storefront / Vault badges */}
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant="outline" className="text-[10px] gap-1 font-normal">
                          <Database className="size-2.5 text-primary" />
                          {pack.entityCount} {pack.entityCount === 1 ? "Entity" : "Entities"}
                        </Badge>
                        <Badge variant="outline" className="text-[10px] gap-1 font-normal">
                          <GitBranch className="size-2.5 text-sky-600" />
                          {totalStates} States
                        </Badge>
                        {pack.storefrontEnabled && (
                          <Badge variant="purple" className="text-[10px] gap-1">
                            <QrCode className="size-2.5" /> QR Storefront
                          </Badge>
                        )}
                        {hasVaultFields && (
                          <Badge variant="warning" className="text-[10px] gap-1">
                            <Lock className="size-2.5" /> Vault AES-256
                          </Badge>
                        )}
                      </div>

                      {/* Entity schemas preview */}
                      <div className="rounded-lg bg-muted/40 border border-border/60 p-2.5 space-y-1.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Declared Schemas & Ledger Binding
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {pack.entities.map((ent) => (
                            <span
                              key={ent.key}
                              className="inline-flex items-center gap-1 rounded bg-background border border-border/70 px-1.5 py-0.5 text-[11px] text-foreground"
                            >
                              <span>{ent.label}</span>
                              <span className="text-[10px] text-muted-foreground tabular-nums">
                                ({ent.fieldCount}f)
                              </span>
                            </span>
                          ))}
                        </div>
                        <div className="text-[10px] font-mono text-muted-foreground truncate pt-0.5">
                          GL: {pack.bindings.accountingRevenueAccount}
                        </div>
                      </div>
                    </CardContent>

                    <CardFooter className="p-4 pt-2 border-t border-border/50 flex items-center gap-2">
                      {isTier1 ? (
                        <Button asChild size="sm" variant="soft" className="w-full">
                          <Link href={pack.dedicatedRoute || "/verticals/healthcare"}>
                            <span>Open Dedicated Suite</span>
                            <ArrowUpRight className="size-3.5" />
                          </Link>
                        </Button>
                      ) : isInstalled ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="success"
                            className="flex-1"
                            onClick={() => openRuntimeForPack(pack.slug)}
                          >
                            <Play className="size-3.5" />
                            <span>Open Runtime</span>
                            {installedRecord && installedRecord.totalRecords > 0 && (
                              <span className="rounded bg-white/20 px-1.5 text-[10px] tabular-nums">
                                {installedRecord.totalRecords}
                              </span>
                            )}
                          </Button>
                          {pack.storefrontEnabled && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              aria-label={`Open Public QR Storefront for ${pack.name}`}
                              onClick={() => openStorefrontForPack(pack.slug)}
                            >
                              <QrCode className="size-3.5" />
                            </Button>
                          )}
                        </>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          className="w-full"
                          disabled={isInstallingThis}
                          onClick={() => installPackMutation.mutate(pack.slug)}
                        >
                          {isInstallingThis ? (
                            <>
                              <Loader2 className="size-3.5 animate-spin" />
                              <span>Installing Pack...</span>
                            </>
                          ) : (
                            <>
                              <Download className="size-3.5" />
                              <span>Install Pack</span>
                            </>
                          )}
                        </Button>
                      )}
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════
            TAB 2: INSTALLED PACK RUNTIME
           ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="runtime" className="space-y-5">
          {installedLoading ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              <Loader2 className="size-5 animate-spin inline mr-2" />
              Loading installed vertical packs...
            </Card>
          ) : installedPacks.length === 0 ? (
            <Card className="p-8 text-center space-y-4">
              <div className="mx-auto size-12 rounded-xl bg-primary/10 text-primary grid place-items-center">
                <Blocks className="size-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-foreground">
                  No composable vertical packs installed yet
                </h3>
                <p className="text-xs text-muted-foreground max-w-lg mx-auto">
                  Install any of the 75 long-tail composable industry blueprints in one click from
                  the 93-Industry Gallery, or publish your own custom entity schema in Custom Pack
                  Builder.
                </p>
              </div>
              <div className="flex justify-center gap-2 flex-wrap">
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => setActiveTab("gallery")}
                >
                  <Layers className="size-3.5" /> Browse 93-Industry Gallery
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveTab("builder")}
                >
                  <Plus className="size-3.5" /> Author Custom Pack
                </Button>
              </div>
            </Card>
          ) : (
            <>
              {/* Installed Pack & Entity Switcher */}
              <Card>
                <CardContent className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                      <div className="space-y-1.5">
                        <Label htmlFor="runtime-pack-select" className="text-xs font-semibold">
                          Installed Vertical Pack
                        </Label>
                        <Select
                          value={activePack?.slug || ""}
                          onValueChange={(slug) => {
                            setSelectedPackSlug(slug);
                            const nextPack = installedBySlug.get(slug);
                            if (nextPack?.entities?.[0]?.key) {
                              setSelectedEntityKey(nextPack.entities[0].key);
                            }
                            setRecordStateFilter("__all__");
                            setRecordSearch("");
                            setLastPostingPreview(null);
                          }}
                        >
                          <SelectTrigger id="runtime-pack-select">
                            <SelectValue placeholder="Choose installed vertical pack" />
                          </SelectTrigger>
                          <SelectContent>
                            {installedPacks.map((p) => (
                              <SelectItem key={p.slug} value={p.slug}>
                                {p.name} ({p.totalRecords} records · {p.source})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Declared Entities</Label>
                        <div className="flex flex-wrap gap-1.5">
                          {(activePack?.entities || []).map((entity) => {
                            const isSelected = activeEntity?.key === entity.key;
                            const count = activePack?.recordCounts?.[entity.key] ?? 0;
                            return (
                              <Button
                                key={entity.key}
                                type="button"
                                size="sm"
                                variant={isSelected ? "primary" : "outline"}
                                aria-pressed={isSelected}
                                onClick={() => {
                                  setSelectedEntityKey(entity.key);
                                  setRecordStateFilter("__all__");
                                }}
                                className="gap-1.5"
                              >
                                <Database className="size-3.5" />
                                <span>{entity.pluralLabel || entity.label}</span>
                                <span
                                  className={
                                    isSelected
                                      ? "rounded bg-white/20 px-1.5 text-[10px] tabular-nums"
                                      : "rounded bg-muted px-1.5 text-[10px] text-muted-foreground tabular-nums"
                                  }
                                >
                                  {count}
                                </span>
                              </Button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        disabled={!activeEntity}
                        onClick={handleOpenNewRecordModal}
                      >
                        <Plus className="size-3.5" /> New Record
                      </Button>
                      {activePack?.storefront?.enabled && (
                        <Button
                          type="button"
                          size="sm"
                          variant="soft"
                          onClick={() => openStorefrontForPack(activePack.slug)}
                        >
                          <QrCode className="size-3.5" /> QR Storefront
                        </Button>
                      )}
                      {activePack && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="text-rose-600 border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-700"
                          onClick={() => {
                            setUninstallError(null);
                            setUninstallTarget(activePack);
                          }}
                        >
                          <Trash2 className="size-3.5" /> Uninstall Pack
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Active Pack & Entity Schema / State-Machine / HRMS+GL Bindings Strip */}
                  {activePack && activeEntity && (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 pt-2 border-t border-border/60">
                      {/* Entity Schema Pills */}
                      <div className="rounded-lg border border-border/70 bg-muted/25 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                            <Database className="size-3.5 text-primary" />
                            Schema Fields ({activeEntity.fields.length})
                          </span>
                          {activeEntity.priceField && (
                            <Badge variant="soft" className="text-[10px] gap-1">
                              <Calculator className="size-2.5" />
                              {activeEntity.priceField}
                              {activeEntity.quantityField ? ` x ${activeEntity.quantityField}` : ""}
                            </Badge>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {activeEntity.fields.map((f) => (
                            <Badge
                              key={f.key}
                              variant={f.sensitive ? "warning" : f.type === "employee_ref" ? "info" : "outline"}
                              className="text-[10px] gap-1 font-normal"
                            >
                              {f.sensitive && <Lock className="size-2.5" />}
                              {f.type === "employee_ref" && <UserCheck className="size-2.5" />}
                              <span className="font-medium">{f.label}</span>
                              <span className="font-mono opacity-75">:{f.type}</span>
                              {f.required && <span className="text-rose-600 font-bold">*</span>}
                            </Badge>
                          ))}
                        </div>
                      </div>

                      {/* State-Machine Flow Strip */}
                      <div className="rounded-lg border border-border/70 bg-muted/25 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                            <GitBranch className="size-3.5 text-sky-600" />
                            State Machine Flow
                          </span>
                          <Badge variant="outline" className="text-[10px] font-mono">
                            Start: {activeEntity.stateMachine.initialState}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {activeEntity.stateMachine.states.map((st, idx) => {
                            const isAutoInv = activePack.bindings.autoInvoiceOnStates.includes(st);
                            const isTerminal = activeEntity.stateMachine.terminalStates?.includes(st);
                            return (
                              <div key={st} className="inline-flex items-center gap-1">
                                <Badge
                                  variant={getStateBadgeVariant(
                                    st,
                                    activeEntity.stateMachine.terminalStates,
                                    activePack.bindings.autoInvoiceOnStates
                                  )}
                                  className="text-[10px] gap-1"
                                >
                                  <span>{formatStateLabel(st)}</span>
                                  {isAutoInv && <Receipt className="size-2.5" />}
                                  {isTerminal && <span className="opacity-70">(end)</span>}
                                </Badge>
                                {idx < activeEntity.stateMachine.states.length - 1 && (
                                  <ArrowRight className="size-3 text-muted-foreground/70" />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* HRMS & Accounting Ledger Bindings */}
                      <div className="rounded-lg border border-border/70 bg-muted/25 p-3 space-y-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                          <Landmark className="size-3.5 text-emerald-600" />
                          HRMS & Accounting Bindings
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant="info" className="text-[10px] gap-1">
                            <UserCheck className="size-2.5" />
                            HRMS Field: {activePack.bindings.hrmsEmployeeField || "Unbound"}
                          </Badge>
                          <Badge variant="success" className="text-[10px] gap-1 font-mono">
                            <Landmark className="size-2.5" />
                            Rev: {activePack.bindings.accountingRevenueAccount}
                          </Badge>
                          <Badge variant="outline" className="text-[10px] gap-1 font-mono">
                            Exp: {activePack.bindings.accountingExpenseAccount}
                          </Badge>
                          <Badge variant="purple" className="text-[10px] gap-1">
                            <Receipt className="size-2.5" />
                            Auto-Invoice:{" "}
                            {activePack.bindings.autoInvoiceOnStates.length > 0
                              ? activePack.bindings.autoInvoiceOnStates.join(", ")
                              : "Manual"}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Auto-Invoice Accounting Posting Preview Banner */}
              {lastPostingPreview && (
                <Alert
                  variant="border-success"
                  onDismiss={() => setLastPostingPreview(null)}
                  icon={<Receipt className="size-4 text-emerald-600" />}
                >
                  <AlertTitle>
                    Accounting Auto-Invoice Posting Preview Generated ({lastPostingPreview.referenceCode})
                  </AlertTitle>
                  <AlertDescription className="space-y-1.5">
                    <p>{lastPostingPreview.memo}</p>
                    <div className="flex flex-wrap gap-2 pt-1 font-mono text-[11px]">
                      <Badge variant="success" className="tabular-nums">
                        Amount: {lastPostingPreview.currency} {lastPostingPreview.amount}
                      </Badge>
                      <Badge variant="outline">DR {lastPostingPreview.debitAccount}</Badge>
                      <Badge variant="outline">CR {lastPostingPreview.creditAccount}</Badge>
                      <Badge variant="soft">Trigger: {lastPostingPreview.triggerState}</Badge>
                    </div>
                  </AlertDescription>
                </Alert>
              )}

              {/* Entity Records Table */}
              {activePack && activeEntity && (
                <Card>
                  <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <Database className="size-4 text-primary" />
                        <span>
                          {activePack.name} — {activeEntity.pluralLabel || activeEntity.label}
                        </span>
                      </CardTitle>
                      <CardDescription>
                        Sensitive fields are encrypted in AES-256-GCM Vault and strictly masked in
                        this table. Advance workflow states to enforce transitions and emit
                        accounting postings.
                      </CardDescription>
                    </div>
                    <search
                      aria-label="Filter entity records"
                      className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                    >
                      <div className="relative">
                        <Label htmlFor="runtime-record-search" className="sr-only">
                          Search entity records
                        </Label>
                        <Search
                          aria-hidden="true"
                          className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        />
                        <Input
                          id="runtime-record-search"
                          type="search"
                          value={recordSearch}
                          onChange={(e) => setRecordSearch(e.target.value)}
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          placeholder="Filter by code or value..."
                          className="h-8 pl-8 text-xs w-full sm:w-48"
                        />
                      </div>
                      <Select value={recordStateFilter} onValueChange={setRecordStateFilter}>
                        <SelectTrigger
                          aria-label="Filter records by state"
                          className="h-8 text-xs w-full sm:w-40"
                        >
                          <SelectValue placeholder="All States" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__all__">All States</SelectItem>
                          {activeEntity.stateMachine.states.map((st) => (
                            <SelectItem key={st} value={st}>
                              {formatStateLabel(st)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </search>
                  </CardHeader>

                  <CardContent>
                    <div
                      tabIndex={0}
                      role="region"
                      aria-label={`${activeEntity.pluralLabel || activeEntity.label} runtime records table`}
                      className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <table className="w-full text-sm border-separate border-spacing-0">
                        <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                          <tr>
                            <th
                              scope="col"
                              className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80"
                            >
                              Code & Source
                            </th>
                            <th
                              scope="col"
                              className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80"
                            >
                              Workflow State
                            </th>
                            <th
                              scope="col"
                              className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80"
                            >
                              Record Fields & Vault Masks
                            </th>
                            <th
                              scope="col"
                              className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80"
                            >
                              HRMS & Billing
                            </th>
                            <th
                              scope="col"
                              className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80"
                            >
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {recordsLoading ? (
                            <tr>
                              <td colSpan={5} className="p-8 text-center text-muted-foreground">
                                <Loader2 className="size-4 animate-spin inline mr-2" />
                                Loading {activeEntity.pluralLabel || activeEntity.label}...
                              </td>
                            </tr>
                          ) : entityRecords.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="p-8 text-center space-y-2">
                                <p className="text-sm font-medium text-foreground">
                                  No {activeEntity.pluralLabel || activeEntity.label} found
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  Create your first schema-validated record or test intake via the
                                  Public Storefront & QR tab.
                                </p>
                                <div className="pt-2">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="primary"
                                    onClick={handleOpenNewRecordModal}
                                  >
                                    <Plus className="size-3.5" /> New {activeEntity.label}
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          ) : (
                            entityRecords.map((rec) => {
                              const dataEntries = Object.entries(rec.data || {});
                              const maskedEntries = Object.entries(rec.maskedSensitiveFields || {});
                              const allowedNext =
                                activeEntity.stateMachine.transitions[rec.currentState] || [];
                              return (
                                <tr
                                  key={rec.id}
                                  className="hover:bg-muted/40 transition-colors align-top"
                                >
                                  <th scope="row" className="p-3 text-left font-normal whitespace-nowrap">
                                    <div className="font-mono text-xs font-bold text-foreground">
                                      {rec.code}
                                    </div>
                                    <div className="flex items-center gap-1.5 mt-1">
                                      <Badge
                                        variant={
                                          rec.source === "public_storefront" ? "purple" : "outline"
                                        }
                                        className="text-[10px] px-1.5 py-0"
                                      >
                                        {rec.source === "public_storefront"
                                          ? "Public QR"
                                          : "Workspace"}
                                      </Badge>
                                    </div>
                                    <div className="text-[10px] text-muted-foreground mt-1">
                                      {formatDateDisplay(rec.createdAt)}
                                    </div>
                                  </th>

                                  <td className="p-3 whitespace-nowrap">
                                    <Badge
                                      variant={getStateBadgeVariant(
                                        rec.currentState,
                                        activeEntity.stateMachine.terminalStates,
                                        activePack.bindings.autoInvoiceOnStates
                                      )}
                                      className="text-xs"
                                    >
                                      {formatStateLabel(rec.currentState)}
                                    </Badge>
                                    <div className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1">
                                      <History className="size-3" />
                                      <span>
                                        {rec.stateHistory?.length || 1} transition
                                        {(rec.stateHistory?.length || 1) === 1 ? "" : "s"}
                                      </span>
                                    </div>
                                    {allowedNext.length > 0 ? (
                                      <div className="text-[10px] text-muted-foreground mt-0.5">
                                        Next: {allowedNext.map(formatStateLabel).join(", ")}
                                      </div>
                                    ) : (
                                      <div className="text-[10px] text-muted-foreground mt-0.5">
                                        Terminal state
                                      </div>
                                    )}
                                  </td>

                                  <td className="p-3 max-w-md">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs">
                                      {dataEntries.slice(0, 6).map(([k, v]) => {
                                        const fieldMeta = activeEntity.fields.find(
                                          (f) => f.key === k
                                        );
                                        return (
                                          <div key={k} className="truncate">
                                            <span className="text-muted-foreground">
                                              {fieldMeta?.label || k}:{" "}
                                            </span>
                                            <span className="font-medium text-foreground">
                                              {typeof v === "boolean" ? (v ? "Yes" : "No") : String(v)}
                                            </span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                    {maskedEntries.length > 0 && (
                                      <div className="flex flex-wrap gap-1.5 mt-2">
                                        {maskedEntries.map(([k, maskedVal]) => (
                                          <Badge
                                            key={k}
                                            variant="warning"
                                            className="text-[10px] gap-1 font-mono"
                                          >
                                            <Lock className="size-2.5" />
                                            <span>
                                              {k}: {maskedVal}
                                            </span>
                                          </Badge>
                                        ))}
                                      </div>
                                    )}
                                  </td>

                                  <td className="p-3 text-right whitespace-nowrap">
                                    {rec.computedTotal !== null && (
                                      <div className="text-sm font-bold tabular-nums text-foreground">
                                        {rec.accountingBinding?.currency || "USD"}{" "}
                                        {rec.computedTotal}
                                      </div>
                                    )}
                                    {rec.hrmsBinding?.linked && (
                                      <div className="mt-1 flex justify-end">
                                        <Badge variant="info" className="text-[10px] gap-1">
                                          <UserCheck className="size-2.5" />
                                          {rec.hrmsBinding.employeeRef}
                                        </Badge>
                                      </div>
                                    )}
                                    {rec.accountingPostings && rec.accountingPostings.length > 0 && (
                                      <div className="mt-1 flex justify-end">
                                        <Badge variant="success" className="text-[10px] gap-1">
                                          <Receipt className="size-2.5" />
                                          GL Posted ({rec.accountingPostings.length})
                                        </Badge>
                                      </div>
                                    )}
                                  </td>

                                  <td className="p-3 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center justify-end gap-1.5">
                                      <Button
                                        type="button"
                                        size="xs"
                                        variant="soft"
                                        onClick={() => handleOpenTransitionModal(rec)}
                                      >
                                        <GitBranch className="size-3" />
                                        <span>Advance State</span>
                                      </Button>
                                      {rec.hasSensitiveFields && (
                                        <Button
                                          type="button"
                                          size="xs"
                                          variant="outline"
                                          onClick={() => handleOpenSensitiveModal(rec)}
                                        >
                                          <Lock className="size-3 text-amber-600" />
                                          <span>Vault</span>
                                        </Button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════
            TAB 3: CUSTOM PACK BUILDER
           ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="builder" className="space-y-5">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
            <form
              onSubmit={handleSubmitCustomPack}
              noValidate
              aria-labelledby="custom-pack-builder-heading"
              className="xl:col-span-2 space-y-5"
            >
              <Card>
                <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <CardTitle id="custom-pack-builder-heading" className="text-base flex items-center gap-2">
                      <SlidersHorizontal className="size-4 text-primary" />
                      Declarative Custom Vertical Pack Authoring
                    </CardTitle>
                    <CardDescription>
                      Compose a tenant-scoped vertical pack with typed entity schemas, AES-256-GCM
                      Vault fields, strict state-machine transitions, GL accounts, and optional QR
                      storefront.
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={loadSampleTemplate}
                  >
                    <Sparkles className="size-3.5 text-primary" /> Load Sample Template
                  </Button>
                </CardHeader>

                <CardContent className="space-y-6">
                  {customSubmitError && (
                    <Alert
                      variant="destructive"
                      aria-live="assertive"
                      icon={<ShieldAlert className="size-4" />}
                    >
                      <AlertTitle>Schema Validation Failed</AlertTitle>
                      <AlertDescription className="space-y-1">
                        <p>{customSubmitError.message}</p>
                        {customSubmitError.violations && customSubmitError.violations.length > 1 && (
                          <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                            {customSubmitError.violations.map((v, i) => (
                              <li key={i}>{v}</li>
                            ))}
                          </ul>
                        )}
                      </AlertDescription>
                    </Alert>
                  )}

                  {/* Fieldset 1: Pack Identity */}
                  <fieldset className="space-y-3 rounded-xl border border-border/70 p-4">
                    <legend className="px-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      1. Pack Identity & Archetype
                    </legend>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="cp-slug" className="text-xs font-semibold">
                          Pack Slug <span className="text-rose-600">*</span>
                        </Label>
                        <Input
                          id="cp-slug"
                          name="slug"
                          value={customSlug}
                          onChange={(e) => setCustomSlug(e.target.value)}
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          required
                          aria-invalid={
                            !SLUG_REGEX.test(customSlug.trim().toLowerCase()) ||
                            FORBIDDEN_KEYS.has(customSlug.trim().toLowerCase())
                          }
                          placeholder="e.g. drone-survey-ops"
                        />
                        <p className="text-[11px] text-muted-foreground">
                          Lowercase kebab-case (2-100 chars, e.g. solar-farm-ops).
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="cp-name" className="text-xs font-semibold">
                          Display Name <span className="text-rose-600">*</span>
                        </Label>
                        <Input
                          id="cp-name"
                          name="name"
                          value={customName}
                          onChange={(e) => setCustomName(e.target.value)}
                          required
                          aria-invalid={!customName.trim()}
                          placeholder="Solar Farm & Inverter Operations"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="cp-archetype" className="text-xs font-semibold">
                          Archetype Classification
                        </Label>
                        <Select
                          value={customArchetype}
                          onValueChange={(v) => setCustomArchetype(v as ComposableArchetype)}
                        >
                          <SelectTrigger id="cp-archetype">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {COMPOSABLE_ARCHETYPES.map((arch) => (
                              <SelectItem key={arch} value={arch}>
                                {ARCHETYPE_LABELS[arch]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="cp-tags" className="text-xs font-semibold">
                          Discovery Tags (comma-separated)
                        </Label>
                        <Input
                          id="cp-tags"
                          name="tags"
                          value={customTagsText}
                          onChange={(e) => setCustomTagsText(e.target.value)}
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          placeholder="solar, energy, inspection"
                        />
                      </div>

                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="cp-headline" className="text-xs font-semibold">
                          Headline Summary
                        </Label>
                        <Textarea
                          id="cp-headline"
                          name="headline"
                          rows={2}
                          value={customHeadline}
                          onChange={(e) => setCustomHeadline(e.target.value)}
                          placeholder="Describe the vertical workflows, billing rules, and storefront intake..."
                        />
                      </div>
                    </div>
                  </fieldset>

                  {/* Fieldset 2: Entity Schema & Typed Fields */}
                  <fieldset className="space-y-4 rounded-xl border border-border/70 p-4">
                    <legend className="px-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      2. Primary Entity Schema & Typed Fields
                    </legend>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="cp-entity-key" className="text-xs font-semibold">
                          Entity Key <span className="text-rose-600">*</span>
                        </Label>
                        <Input
                          id="cp-entity-key"
                          value={customEntityKey}
                          onChange={(e) => setCustomEntityKey(e.target.value)}
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          placeholder="inspection_order"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="cp-entity-label" className="text-xs font-semibold">
                          Singular Label <span className="text-rose-600">*</span>
                        </Label>
                        <Input
                          id="cp-entity-label"
                          value={customEntityLabel}
                          onChange={(e) => setCustomEntityLabel(e.target.value)}
                          placeholder="Site Inspection"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="cp-entity-plural" className="text-xs font-semibold">
                          Plural Label
                        </Label>
                        <Input
                          id="cp-entity-plural"
                          value={customPluralLabel}
                          onChange={(e) => setCustomPluralLabel(e.target.value)}
                          placeholder="Site Inspections"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="cp-code-prefix" className="text-xs font-semibold">
                          Code Prefix
                        </Label>
                        <Input
                          id="cp-code-prefix"
                          value={customCodePrefix}
                          maxLength={6}
                          onChange={(e) => setCustomCodePrefix(e.target.value.toUpperCase())}
                          autoCorrect="off"
                          autoCapitalize="characters"
                          spellCheck={false}
                          placeholder="VP"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="cp-price-field" className="text-xs font-semibold">
                          Decimal.js Price Field (optional)
                        </Label>
                        <Select
                          value={customPriceField || "__none__"}
                          onValueChange={setCustomPriceField}
                        >
                          <SelectTrigger id="cp-price-field">
                            <SelectValue placeholder="None" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__none__">None</SelectItem>
                            {numericFieldOptions.map((f) => (
                              <SelectItem key={f.id} value={f.key}>
                                {f.label} ({f.key} : {f.type})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="cp-qty-field" className="text-xs font-semibold">
                          Quantity Multiplier Field (optional)
                        </Label>
                        <Select
                          value={customQuantityField || "__none__"}
                          onValueChange={setCustomQuantityField}
                        >
                          <SelectTrigger id="cp-qty-field">
                            <SelectValue placeholder="None (defaults to 1)" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__none__">None (defaults to 1)</SelectItem>
                            {numericFieldOptions.map((f) => (
                              <SelectItem key={f.id} value={f.key}>
                                {f.label} ({f.key} : {f.type})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Dynamic Field Rows */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">
                          Declared Fields ({customFields.length})
                        </span>
                        <Button
                          type="button"
                          size="xs"
                          variant="soft"
                          onClick={addCustomField}
                        >
                          <Plus className="size-3.5" /> Add Field
                        </Button>
                      </div>

                      <div className="space-y-2.5">
                        {customFields.map((field, idx) => (
                          <div
                            key={field.id}
                            className="rounded-lg border border-border/70 bg-muted/20 p-3 space-y-2.5"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                              <div className="sm:col-span-3 space-y-1">
                                <Label
                                  htmlFor={`bf-key-${field.id}`}
                                  className="text-[11px] font-semibold"
                                >
                                  Key #{idx + 1}
                                </Label>
                                <Input
                                  id={`bf-key-${field.id}`}
                                  value={field.key}
                                  onChange={(e) =>
                                    updateCustomField(field.id, { key: e.target.value })
                                  }
                                  autoCorrect="off"
                                  autoCapitalize="none"
                                  spellCheck={false}
                                  className="h-8 text-xs font-mono"
                                  placeholder="fieldKey"
                                />
                              </div>

                              <div className="sm:col-span-4 space-y-1">
                                <Label
                                  htmlFor={`bf-label-${field.id}`}
                                  className="text-[11px] font-semibold"
                                >
                                  Label
                                </Label>
                                <Input
                                  id={`bf-label-${field.id}`}
                                  value={field.label}
                                  onChange={(e) =>
                                    updateCustomField(field.id, { label: e.target.value })
                                  }
                                  className="h-8 text-xs"
                                  placeholder="Field display label"
                                />
                              </div>

                              <div className="sm:col-span-3 space-y-1">
                                <Label
                                  htmlFor={`bf-type-${field.id}`}
                                  className="text-[11px] font-semibold"
                                >
                                  Data Type
                                </Label>
                                <Select
                                  value={field.type}
                                  onValueChange={(nextType) =>
                                    updateCustomField(field.id, {
                                      type: nextType as VerticalPackFieldType,
                                    })
                                  }
                                >
                                  <SelectTrigger id={`bf-type-${field.id}`} className="h-8 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {VERTICAL_PACK_FIELD_TYPES.map((t) => (
                                      <SelectItem key={t} value={t}>
                                        {t}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>

                              <div className="sm:col-span-2 flex justify-end">
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="ghost"
                                  className="text-rose-600 hover:text-rose-700 hover:bg-rose-500/10"
                                  aria-label={`Remove field ${field.label || field.key}`}
                                  onClick={() => removeCustomField(field.id)}
                                >
                                  <Trash2 className="size-3.5" /> Remove
                                </Button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {field.type === "enum" && (
                                <div className="space-y-1">
                                  <Label
                                    htmlFor={`bf-enum-${field.id}`}
                                    className="text-[11px] font-semibold"
                                  >
                                    Enum Options (comma-separated)
                                  </Label>
                                  <Input
                                    id={`bf-enum-${field.id}`}
                                    value={field.enumOptionsText}
                                    onChange={(e) =>
                                      updateCustomField(field.id, {
                                        enumOptionsText: e.target.value,
                                      })
                                    }
                                    autoCorrect="off"
                                    autoCapitalize="none"
                                    spellCheck={false}
                                    className="h-8 text-xs font-mono"
                                    placeholder="option_a, option_b, option_c"
                                  />
                                </div>
                              )}
                              <div className="space-y-1">
                                <Label
                                  htmlFor={`bf-def-${field.id}`}
                                  className="text-[11px] font-semibold"
                                >
                                  Default Value (optional)
                                </Label>
                                <Input
                                  id={`bf-def-${field.id}`}
                                  value={field.defaultValue}
                                  onChange={(e) =>
                                    updateCustomField(field.id, { defaultValue: e.target.value })
                                  }
                                  className="h-8 text-xs"
                                  placeholder="Optional default"
                                />
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-4 pt-1">
                              <div className="flex items-center gap-2">
                                <Switch
                                  id={`bf-req-${field.id}`}
                                  checked={field.required}
                                  onCheckedChange={(checked) =>
                                    updateCustomField(field.id, { required: checked })
                                  }
                                />
                                <Label
                                  htmlFor={`bf-req-${field.id}`}
                                  className="text-xs cursor-pointer"
                                >
                                  Required
                                </Label>
                              </div>
                              <div className="flex items-center gap-2">
                                <Switch
                                  id={`bf-sens-${field.id}`}
                                  checked={field.sensitive}
                                  onCheckedChange={(checked) =>
                                    updateCustomField(field.id, {
                                      sensitive: checked,
                                      ...(checked ? { publicBookingVisible: false } : {}),
                                    })
                                  }
                                />
                                <Label
                                  htmlFor={`bf-sens-${field.id}`}
                                  className="text-xs cursor-pointer flex items-center gap-1"
                                >
                                  <Lock className="size-3 text-amber-600" />
                                  Vault Sensitive (AES-256)
                                </Label>
                              </div>
                              <div className="flex items-center gap-2">
                                <Switch
                                  id={`bf-pub-${field.id}`}
                                  checked={
                                    field.publicBookingVisible &&
                                    !field.sensitive &&
                                    field.type !== "employee_ref"
                                  }
                                  disabled={field.sensitive || field.type === "employee_ref"}
                                  onCheckedChange={(checked) =>
                                    updateCustomField(field.id, { publicBookingVisible: checked })
                                  }
                                />
                                <Label
                                  htmlFor={`bf-pub-${field.id}`}
                                  className="text-xs cursor-pointer text-muted-foreground"
                                >
                                  Public Booking Visible
                                </Label>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </fieldset>

                  {/* Fieldset 3: Declarative State Machine */}
                  <fieldset className="space-y-4 rounded-xl border border-border/70 p-4">
                    <legend className="px-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      3. Declarative State Machine Graph
                    </legend>
                    <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-end">
                      <div className="flex-1 space-y-1.5">
                        <Label htmlFor="cp-add-state" className="text-xs font-semibold">
                          Add Lifecycle State
                        </Label>
                        <Input
                          id="cp-add-state"
                          value={newStateDraft}
                          onChange={(e) => setNewStateDraft(e.target.value)}
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          placeholder="e.g. awaiting_qa"
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                              e.preventDefault();
                              addCustomState();
                            }
                          }}
                        />
                      </div>
                      <Button type="button" size="sm" variant="outline" onClick={addCustomState}>
                        <Plus className="size-3.5" /> Add State
                      </Button>
                      <div className="sm:w-52 space-y-1.5">
                        <Label htmlFor="cp-init-state" className="text-xs font-semibold">
                          Initial State <span className="text-rose-600">*</span>
                        </Label>
                        <Select value={customInitialState} onValueChange={setCustomInitialState}>
                          <SelectTrigger id="cp-init-state">
                            <SelectValue placeholder="Initial state" />
                          </SelectTrigger>
                          <SelectContent>
                            {customStates.map((st) => (
                              <SelectItem key={st} value={st}>
                                {formatStateLabel(st)} ({st})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {customStates.map((st) => (
                        <Badge key={st} variant="soft" className="gap-1.5 py-1 px-2 text-xs">
                          <span className="font-mono">{st}</span>
                          {customInitialState === st && (
                            <span className="text-[10px] opacity-80">(initial)</span>
                          )}
                          <button
                            type="button"
                            aria-label={`Remove state ${st}`}
                            onClick={() => removeCustomState(st)}
                            className="hover:text-rose-600 cursor-pointer"
                          >
                            <X className="size-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>

                    {/* Transitions Matrix */}
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-foreground">
                        Allowed Transitions Matrix (strictly enforced via HTTP 422)
                      </div>
                      <div className="space-y-2">
                        {customStates.map((fromState) => {
                          const currentTargets = customTransitions[fromState] || [];
                          const isTerminal = customTerminalStates.includes(fromState);
                          return (
                            <div
                              key={fromState}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/20 p-2.5"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Badge variant="outline" className="font-mono text-xs shrink-0">
                                  {fromState}
                                </Badge>
                                <ArrowRight className="size-3.5 text-muted-foreground shrink-0" />
                                <div className="flex flex-wrap gap-1">
                                  {customStates
                                    .filter((t) => t !== fromState)
                                    .map((toState) => {
                                      const enabled = currentTargets.includes(toState);
                                      return (
                                        <Button
                                          key={toState}
                                          type="button"
                                          size="xs"
                                          variant={enabled ? "primary" : "outline"}
                                          aria-pressed={enabled}
                                          onClick={() => toggleTransitionEdge(fromState, toState)}
                                          className="h-6 px-2 text-[11px] font-mono"
                                        >
                                          {toState}
                                        </Button>
                                      );
                                    })}
                                </div>
                              </div>
                              <Button
                                type="button"
                                size="xs"
                                variant={isTerminal ? "soft" : "ghost"}
                                aria-pressed={isTerminal}
                                onClick={() =>
                                  toggleStateListMembership(fromState, setCustomTerminalStates)
                                }
                                className={
                                  isTerminal
                                    ? "h-6 text-[10px] bg-sky-500/15 text-sky-700 dark:text-sky-400 border border-sky-500/30 shrink-0"
                                    : "h-6 text-[10px] text-muted-foreground shrink-0"
                                }
                              >
                                {isTerminal ? "Terminal State" : "Mark Terminal"}
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </fieldset>

                  {/* Fieldset 4: HRMS & Accounting Bindings */}
                  <fieldset className="space-y-3 rounded-xl border border-border/70 p-4">
                    <legend className="px-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      4. HRMS & Accounting Ledger Bindings
                    </legend>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="cp-hrms-field" className="text-xs font-semibold">
                          HRMS Employee Field
                        </Label>
                        <Select
                          value={customHrmsField || "__none__"}
                          onValueChange={setCustomHrmsField}
                        >
                          <SelectTrigger id="cp-hrms-field">
                            <SelectValue placeholder="None" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__none__">None</SelectItem>
                            {employeeRefFieldOptions.map((f) => (
                              <SelectItem key={f.id} value={f.key}>
                                {f.label} ({f.key})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="cp-rev-gl" className="text-xs font-semibold">
                          Revenue GL Account <span className="text-rose-600">*</span>
                        </Label>
                        <Input
                          id="cp-rev-gl"
                          value={customRevenueAccount}
                          onChange={(e) => setCustomRevenueAccount(e.target.value)}
                          autoCorrect="off"
                          autoCapitalize="characters"
                          spellCheck={false}
                          className="font-mono text-xs"
                          placeholder="4100-VERTICAL-REVENUE"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="cp-exp-gl" className="text-xs font-semibold">
                          Expense GL Account <span className="text-rose-600">*</span>
                        </Label>
                        <Input
                          id="cp-exp-gl"
                          value={customExpenseAccount}
                          onChange={(e) => setCustomExpenseAccount(e.target.value)}
                          autoCorrect="off"
                          autoCapitalize="characters"
                          spellCheck={false}
                          className="font-mono text-xs"
                          placeholder="5100-VERTICAL-DIRECT-COST"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-foreground block">
                        Auto-Invoice Trigger States
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {customStates.map((st) => {
                          const active = customAutoInvoiceStates.includes(st);
                          return (
                            <Button
                              key={st}
                              type="button"
                              size="xs"
                              variant={active ? "success" : "outline"}
                              aria-pressed={active}
                              onClick={() =>
                                toggleStateListMembership(st, setCustomAutoInvoiceStates)
                              }
                              className="gap-1 font-mono"
                            >
                              <Receipt className="size-3" />
                              <span>{st}</span>
                            </Button>
                          );
                        })}
                      </div>
                    </div>
                  </fieldset>

                  {/* Fieldset 5: Storefront & QR Template */}
                  <fieldset className="space-y-3 rounded-xl border border-border/70 p-4">
                    <legend className="px-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      5. Public Storefront & QR Booking Intake
                    </legend>
                    <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/25 border border-border/60 p-3">
                      <div>
                        <Label
                          htmlFor="cp-sf-enabled"
                          className="text-xs font-semibold cursor-pointer"
                        >
                          Enable Public QR Storefront
                        </Label>
                        <p className="text-[11px] text-muted-foreground">
                          Exposes a public booking endpoint with zero PII, secrets, or internal GL
                          codes.
                        </p>
                      </div>
                      <Switch
                        id="cp-sf-enabled"
                        checked={customStorefrontEnabled}
                        onCheckedChange={setCustomStorefrontEnabled}
                      />
                    </div>

                    {customStorefrontEnabled && (
                      <div className="space-y-3 pt-1">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="space-y-1.5">
                            <Label htmlFor="cp-sf-title" className="text-xs font-semibold">
                              Storefront Title
                            </Label>
                            <Input
                              id="cp-sf-title"
                              value={customStorefrontTitle}
                              onChange={(e) => setCustomStorefrontTitle(e.target.value)}
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="cp-sf-cta" className="text-xs font-semibold">
                              CTA Button Label
                            </Label>
                            <Input
                              id="cp-sf-cta"
                              value={customStorefrontCta}
                              onChange={(e) => setCustomStorefrontCta(e.target.value)}
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="cp-sf-curr" className="text-xs font-semibold">
                              ISO Currency (3 chars)
                            </Label>
                            <Input
                              id="cp-sf-curr"
                              maxLength={3}
                              value={customStorefrontCurrency}
                              onChange={(e) =>
                                setCustomStorefrontCurrency(e.target.value.toUpperCase())
                              }
                              autoCorrect="off"
                              autoCapitalize="characters"
                              spellCheck={false}
                              className="font-mono"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="cp-sf-tagline" className="text-xs font-semibold">
                            Storefront Tagline
                          </Label>
                          <Input
                            id="cp-sf-tagline"
                            value={customStorefrontTagline}
                            onChange={(e) => setCustomStorefrontTagline(e.target.value)}
                          />
                        </div>

                        {/* Storefront Catalog Packages */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold">
                              Public Storefront Packages ({customCatalogItems.length})
                            </span>
                            <Button
                              type="button"
                              size="xs"
                              variant="soft"
                              onClick={() =>
                                setCustomCatalogItems((prev) => [
                                  ...prev,
                                  {
                                    id: `item-${Date.now()}`,
                                    name: `Service Package ${prev.length + 1}`,
                                    description: "Standard service tier",
                                    price: "150.00",
                                    unit: "booking",
                                  },
                                ])
                              }
                            >
                              <Plus className="size-3" /> Add Package
                            </Button>
                          </div>
                          {customCatalogItems.map((item) => (
                            <div
                              key={item.id}
                              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-lg border border-border/60 bg-muted/20 p-2.5"
                            >
                              <Input
                                aria-label="Package name"
                                value={item.name}
                                onChange={(e) =>
                                  setCustomCatalogItems((prev) =>
                                    prev.map((c) =>
                                      c.id === item.id ? { ...c, name: e.target.value } : c
                                    )
                                  )
                                }
                                placeholder="Package name"
                                className="sm:col-span-3 h-8 text-xs"
                              />
                              <Input
                                aria-label="Package description"
                                value={item.description}
                                onChange={(e) =>
                                  setCustomCatalogItems((prev) =>
                                    prev.map((c) =>
                                      c.id === item.id ? { ...c, description: e.target.value } : c
                                    )
                                  )
                                }
                                placeholder="Description"
                                className="sm:col-span-4 h-8 text-xs"
                              />
                              <Input
                                aria-label="Package price"
                                inputMode="decimal"
                                value={item.price}
                                onChange={(e) =>
                                  setCustomCatalogItems((prev) =>
                                    prev.map((c) =>
                                      c.id === item.id ? { ...c, price: e.target.value } : c
                                    )
                                  )
                                }
                                placeholder="0.00"
                                className="sm:col-span-2 h-8 text-xs font-mono"
                              />
                              <Input
                                aria-label="Package unit"
                                value={item.unit}
                                onChange={(e) =>
                                  setCustomCatalogItems((prev) =>
                                    prev.map((c) =>
                                      c.id === item.id ? { ...c, unit: e.target.value } : c
                                    )
                                  )
                                }
                                placeholder="unit"
                                className="sm:col-span-2 h-8 text-xs"
                              />
                              <div className="sm:col-span-1 flex justify-end">
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="ghost"
                                  aria-label={`Remove package ${item.name}`}
                                  className="text-rose-600"
                                  onClick={() =>
                                    setCustomCatalogItems((prev) =>
                                      prev.filter((c) => c.id !== item.id)
                                    )
                                  }
                                >
                                  <Trash2 className="size-3.5" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </fieldset>
                </CardContent>

                <CardFooter className="flex items-center justify-between gap-3 border-t border-border/60 pt-4">
                  <div className="text-xs text-muted-foreground">
                    Submits directly to{" "}
                    <code className="font-mono text-foreground">POST /verticals/packs/custom</code>
                  </div>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={createCustomPackMutation.isPending}
                  >
                    {createCustomPackMutation.isPending ? (
                      <>
                        <Loader2 className="size-4 animate-spin" /> Publishing Pack...
                      </>
                    ) : (
                      <>
                        <PackageCheck className="size-4" /> Publish & Install Custom Pack
                      </>
                    )}
                  </Button>
                </CardFooter>
              </Card>
            </form>

            {/* Right Sidebar: Live Declarative Schema Validator & Spec Preview */}
            <div className="space-y-4">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm flex items-center gap-2">
                    {customPackBuildResult.violations.length === 0 ? (
                      <ShieldCheck className="size-4 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="size-4 text-amber-600" />
                    )}
                    Live Schema Validation
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Mirrors backend prototype-pollution, field type, state-machine, and GL checks.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3" aria-live="polite">
                  {customPackBuildResult.violations.length === 0 ? (
                    <Alert
                      variant="ghost-success"
                      icon={<CheckCircle2 className="size-4" />}
                    >
                      <AlertTitle>Schema Valid — Ready to Publish</AlertTitle>
                      <AlertDescription>
                        {customFields.length} fields, {customStates.length} lifecycle states, and{" "}
                        {customFields.filter((f) => f.sensitive).length} Vault-encrypted field(s)
                        passed client validation.
                      </AlertDescription>
                    </Alert>
                  ) : (
                    <Alert
                      variant="ghost-warning"
                      icon={<AlertTriangle className="size-4" />}
                    >
                      <AlertTitle>
                        {customPackBuildResult.violations.length} Validation Issue
                        {customPackBuildResult.violations.length === 1 ? "" : "s"}
                      </AlertTitle>
                      <AlertDescription>
                        <ul className="list-disc pl-4 space-y-1 text-[11px] mt-1">
                          {customPackBuildResult.violations.map((v, idx) => (
                            <li key={idx}>{v}</li>
                          ))}
                        </ul>
                      </AlertDescription>
                    </Alert>
                  )}

                  <div className="rounded-lg border border-border/70 bg-muted/30 p-3 space-y-1.5 text-xs">
                    <div className="font-semibold text-foreground">Compiled Blueprint Summary</div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Slug</span>
                      <span className="font-mono">{customPackBuildResult.payload.slug || "--"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Entity</span>
                      <span className="font-mono">
                        {customPackBuildResult.payload.entities[0]?.key || "--"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Vault Fields</span>
                      <span className="tabular-nums font-semibold">
                        {customFields.filter((f) => f.sensitive).length}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">QR Storefront</span>
                      <Badge
                        variant={customStorefrontEnabled ? "purple" : "outline"}
                        className="text-[10px]"
                      >
                        {customStorefrontEnabled ? "Enabled" : "Disabled"}
                      </Badge>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════
            TAB 4: PUBLIC STOREFRONT & QR
           ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="storefront" className="space-y-5">
          {storefrontEnabledPacks.length === 0 ? (
            <Card className="p-8 text-center space-y-4">
              <div className="mx-auto size-12 rounded-xl bg-purple-500/10 text-purple-600 grid place-items-center">
                <QrCode className="size-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-foreground">
                  No storefront-enabled packs installed
                </h3>
                <p className="text-xs text-muted-foreground max-w-lg mx-auto">
                  Install any QR-enabled composable vertical pack from the 93-Industry Gallery or
                  enable the Public Storefront switch in Custom Pack Builder to generate live
                  unauthenticated booking URLs and QR payloads.
                </p>
              </div>
              <div className="flex justify-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => setActiveTab("gallery")}
                >
                  <Layers className="size-3.5" /> Install a QR-Enabled Blueprint
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveTab("builder")}
                >
                  <Plus className="size-3.5" /> Author Storefront Pack
                </Button>
              </div>
            </Card>
          ) : (
            <>
              {/* Storefront Pack Selector */}
              <Card>
                <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-1.5 flex-1 max-w-md">
                    <Label htmlFor="sf-pack-select" className="text-xs font-semibold">
                      Storefront-Enabled Vertical Pack
                    </Label>
                    <Select
                      value={activeStorefrontPack?.slug || ""}
                      onValueChange={(slug) => {
                        setSelectedStorefrontSlug(slug);
                        setBookingConfirmation(null);
                        setBookingError(null);
                      }}
                    >
                      <SelectTrigger id="sf-pack-select">
                        <SelectValue placeholder="Select storefront pack" />
                      </SelectTrigger>
                      <SelectContent>
                        {storefrontEnabledPacks.map((p) => (
                          <SelectItem key={p.slug} value={p.slug}>
                            {p.name} — {p.storefront.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="success" className="gap-1 text-[11px]">
                      <ShieldCheck className="size-3.5" />
                      Zero Internal PII · Zero Secrets · Zero GL Codes
                    </Badge>
                    {activeStorefrontPack && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openRuntimeForPack(activeStorefrontPack.slug)}
                      >
                        <Play className="size-3.5" /> View Intake Records
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>

              {storefrontLoadError && (
                <Alert variant="destructive" icon={<ShieldAlert className="size-4" />}>
                  <AlertTitle>Failed to Load Public Storefront</AlertTitle>
                  <AlertDescription>
                    {extractApiError(storefrontLoadError, "Public storefront unavailable.").message}
                  </AlertDescription>
                </Alert>
              )}

              {storefrontLoading ? (
                <Card className="p-8 text-center text-sm text-muted-foreground">
                  <Loader2 className="size-5 animate-spin inline mr-2" />
                  Loading live public storefront metadata...
                </Card>
              ) : publicStorefront ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Left: Public URL, QR Payload & Catalog Items */}
                  <div className="lg:col-span-7 space-y-5">
                    <Card>
                      <CardHeader>
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <CardTitle className="text-base flex items-center gap-2">
                              <Globe className="size-4 text-primary" />
                              {publicStorefront.title}
                            </CardTitle>
                            <CardDescription>{publicStorefront.tagline}</CardDescription>
                          </div>
                          <Badge variant="purple" className="font-mono text-xs shrink-0">
                            {publicStorefront.currency}
                          </Badge>
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-4">
                        {/* Public Booking URL */}
                        <div className="space-y-1.5">
                          <Label htmlFor="sf-public-url" className="text-xs font-semibold">
                            Public Booking Metadata URL (GET)
                          </Label>
                          <div className="flex gap-2">
                            <Input
                              id="sf-public-url"
                              readOnly
                              value={resolvedPublicUrl}
                              className="font-mono text-xs bg-muted/40"
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                handleCopyText("url", resolvedPublicUrl, "Public Booking URL")
                              }
                            >
                              {copiedKey === "url" ? (
                                <>
                                  <Check className="size-3.5 text-emerald-600" /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="size-3.5" /> Copy URL
                                </>
                              )}
                            </Button>
                          </div>
                        </div>

                        {/* QR Code Payload Card */}
                        <div className="rounded-xl border border-border/80 bg-muted/25 p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2">
                              <div className="size-9 rounded-lg bg-purple-500/10 text-purple-600 grid place-items-center">
                                <QrCode className="size-5" />
                              </div>
                              <div>
                                <div className="text-xs font-bold text-foreground">
                                  QR Booking Payload String
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                  Encode this payload in printed counter signage, invoices, or table
                                  QR tents.
                                </div>
                              </div>
                            </div>
                            <Button
                              type="button"
                              size="xs"
                              variant="soft"
                              onClick={() =>
                                handleCopyText(
                                  "qr",
                                  publicStorefront.qrPayload,
                                  "QR Payload JSON"
                                )
                              }
                            >
                              {copiedKey === "qr" ? (
                                <>
                                  <Check className="size-3 text-emerald-600" /> Copied QR
                                </>
                              ) : (
                                <>
                                  <Copy className="size-3" /> Copy QR Payload
                                </>
                              )}
                            </Button>
                          </div>

                          <pre className="rounded-lg bg-background border border-border/70 p-3 text-[11px] font-mono overflow-x-auto text-foreground leading-relaxed">
                            {publicStorefront.qrPayload}
                          </pre>

                          <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                            <Badge variant="outline" className="font-mono text-[10px]">
                              POST {publicStorefront.qrSubmitUrl}
                            </Badge>
                            <Badge variant="info" className="text-[10px]">
                              Intake Entity: {publicStorefront.primaryEntityLabel}
                            </Badge>
                          </div>
                        </div>

                        {/* Storefront Catalog Packages Table */}
                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-foreground">
                            Published Service Packages ({publicStorefront.catalogItems.length})
                          </div>
                          <div
                            tabIndex={0}
                            role="region"
                            aria-label="Public storefront service catalog items"
                            className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <table className="w-full text-xs border-separate border-spacing-0">
                              <thead className="sticky top-0 z-10 bg-muted/85">
                                <tr>
                                  <th
                                    scope="col"
                                    className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left font-semibold border-b border-border/80"
                                  >
                                    Package
                                  </th>
                                  <th
                                    scope="col"
                                    className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left font-semibold border-b border-border/80"
                                  >
                                    Unit
                                  </th>
                                  <th
                                    scope="col"
                                    className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right font-semibold border-b border-border/80"
                                  >
                                    Price
                                  </th>
                                  <th
                                    scope="col"
                                    className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right font-semibold border-b border-border/80"
                                  >
                                    Test Select
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border/60">
                                {publicStorefront.catalogItems.length === 0 ? (
                                  <tr>
                                    <td
                                      colSpan={4}
                                      className="p-4 text-center text-muted-foreground"
                                    ><EmptyState compact title="No catalog packages declared on this storefront." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                                  </tr>
                                ) : (
                                  publicStorefront.catalogItems.map((item) => {
                                    const selected = bookingCatalogItemId === item.id;
                                    return (
                                      <tr
                                        key={item.id}
                                        className="hover:bg-muted/40 transition-colors"
                                      >
                                        <th scope="row" className="p-2.5 text-left font-normal">
                                          <div className="font-semibold text-foreground">
                                            {item.name}
                                          </div>
                                          {item.description && (
                                            <div className="text-[11px] text-muted-foreground">
                                              {item.description}
                                            </div>
                                          )}
                                        </th>
                                        <td className="p-2.5 text-muted-foreground">
                                          {item.unit}
                                        </td>
                                        <td className="p-2.5 text-right font-mono font-semibold tabular-nums">
                                          {publicStorefront.currency} {item.price}
                                        </td>
                                        <td className="p-2.5 text-right">
                                          <Button
                                            type="button"
                                            size="xs"
                                            variant={selected ? "primary" : "outline"}
                                            onClick={() => setBookingCatalogItemId(item.id)}
                                          >
                                            {selected ? "Selected" : "Select"}
                                          </Button>
                                        </td>
                                      </tr>
                                    );
                                  })
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>

                  {/* Right: Live Public Booking Submission Preview Card */}
                  <div className="lg:col-span-5 space-y-4">
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-base flex items-center gap-2">
                          <Send className="size-4 text-primary" />
                          Live Public Booking Preview
                        </CardTitle>
                        <CardDescription>
                          Test submitting an unauthenticated public intake booking directly to{" "}
                          <code className="font-mono text-[11px]">/book</code>. Sensitive and HRMS
                          staff fields are automatically excluded.
                        </CardDescription>
                      </CardHeader>

                      <CardContent className="space-y-4">
                        {bookingError && (
                          <Alert
                            variant="destructive"
                            aria-live="assertive"
                            icon={<ShieldAlert className="size-4" />}
                          >
                            <AlertTitle>Booking Rejected</AlertTitle>
                            <AlertDescription>{bookingError}</AlertDescription>
                          </Alert>
                        )}

                        {bookingConfirmation && (
                          <Alert
                            variant="border-success"
                            aria-live="polite"
                            icon={<CheckCircle2 className="size-4 text-emerald-600" />}
                          >
                            <AlertTitle>
                              Booking Confirmed — {bookingConfirmation.referenceCode}
                            </AlertTitle>
                            <AlertDescription className="space-y-1.5">
                              <p>
                                Created public intake record in state{" "}
                                <strong>{formatStateLabel(bookingConfirmation.status)}</strong>.
                              </p>
                              <div className="flex flex-wrap gap-1.5 pt-0.5">
                                {bookingConfirmation.computedTotal && (
                                  <Badge variant="success" className="tabular-nums text-[10px]">
                                    Total: {bookingConfirmation.currency}{" "}
                                    {bookingConfirmation.computedTotal}
                                  </Badge>
                                )}
                                <Badge variant="outline" className="font-mono text-[10px]">
                                  ID: {bookingConfirmation.recordId}
                                </Badge>
                              </div>
                            </AlertDescription>
                          </Alert>
                        )}

                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            submitPublicBookingMutation.mutate();
                          }}
                          className="space-y-3"
                        >
                          {publicStorefront.catalogItems.length > 0 && (
                            <div className="space-y-1.5">
                              <Label htmlFor="sf-book-pkg" className="text-xs font-semibold">
                                Catalog Package (optional price hydration)
                              </Label>
                              <Select
                                value={bookingCatalogItemId}
                                onValueChange={setBookingCatalogItemId}
                              >
                                <SelectTrigger id="sf-book-pkg">
                                  <SelectValue placeholder="Custom / no package" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="__none__">No catalog package</SelectItem>
                                  {publicStorefront.catalogItems.map((item) => (
                                    <SelectItem key={item.id} value={item.id}>
                                      {item.name} ({publicStorefront.currency} {item.price} /{" "}
                                      {item.unit})
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          )}

                          {publicStorefront.bookingFields.map((field) =>
                            renderDynamicFieldControl(
                              field,
                              bookingFormValues[field.key],
                              (val) =>
                                setBookingFormValues((prev) => ({
                                  ...prev,
                                  [field.key]: val,
                                })),
                              "sf-booking"
                            )
                          )}

                          <Button
                            type="submit"
                            variant="primary"
                            className="w-full mt-2"
                            disabled={submitPublicBookingMutation.isPending}
                          >
                            {submitPublicBookingMutation.isPending ? (
                              <>
                                <Loader2 className="size-4 animate-spin" /> Submitting Public
                                Booking...
                              </>
                            ) : (
                              <>
                                <ExternalLink className="size-4" />{" "}
                                {publicStorefront.ctaLabel || "Submit Public Booking"}
                              </>
                            )}
                          </Button>
                        </form>
                      </CardContent>
                    </Card>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </TabsContent>
      </Tabs>

      {/* ═══════════════════════════════════════════════════════════════════
          MODAL 1: DYNAMIC NEW ENTITY RECORD (overscroll-contain)
         ═══════════════════════════════════════════════════════════════════ */}
      <Dialog open={newRecordOpen} onOpenChange={setNewRecordOpen}>
        <DialogContent className="overscroll-contain max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="size-4 text-primary" />
              New {activeEntity?.label || "Entity Record"}
            </DialogTitle>
            <DialogDescription>
              Dynamically generated from{" "}
              <span className="font-mono text-foreground">
                {activePack?.slug}/{activeEntity?.key}
              </span>
              . Inputs are XSS-sanitized and Vault-flagged fields are encrypted with AES-256-GCM.
            </DialogDescription>
          </DialogHeader>

          {newRecordError && (
            <Alert
              variant="destructive"
              aria-live="assertive"
              icon={<ShieldAlert className="size-4" />}
            >
              <AlertTitle>Record Validation Failed</AlertTitle>
              <AlertDescription>{newRecordError}</AlertDescription>
            </Alert>
          )}

          {activeEntity && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createRecordMutation.mutate();
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {activeEntity.fields.map((field, index) => (
                  <div
                    key={field.key}
                    className={
                      field.type === "boolean" || field.sensitive ? "sm:col-span-2" : undefined
                    }
                  >
                    {renderDynamicFieldControl(
                      field,
                      newRecordValues[field.key],
                      (val) =>
                        setNewRecordValues((prev) => ({
                          ...prev,
                          [field.key]: val,
                        })),
                      "new-rec",
                      index === 0
                    )}
                  </div>
                ))}
              </div>

              {newRecordEstimatedTotal !== null && (
                <div className="flex items-center justify-between rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3.5 py-2.5 text-xs">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <Calculator className="size-3.5 text-emerald-600" />
                    Estimated Billing Total (computed server-side via Decimal.js)
                  </span>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {activePack?.storefront?.currency || "USD"} {newRecordEstimatedTotal}
                  </span>
                </div>
              )}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setNewRecordOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={createRecordMutation.isPending}
                >
                  {createRecordMutation.isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" /> Creating Record...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="size-4" /> Create {activeEntity.label}
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════
          MODAL 2: ADVANCE STATE TRANSITION (HTTP 422 GUARDRAIL AWARE)
         ═══════════════════════════════════════════════════════════════════ */}
      <Dialog
        open={Boolean(transitionTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setTransitionTarget(null);
            setTransitionError(null);
            setShowAllStatesForGuardrail(false);
          }
        }}
      >
        <DialogContent className="overscroll-contain max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <GitBranch className="size-4 text-primary" />
              Advance State — {transitionTarget?.code}
            </DialogTitle>
            <DialogDescription>
              Declarative state-machine guardrail enforces valid transitions and emits accounting GL
              previews on configured auto-invoice states.
            </DialogDescription>
          </DialogHeader>

          {transitionError && (
            <Alert
              variant="destructive"
              aria-live="assertive"
              icon={<ShieldAlert className="size-4" />}
            >
              <AlertTitle>
                {transitionError.status === 422 ||
                transitionError.code === "INVALID_STATE_TRANSITION"
                  ? "HTTP 422 INVALID_STATE_TRANSITION"
                  : "Transition Blocked"}
              </AlertTitle>
              <AlertDescription className="space-y-1">
                <p>{transitionError.message}</p>
                {Array.isArray(transitionError.details?.allowedNextStates) && (
                  <p className="text-[11px] font-mono">
                    Allowed next states:{" "}
                    {transitionError.details.allowedNextStates.length > 0
                      ? transitionError.details.allowedNextStates.join(", ")
                      : "(none — terminal state)"}
                  </p>
                )}
              </AlertDescription>
            </Alert>
          )}

          {transitionTarget && activeEntity && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!transitionNextState) {
                  setTransitionError({
                    message: "Select a target state to execute transition.",
                  });
                  return;
                }
                transitionRecordMutation.mutate({
                  recordId: transitionTarget.id,
                  targetState: transitionNextState,
                  note: transitionNote,
                });
              }}
              className="space-y-4"
            >
              <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/30 px-3.5 py-2.5 text-xs">
                <span className="text-muted-foreground">Current State</span>
                <Badge
                  variant={getStateBadgeVariant(
                    transitionTarget.currentState,
                    activeEntity.stateMachine.terminalStates,
                    activePack?.bindings.autoInvoiceOnStates
                  )}
                >
                  {formatStateLabel(transitionTarget.currentState)}
                </Badge>
              </div>

              {/* Valid Next States */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">Valid Next States</Label>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={() => setShowAllStatesForGuardrail((prev) => !prev)}
                  >
                    {showAllStatesForGuardrail
                      ? "Hide Disallowed States"
                      : "Show All States (Guardrail Check)"}
                  </Button>
                </div>

                {transitionAllowedNextStates.length === 0 ? (
                  <Alert variant="ghost-info" icon={<CheckCircle2 className="size-4" />}>
                    <AlertTitle>Terminal State Reached</AlertTitle>
                    <AlertDescription>
                      No valid forward transitions exist from{" "}
                      <strong>{formatStateLabel(transitionTarget.currentState)}</strong>.
                    </AlertDescription>
                  </Alert>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {transitionAllowedNextStates.map((nextSt) => {
                      const isSelected = transitionNextState === nextSt;
                      const triggersInvoice =
                        activePack?.bindings.autoInvoiceOnStates.includes(nextSt);
                      return (
                        <Button
                          key={nextSt}
                          type="button"
                          size="sm"
                          variant={isSelected ? "primary" : "outline"}
                          aria-pressed={isSelected}
                          onClick={() => {
                            setTransitionNextState(nextSt);
                            setTransitionError(null);
                          }}
                          className="gap-1.5"
                        >
                          <ArrowRight className="size-3.5" />
                          <span>{formatStateLabel(nextSt)}</span>
                          {triggersInvoice && (
                            <Badge variant="purple" className="text-[10px] px-1 py-0">
                              Auto-Invoice
                            </Badge>
                          )}
                        </Button>
                      );
                    })}
                  </div>
                )}

                {showAllStatesForGuardrail && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-2">
                    <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                      Disallowed States (Submitting triggers HTTP 422 INVALID_STATE_TRANSITION)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeEntity.stateMachine.states
                        .filter(
                          (st) =>
                            st !== transitionTarget.currentState &&
                            !transitionAllowedNextStates.includes(st)
                        )
                        .map((illegalSt) => {
                          const isSelected = transitionNextState === illegalSt;
                          return (
                            <Button
                              key={illegalSt}
                              type="button"
                              size="xs"
                              variant={isSelected ? "destructive" : "outline"}
                              aria-pressed={isSelected}
                              onClick={() => setTransitionNextState(illegalSt)}
                              className="font-mono"
                            >
                              {illegalSt}
                            </Button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tr-note" className="text-xs font-semibold">
                  Audit Trail Note (optional)
                </Label>
                <Textarea
                  id="tr-note"
                  rows={2}
                  value={transitionNote}
                  onChange={(e) => setTransitionNote(e.target.value)}
                  placeholder="Describe why this workflow state is advancing..."
                />
              </div>

              {/* Recent State History */}
              {transitionTarget.stateHistory && transitionTarget.stateHistory.length > 0 && (
                <div className="rounded-lg border border-border/70 bg-muted/20 p-3 space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    State Transition Audit Log
                  </div>
                  <div className="space-y-1 max-h-32 overflow-y-auto text-xs">
                    {transitionTarget.stateHistory.map((h, i) => (
                      <div key={i} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate">
                          <span className="font-mono text-muted-foreground">
                            {h.fromState || "init"}
                          </span>{" "}
                          <ArrowRight className="size-3 inline text-muted-foreground" />{" "}
                          <span className="font-mono font-semibold text-foreground">
                            {h.toState}
                          </span>
                          {h.note ? ` — ${h.note}` : ""}
                        </span>
                        <span className="text-muted-foreground shrink-0">
                          {formatDateDisplay(h.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setTransitionTarget(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={transitionRecordMutation.isPending || !transitionNextState}
                >
                  {transitionRecordMutation.isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" /> Advancing State...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="size-4" /> Confirm Transition
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════
          MODAL 3: VAULT DECRYPT SENSITIVE FIELDS (overscroll-contain)
         ═══════════════════════════════════════════════════════════════════ */}
      <Dialog
        open={Boolean(sensitiveTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setSensitiveTarget(null);
            setDecryptedSensitive(null);
            setSensitiveError(null);
          }
        }}
      >
        <DialogContent className="overscroll-contain max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="size-4 text-amber-600" />
              Vault Sensitive Fields — {sensitiveTarget?.code}
            </DialogTitle>
            <DialogDescription>
              Decrypted on demand using AES-256-GCM authenticated encryption bound to tenant and
              record AAD. Response is served with Cache-Control: no-store.
            </DialogDescription>
          </DialogHeader>

          {sensitiveError && (
            <Alert
              variant="destructive"
              aria-live="assertive"
              icon={<ShieldAlert className="size-4" />}
            >
              <AlertTitle>Vault Decryption Denied</AlertTitle>
              <AlertDescription>{sensitiveError}</AlertDescription>
            </Alert>
          )}

          {decryptSensitiveMutation.isPending ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              <Loader2 className="size-5 animate-spin inline mr-2" />
              Decrypting tenant-bound Vault envelope...
            </div>
          ) : decryptedSensitive ? (
            <div className="space-y-3">
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-1 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1">
                    <Lock className="size-3.5" /> AAD Namespace Verified
                  </span>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    aria-pressed={revealPlaintext}
                    onClick={() => setRevealPlaintext((prev) => !prev)}
                  >
                    {revealPlaintext ? (
                      <>
                        <EyeOff className="size-3" /> Mask
                      </>
                    ) : (
                      <>
                        <Eye className="size-3" /> Reveal
                      </>
                    )}
                  </Button>
                </div>
                <div className="font-mono text-muted-foreground break-all">
                  {decryptedSensitive.aadNamespace}
                </div>
                <div className="text-muted-foreground">
                  Accessed by <strong>{decryptedSensitive.accessedBy}</strong> at{" "}
                  {formatDateDisplay(decryptedSensitive.decryptedAt)}
                </div>
              </div>

              <div className="space-y-2">
                {Object.entries(decryptedSensitive.fields || {}).length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-3">
                    No sensitive values stored on this record.
                  </p>
                ) : (
                  Object.entries(decryptedSensitive.fields).map(([fieldKey, val]) => {
                    const strVal = String(val ?? "");
                    return (
                      <div
                        key={fieldKey}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border/80 bg-muted/30 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-mono text-muted-foreground">
                            {fieldKey}
                          </div>
                          <div className="text-xs font-mono font-semibold text-foreground break-all">
                            {revealPlaintext ? strVal : "****************"}
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => handleCopyText(`sens-${fieldKey}`, strVal, fieldKey)}
                        >
                          {copiedKey === `sens-${fieldKey}` ? (
                            <Check className="size-3 text-emerald-600" />
                          ) : (
                            <Copy className="size-3" />
                          )}
                        </Button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSensitiveTarget(null);
                setDecryptedSensitive(null);
              }}
            >
              Close & Clear Plaintext
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════
          MODAL 4: DESTRUCTIVE UNINSTALL PACK (autoFocus on Cancel + overscroll-contain)
         ═══════════════════════════════════════════════════════════════════ */}
      <Dialog
        open={Boolean(uninstallTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setUninstallTarget(null);
            setUninstallError(null);
          }
        }}
      >
        <DialogContent className="overscroll-contain max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-600">
              <AlertTriangle className="size-4" />
              Uninstall Vertical Pack?
            </DialogTitle>
            <DialogDescription>
              Uninstalling{" "}
              <strong className="text-foreground">{uninstallTarget?.name}</strong> (
              <span className="font-mono">{uninstallTarget?.slug}</span>) will deactivate its public
              QR storefront and permanently remove{" "}
              <strong className="text-foreground tabular-nums">
                {uninstallTarget?.totalRecords ?? 0}
              </strong>{" "}
              tenant entity record(s). This action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          {uninstallError && (
            <Alert
              variant="destructive"
              aria-live="assertive"
              icon={<ShieldAlert className="size-4" />}
            >
              <AlertTitle>Uninstall Failed</AlertTitle>
              <AlertDescription>{uninstallError}</AlertDescription>
            </Alert>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              autoFocus
              onClick={() => setUninstallTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={uninstallPackMutation.isPending || !uninstallTarget}
              onClick={() => {
                if (uninstallTarget) {
                  uninstallPackMutation.mutate(uninstallTarget.slug);
                }
              }}
            >
              {uninstallPackMutation.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> Uninstalling...
                </>
              ) : (
                <>
                  <Trash2 className="size-4" /> Uninstall Pack
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
