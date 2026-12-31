"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCurrentProfile, useSession } from "@/lib/session";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowUpRight,
  Award,
  Briefcase,
  Building2,
  CalendarCheck,
  Clock,
  FileText,
  GitBranch,
  GraduationCap,
  Laptop,
  LifeBuoy,
  Loader2,
  MapPin,
  MessageSquare,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Video,
  Wallet,
} from "lucide-react";

interface HrServiceItem {
  key: string;
  name: string;
  group: "Core Workforce" | "Talent & Growth" | "Payroll & Benefits" | "Operations & Employee Services";
  description: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  defaultEnabled: boolean;
  coreRequired?: boolean;
}

const HR_SERVICES_CATALOG: HrServiceItem[] = [
  {
    key: "organization",
    name: "Organization & Directory",
    group: "Core Workforce",
    description: "Branches, departments, designations, grades, holiday calendars, and announcements.",
    href: "/hr/organization",
    icon: Building2,
    defaultEnabled: true,
    coreRequired: true,
  },
  {
    key: "attendance",
    name: "Time & Attendance",
    group: "Core Workforce",
    description: "Web/biometric check-in, monthly matrix, shifts, rosters, WFH, overtime, and timesheets.",
    href: "/hr/attendance",
    icon: Clock,
    defaultEnabled: true,
  },
  {
    key: "leave",
    name: "Leave Management",
    group: "Core Workforce",
    description: "Leave types, accrual policies, balances, team calendar, comp-off, and encashment.",
    href: "/hr/leave",
    icon: CalendarCheck,
    defaultEnabled: true,
  },
  {
    key: "field_ops",
    name: "Field Monitoring & Sales Ops",
    group: "Core Workforce",
    description: "Live field check-ins, SOS alerts, route planning, and territory targets.",
    href: "/hr/field",
    icon: MapPin,
    defaultEnabled: true,
  },
  {
    key: "recruitment",
    name: "Recruitment & Onboarding (ATS)",
    group: "Talent & Growth",
    description: "Job postings, candidate pipeline, interviews, offer letters, pre-boarding, and checklists.",
    href: "/hr/recruitment",
    icon: Briefcase,
    defaultEnabled: true,
  },
  {
    key: "performance",
    name: "Performance & OKRs",
    group: "Talent & Growth",
    description: "Unified OKR & appraisal cycles, 9-box calibration, feedback, PIP, and succession.",
    href: "/hr/performance",
    icon: TrendingUp,
    defaultEnabled: true,
  },
  {
    key: "training",
    name: "Training & LMS",
    group: "Talent & Growth",
    description: "Corporate courses, employee enrollments, live sessions, and certification tracking.",
    href: "/hr/training",
    icon: GraduationCap,
    defaultEnabled: true,
  },
  {
    key: "engagement",
    name: "Engagement, Pulse & Awards",
    group: "Talent & Growth",
    description: "eNPS pulse surveys, polls, social wall moderation, kudos, and recognition awards.",
    href: "/hr/engagement",
    icon: Award,
    defaultEnabled: true,
  },
  {
    key: "lifecycle",
    name: "Employee Lifecycle & Exits",
    group: "Talent & Growth",
    description: "Probation, promotions, transfers, disciplinary warnings, business trips, and offboarding.",
    href: "/hr/lifecycle",
    icon: GitBranch,
    defaultEnabled: true,
  },
  {
    key: "payroll",
    name: "Payroll & Statutory Compliance",
    group: "Payroll & Benefits",
    description: "3-Step monthly pay runs, payslips, EPF/ESIC/PT/TDS filings, and GL accounting sync.",
    href: "/hr/payroll",
    icon: Wallet,
    defaultEnabled: true,
  },
  {
    key: "benefits",
    name: "Benefits, Insurance & ESOP",
    group: "Payroll & Benefits",
    description: "Group health insurance plans, NPS contributions, ESOP grants, and benefit claims.",
    href: "/hr/benefits",
    icon: ShieldCheck,
    defaultEnabled: true,
  },
  {
    key: "compliance",
    name: "POSH & CLRA Compliance",
    group: "Payroll & Benefits",
    description: "POSH compliance calendar, IC cases, and Contract Labour (CLRA) registers.",
    href: "/hr/compliance",
    icon: ShieldCheck,
    defaultEnabled: true,
  },
  {
    key: "assets",
    name: "Asset Management",
    group: "Operations & Employee Services",
    description: "Hardware register, employee assignments, repair requests, depreciation, and disposal.",
    href: "/hr/assets",
    icon: Laptop,
    defaultEnabled: true,
  },
  {
    key: "helpdesk",
    name: "HR Service Desk (Helpdesk)",
    group: "Operations & Employee Services",
    description: "Employee HR/Payroll/IT support tickets with DB-backed SLA tracking.",
    href: "/hr/helpdesk",
    icon: LifeBuoy,
    defaultEnabled: true,
  },
  {
    key: "documents",
    name: "Documents, Contracts & Letters",
    group: "Operations & Employee Services",
    description: "HR vault, digital contracts, generated letters, policy acknowledgements, and templates.",
    href: "/hr/documents",
    icon: FileText,
    defaultEnabled: true,
  },
  {
    key: "meetings",
    name: "Meetings & Video Conferencing",
    group: "Operations & Employee Services",
    description: "Meeting rooms, action items, minutes, and Zoom/Teams video rooms.",
    href: "/hr/meetings",
    icon: Video,
    defaultEnabled: true,
  },
  {
    key: "whatsapp_bot",
    name: "WhatsApp HR Assistant",
    group: "Operations & Employee Services",
    description: "Self-service leave, attendance, and payslip alerts over WhatsApp.",
    href: "/hr/settings?tab=integrations",
    icon: MessageSquare,
    defaultEnabled: true,
  },
  {
    key: "people_ai",
    name: "People Analytics & AI Agents",
    group: "Operations & Employee Services",
    description: "Predictive attrition insights, HR AI copilot, and 7-day reversible agent governance.",
    href: "/hr/analytics",
    icon: Sparkles,
    defaultEnabled: true,
  },
];

