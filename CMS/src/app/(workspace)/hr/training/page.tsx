"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { Layers, GraduationCap, Calendar, Award, Sliders, BookOpen } from "lucide-react";
import {
  HrHubTabBar,
  HrHubTabLoader,
  HrSubTabBar,
  useHrHubTab,
  type HrHubTabItem,
} from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";

const TRAINING_TABS = [
  "programs",
  "lms-builder",
  "enrollments",
  "sessions",
  "certifications",
  "types",
] as const;

type TrainingTab = (typeof TRAINING_TABS)[number];

const TAB_ALIASES: Record<string, TrainingTab> = {
  trainings: "enrollments",
  "employee-trainings": "enrollments",
  overview: "enrollments",
  dashboard: "enrollments",
  lms: "lms-builder",
  "learning-plans": "lms-builder",
};

const ProgramsTab = dynamic(() => import("./programs/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Training Programs..." />,
});
const LmsBuilderTab = dynamic(() => import("./_tabs/lms-builder-tab"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading LMS Course Builder & Plans..." />,
});
const EnrollmentsTab = dynamic(() => import("./employee-trainings/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Training Enrollments..." />,
});
const TrainingDashboardTab = dynamic(
  () => import("./employee-trainings/dashboard/page"),
  {
    ssr: false,
    loading: () => <HrHubTabLoader label="Loading Training Dashboard..." />,
  }
);
const SessionsTab = dynamic(() => import("./sessions/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Training Sessions..." />,
});
const CertificationsTab = dynamic(() => import("./certifications/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Certifications..." />,
});
const TypesTab = dynamic(() => import("./types/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Training Types..." />,
});

const TAB_ITEMS: ReadonlyArray<HrHubTabItem<TrainingTab>> = [
  { id: "programs", label: "Programs", icon: Layers },
  { id: "lms-builder", label: "LMS Builder & Plans", icon: BookOpen },
  { id: "enrollments", label: "Enrollments", icon: GraduationCap },
  { id: "sessions", label: "Sessions", icon: Calendar },
  { id: "certifications", label: "Certifications", icon: Award },
  { id: "types", label: "Types", icon: Sliders },
];

const ENROLLMENT_SUB_TABS = [
  { id: "list", label: "Enrollments" },
  { id: "dashboard", label: "Training Dashboard" },
] as const;

function HrTrainingHubContent() {
  const searchParams = useSearchParams();
  const rawTab = (searchParams?.get("tab") || "").toLowerCase().trim();
  const [activeTab, setActiveTab] = useHrHubTab(TRAINING_TABS, "programs", TAB_ALIASES);
  const [enrollmentSub, setEnrollmentSub] = useState<"list" | "dashboard">(() =>
    rawTab === "dashboard" ? "dashboard" : "list"
  );

  useEffect(() => {
    if (rawTab === "dashboard") {
      setEnrollmentSub("dashboard");
    } else if (rawTab === "trainings" || rawTab === "employee-trainings") {
      setEnrollmentSub("list");
    }
  }, [rawTab]);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Training & Development"
        description="Manage corporate learning programs, employee enrollments, live training sessions, certifications, and categories."
      />
      <HrHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={setActiveTab} />

      <div>
        {activeTab === "programs" && <ProgramsTab />}
        {activeTab === "lms-builder" && <LmsBuilderTab />}
        {activeTab === "enrollments" && (
          <div className="space-y-4">
            <HrSubTabBar
              items={ENROLLMENT_SUB_TABS}
              active={enrollmentSub}
              onChange={setEnrollmentSub}
            />
            {enrollmentSub === "list" && <EnrollmentsTab />}
            {enrollmentSub === "dashboard" && <TrainingDashboardTab />}
          </div>
        )}
        {activeTab === "sessions" && <SessionsTab />}
        {activeTab === "certifications" && <CertificationsTab />}
        {activeTab === "types" && <TypesTab />}
      </div>
    </div>
  );
}

export default function HrTrainingHubPage() {
  return (
    <Suspense fallback={<HrHubTabLoader label="Loading Training Hub..." />}>
      <HrTrainingHubContent />
    </Suspense>
  );
}
