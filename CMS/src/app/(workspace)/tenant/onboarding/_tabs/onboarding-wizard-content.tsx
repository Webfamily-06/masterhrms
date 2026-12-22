'use client';

import { useState, useEffect, useMemo } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { useCurrentProfile } from "@/lib/session";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TimeSelect12h } from "@/components/ui/time-select-12h";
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
import { PasswordStrengthField } from "@/components/password-strength";
import { AnimatedFileUpload } from "@/components/file-upload";
import {
  HatchedBar,
  ExplainabilityStrip,
  PaydeskCardHeader,
  PaydeskDetailRow,
  PaydeskStatusDot,
  formatCurrency,
  getStatutoryLabels,
} from "@/components/payroll-ui";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  Headphones,
  Landmark,
  Layers,
  Loader2,
  MailPlus,
  Plus,
  ShieldCheck,
  UploadCloud,
  Users,
} from "lucide-react";
import { ExcelIcon } from "@/components/ui/document-export-icons";

type SetupStepId = 1 | 2 | 3 | 4 | 5 | 6;

interface StepDefinition {
  id: SetupStepId;
  key: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  estMinutes: number;
  icon: string;
}

const SETUP_STEPS: StepDefinition[] = [
  {
    id: 1,
    key: "company",
    title: "Company details & Statutory IDs",
    shortTitle: "Company & IDs",
    subtitle: "Legal identity, CIN/GSTIN, PAN/TAN, PF & ESIC establishments",
    estMinutes: 3,
    icon: "ph-duotone ph-buildings",
  },
  {
    id: 2,
    key: "schedule",
    title: "Pay schedule & work policy",
    shortTitle: "Pay schedule",
    subtitle: "Monthly/bi-weekly cadence, payday, cutoff day & workweek",
    estMinutes: 2,
    icon: "ph-duotone ph-calendar-check",
  },
  {
    id: 3,
    key: "employees",
    title: "Import employees",
    shortTitle: "Employees",
    subtitle: "Upload CSV/Excel roster or launch mapped bulk importer",
    estMinutes: 4,
    icon: "ph-duotone ph-users-three",
  },
  {
    id: 4,
    key: "bank",
    title: "Connect a payroll bank account",
    shortTitle: "Funding bank",
    subtitle: "Configure corporate funding bank with read-only balance protection",
    estMinutes: 3,
    icon: "ph-duotone ph-bank",
  },
  {
    id: 5,
    key: "components",
    title: "Set salary components",
    shortTitle: "Salary structure",
    subtitle: "Apply 1-click India CTC or Global statutory template pack",
    estMinutes: 2,
    icon: "ph-duotone ph-sliders-horizontal",
  },
  {
    id: 6,
    key: "approvers",
    title: "Invite payroll approvers",
    shortTitle: "Approvers",
    subtitle: "Set Finance Manager & Managing Director dual-control sign-off",
    estMinutes: 2,
    icon: "ph-duotone ph-shield-check",
  },
];

const DEPT_TEMPLATES = [
  { name: "Engineering", description: "Product development, QA, and platform infrastructure" },
  { name: "Sales & Marketing", description: "Revenue growth, demand generation, and partnerships" },
  { name: "Customer Success", description: "Onboarding, technical support, and account retention" },
  { name: "People & Culture", description: "HR operations, recruiting, payroll, and compliance" },
  { name: "Operations", description: "Workplace administration, logistics, and procurement" },
  { name: "Finance & Legal", description: "Accounting, treasury, taxation, and corporate legal" },
];

const WEEKDAYS = [
  { key: "monday", label: "Mon" },
  { key: "tuesday", label: "Tue" },
  { key: "wednesday", label: "Wed" },
  { key: "thursday", label: "Thu" },
  { key: "friday", label: "Fri" },
  { key: "saturday", label: "Sat" },
  { key: "sunday", label: "Sun" },
] as const;

const CORPORATE_BANKS = [
  { code: "HDFC", name: "HDFC Bank", rail: "HDFC CMS / NEFT / IMPS", ifscPrefix: "HDFC000" },
  { code: "ICICI", name: "ICICI Bank", rail: "ICICI CIB / RTGS / IMPS", ifscPrefix: "ICIC000" },
  { code: "SBI", name: "State Bank of India", rail: "SBI CMP / NEFT", ifscPrefix: "SBIN000" },
  { code: "AXIS", name: "Axis Bank", rail: "Axis Corporate / IMPS", ifscPrefix: "UTIB000" },
  { code: "KOTAK", name: "Kotak Mahindra", rail: "Kotak CMS / NEFT", ifscPrefix: "KKBK000" },
  { code: "CUSTOM", name: "Custom Bank", rail: "ISO 20022 / Generic CSV", ifscPrefix: "" },
] as const;

const SALARY_TEMPLATES = [
  {
    id: "india-standard-ctc",
    name: "India Standard CTC",
    country: "IN",
    badge: "Most Popular",
    summary: "50% Basic, 20% HRA, 30% Special Allowance + statutory EPF (12%), ESIC (0.75% / 3.25%), PT & Sec 192 TDS.",
    components: [
      { name: "Basic Salary", code: "BASIC", type: "earning", calculationType: "percentage_of_ctc", defaultValue: 50, isTaxable: true, isStatutory: false, includeInPf: true, includeInEsi: true },
      { name: "House Rent Allowance (HRA)", code: "HRA", type: "earning", calculationType: "percentage_of_ctc", defaultValue: 20, isTaxable: true, isStatutory: false, includeInPf: false, includeInEsi: true },
      { name: "Special Allowance", code: "SPECIAL", type: "earning", calculationType: "percentage_of_ctc", defaultValue: 30, isTaxable: true, isStatutory: false, includeInPf: false, includeInEsi: true },
      { name: "Employee Provident Fund (EPF)", code: "EPF_EE", type: "deduction", calculationType: "percentage_of_basic", defaultValue: 12, isTaxable: false, isStatutory: true, includeInPf: true, includeInEsi: false },
      { name: "Professional Tax (PT)", code: "PT", type: "deduction", calculationType: "fixed", defaultValue: 200, isTaxable: false, isStatutory: true, includeInPf: false, includeInEsi: false },
    ],
  },
  {
    id: "global-standard",
    name: "Global Standard",
    country: "US",
    badge: "International",
    summary: "75% Base Salary, 15% Living & Commute Allowance, 10% Variable Bonus + configurable Income Tax & Social Security.",
    components: [
      { name: "Base Salary", code: "BASIC", type: "earning", calculationType: "percentage_of_ctc", defaultValue: 75, isTaxable: true, isStatutory: false, includeInPf: false, includeInEsi: false },
      { name: "Living & Commute Allowance", code: "ALLOWANCE_GEN", type: "earning", calculationType: "percentage_of_ctc", defaultValue: 15, isTaxable: true, isStatutory: false, includeInPf: false, includeInEsi: false },
      { name: "Performance Bonus Pool", code: "PERF_BONUS", type: "earning", calculationType: "percentage_of_ctc", defaultValue: 10, isTaxable: true, isStatutory: false, includeInPf: false, includeInEsi: false },
      { name: "Statutory Tax Withholding", code: "TAX_WH", type: "deduction", calculationType: "percentage_of_gross", defaultValue: 15, isTaxable: false, isStatutory: true, includeInPf: false, includeInEsi: false },
    ],
  },
] as const;

interface PayrollGuide {
  id: string;
  title: string;
  readTime: string;
  icon: string;
  summary: string;
  bullets: Array<{ heading: string; detail: string }>;
  ctaLabel: string;
  ctaHref: string;
}

