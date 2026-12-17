"use client";

import { useState, useMemo } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { useCurrentProfile } from "@/lib/session";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  HZ_COLORS,
  HzProgressBar,
  HzQuickModuleCard,
  HzSectionCard,
  HzStatusPill,
  type HzTone,
} from "@/components/humanizen/hz-ui";
import {
  Building2,
  ShieldCheck,
  Users,
  Clock,
  CalendarDays,
  Wallet,
  CheckSquare,
  Bell,
  Plug,
  Lock,
  CreditCard,
  Sparkles,
  Globe,
  Search,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";

export function HzSettingsOverview({
  onOpenConsole,
}: {
  onOpenConsole?: () => void;
}) {
  const { data: profile } = useCurrentProfile();
  const [search, setSearch] = useState("");

  const { data: depts = [] } = useQuery<any[]>({
    queryKey: ["settings-hub-depts"],
    queryFn: async () => {
      try {
        const res = await api.get("/hr/organization/departments", { params: { limit: 100 } });
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const { data: branches = [] } = useQuery<any[]>({
    queryKey: ["settings-hub-branches"],
    queryFn: async () => {
      try {
        const res = await api.get("/hr/organization/branches", { params: { limit: 100 } });
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const { data: shifts = [] } = useQuery<any[]>({
    queryKey: ["settings-hub-shifts"],
    queryFn: async () => {
      try {
        const res = await api.get("/v1/hr/attendance/shifts");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const { data: subscription } = useQuery<any>({
    queryKey: ["settings-hub-subscription"],
    queryFn: async () => {
      try {
        const res = await api.get("/workspace/subscription");
        return (res as any)?.data || res || {};
      } catch {
        return {};
      }
    },
  });

  const tenantName = profile?.tenant?.name || "Workspace";

  const readinessChecks = useMemo(() => {
    const items = [
      { label: "Organization branch configured", done: branches.length > 0, href: "/hr/organization/branches" },
      { label: "Departments & reporting teams created", done: depts.length > 0, href: "/hr/organization/departments" },
      { label: "Work shift schedules configured", done: shifts.length > 0, href: "/hr/attendance/shifts" },
      { label: "Subscription & modules active", done: Boolean(subscription?.planName), href: "/tenant/subscription" },
    ];
    const doneCount = items.filter((i) => i.done).length;
    return {
      items,
      doneCount,
      remaining: items.length - doneCount,
      pct: Math.round((doneCount / items.length) * 100),
    };
  }, [branches.length, depts.length, shifts.length, subscription?.planName]);

  const categoryGroups = useMemo(
    () => [
      {
        groupLabel: "Company, Roles & Onboarding",
        items: [
          {
            title: "Workspace Onboarding Wizard",
            description: "Guided 4-step setup for company profile, departments, workweek, and invites.",
            href: "/tenant/onboarding",
            icon: <Sparkles className="size-4" />,
            tone: "brand" as HzTone,
            badge: "Guided",
          },
          {
            title: "Company & Branding",
            description: "Logo, legal entity, custom portal theme, branch sites, and working days.",
            href: "/hr/settings?tab=company-profile",
            icon: <Building2 className="size-4" />,
            tone: "brand" as HzTone,
            badge: `${branches.length} Sites`,
          },
          {
            title: "Users & Roles (RBAC)",
            description: "Admins, managers, custom role permissions, and login access governance.",
            href: "/tenant/roles",
            icon: <ShieldCheck className="size-4" />,
            tone: "success" as HzTone,
          },
          {
            title: "Departments & Teams",
            description: "Organizational units, cost centers, designations, and reporting lines.",
            href: "/hr/organization/departments",
            icon: <Users className="size-4" />,
            tone: "info" as HzTone,
            badge: `${depts.length} Depts`,
          },
        ],
      },
      {
        groupLabel: "Time, Payroll & Approvals",
        items: [
          {
            title: "Work Schedules & Shifts",
            description: "Day/night shift templates, weekly roster planner, breaks, and rotation rules.",
            href: "/hr/attendance/shifts",
            icon: <Clock className="size-4" />,
            tone: "brand" as HzTone,
            badge: `${shifts.length} Shifts`,
          },
          {
            title: "Attendance Rules & Biometrics",
            description: "Grace periods, geofencing, smart selfie punch, and biometric device sync.",
            href: "/hr/attendance/policies",
            icon: <CheckCircle2 className="size-4" />,
            tone: "success" as HzTone,
          },
          {
            title: "Time Off & Leave Policies",
            description: "Annual/sick/maternity quotas, accrual rules, holidays, and encashment.",
            href: "/hr/leave/policies",
            icon: <CalendarDays className="size-4" />,
            tone: "warning" as HzTone,
          },
          {
            title: "Payroll & Statutory Tax",
            description: "Pay frequency, salary components, PF/ESIC/TDS formulas, and registers.",
            href: "/hr/payroll/components",
            icon: <Wallet className="size-4" />,
            tone: "brand" as HzTone,
          },
        ],
      },
      {
        groupLabel: "Workflows, Integrations & Billing",
        items: [
          {
            title: "Approval Workflows",
            description: "Multi-level approval chains for leave, overtime, profile changes, and pay runs.",
            href: "/hr/approvals",
            icon: <CheckSquare className="size-4" />,
            tone: "info" as HzTone,
          },
          {
            title: "Notifications & Mail Templates",
            description: "SMTP email accounts, automated alerts, and branded transactional templates.",
            href: "/tenant/mail-templates",
            icon: <Bell className="size-4" />,
            tone: "warning" as HzTone,
          },
          {
            title: "Integrations & Add-ons",
            description: "Google Meet/Calendar, Outlook, Zoom, Xero, QuickBooks, Shopify, Jira, WhatsApp.",
            href: "/tenant/integrations",
            icon: <Plug className="size-4" />,
            tone: "brand" as HzTone,
          },
          {
            title: "Security, Domain & Audit Logs",
            description: "Custom domain SSL, IP allowlists, 2FA policies, and immutable audit trails.",
            href: "/tenant/audit-logs",
            icon: <Lock className="size-4" />,
            tone: "danger" as HzTone,
          },
          {
            title: "Billing, Plan & Modules",
            description: "Active seat allowance, subscription tier, invoices, and App Marketplace add-ons.",
            href: "/tenant/subscription",
            icon: <CreditCard className="size-4" />,
            tone: "success" as HzTone,
            badge: subscription?.planName || "Active",
          },
        ],
      },
    ],
    [branches.length, depts.length, shifts.length, subscription?.planName]
  );

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categoryGroups;
    return categoryGroups
      .map((grp) => ({
        ...grp,
        items: grp.items.filter(
          (c) => c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q)
        ),
      }))
      .filter((grp) => grp.items.length > 0);
  }, [categoryGroups, search]);

  return (
    <div className="space-y-8">
      {/* Flat Workspace Profile & Go-Live Readiness Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-slate-900 text-white p-6 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
                <Globe className="size-3.5" /> {tenantName}
              </span>
              {subscription?.planName && (
                <span className="rounded-full bg-emerald-500/20 border border-emerald-400/30 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
                  {subscription.planName}
                </span>
              )}
            </div>
            <h2 className="text-xl font-bold tracking-tight pt-1">Workspace Configuration Hub</h2>
            <p className="text-base text-slate-200">
              {branches.length} site(s) · {depts.length} department(s) · {shifts.length} active shift template(s)
            </p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <Button
              asChild
              className="min-h-11 px-5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-base font-semibold"
            >
              <Link to="/tenant/onboarding">
                Launch Setup Wizard <ArrowRight className="size-4 ml-1.5" />
              </Link>
            </Button>
            {onOpenConsole && (
              <Button
                type="button"
                variant="outline"
                onClick={onOpenConsole}
                className="min-h-11 px-4 rounded-lg bg-white/10 border-white/25 text-white hover:bg-white/20 hover:text-white text-base"
              >
                Open System Settings Console
              </Button>
            )}
          </div>
        </div>

        <HzSectionCard
          className="lg:col-span-5"
          title="Go-Live Readiness"
          description={
            readinessChecks.remaining === 0
              ? "All core workspace checks passed!"
              : `${readinessChecks.remaining} step(s) left before all go-live checks pass`
          }
          badge={
            <HzStatusPill
              label={`${readinessChecks.pct}% Set Up`}
              tone={readinessChecks.pct >= 75 ? "success" : "brand"}
            />
          }
        >
          <div className="space-y-3">
            <HzProgressBar
              label="Configuration Progress"
              valueLabel={`${readinessChecks.doneCount}/${readinessChecks.items.length}`}
              percentage={readinessChecks.pct}
              color={readinessChecks.pct === 100 ? HZ_COLORS.emerald : HZ_COLORS.brand}
            />
            <div className="space-y-1.5 pt-1">
              {readinessChecks.items.map((item) => (
                <Link
                  key={item.label}
                  to={item.href as any}
                  className="flex items-center justify-between text-xs rounded-lg px-2.5 py-1.5 hover:bg-muted/50 transition-colors no-underline"
                >
                  <span className="flex items-center gap-2 text-foreground">
                    <CheckCircle2
                      className={`size-3.5 shrink-0 ${
                        item.done ? "text-emerald-600" : "text-muted-foreground/40"
                      }`}
                    />
                    <span className={item.done ? "line-through text-muted-foreground" : "font-medium"}>
                      {item.label}
                    </span>
                  </span>
                  <ArrowRight className="size-3 text-muted-foreground" />
                </Link>
              ))}
            </div>
          </div>
        </HzSectionCard>
      </div>

      {/* Rule 5: Grouped Settings Categories (max 5 items per group) */}
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-foreground">Settings Categories</h3>
            <p className="text-base text-slate-600 dark:text-slate-300">
              Grouped by domain for faster workspace configuration
            </p>
          </div>
          <div className="relative w-full sm:w-80">
            <Search className="size-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search settings (shifts, payroll, RBAC)..."
              className="min-h-11 pl-10 text-base rounded-lg bg-card"
            />
          </div>
        </div>

        <div className="space-y-8">
          {filteredGroups.map((group) => (
            <div key={group.groupLabel} className="space-y-3">
              <h4 className="text-sm font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                {group.groupLabel}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {group.items.map((cat) => (
                  <HzQuickModuleCard key={cat.title} {...cat} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
