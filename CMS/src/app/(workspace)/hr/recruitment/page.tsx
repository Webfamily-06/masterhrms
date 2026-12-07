'use client';

import { useState, useMemo } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  HZ_COLORS,
  HzEmptyState,
  HzKpiCard,
  HzKpiStrip,
  HzPageHeader,
  HzPageShell,
  HzProgressBar,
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
  Gift,
  UserCheck,
  CheckSquare,
  ClipboardList,
  Globe,
  SlidersHorizontal,
  Search,
  Plus,
  ArrowUpRight,
} from "lucide-react";

type RecruitTab = "overview" | "jobs" | "candidates" | "interviews_offers" | "modules";

function stageTone(status?: string): HzTone {
  const s = String(status || "").toLowerCase();
  if (s.includes("open") || s.includes("publish") || s.includes("accept") || s.includes("hired")) return "success";
  if (s.includes("interview") || s.includes("screen") || s.includes("offer") || s.includes("sent")) return "brand";
  if (s.includes("pending") || s.includes("draft") || s.includes("hold")) return "warning";
  if (s.includes("reject") || s.includes("close") || s.includes("declin")) return "danger";
  return "info";
}

function safeDate(val?: string | null) {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "—" : format(d, "dd MMM yyyy");
}

export default function HrRecruitmentOverviewPage() {
  const [activeTab, setActiveTab] = useState<RecruitTab>("overview");
  const [search, setSearch] = useState("");

  const { data: jobs = [], isLoading: loadingJobs } = useQuery({
    queryKey: ["hr-recruitment-jobs-overview"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/hr/recruitment/job-postings");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const { data: candidates = [] } = useQuery({
    queryKey: ["hr-recruitment-hub-candidates"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/hr/recruitment/candidates");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const { data: interviews = [] } = useQuery({
    queryKey: ["hr-recruitment-hub-interviews"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/hr/recruitment/interviews");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const { data: offers = [] } = useQuery({
    queryKey: ["hr-recruitment-hub-offers"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/hr/recruitment/offers");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const openJobsCount = jobs.filter((j: any) =>
    ["open", "published", "active"].includes(String(j.status || "open").toLowerCase())
  ).length;
  const acceptedOffers = offers.filter((o: any) =>
    ["accepted", "signed", "hired"].includes(String(o.status || "").toLowerCase())
  ).length;
  const offerAcceptRate = offers.length > 0 ? Math.round((acceptedOffers / offers.length) * 100) : 0;

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return jobs;
    return jobs.filter((j: any) =>
      `${j.title || ""} ${j.department?.name || ""} ${j.status || ""}`.toLowerCase().includes(q)
    );
  }, [jobs, search]);

  const filteredCandidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter((c: any) =>
      `${c.firstName || ""} ${c.lastName || ""} ${c.name || ""} ${c.email || ""} ${c.stage || c.status || ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [candidates, search]);

  const funnelTotal = Math.max(1, candidates.length);
  const stageBreakdown = useMemo(() => {
    const counts = { applied: 0, interview: 0, offer: 0, hired: 0 };
    for (const c of candidates) {
      const s = String(c.stage || c.status || "applied").toLowerCase();
      if (s.includes("hire")) counts.hired++;
      else if (s.includes("offer")) counts.offer++;
      else if (s.includes("interview") || s.includes("assess")) counts.interview++;
      else counts.applied++;
    }
    return counts;
  }, [candidates]);

  const modules = [
    {
      title: "Job Postings",
      description: "Create and publish job requisitions, track vacancy lifecycles and hiring budgets.",
      href: "/hr/recruitment/job-postings",
      icon: <Briefcase className="size-4" />,
      tone: "brand" as HzTone,
      badge: `${openJobsCount} Open`,
    },
    {
      title: "Candidate Pipeline",
      description: "Manage applicants, resumes, candidate stages, and one-click hire conversion.",
      href: "/hr/recruitment/candidates",
      icon: <Users className="size-4" />,
      tone: "success" as HzTone,
      badge: `${candidates.length} Total`,
    },
    {
      title: "Interviews",
      description: "Schedule panels, record scorecard ratings, and collect structured interviewer feedback.",
      href: "/hr/recruitment/interviews",
      icon: <Calendar className="size-4" />,
      tone: "info" as HzTone,
      badge: `${interviews.length}`,
    },
    {
      title: "Job Offers",
      description: "Generate compensation letters, track e-signatures, and manage acceptances.",
      href: "/hr/recruitment/offers",
      icon: <Gift className="size-4" />,
      tone: "warning" as HzTone,
      badge: `${offers.length}`,
    },
    {
      title: "Pre-boarding & Onboarding",
      description: "Automate KYC/BGV verification, paperwork, IT provisioning, and day-1 check-ins.",
      href: "/hr/recruitment/onboarding",
      icon: <UserCheck className="size-4" />,
      tone: "success" as HzTone,
    },
    {
      title: "Candidate Assessments",
      description: "Administer skill assessments, technical tests, and automated scoring rubrics.",
      href: "/hr/recruitment/assessments",
      icon: <CheckSquare className="size-4" />,
      tone: "danger" as HzTone,
    },
    {
      title: "Onboarding Checklists",
      description: "Define departmental onboarding checklists and assign accountable owners.",
      href: "/hr/recruitment/onboarding-checklists",
      icon: <ClipboardList className="size-4" />,
      tone: "brand" as HzTone,
    },
    {
      title: "Public Career Site",
      description: "Customize your public career portal branding, benefits, and live open listings.",
      href: "/hr/recruitment/career-site",
      icon: <Globe className="size-4" />,
      tone: "info" as HzTone,
    },
    {
      title: "Offer Templates",
      description: "Design reusable digital offer letter templates with dynamic compensation merge variables.",
      href: "/hr/recruitment/offer-templates",
      icon: <Gift className="size-4" />,
      tone: "brand" as HzTone,
    },
    {
      title: "Job Categories & Types",
      description: "Configure recruitment job categories, employment types, and office hiring locations.",
      href: "/hr/recruitment/job-categories",
      icon: <SlidersHorizontal className="size-4" />,
      tone: "neutral" as HzTone,
    },
    {
      title: "Job Locations & Sources",
      description: "Maintain hiring office locations and inbound candidate tracking sources.",
      href: "/hr/recruitment/job-locations",
      icon: <Globe className="size-4" />,
      tone: "neutral" as HzTone,
    },
    {
      title: "Interview Types & Rounds",
      description: "Standardize structured interview stages, scorecards, and evaluation panels.",
      href: "/hr/recruitment/interview-rounds",
      icon: <Calendar className="size-4" />,
      tone: "neutral" as HzTone,
    },
    {
      title: "Career Page SEO",
      description: "Configure OpenGraph metadata, keywords, and social preview banners for public job listings.",
      href: "/hr/organization/career-page-seo",
      icon: <Globe className="size-4" />,
      tone: "info" as HzTone,
    },
  ];

  return (
    <HzPageShell>
      <HzPageHeader
        title="Recruitment & Hiring"
        description="End-to-end talent acquisition pipeline from open requisitions and candidate screening to interviews and offers."
        badge={<HzStatusPill label={`${openJobsCount} Open Roles`} tone="brand" />}
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs">
              <Link to="/hr/recruitment/candidates">View Candidates</Link>
            </Button>
            <Button
              asChild
              size="sm"
              className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
            >
              <Link to="/hr/recruitment/job-postings">
                <Plus className="size-3.5 mr-1.5" /> Create Job
              </Link>
            </Button>
          </>
        }
      />

      <HzTabBar
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as RecruitTab)}
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "jobs", label: "Jobs", count: jobs.length },
          { id: "candidates", label: "Candidates", count: candidates.length },
          { id: "interviews_offers", label: "Interviews & Offers", count: interviews.length + offers.length },
          { id: "modules", label: "All Workspaces", count: modules.length },
        ]}
      />

      <HzKpiStrip>
        <HzKpiCard
          label="Open Requisitions"
          value={openJobsCount}
          delta={`${jobs.length} Total`}
          deltaTone="brand"
          subtitle="Active published vacancies"
          tone="brand"
          icon={<Briefcase className="size-5" />}
          href="/hr/recruitment/job-postings"
          isLoading={loadingJobs}
        />
        <HzKpiCard
          label="Candidates in Pipeline"
          value={candidates.length}
          delta={`${stageBreakdown.interview} Interviewing`}
          deltaTone="info"
          subtitle="Across all hiring stages"
          tone="info"
          icon={<Users className="size-5" />}
          href="/hr/recruitment/candidates"
        />
        <HzKpiCard
          label="Scheduled Interviews"
          value={interviews.length}
          delta="Active Panels"
          deltaTone="warning"
          subtitle="Recorded interview rounds"
          tone="warning"
          icon={<Calendar className="size-5" />}
          href="/hr/recruitment/interviews"
        />
        <HzKpiCard
          label="Offers & Acceptance"
          value={offers.length}
          delta={offers.length > 0 ? `${offerAcceptRate}% Accepted` : "No offers"}
          deltaTone={offerAcceptRate >= 60 ? "success" : "neutral"}
          subtitle={`${acceptedOffers} accepted offer(s)`}
          tone="success"
          icon={<Gift className="size-5" />}
          href="/hr/recruitment/offers"
        />
      </HzKpiStrip>

      {activeTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <HzSectionCard
            className="lg:col-span-5"
            title="Live Hiring Funnel"
            description={`${candidates.length} total candidates across stages`}
          >
            <div className="space-y-4">
              <HzProgressBar
                label="Applied / Screening"
                valueLabel={`${stageBreakdown.applied}`}
                percentage={(stageBreakdown.applied / funnelTotal) * 100}
                color={HZ_COLORS.brand}
              />
              <HzProgressBar
                label="Interview & Assessment"
                valueLabel={`${stageBreakdown.interview}`}
                percentage={(stageBreakdown.interview / funnelTotal) * 100}
                color={HZ_COLORS.cyan}
              />
              <HzProgressBar
                label="Offer Stage"
                valueLabel={`${stageBreakdown.offer}`}
                percentage={(stageBreakdown.offer / funnelTotal) * 100}
                color={HZ_COLORS.amber}
              />
              <HzProgressBar
                label="Hired"
                valueLabel={`${stageBreakdown.hired}`}
                percentage={(stageBreakdown.hired / funnelTotal) * 100}
                color={HZ_COLORS.emerald}
              />
            </div>
            <div className="mt-6 pt-4 border-t border-border/60 grid grid-cols-2 gap-2">
              <Button asChild size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
                <Link to="/hr/recruitment/candidates">Manage Pipeline</Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="text-xs">
                <Link to="/hr/recruitment/offers">Issue Offer</Link>
              </Button>
            </div>
          </HzSectionCard>

          <HzSectionCard
            className="lg:col-span-7"
            title="Recent Job Postings"
            description="Active requisitions and target headcount"
            actions={
              <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                <Link to="/hr/recruitment/job-postings">
                  View all <ArrowUpRight className="size-3.5 ml-1" />
                </Link>
              </Button>
            }
          >
            {jobs.length === 0 ? (
              <HzEmptyState
                icon={<Briefcase className="size-5" />}
                title="No open job postings"
                description="Create your first job requisition to publish on your career site and receive candidates."
                action={
                  <Button asChild size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
                    <Link to="/hr/recruitment/job-postings">Create Job Posting</Link>
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-border/60">
                {jobs.slice(0, 6).map((j: any) => (
                  <div key={j.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">{j.title}</p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {j.department?.name || j.location || "General"} · {j.openings ?? 1} opening(s)
                      </p>
                    </div>
                    <HzStatusPill label={String(j.status || "open")} tone={stageTone(j.status)} />
                  </div>
                ))}
              </div>
            )}
          </HzSectionCard>
        </div>
      )}

      {activeTab === "jobs" && (
        <HzSectionCard
          title="Job Requisitions"
          description="All job postings and vacancy statuses"
          actions={
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search jobs..."
                  className="h-8 w-44 pl-8 text-xs rounded-lg"
                />
              </div>
              <Button asChild size="xs" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
                <Link to="/hr/recruitment/job-postings">Manage Jobs</Link>
              </Button>
            </div>
          }
        >
          {filteredJobs.length === 0 ? (
            <HzEmptyState
              icon={<Briefcase className="size-5" />}
              title="No matching job postings"
              description="Try clearing your search or create a new job requisition."
            />
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-xl">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Role Title</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Department</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">Openings</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredJobs.slice(0, 15).map((j: any) => (
                    <tr key={j.id} className="hover:bg-muted/40 transition-colors">
                      <td className="p-3 font-semibold text-foreground">{j.title}</td>
                      <td className="p-3 text-muted-foreground">{j.department?.name || "—"}</td>
                      <td className="p-3 text-center font-semibold text-foreground">{j.openings ?? 1}</td>
                      <td className="p-3">
                        <HzStatusPill label={String(j.status || "open")} tone={stageTone(j.status)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </HzSectionCard>
      )}

      {activeTab === "candidates" && (
        <HzSectionCard
          title="Candidates Directory"
          description="Live applicants across screening, interview, and offer stages"
          actions={
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search candidates..."
                  className="h-8 w-44 pl-8 text-xs rounded-lg"
                />
              </div>
              <Button asChild size="xs" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
                <Link to="/hr/recruitment/candidates">Full Pipeline</Link>
              </Button>
            </div>
          }
        >
          {filteredCandidates.length === 0 ? (
            <HzEmptyState
              icon={<Users className="size-5" />}
              title="No candidates yet"
              description="Add candidates or publish open positions to begin tracking applicants."
            />
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-xl">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Candidate</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Applied Role</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Applied On</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Stage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredCandidates.slice(0, 15).map((c: any) => {
                    const name = c.name || `${c.firstName || ""} ${c.lastName || ""}`.trim() || c.email || "Candidate";
                    return (
                      <tr key={c.id} className="hover:bg-muted/40 transition-colors">
                        <td className="p-3">
                          <div className="font-semibold text-foreground">{name}</div>
                          {c.email && <div className="text-[11px] text-muted-foreground">{c.email}</div>}
                        </td>
                        <td className="p-3 text-muted-foreground">{c.jobPosting?.title || c.jobTitle || "—"}</td>
                        <td className="p-3 text-muted-foreground">{safeDate(c.createdAt)}</td>
                        <td className="p-3">
                          <HzStatusPill label={String(c.stage || c.status || "applied")} tone={stageTone(c.stage || c.status)} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </HzSectionCard>
      )}

      {activeTab === "interviews_offers" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <HzSectionCard
            title="Scheduled Interviews"
            badge={<HzStatusPill label={`${interviews.length}`} tone="info" showDot={false} />}
            actions={
              <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                <Link to="/hr/recruitment/interviews">Manage</Link>
              </Button>
            }
          >
            {interviews.length === 0 ? (
              <HzEmptyState
                icon={<Calendar className="size-5" />}
                title="No scheduled interviews"
                description="Schedule candidate panels from the Interviews workspace."
              />
            ) : (
              <div className="divide-y divide-border/60">
                {interviews.slice(0, 6).map((iv: any) => (
                  <div key={iv.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">
                        {iv.candidate?.firstName ? `${iv.candidate.firstName} ${iv.candidate.lastName || ""}` : iv.candidateName || "Candidate Interview"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">{safeDate(iv.scheduledAt || iv.date)}</p>
                    </div>
                    <HzStatusPill label={String(iv.status || "scheduled")} tone={stageTone(iv.status)} />
                  </div>
                ))}
              </div>
            )}
          </HzSectionCard>

          <HzSectionCard
            title="Job Offers"
            badge={<HzStatusPill label={`${offers.length}`} tone="brand" showDot={false} />}
            actions={
              <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                <Link to="/hr/recruitment/offers">Manage</Link>
              </Button>
            }
          >
            {offers.length === 0 ? (
              <HzEmptyState
                icon={<Gift className="size-5" />}
                title="No offers issued"
                description="Generate and send offer letters from the Offers workspace."
              />
            ) : (
              <div className="divide-y divide-border/60">
                {offers.slice(0, 6).map((of: any) => (
                  <div key={of.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">
                        {of.candidate?.firstName ? `${of.candidate.firstName} ${of.candidate.lastName || ""}` : of.candidateName || "Offer Letter"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">{of.jobPosting?.title || of.designation || "—"}</p>
                    </div>
                    <HzStatusPill label={String(of.status || "sent")} tone={stageTone(of.status)} />
                  </div>
                ))}
              </div>
            )}
          </HzSectionCard>
        </div>
      )}

      {activeTab === "modules" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {modules.map((m) => (
            <HzQuickModuleCard key={m.href} {...m} />
          ))}
        </div>
      )}
    </HzPageShell>
  );
}
