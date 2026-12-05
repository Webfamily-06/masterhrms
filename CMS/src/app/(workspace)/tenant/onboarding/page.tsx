'use client';

import { useState, useEffect, useMemo } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { useCurrentProfile } from "@/lib/session";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  HzPageHeader,
  HzPageShell,
  HzSectionCard,
  HzStatusPill,
} from "@/components/humanizen/hz-ui";
import {
  Building2,
  Users,
  CalendarClock,
  MailPlus,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Plus,
  Check,
  Loader2,
  UploadCloud,
  Wallet,
  Plug,
  ShieldCheck,
} from "lucide-react";

type OnboardingStep = 0 | 1 | 2 | 3 | 4 | 5;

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

export default function TenantOnboardingWizardPage() {
  const queryClient = useQueryClient();
  const { data: profile } = useCurrentProfile();
  const [step, setStep] = useState<OnboardingStep>(0);

  const canManageTenant = Boolean(
    (profile as any)?.isSuperAdmin ||
      (profile as any)?.isTenantAdmin ||
      (Array.isArray(profile?.roles) &&
        profile.roles.some((r: string) =>
          ["tenant_admin", "owner", "super_admin", "admin"].includes(String(r).toLowerCase())
        ))
  );

  // Step 1: Company Profile
  const [companyForm, setCompanyForm] = useState({
    companyName: "",
    companyEmail: "",
    telephone: "",
    city: "",
    state: "",
    countryName: "India",
    companyAddress: "",
    registrationNumber: "",
  });

  // Step 2: Departments
  const [customDeptName, setCustomDeptName] = useState("");
  const [customDeptDesc, setCustomDeptDesc] = useState("");
  const [createdDeptsSession, setCreatedDeptsSession] = useState<string[]>([]);

  // Step 3: Work Policies & Default Shift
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

  // Step 4: Invite Team
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitePassword, setInvitePassword] = useState("");
  const [inviteRoleId, setInviteRoleId] = useState("__none__");
  const [invitedSession, setInvitedSession] = useState<Array<{ name: string; email: string }>>([]);

  // Live Queries (role-guarded so HR managers never trigger 403 console errors)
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

  // Hydrate initial values from live workspace settings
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

  // Step 1 Save Company Profile
  const saveCompanyMutation = useMutation({
    mutationFn: async () => {
      if (!companyForm.companyName.trim()) throw new Error("Company name is required.");
      return api.put("/workspace/system-settings/company", {
        ...companyForm,
        companyName: companyForm.companyName.trim(),
      });
    },
    onSuccess: () => {
      toast.success("Company profile saved");
      queryClient.invalidateQueries({ queryKey: ["onboarding-system-settings"] });
      queryClient.invalidateQueries({ queryKey: ["tenant-system-settings"] });
      setStep(2);
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save company profile"),
  });

  // Step 2 Create Department
  const createDeptMutation = useMutation({
    mutationFn: async (payload: { name: string; description?: string }) =>
      api.post("/hr/organization/departments", {
        name: payload.name.trim(),
        description: payload.description?.trim() || "",
        status: "active",
      }),
    onSuccess: (_res, vars) => {
      toast.success(`Department "${vars.name}" added`);
      setCreatedDeptsSession((prev) => [...prev, vars.name]);
      setCustomDeptName("");
      setCustomDeptDesc("");
      refetchDepts();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to create department"),
  });

  // Step 3 Save Work Policies & Optional Default Shift
  const savePoliciesMutation = useMutation({
    mutationFn: async () => {
      await api.put("/workspace/system-settings/working_days", workingDays);
      await api.put("/workspace/system-settings/system", { defaultTimezone }).catch(() => null);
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
    },
    onSuccess: () => {
      toast.success("Work policies & schedule defaults saved");
      queryClient.invalidateQueries({ queryKey: ["onboarding-system-settings"] });
      queryClient.invalidateQueries({ queryKey: ["onboarding-shifts"] });
      setStep(4);
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save work policies"),
  });

  // Step 4 Invite / Create Team User
  const inviteUserMutation = useMutation({
    mutationFn: async () => {
      if (!inviteName.trim()) throw new Error("Full name is required.");
      if (!inviteEmail.trim() || !inviteEmail.includes("@")) throw new Error("Valid work email is required.");
      if (invitePassword.trim().length < 6) throw new Error("Temporary password must be at least 6 characters.");
      return api.post("/workspace/users", {
        fullName: inviteName.trim(),
        email: inviteEmail.trim(),
        password: invitePassword.trim(),
        roleId: inviteRoleId !== "__none__" ? inviteRoleId : undefined,
        loginStatus: "enabled",
      });
    },
    onSuccess: () => {
      toast.success(`Workspace account provisioned for ${inviteName.trim()}`);
      setInvitedSession((prev) => [...prev, { name: inviteName.trim(), email: inviteEmail.trim() }]);
      setInviteName("");
      setInviteEmail("");
      setInvitePassword("");
      refetchUsers();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to add team member"),
  });

  const existingDeptNames = useMemo(
    () => new Set(departments.map((d: any) => String(d.name || "").toLowerCase())),
    [departments]
  );

  const activeDaysSummary = WEEKDAYS.filter((d) => workingDays[d.key])
    .map((d) => d.label)
    .join(", ");

  const checklistCompletion = useMemo(() => {
    let done = 0;
    if (companyForm.companyName.trim()) done++;
    if (departments.length > 0) done++;
    if (Object.values(workingDays).some(Boolean)) done++;
    if (workspaceUsers.length > 1 || invitedSession.length > 0) done++;
    return Math.round((done / 4) * 100);
  }, [companyForm.companyName, departments.length, workingDays, workspaceUsers.length, invitedSession.length]);

  const adminName = profile?.full_name?.trim()?.split(/\s+/)[0] || "Admin";

  return (
    <HzPageShell className="pb-12">
      <HzPageHeader
        title="Workspace Onboarding"
        description="Guided 4-step setup wizard to configure your company profile, departments, working policies, and initial team."
        badge={<HzStatusPill label={`${checklistCompletion}% Configured`} tone={checklistCompletion >= 75 ? "success" : "brand"} />}
        actions={
          <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs">
            <Link to="/tenant/dashboard">Skip to Dashboard</Link>
          </Button>
        }
      />

      {/* Stepper Header Bar (Steps 1 – 4) */}
      {step >= 1 && step <= 4 && (
        <div className="rounded-xl border border-border/80 bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs mb-3">
            <span className="font-semibold text-primary">
              Step {step} of 4
            </span>
            <span className="text-muted-foreground">
              {step === 1
                ? "Company Profile"
                : step === 2
                  ? "Departments & Roles"
                  : step === 3
                    ? "Work Policies"
                    : "Invite Your Team"}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => setStep(num as OnboardingStep)}
                className={`h-2 rounded-full transition-colors cursor-pointer ${
                  num <= step ? "bg-primary" : "bg-muted"
                }`}
                aria-label={`Jump to step ${num}`}
              />
            ))}
          </div>
        </div>
      )}

      {/* ================= STEP 0: WELCOME (HumaniZen 02.1) ================= */}
      {step === 0 && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-primary/25 bg-gradient-to-r from-slate-900 via-slate-900 to-slate-800 text-white p-6 sm:p-8 shadow-sm">
            <div className="max-w-2xl space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/90">
                <Sparkles className="size-3.5" /> Guided Setup · ~8 minutes
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Let&apos;s set up your workspace, {adminName}.
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                We&apos;ll configure your company profile, organizational structure, working days and shift defaults, then invite your core team.
              </p>
              <div className="pt-2 flex items-center gap-3 flex-wrap">
                <Button
                  type="button"
                  onClick={() => setStep(1)}
                  className="h-10 px-5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-xs"
                >
                  Start Guided Setup <ArrowRight className="size-4 ml-1.5" />
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="h-10 px-4 rounded-xl bg-white/5 border-white/20 text-white hover:bg-white/15 hover:text-white text-xs"
                >
                  <Link to="/tenant/dashboard">Skip for now</Link>
                </Button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              {
                num: 1 as OnboardingStep,
                title: "Company Profile",
                desc: "Legal name, address, email, and registration details",
                time: "2 min",
                done: Boolean(companyForm.companyName.trim()),
                icon: <Building2 className="size-5" />,
              },
              {
                num: 2 as OnboardingStep,
                title: "Departments & Structure",
                desc: `Create teams from starter templates (${departments.length} active)`,
                time: "2 min",
                done: departments.length > 0,
                icon: <Users className="size-5" />,
              },
              {
                num: 3 as OnboardingStep,
                title: "Work Policies & Shifts",
                desc: `Working days (${activeDaysSummary || "Mon–Fri"}), timezone & default shift`,
                time: "3 min",
                done: existingShifts.length > 0 || Object.values(workingDays).some(Boolean),
                icon: <CalendarClock className="size-5" />,
              },
              {
                num: 4 as OnboardingStep,
                title: "Invite Your Team",
                desc: `Provision admins & managers (${workspaceUsers.length} users active)`,
                time: "1 min",
                done: workspaceUsers.length > 1,
                icon: <MailPlus className="size-5" />,
              },
            ].map((card) => (
              <button
                key={card.num}
                type="button"
                onClick={() => setStep(card.num)}
                className="group text-left rounded-xl border border-border/80 bg-card p-5 shadow-xs hover:border-primary/45 hover:shadow-sm transition-all cursor-pointer flex items-start justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary dark:bg-primary/15 dark:text-primary">
                    {card.icon}
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-semibold text-foreground">{card.title}</h3>
                      <span className="text-[11px] text-muted-foreground">· {card.time}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">{card.desc}</p>
                  </div>
                </div>
                <HzStatusPill label={card.done ? "Configured" : `Step ${card.num}`} tone={card.done ? "success" : "brand"} showDot={false} />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ================= STEP 1: COMPANY PROFILE (HumaniZen 02.2) ================= */}
      {step === 1 && (
        <HzSectionCard
          title="Company Profile"
          description="Tell us the essentials about your organization. Used across payslips, offer letters, and employee portals."
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Company Name *</Label>
              <Input
                value={companyForm.companyName}
                onChange={(e) => setCompanyForm((p) => ({ ...p, companyName: e.target.value }))}
                placeholder="e.g. Acme Workforce Technologies"
                className="h-10 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Official Company Email</Label>
              <Input
                type="email"
                value={companyForm.companyEmail}
                onChange={(e) => setCompanyForm((p) => ({ ...p, companyEmail: e.target.value }))}
                placeholder="hr@company.com"
                className="h-10 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Primary Telephone</Label>
              <Input
                value={companyForm.telephone}
                onChange={(e) => setCompanyForm((p) => ({ ...p, telephone: e.target.value }))}
                placeholder="+91 98765 43210"
                className="h-10 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Registration / CIN / GST Number</Label>
              <Input
                value={companyForm.registrationNumber}
                onChange={(e) => setCompanyForm((p) => ({ ...p, registrationNumber: e.target.value }))}
                placeholder="Optional legal registration ID"
                className="h-10 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">City</Label>
              <Input
                value={companyForm.city}
                onChange={(e) => setCompanyForm((p) => ({ ...p, city: e.target.value }))}
                placeholder="Bengaluru / Mumbai / Coimbatore"
                className="h-10 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">State / Province</Label>
              <Input
                value={companyForm.state}
                onChange={(e) => setCompanyForm((p) => ({ ...p, state: e.target.value }))}
                placeholder="Tamil Nadu / Karnataka"
                className="h-10 text-xs"
              />
            </div>
            <div className="md:col-span-2 space-y-1.5">
              <Label className="text-xs font-semibold">Headquarters Address</Label>
              <Input
                value={companyForm.companyAddress}
                onChange={(e) => setCompanyForm((p) => ({ ...p, companyAddress: e.target.value }))}
                placeholder="Street address, building, postal code"
                className="h-10 text-xs"
              />
            </div>
          </div>

          <div className="mt-6 flex items-center justify-between pt-4 border-t border-border/60">
            <Button type="button" variant="outline" size="sm" onClick={() => setStep(0)} className="h-9 rounded-lg text-xs">
              <ArrowLeft className="size-3.5 mr-1.5" /> Back
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={saveCompanyMutation.isPending}
              onClick={() => saveCompanyMutation.mutate()}
              className="h-9 px-5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
            >
              {saveCompanyMutation.isPending && <Loader2 className="size-3.5 mr-1.5 animate-spin" />}
              Save &amp; Continue <ArrowRight className="size-3.5 ml-1.5" />
            </Button>
          </div>
        </HzSectionCard>
      )}

      {/* ================= STEP 2: DEPARTMENTS & ROLES (HumaniZen 02.3) ================= */}
      {step === 2 && (
        <HzSectionCard
          title="Departments & Teams"
          description="Add your core teams from starter templates or create custom departments. Changes save directly to your organization tree."
          badge={<HzStatusPill label={`${departments.length} Active`} tone="brand" />}
        >
          <div className="space-y-5">
            <div>
              <p className="text-xs font-semibold text-foreground mb-2.5">One-Click Department Templates</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {DEPT_TEMPLATES.map((tpl) => {
                  const exists = existingDeptNames.has(tpl.name.toLowerCase());
                  return (
                    <div
                      key={tpl.name}
                      className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
                        exists
                          ? "border-emerald-500/30 bg-[#ECFDF5]/60 dark:bg-emerald-500/10"
                          : "border-border/80 bg-muted/20"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-semibold text-foreground">{tpl.name}</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">{tpl.description}</p>
                      </div>
                      <Button
                        type="button"
                        size="xs"
                        variant={exists ? "outline" : "default"}
                        disabled={exists || createDeptMutation.isPending}
                        onClick={() => createDeptMutation.mutate(tpl)}
                        className={
                          exists
                            ? "w-full text-[11px] text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                            : "w-full text-[11px] bg-primary hover:bg-primary/90 text-primary-foreground"
                        }
                      >
                        {exists ? (
                          <>
                            <Check className="size-3 mr-1" /> Added
                          </>
                        ) : (
                          <>
                            <Plus className="size-3 mr-1" /> Add Department
                          </>
                        )}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-3">
              <p className="text-xs font-semibold text-foreground">Add Custom Department</p>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <Input
                  value={customDeptName}
                  onChange={(e) => setCustomDeptName(e.target.value)}
                  placeholder="Department name (e.g. Design)"
                  className="sm:col-span-4 h-9 text-xs bg-background"
                />
                <Input
                  value={customDeptDesc}
                  onChange={(e) => setCustomDeptDesc(e.target.value)}
                  placeholder="Short description (optional)"
                  className="sm:col-span-6 h-9 text-xs bg-background"
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={!customDeptName.trim() || createDeptMutation.isPending}
                  onClick={() => createDeptMutation.mutate({ name: customDeptName, description: customDeptDesc })}
                  className="sm:col-span-2 h-9 bg-primary hover:bg-primary/90 text-primary-foreground text-xs"
                >
                  <Plus className="size-3.5 mr-1" /> Add
                </Button>
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-between pt-4 border-t border-border/60">
            <Button type="button" variant="outline" size="sm" onClick={() => setStep(1)} className="h-9 rounded-lg text-xs">
              <ArrowLeft className="size-3.5 mr-1.5" /> Back
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setStep(3)}
              className="h-9 px-5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
            >
              Continue to Work Policies <ArrowRight className="size-3.5 ml-1.5" />
            </Button>
          </div>
        </HzSectionCard>
      )}

      {/* ================= STEP 3: WORK POLICIES (HumaniZen 02.4) ================= */}
      {step === 3 && (
        <HzSectionCard
          title="Work Policies & Schedule Defaults"
          description="Set your company-wide working days, default timezone, and optionally create a standard office shift."
        >
          <div className="space-y-6">
            <div className="space-y-2.5">
              <Label className="text-xs font-semibold">Standard Working Days</Label>
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS.map((day) => {
                  const active = Boolean(workingDays[day.key]);
                  return (
                    <button
                      key={day.key}
                      type="button"
                      onClick={() => setWorkingDays((p) => ({ ...p, [day.key]: !p[day.key] }))}
                      className={`h-10 min-w-[68px] rounded-xl border px-3.5 text-xs font-semibold transition-all cursor-pointer ${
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Workspace Timezone</Label>
                <Select value={defaultTimezone} onValueChange={setDefaultTimezone}>
                  <SelectTrigger className="h-10 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Asia/Kolkata">Asia/Kolkata (IST · UTC+5:30)</SelectItem>
                    <SelectItem value="Asia/Singapore">Asia/Singapore (SGT · UTC+8)</SelectItem>
                    <SelectItem value="Asia/Dubai">Asia/Dubai (GST · UTC+4)</SelectItem>
                    <SelectItem value="Europe/London">Europe/London (GMT/BST)</SelectItem>
                    <SelectItem value="America/New_York">America/New_York (EST/EDT)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Configured Shifts</Label>
                <div className="h-10 rounded-lg border border-border/80 bg-muted/30 px-3 flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{existingShifts.length} existing shift template(s)</span>
                  <button
                    type="button"
                    onClick={() => setCreateDefaultShift((v) => !v)}
                    className="font-semibold text-primary hover:underline cursor-pointer"
                  >
                    {createDefaultShift ? "Cancel new shift" : "+ Add starter shift"}
                  </button>
                </div>
              </div>
            </div>

            {createDefaultShift && (
              <div className="rounded-xl border border-primary/30 bg-primary/10 dark:bg-primary/10 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold">Shift Name</Label>
                  <Input value={shiftName} onChange={(e) => setShiftName(e.target.value)} className="h-9 text-xs bg-background" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold">Start Time</Label>
                  <Input type="time" value={shiftStart} onChange={(e) => setShiftStart(e.target.value)} className="h-9 text-xs bg-background" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold">End Time</Label>
                  <Input type="time" value={shiftEnd} onChange={(e) => setShiftEnd(e.target.value)} className="h-9 text-xs bg-background" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold">Grace (mins)</Label>
                  <Input type="number" min="0" max="60" value={graceMinutes} onChange={(e) => setGraceMinutes(e.target.value)} className="h-9 text-xs bg-background" />
                </div>
              </div>
            )}
          </div>

          <div className="mt-6 flex items-center justify-between pt-4 border-t border-border/60">
            <Button type="button" variant="outline" size="sm" onClick={() => setStep(2)} className="h-9 rounded-lg text-xs">
              <ArrowLeft className="size-3.5 mr-1.5" /> Back
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={savePoliciesMutation.isPending}
              onClick={() => savePoliciesMutation.mutate()}
              className="h-9 px-5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
            >
              {savePoliciesMutation.isPending && <Loader2 className="size-3.5 mr-1.5 animate-spin" />}
              Save Policies &amp; Continue <ArrowRight className="size-3.5 ml-1.5" />
            </Button>
          </div>
        </HzSectionCard>
      )}

      {/* ================= STEP 4: INVITE TEAM (HumaniZen 02.5) ================= */}
      {step === 4 && (
        <HzSectionCard
          title="Invite Your Team"
          description="Provision HR managers or department heads now. You can bulk import your full staff roster from CSV or Excel anytime."
          badge={<HzStatusPill label={`${workspaceUsers.length} Active Users`} tone="brand" />}
        >
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Full Name *</Label>
                <Input value={inviteName} onChange={(e) => setInviteName(e.target.value)} placeholder="e.g. Priya Sharma" className="h-10 text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Work Email *</Label>
                <Input type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="priya@company.com" className="h-10 text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Workspace Role</Label>
                <Select value={inviteRoleId} onValueChange={setInviteRoleId}>
                  <SelectTrigger className="h-10 text-xs"><SelectValue placeholder="Select role" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Standard Member</SelectItem>
                    {roles.map((r: any) => (
                      <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Temporary Password (min 6 chars) *</Label>
                <Input type="password" value={invitePassword} onChange={(e) => setInvitePassword(e.target.value)} placeholder="Set initial password" className="h-10 text-xs" />
              </div>
            </div>

            <div className="flex items-center justify-between flex-wrap gap-3">
              <Button
                type="button"
                size="sm"
                disabled={inviteUserMutation.isPending}
                onClick={() => inviteUserMutation.mutate()}
                className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
              >
                {inviteUserMutation.isPending ? <Loader2 className="size-3.5 mr-1.5 animate-spin" /> : <MailPlus className="size-3.5 mr-1.5" />}
                Add Team Member
              </Button>
              <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs">
                <Link to="/hr/employees/import">
                  <UploadCloud className="size-3.5 mr-1.5 text-primary" /> Import CSV / Excel Instead
                </Link>
              </Button>
            </div>

            {invitedSession.length > 0 && (
              <div className="rounded-xl border border-emerald-500/30 bg-[#ECFDF5]/60 dark:bg-emerald-500/10 p-3.5 space-y-2">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  Provisioned in this session ({invitedSession.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {invitedSession.map((u, idx) => (
                    <HzStatusPill key={idx} label={`${u.name} (${u.email})`} tone="success" />
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mt-6 flex items-center justify-between pt-4 border-t border-border/60">
            <Button type="button" variant="outline" size="sm" onClick={() => setStep(3)} className="h-9 rounded-lg text-xs">
              <ArrowLeft className="size-3.5 mr-1.5" /> Back
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setStep(5)}
              className="h-9 px-5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
            >
              Finish Setup <CheckCircle2 className="size-3.5 ml-1.5" />
            </Button>
          </div>
        </HzSectionCard>
      )}

      {/* ================= STEP 5: ALL SET (HumaniZen 02.6) ================= */}
      {step === 5 && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-[#ECFDF5] via-card to-primary/10 dark:from-emerald-500/15 dark:via-card dark:to-primary/15 p-6 sm:p-8 text-center space-y-3">
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
              <CheckCircle2 className="size-7" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-foreground">
              You&apos;re all set, {adminName}!
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground max-w-lg mx-auto">
              <strong>{companyForm.companyName || profile?.tenant?.name || "Your workspace"}</strong> is configured with{" "}
              {departments.length} department(s), active workweek ({activeDaysSummary || "Mon–Fri"}), and {workspaceUsers.length} user account(s).
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 max-w-2xl mx-auto text-left">
              <div className="rounded-xl border border-border/80 bg-card p-3">
                <p className="text-[11px] text-muted-foreground">Company</p>
                <p className="text-xs font-bold text-foreground truncate mt-0.5">{companyForm.companyName || "Ready"}</p>
              </div>
              <div className="rounded-xl border border-border/80 bg-card p-3">
                <p className="text-[11px] text-muted-foreground">Departments</p>
                <p className="text-xs font-bold text-foreground mt-0.5">{departments.length} teams ({createdDeptsSession.length} new)</p>
              </div>
              <div className="rounded-xl border border-border/80 bg-card p-3">
                <p className="text-[11px] text-muted-foreground">Work Week</p>
                <p className="text-xs font-bold text-foreground truncate mt-0.5">{activeDaysSummary || "Mon–Fri"}</p>
              </div>
              <div className="rounded-xl border border-border/80 bg-card p-3">
                <p className="text-[11px] text-muted-foreground">Team Accounts</p>
                <p className="text-xs font-bold text-foreground mt-0.5">{workspaceUsers.length} active</p>
              </div>
            </div>
          </div>

          <HzSectionCard title="Recommended Next Steps" description="Continue configuring payroll, bulk employee records, and integrations">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Link
                to="/hr/employees/import"
                className="rounded-xl border border-border/80 p-4 hover:border-primary/45 transition-colors space-y-2 no-underline"
              >
                <UploadCloud className="size-5 text-primary" />
                <h4 className="text-xs font-semibold text-foreground">Import Remaining Employees</h4>
                <p className="text-[11px] text-muted-foreground">Bulk upload staff from CSV or Excel spreadsheets.</p>
              </Link>
              <Link
                to="/hr/payroll/command-hub"
                className="rounded-xl border border-border/80 p-4 hover:border-primary/45 transition-colors space-y-2 no-underline"
              >
                <Wallet className="size-5 text-emerald-600" />
                <h4 className="text-xs font-semibold text-foreground">Configure Payroll &amp; Statutory</h4>
                <p className="text-[11px] text-muted-foreground">Set salary structures, PF/ESI, and run your first cycle.</p>
              </Link>
              <Link
                to="/tenant/integrations"
                className="rounded-xl border border-border/80 p-4 hover:border-primary/45 transition-colors space-y-2 no-underline"
              >
                <Plug className="size-5 text-sky-600" />
                <h4 className="text-xs font-semibold text-foreground">Connect Integrations</h4>
                <p className="text-[11px] text-muted-foreground">Link Google Meet, Outlook, Zoom, Xero, or Shopify.</p>
              </Link>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs">
                <Link to="/tenant/roles">
                  <ShieldCheck className="size-3.5 mr-1.5" /> Configure RBAC Roles
                </Link>
              </Button>
              <Button asChild size="sm" className="h-9 px-5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold">
                <Link to="/tenant/dashboard">
                  Go to Tenant Dashboard <ArrowRight className="size-3.5 ml-1.5" />
                </Link>
              </Button>
            </div>
          </HzSectionCard>
        </div>
      )}
    </HzPageShell>
  );
}