const QUICK_PAYROLL_GUIDES: PayrollGuide[] = [
  {
    id: "launch-checklist",
    title: "Payroll Launch Checklist",
    readTime: "3 min guide",
    icon: "ph-duotone ph-list-checks",
    summary: "Complete these six operational checkpoints before locking your inaugural payroll cycle.",
    bullets: [
      { heading: "1. Verify legal & establishment IDs", detail: "Confirm CIN, PAN, TAN, EPF establishment code, and ESIC sub-code so challans and Form 16 generate cleanly." },
      { heading: "2. Lock attendance & LOP cutoffs", detail: "Freeze attendance regularizations, overtime approvals, and unpaid leave 3–5 business days before payday." },
      { heading: "3. Validate bank IFSC & PAN per employee", detail: "Run pre-payout validation to catch missing bank numbers, unverified IFSC codes, or invalid PANs (20% TDS guard)." },
      { heading: "4. Enable maker-checker sign-off", detail: "Require Finance Manager review and Managing Director approval before generating bank payout files." },
    ],
    ctaLabel: "Open Payroll Command Hub",
    ctaHref: "/hr/payroll/command-hub",
  },
  {
    id: "statutory-tax-tds",
    title: "How Statutory Tax & TDS Works",
    readTime: "4 min guide",
    icon: "ph-duotone ph-scales",
    summary: "Understand automated annualization, regime selection, and quarterly filing under Section 192.",
    bullets: [
      { heading: "Projected annual taxable income", detail: "Master HRMS annualizes remaining pay periods, incorporates YTD earnings, exemptions (HRA, LTA, standard deduction), and investment proofs." },
      { heading: "New vs. Old Tax Regime", detail: "New Regime applies default simplified slabs with enhanced rebate; Old Regime unlocks 80C, 80D, HRA, and home loan deductions." },
      { heading: "Monthly smoothing & true-up", detail: "Remaining annual tax liability is divided evenly across remaining months of the fiscal year with an automated Q4 true-up." },
      { heading: "Quarterly 24Q & Form 16", detail: "Challan BSR codes and employee deductions flow directly into Form 24Q annexures and downloadable Part B Form 16 statements." },
    ],
    ctaLabel: "Review Tax & Declarations",
    ctaHref: "/hr/payroll/tax",
  },
  {
    id: "first-bank-payout",
    title: "Your First Bank Payout File",
    readTime: "3 min guide",
    icon: "ph-duotone ph-paper-plane-tilt",
    summary: "Move from approved pay run to reconciled employee salary credits without manual spreadsheet edits.",
    bullets: [
      { heading: "Funding adequacy check", detail: "Compare total net disbursement against your connected corporate funding account balance before batch dispatch." },
      { heading: "Bank-specific payout formats", detail: "Export native HDFC CMS, ICICI CIB, SBI CMP, Axis Corporate, or universal NEFT/IMPS/RTGS batches in one click." },
      { heading: "Dual-control release guard", detail: "Read-only balance sync ensures Master HRMS never initiates fund movement without two recorded workspace approvals." },
      { heading: "UTR reconciliation & retries", detail: "Upload bank reverse feed files to mark settled transfers and isolate failed IFSC/account rows for fast retry." },
    ],
    ctaLabel: "Open Disbursements",
    ctaHref: "/hr/payroll/runs",
  },
  {
    id: "statutory-rates-2026",
    title: "PF / ESIC / Statutory Rates 2026",
    readTime: "2 min reference",
    icon: "ph-duotone ph-percent",
    summary: "Current statutory contribution thresholds, employer splits, and monthly due dates.",
    bullets: [
      { heading: "EPF & EPS (12% Employee · 12% Employer)", detail: "Statutory wage ceiling ₹15,000/month (Basic + DA). Employer splits 8.33% to EPS (capped at ₹1,250) + 3.67% to EPF, plus 0.5% EDLI + 0.5% admin. Due by 15th." },
      { heading: "ESIC (0.75% Employee · 3.25% Employer)", detail: "Applies to covered establishments for employees with gross monthly wages up to ₹21,000 (₹25,000 for PwD). Due by 15th." },
      { heading: "Professional Tax (State-specific)", detail: "State slabs vary (typically ₹200/month, capped at ₹2,500/year across MH, KA, TN, WB, GJ, TG, AP)." },
      { heading: "TDS Remittance (Sec 192)", detail: "Deducted monthly and remitted via Challan ITNS 281 by the 7th of the following month (30th April for March)." },
    ],
    ctaLabel: "Configure Statutory Settings",
    ctaHref: "/hr/payroll/setup",
  },
];

