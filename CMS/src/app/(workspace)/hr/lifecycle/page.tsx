'use client';

import { useState } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  HzKpiCard,
  HzKpiStrip,
  HzPageHeader,
  HzPageShell,
  HzQuickModuleCard,
  HzStatusPill,
  HzTabBar,
  type HzTone,
} from "@/components/humanizen/hz-ui";
import {
  Award,
  TrendingUp,
  ArrowRightLeft,
  AlertTriangle,
  LogOut,
  UserX,
  Plane,
  ShieldAlert,
  Clock,
  Sparkles,
  ArrowUpRight,
} from "lucide-react";

type LifecycleTab = "all" | "growth" | "compliance";

export default function HrLifecycleDashboardPage() {
  const [activeTab, setActiveTab] = useState<LifecycleTab>("all");

  const { data: metrics, isLoading } = useQuery({
    queryKey: ["hr-lifecycle-overview"],
    queryFn: async () => {
      try {
        const res = await api.get("/hr/lifecycle/overview");
        return (res as any)?.data ?? res ?? {};
      } catch {
        return {};
      }
    },
  });

  const growthModules = [
    {
      title: "Probation Tracking",
      description: "Monitor trial period progress, 90-day evaluations, and confirmation eligibility.",
      href: "/hr/lifecycle/probation",
      icon: <Clock className="size-4" />,
      tone: "warning" as HzTone,
      badge: `${metrics?.activeProbations ?? 0} Active`,
    },
    {
      title: "Promotions & Growth",
      description: "Process role elevations, grade increases, and synchronized compensation revisions.",
      href: "/hr/lifecycle/promotions",
      icon: <TrendingUp className="size-4" />,
      tone: "success" as HzTone,
      badge: `${metrics?.promotionsCount ?? 0} Recorded`,
    },
    {
      title: "Transfers & Relocation",
      description: "Manage branch, department, cost-center, and reporting manager transitions.",
      href: "/hr/lifecycle/transfers",
      icon: <ArrowRightLeft className="size-4" />,
      tone: "info" as HzTone,
    },
    {
      title: "Honors & Awards",
      description: "Recognize exemplary milestones with branded digital certificates and rewards.",
      href: "/hr/lifecycle/awards",
      icon: <Award className="size-4" />,
      tone: "brand" as HzTone,
    },
    {
      title: "Business Travel & Advances",
      description: "Process official trip authorizations, per-diem advances, and expense settlements.",
      href: "/hr/lifecycle/trips",
      icon: <Plane className="size-4" />,
      tone: "info" as HzTone,
      badge: `${metrics?.pendingTrips ?? 0} Pending`,
    },
  ];

  const complianceModules = [
    {
      title: "Disciplinary Warnings",
      description: "Track incident logs, formal reprimands, and signed employee acknowledgements.",
      href: "/hr/lifecycle/warnings",
      icon: <AlertTriangle className="size-4" />,
      tone: "danger" as HzTone,
      badge: `${metrics?.warningsCount ?? 0} Active`,
    },
    {
      title: "Resignations & Notice Period",
      description: "Manage resignation notices, notice period calculations, and retention discussions.",
      href: "/hr/lifecycle/resignations",
      icon: <LogOut className="size-4" />,
      tone: "brand" as HzTone,
      badge: `${metrics?.pendingExits ?? 0} Serving`,
    },
    {
      title: "Exit Clearance & F&F",
      description: "Oversee multi-department clearance checklists, asset returns, and full & final settlement.",
      href: "/hr/lifecycle/exits",
      icon: <UserX className="size-4" />,
      tone: "warning" as HzTone,
    },
    {
      title: "Exit 2.0 & Alumni Intelligence",
      description: "Run structured exit interviews, analyze attrition root causes, and engage alumni.",
      href: "/hr/lifecycle/exit-intelligence",
      icon: <Sparkles className="size-4" />,
      tone: "brand" as HzTone,
    },
    {
      title: "Grievances & Confidential Cases",
      description: "Investigate workplace complaints with strict audit logs and whistleblower protection.",
      href: "/hr/lifecycle/complaints",
      icon: <ShieldAlert className="size-4" />,
      tone: "danger" as HzTone,
      badge: `${metrics?.openComplaints ?? 0} Open`,
    },
  ];

  const visibleModules =
    activeTab === "growth"
      ? growthModules
      : activeTab === "compliance"
        ? complianceModules
        : [...growthModules, ...complianceModules];

  return (
    <HzPageShell>
      <HzPageHeader
        title="Employee Lifecycle Management"
        description="Orchestrate probation reviews, promotions, transfers, recognition awards, disciplinary cases, and offboarding."
        badge={<HzStatusPill label={`${metrics?.pendingExits ?? 0} Active Exits`} tone="brand" />}
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs">
              <Link to="/hr/lifecycle/promotions">Promotions</Link>
            </Button>
            <Button asChild size="sm" className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold">
              <Link to="/hr/lifecycle/exits">
                Exit Clearance <ArrowUpRight className="size-3.5 ml-1" />
              </Link>
            </Button>
          </>
        }
      />

      <HzTabBar
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as LifecycleTab)}
        tabs={[
          { id: "all", label: "All Lifecycle Modules", count: growthModules.length + complianceModules.length },
          { id: "growth", label: "Growth & Mobility", count: growthModules.length },
          { id: "compliance", label: "Compliance & Offboarding", count: complianceModules.length },
        ]}
      />

      <HzKpiStrip>
        <HzKpiCard
          label="Active Probations"
          value={metrics?.activeProbations ?? 0}
          delta="Review Window"
          deltaTone="warning"
          subtitle="Awaiting confirmation review"
          tone="warning"
          icon={<Clock className="size-5" />}
          href="/hr/lifecycle/probation"
          isLoading={isLoading}
        />
        <HzKpiCard
          label="Promotions Executed"
          value={metrics?.promotionsCount ?? 0}
          delta="Career Growth"
          deltaTone="success"
          subtitle="Recorded role advancements"
          tone="success"
          icon={<TrendingUp className="size-5" />}
          href="/hr/lifecycle/promotions"
          isLoading={isLoading}
        />
        <HzKpiCard
          label="Exits In Progress"
          value={metrics?.pendingExits ?? 0}
          delta="Clearance"
          deltaTone="brand"
          subtitle="Notice period & F&F pipeline"
          tone="brand"
          icon={<LogOut className="size-5" />}
          href="/hr/lifecycle/exits"
          isLoading={isLoading}
        />
        <HzKpiCard
          label="Open Grievances"
          value={metrics?.openComplaints ?? 0}
          delta={(metrics?.openComplaints ?? 0) > 0 ? "Confidential" : "All Resolved"}
          deltaTone={(metrics?.openComplaints ?? 0) > 0 ? "danger" : "success"}
          subtitle="Active workplace cases"
          tone="danger"
          icon={<ShieldAlert className="size-5" />}
          href="/hr/lifecycle/complaints"
          isLoading={isLoading}
        />
      </HzKpiStrip>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleModules.map((m) => (
          <HzQuickModuleCard key={m.href} {...m} />
        ))}
      </div>
    </HzPageShell>
  );
}
