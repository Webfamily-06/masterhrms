'use client';

import React, { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { useCurrentProfile, useSession, hasRole } from "@/lib/session";
import { isWorkspaceAdminUser } from "@/lib/permissions";
import { useWorkspaceSettings } from "@/context/workspace-settings-context";
import { formatTimeHm12h, resolveEffectiveTimeZone } from "@/lib/calendar-helpers";
import { GLOBAL_TIMEZONES, resolveIanaTimezone } from "@/src/lib/constants/system-locale";
import { WorkspaceAdminSettings } from "@/components/workspace-admin-settings";
import { WorkspaceBrandingSettings } from "@/components/settings/workspace-branding-settings";
import { CompanyProfileSettings } from "@/components/settings/company-profile-settings";
import { SharedSettingsShell } from "@/components/settings/shared-settings-shell";
import { UserEmailAccountsSettings } from "@/components/settings/user-email-accounts-settings";
import { AnimatedOtpVerification } from "@/components/otp-verification";
import { TimeSelect12h } from "@/components/ui/time-select-12h";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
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
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Plus,
  Trash2,
  Edit2,
  Shield,
  ShieldCheck,
  ShieldAlert,
  HelpCircle,
  Copy,
  Download,
  CheckCircle2,
  Building2,
  Clock,
  SlidersHorizontal,
  Check,
  Globe,
  Mail,
  Briefcase,
  Users,
  Fingerprint,
  CalendarCheck,
  Receipt,
  FileSpreadsheet,
  FolderLock,
  Sparkles,
  CreditCard,
  Layers,
  ArrowRight,
  ExternalLink,
  Workflow,
  Calculator,
  Code,
  Palette,
  Loader2,
  Menu,
  Sliders,
} from "lucide-react";

type HrSettingsSectionId =
  | "organization"
  | "company-profile"
  | "workspace-branding"
  | "workspace"
  | "system-settings"
  | "leave-types"
  | "departments"
  | "approvals"
  | "salary-settings"
  | "invoice-settings"
  | "custom-fields"
  | "config-hub"
  | "ai-settings"
  | "security"
  | "email";

interface ApprovalWorkflowItem {
  id: string;
  name: string;
  module: string;
  levels: number;
  tier1Role: string;
  tier2Role?: string;
  tier3Role?: string;
  autoApproveDays: number;
  notifySlack: boolean;
  status: string;
}

interface CustomFieldItem {
  id: string;
  module: string;
  label: string;
  type: string;
  options: string;
  required: boolean;
}

interface SalaryConfigState {
  daPercent: string;
  hraPercent: string;
  pfEmployeePercent: string;
  pfEmployerPercent: string;
  esiEmployeePercent: string;
  esiEmployerPercent: string;
  professionalTax: string;
  payslipCutoffDay: string;
  payslipCreditDay: string;
  overtimeHourlyMultiplier: string;
  includeWeekendInSalary: boolean;
}

interface InvoiceConfigState {
  invoicePrefix: string;
  estimatePrefix: string;
  dueDays: string;
  bankName: string;
  accountNumber: string;
  ifscSwift: string;
  taxDisplayMode: string;
  terms: string;
}

interface AiSettingsState {
  provider: string;
  openaiKey: string;
  openaiModel: string;
  geminiKey: string;
  geminiModel: string;
  claudeKey: string;
  claudeModel: string;
  groqKey: string;
  groqModel: string;
  deepseekKey: string;
  deepseekModel: string;
}

interface ShiftRecord {
  id?: string;
  code?: string;
  name?: string;
  startTime?: string;
  endTime?: string;
  breakMinutes?: number;
}

interface LeaveTypeRecord {
  id: string;
  name: string;
  daysPerYear?: number;
  days_per_year?: number;
  color?: string;
}

interface DepartmentRecord {
  id: string;
  name: string;
  description?: string;
  _count?: { employees?: number };
}

interface TwoFactorStatus {
  twoFactorEnabled?: boolean;
  confirmedAt?: string | null;
  remainingBackupCodesCount?: number;
  maskedEmail?: string;
}

const DEFAULT_APPROVAL_WORKFLOWS: ApprovalWorkflowItem[] = [
  {
    id: "appr-1",
    name: "Employee Leave & PTO Requests",
    module: "Leave Management",
    levels: 2,
    tier1Role: "Direct Reporting Manager",
    tier2Role: "HR Operations Lead",
    autoApproveDays: 3,
    notifySlack: true,
    status: "Active",
  },
  {
    id: "appr-2",
    name: "Expense Reimbursement Claims (> ₹2,000)",
    module: "Finance & Expenses",
    levels: 2,
    tier1Role: "Department Head",
    tier2Role: "Finance Controller",
    autoApproveDays: 5,
    notifySlack: true,
    status: "Active",
  },
  {
    id: "appr-3",
    name: "Employee Resignation & Exit Clearance",
    module: "HR Offboarding",
    levels: 3,
    tier1Role: "Manager",
    tier2Role: "HR Business Partner",
    tier3Role: "Managing Director",
    autoApproveDays: 0,
    notifySlack: true,
    status: "Active",
  },
  {
    id: "appr-4",
    name: "Shift Swap & Overtime Authorization",
    module: "Attendance & Shifts",
    levels: 1,
    tier1Role: "Shift Supervisor",
    autoApproveDays: 1,
    notifySlack: false,
    status: "Active",
  },
];

const DEFAULT_SALARY_CONFIG: SalaryConfigState = {
  daPercent: "12",
  hraPercent: "40",
  pfEmployeePercent: "12",
  pfEmployerPercent: "12",
  esiEmployeePercent: "0.75",
  esiEmployerPercent: "3.25",
  professionalTax: "200",
  payslipCutoffDay: "25",
  payslipCreditDay: "01",
  overtimeHourlyMultiplier: "1.5",
  includeWeekendInSalary: true,
};

const DEFAULT_INVOICE_CONFIG: InvoiceConfigState = {
  invoicePrefix: "INV-",
  estimatePrefix: "EST-",
  dueDays: "30",
  bankName: "",
  accountNumber: "",
  ifscSwift: "",
  taxDisplayMode: "Inclusive",
  terms: "1. Payment is due within 30 days of invoice receipt.\n2. Please reference the invoice number on all bank transfers.",
};

const DEFAULT_AI_SETTINGS: AiSettingsState = {
  provider: "openai",
  openaiKey: "",
  openaiModel: "gpt-4o",
  geminiKey: "",
  geminiModel: "gemini-1.5-pro",
  claudeKey: "",
  claudeModel: "claude-3-5-sonnet-20240620",
  groqKey: "",
  groqModel: "llama3-70b-8192",
  deepseekKey: "",
  deepseekModel: "deepseek-chat",
};

const HRMS_CONFIG_MODULES = [
  {
    title: "Biometric Hardware Terminals",
    description: "Manage ZKTeco, face, and fingerprint terminals, TCP/IP sync, and device logs.",
    url: "/biometric",
    icon: Fingerprint,
  },
  {
    title: "Shift & Rostering Policies",
    description: "Define general, morning, and night shifts, break allowances, and overtime rules.",
    url: "/hr/attendance/shifts",
    icon: Layers,
  },
  {
    title: "Leave Policy & Types",
    description: "Configure annual, sick, and casual leave quotas, accruals, and approval chains.",
    url: "/hr/leave/policies",
    icon: CalendarCheck,
  },
  {
    title: "Expense Categories & Limits",
    description: "Set approval thresholds for travel, food, stationery, and equipment claims.",
    url: "/expenses",
    icon: Receipt,
  },
  {
    title: "Custom Form Designer",
    description: "Build employee feedback forms, onboarding checklists, and exit surveys.",
    url: "/forms",
    icon: FileSpreadsheet,
  },
  {
    title: "Document Vault & Categories",
    description: "Organize offer letters, NDAs, ID proofs, and experience certificates.",
    url: "/hr/documents",
    icon: FolderLock,
  },
  {
    title: "Workplace Announcements",
    description: "Broadcast company-wide policies, holiday calendars, and team notices.",
    url: "/hr/organization/announcements",
    icon: Sparkles,
  },
  {
    title: "Subscription & Billing",
    description: "Manage workspace plan tier, seat capacity, marketplace add-ons, and invoices.",
    url: "/tenant/subscription",
    icon: CreditCard,
  },
];

const CURRENCY_OPTIONS = [
  { code: "INR", label: "INR (₹ - Indian Rupee)" },
  { code: "USD", label: "USD ($ - US Dollar)" },
  { code: "EUR", label: "EUR (€ - Euro)" },
  { code: "GBP", label: "GBP (£ - British Pound)" },
  { code: "AED", label: "AED (د.إ - UAE Dirham)" },
  { code: "SGD", label: "SGD (S$ - Singapore Dollar)" },
];

function computeGraceEndHm(startHm: string, graceMins: number): string {
  const parts = String(startHm || "09:30").split(":").map(Number);
  const h = Number.isFinite(parts[0]) ? parts[0] : 9;
  const m = Number.isFinite(parts[1]) ? parts[1] : 30;
  const total = (h * 60 + m + graceMins) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object") {
    const rec = err as { response?: { data?: { error?: string } }; message?: string };
    if (rec.response?.data?.error) return rec.response.data.error;
    if (rec.message) return rec.message;
  }
  return fallback;
}