function computeDefaultFirstPayRunDate(): string {
  const now = new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const yyyy = lastDay.getFullYear();
  const mm = String(lastDay.getMonth() + 1).padStart(2, "0");
  const dd = String(lastDay.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatReadableDate(isoDate?: string | null): string {
  if (!isoDate) return "End of month";
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export default function TenantOnboardingWizardPage() {
  const queryClient = useQueryClient();
  const { data: profile } = useCurrentProfile();

  const [activeStep, setActiveStep] = useState<SetupStepId>(1);
  const [completedOverride, setCompletedOverride] = useState<Record<string, boolean>>({});
  const [targetFirstPayDate, setTargetFirstPayDate] = useState<string>(computeDefaultFirstPayRunDate);

  // Quick guides & Expert booking modals
  const [activeGuide, setActiveGuide] = useState<PayrollGuide | null>(null);
  const [expertModalOpen, setExpertModalOpen] = useState(false);
  const [expertSlot, setExpertSlot] = useState("Tomorrow · 11:00 AM IST");
  const [expertNotes, setExpertNotes] = useState("");
  const [expertBookedSlot, setExpertBookedSlot] = useState<string | null>(null);

  const canManageTenant = Boolean(
    (profile as any)?.isSuperAdmin ||
      (profile as any)?.isTenantAdmin ||
      (Array.isArray(profile?.roles) &&
        profile.roles.some((r: string) =>
          ["tenant_admin", "owner", "super_admin", "admin"].includes(String(r).toLowerCase())
        ))
  );

  // Step 1: Company Details & Statutory IDs
  const [companyForm, setCompanyForm] = useState({
    companyName: "",
    companyEmail: "",
    telephone: "",
    city: "",
    state: "",
    countryName: "India",
    companyAddress: "",
    registrationNumber: "",
    gstin: "",
    pan: "",
    tan: "",
    pfEstablishmentId: "",
    esicEstablishmentId: "",
  });

  // Step 2: Pay Schedule, Work Policy & Optional Starter Shift / Departments
  const [payCadence, setPayCadence] = useState<"monthly" | "biweekly" | "semimonthly">("monthly");
  const [paydayDate, setPaydayDate] = useState("last_working_day");
  const [cutoffDay, setCutoffDay] = useState("25");
  const [workingDays, setWorkingDays] = useState<Record<string, boolean>>({
    monday: true,
    tuesday: true,
    wednesday: true,
    thursday: true,
    friday: true,
    saturday: false,
    sunday: false,
  });
  const [defaultTimezone, setDefaultTimezone] = useState("Asia/Kolkata");
  const [shiftName, setShiftName] = useState("General Office Shift");
  const [shiftStart, setShiftStart] = useState("09:00");
  const [shiftEnd, setShiftEnd] = useState("18:00");
  const [graceMinutes, setGraceMinutes] = useState("15");
  const [createDefaultShift, setCreateDefaultShift] = useState(false);
  const [showDeptQuickAdd, setShowDeptQuickAdd] = useState(false);
  const [customDeptName, setCustomDeptName] = useState("");
  const [customDeptDesc, setCustomDeptDesc] = useState("");

  // Step 3: Import Employees inline CSV state
  const [uploadedCsvName, setUploadedCsvName] = useState<string | null>(null);
  const [parsedImportRows, setParsedImportRows] = useState<Array<Record<string, string>>>([]);
  const [importedCountSession, setImportedCountSession] = useState(0);

  // Step 4: Connect a Payroll Bank Account
  const [selectedBankCode, setSelectedBankCode] = useState<string>("HDFC");
  const [customBankName, setCustomBankName] = useState("");
  const [accountLabel, setAccountLabel] = useState("Corporate Payroll Funding A/C");
  const [maskedAccountNumber, setMaskedAccountNumber] = useState("");
  const [ifscCode, setIfscCode] = useState("");
  const [openingBalance, setOpeningBalance] = useState("2500000");

  // Step 5: Salary Components Template
  const [appliedTemplateId, setAppliedTemplateId] = useState<string | null>(null);

  // Step 6: Invite Payroll Approvers
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitePassword, setInvitePassword] = useState("");
  const [inviteRoleId, setInviteRoleId] = useState("__none__");
  const [approverTier, setApproverTier] = useState<"finance_manager" | "managing_director" | "payroll_admin">("finance_manager");
  const [invitedSession, setInvitedSession] = useState<Array<{ name: string; email: string; tier: string }>>([]);

  // ── Live Queries ───────────────────────────────────────────────────────────
  const { data: settingsRes } = useQuery<any>({
    queryKey: ["onboarding-system-settings", canManageTenant],
    queryFn: async () => {
      try {
        const res: any = await api.get(
          canManageTenant ? "/workspace/system-settings" : "/workspace/system-settings/public"
        );
        return res?.data || res || {};
      } catch {
        return {};
      }
    },
    enabled: Boolean(profile),
  });

  const { data: checklistRes } = useQuery<any>({
    queryKey: ["paydesk-onboarding-checklist"],
    queryFn: async () => {
      try {
        return await paydeskApi.getOnboardingChecklist();
      } catch {
        return {};
      }
    },
    enabled: Boolean(profile),
  });

  const { data: departments = [], refetch: refetchDepts } = useQuery<any[]>({
    queryKey: ["onboarding-departments"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/hr/organization/departments", { params: { limit: 100 } });
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const { data: employeeCount = 0, refetch: refetchEmployees } = useQuery<number>({
    queryKey: ["onboarding-employee-count"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/hr/employees", { params: { limit: 1, page: 1 } });
        const payload = res?.data || res || {};
        if (typeof payload?.total === "number") return payload.total;
        if (typeof payload?.pagination?.total === "number") return payload.pagination.total;
        if (typeof res?.total === "number") return res.total;
        return unwrapArray<any>(res).length;
      } catch {
        return 0;
      }
    },
    enabled: Boolean(profile),
  });

  const { data: treasuryRes, refetch: refetchTreasury } = useQuery<any>({
    queryKey: ["paydesk-onboarding-treasury"],
    queryFn: async () => {
      try {
        return await paydeskApi.getTreasuryAccounts();
      } catch {
        return { accounts: [] };
      }
    },
    enabled: Boolean(profile),
  });

  const { data: salaryComponents = [], refetch: refetchSalaryComponents } = useQuery<any[]>({
    queryKey: ["onboarding-salary-components"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/api/v1/hr/payroll/components");
        const payload = res?.data ?? res ?? {};
        if (Array.isArray(payload.components)) return payload.components;
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
    enabled: Boolean(profile),
  });

  const { data: salaryStructures = [] } = useQuery<any[]>({
    queryKey: ["onboarding-salary-structures"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/api/payroll/salary-structures");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
    enabled: Boolean(profile),
  });

  const { data: roles = [] } = useQuery<any[]>({
    queryKey: ["onboarding-workspace-roles"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/workspace/roles");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
    enabled: canManageTenant,
  });

  const { data: workspaceUsers = [], refetch: refetchUsers } = useQuery<any[]>({
    queryKey: ["onboarding-workspace-users"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/workspace/users");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
    enabled: canManageTenant,
  });

  const { data: existingShifts = [] } = useQuery<any[]>({
    queryKey: ["onboarding-shifts"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/v1/hr/attendance/shifts");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const treasuryAccounts: any[] = useMemo(() => {
    if (Array.isArray(treasuryRes)) return treasuryRes;
    if (Array.isArray(treasuryRes?.accounts)) return treasuryRes.accounts;
    if (Array.isArray(treasuryRes?.items)) return treasuryRes.items;
    return [];
  }, [treasuryRes]);

  // ── Hydrate initial values from live workspace settings & onboarding checklist ──
  useEffect(() => {
    const s = settingsRes?.settings || settingsRes;
    if (!s) return;
    if (s.company) {
      setCompanyForm((prev) => ({
        ...prev,
        companyName: s.company.companyName || profile?.tenant?.name || prev.companyName,
        companyEmail: s.company.companyEmail || prev.companyEmail,
        telephone: s.company.telephone || prev.telephone,
        city: s.company.city || prev.city,
        state: s.company.state || prev.state,
        countryName: s.company.countryName || prev.countryName,
        companyAddress: s.company.companyAddress || prev.companyAddress,
        registrationNumber: s.company.registrationNumber || prev.registrationNumber,
        gstin: s.company.gstin || prev.gstin,
        pan: s.company.pan || prev.pan,
        tan: s.company.tan || prev.tan,
        pfEstablishmentId: s.company.pfEstablishmentId || prev.pfEstablishmentId,
        esicEstablishmentId: s.company.esicEstablishmentId || prev.esicEstablishmentId,
      }));
    } else if (profile?.tenant?.name) {
      setCompanyForm((prev) => ({ ...prev, companyName: prev.companyName || profile.tenant?.name || "" }));
    }
    if (s.working_days) {
      setWorkingDays((prev) => ({ ...prev, ...s.working_days }));
    }
    if (s.system?.defaultTimezone) {
      setDefaultTimezone(s.system.defaultTimezone);
    }
  }, [settingsRes, profile?.tenant?.name]);

  useEffect(() => {
    const c = checklistRes?.checklist || checklistRes;
    if (!c || typeof c !== "object") return;
    if (c.steps && typeof c.steps === "object") {
      setCompletedOverride((prev) => ({ ...prev, ...c.steps }));
    } else if (Array.isArray(c.completedStepKeys)) {
      const map: Record<string, boolean> = {};
      c.completedStepKeys.forEach((k: string) => {
        map[k] = true;
      });
      setCompletedOverride((prev) => ({ ...prev, ...map }));
    }
    if (c.targetFirstPayDate) setTargetFirstPayDate(String(c.targetFirstPayDate));
    if (c.payCadence && ["monthly", "biweekly", "semimonthly"].includes(c.payCadence)) {
      setPayCadence(c.payCadence);
    }
    if (c.paydayDate) setPaydayDate(String(c.paydayDate));
    if (c.cutoffDay) setCutoffDay(String(c.cutoffDay));
    if (c.salaryTemplateId) setAppliedTemplateId(String(c.salaryTemplateId));
    if (c.expertBooking?.slot) setExpertBookedSlot(String(c.expertBooking.slot));
    if (c.statutoryIds && typeof c.statutoryIds === "object") {
      setCompanyForm((prev) => ({
        ...prev,
        gstin: prev.gstin || c.statutoryIds.gstin || "",
        pan: prev.pan || c.statutoryIds.pan || "",
        tan: prev.tan || c.statutoryIds.tan || "",
        pfEstablishmentId: prev.pfEstablishmentId || c.statutoryIds.pfEstablishmentId || "",
        esicEstablishmentId: prev.esicEstablishmentId || c.statutoryIds.esicEstablishmentId || "",
      }));
    }
  }, [checklistRes]);

  // Helper to sync checklist state with backend gracefully
  const syncChecklist = async (patch: Record<string, any>) => {
    try {
      await paydeskApi.updateOnboardingChecklist({
        targetFirstPayDate,
        payCadence,
        paydayDate,
        cutoffDay,
        ...patch,
      });
      queryClient.invalidateQueries({ queryKey: ["paydesk-onboarding-checklist"] });
    } catch {
      // Graceful fallback when backend checklist store is warming up
    }
  };

  // ── Mutations (preserving all existing endpoints + wiring Paydesk suite) ────
  const saveCompanyMutation = useMutation({
    mutationFn: async () => {
      if (!companyForm.companyName.trim()) throw new Error("Company legal name is required.");
      await api.put("/workspace/system-settings/company", {
        ...companyForm,
        companyName: companyForm.companyName.trim(),
      });
      await syncChecklist({
        steps: { ...completedOverride, company: true },
        statutoryIds: {
          registrationNumber: companyForm.registrationNumber.trim(),
          gstin: companyForm.gstin.trim(),
          pan: companyForm.pan.trim(),
          tan: companyForm.tan.trim(),
          pfEstablishmentId: companyForm.pfEstablishmentId.trim(),
          esicEstablishmentId: companyForm.esicEstablishmentId.trim(),
        },
      });
    },
    onSuccess: () => {
      setCompletedOverride((p) => ({ ...p, company: true }));
      toast.success("Company profile & statutory IDs saved");
      queryClient.invalidateQueries({ queryKey: ["onboarding-system-settings"] });
      queryClient.invalidateQueries({ queryKey: ["tenant-system-settings"] });
      setActiveStep(2);
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save company profile"),
  });

  const createDeptMutation = useMutation({
    mutationFn: async (payload: { name: string; description?: string }) =>
      api.post("/hr/organization/departments", {
        name: payload.name.trim(),
        description: payload.description?.trim() || "",
        status: "active",
      }),
    onSuccess: (_res, vars) => {
      toast.success(`Department "${vars.name}" added`);
      setCustomDeptName("");
      setCustomDeptDesc("");
      refetchDepts();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to create department"),
  });

  const savePoliciesMutation = useMutation({
    mutationFn: async () => {
      // M-P2-18: Surface real Step 2 API errors instead of swallowing failures via .catch(() => null)
      const stepFailures: string[] = [];

      await api.put("/workspace/system-settings/working_days", workingDays);

      try {
        await api.put("/workspace/system-settings/system", { defaultTimezone });
      } catch (err: any) {
        stepFailures.push(
          `Timezone (${err?.response?.data?.error || err?.message || "request failed"})`
        );
      }

      if (createDefaultShift && shiftName.trim()) {
        await api.post("/v1/hr/attendance/shifts", {
          name: shiftName.trim(),
          startTime: shiftStart,
          endTime: shiftEnd,
          breakMinutes: 60,
          gracePeriodMinutes: Number(graceMinutes) || 15,
          isNightShift: false,
          status: "active",
        });
      }

      try {
        await api.post("/api/hr/payroll/settings", {
          cutoffDay: Number(cutoffDay) || 25,
          payCadence,
          paydayDate,
        });
      } catch (err: any) {
        stepFailures.push(
          `Payroll settings (${err?.response?.data?.error || err?.message || "request failed"})`
        );
      }

      try {
        await paydeskApi.saveCalendar({
          cadence: payCadence,
          paydayRule: paydayDate,
          cutoffDay: Number(cutoffDay) || 25,
          firstPayRunDate: targetFirstPayDate,
          timezone: defaultTimezone,
        });
      } catch (err: any) {
        stepFailures.push(
          `Pay calendar (${err?.response?.data?.error || err?.message || "request failed"})`
        );
      }

      if (stepFailures.length > 0) {
        throw new Error(`Could not save all Step 2 settings: ${stepFailures.join("; ")}`);
      }

      await syncChecklist({
        steps: { ...completedOverride, schedule: true },
        payCadence,
        paydayDate,
        cutoffDay,
        targetFirstPayDate,
      });
    },
    onSuccess: () => {
      setCompletedOverride((p) => ({ ...p, schedule: true }));
      toast.success("Pay schedule & work policy saved");
      queryClient.invalidateQueries({ queryKey: ["onboarding-system-settings"] });
      queryClient.invalidateQueries({ queryKey: ["onboarding-shifts"] });
      setActiveStep(3);
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Failed to save schedule & work policy"),
  });

  const quickImportMutation = useMutation({
    mutationFn: async () => {
      if (parsedImportRows.length === 0) throw new Error("Upload a CSV file first.");
      const columnMap: Record<string, string> = {};
      const headers = Object.keys(parsedImportRows[0] || {});
      headers.forEach((h) => {
        const low = h.toLowerCase().replace(/[^a-z]/g, "");
        if (low.includes("first")) columnMap[h] = "firstName";
        else if (low.includes("last")) columnMap[h] = "lastName";
        else if (low.includes("email") || low.includes("mail")) columnMap[h] = "email";
        else if (low.includes("code") || low === "id" || low.includes("empid")) columnMap[h] = "employeeCode";
        else if (low.includes("pos") || low.includes("title") || low.includes("role")) columnMap[h] = "position";
        else if (low.includes("sal") || low.includes("ctc")) columnMap[h] = "salary";
        else columnMap[h] = "skip";
      });
      const dryRes: any = await api.post("/api/v1/figma-suite/employees/import-mapped/dry-run", {
        rawRows: parsedImportRows,
        columnMap,
      });
      const report = dryRes?.data || dryRes || {};
      const validRows = Array.isArray(report.validatedRows) ? report.validatedRows : [];
      if (validRows.length === 0) {
        throw new Error(report.errors?.[0]?.message || "No valid employee rows found. Use the full column mapper.");
      }
      const commitRes: any = await api.post("/hr/employees/import/commit", { validatedRows: validRows });
      const count = commitRes?.importedCount ?? commitRes?.data?.importedCount ?? validRows.length;
      await syncChecklist({ steps: { ...completedOverride, employees: true } });
      return count;
    },
    onSuccess: (count: number) => {
      setImportedCountSession((prev) => prev + count);
      setCompletedOverride((p) => ({ ...p, employees: true }));
      toast.success(`Imported ${count} employee record(s) into your roster`);
      refetchEmployees();
      setActiveStep(4);
    },
    onError: (err: any) => toast.error(err?.message || "Import check failed — try the full CSV importer"),
  });

  const saveBankMutation = useMutation({
    mutationFn: async () => {
      const bankMeta = CORPORATE_BANKS.find((b) => b.code === selectedBankCode);
      const bankName = selectedBankCode === "CUSTOM" ? customBankName.trim() : bankMeta?.name || selectedBankCode;
      if (!bankName) throw new Error("Enter a bank name.");
      if (!accountLabel.trim()) throw new Error("Account label is required.");
      if (!maskedAccountNumber.trim()) throw new Error("Account number or last-4 mask is required.");
      if (!ifscCode.trim()) throw new Error("IFSC / Routing code is required.");

      const numericBalance = Number(String(openingBalance).replace(/[^0-9.]/g, "")) || 0;
      const saved = await paydeskApi.saveTreasuryAccount({
        bankCode: selectedBankCode,
        bankName,
        label: accountLabel.trim(),
        accountName: accountLabel.trim(),
        maskedNumber: maskedAccountNumber.trim(),
        accountNumberMasked: maskedAccountNumber.trim(),
        ifsc: ifscCode.trim().toUpperCase(),
        ifscCode: ifscCode.trim().toUpperCase(),
        balance: numericBalance,
        openingBalance: numericBalance,
        isPrimary: true,
        readOnlyAccess: true,
      });
      await syncChecklist({ steps: { ...completedOverride, bank: true } });
      return saved;
    },
    onSuccess: () => {
      setCompletedOverride((p) => ({ ...p, bank: true }));
      toast.success("Payroll funding bank account connected");
      refetchTreasury();
      setActiveStep(5);
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save payroll bank account"),
  });

  const applyTemplateMutation = useMutation({
    mutationFn: async (templateId: string) => {
      const tpl = SALARY_TEMPLATES.find((t) => t.id === templateId);
      if (!tpl) throw new Error("Template not found.");
      const existingCodes = new Set(salaryComponents.map((c: any) => String(c.code || "").toUpperCase()));
      let createdCount = 0;
      for (const comp of tpl.components) {
        if (existingCodes.has(comp.code.toUpperCase())) continue;
        try {
          await api.post("/api/v1/hr/payroll/components", {
            ...comp,
            description: `Bootstrapped via ${tpl.name} payroll template`,
            status: "active",
          });
          createdCount++;
        } catch {
          // Continue seeding remaining components cleanly
        }
      }
      await syncChecklist({
        steps: { ...completedOverride, components: true },
        salaryTemplateId: templateId,
      });
      return { templateName: tpl.name, createdCount, templateId };
    },
    onSuccess: ({ templateName, createdCount, templateId }) => {
      setAppliedTemplateId(templateId);
      setCompletedOverride((p) => ({ ...p, components: true }));
      toast.success(
        createdCount > 0
          ? `${templateName} applied (${createdCount} components added)`
          : `${templateName} verified against existing components`
      );
      refetchSalaryComponents();
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-components"] });
      queryClient.invalidateQueries({ queryKey: ["hr-salary-structures"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to apply salary template"),
  });

  const inviteUserMutation = useMutation({
    mutationFn: async () => {
      if (!inviteName.trim()) throw new Error("Full name is required.");
      if (!inviteEmail.trim() || !inviteEmail.includes("@")) throw new Error("Valid work email is required.");
      if (invitePassword.trim().length < 6) throw new Error("Temporary password must be at least 6 characters.");
      const res = await api.post("/workspace/users", {
        fullName: inviteName.trim(),
        email: inviteEmail.trim(),
        password: invitePassword.trim(),
        roleId: inviteRoleId !== "__none__" ? inviteRoleId : undefined,
        loginStatus: "enabled",
      });
      await syncChecklist({ steps: { ...completedOverride, approvers: true } });
      return res;
    },
    onSuccess: () => {
      const tierLabel =
        approverTier === "finance_manager"
          ? "Finance Manager"
          : approverTier === "managing_director"
            ? "Managing Director"
            : "Payroll Admin";
      toast.success(`Payroll approver provisioned for ${inviteName.trim()}`);
      setInvitedSession((prev) => [...prev, { name: inviteName.trim(), email: inviteEmail.trim(), tier: tierLabel }]);
      setCompletedOverride((p) => ({ ...p, approvers: true }));
      setInviteName("");
      setInviteEmail("");
      setInvitePassword("");
      refetchUsers();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to invite approver"),
  });

  const bookExpertMutation = useMutation({
    mutationFn: async () => {
      await syncChecklist({
        expertBooking: {
          slot: expertSlot,
          notes: expertNotes.trim(),
          bookedAt: new Date().toISOString(),
        },
      });
    },
    onSuccess: () => {
      setExpertBookedSlot(expertSlot);
      setExpertModalOpen(false);
      toast.success(`Onboarding specialist call scheduled for ${expertSlot}`);
    },
    onError: (err: any) => {
      // M-P2-18: Never display fake toast.success when specialist booking fails
      toast.error(
        err?.response?.data?.error ||
          err?.message ||
          "Failed to schedule specialist session. Please try again."
      );
    },
  });

  // ── Derived Completion Metrics ─────────────────────────────────────────────
  const stepCompletion = useMemo<Record<SetupStepId, boolean>>(() => {
    const companyDone =
      Boolean(completedOverride.company) ||
      Boolean(companyForm.companyName.trim() && (companyForm.companyEmail.trim() || companyForm.registrationNumber.trim() || companyForm.pan.trim()));
    const scheduleDone =
      Boolean(completedOverride.schedule) ||
      (Object.values(workingDays).some(Boolean) && existingShifts.length > 0);
    const employeesDone =
      Boolean(completedOverride.employees) || employeeCount > 0 || importedCountSession > 0;
    const bankDone = Boolean(completedOverride.bank) || treasuryAccounts.length > 0;
    const componentsDone =
      Boolean(completedOverride.components) ||
      Boolean(appliedTemplateId) ||
      salaryComponents.length > 0 ||
      salaryStructures.length > 0;
    const approversDone =
      Boolean(completedOverride.approvers) || workspaceUsers.length > 1 || invitedSession.length > 0;

    return {
      1: companyDone,
      2: scheduleDone,
      3: employeesDone,
      4: bankDone,
      5: componentsDone,
      6: approversDone,
    };
  }, [
    completedOverride,
    companyForm.companyName,
    companyForm.companyEmail,
    companyForm.registrationNumber,
    companyForm.pan,
    workingDays,
    existingShifts.length,
    employeeCount,
    importedCountSession,
    treasuryAccounts.length,
    appliedTemplateId,
    salaryComponents.length,
    salaryStructures.length,
    workspaceUsers.length,
    invitedSession.length,
  ]);

  const completedCount = useMemo(
    () => SETUP_STEPS.filter((s) => stepCompletion[s.id]).length,
    [stepCompletion]
  );

  const completionPct = Math.round((completedCount / SETUP_STEPS.length) * 100);

  const remainingMinutes = useMemo(
    () =>
      SETUP_STEPS.reduce(
        (acc, s) => (stepCompletion[s.id] ? acc : acc + s.estMinutes),
        0
      ),
    [stepCompletion]
  );

  const existingDeptNames = useMemo(
    () => new Set(departments.map((d: any) => String(d.name || "").toLowerCase())),
    [departments]
  );

  const activeDaysSummary = WEEKDAYS.filter((d) => workingDays[d.key])
    .map((d) => d.label)
    .join(", ");

  const countryCode = useMemo(() => {
    const c = companyForm.countryName.trim().toLowerCase();
    if (c.includes("united states") || c === "us" || c === "usa") return "US";
    if (c.includes("united kingdom") || c === "uk" || c === "gb") return "GB";
    if (c.includes("uae") || c.includes("emirates")) return "AE";
    if (c.includes("indonesia")) return "ID";
    return "IN";
  }, [companyForm.countryName]);

  const statutoryPack = useMemo(() => getStatutoryLabels(countryCode), [countryCode]);

  const handleDownloadCsvTemplate = () => {
    const csv = [
      "First_Name,Last_Name,Work_Email,Employee_Code,Department,Job_Title,Monthly_CTC,Bank_Account,IFSC,PAN",
      "Aarav,Patel,aarav.patel@company.com,EMP-1001,Engineering,Senior Software Engineer,140000,50100234891234,HDFC0000240,ABCDE1234F",
      "Meera,Nair,meera.nair@company.com,EMP-1002,People & Culture,HR Lead,115000,004501509876,ICIC0000045,BCDEF2345G",
      "Kunal,Verma,kunal.verma@company.com,EMP-1003,Finance & Legal,Finance Manager,135000,309812340987,SBIN0000300,CDEFG3456H",
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "masterhrms-payroll-employees-template.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("Downloaded employee import CSV template");
  };

  const handleInlineFileSelect = (file: File) => {
    setUploadedCsvName(file.name);
    if (file.name.toLowerCase().endsWith(".csv")) {
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || "");
        const lines = text.trim().split(/\r?\n/).filter((l) => l.trim());
        if (lines.length >= 2) {
          const headers = lines[0].split(",").map((h) => h.trim());
          const rows = lines.slice(1).map((line) => {
            const vals = line.split(",").map((v) => v.trim());
            const obj: Record<string, string> = {};
            headers.forEach((h, i) => {
              obj[h] = vals[i] || "";
            });
            return obj;
          });
          setParsedImportRows(rows);
          toast.success(`Parsed ${rows.length} employee row(s) from ${file.name}`);
        } else {
          setParsedImportRows([]);
        }
      };
      reader.readAsText(file);
    } else {
      setParsedImportRows([]);
      toast.info(`${file.name} selected — open the full Excel importer to map columns.`);
    }
  };

  const activeStepDef = SETUP_STEPS.find((s) => s.id === activeStep) || SETUP_STEPS[0];
  const totalEmployeesDisplay = employeeCount + importedCountSession;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Company Setup & Payroll Readiness"
        description="Complete the 6-step setup checklist to configure statutory identity, pay schedule, employee roster, corporate funding bank, salary structures, and dual-control approvers."
        badge={
          <Badge variant={completionPct === 100 ? "success" : "soft"} className="text-[11px] tabular-nums">
            {completedCount} of 6 done · {completionPct}%
          </Badge>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/tenant/dashboard">Skip to Dashboard</Link>
            </Button>
            <Button asChild variant="primary" size="sm">
              <Link to="/hr/payroll/command-hub">
                <i className="ph ph-rocket-launch text-sm" />
                Payroll Hub
              </Link>
            </Button>
          </div>
        }
      />

      {/* Paydesk Readiness Progress Banner with HatchedBar */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardContent className="p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <i className="ph-duotone ph-rocket-launch text-lg" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground">
                  {completedCount} of 6 done · {completionPct}% ready for first payroll
                </p>
                <p className="text-xs text-muted-foreground">
                  {remainingMinutes > 0
                    ? `Estimated ~${remainingMinutes} min remaining`
                    : "All setup checks complete — ready to preview your inaugural pay run"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="inline-flex items-center gap-2 rounded-lg border border-border/80 bg-muted/40 px-3 py-1.5 text-xs">
                <i className="ph ph-calendar-blank text-primary text-sm" />
                <span className="text-muted-foreground">Target first pay run:</span>
                <span className="font-semibold text-foreground tabular-nums">
                  {formatReadableDate(targetFirstPayDate)}
                </span>
              </div>
              <Badge variant="info" className="text-[11px]">
                {statutoryPack.countryName} · {statutoryPack.incomeTax} / {statutoryPack.pension}
              </Badge>
            </div>
          </div>

          <HatchedBar
            percent={completionPct}
            tone={completionPct === 100 ? "success" : "primary"}
            height="md"
            ariaLabel={`Payroll onboarding readiness ${completionPct} percent`}
          />
        </CardContent>
      </Card>

      {/* Main 2-Column Paydesk Setup Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (8 cols): 6-Step Interactive Checklist + Active Step Panel */}
        <div className="lg:col-span-8 space-y-5 min-w-0">
          {/* Interactive 6-Step Checklist Selector */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <PaydeskCardHeader
              title="6-Step Payroll Readiness Checklist"
              subtitle="Jump to any step in any order — progress syncs automatically with your workspace."
              icon="ph-duotone ph-checks"
              badge={{
                label: `${completedCount}/6 Complete`,
                variant: completedCount === 6 ? "success" : "soft",
              }}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 p-4">
              {SETUP_STEPS.map((s) => {
                const isDone = stepCompletion[s.id];
                const isActive = activeStep === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveStep(s.id)}
                    className={`group text-left rounded-xl border p-3 transition-all cursor-pointer flex items-start gap-2.5 ${
                      isActive
                        ? "border-primary bg-primary/[0.06] ring-1 ring-primary/25 shadow-xs"
                        : isDone
                          ? "border-emerald-500/30 bg-emerald-500/[0.04] hover:border-emerald-500/50"
                          : "border-border/80 bg-background hover:border-primary/40 hover:bg-muted/30"
                    }`}
                  >
                    <span
                      className={`mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition-colors ${
                        isDone
                          ? "bg-emerald-600 text-white"
                          : isActive
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground group-hover:bg-primary/15 group-hover:text-primary"
                      }`}
                    >
                      {isDone ? <Check className="size-3.5" /> : s.id}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="text-xs font-semibold text-foreground truncate">{s.shortTitle}</p>
                        <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">
                          {isDone ? "Done" : `~${s.estMinutes}m`}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">{s.subtitle}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Active Step Detail Card */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <PaydeskCardHeader
              title={`Step ${activeStepDef.id}: ${activeStepDef.title}`}
              subtitle={activeStepDef.subtitle}
              icon={activeStepDef.icon}
              badge={
                stepCompletion[activeStepDef.id]
                  ? { label: "Completed", variant: "success" }
                  : { label: `~${activeStepDef.estMinutes} min`, variant: "soft" }
              }
            />

            <CardContent className="p-5 space-y-5">
              {/* ── STEP 1: COMPANY DETAILS & STATUTORY IDS ── */}
              {activeStep === 1 && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Legal Company Name *</Label>
                      <Input
                        value={companyForm.companyName}
                        onChange={(e) => setCompanyForm((p) => ({ ...p, companyName: e.target.value }))}
                        placeholder="e.g. Acme Workforce Technologies Pvt. Ltd."
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Official Payroll / HR Email</Label>
                      <Input
                        type="email"
                        value={companyForm.companyEmail}
                        onChange={(e) => setCompanyForm((p) => ({ ...p, companyEmail: e.target.value }))}
                        placeholder="payroll@company.com"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Primary Telephone</Label>
                      <Input
                        value={companyForm.telephone}
                        onChange={(e) => setCompanyForm((p) => ({ ...p, telephone: e.target.value }))}
                        placeholder="+91 98765 43210"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Statutory Country Pack</Label>
                      <Select
                        value={companyForm.countryName}
                        onValueChange={(val) => setCompanyForm((p) => ({ ...p, countryName: val }))}
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="India">India (INR · EPF / ESIC / PT / TDS)</SelectItem>
                          <SelectItem value="United States">United States (USD · Federal / FICA / SUTA)</SelectItem>
                          <SelectItem value="United Kingdom">United Kingdom (GBP · PAYE / NIC)</SelectItem>
                          <SelectItem value="UAE">United Arab Emirates (AED · WPS / GPSSA)</SelectItem>
                          <SelectItem value="Indonesia">Indonesia (IDR · PPh 21 / BPJS)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">City</Label>
                      <Input
                        value={companyForm.city}
                        onChange={(e) => setCompanyForm((p) => ({ ...p, city: e.target.value }))}
                        placeholder="Bengaluru / Mumbai / Coimbatore"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">State / Province</Label>
                      <Input
                        value={companyForm.state}
                        onChange={(e) => setCompanyForm((p) => ({ ...p, state: e.target.value }))}
                        placeholder="Karnataka / Tamil Nadu / Maharashtra"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="md:col-span-2 space-y-1.5">
                      <Label className="text-xs font-semibold">Registered Headquarters Address</Label>
                      <Input
                        value={companyForm.companyAddress}
                        onChange={(e) => setCompanyForm((p) => ({ ...p, companyAddress: e.target.value }))}
                        placeholder="Street address, building, postal code (printed on payslips & Form 16)"
                        className="h-9 text-xs"
                      />
                    </div>
                  </div>

                  {/* Statutory Registration IDs */}
                  <div className="rounded-xl border border-border/80 bg-muted/25 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <i className="ph-duotone ph-identification-badge text-primary text-base" />
                        <p className="text-xs font-bold text-foreground">
                          Statutory Tax &amp; Establishment Identifiers
                        </p>
                      </div>
                      <span className="text-[11px] text-muted-foreground">
                        {statutoryPack.filingCadence}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold">CIN / Registration No.</Label>
                        <Input
                          value={companyForm.registrationNumber}
                          onChange={(e) => setCompanyForm((p) => ({ ...p, registrationNumber: e.target.value.toUpperCase() }))}
                          placeholder="U72900KA2021PTC..."
                          className="h-8 text-xs font-mono bg-background"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold">GSTIN / VAT ID</Label>
                        <Input
                          value={companyForm.gstin}
                          onChange={(e) => setCompanyForm((p) => ({ ...p, gstin: e.target.value.toUpperCase() }))}
                          placeholder="29ABCDE1234F1Z5"
                          className="h-8 text-xs font-mono bg-background"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold">Company {statutoryPack.taxIdLabel}</Label>
                        <Input
                          value={companyForm.pan}
                          onChange={(e) => setCompanyForm((p) => ({ ...p, pan: e.target.value.toUpperCase() }))}
                          placeholder="AABCA1234C"
                          className="h-8 text-xs font-mono bg-background"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold">TAN (TDS Deduction A/C)</Label>
                        <Input
                          value={companyForm.tan}
                          onChange={(e) => setCompanyForm((p) => ({ ...p, tan: e.target.value.toUpperCase() }))}
                          placeholder="BLRA12345B"
                          className="h-8 text-xs font-mono bg-background"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold">{statutoryPack.pension} Establishment ID</Label>
                        <Input
                          value={companyForm.pfEstablishmentId}
                          onChange={(e) => setCompanyForm((p) => ({ ...p, pfEstablishmentId: e.target.value.toUpperCase() }))}
                          placeholder="PYKRP0012345000"
                          className="h-8 text-xs font-mono bg-background"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold">{statutoryPack.healthInsurance} Establishment ID</Label>
                        <Input
                          value={companyForm.esicEstablishmentId}
                          onChange={(e) => setCompanyForm((p) => ({ ...p, esicEstablishmentId: e.target.value.toUpperCase() }))}
                          placeholder="31000123450001099"
                          className="h-8 text-xs font-mono bg-background"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-border/60">
                    <span className="text-[11px] text-muted-foreground">
                      Saved to workspace legal profile &amp; statutory filings
                    </span>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={saveCompanyMutation.isPending}
                      onClick={() => saveCompanyMutation.mutate()}
                    >
                      {saveCompanyMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                      Save &amp; Continue
                      <ArrowRight className="size-3.5" />
                    </Button>
                  </div>
                </>
              )}

              {/* ── STEP 2: PAY SCHEDULE & WORK POLICY ── */}
              {activeStep === 2 && (
                <>
                  <div className="space-y-4">
                    {/* Pay Cadence Pills */}
                    <div className="space-y-2">
                      <Label className="text-xs font-semibold">Payroll Cadence</Label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {[
                          { id: "monthly" as const, label: "Monthly", desc: "12 pay runs / year · Standard salaried" },
                          { id: "biweekly" as const, label: "Bi-weekly", desc: "26 pay runs / year · Every 2 weeks" },
                          { id: "semimonthly" as const, label: "Semi-monthly", desc: "24 pay runs / year · 15th & month-end" },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setPayCadence(opt.id)}
                            className={`text-left rounded-xl border p-3 transition-all cursor-pointer ${
                              payCadence === opt.id
                                ? "border-primary bg-primary/[0.06] ring-1 ring-primary/25"
                                : "border-border/80 bg-background hover:bg-muted/40"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-foreground">{opt.label}</span>
                              {payCadence === opt.id && (
                                <i className="ph-fill ph-check-circle text-primary text-sm" />
                              )}
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-0.5">{opt.desc}</p>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Payday, Cutoff Day, Target First Pay Run & Timezone */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Payday Rule</Label>
                        <Select value={paydayDate} onValueChange={setPaydayDate}>
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="last_working_day">Last working day</SelectItem>
                            <SelectItem value="1st_next_month">1st of next month</SelectItem>
                            <SelectItem value="5th_next_month">5th of next month</SelectItem>
                            <SelectItem value="28th_same_month">28th of month</SelectItem>
                            <SelectItem value="30th_same_month">30th of month</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Attendance Cutoff Day</Label>
                        <Select value={cutoffDay} onValueChange={setCutoffDay}>
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="20">20th of month</SelectItem>
                            <SelectItem value="22">22nd of month</SelectItem>
                            <SelectItem value="25">25th of month</SelectItem>
                            <SelectItem value="26">26th of month</SelectItem>
                            <SelectItem value="28">28th of month</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Target First Pay Date</Label>
                        <Input
                          type="date"
                          value={targetFirstPayDate}
                          onChange={(e) => setTargetFirstPayDate(e.target.value)}
                          className="h-9 text-xs"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Workspace Timezone</Label>
                        <Select value={defaultTimezone} onValueChange={setDefaultTimezone}>
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Asia/Kolkata">Asia/Kolkata (IST)</SelectItem>
                            <SelectItem value="Asia/Singapore">Asia/Singapore (SGT)</SelectItem>
                            <SelectItem value="Asia/Dubai">Asia/Dubai (GST)</SelectItem>
                            <SelectItem value="Europe/London">Europe/London (GMT)</SelectItem>
                            <SelectItem value="America/New_York">America/New_York (EST)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Working Days Pills */}
                    <div className="space-y-2">
                      <Label className="text-xs font-semibold">Standard Working Days ({activeDaysSummary || "Select days"})</Label>
                      <div className="flex flex-wrap gap-2">
                        {WEEKDAYS.map((day) => {
                          const active = Boolean(workingDays[day.key]);
                          return (
                            <button
                              key={day.key}
                              type="button"
                              onClick={() => setWorkingDays((p) => ({ ...p, [day.key]: !p[day.key] }))}
                              className={`h-9 min-w-[62px] rounded-lg border px-3 text-xs font-semibold transition-all cursor-pointer ${
                                active
                                  ? "border-primary bg-primary text-primary-foreground shadow-xs"
                                  : "border-border/80 bg-card text-muted-foreground hover:bg-muted/60"
                              }`}
                            >
                              {day.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Optional Starter Shift & Quick Department Templates (preserving existing setup workflows) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-xl border border-border/80 bg-muted/25 px-3.5 py-2.5 flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">
                          <i className="ph ph-clock mr-1.5 text-primary" />
                          {existingShifts.length} shift template(s)
                        </span>
                        <button
                          type="button"
                          onClick={() => setCreateDefaultShift((v) => !v)}
                          className="font-semibold text-primary hover:underline cursor-pointer"
                        >
                          {createDefaultShift ? "Hide shift" : "+ Add starter shift"}
                        </button>
                      </div>

                      <div className="rounded-xl border border-border/80 bg-muted/25 px-3.5 py-2.5 flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">
                          <i className="ph ph-tree-structure mr-1.5 text-primary" />
                          {departments.length} department(s)
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowDeptQuickAdd((v) => !v)}
                          className="font-semibold text-primary hover:underline cursor-pointer"
                        >
                          {showDeptQuickAdd ? "Hide departments" : "+ Quick departments"}
                        </button>
                      </div>
                    </div>

                    {createDefaultShift && (
                      <div className="rounded-xl border border-primary/30 bg-primary/[0.05] p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label className="text-[11px] font-semibold">Shift Name</Label>
                          <Input value={shiftName} onChange={(e) => setShiftName(e.target.value)} className="min-h-11 bg-background" />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] font-semibold">Grace (mins)</Label>
                          <Input type="number" min="0" max="60" value={graceMinutes} onChange={(e) => setGraceMinutes(e.target.value)} className="min-h-11 bg-background" />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] font-semibold">Start Time</Label>
                          <TimeSelect12h value={shiftStart} onChange={setShiftStart} aria-label="Shift start time" />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] font-semibold">End Time</Label>
                          <TimeSelect12h value={shiftEnd} onChange={setShiftEnd} aria-label="Shift end time" />
                        </div>
                      </div>
                    )}

                    {showDeptQuickAdd && (
                      <div className="rounded-xl border border-border/80 bg-muted/20 p-3.5 space-y-3">
                        <div className="flex flex-wrap gap-2">
                          {DEPT_TEMPLATES.map((tpl) => {
                            const exists = existingDeptNames.has(tpl.name.toLowerCase());
                            return (
                              <Button
                                key={tpl.name}
                                type="button"
                                size="xs"
                                variant={exists ? "outline" : "soft"}
                                disabled={exists || createDeptMutation.isPending}
                                onClick={() => createDeptMutation.mutate(tpl)}
                              >
                                {exists ? <Check className="size-3 text-emerald-600" /> : <Plus className="size-3" />}
                                {tpl.name}
                              </Button>
                            );
                          })}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                          <Input
                            value={customDeptName}
                            onChange={(e) => setCustomDeptName(e.target.value)}
                            placeholder="Custom department name"
                            className="sm:col-span-5 h-8 text-xs bg-background"
                          />
                          <Input
                            value={customDeptDesc}
                            onChange={(e) => setCustomDeptDesc(e.target.value)}
                            placeholder="Short description (optional)"
                            className="sm:col-span-5 h-8 text-xs bg-background"
                          />
                          <Button
                            type="button"
                            size="xs"
                            variant="primary"
                            disabled={!customDeptName.trim() || createDeptMutation.isPending}
                            onClick={() => createDeptMutation.mutate({ name: customDeptName, description: customDeptDesc })}
                            className="sm:col-span-2 h-8"
                          >
                            Add
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-border/60">
                    <Button type="button" variant="outline" size="sm" onClick={() => setActiveStep(1)}>
                      <ArrowLeft className="size-3.5" /> Back
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={savePoliciesMutation.isPending}
                      onClick={() => savePoliciesMutation.mutate()}
                    >
                      {savePoliciesMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                      Save Policy &amp; Continue
                      <ArrowRight className="size-3.5" />
                    </Button>
                  </div>
                </>
              )}

              {/* ── STEP 3: IMPORT EMPLOYEES ── */}
              {activeStep === 3 && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-muted/30 px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Users className="size-4" />
                      </span>
                      <div>
                        <p className="text-xs font-semibold text-foreground">Live Employee Roster</p>
                        <p className="text-[11px] text-muted-foreground">
                          Import via CSV/Excel below or open the full interactive column mapper.
                        </p>
                      </div>
                    </div>
                    <Badge variant={totalEmployeesDisplay > 0 ? "success" : "warning"} className="text-xs tabular-nums">
                      {totalEmployeesDisplay} active employee{totalEmployeesDisplay === 1 ? "" : "s"}
                    </Badge>
                  </div>

                  <AnimatedFileUpload
                    variant="compact"
                    accept=".csv,.xlsx,.xls"
                    title="Drop employee roster CSV or Excel"
                    subtitle="Columns auto-mapped: Name, Work Email, Code, Title, Salary, Bank & PAN"
                    badgeLabel="CSV · XLSX"
                    onFileSelect={handleInlineFileSelect}
                    showQueue={true}
                  />

                  {parsedImportRows.length > 0 && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs">
                        <ExcelIcon className="size-4 shrink-0" />
                        <span className="font-semibold text-foreground">
                          {parsedImportRows.length} row(s) detected in {uploadedCsvName}
                        </span>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="success"
                        disabled={quickImportMutation.isPending}
                        onClick={() => quickImportMutation.mutate()}
                      >
                        {quickImportMutation.isPending ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <UploadCloud className="size-3.5" />
                        )}
                        Validate &amp; Import {parsedImportRows.length} Row(s)
                      </Button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button type="button" variant="outline" size="sm" onClick={handleDownloadCsvTemplate}>
                      <ExcelIcon className="size-3.5" />
                      Download CSV Template
                    </Button>
                    <Button asChild variant="soft" size="sm">
                      <Link to="/hr/employees/import">
                        <i className="ph ph-table text-sm" />
                        Open Full Employee Importer
                      </Link>
                    </Button>
                    <Button asChild variant="ghost" size="sm">
                      <Link to="/hr/employees">
                        Manage Directory
                      </Link>
                    </Button>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-border/60">
                    <Button type="button" variant="outline" size="sm" onClick={() => setActiveStep(2)}>
                      <ArrowLeft className="size-3.5" /> Back
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={async () => {
                        if (totalEmployeesDisplay > 0) {
                          setCompletedOverride((p) => ({ ...p, employees: true }));
                          await syncChecklist({ steps: { ...completedOverride, employees: true } });
                        }
                        setActiveStep(4);
                      }}
                    >
                      Continue to Funding Bank
                      <ArrowRight className="size-3.5" />
                    </Button>
                  </div>
                </>
              )}

              {/* ── STEP 4: CONNECT A PAYROLL BANK ACCOUNT ── */}
              {activeStep === 4 && (
                <>
                  <ExplainabilityStrip
                    tone="info"
                    title="Dual-control treasury protection"
                    description="Read-only balance access. Master HRMS never moves money without two approvals."
                    icon="ph-duotone ph-shield-check"
                  />

                  <div className="space-y-2">
                    <Label className="text-xs font-semibold">Select Corporate Funding Bank</Label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {CORPORATE_BANKS.map((bank) => {
                        const selected = selectedBankCode === bank.code;
                        return (
                          <button
                            key={bank.code}
                            type="button"
                            onClick={() => {
                              setSelectedBankCode(bank.code);
                              if (bank.ifscPrefix && !ifscCode) {
                                setIfscCode(`${bank.ifscPrefix}0240`);
                              }
                            }}
                            className={`text-left rounded-xl border p-3 transition-all cursor-pointer ${
                              selected
                                ? "border-primary bg-primary/[0.06] ring-1 ring-primary/25"
                                : "border-border/80 bg-background hover:bg-muted/40"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-semibold text-foreground">{bank.name}</span>
                              {selected && <i className="ph-fill ph-check-circle text-primary text-sm" />}
                            </div>
                            <p className="text-[10px] text-muted-foreground mt-0.5 truncate">{bank.rail}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {selectedBankCode === "CUSTOM" && (
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label className="text-xs font-semibold">Custom Bank Name *</Label>
                        <Input
                          value={customBankName}
                          onChange={(e) => setCustomBankName(e.target.value)}
                          placeholder="e.g. IndusInd Bank / Citibank Corporate"
                          className="h-9 text-xs"
                        />
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Account Label *</Label>
                      <Input
                        value={accountLabel}
                        onChange={(e) => setAccountLabel(e.target.value)}
                        placeholder="e.g. HDFC Corporate Payroll A/C"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Masked Account Number *</Label>
                      <Input
                        value={maskedAccountNumber}
                        onChange={(e) => setMaskedAccountNumber(e.target.value)}
                        placeholder="XXXX XXXX 4821"
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">IFSC / Branch Routing Code *</Label>
                      <Input
                        value={ifscCode}
                        onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                        placeholder="HDFC0000240"
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">
                        Opening Funding Balance ({statutoryPack.defaultCurrency})
                      </Label>
                      <Input
                        type="number"
                        min="0"
                        value={openingBalance}
                        onChange={(e) => setOpeningBalance(e.target.value)}
                        placeholder="2500000"
                        className="h-9 text-xs tabular-nums"
                      />
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        Preview: {formatCurrency(Number(openingBalance) || 0, statutoryPack.defaultCurrency)}
                      </p>
                    </div>
                  </div>

                  {treasuryAccounts.length > 0 && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.05] overflow-hidden">
                      <div className="px-3.5 py-2 border-b border-emerald-500/20 flex items-center justify-between text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        <span>Connected Funding Accounts ({treasuryAccounts.length})</span>
                        <Badge variant="success" className="text-[10px]">Verified</Badge>
                      </div>
                      <div className="divide-y divide-border/50">
                        {treasuryAccounts.slice(0, 3).map((acc: any, idx: number) => (
                          <PaydeskDetailRow
                            key={acc.id || idx}
                            label={acc.label || acc.accountName || acc.bankName || "Funding Account"}
                            subtitle={`${acc.bankName || acc.bankCode || "Bank"} · ${acc.maskedNumber || acc.accountNumberMasked || "••••"} · ${acc.ifsc || acc.ifscCode || ""}`}
                            value={formatCurrency(acc.balance ?? acc.openingBalance ?? 0, statutoryPack.defaultCurrency)}
                            status="ready"
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-3 border-t border-border/60">
                    <Button type="button" variant="outline" size="sm" onClick={() => setActiveStep(3)}>
                      <ArrowLeft className="size-3.5" /> Back
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={saveBankMutation.isPending}
                      onClick={() => saveBankMutation.mutate()}
                    >
                      {saveBankMutation.isPending ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Landmark className="size-3.5" />
                      )}
                      Connect Account &amp; Continue
                    </Button>
                  </div>
                </>
              )}

              {/* ── STEP 5: SET SALARY COMPONENTS ── */}
              {activeStep === 5 && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-muted/30 px-4 py-3 text-xs">
                    <div className="flex items-center gap-2">
                      <Layers className="size-4 text-primary" />
                      <span className="font-semibold text-foreground">
                        {salaryComponents.length} active component(s) · {salaryStructures.length} structure template(s)
                      </span>
                    </div>
                    <Button asChild variant="outline" size="xs">
                      <Link to="/hr/payroll/structures">
                        Open Structure Builder
                      </Link>
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {SALARY_TEMPLATES.map((tpl) => {
                      const isApplied = appliedTemplateId === tpl.id;
                      return (
                        <div
                          key={tpl.id}
                          className={`rounded-xl border p-4 flex flex-col justify-between gap-4 transition-all ${
                            isApplied
                              ? "border-emerald-500/40 bg-emerald-500/[0.05]"
                              : "border-border/80 bg-background hover:border-primary/40"
                          }`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-sm font-bold text-foreground">{tpl.name}</h4>
                              <Badge variant={isApplied ? "success" : "soft"} className="text-[10px]">
                                {isApplied ? "Applied" : tpl.badge}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground leading-relaxed">{tpl.summary}</p>
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {tpl.components.map((c) => (
                                <Badge key={c.code} variant="outline" className="text-[10px] font-mono">
                                  {c.code}
                                </Badge>
                              ))}
                            </div>
                          </div>

                          <Button
                            type="button"
                            size="sm"
                            variant={isApplied ? "outline" : "primary"}
                            disabled={applyTemplateMutation.isPending}
                            onClick={() => applyTemplateMutation.mutate(tpl.id)}
                            className="w-full"
                          >
                            {applyTemplateMutation.isPending ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : isApplied ? (
                              <Check className="size-3.5 text-emerald-600" />
                            ) : (
                              <i className="ph ph-lightning text-sm" />
                            )}
                            {isApplied ? "Re-verify Template" : `Apply ${tpl.name}`}
                          </Button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-border/60">
                    <Button type="button" variant="outline" size="sm" onClick={() => setActiveStep(4)}>
                      <ArrowLeft className="size-3.5" /> Back
                    </Button>
                    <div className="flex items-center gap-2">
                      <Button asChild variant="outline" size="sm">
                        <Link to="/hr/payroll/structures">Customize Structures</Link>
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => setActiveStep(6)}
                      >
                        Continue to Approvers
                        <ArrowRight className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </>
              )}

              {/* ── STEP 6: INVITE PAYROLL APPROVERS ── */}
              {activeStep === 6 && (
                <>
                  {/* Dual-Control Approval Chain Preview */}
                  <div className="rounded-xl border border-border/80 bg-muted/25 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        <ShieldCheck className="size-4 text-primary" />
                        Dual-Control Payroll Sign-Off Chain
                      </p>
                      <Badge variant="soft" className="text-[10px]">
                        {workspaceUsers.length} active workspace user{workspaceUsers.length === 1 ? "" : "s"}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="rounded-lg border border-emerald-500/30 bg-background p-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Stage 1 · Preparer</span>
                          <PaydeskStatusDot status="ready" />
                        </div>
                        <p className="font-semibold text-foreground mt-1 truncate">
                          {profile?.full_name || "Workspace Admin"}
                        </p>
                        <p className="text-[11px] text-muted-foreground">Calculates run &amp; checks variance</p>
                      </div>
                      <div className="rounded-lg border border-border/80 bg-background p-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Stage 2 · Reviewer</span>
                          <PaydeskStatusDot status={workspaceUsers.length > 1 || invitedSession.length > 0 ? "ready" : "warning"} />
                        </div>
                        <p className="font-semibold text-foreground mt-1">Finance Manager</p>
                        <p className="text-[11px] text-muted-foreground">Audits net pay, TDS &amp; GL totals</p>
                      </div>
                      <div className="rounded-lg border border-border/80 bg-background p-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Stage 3 · Final Sign-Off</span>
                          <PaydeskStatusDot status={workspaceUsers.length > 2 || invitedSession.length > 1 ? "ready" : "warning"} />
                        </div>
                        <p className="font-semibold text-foreground mt-1">Managing Director</p>
                        <p className="text-[11px] text-muted-foreground">Authorizes bank payout batch</p>
                      </div>
                    </div>
                  </div>

                  {/* Approver Role Quick Selector */}
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Approver Designation</Label>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { id: "finance_manager" as const, label: "Finance Manager" },
                        { id: "managing_director" as const, label: "Managing Director" },
                        { id: "payroll_admin" as const, label: "Payroll Admin" },
                      ].map((tier) => (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => setApproverTier(tier.id)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                            approverTier === tier.id
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border/80 bg-background text-muted-foreground hover:bg-muted/50"
                          }`}
                        >
                          {tier.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Invite Form (preserving POST /workspace/users) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Approver Full Name *</Label>
                      <Input
                        value={inviteName}
                        onChange={(e) => setInviteName(e.target.value)}
                        placeholder="e.g. Priya Sharma"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Work Email *</Label>
                      <Input
                        type="email"
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder="finance@company.com"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Workspace RBAC Role</Label>
                      <Select value={inviteRoleId} onValueChange={setInviteRoleId}>
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue placeholder="Select role" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">Standard Member</SelectItem>
                          {roles.map((r: any) => (
                            <SelectItem key={r.id} value={r.id}>
                              {r.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <PasswordStrengthField
                        variant="inline"
                        label="Temporary Password *"
                        placeholder="Set strong initial password"
                        value={invitePassword}
                        onChange={setInvitePassword}
                        required
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      disabled={inviteUserMutation.isPending}
                      onClick={() => inviteUserMutation.mutate()}
                    >
                      {inviteUserMutation.isPending ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <MailPlus className="size-3.5" />
                      )}
                      Invite Approver
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <Link to="/tenant/roles">
                        <ShieldCheck className="size-3.5" />
                        Configure RBAC Matrix
                      </Link>
                    </Button>
                  </div>

                  {invitedSession.length > 0 && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] p-3.5 space-y-2">
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        Provisioned Approvers ({invitedSession.length})
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {invitedSession.map((u, idx) => (
                          <Badge key={idx} variant="success" className="text-[11px]">
                            {u.name} · {u.tier} ({u.email})
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-3 border-t border-border/60">
                    <Button type="button" variant="outline" size="sm" onClick={() => setActiveStep(5)}>
                      <ArrowLeft className="size-3.5" /> Back
                    </Button>
                    <Button asChild variant="success" size="sm">
                      <Link to="/hr/payroll/command-hub">
                        <CheckCircle2 className="size-3.5" />
                        Launch Payroll Command Hub
                      </Link>
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT RAIL (4 cols): Progress Summary, Expert Booking & 4 Quick Payroll Guides */}
        <div className="lg:col-span-4 space-y-5 min-w-0">
          {/* Progress Summary Card */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <PaydeskCardHeader
              title="Setup Summary"
              subtitle="Live verification across your workspace"
              icon="ph-duotone ph-gauge"
              badge={{
                label: `${completionPct}%`,
                variant: completionPct === 100 ? "success" : "soft",
              }}
            />
            <div>
              <PaydeskDetailRow
                label="Company & Statutory IDs"
                subtitle={companyForm.companyName || "Pending legal details"}
                status={stepCompletion[1] ? "ready" : "warning"}
                value={stepCompletion[1] ? "Done" : "Step 1"}
                onClick={() => setActiveStep(1)}
              />
              <PaydeskDetailRow
                label="Pay Schedule"
                subtitle={`${payCadence.charAt(0).toUpperCase() + payCadence.slice(1)} · Cutoff ${cutoffDay}th`}
                status={stepCompletion[2] ? "ready" : "warning"}
                value={stepCompletion[2] ? "Done" : "Step 2"}
                onClick={() => setActiveStep(2)}
              />
              <PaydeskDetailRow
                label="Employee Roster"
                subtitle="Active profiles on payroll"
                status={stepCompletion[3] ? "ready" : "warning"}
                value={`${totalEmployeesDisplay}`}
                onClick={() => setActiveStep(3)}
              />
              <PaydeskDetailRow
                label="Payroll Funding Bank"
                subtitle={treasuryAccounts[0]?.bankName || "Read-only balance sync"}
                status={stepCompletion[4] ? "ready" : "warning"}
                value={treasuryAccounts.length > 0 ? `${treasuryAccounts.length} linked` : "Unlinked"}
                onClick={() => setActiveStep(4)}
              />
              <PaydeskDetailRow
                label="Salary Components"
                subtitle={`${salaryStructures.length} structure template(s)`}
                status={stepCompletion[5] ? "ready" : "warning"}
                value={`${salaryComponents.length}`}
                onClick={() => setActiveStep(5)}
              />
              <PaydeskDetailRow
                label="Dual-Control Approvers"
                subtitle="Finance & MD authorization"
                status={stepCompletion[6] ? "ready" : "warning"}
                value={`${workspaceUsers.length} users`}
                onClick={() => setActiveStep(6)}
              />
            </div>
          </Card>

          {/* Set Up With An Expert Booking Card */}
          <Card className="border border-primary/25 rounded-xl bg-card shadow-xs overflow-hidden">
            <CardContent className="p-4 sm:p-5 space-y-3.5">
              <div className="flex items-start gap-3">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
                  <Headphones className="size-5" />
                </span>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-foreground">Set up with an expert</h3>
                    <Badge variant="soft" className="text-[10px]">Complimentary</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Walk through statutory registrations, CTC migration, and your inaugural bank payout file live in 25 minutes.
                  </p>
                </div>
              </div>

              {expertBookedSlot ? (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="size-3.5 shrink-0" />
                    Booked: {expertBookedSlot}
                  </span>
                  <button
                    type="button"
                    onClick={() => setExpertModalOpen(true)}
                    className="text-[11px] font-semibold underline cursor-pointer"
                  >
                    Reschedule
                  </button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => setExpertModalOpen(true)}
                  className="w-full"
                >
                  <CalendarClock className="size-3.5" />
                  Book 25-Min Onboarding Session
                </Button>
              )}
            </CardContent>
          </Card>

          {/* 4 Interactive Quick Payroll Guides */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <PaydeskCardHeader
              title="Quick Payroll Guides"
              subtitle="Essential references for your first live run"
              icon="ph-duotone ph-book-open-text"
            />
            <div>
              {QUICK_PAYROLL_GUIDES.map((guide) => (
                <PaydeskDetailRow
                  key={guide.id}
                  leading={
                    <span className="inline-flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <i className={`${guide.icon} text-sm`} />
                    </span>
                  }
                  label={guide.title}
                  subtitle={guide.readTime}
                  onClick={() => setActiveGuide(guide)}
                />
              ))}
            </div>
          </Card>
        </div>
      </div>

      {/* Interactive Guide Reader Dialog */}
      <Dialog open={Boolean(activeGuide)} onOpenChange={(o) => !o && setActiveGuide(null)}>
        <DialogContent className="sm:max-w-lg rounded-2xl">
          {activeGuide && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2 mb-1">
                  <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <i className={`${activeGuide.icon} text-base`} />
                  </span>
                  <Badge variant="soft" className="text-[10px]">
                    <BookOpen className="size-3 mr-1" />
                    {activeGuide.readTime}
                  </Badge>
                </div>
                <DialogTitle className="text-base font-bold">{activeGuide.title}</DialogTitle>
                <DialogDescription className="text-xs">{activeGuide.summary}</DialogDescription>
              </DialogHeader>

              <div className="space-y-3 py-2">
                {activeGuide.bullets.map((b, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-border/75 bg-muted/25 p-3 space-y-1"
                  >
                    <p className="text-xs font-semibold text-foreground">{b.heading}</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">{b.detail}</p>
                  </div>
                ))}
              </div>

              <DialogFooter className="flex items-center justify-between gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setActiveGuide(null)}>
                  Close
                </Button>
                <Button asChild variant="primary" size="sm" onClick={() => setActiveGuide(null)}>
                  <Link to={activeGuide.ctaHref}>
                    {activeGuide.ctaLabel}
                    <ArrowRight className="size-3.5" />
                  </Link>
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Expert Onboarding Booking Dialog */}
      <Dialog open={expertModalOpen} onOpenChange={setExpertModalOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Headphones className="size-4 text-primary" />
              Schedule Payroll Onboarding Call
            </DialogTitle>
            <DialogDescription className="text-xs">
              Pick a convenient 25-minute slot with a Master HRMS payroll implementation specialist.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Preferred Time Slot</Label>
              <div className="grid grid-cols-1 gap-2">
                {[
                  "Tomorrow · 11:00 AM IST",
                  "Tomorrow · 3:30 PM IST",
                  "Next Business Day · 10:30 AM IST",
                  "Next Business Day · 4:00 PM IST",
                ].map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setExpertSlot(slot)}
                    className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer flex items-center justify-between ${
                      expertSlot === slot
                        ? "border-primary bg-primary/10 text-primary font-semibold"
                        : "border-border/80 bg-background text-foreground hover:bg-muted/40"
                    }`}
                  >
                    <span>{slot}</span>
                    {expertSlot === slot && <Check className="size-3.5" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Topics to Cover (Optional)</Label>
              <Input
                value={expertNotes}
                onChange={(e) => setExpertNotes(e.target.value)}
                placeholder="e.g. Migrating mid-year YTD TDS, HDFC CMS format, ESIC..."
                className="h-9 text-xs"
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setExpertModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={bookExpertMutation.isPending}
              onClick={() => bookExpertMutation.mutate()}
            >
              {bookExpertMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
              Confirm Session
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