const DEFAULT_TOGGLES: Record<string, boolean> = Object.fromEntries(
  HR_SERVICES_CATALOG.map((s) => [s.key, s.defaultEnabled])
);

const GROUPS = [
  "Core Workforce",
  "Talent & Growth",
  "Payroll & Benefits",
  "Operations & Employee Services",
] as const;

export default function HrSettingsServicesTab() {
  const qc = useQueryClient();
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const tenantId = profile?.tenant_id || profile?.tenant?.id || "default";
  const [search, setSearch] = useState("");
  const [localOverrides, setLocalOverrides] = useState<Record<string, boolean> | null>(null);

  const {
    data: persistedData,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<{
    services: Record<string, boolean>;
    existingHrPolicies: Record<string, any>;
    updatedAt?: string | null;
  }>({
    queryKey: ["tenant-hr-services-toggles", tenantId],
    queryFn: async () => {
      const res: any = await api.get("/workspace/system-settings");
      const existingHrPolicies =
        res?.data?.settings?.hr_policies && typeof res.data.settings.hr_policies === "object"
          ? (res.data.settings.hr_policies as Record<string, any>)
          : {};
      const hrServices =
        existingHrPolicies?.hrServices && typeof existingHrPolicies.hrServices === "object"
          ? existingHrPolicies.hrServices
          : {};
      const rawServices =
        hrServices?.services && typeof hrServices.services === "object"
          ? hrServices.services
          : hrServices;
      const services =
        rawServices && typeof rawServices === "object"
          ? { ...DEFAULT_TOGGLES, ...rawServices }
          : DEFAULT_TOGGLES;
      return {
        services,
        existingHrPolicies,
        updatedAt: hrServices?.updatedAt || null,
      };
    },
  });

  const serviceState = localOverrides ?? persistedData?.services ?? DEFAULT_TOGGLES;

  const saveMut = useMutation({
    mutationFn: async (nextServices: Record<string, boolean>) => {
      const payload = {
        services: nextServices,
        updatedAt: new Date().toISOString(),
      };
      await api.put("/workspace/system-settings/hr_policies", {
        ...(persistedData?.existingHrPolicies || {}),
        hrServices: payload,
      });
      return payload;
    },
    onSuccess: () => {
      setLocalOverrides(null);
      qc.invalidateQueries({ queryKey: ["tenant-hr-services-toggles", tenantId] });
      qc.invalidateQueries({ queryKey: ["workspace-system-settings"] });
      toast.success("HR service toggles saved.");
    },
    onError: (err: any) => {
      setLocalOverrides(null);
      toast.error(err?.message || "Failed to persist HR services configuration");
    },
  });

  const handleToggle = (item: HrServiceItem, nextVal: boolean) => {
    if (item.coreRequired) return;
    const next = { ...serviceState, [item.key]: nextVal };
    setLocalOverrides(next);
    saveMut.mutate(next);
  };

  const handleResetDefaults = () => {
    setLocalOverrides(DEFAULT_TOGGLES);
    saveMut.mutate(DEFAULT_TOGGLES);
  };

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return HR_SERVICES_CATALOG;
    return HR_SERVICES_CATALOG.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.group.toLowerCase().includes(q)
    );
  }, [search]);

  const enabledCount = HR_SERVICES_CATALOG.filter((s) => serviceState[s.key] !== false).length;

  return (
    <div className="space-y-5">
      <Card className="border-border/80 rounded-xl shadow-xs">
        <CardHeader className="pb-4 border-b border-border/60">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                Manage HR Services
                <Badge variant="secondary" className="text-xs">
                  {enabledCount} / {HR_SERVICES_CATALOG.length} Enabled
                </Badge>
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Enable or hide individual HR modules for your workspace. Changes are persisted immediately per tenant.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter HR services..."
                  className="h-9 w-52 pl-8 text-xs"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 text-xs gap-1.5"
                onClick={handleResetDefaults}
                disabled={saveMut.isPending}
              >
                {saveMut.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" />}
                Enable All
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-5 space-y-6">
          {isLoading ? (
            <div className="py-10 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
              <Loader2 className="size-4 animate-spin" /> Loading HR service toggles...
            </div>
          ) : isError ? (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm text-destructive">
                <AlertCircle className="size-4 shrink-0" />
                <span>{(error as any)?.message || "Failed to load HR service toggles."}</span>
              </div>
              <Button variant="outline" size="sm" className="min-h-11 gap-1.5" onClick={() => refetch()}>
                <RotateCcw className="size-4" /> Retry
              </Button>
            </div>
          ) : (
            GROUPS.map((groupName) => {
              const items = filteredCatalog.filter((i) => i.group === groupName);
              if (items.length === 0) return null;
              return (
                <div key={groupName} className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {groupName}
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {items.map((item) => {
                      const Icon = item.icon;
                      const isEnabled = item.coreRequired || serviceState[item.key] !== false;
                      return (
                        <div
                          key={item.key}
                          className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                            isEnabled
                              ? "border-border/80 bg-card"
                              : "border-border/50 bg-muted/30 opacity-75"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <div
                                className={`rounded-lg p-2 shrink-0 ${
                                  isEnabled
                                    ? "bg-primary/10 text-primary"
                                    : "bg-muted text-muted-foreground"
                                }`}
                              >
                                <Icon className="size-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="text-sm font-semibold text-foreground leading-tight">
                                    {item.name}
                                  </p>
                                  {item.coreRequired && (
                                    <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                      Core
                                    </Badge>
                                  )}
                                </div>
                                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                                  {item.description}
                                </p>
                              </div>
                            </div>
                            <Switch
                              checked={isEnabled}
                              disabled={item.coreRequired || saveMut.isPending}
                              onCheckedChange={(v) => handleToggle(item, v)}
                              aria-label={`Enable ${item.name}`}
                            />
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-border/50 text-[11px]">
                            <span
                              className={
                                isEnabled
                                  ? "font-medium text-emerald-600 dark:text-emerald-400"
                                  : "text-muted-foreground"
                              }
                            >
                              {isEnabled ? "Active" : "Disabled"}
                            </span>
                            <Link
                              href={item.href}
                              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                            >
                              Open Hub <ArrowUpRight className="size-3" />
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
