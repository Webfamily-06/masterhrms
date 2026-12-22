"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { GraduationCap, BookOpen, Calendar, Award, Compass } from "lucide-react";
import { useMeHubTab, MeHubTabBar, MeTabLoader, type MeHubTabItem } from "../_shared/use-me-hub-tab";

const TRAINING_TABS = ["my-courses", "learning-plans", "catalog", "sessions", "certifications"] as const;
type TrainingTab = (typeof TRAINING_TABS)[number];

const TAB_ALIASES: Record<string, TrainingTab> = {
  trainings: "my-courses",
  courses: "my-courses",
  "my-trainings": "my-courses",
  programs: "catalog",
  lms: "learning-plans",
  plans: "learning-plans",
};

const MyCoursesTab = dynamic(() => import("./trainings/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading My Courses..." />,
});
const LearningPlansTab = dynamic(() => import("./_tabs/learning-plans-tab"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Learning Plans, SCORM & Quizzes..." />,
});
const CatalogTab = dynamic(() => import("./programs/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Training Catalog..." />,
});
const SessionsTab = dynamic(() => import("./sessions/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Training Sessions..." />,
});
const CertificationsTab = dynamic(() => import("./certifications/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading My Certifications..." />,
});

const TAB_ITEMS: ReadonlyArray<MeHubTabItem<TrainingTab>> = [
  { id: "my-courses", label: "My Courses", icon: GraduationCap },
  { id: "learning-plans", label: "Learning Plans & LMS", icon: Compass },
  { id: "catalog", label: "Program Catalog", icon: BookOpen },
  { id: "sessions", label: "Live Sessions", icon: Calendar },
  { id: "certifications", label: "Certifications", icon: Award },
];

function MeTrainingHubContent() {
  const [activeTab, setActiveTab] = useMeHubTab(TRAINING_TABS, "my-courses", TAB_ALIASES);

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <MeHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={(t) => setActiveTab(t)} />

      {activeTab === "my-courses" && <MyCoursesTab />}
      {activeTab === "learning-plans" && <LearningPlansTab />}
      {activeTab === "catalog" && <CatalogTab />}
      {activeTab === "sessions" && <SessionsTab />}
      {activeTab === "certifications" && <CertificationsTab />}
    </div>
  );
}

export default function MeTrainingHubPage() {
  return (
    <Suspense fallback={<MeTabLoader label="Loading My Learning & Training Hub..." />}>
      <MeTrainingHubContent />
    </Suspense>
  );
}
