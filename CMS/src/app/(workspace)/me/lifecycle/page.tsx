'use client';

import { useState } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import {
  HzEmptyState,
  HzKpiCard,
  HzKpiStrip,
  HzPageHeader,
  HzPageShell,
  HzQuickModuleCard,
  HzSectionCard,
  HzStatusPill,
  HzTabBar,
  type HzTone,
} from "@/components/humanizen/hz-ui";
import {
  Award,
  TrendingUp,
  MapPin,
  AlertTriangle,
  LogOut,
  Plane,
  ShieldAlert,
  ArrowUpRight,
} from "lucide-react";

type MeLifecycleTab = "timeline" | "modules";

function safeDate(val?: string | null) {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "—" : format(d, "dd MMM yyyy");
}

export default function MeLifecycleHubPage() {
  const [activeTab, setActiveTab] = useState<MeLifecycleTab>("timeline");

  const { data: awards = [] } = useQuery({
    queryKey: ["me-lifecycle-awards"],
    queryFn: async () => {
      try {
        const res = await api.get("/me/lifecycle/awards");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const { data: promotions = [] } = useQuery({
    queryKey: ["me-lifecycle-promotions"],
    queryFn: async () => {
      try {
        const res = await api.get("/me/lifecycle/promotions");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const { data: warnings = [] } = useQuery({
    queryKey: ["me-lifecycle-warnings"],
    queryFn: async () => {
      try {
        const res = await api.get("/me/lifecycle/warnings");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const { data: trips = [] } = useQuery({
    queryKey: ["me-lifecycle-trips"],
    queryFn: async () => {
      try {
        const res = await api.get("/me/lifecycle/trips");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const pendingWarnings = warnings.filter((w: any) => !w.acknowledgedAt).length;

  const modules = [
    {
      title: "Honours & Recognition",
      description: "View commendations, awards, gift items, and digital certificates presented to you.",
      href: "/me/lifecycle/awards",
      icon: <Award className="size-4" />,
      tone: "brand" as HzTone,
      badge: `${awards.length}`,
    },
    {
      title: "Promotion History",
      description: "Timeline of designation advancements, title upgrades, and effective dates.",
      href: "/me/lifecycle/promotions",
      icon: <TrendingUp className="size-4" />,
      tone: "success" as HzTone,
      badge: `${promotions.length}`,
    },
    {
      title: "Transfers & Relocations",
      description: "View past department and branch transfers, or submit a relocation request.",
      href: "/me/lifecycle/transfers",
      icon: <MapPin className="size-4" />,
      tone: "info" as HzTone,
    },
    {
      title: "Business Travel & Trips",
      description: "Request domestic or overseas business travel and log itemized trip expenses.",
      href: "/me/lifecycle/trips",
      icon: <Plane className="size-4" />,
      tone: "brand" as HzTone,
      badge: `${trips.length}`,
    },
    {
      title: "Disciplinary & Warnings",
      description: "Review official advisory notices, submit explanations, and sign acknowledgements.",
      href: "/me/lifecycle/warnings",
      icon: <AlertTriangle className="size-4" />,
      tone: "danger" as HzTone,
      badge: pendingWarnings > 0 ? `${pendingWarnings} Pending` : undefined,
    },
    {
      title: "Confidential Grievances",
      description: "Submit private concerns or whistleblower reports directly to HR Leadership.",
      href: "/me/lifecycle/complaints",
      icon: <ShieldAlert className="size-4" />,
      tone: "warning" as HzTone,
    },
    {
      title: "Resignation & Exit Tracker",
      description: "Submit official resignation notices, track notice periods, and complete clearances.",
      href: "/me/lifecycle/resignation",
      icon: <LogOut className="size-4" />,
      tone: "neutral" as HzTone,
    },
  ];

  return (
    <HzPageShell>
      <HzPageHeader
        title="My Career & Lifecycle"
        description="Track recognition honours, promotions, official travel requests, notices, and career milestones."
        badge={<HzStatusPill label={`${awards.length + promotions.length} Milestones`} tone="brand" />}
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs">
              <Link to="/me/lifecycle/trips">Business Travel</Link>
            </Button>
            <Button asChild size="sm" className="h-9 rounded-lg bg-[#8559CF] hover:bg-[#6B3BBA] text-white text-xs font-semibold">
              <Link to="/me/lifecycle/exit">
                Exit Tracker <ArrowUpRight className="size-3.5 ml-1" />
              </Link>
            </Button>
          </>
        }
      />

      <HzTabBar
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as MeLifecycleTab)}
        tabs={[
          { id: "timeline", label: "Milestones & Activity", count: awards.length + promotions.length + trips.length },
          { id: "modules", label: "All Career Workspaces", count: modules.length },
        ]}
      />

      <HzKpiStrip>
        <HzKpiCard
          label="Awards & Honours"
          value={awards.length}
          delta="Recognized"
          deltaTone="brand"
          subtitle="Certificates & commendations"
          tone="brand"
          icon={<Award className="size-5" />}
          href="/me/lifecycle/awards"
        />
        <HzKpiCard
          label="Promotions"
          value={promotions.length}
          delta="Progression"
          deltaTone="success"
          subtitle="Career advancement milestones"
          tone="success"
          icon={<TrendingUp className="size-5" />}
          href="/me/lifecycle/promotions"
        />
        <HzKpiCard
          label="Business Trips"
          value={trips.length}
          delta="Travel"
          deltaTone="info"
          subtitle="Official trips & expenses"
          tone="info"
          icon={<Plane className="size-5" />}
          href="/me/lifecycle/trips"
        />
        <HzKpiCard
          label="Pending Notices"
          value={pendingWarnings}
          delta={pendingWarnings > 0 ? "Action" : "Clear"}
          deltaTone={pendingWarnings > 0 ? "danger" : "success"}
          subtitle="Awaiting acknowledgement"
          tone="danger"
          icon={<AlertTriangle className="size-5" />}
          href="/me/lifecycle/warnings"
        />
      </HzKpiStrip>

      {activeTab === "timeline" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <HzSectionCard
            title="Awards & Promotions"
            description="Your recorded career achievements"
            actions={
              <Button asChild variant="ghost" size="xs" className="text-xs text-[#6B3BBA] dark:text-[#C3ABEC]">
                <Link to="/me/lifecycle/awards">View Awards</Link>
              </Button>
            }
          >
            {awards.length === 0 && promotions.length === 0 ? (
              <HzEmptyState icon={<Award className="size-5" />} title="No milestones recorded yet" description="Awards and promotions granted during your tenure will appear here." />
            ) : (
              <div className="divide-y divide-border/60">
                {promotions.slice(0, 4).map((p: any) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">{p.newDesignation || p.title || "Promotion"}</p>
                      <p className="text-[11px] text-muted-foreground">{safeDate(p.effectiveDate || p.createdAt)}</p>
                    </div>
                    <HzStatusPill label="Promotion" tone="success" />
                  </div>
                ))}
                {awards.slice(0, 4).map((a: any) => (
                  <div key={a.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">{a.title || a.awardType?.name || "Award"}</p>
                      <p className="text-[11px] text-muted-foreground">{safeDate(a.awardDate || a.createdAt)}</p>
                    </div>
                    <HzStatusPill label="Award" tone="brand" />
                  </div>
                ))}
              </div>
            )}
          </HzSectionCard>

          <HzSectionCard
            title="Recent Business Trips & Notices"
            description="Travel authorizations and advisory records"
            actions={
              <Button asChild variant="ghost" size="xs" className="text-xs text-[#6B3BBA] dark:text-[#C3ABEC]">
                <Link to="/me/lifecycle/trips">Manage Trips</Link>
              </Button>
            }
          >
            {trips.length === 0 && warnings.length === 0 ? (
              <HzEmptyState icon={<Plane className="size-5" />} title="No trips or notices" description="Business travel itineraries and HR advisories will show here." />
            ) : (
              <div className="divide-y divide-border/60">
                {trips.slice(0, 4).map((t: any) => (
                  <div key={t.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">{t.destination || t.purpose || "Business Trip"}</p>
                      <p className="text-[11px] text-muted-foreground">{safeDate(t.startDate)} – {safeDate(t.endDate)}</p>
                    </div>
                    <HzStatusPill label={String(t.status || "planned")} tone="info" />
                  </div>
                ))}
                {warnings.slice(0, 3).map((w: any) => (
                  <div key={w.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">{w.subject || w.title || "HR Notice"}</p>
                      <p className="text-[11px] text-muted-foreground">{safeDate(w.warningDate || w.createdAt)}</p>
                    </div>
                    <HzStatusPill label={w.acknowledgedAt ? "Acknowledged" : "Pending"} tone={w.acknowledgedAt ? "success" : "danger"} />
                  </div>
                ))}
              </div>
            )}
          </HzSectionCard>
        </div>
      )}

      {activeTab === "modules" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {modules.map((m) => (
            <HzQuickModuleCard key={m.href} {...m} />
          ))}
        </div>
      )}
    </HzPageShell>
  );
}
