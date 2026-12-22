"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { IdCard, UserCog, ShieldCheck } from "lucide-react";
import { useMeHubTab, MeHubTabBar, MeSubTabBar, MeTabLoader, type MeHubTabItem } from "../_shared/use-me-hub-tab";

const PROFILE_TABS = ["overview", "personal", "security"] as const;
type ProfileTab = (typeof PROFILE_TABS)[number];

const TAB_ALIASES: Record<string, ProfileTab> = {
  profile: "overview",
  account: "overview",
  "change-requests": "personal",
  statutory: "personal",
  "2fa": "security",
  password: "security",
  settings: "security",
  preferences: "security",
  permissions: "security",
};

const OverviewTab = dynamic(
  () => import("@/components/profile/my-profile-view").then((m) => ({ default: m.MyProfileView })),
  { ssr: false, loading: () => <MeTabLoader label="Loading My Profile Overview..." /> }
);
const PersonalTab = dynamic(() => import("./_tabs/personal-tab"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Personal Information..." />,
});
const ChangeRequestsTab = dynamic(() => import("./change-requests/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Profile Change Requests..." />,
});
const SecurityTab = dynamic(() => import("./_tabs/security-tab"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Security & 2FA..." />,
});
const PreferencesTab = dynamic(() => import("../settings/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Preferences..." />,
});
const PermissionsTab = dynamic(() => import("../permissions/page"), {
  ssr: false,
  loading: () => <MeTabLoader label="Loading Device & Browser Permissions..." />,
});

const TAB_ITEMS: ReadonlyArray<MeHubTabItem<ProfileTab>> = [
  { id: "overview", label: "Overview", icon: IdCard },
  { id: "personal", label: "Personal & Requests", icon: UserCog },
  { id: "security", label: "Security & 2FA", icon: ShieldCheck },
];

function MeProfileHubContent() {
  const [activeTab, setActiveTab, subParam] = useMeHubTab(PROFILE_TABS, "overview", TAB_ALIASES);
  const [personalSub, setPersonalSub] = useState<"details" | "change-requests">(
    subParam === "change-requests" ? "change-requests" : "details"
  );
  const [securitySub, setSecuritySub] = useState<"security" | "preferences" | "permissions">(
    subParam === "preferences"
      ? "preferences"
      : subParam === "permissions"
        ? "permissions"
        : "security"
  );

  useEffect(() => {
    if (subParam === "change-requests") setPersonalSub("change-requests");
    else if (subParam === "details") setPersonalSub("details");

    if (subParam === "preferences") setSecuritySub("preferences");
    else if (subParam === "permissions") setSecuritySub("permissions");
    else if (subParam === "security" || !subParam) setSecuritySub("security");
  }, [subParam]);

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <MeHubTabBar tabs={TAB_ITEMS} activeTab={activeTab} onSelect={(t) => setActiveTab(t)} />

      {activeTab === "overview" && <OverviewTab />}

      {activeTab === "personal" && (
        <div>
          <MeSubTabBar
            tabs={[
              { id: "details", label: "Personal Details" },
              { id: "change-requests", label: "HR Change Requests" },
            ]}
            activeTab={personalSub}
            onSelect={(sub) => {
              setPersonalSub(sub);
              setActiveTab("personal", { sub: sub === "change-requests" ? "change-requests" : null });
            }}
          />
          {personalSub === "change-requests" ? <ChangeRequestsTab /> : <PersonalTab />}
        </div>
      )}

      {activeTab === "security" && (
        <div>
          <MeSubTabBar
            tabs={[
              { id: "security", label: "Password & 2FA" },
              { id: "preferences", label: "Workspace Preferences" },
              { id: "permissions", label: "Device Permissions" },
            ]}
            activeTab={securitySub}
            onSelect={(sub) => {
              setSecuritySub(sub);
              setActiveTab("security", { sub: sub === "security" ? null : sub });
            }}
          />
          {securitySub === "preferences" ? (
            <PreferencesTab />
          ) : securitySub === "permissions" ? (
            <PermissionsTab />
          ) : (
            <SecurityTab />
          )}
        </div>
      )}
    </div>
  );
}

export default function MeProfilePage() {
  return (
    <Suspense fallback={<MeTabLoader label="Loading My Profile Hub..." />}>
      <MeProfileHubContent />
    </Suspense>
  );
}
