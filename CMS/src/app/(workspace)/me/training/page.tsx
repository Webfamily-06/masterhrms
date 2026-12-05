'use client';

import { useState } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { Button } from "@/components/ui/button";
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
  GraduationCap,
  Calendar,
  Layers,
  Clock,
  CheckCircle2,
  Award,
  ArrowUpRight,
} from "lucide-react";

type MeTrainingTab = "courses" | "modules";

function courseTone(status?: string): HzTone {
  const s = String(status || "").toLowerCase();
  if (s === "completed" || s === "passed") return "success";
  if (s === "in_progress" || s === "ongoing" || s === "enrolled") return "brand";
  return "warning";
}

export default function MeTrainingOverviewPage() {
  const [activeTab, setActiveTab] = useState<MeTrainingTab>("courses");

  const { data: trainings = [], isLoading } = useQuery({
    queryKey: ["me-trainings-overview"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/api/v1/me/training/trainings");
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
  });

  const completed = trainings.filter((t: any) =>
    ["completed", "passed"].includes(String(t.status || "").toLowerCase())
  ).length;
  const inProgress = Math.max(0, trainings.length - completed);
  const totalHours = trainings.reduce((sum: number, t: any) => sum + Number(t.hours ?? t.durationHours ?? 0), 0);

  const modules = [
    {
      title: "My Enrolled Trainings",
      description: "Track your active courses, self-paced modules, progress scores, and earned certificates.",
      href: "/me/training/trainings",
      icon: <GraduationCap className="size-4" />,
      tone: "brand" as HzTone,
      badge: `${trainings.length}`,
    },
    {
      title: "Training Sessions",
      description: "View scheduled instructor-led classrooms, live webinars, and mark session attendance.",
      href: "/me/training/sessions",
      icon: <Calendar className="size-4" />,
      tone: "success" as HzTone,
    },
    {
      title: "Training Programs",
      description: "Explore mandatory corporate curricula, onboarding tracks, and leadership paths.",
      href: "/me/training/programs",
      icon: <Layers className="size-4" />,
      tone: "info" as HzTone,
    },
    {
      title: "My Certifications",
      description: "Manage external credentials, renewal reminders, and verified learning certificates.",
      href: "/me/training/certifications",
      icon: <Award className="size-4" />,
      tone: "warning" as HzTone,
    },
  ];

  return (
    <HzPageShell>
      <HzPageHeader
        title="Learning & Professional Development"
        description="Upskill with assigned corporate training programs, live sessions, and verified certifications."
        badge={<HzStatusPill label={`${completed}/${trainings.length} Completed`} tone="brand" />}
        actions={
          <Button asChild size="sm" className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold">
            <Link to="/me/training/trainings">
              Open My Courses <ArrowUpRight className="size-3.5 ml-1" />
            </Link>
          </Button>
        }
      />

      <HzTabBar
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as MeTrainingTab)}
        tabs={[
          { id: "courses", label: "My Courses", count: trainings.length },
          { id: "modules", label: "All Learning Tools", count: modules.length },
        ]}
      />

      <HzKpiStrip>
        <HzKpiCard
          label="Enrolled Trainings"
          value={trainings.length}
          delta="Assigned"
          deltaTone="brand"
          subtitle="Total assigned courses"
          tone="brand"
          icon={<GraduationCap className="size-5" />}
          href="/me/training/trainings"
          isLoading={isLoading}
        />
        <HzKpiCard
          label="In Progress"
          value={inProgress}
          delta="Active"
          deltaTone="warning"
          subtitle="Currently underway"
          tone="warning"
          icon={<Clock className="size-5" />}
          isLoading={isLoading}
        />
        <HzKpiCard
          label="Completed"
          value={completed}
          delta="Certified"
          deltaTone="success"
          subtitle="Finished courses"
          tone="success"
          icon={<CheckCircle2 className="size-5" />}
          href="/me/training/certifications"
          isLoading={isLoading}
        />
        <HzKpiCard
          label="Logged Learning Hours"
          value={`${totalHours}h`}
          delta="Credits"
          deltaTone="info"
          subtitle="Recorded training duration"
          tone="info"
          icon={<Award className="size-5" />}
          isLoading={isLoading}
        />
      </HzKpiStrip>

      {activeTab === "courses" && (
        <HzSectionCard
          title="My Learning Progress"
          description="Your enrolled corporate trainings and completion status"
          actions={
            <Button asChild variant="outline" size="xs" className="text-xs">
              <Link to="/me/training/sessions">View Sessions</Link>
            </Button>
          }
        >
          {trainings.length === 0 ? (
            <HzEmptyState
              icon={<GraduationCap className="size-5" />}
              title="No active courses assigned"
              description="Explore corporate training programs or check upcoming live sessions."
              action={
                <Button asChild size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
                  <Link to="/me/training/programs">Browse Programs</Link>
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {trainings.map((t: any) => {
                const title = t.program?.name || t.trainingProgram?.name || t.title || "Training Course";
                const pct = Number(t.progress ?? (String(t.status).toLowerCase() === "completed" ? 100 : 0));
                return (
                  <div key={t.id} className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-semibold text-foreground truncate">{title}</h4>
                      <HzStatusPill label={String(t.status || "enrolled")} tone={courseTone(t.status)} />
                    </div>
                    <HzProgressBar
                      label="Course Progress"
                      valueLabel={`${pct}%`}
                      percentage={pct}
                      color={pct >= 100 ? HZ_COLORS.emerald : HZ_COLORS.brand}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </HzSectionCard>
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
