'use client';

import { useState, useMemo } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  Briefcase,
  Users,
  Calendar,
  CheckSquare,
  Globe,
  MapPin,
  Search,
  ArrowUpRight,
} from "lucide-react";

type MeRecruitTab = "jobs" | "interviews" | "modules";

function safeDate(val?: string | null) {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "—" : format(d, "dd MMM yyyy");
}

export default function MeRecruitmentOverviewPage() {
  const [activeTab, setActiveTab] = useState<MeRecruitTab>("jobs");
  const [search, setSearch] = useState("");

  const { data: jobs = [], isLoading: loadingJobs } = useQuery({
    queryKey: ["me-recruitment-jobs-overview"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/me/recruitment/job-postings");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const { data: interviews = [] } = useQuery({
    queryKey: ["me-recruitment-interviews-overview"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/me/recruitment/interviews");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const uniqueLocations = useMemo(() => {
    const locs = new Set<string>();
    for (const j of jobs) {
      const loc = j.location?.name || j.location || j.branch?.name;
      if (loc) locs.add(String(loc));
    }
    return locs.size;
  }, [jobs]);

  const totalOpenings = jobs.reduce((sum: number, j: any) => sum + Number(j.openings || 1), 0);

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return jobs;
    return jobs.filter((j: any) =>
      `${j.title || ""} ${j.department?.name || ""} ${j.location || ""}`.toLowerCase().includes(q)
    );
  }, [jobs, search]);

  const modules = [
    {
      title: "Internal Job Postings",
      description: "Explore internal career opportunities and refer qualified friends or colleagues.",
      href: "/me/recruitment/job-postings",
      icon: <Briefcase className="size-4" />,
      tone: "brand" as HzTone,
      badge: `${jobs.length} Open`,
    },
    {
      title: "My Interview Panels",
      description: "Manage assigned interview rounds, inspect candidate resumes, and submit scorecards.",
      href: "/me/recruitment/interviews",
      icon: <Calendar className="size-4" />,
      tone: "success" as HzTone,
      badge: `${interviews.length}`,
    },
    {
      title: "Candidate Onboarding",
      description: "Track new joiner progress and welcome your team's upcoming hires.",
      href: "/me/recruitment/onboarding",
      icon: <Users className="size-4" />,
      tone: "info" as HzTone,
    },
    {
      title: "Candidate Assessments",
      description: "Review technical assignments, score sheets, and candidate evaluations.",
      href: "/me/recruitment/assessments",
      icon: <CheckSquare className="size-4" />,
      tone: "warning" as HzTone,
    },
    {
      title: "Public Career Site",
      description: "Preview published company career listings and share open roles.",
      href: "/me/recruitment/career",
      icon: <Globe className="size-4" />,
      tone: "brand" as HzTone,
    },
  ];

  return (
    <HzPageShell>
      <HzPageHeader
        title="Careers & Talent Portal"
        description="Explore open internal positions, refer candidates, and manage your assigned interview panels."
        badge={<HzStatusPill label={`${jobs.length} Open Roles`} tone="brand" />}
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs">
              <Link to="/me/recruitment/interviews">My Interviews</Link>
            </Button>
            <Button asChild size="sm" className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold">
              <Link to="/me/recruitment/job-postings">
                Browse Open Roles <ArrowUpRight className="size-3.5 ml-1" />
              </Link>
            </Button>
          </>
        }
      />

      <HzTabBar
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as MeRecruitTab)}
        tabs={[
          { id: "jobs", label: "Open Roles", count: jobs.length },
          { id: "interviews", label: "My Interviews", count: interviews.length },
          { id: "modules", label: "All Career Tools", count: modules.length },
        ]}
      />

      <HzKpiStrip>
        <HzKpiCard
          label="Open Requisitions"
          value={jobs.length}
          delta="Live"
          deltaTone="brand"
          subtitle="Active internal job postings"
          tone="brand"
          icon={<Briefcase className="size-5" />}
          href="/me/recruitment/job-postings"
          isLoading={loadingJobs}
        />
        <HzKpiCard
          label="Total Vacancies"
          value={totalOpenings}
          delta="Hiring"
          deltaTone="success"
          subtitle="Positions open across teams"
          tone="success"
          icon={<Users className="size-5" />}
          isLoading={loadingJobs}
        />
        <HzKpiCard
          label="Assigned Interviews"
          value={interviews.length}
          delta={interviews.length > 0 ? "Upcoming" : "None"}
          deltaTone={interviews.length > 0 ? "warning" : "neutral"}
          subtitle="Panel rounds assigned to you"
          tone="warning"
          icon={<Calendar className="size-5" />}
          href="/me/recruitment/interviews"
        />
        <HzKpiCard
          label="Hiring Locations"
          value={uniqueLocations}
          delta="Offices / Remote"
          deltaTone="info"
          subtitle="Active recruiting hubs"
          tone="info"
          icon={<MapPin className="size-5" />}
        />
      </HzKpiStrip>

      {activeTab === "jobs" && (
        <HzSectionCard
          title="Open Internal & Referral Opportunities"
          description="Live open job postings across your organization"
          actions={
            <div className="relative">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search roles..."
                className="h-8 w-44 pl-8 text-xs rounded-lg"
              />
            </div>
          }
        >
          {filteredJobs.length === 0 ? (
            <HzEmptyState
              icon={<Briefcase className="size-5" />}
              title="No open roles right now"
              description="Published internal job openings and referral listings will appear here."
            />
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-xl">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Position</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Department</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">Openings</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredJobs.slice(0, 15).map((j: any) => (
                    <tr key={j.id} className="hover:bg-muted/40 transition-colors">
                      <td className="p-3 font-semibold text-foreground">{j.title}</td>
                      <td className="p-3 text-muted-foreground">{j.department?.name || j.location || "—"}</td>
                      <td className="p-3 text-center font-semibold text-foreground">{j.openings ?? 1}</td>
                      <td className="p-3">
                        <HzStatusPill label={String(j.status || "open")} tone="success" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </HzSectionCard>
      )}

      {activeTab === "interviews" && (
        <HzSectionCard
          title="My Assigned Interviews"
          description="Candidate panels where you are listed as an interviewer"
          actions={
            <Button asChild size="xs" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
              <Link to="/me/recruitment/interviews">Open Interviews</Link>
            </Button>
          }
        >
          {interviews.length === 0 ? (
            <HzEmptyState
              icon={<Calendar className="size-5" />}
              title="No interviews assigned"
              description="Upcoming candidate interview panels assigned to you will show here."
            />
          ) : (
            <div className="divide-y divide-border/60">
              {interviews.map((iv: any) => (
                <div key={iv.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">
                      {iv.candidate?.firstName ? `${iv.candidate.firstName} ${iv.candidate.lastName || ""}` : iv.candidateName || "Candidate"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">{safeDate(iv.scheduledAt || iv.date)}</p>
                  </div>
                  <HzStatusPill label={String(iv.status || "scheduled")} tone="brand" />
                </div>
              ))}
            </div>
          )}
        </HzSectionCard>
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