export default function HrSettingsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const { user } = useSession();
  const { data: profile, isLoading: isProfileLoading } = useCurrentProfile(user);
  const { tenant: wsTenant, system: wsSystem, currency: wsCurrency } = useWorkspaceSettings();

  const isHR = hasRole(profile, "hr_admin") || hasRole(profile, "super_admin");
  const isAdmin =
    isWorkspaceAdminUser(profile) ||
    isHR ||
    (profile?.roles ?? []).some((r: string) => ["admin", "manager"].includes(r));
  const isEmployeeOnly = !isAdmin && (profile?.roles ?? []).includes("employee");

  const tenantId = profile?.tenant_id || profile?.tenant?.id || "default";
  const tenantDefaultTz = resolveEffectiveTimeZone(
    wsTenant?.timezone || profile?.tenant?.timezone || wsSystem?.defaultTimezone,
    "Asia/Kolkata"
  );

  // Navigation groups aligned 1:1 with TenantSystemSettingsConsole (Rule 5: <= 5 items per group)
  const navGroups = useMemo(() => {
    const groups: Array<{
      groupLabel: string;
      items: Array<{
        id: HrSettingsSectionId;
        label: string;
        icon: React.ComponentType<{ className?: string }>;
        hidden?: boolean;
      }>;
    }> = [
      {
        groupLabel: "Workspace & Identity",
        items: [
          { id: "organization", label: "Office Timings & Profile", icon: Clock, hidden: !isAdmin },
          { id: "company-profile", label: "Company Profile & GST", icon: Building2, hidden: !isAdmin },
          { id: "workspace-branding", label: "Brand Settings", icon: Palette, hidden: !isAdmin },
          { id: "workspace", label: "Roles & Modules", icon: Users, hidden: !isAdmin },
          { id: "system-settings", label: "Gateways & Storage", icon: SlidersHorizontal, hidden: !isAdmin },
        ],
      },
      {
        groupLabel: "Workforce & HR",
        items: [
          { id: "leave-types", label: "Leave Types & Quotas", icon: CalendarCheck, hidden: !isHR },
          { id: "departments", label: "Departments & Teams", icon: Briefcase, hidden: !isHR },
          { id: "approvals", label: "Approval Workflows", icon: Workflow, hidden: !isAdmin },
        ],
      },
      {
        groupLabel: "Payroll & Customization",
        items: [
          { id: "salary-settings", label: "Salary & Statutory", icon: Calculator, hidden: !isAdmin },
          { id: "invoice-settings", label: "Invoice & Billing Terms", icon: Receipt, hidden: !isAdmin },
          { id: "custom-fields", label: "Dynamic Custom Fields", icon: Code, hidden: !isAdmin },
          { id: "config-hub", label: "HR Module Directory", icon: Layers, hidden: !isAdmin },
          { id: "ai-settings", label: "AI Model Keys", icon: Sparkles, hidden: !isAdmin },
        ],
      },
      {
        groupLabel: "Account & Security",
        items: [
          { id: "security", label: "Security & 2FA", icon: ShieldCheck },
          { id: "email", label: "Email Accounts", icon: Mail },
        ],
      },
    ];

    return groups
      .map((g) => ({ ...g, items: g.items.filter((i) => !i.hidden) }))
      .filter((g) => g.items.length > 0);
  }, [isAdmin, isHR]);

  const visibleTabIds = useMemo(
    () => new Set(navGroups.flatMap((g) => g.items.map((i) => i.id))),
    [navGroups]
  );

  const defaultTab: HrSettingsSectionId = isEmployeeOnly
    ? "security"
    : isAdmin
      ? "organization"
      : isHR
        ? "leave-types"
        : "security";

  const requestedTab = searchParams.get("tab") || "";
  const activeTab: HrSettingsSectionId =
    requestedTab && requestedTab !== "overview" && visibleTabIds.has(requestedTab as HrSettingsSectionId)
      ? (requestedTab as HrSettingsSectionId)
      : defaultTab;

  const activeNavItem = useMemo(
    () => navGroups.flatMap((g) => g.items).find((i) => i.id === activeTab) || null,
    [navGroups, activeTab]
  );

  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const handleSelectTab = (tab: HrSettingsSectionId) => {
    setMobileNavOpen(false);
    router.replace(`/hr/settings?tab=${encodeURIComponent(tab)}`, { scroll: false });
  };

  // ── Queries ────────────────────────────────────────────────────────────────
  const { data: twoFactorStatus, refetch: refetch2FA } = useQuery<TwoFactorStatus>({
    queryKey: ["two-factor-status"],
    queryFn: async () => {
      try {
        return await api.get<TwoFactorStatus>("/auth/2fa/status");
      } catch {
        return { twoFactorEnabled: false, confirmedAt: null, remainingBackupCodesCount: 0 };
      }
    },
  });

  const { data: shifts = [], isLoading: loadingShifts } = useQuery<ShiftRecord[]>({
    queryKey: ["shifts-list-settings"],
    queryFn: async () => {
      try {
        const res = await api.get<ShiftRecord[]>("/shifts");
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
    enabled: isHR || isAdmin,
  });

  const activeShift = useMemo(
    () =>
      shifts.find(
        (s) => s.code === "GEN" || s.name?.toLowerCase().includes("general")
      ) || shifts[0],
    [shifts]
  );

  const { data: rawDepts = [], isLoading: loadingDepts } = useQuery<DepartmentRecord[]>({
    queryKey: ["departments"],
    queryFn: async () => {
      try {
        const res = await api.get<DepartmentRecord[]>("/employees/departments");
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
    enabled: isHR,
  });

  const { data: rawLT = [], isLoading: loadingLeaveTypes } = useQuery<LeaveTypeRecord[]>({
    queryKey: ["leave-types"],
    queryFn: async () => {
      try {
        const res = await api.get<LeaveTypeRecord[]>("/leave/types");
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
    enabled: isHR,
  });

  const leaveTypes = useMemo(
    () =>
      rawLT.map((lt) => ({
        ...lt,
        daysPerYear: lt.daysPerYear ?? lt.days_per_year ?? 12,
        color: lt.color || "#3B82F6",
      })),
    [rawLT]
  );

  const { data: savedApprovals, isLoading: loadingApprovals } = useQuery<ApprovalWorkflowItem[] | null>({
    queryKey: ["tenant-approval-workflows", tenantId],
    queryFn: async () => {
      try {
        const page = await api.get<{ content?: { workflows?: ApprovalWorkflowItem[] } }>(
          `/cms/pages/tenant-${tenantId}-approval-workflows`
        );
        return Array.isArray(page?.content?.workflows) ? page.content.workflows : null;
      } catch {
        return null;
      }
    },
    enabled: Boolean(tenantId) && isAdmin,
  });

  const { data: savedSalarySettings, isLoading: loadingSalary } = useQuery<Partial<SalaryConfigState> | null>({
    queryKey: ["tenant-salary-settings", tenantId],
    queryFn: async () => {
      try {
        const page = await api.get<{ content?: Partial<SalaryConfigState> }>(
          `/cms/pages/tenant-${tenantId}-salary-settings`
        );
        return page?.content && typeof page.content === "object" ? page.content : null;
      } catch {
        return null;
      }
    },
    enabled: Boolean(tenantId) && isAdmin,
  });

  const { data: savedInvoiceSettings, isLoading: loadingInvoice } = useQuery<Partial<InvoiceConfigState> | null>({
    queryKey: ["tenant-invoice-settings", tenantId],
    queryFn: async () => {
      try {
        const page = await api.get<{ content?: Partial<InvoiceConfigState> }>(
          `/cms/pages/tenant-${tenantId}-invoice-settings`
        );
        return page?.content && typeof page.content === "object" ? page.content : null;
      } catch {
        return null;
      }
    },
    enabled: Boolean(tenantId) && isAdmin,
  });

  const { data: savedCustomFields, isLoading: loadingCustomFields } = useQuery<CustomFieldItem[] | null>({
    queryKey: ["tenant-custom-fields", tenantId],
    queryFn: async () => {
      try {
        const page = await api.get<{ content?: { fields?: CustomFieldItem[] } }>(
          `/cms/pages/tenant-${tenantId}-custom-fields`
        );
        return Array.isArray(page?.content?.fields) ? page.content.fields : null;
      } catch {
        return null;
      }
    },
    enabled: Boolean(tenantId) && isAdmin,
  });

  const { data: savedAiSettings, isLoading: loadingAi } = useQuery<Partial<AiSettingsState> | null>({
    queryKey: ["tenant-ai-settings-page", tenantId],
    queryFn: async () => {
      try {
        const page = await api.get<{ content?: Partial<AiSettingsState> }>(
          `/cms/pages/tenant-${tenantId}-ai-keys`
        );
        return page?.content && typeof page.content === "object" ? page.content : null;
      } catch {
        return null;
      }
    },
    enabled: Boolean(tenantId) && isAdmin,
  });

  // ── Draft Overrides (zero setState-in-effect, always reflects live DB values) ──
  const [shiftDraft, setShiftDraft] = useState<{
    startTime?: string;
    endTime?: string;
    graceMinutes?: number;
    halfDayHours?: number;
    breakMinutes?: number;
  }>({});
  const shiftStartTime = shiftDraft.startTime ?? activeShift?.startTime ?? "09:30";
  const shiftEndTime = shiftDraft.endTime ?? activeShift?.endTime ?? "18:30";
  const shiftGraceMinutes = shiftDraft.graceMinutes ?? 15;
  const shiftHalfDayHours = shiftDraft.halfDayHours ?? 4.5;
  const shiftBreakMinutes = shiftDraft.breakMinutes ?? activeShift?.breakMinutes ?? 60;

  const [orgDraft, setOrgDraft] = useState<{
    name?: string;
    email?: string;
    phone?: string;
    address?: string;
    currency?: string;
    timezone?: string;
  }>({});
  const orgName = orgDraft.name ?? profile?.tenant?.name ?? "";
  const orgEmail = orgDraft.email ?? profile?.email ?? "";
  const orgPhone = orgDraft.phone ?? "";
  const orgAddress = orgDraft.address ?? "";
  const orgCurrency = orgDraft.currency ?? wsCurrency?.defaultCurrency ?? "INR";
  const orgTimezone = orgDraft.timezone ?? tenantDefaultTz;

  const [approvalsDraft, setApprovalsDraft] = useState<ApprovalWorkflowItem[] | null>(null);
  const approvalWorkflows = approvalsDraft ?? savedApprovals ?? DEFAULT_APPROVAL_WORKFLOWS;

  const [salaryDraft, setSalaryDraft] = useState<Partial<SalaryConfigState>>({});
  const salaryConfig: SalaryConfigState = {
    ...DEFAULT_SALARY_CONFIG,
    ...(savedSalarySettings || {}),
    ...salaryDraft,
  };

  const [invoiceDraft, setInvoiceDraft] = useState<Partial<InvoiceConfigState>>({});
  const invoiceConfig: InvoiceConfigState = {
    ...DEFAULT_INVOICE_CONFIG,
    ...(savedInvoiceSettings || {}),
    ...invoiceDraft,
  };

  const [customFieldsDraft, setCustomFieldsDraft] = useState<CustomFieldItem[] | null>(null);
  const customFields = customFieldsDraft ?? savedCustomFields ?? [];

  const [aiDraft, setAiDraft] = useState<Partial<AiSettingsState>>({});
  const aiSettings: AiSettingsState = {
    ...DEFAULT_AI_SETTINGS,
    ...(savedAiSettings || {}),
    ...aiDraft,
  };

  // Leave type & department & custom field local form state
  const [newLTName, setNewLTName] = useState("");
  const [newLTDays, setNewLTDays] = useState(12);
  const [newLTColor, setNewLTColor] = useState("#3B82F6");
  const [editingLT, setEditingLT] = useState<{
    id: string;
    name: string;
    daysPerYear: number;
    color?: string;
  } | null>(null);

  const [newDeptName, setNewDeptName] = useState("");
  const [newDeptDescription, setNewDeptDescription] = useState("");
  const [deptSearch, setDeptSearch] = useState("");
  const [editingDept, setEditingDept] = useState<DepartmentRecord | null>(null);
  const [editDeptName, setEditDeptName] = useState("");
  const [editDeptDescription, setEditDeptDescription] = useState("");

  const [isAddCustomFieldOpen, setIsAddCustomFieldOpen] = useState(false);
  const [customFieldForm, setCustomFieldForm] = useState({
    module: "Employees",
    label: "",
    type: "Text",
    options: "",
    required: false,
  });

  // 2FA Modal states
  const [isSetupModalOpen, setIsSetupModalOpen] = useState(false);
  const [isDisableModalOpen, setIsDisableModalOpen] = useState(false);
  const [setupStep, setSetupStep] = useState<1 | 2 | 3>(1);
  const [qrData, setQrData] = useState<{
    secret: string;
    qrCodeDataUrl: string;
    otpauthUrl: string;
  } | null>(null);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [confirmTotpToken, setConfirmTotpToken] = useState("");
  const [generatedBackupCodes, setGeneratedBackupCodes] = useState<string[]>([]);
  const [disablePassword, setDisablePassword] = useState("");

  // ── Mutations ──────────────────────────────────────────────────────────────
  const saveShiftMut = useMutation({
    mutationFn: async () => {
      if (activeShift?.id) {
        await api.put(`/shifts/${activeShift.id}`, {
          startTime: shiftStartTime,
          endTime: shiftEndTime,
          breakMinutes: shiftBreakMinutes,
        });
      } else {
        await api.post("/shifts", {
          name: "General Shift",
          code: "GEN",
          startTime: shiftStartTime,
          endTime: shiftEndTime,
          breakMinutes: shiftBreakMinutes,
        });
      }
    },
    onSuccess: () => {
      toast.success("Office work timings & shift policy saved.");
      qc.invalidateQueries({ queryKey: ["shifts-list-settings"] });
      qc.invalidateQueries({ queryKey: ["attendance-table-records"] });
    },
    onError: (err) => toast.error(getErrorMessage(err, "Failed to update shift timings")),
  });

  const saveOrgMut = useMutation({
    mutationFn: async () => {
      await api.put("/auth/tenant", {
        name: orgName.trim(),
        timezone: resolveIanaTimezone(orgTimezone),
      });
    },
    onSuccess: () => {
      toast.success("Organization profile & timezone updated.");
      qc.invalidateQueries({ queryKey: ["current-profile"] });
      qc.invalidateQueries({ queryKey: ["workspace-settings"] });
    },
    onError: (err) => toast.error(getErrorMessage(err, "Failed to update organization details")),
  });

  const addLT = useMutation({
    mutationFn: async ({ name, days, color }: { name: string; days: number; color?: string }) => {
      await api.post("/leave/types", { name, daysPerYear: days, color: color || "#3B82F6" });
    },
    onSuccess: () => {
      setNewLTName("");
      setNewLTDays(12);
      qc.invalidateQueries({ queryKey: ["leave-types"] });
      toast.success("Leave category added.");
    },
    onError: (err) => toast.error(getErrorMessage(err, "Failed to add leave category")),
  });

  const editLT = useMutation({
    mutationFn: async ({
      id,
      name,
      days,
      color,
    }: {
      id: string;
      name: string;
      days: number;
      color?: string;
    }) => {
      await api.put(`/leave/types/${id}`, { name, daysPerYear: days, color });
    },
    onSuccess: () => {
      setEditingLT(null);
      qc.invalidateQueries({ queryKey: ["leave-types"] });
      toast.success("Leave category updated.");
    },
    onError: (err) => toast.error(getErrorMessage(err, "Failed to update leave category")),
  });

  const delLT = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/leave/types/${id}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["leave-types"] });
      toast.success("Leave category removed.");
    },
    onError: (err) => toast.error(getErrorMessage(err, "Failed to delete leave category")),
  });

  const addDept = useMutation({
    mutationFn: async ({ name, description }: { name: string; description?: string }) => {
      await api.post("/employees/departments", { name, description });
    },
    onSuccess: () => {
      setNewDeptName("");
      setNewDeptDescription("");
      qc.invalidateQueries({ queryKey: ["departments"] });
      toast.success("Department added.");
    },
    onError: (err) => toast.error(getErrorMessage(err, "Failed to add department")),
  });

  const editDept = useMutation({
    mutationFn: async ({ id, name, description }: { id: string; name: string; description?: string }) => {
      await api.put(`/employees/departments/${id}`, { name, description });
    },
    onSuccess: () => {
      setEditingDept(null);
      setEditDeptName("");
      setEditDeptDescription("");
      qc.invalidateQueries({ queryKey: ["departments"] });
      toast.success("Department updated.");
    },
    onError: (err) => toast.error(getErrorMessage(err, "Failed to update department")),
  });

  const delDept = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/employees/departments/${id}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["departments"] });
      toast.success("Department removed.");
    },
    onError: (err) => toast.error(getErrorMessage(err, "Failed to delete department")),
  });

  const saveApprovalsMutation = useMutation({
    mutationFn: async (workflows: ApprovalWorkflowItem[]) => {
      await api.put(`/cms/pages/tenant-${tenantId}-approval-workflows`, {
        title: `Approval Workflows ${tenantId}`,
        content: { workflows },
        published: true,
      });
    },
    onSuccess: () => {
      setApprovalsDraft(null);
      qc.invalidateQueries({ queryKey: ["tenant-approval-workflows", tenantId] });
      toast.success("Approval workflow rules saved.");
    },
    onError: (err) => toast.error(getErrorMessage(err, "Failed to save approval workflows")),
  });

  const saveSalaryMutation = useMutation({
    mutationFn: async (config: SalaryConfigState) => {
      await api.put(`/cms/pages/tenant-${tenantId}-salary-settings`, {
        title: `Salary Rules ${tenantId}`,
        content: config,
        published: true,
      });
    },
    onSuccess: () => {
      setSalaryDraft({});
      qc.invalidateQueries({ queryKey: ["tenant-salary-settings", tenantId] });
      toast.success("Salary & statutory formula rules saved.");
    },
    onError: (err) => toast.error(getErrorMessage(err, "Failed to save salary settings")),
  });

  const saveInvoiceMutation = useMutation({
    mutationFn: async (config: InvoiceConfigState) => {
      await api.put(`/cms/pages/tenant-${tenantId}-invoice-settings`, {
        title: `Invoice Settings ${tenantId}`,
        content: config,
        published: true,
      });
      if (config.bankName || config.accountNumber || config.ifscSwift) {
        const bankStr = `Bank: ${config.bankName || ""}\nAccount No: ${config.accountNumber || ""}\nIFSC/SWIFT: ${config.ifscSwift || ""}\nTerms: ${config.terms || ""}`;
        await api
          .put(`/v1/settings/TENANT/payments?tenantId=${tenantId}`, {
            "payments.bank_details": bankStr,
          })
          .catch(() => undefined);
      }
    },
    onSuccess: () => {
      setInvoiceDraft({});
      qc.invalidateQueries({ queryKey: ["tenant-invoice-settings", tenantId] });
      qc.invalidateQueries({ queryKey: ["settings", "TENANT"] });
      toast.success("Invoice & billing settings saved.");
    },
    onError: (err) => toast.error(getErrorMessage(err, "Failed to save invoice settings")),
  });

  const saveCustomFieldsMutation = useMutation({
    mutationFn: async (fields: CustomFieldItem[]) => {
      await api.put(`/cms/pages/tenant-${tenantId}-custom-fields`, {
        title: `Custom Fields ${tenantId}`,
        content: { fields },
        published: true,
      });
    },
    onSuccess: () => {
      setCustomFieldsDraft(null);
      qc.invalidateQueries({ queryKey: ["tenant-custom-fields", tenantId] });
      toast.success("Custom fields saved.");
    },
    onError: (err) => toast.error(getErrorMessage(err, "Failed to save custom fields")),
  });

  const saveAiMutation = useMutation({
    mutationFn: async (payload: AiSettingsState) => {
      await api.put(`/cms/pages/tenant-${tenantId}-ai-keys`, {
        title: `AI Keys ${tenantId}`,
        content: payload,
        published: true,
      });
      try {
        await api.post("/ai/settings", payload);
      } catch {
        // optional secondary sync endpoint
      }
    },
    onSuccess: () => {
      setAiDraft({});
      qc.invalidateQueries({ queryKey: ["tenant-ai-settings", tenantId] });
      qc.invalidateQueries({ queryKey: ["tenant-ai-settings-page", tenantId] });
      toast.success("AI provider configuration saved.");
    },
    onError: (err) => toast.error(getErrorMessage(err, "Failed to save AI configuration")),
  });

  const generateQrMutation = useMutation({
    mutationFn: async () => api.post<Record<string, unknown>>("/auth/2fa/totp/initiate", {}),
    onSuccess: (res) => {
      const unwrapped = (res?.data as Record<string, unknown>) || res || {};
      setQrData({
        secret: String(unwrapped.secret || ""),
        qrCodeDataUrl: String(unwrapped.qrCodeDataUrl || unwrapped.qrCode || ""),
        otpauthUrl: String(unwrapped.otpauthUrl || ""),
      });
      if (Array.isArray(unwrapped.backupCodes)) {
        setGeneratedBackupCodes(unwrapped.backupCodes.map(String));
      }
      setSetupStep(1);
      setIsSetupModalOpen(true);
    },
    onError: (err) => toast.error(getErrorMessage(err, "Failed to initialize 2FA setup")),
  });

  const enable2faMutation = useMutation({
    mutationFn: async () =>
      api.post<Record<string, unknown>>("/auth/2fa/totp/confirm", {
        password: confirmPassword,
        token: confirmTotpToken,
      }),
    onSuccess: (res) => {
      const unwrapped = (res?.data as Record<string, unknown>) || res || {};
      if (Array.isArray(unwrapped.backupCodes)) {
        setGeneratedBackupCodes(unwrapped.backupCodes.map(String));
      }
      setSetupStep(3);
      void refetch2FA();
      toast.success("Two-factor authentication activated.");
    },
    onError: (err) =>
      toast.error(getErrorMessage(err, "Failed to enable 2FA. Check your password and code.")),
  });

  const disable2faMutation = useMutation({
    mutationFn: async () =>
      api.post("/auth/2fa/disable", {
        password: disablePassword,
      }),
    onSuccess: () => {
      setIsDisableModalOpen(false);
      setDisablePassword("");
      void refetch2FA();
      toast.success("Two-factor authentication disabled.");
    },
    onError: (err) => toast.error(getErrorMessage(err, "Failed to disable 2FA")),
  });

  const copyToClipboard = (text: string, label = "Secret key") => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text).then(
        () => toast.success(`${label} copied to clipboard.`),
        () => toast.error("Unable to copy to clipboard.")
      );
    }
  };

  const downloadBackupCodes = (codes: string[]) => {
    const text =
      `MASTER HRMS - EMERGENCY BACKUP CODES\nAccount: ${profile?.email || ""}\nGenerated: ${new Date().toLocaleString("en-US", { hour12: true, timeZone: tenantDefaultTz })}\n\nEach code can only be used once:\n\n` +
      codes.map((c, i) => `${i + 1}. ${c}`).join("\n");
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `master-hrms-backup-codes-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Backup codes downloaded.");
  };

  const renderNavGroups = () => (
    <div className="space-y-4">
      {navGroups.map((group) => (
        <div key={group.groupLabel} className="space-y-1">
          <p className="px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
            {group.groupLabel}
          </p>
          {group.items.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={cn(
                  "w-full min-h-11 flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-left transition-colors cursor-pointer",
                  active
                    ? "bg-muted text-foreground font-semibold"
                    : "text-slate-700 dark:text-slate-200 hover:bg-muted/50 hover:text-foreground"
                )}
              >
                <Icon className="size-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );

  const graceEndHm = computeGraceEndHm(shiftStartTime, shiftGraceMinutes);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* Default Settings PageHeader (Matches Tenant & Super Settings Console) */}
      <PageHeader
        title="HR & Organization Settings"
        description="Configure office work timings, leave quotas, departments, approval chains, statutory rules, and account security."
        actions={
          isAdmin || isHR ? (
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/hr/settings/hr-policies">
                <Button variant="outline" className="min-h-11 px-4 text-sm font-medium gap-1.5">
                  <Sliders className="size-4" />
                  HR Policies &amp; Letters
                </Button>
              </Link>
              {isAdmin && (
                <Link href="/tenant/settings">
                  <Button variant="outline" className="min-h-11 px-4 text-sm font-medium gap-1.5">
                    <Building2 className="size-4" />
                    Workspace Settings
                  </Button>
                </Link>
              )}
            </div>
          ) : undefined
        }
      />

      {isProfileLoading ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-border/80 bg-card p-12 flex items-center justify-center gap-3 text-base text-slate-700 dark:text-slate-200"
        >
          <Loader2 className="size-5 animate-spin text-primary" />
          <span>Loading settings...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Mobile Section Drawer Trigger (< lg) */}
          <div className="lg:hidden">
            <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full min-h-11 justify-between px-4 text-base font-medium rounded-xl"
                >
                  <span className="flex items-center gap-2 truncate">
                    {activeNavItem && <activeNavItem.icon className="size-4 shrink-0 text-primary" />}
                    <span className="truncate">{activeNavItem?.label || "Settings Sections"}</span>
                  </span>
                  <Menu className="size-4 shrink-0 text-slate-600 dark:text-slate-300" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-[85vw] max-w-sm p-4 overflow-y-auto">
                <SheetHeader className="pb-3 border-b border-border/60 text-left">
                  <SheetTitle className="text-base font-bold text-foreground">
                    HR &amp; Organization Settings
                  </SheetTitle>
                </SheetHeader>
                <div className="pt-4">{renderNavGroups()}</div>
              </SheetContent>
            </Sheet>
          </div>

          {/* Left Sticky Grouped Sidebar (1:1 Default Settings UI) */}
          <aside className="hidden lg:block lg:col-span-3 lg:sticky lg:top-20">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-3">{renderNavGroups()}</CardContent>
            </Card>
          </aside>

          {/* Right Settings Panel */}
          <main className="lg:col-span-9 min-w-0 space-y-6">
            {/* 1. OFFICE TIMINGS & ORGANIZATION PROFILE */}
            {activeTab === "organization" && isAdmin && (
              <div className="space-y-6">
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="p-6 space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-border/60 pb-4">
                      <div className="space-y-1">
                        <h2 className="text-base font-bold text-foreground">
                          Default Office Work Timings &amp; Shift Policy
                        </h2>
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                          Set official check-in and check-out times, late grace window, break allowance, and half-day threshold.
                        </p>
                      </div>
                      <Button
                        type="button"
                        onClick={() => saveShiftMut.mutate()}
                        disabled={saveShiftMut.isPending || loadingShifts}
                        className="min-h-11 px-5 text-sm font-semibold bg-primary hover:bg-primary/90 text-primary-foreground gap-2 shrink-0"
                      >
                        {saveShiftMut.isPending ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Check className="size-4" />
                        )}
                        Save Changes
                      </Button>
                    </div>

                    {loadingShifts ? (
                      <div className="py-8 flex items-center justify-center gap-2 text-base text-slate-600 dark:text-slate-300">
                        <Loader2 className="size-5 animate-spin text-primary" />
                        <span>Loading shift policy...</span>
                      </div>
                    ) : (
                      <div className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                          <div className="space-y-1">
                            <Label className="text-sm font-semibold text-foreground">
                              Office In-Time (12h)
                            </Label>
                            <TimeSelect12h
                              value={shiftStartTime}
                              onChange={(val) => setShiftDraft((p) => ({ ...p, startTime: val }))}
                              aria-label="Office in-time"
                              className="[&_button]:min-h-11 [&_button]:text-base"
                            />
                            <p className="text-sm text-slate-600 dark:text-slate-300">
                              Official work start time
                            </p>
                          </div>

                          <div className="space-y-1">
                            <Label className="text-sm font-semibold text-foreground">
                              Office Out-Time (12h)
                            </Label>
                            <TimeSelect12h
                              value={shiftEndTime}
                              onChange={(val) => setShiftDraft((p) => ({ ...p, endTime: val }))}
                              aria-label="Office out-time"
                              className="[&_button]:min-h-11 [&_button]:text-base"
                            />
                            <p className="text-sm text-slate-600 dark:text-slate-300">
                              Official departure time
                            </p>
                          </div>

                          <div className="space-y-1">
                            <Label className="text-sm font-semibold text-foreground">
                              Late Grace Window
                            </Label>
                            <Select
                              value={String(shiftGraceMinutes)}
                              onValueChange={(v) =>
                                setShiftDraft((p) => ({ ...p, graceMinutes: Number(v) }))
                              }
                            >
                              <SelectTrigger className="min-h-11 text-base bg-background">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="0">0 mins (Strict On-Time)</SelectItem>
                                <SelectItem value="5">5 mins grace</SelectItem>
                                <SelectItem value="10">10 mins grace</SelectItem>
                                <SelectItem value="15">15 mins grace</SelectItem>
                                <SelectItem value="30">30 mins grace</SelectItem>
                              </SelectContent>
                            </Select>
                            <p className="text-sm text-slate-600 dark:text-slate-300">
                              Punches after this mark as late
                            </p>
                          </div>

                          <div className="space-y-1">
                            <Label className="text-sm font-semibold text-foreground">
                              Half-Day Min Hours
                            </Label>
                            <Select
                              value={String(shiftHalfDayHours)}
                              onValueChange={(v) =>
                                setShiftDraft((p) => ({ ...p, halfDayHours: Number(v) }))
                              }
                            >
                              <SelectTrigger className="min-h-11 text-base bg-background">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="3.5">3.5 hours minimum</SelectItem>
                                <SelectItem value="4">4.0 hours minimum</SelectItem>
                                <SelectItem value="4.5">4.5 hours minimum</SelectItem>
                                <SelectItem value="5">5.0 hours minimum</SelectItem>
                              </SelectContent>
                            </Select>
                            <p className="text-sm text-slate-600 dark:text-slate-300">
                              Below this counts as half-day
                            </p>
                          </div>

                          <div className="space-y-1">
                            <Label className="text-sm font-semibold text-foreground">
                              Break / Lunch Allowance
                            </Label>
                            <Select
                              value={String(shiftBreakMinutes)}
                              onValueChange={(v) =>
                                setShiftDraft((p) => ({ ...p, breakMinutes: Number(v) }))
                              }
                            >
                              <SelectTrigger className="min-h-11 text-base bg-background">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="30">30 mins break</SelectItem>
                                <SelectItem value="45">45 mins break</SelectItem>
                                <SelectItem value="60">60 mins (1 hour)</SelectItem>
                                <SelectItem value="90">90 mins break</SelectItem>
                              </SelectContent>
                            </Select>
                            <p className="text-sm text-slate-600 dark:text-slate-300">
                              Excluded from billable hours
                            </p>
                          </div>

                          <div className="space-y-1">
                            <Label className="text-sm font-semibold text-foreground">
                              Working Days Policy
                            </Label>
                            <Link
                              href="/hr/settings/hr-policies"
                              className="min-h-11 px-3 rounded-md border border-border bg-muted/40 flex items-center justify-between text-base font-medium text-foreground hover:bg-muted/70 transition-colors"
                            >
                              <span className="truncate">Manage in HR Policies</span>
                              <ArrowRight className="size-4 shrink-0 text-slate-600 dark:text-slate-300" />
                            </Link>
                            <p className="text-sm text-slate-600 dark:text-slate-300">
                              Configure weekly working days
                            </p>
                          </div>
                        </div>

                        <div className="rounded-lg border border-border/80 bg-muted/30 px-4 py-3 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                          <span className="font-semibold text-foreground">Attendance Preview: </span>
                          Check-ins between{" "}
                          <strong className="text-foreground">{formatTimeHm12h(shiftStartTime)}</strong> and{" "}
                          <strong className="text-foreground">{formatTimeHm12h(graceEndHm)}</strong> are marked{" "}
                          <strong className="text-emerald-700 dark:text-emerald-400">On-Time</strong>; later check-ins are marked{" "}
                          <strong className="text-amber-700 dark:text-amber-400">Late Arrival</strong>. Scheduled check-out is{" "}
                          <strong className="text-foreground">{formatTimeHm12h(shiftEndTime)}</strong>.
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="p-6 space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-border/60 pb-4">
                      <div className="space-y-1">
                        <h2 className="text-base font-bold text-foreground">
                          Organization Profile &amp; Regional Defaults
                        </h2>
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                          Organization name, workspace timezone, and default regional settings used across Calendar, Payroll, and Reports.
                        </p>
                      </div>
                      <Button
                        type="button"
                        onClick={() => saveOrgMut.mutate()}
                        disabled={saveOrgMut.isPending || !orgName.trim()}
                        className="min-h-11 px-5 text-sm font-semibold bg-primary hover:bg-primary/90 text-primary-foreground gap-2 shrink-0"
                      >
                        {saveOrgMut.isPending ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Check className="size-4" />
                        )}
                        Save Changes
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="space-y-1">
                        <Label htmlFor="hr-org-name" className="text-sm font-semibold text-foreground">
                          Organization Legal Name
                        </Label>
                        <Input
                          id="hr-org-name"
                          value={orgName}
                          onChange={(e) => setOrgDraft((p) => ({ ...p, name: e.target.value }))}
                          placeholder="Enter organization legal name"
                          className="min-h-11 text-base"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="hr-org-slug" className="text-sm font-semibold text-foreground">
                          Workspace Identifier
                        </Label>
                        <Input
                          id="hr-org-slug"
                          disabled
                          value={profile?.tenant?.slug || ""}
                          placeholder="Workspace slug"
                          className="min-h-11 text-base bg-muted/40"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="hr-org-email" className="text-sm font-semibold text-foreground">
                          Business Contact Email
                        </Label>
                        <Input
                          id="hr-org-email"
                          type="email"
                          value={orgEmail}
                          onChange={(e) => setOrgDraft((p) => ({ ...p, email: e.target.value }))}
                          placeholder="hr@company.com"
                          className="min-h-11 text-base"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="hr-org-phone" className="text-sm font-semibold text-foreground">
                          Primary Contact Phone
                        </Label>
                        <Input
                          id="hr-org-phone"
                          value={orgPhone}
                          onChange={(e) => setOrgDraft((p) => ({ ...p, phone: e.target.value }))}
                          placeholder="+91 98765 43210"
                          className="min-h-11 text-base"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-sm font-semibold text-foreground">
                          Default Base Currency
                        </Label>
                        <Select
                          value={orgCurrency}
                          onValueChange={(v) => setOrgDraft((p) => ({ ...p, currency: v }))}
                        >
                          <SelectTrigger className="min-h-11 text-base">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {CURRENCY_OPTIONS.map((c) => (
                              <SelectItem key={c.code} value={c.code}>
                                {c.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-sm font-semibold text-foreground">
                          Organization Timezone
                        </Label>
                        <Select
                          value={resolveIanaTimezone(orgTimezone)}
                          onValueChange={(v) => setOrgDraft((p) => ({ ...p, timezone: v }))}
                        >
                          <SelectTrigger className="min-h-11 text-base">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="max-h-72">
                            {GLOBAL_TIMEZONES.map((tz, idx) => (
                              <SelectItem key={`${tz.iana}-${idx}`} value={tz.iana}>
                                {tz.text}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="hr-org-address" className="text-sm font-semibold text-foreground">
                        Corporate Headquarters Address
                      </Label>
                      <Textarea
                        id="hr-org-address"
                        rows={3}
                        value={orgAddress}
                        onChange={(e) => setOrgDraft((p) => ({ ...p, address: e.target.value }))}
                        placeholder="Street, City, State, Country, Postal Code"
                        className="text-base"
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* 2. EMBEDDED STANDARD SETTINGS MODULES */}
            {activeTab === "company-profile" && isAdmin && <CompanyProfileSettings />}
            {activeTab === "workspace-branding" && isAdmin && <WorkspaceBrandingSettings />}
            {activeTab === "workspace" && isAdmin && <WorkspaceAdminSettings />}
            {activeTab === "system-settings" && isAdmin && (
              <SharedSettingsShell scope="TENANT" tenantId={profile?.tenant_id || profile?.tenant?.id} />
            )}

            {/* 3. LEAVE TYPES & QUOTAS */}
            {activeTab === "leave-types" && isHR && (
              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardContent className="p-6 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-border/60 pb-4">
                    <div className="space-y-1">
                      <h2 className="text-base font-bold text-foreground">
                        Leave Categories &amp; Annual Quotas
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        Manage annual leave types, yearly day allocations, and calendar color indicators ({leaveTypes.length} configured).
                      </p>
                    </div>
                  </div>

                  {/* Add New Leave Type */}
                  <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-4">
                    <p className="text-sm font-semibold text-foreground">Add Leave Category</p>
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                      <div className="md:col-span-5 space-y-1">
                        <Label htmlFor="new-lt-name" className="text-sm font-medium text-foreground">
                          Leave Type Name
                        </Label>
                        <Input
                          id="new-lt-name"
                          placeholder="e.g. Casual Leave, Sick Leave"
                          value={newLTName}
                          onChange={(e) => setNewLTName(e.target.value)}
                          className="min-h-11 text-base bg-background"
                        />
                      </div>

                      <div className="md:col-span-2 space-y-1">
                        <Label htmlFor="new-lt-days" className="text-sm font-medium text-foreground">
                          Days / Year
                        </Label>
                        <Input
                          id="new-lt-days"
                          type="number"
                          min={0}
                          value={newLTDays}
                          onChange={(e) => setNewLTDays(Number(e.target.value))}
                          className="min-h-11 text-base tabular-nums bg-background"
                        />
                      </div>

                      <div className="md:col-span-2 space-y-1">
                        <Label htmlFor="new-lt-color" className="text-sm font-medium text-foreground">
                          Color
                        </Label>
                        <div className="min-h-11 px-3 rounded-md border border-border bg-background flex items-center gap-2">
                          <input
                            id="new-lt-color"
                            type="color"
                            value={newLTColor}
                            onChange={(e) => setNewLTColor(e.target.value)}
                            className="size-6 rounded border-0 cursor-pointer p-0"
                            aria-label="Leave category badge color"
                          />
                          <span className="text-sm font-mono uppercase text-slate-700 dark:text-slate-200">
                            {newLTColor}
                          </span>
                        </div>
                      </div>

                      <div className="md:col-span-3">
                        <Button
                          type="button"
                          onClick={() =>
                            newLTName.trim() &&
                            addLT.mutate({
                              name: newLTName.trim(),
                              days: newLTDays,
                              color: newLTColor,
                            })
                          }
                          disabled={!newLTName.trim() || addLT.isPending}
                          className="w-full min-h-11 text-sm font-semibold bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
                        >
                          {addLT.isPending ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Plus className="size-4" />
                          )}
                          Add Category
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* Leave Types List */}
                  {loadingLeaveTypes ? (
                    <div className="py-8 flex items-center justify-center gap-2 text-base text-slate-600 dark:text-slate-300">
                      <Loader2 className="size-5 animate-spin text-primary" />
                      <span>Loading leave categories...</span>
                    </div>
                  ) : leaveTypes.length === 0 ? (
                    <EmptyState
                      compact
                      title="No leave categories configured yet"
                      description="Use the form above to add your organization's annual leave types."
                    />
                  ) : (
                    <div className="divide-y divide-border/80 border border-border/80 rounded-xl overflow-hidden">
                      {leaveTypes.map((lt) => (
                        <div
                          key={lt.id}
                          className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-muted/25 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="size-4 rounded-full border border-border shrink-0"
                              style={{ backgroundColor: lt.color }}
                            />
                            <div className="min-w-0">
                              <p className="text-base font-semibold text-foreground truncate">{lt.name}</p>
                              <p className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                                {lt.daysPerYear} days per year
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() =>
                                setEditingLT({
                                  id: lt.id,
                                  name: lt.name,
                                  daysPerYear: lt.daysPerYear,
                                  color: lt.color,
                                })
                              }
                              className="min-h-11 px-3.5 text-sm font-medium gap-1.5"
                            >
                              <Edit2 className="size-4" />
                              Edit
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              onClick={() => delLT.mutate(lt.id)}
                              disabled={delLT.isPending}
                              className="min-h-11 min-w-11 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              aria-label={`Delete ${lt.name}`}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* 4. DEPARTMENTS & TEAMS */}
            {activeTab === "departments" && isHR && (
              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardContent className="p-6 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-border/60 pb-4">
                    <div className="space-y-1">
                      <h2 className="text-base font-bold text-foreground">
                        Departments &amp; Teams
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        Create, rename, and organize business units ({rawDepts.length} departments ·{" "}
                        {rawDepts.reduce((sum, d) => sum + (d._count?.employees ?? 0), 0)} employees).
                      </p>
                    </div>
                  </div>

                  {/* Add Department */}
                  <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-4">
                    <p className="text-sm font-semibold text-foreground">Add Department</p>
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                      <div className="md:col-span-4 space-y-1">
                        <Label htmlFor="new-dept-name" className="text-sm font-medium text-foreground">
                          Department Name
                        </Label>
                        <Input
                          id="new-dept-name"
                          placeholder="e.g. Engineering"
                          value={newDeptName}
                          onChange={(e) => setNewDeptName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && newDeptName.trim()) {
                              addDept.mutate({
                                name: newDeptName.trim(),
                                description: newDeptDescription.trim() || undefined,
                              });
                            }
                          }}
                          className="min-h-11 text-base bg-background"
                        />
                      </div>
                      <div className="md:col-span-5 space-y-1">
                        <Label htmlFor="new-dept-desc" className="text-sm font-medium text-foreground">
                          Description (Optional)
                        </Label>
                        <Input
                          id="new-dept-desc"
                          placeholder="Short description of team scope"
                          value={newDeptDescription}
                          onChange={(e) => setNewDeptDescription(e.target.value)}
                          className="min-h-11 text-base bg-background"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <Button
                          type="button"
                          onClick={() =>
                            newDeptName.trim() &&
                            addDept.mutate({
                              name: newDeptName.trim(),
                              description: newDeptDescription.trim() || undefined,
                            })
                          }
                          disabled={!newDeptName.trim() || addDept.isPending}
                          className="w-full min-h-11 text-sm font-semibold bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
                        >
                          {addDept.isPending ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Plus className="size-4" />
                          )}
                          Add Department
                        </Button>
                      </div>
                    </div>
                  </div>

                  {rawDepts.length > 4 && (
                    <Input
                      placeholder="Filter departments by name..."
                      value={deptSearch}
                      onChange={(e) => setDeptSearch(e.target.value)}
                      className="min-h-11 text-base max-w-sm"
                    />
                  )}

                  {loadingDepts ? (
                    <div className="py-8 flex items-center justify-center gap-2 text-base text-slate-600 dark:text-slate-300">
                      <Loader2 className="size-5 animate-spin text-primary" />
                      <span>Loading departments...</span>
                    </div>
                  ) : rawDepts.length === 0 ? (
                    <EmptyState
                      compact
                      title="No departments configured yet"
                      description="Add your organization's departments using the form above."
                    />
                  ) : (
                    <div className="divide-y divide-border/80 border border-border/80 rounded-xl overflow-hidden">
                      {rawDepts
                        .filter(
                          (d) =>
                            !deptSearch.trim() ||
                            d.name.toLowerCase().includes(deptSearch.trim().toLowerCase())
                        )
                        .map((dept) => (
                          <div
                            key={dept.id}
                            className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-muted/25 transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="size-10 rounded-lg bg-muted text-foreground flex items-center justify-center shrink-0">
                                <Briefcase className="size-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-base font-semibold text-foreground truncate">
                                  {dept.name}
                                </p>
                                {dept.description && (
                                  <p className="text-sm text-slate-600 dark:text-slate-300 truncate">
                                    {dept.description}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="text-sm font-medium px-2.5 py-1">
                                {dept._count?.employees ?? 0} emp
                                {(dept._count?.employees ?? 0) === 1 ? "" : "s"}
                              </Badge>
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() => {
                                  setEditingDept(dept);
                                  setEditDeptName(dept.name);
                                  setEditDeptDescription(dept.description || "");
                                }}
                                className="min-h-11 px-3.5 text-sm font-medium gap-1.5"
                              >
                                <Edit2 className="size-4" />
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                onClick={() => delDept.mutate(dept.id)}
                                disabled={delDept.isPending}
                                className="min-h-11 min-w-11 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                aria-label={`Delete ${dept.name}`}
                              >
                                <Trash2 className="size-4" />
                              </Button>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* 5. APPROVAL WORKFLOWS */}
            {activeTab === "approvals" && isAdmin && (
              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardContent className="p-6 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-border/60 pb-4">
                    <div className="space-y-1">
                      <h2 className="text-base font-bold text-foreground">
                        Multi-Tier Approval Workflows
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        Configure reviewer tiers, auto-approval SLA windows, and notification routing for HR requests.
                      </p>
                    </div>
                    <Button
                      type="button"
                      onClick={() => saveApprovalsMutation.mutate(approvalWorkflows)}
                      disabled={saveApprovalsMutation.isPending || loadingApprovals}
                      className="min-h-11 px-5 text-sm font-semibold bg-primary hover:bg-primary/90 text-primary-foreground gap-2 shrink-0"
                    >
                      {saveApprovalsMutation.isPending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Check className="size-4" />
                      )}
                      Save Changes
                    </Button>
                  </div>

                  {loadingApprovals ? (
                    <div className="py-8 flex items-center justify-center gap-2 text-base text-slate-600 dark:text-slate-300">
                      <Loader2 className="size-5 animate-spin text-primary" />
                      <span>Loading approval workflows...</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {approvalWorkflows.map((w) => (
                        <div
                          key={w.id}
                          className="p-5 rounded-xl border border-border/80 bg-card space-y-4"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-0.5">
                              <h3 className="text-base font-semibold text-foreground">{w.name}</h3>
                              <p className="text-sm text-slate-600 dark:text-slate-300">{w.module}</p>
                            </div>
                            <Badge variant="outline" className="text-xs font-semibold shrink-0">
                              {w.levels}-Tier
                            </Badge>
                          </div>

                          <div className="space-y-4">
                            <div className="space-y-1">
                              <Label className="text-sm font-medium text-foreground">
                                Tier 1 Reviewer
                              </Label>
                              <Input
                                value={w.tier1Role}
                                onChange={(e) =>
                                  setApprovalsDraft(
                                    approvalWorkflows.map((item) =>
                                      item.id === w.id ? { ...item, tier1Role: e.target.value } : item
                                    )
                                  )
                                }
                                className="min-h-11 text-base"
                              />
                            </div>

                            {w.tier2Role !== undefined && (
                              <div className="space-y-1">
                                <Label className="text-sm font-medium text-foreground">
                                  Tier 2 Approver
                                </Label>
                                <Input
                                  value={w.tier2Role}
                                  onChange={(e) =>
                                    setApprovalsDraft(
                                      approvalWorkflows.map((item) =>
                                        item.id === w.id
                                          ? { ...item, tier2Role: e.target.value }
                                          : item
                                      )
                                    )
                                  }
                                  className="min-h-11 text-base"
                                />
                              </div>
                            )}

                            {w.tier3Role !== undefined && (
                              <div className="space-y-1">
                                <Label className="text-sm font-medium text-foreground">
                                  Tier 3 Executive Clearance
                                </Label>
                                <Input
                                  value={w.tier3Role}
                                  onChange={(e) =>
                                    setApprovalsDraft(
                                      approvalWorkflows.map((item) =>
                                        item.id === w.id
                                          ? { ...item, tier3Role: e.target.value }
                                          : item
                                      )
                                    )
                                  }
                                  className="min-h-11 text-base"
                                />
                              </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border/60">
                              <div className="space-y-1">
                                <Label className="text-sm font-medium text-foreground">
                                  Auto-Pass SLA (Days)
                                </Label>
                                <Input
                                  type="number"
                                  min={0}
                                  max={30}
                                  value={w.autoApproveDays}
                                  onChange={(e) =>
                                    setApprovalsDraft(
                                      approvalWorkflows.map((item) =>
                                        item.id === w.id
                                          ? {
                                              ...item,
                                              autoApproveDays: Number.parseInt(e.target.value, 10) || 0,
                                            }
                                          : item
                                      )
                                    )
                                  }
                                  className="min-h-11 text-base tabular-nums"
                                />
                              </div>

                              <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 px-3 min-h-11 self-end">
                                <span className="text-sm font-medium text-foreground">
                                  Instant Alerts
                                </span>
                                <Switch
                                  checked={w.notifySlack}
                                  onCheckedChange={(checked) =>
                                    setApprovalsDraft(
                                      approvalWorkflows.map((item) =>
                                        item.id === w.id ? { ...item, notifySlack: checked } : item
                                      )
                                    )
                                  }
                                  aria-label={`Instant alerts for ${w.name}`}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* 6. SALARY & STATUTORY */}
            {activeTab === "salary-settings" && isAdmin && (
              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardContent className="p-6 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-border/60 pb-4">
                    <div className="space-y-1">
                      <h2 className="text-base font-bold text-foreground">
                        Salary Allowances &amp; Statutory Rules
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        Configure percentage formulas for Dearness Allowance, HRA, Provident Fund, Professional Tax, and Overtime.
                      </p>
                    </div>
                    <Button
                      type="button"
                      onClick={() => saveSalaryMutation.mutate(salaryConfig)}
                      disabled={saveSalaryMutation.isPending || loadingSalary}
                      className="min-h-11 px-5 text-sm font-semibold bg-primary hover:bg-primary/90 text-primary-foreground gap-2 shrink-0"
                    >
                      {saveSalaryMutation.isPending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Check className="size-4" />
                      )}
                      Save Changes
                    </Button>
                  </div>

                  {loadingSalary ? (
                    <div className="py-8 flex items-center justify-center gap-2 text-base text-slate-600 dark:text-slate-300">
                      <Loader2 className="size-5 animate-spin text-primary" />
                      <span>Loading salary rules...</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                      <div className="space-y-1">
                        <Label className="text-sm font-semibold text-foreground">
                          Dearness Allowance (% of Basic)
                        </Label>
                        <Input
                          type="number"
                          value={salaryConfig.daPercent}
                          onChange={(e) => setSalaryDraft((p) => ({ ...p, daPercent: e.target.value }))}
                          className="min-h-11 text-base tabular-nums"
                        />
                        <p className="text-sm text-slate-600 dark:text-slate-300">Standard 10% – 15%</p>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-sm font-semibold text-foreground">
                          HRA (% of Basic)
                        </Label>
                        <Input
                          type="number"
                          value={salaryConfig.hraPercent}
                          onChange={(e) => setSalaryDraft((p) => ({ ...p, hraPercent: e.target.value }))}
                          className="min-h-11 text-base tabular-nums"
                        />
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                          Metro 50% / Non-Metro 40%
                        </p>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-sm font-semibold text-foreground">
                          Employee PF Contribution (%)
                        </Label>
                        <Input
                          type="number"
                          value={salaryConfig.pfEmployeePercent}
                          onChange={(e) =>
                            setSalaryDraft((p) => ({ ...p, pfEmployeePercent: e.target.value }))
                          }
                          className="min-h-11 text-base tabular-nums"
                        />
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                          Statutory employee share (12%)
                        </p>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-sm font-semibold text-foreground">
                          Employer PF Matching (%)
                        </Label>
                        <Input
                          type="number"
                          value={salaryConfig.pfEmployerPercent}
                          onChange={(e) =>
                            setSalaryDraft((p) => ({ ...p, pfEmployerPercent: e.target.value }))
                          }
                          className="min-h-11 text-base tabular-nums"
                        />
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                          Employer matching share (12%)
                        </p>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-sm font-semibold text-foreground">
                          Monthly Professional Tax (₹)
                        </Label>
                        <Input
                          type="number"
                          value={salaryConfig.professionalTax}
                          onChange={(e) =>
                            setSalaryDraft((p) => ({ ...p, professionalTax: e.target.value }))
                          }
                          className="min-h-11 text-base tabular-nums"
                        />
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                          Fixed monthly deduction
                        </p>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-sm font-semibold text-foreground">
                          Overtime Hourly Multiplier
                        </Label>
                        <Input
                          type="number"
                          step="0.1"
                          value={salaryConfig.overtimeHourlyMultiplier}
                          onChange={(e) =>
                            setSalaryDraft((p) => ({
                              ...p,
                              overtimeHourlyMultiplier: e.target.value,
                            }))
                          }
                          className="min-h-11 text-base tabular-nums"
                        />
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                          e.g. 1.5x regular hourly wage
                        </p>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* 7. INVOICE & BILLING TERMS */}
            {activeTab === "invoice-settings" && isAdmin && (
              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardContent className="p-6 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-border/60 pb-4">
                    <div className="space-y-1">
                      <h2 className="text-base font-bold text-foreground">
                        Invoice &amp; Billing Terms
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        Configure sequence prefixes, payment due days, beneficiary bank details, and standard terms.
                      </p>
                    </div>
                    <Button
                      type="button"
                      onClick={() => saveInvoiceMutation.mutate(invoiceConfig)}
                      disabled={saveInvoiceMutation.isPending || loadingInvoice}
                      className="min-h-11 px-5 text-sm font-semibold bg-primary hover:bg-primary/90 text-primary-foreground gap-2 shrink-0"
                    >
                      {saveInvoiceMutation.isPending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Check className="size-4" />
                      )}
                      Save Changes
                    </Button>
                  </div>

                  {loadingInvoice ? (
                    <div className="py-8 flex items-center justify-center gap-2 text-base text-slate-600 dark:text-slate-300">
                      <Loader2 className="size-5 animate-spin text-primary" />
                      <span>Loading billing settings...</span>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        <div className="space-y-1">
                          <Label className="text-sm font-semibold text-foreground">
                            Invoice Prefix
                          </Label>
                          <Input
                            value={invoiceConfig.invoicePrefix}
                            onChange={(e) =>
                              setInvoiceDraft((p) => ({ ...p, invoicePrefix: e.target.value }))
                            }
                            placeholder="INV-"
                            className="min-h-11 text-base font-mono"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-sm font-semibold text-foreground">
                            Estimate Prefix
                          </Label>
                          <Input
                            value={invoiceConfig.estimatePrefix}
                            onChange={(e) =>
                              setInvoiceDraft((p) => ({ ...p, estimatePrefix: e.target.value }))
                            }
                            placeholder="EST-"
                            className="min-h-11 text-base font-mono"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-sm font-semibold text-foreground">
                            Standard Due Days
                          </Label>
                          <Input
                            type="number"
                            min={0}
                            value={invoiceConfig.dueDays}
                            onChange={(e) =>
                              setInvoiceDraft((p) => ({ ...p, dueDays: e.target.value }))
                            }
                            className="min-h-11 text-base tabular-nums"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4 border-t border-border/60">
                        <div className="space-y-1">
                          <Label className="text-sm font-semibold text-foreground">
                            Beneficiary Bank Name
                          </Label>
                          <Input
                            value={invoiceConfig.bankName}
                            onChange={(e) =>
                              setInvoiceDraft((p) => ({ ...p, bankName: e.target.value }))
                            }
                            placeholder="Enter bank name"
                            className="min-h-11 text-base"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-sm font-semibold text-foreground">
                            Bank Account Number
                          </Label>
                          <Input
                            value={invoiceConfig.accountNumber}
                            onChange={(e) =>
                              setInvoiceDraft((p) => ({ ...p, accountNumber: e.target.value }))
                            }
                            placeholder="Enter account number"
                            className="min-h-11 text-base tabular-nums"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-sm font-semibold text-foreground">
                            IFSC / SWIFT Code
                          </Label>
                          <Input
                            value={invoiceConfig.ifscSwift}
                            onChange={(e) =>
                              setInvoiceDraft((p) => ({ ...p, ifscSwift: e.target.value }))
                            }
                            placeholder="Enter IFSC or SWIFT"
                            className="min-h-11 text-base font-mono"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-sm font-semibold text-foreground">
                          Standard Invoice Terms &amp; Conditions
                        </Label>
                        <Textarea
                          rows={4}
                          value={invoiceConfig.terms}
                          onChange={(e) => setInvoiceDraft((p) => ({ ...p, terms: e.target.value }))}
                          className="text-base"
                        />
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* 8. DYNAMIC CUSTOM FIELDS */}
            {activeTab === "custom-fields" && isAdmin && (
              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardContent className="p-6 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-border/60 pb-4">
                    <div className="space-y-1">
                      <h2 className="text-base font-bold text-foreground">
                        Dynamic Custom Fields
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        Extend entity schemas across Employees, Projects, Clients, and Helpdesk Tickets.
                      </p>
                    </div>
                    <Button
                      type="button"
                      onClick={() => setIsAddCustomFieldOpen(true)}
                      className="min-h-11 px-5 text-sm font-semibold bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5 shrink-0"
                    >
                      <Plus className="size-4" />
                      Add Custom Field
                    </Button>
                  </div>

                  {loadingCustomFields ? (
                    <div className="py-8 flex items-center justify-center gap-2 text-base text-slate-600 dark:text-slate-300">
                      <Loader2 className="size-5 animate-spin text-primary" />
                      <span>Loading custom fields...</span>
                    </div>
                  ) : customFields.length === 0 ? (
                    <EmptyState
                      compact
                      title="No custom fields configured"
                      description="Add custom fields to capture extra attributes on employee or client records."
                    />
                  ) : (
                    <div className="overflow-x-auto border border-border/80 rounded-xl">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-muted/40 border-b border-border/80 text-slate-700 dark:text-slate-200">
                          <tr>
                            <th className="px-4 py-3 font-semibold">Module</th>
                            <th className="px-4 py-3 font-semibold">Field Label</th>
                            <th className="px-4 py-3 font-semibold">Type</th>
                            <th className="px-4 py-3 font-semibold">Options</th>
                            <th className="px-4 py-3 font-semibold">Required</th>
                            <th className="px-4 py-3 font-semibold text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/70">
                          {customFields.map((cf) => (
                            <tr key={cf.id} className="hover:bg-muted/20">
                              <td className="px-4 py-3">
                                <Badge variant="outline" className="text-xs font-medium">
                                  {cf.module}
                                </Badge>
                              </td>
                              <td className="px-4 py-3 font-semibold text-foreground">{cf.label}</td>
                              <td className="px-4 py-3 text-slate-700 dark:text-slate-200">{cf.type}</td>
                              <td className="px-4 py-3 text-slate-600 dark:text-slate-300 max-w-xs truncate">
                                {cf.options || "—"}
                              </td>
                              <td className="px-4 py-3 text-slate-700 dark:text-slate-200">
                                {cf.required ? "Required" : "Optional"}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  onClick={() => {
                                    if (window.confirm(`Remove custom field "${cf.label}"?`)) {
                                      const updated = customFields.filter((i) => i.id !== cf.id);
                                      setCustomFieldsDraft(updated);
                                      saveCustomFieldsMutation.mutate(updated);
                                    }
                                  }}
                                  className="min-h-11 min-w-11 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                  aria-label={`Remove ${cf.label}`}
                                >
                                  <Trash2 className="size-4" />
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* 9. HR MODULE DIRECTORY */}
            {activeTab === "config-hub" && isAdmin && (
              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardContent className="p-6 space-y-6">
                  <div className="border-b border-border/60 pb-4 space-y-1">
                    <h2 className="text-base font-bold text-foreground">
                      HR Module Configuration Directory
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      Jump directly to module-level policies, hardware terminals, document templates, and subscription settings.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {HRMS_CONFIG_MODULES.map((mod) => {
                      const ModIcon = mod.icon;
                      return (
                        <Link
                          key={mod.title}
                          href={mod.url}
                          className="p-4 rounded-xl border border-border/80 bg-card hover:bg-muted/30 transition-colors flex flex-col justify-between gap-3"
                        >
                          <div className="flex items-start gap-3">
                            <div className="size-10 rounded-lg bg-muted text-foreground flex items-center justify-center shrink-0">
                              <ModIcon className="size-5" />
                            </div>
                            <div className="space-y-1 min-w-0">
                              <h3 className="text-base font-semibold text-foreground">{mod.title}</h3>
                              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                                {mod.description}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center justify-end gap-1.5 text-sm font-semibold text-primary pt-2 border-t border-border/60">
                            <span>Open Configuration</span>
                            <ArrowRight className="size-4" />
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 10. AI MODEL KEYS (Clean Flat UI, No Gradients / Idle Pulse) */}
            {activeTab === "ai-settings" && isAdmin && (
              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardContent className="p-6 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-border/60 pb-4">
                    <div className="space-y-1">
                      <h2 className="text-base font-bold text-foreground">
                        AI Provider Credentials
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        Configure optional LLM API keys and default models for workspace generation tools.
                      </p>
                    </div>
                    <Button
                      type="button"
                      onClick={() => saveAiMutation.mutate(aiSettings)}
                      disabled={saveAiMutation.isPending || loadingAi}
                      className="min-h-11 px-5 text-sm font-semibold bg-primary hover:bg-primary/90 text-primary-foreground gap-2 shrink-0"
                    >
                      {saveAiMutation.isPending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Check className="size-4" />
                      )}
                      Save Changes
                    </Button>
                  </div>

                  {loadingAi ? (
                    <div className="py-8 flex items-center justify-center gap-2 text-base text-slate-600 dark:text-slate-300">
                      <Loader2 className="size-5 animate-spin text-primary" />
                      <span>Loading AI configuration...</span>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      <div className="space-y-1 max-w-md">
                        <Label className="text-sm font-semibold text-foreground">
                          Default Provider
                        </Label>
                        <Select
                          value={aiSettings.provider}
                          onValueChange={(val) => setAiDraft((p) => ({ ...p, provider: val }))}
                        >
                          <SelectTrigger className="min-h-11 text-base">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="openai">OpenAI (GPT-4o)</SelectItem>
                            <SelectItem value="gemini">Google Gemini</SelectItem>
                            <SelectItem value="claude">Anthropic Claude</SelectItem>
                            <SelectItem value="groq">Groq (Llama 3)</SelectItem>
                            <SelectItem value="deepseek">DeepSeek</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 p-4 rounded-xl border border-border/80 bg-muted/20">
                        <div className="space-y-1">
                          <Label className="text-sm font-semibold text-foreground">
                            OpenAI API Key
                          </Label>
                          <Input
                            type="password"
                            placeholder="sk-proj-..."
                            value={aiSettings.openaiKey}
                            onChange={(e) => setAiDraft((p) => ({ ...p, openaiKey: e.target.value }))}
                            className="min-h-11 text-base bg-background"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-sm font-semibold text-foreground">
                            OpenAI Model
                          </Label>
                          <Select
                            value={aiSettings.openaiModel}
                            onValueChange={(val) => setAiDraft((p) => ({ ...p, openaiModel: val }))}
                          >
                            <SelectTrigger className="min-h-11 text-base bg-background">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="gpt-4o">gpt-4o</SelectItem>
                              <SelectItem value="gpt-4o-mini">gpt-4o-mini</SelectItem>
                              <SelectItem value="gpt-4-turbo">gpt-4-turbo</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-sm font-semibold text-foreground">
                            Google Gemini API Key
                          </Label>
                          <Input
                            type="password"
                            placeholder="AIzaSy..."
                            value={aiSettings.geminiKey}
                            onChange={(e) => setAiDraft((p) => ({ ...p, geminiKey: e.target.value }))}
                            className="min-h-11 text-base bg-background"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-sm font-semibold text-foreground">
                            Gemini Model
                          </Label>
                          <Select
                            value={aiSettings.geminiModel}
                            onValueChange={(val) => setAiDraft((p) => ({ ...p, geminiModel: val }))}
                          >
                            <SelectTrigger className="min-h-11 text-base bg-background">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="gemini-1.5-pro">gemini-1.5-pro</SelectItem>
                              <SelectItem value="gemini-1.5-flash">gemini-1.5-flash</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-sm font-semibold text-foreground">
                            Anthropic Claude API Key
                          </Label>
                          <Input
                            type="password"
                            placeholder="sk-ant-api..."
                            value={aiSettings.claudeKey}
                            onChange={(e) => setAiDraft((p) => ({ ...p, claudeKey: e.target.value }))}
                            className="min-h-11 text-base bg-background"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-sm font-semibold text-foreground">
                            Claude Model
                          </Label>
                          <Select
                            value={aiSettings.claudeModel}
                            onValueChange={(val) => setAiDraft((p) => ({ ...p, claudeModel: val }))}
                          >
                            <SelectTrigger className="min-h-11 text-base bg-background">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="claude-3-5-sonnet-20240620">claude-3-5-sonnet</SelectItem>
                              <SelectItem value="claude-3-haiku-20240307">claude-3-haiku</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* 11. SECURITY & 2FA */}
            {activeTab === "security" && (
              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardContent className="p-6 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-border/60 pb-4">
                    <div className="space-y-1">
                      <h2 className="text-base font-bold text-foreground">
                        Security &amp; Two-Factor Authentication
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        Protect your account with TOTP authenticator apps and emergency backup codes.
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-sm font-semibold px-3 py-1 shrink-0",
                        twoFactorStatus?.twoFactorEnabled
                          ? "border-emerald-600/30 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40"
                          : "border-amber-600/30 text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40"
                      )}
                    >
                      {twoFactorStatus?.twoFactorEnabled ? "Enabled" : "Not Configured"}
                    </Badge>
                  </div>

                  <div className="rounded-xl border border-border/80 bg-muted/20 p-4 flex items-start gap-3">
                    {twoFactorStatus?.twoFactorEnabled ? (
                      <CheckCircle2 className="size-5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <ShieldAlert className="size-5 text-amber-600 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1">
                      <p className="text-base font-semibold text-foreground">
                        {twoFactorStatus?.twoFactorEnabled
                          ? "Two-Factor Authentication is active"
                          : "Enable two-factor protection for your account"}
                      </p>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {twoFactorStatus?.twoFactorEnabled
                          ? "Sign-ins to your account require a 6-digit verification code in addition to your password."
                          : "Add an authenticator app or email OTP verification to guard against unauthorized sign-ins."}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
                    <div className="p-4 rounded-xl border border-border/80 bg-card space-y-1">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                        Verification Destination
                      </p>
                      <p className="text-base font-semibold text-foreground truncate">
                        {twoFactorStatus?.maskedEmail || profile?.email || "Not set"}
                      </p>
                    </div>
                    <div className="p-4 rounded-xl border border-border/80 bg-card space-y-1">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                        Organization Timezone
                      </p>
                      <p className="text-base font-semibold text-foreground flex items-center gap-1.5">
                        <Globe className="size-4 text-slate-600 dark:text-slate-300 shrink-0" />
                        <span className="truncate">{tenantDefaultTz}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-border/60">
                    {twoFactorStatus?.twoFactorEnabled ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsDisableModalOpen(true)}
                        className="min-h-11 px-4 text-sm font-semibold text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        Disable 2FA
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        onClick={() => generateQrMutation.mutate()}
                        disabled={generateQrMutation.isPending}
                        className="min-h-11 px-5 text-sm font-semibold bg-primary hover:bg-primary/90 text-primary-foreground gap-2"
                      >
                        {generateQrMutation.isPending ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <ShieldCheck className="size-4" />
                        )}
                        Setup Authenticator App (2FA)
                      </Button>
                    )}

                    <Link href="/profile">
                      <Button type="button" variant="outline" className="min-h-11 px-4 text-sm font-medium gap-1.5">
                        <ExternalLink className="size-4" />
                        Account Profile Security
                      </Button>
                    </Link>
                    <Link href="/tenant/settings">
                      <Button type="button" variant="outline" className="min-h-11 px-4 text-sm font-medium gap-1.5">
                        <HelpCircle className="size-4" />
                        Workspace Security Policy
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 12. CONNECTED EMAIL ACCOUNTS */}
            {activeTab === "email" && <UserEmailAccountsSettings />}
          </main>
        </div>
      )}

      {/* ── Edit Leave Type Modal ─────────────────────────────────────────── */}
      <Dialog open={Boolean(editingLT)} onOpenChange={(o) => !o && setEditingLT(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-foreground">
              Edit Leave Category
            </DialogTitle>
            <DialogDescription className="text-sm text-slate-600 dark:text-slate-300">
              Update the leave category name, annual quota, and calendar badge color.
            </DialogDescription>
          </DialogHeader>

          {editingLT && (
            <div className="space-y-5 py-2">
              <div className="space-y-1">
                <Label className="text-sm font-semibold text-foreground">Leave Type Name</Label>
                <Input
                  value={editingLT.name}
                  onChange={(e) => setEditingLT({ ...editingLT, name: e.target.value })}
                  className="min-h-11 text-base"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <Label className="text-sm font-semibold text-foreground">Days / Year</Label>
                  <Input
                    type="number"
                    min={0}
                    value={editingLT.daysPerYear}
                    onChange={(e) =>
                      setEditingLT({ ...editingLT, daysPerYear: Number(e.target.value) })
                    }
                    className="min-h-11 text-base tabular-nums"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-sm font-semibold text-foreground">Color</Label>
                  <div className="min-h-11 px-3 rounded-md border border-border flex items-center gap-2">
                    <input
                      type="color"
                      value={editingLT.color || "#3B82F6"}
                      onChange={(e) => setEditingLT({ ...editingLT, color: e.target.value })}
                      className="size-6 rounded border-0 cursor-pointer p-0"
                    />
                    <span className="text-sm font-mono uppercase text-slate-700 dark:text-slate-200">
                      {editingLT.color || "#3B82F6"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="pt-3 border-t border-border/60 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditingLT(null)}
              className="min-h-11 px-4 text-sm"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={editLT.isPending || !editingLT?.name.trim()}
              onClick={() => {
                if (editingLT && editingLT.name.trim()) {
                  editLT.mutate({
                    id: editingLT.id,
                    name: editingLT.name.trim(),
                    days: editingLT.daysPerYear,
                    color: editingLT.color,
                  });
                }
              }}
              className="min-h-11 px-5 text-sm font-semibold bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
            >
              {editLT.isPending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Edit Department Modal ─────────────────────────────────────────── */}
      <Dialog
        open={Boolean(editingDept)}
        onOpenChange={(open) => {
          if (!open) {
            setEditingDept(null);
            setEditDeptName("");
            setEditDeptDescription("");
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-foreground">Edit Department</DialogTitle>
            <DialogDescription className="text-sm text-slate-600 dark:text-slate-300">
              Update department name and team description.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-5 py-2">
            <div className="space-y-1">
              <Label className="text-sm font-semibold text-foreground">Department Name *</Label>
              <Input
                value={editDeptName}
                onChange={(e) => setEditDeptName(e.target.value)}
                className="min-h-11 text-base"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-sm font-semibold text-foreground">Description</Label>
              <Textarea
                rows={3}
                value={editDeptDescription}
                onChange={(e) => setEditDeptDescription(e.target.value)}
                className="text-base"
              />
            </div>
          </div>
          <DialogFooter className="pt-3 border-t border-border/60 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setEditingDept(null);
                setEditDeptName("");
                setEditDeptDescription("");
              }}
              className="min-h-11 px-4 text-sm"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!editDeptName.trim() || editDept.isPending}
              onClick={() =>
                editingDept &&
                editDept.mutate({
                  id: editingDept.id,
                  name: editDeptName.trim(),
                  description: editDeptDescription.trim() || undefined,
                })
              }
              className="min-h-11 px-5 text-sm font-semibold bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
            >
              {editDept.isPending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Add Custom Field Modal ────────────────────────────────────────── */}
      <Dialog open={isAddCustomFieldOpen} onOpenChange={setIsAddCustomFieldOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-foreground">
              Add Dynamic Custom Field
            </DialogTitle>
            <DialogDescription className="text-sm text-slate-600 dark:text-slate-300">
              Extend schemas for Employees, Projects, Clients, or Helpdesk Tickets.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const newField: CustomFieldItem = {
                id: `cf-${Date.now()}`,
                module: customFieldForm.module,
                label: customFieldForm.label.trim(),
                type: customFieldForm.type,
                options: customFieldForm.options.trim(),
                required: customFieldForm.required,
              };
              const updated = [...customFields, newField];
              setCustomFieldsDraft(updated);
              saveCustomFieldsMutation.mutate(updated);
              setIsAddCustomFieldOpen(false);
              setCustomFieldForm({
                module: "Employees",
                label: "",
                type: "Text",
                options: "",
                required: false,
              });
            }}
            className="space-y-5 py-2"
          >
            <div className="space-y-1">
              <Label className="text-sm font-semibold text-foreground">Target Module *</Label>
              <Select
                value={customFieldForm.module}
                onValueChange={(v) => setCustomFieldForm((p) => ({ ...p, module: v }))}
              >
                <SelectTrigger className="min-h-11 text-base">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Employees">Employees</SelectItem>
                  <SelectItem value="Projects">Projects</SelectItem>
                  <SelectItem value="Clients">Clients &amp; CRM</SelectItem>
                  <SelectItem value="Helpdesk">Helpdesk Tickets</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-sm font-semibold text-foreground">Field Label *</Label>
              <Input
                required
                placeholder="e.g. Blood Group"
                value={customFieldForm.label}
                onChange={(e) => setCustomFieldForm((p) => ({ ...p, label: e.target.value }))}
                className="min-h-11 text-base"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-sm font-semibold text-foreground">Field Data Type *</Label>
              <Select
                value={customFieldForm.type}
                onValueChange={(v) => setCustomFieldForm((p) => ({ ...p, type: v }))}
              >
                <SelectTrigger className="min-h-11 text-base">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Text">Single-line Text</SelectItem>
                  <SelectItem value="Number">Numeric Value</SelectItem>
                  <SelectItem value="Select">Dropdown Select</SelectItem>
                  <SelectItem value="Date">Date Picker</SelectItem>
                  <SelectItem value="Checkbox">Checkbox</SelectItem>
                  <SelectItem value="Textarea">Multi-line Textarea</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {customFieldForm.type === "Select" && (
              <div className="space-y-1">
                <Label className="text-sm font-semibold text-foreground">
                  Comma-Separated Options
                </Label>
                <Input
                  placeholder="Option 1, Option 2, Option 3"
                  value={customFieldForm.options}
                  onChange={(e) => setCustomFieldForm((p) => ({ ...p, options: e.target.value }))}
                  className="min-h-11 text-base"
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-3 rounded-lg border border-border/80 px-3 min-h-11">
              <Label htmlFor="cf-req" className="text-sm font-medium text-foreground cursor-pointer">
                Required field on save
              </Label>
              <Switch
                id="cf-req"
                checked={customFieldForm.required}
                onCheckedChange={(checked) =>
                  setCustomFieldForm((p) => ({ ...p, required: checked }))
                }
              />
            </div>

            <DialogFooter className="pt-3 border-t border-border/60 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddCustomFieldOpen(false)}
                className="min-h-11 px-4 text-sm"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!customFieldForm.label.trim() || saveCustomFieldsMutation.isPending}
                className="min-h-11 px-5 text-sm font-semibold bg-primary hover:bg-primary/90 text-primary-foreground"
              >
                Save Custom Field
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── 2FA Setup Modal (Rule 10: Step X of 3 Progress Visibility) ───── */}
      <Dialog open={isSetupModalOpen} onOpenChange={setIsSetupModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex items-center justify-between gap-2">
              <DialogTitle className="text-lg font-bold flex items-center gap-2 text-foreground">
                <Shield className="size-5 text-primary" /> Setup Two-Factor Auth
              </DialogTitle>
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Step {setupStep} of 3
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden mt-2">
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${(setupStep / 3) * 100}%` }}
              />
            </div>
          </DialogHeader>

          {setupStep === 1 && qrData && (
            <div className="space-y-4 py-2">
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Scan this QR code with Google Authenticator, Microsoft Authenticator, or Authy.
              </p>
              <div className="p-3 bg-white rounded-xl border border-border grid place-items-center w-fit mx-auto">
                <img src={qrData.qrCodeDataUrl} alt="2FA QR Code" className="size-44" loading="lazy" />
              </div>
              <div className="p-2.5 rounded-lg bg-muted/40 border border-border flex items-center justify-between gap-2">
                <span className="text-sm font-mono truncate text-foreground">{qrData.secret}</span>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => copyToClipboard(qrData.secret)}
                  className="min-h-11 min-w-11 shrink-0"
                  aria-label="Copy 2FA secret"
                >
                  <Copy className="size-4" />
                </Button>
              </div>
              <DialogFooter className="pt-2">
                <Button
                  type="button"
                  onClick={() => setSetupStep(2)}
                  className="w-full min-h-11 text-sm font-semibold bg-primary hover:bg-primary/90 text-primary-foreground"
                >
                  Continue to Verification
                </Button>
              </DialogFooter>
            </div>
          )}

          {setupStep === 2 && (
            <div className="space-y-4 py-2">
              <div className="space-y-1">
                <Label className="text-sm font-semibold text-foreground">Account Password</Label>
                <Input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Enter current password"
                  className="min-h-11 text-base"
                />
              </div>
              <AnimatedOtpVerification
                embedded
                showShield={false}
                showSubmitButton={false}
                showResend={false}
                value={confirmTotpToken}
                onChange={setConfirmTotpToken}
                title="6-Digit Authenticator Code"
                subtitle="Enter the live 6-digit code from your authenticator app."
              />
              <DialogFooter className="pt-2 flex justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSetupStep(1)}
                  className="min-h-11 px-4 text-sm"
                >
                  Back
                </Button>
                <Button
                  type="button"
                  onClick={() => enable2faMutation.mutate()}
                  disabled={
                    enable2faMutation.isPending ||
                    !confirmPassword ||
                    confirmTotpToken.length !== 6
                  }
                  className="min-h-11 px-5 text-sm font-semibold bg-primary hover:bg-primary/90 text-primary-foreground"
                >
                  {enable2faMutation.isPending ? "Verifying..." : "Verify & Activate"}
                </Button>
              </DialogFooter>
            </div>
          )}

          {setupStep === 3 && (
            <div className="space-y-4 py-2">
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-600/20 text-emerald-800 dark:text-emerald-200 space-y-1">
                <p className="text-sm font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="size-4 text-emerald-600" />
                  2FA Activated
                </p>
                <p className="text-sm">Save these emergency backup codes in a secure location.</p>
              </div>
              <div className="grid grid-cols-2 gap-2 p-3 rounded-lg bg-muted/40 border border-border font-mono text-sm">
                {generatedBackupCodes.map((code, idx) => (
                  <div
                    key={idx}
                    className="p-2 bg-background rounded border border-border text-center font-semibold text-foreground"
                  >
                    {code}
                  </div>
                ))}
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => downloadBackupCodes(generatedBackupCodes)}
                className="w-full min-h-11 text-sm font-semibold gap-2"
              >
                <Download className="size-4" />
                Download Backup Codes (.txt)
              </Button>
              <DialogFooter className="pt-2">
                <Button
                  type="button"
                  onClick={() => setIsSetupModalOpen(false)}
                  className="w-full min-h-11 text-sm font-semibold bg-primary hover:bg-primary/90 text-primary-foreground"
                >
                  Done
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ── 2FA Disable Modal ─────────────────────────────────────────────── */}
      <Dialog open={isDisableModalOpen} onOpenChange={setIsDisableModalOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-rose-700 dark:text-rose-400 flex items-center gap-2">
              <ShieldAlert className="size-5" /> Disable 2FA
            </DialogTitle>
            <DialogDescription className="text-sm text-slate-600 dark:text-slate-300">
              Confirm your account password to turn off two-factor authentication.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1 py-2">
            <Label className="text-sm font-semibold text-foreground">Account Password</Label>
            <Input
              type="password"
              value={disablePassword}
              onChange={(e) => setDisablePassword(e.target.value)}
              placeholder="Enter password"
              className="min-h-11 text-base"
            />
          </div>
          <DialogFooter className="pt-3 border-t border-border/60 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsDisableModalOpen(false)}
              className="min-h-11 px-4 text-sm"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => disable2faMutation.mutate()}
              disabled={disable2faMutation.isPending || !disablePassword}
              className="min-h-11 px-4 text-sm font-semibold"
            >
              Disable 2FA
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
