import { Link, useNavigate, useRouterState } from "@/lib/router-compat";
import React, { useState, useEffect, useRef, Fragment, useMemo } from "react";
import { useWorkspaceProfileMode, type WorkspaceRoleOption } from "@/lib/profile-mode";
import { WorkspaceRoleSwitcher } from "@/components/navigation/WorkspaceRoleSwitcher";
import type { ProfileWithRoles } from "@/lib/session";
import {
  isModuleAllowed,
  hasMappedManagementAccess,
  hasPermission,
  isPlatformOnlyRoute,
  isWorkspaceAdminUser,
  canAccessTenantAdminRoute,
  hasAnyDelegatedTenantAdminPermission,
} from "@/lib/permissions";
import { useTenantBranding } from "@/lib/useTenantBranding";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { useNavigationResolver, resolveRouteAddonRequirement } from "@/lib/navigation-resolver";
import { getEffectiveReportRoles, isUserAuthorizedForReport } from "@/lib/report-roles";
import { hrSidebar, filterHRSidebar, HRMenuItem } from "@/nav/hr-sidebar";
import { employeeSidebar, filterEmployeeSidebar } from "@/nav/employee-sidebar";
import {
  TENANT_EXTRA_EXTENSION_ITEMS,
  isTenantAddonHrRoute,
} from "@/nav/tenant-addons";
import {
  TENANT_SIDEBAR_SECTIONS,
  TENANT_UNDEFINED_GROUPS,
  isTenantNavPathActive,
  isTenantNavTreeActive,
  collectActiveTenantMenuKeys,
  type TenantNavItem,
} from "@/nav/tenant-sidebar";
import {
  VENDOR_SIDEBAR_SECTIONS,
  CUSTOMER_SIDEBAR_SECTIONS,
} from "@/nav/partner-sidebars";
import { COMMON_APPS_REGISTRY } from "@/nav/common-apps";
import { CommonAppsNavigation } from "@/components/navigation/common-apps-navigation";
import { cn } from "@/lib/utils";
import { PageTabsMenu } from "@/components/navigation/page-tabs-menu";
import {
  useTenantSuitePreference,
  getAllowedSectionKeysForSuite,
} from "@/components/layout/TenantSuiteSwitcher";
import { useIndianLocale } from "@/lib/i18n/indian-locales";

const SIDEBAR_PATH_TO_LOCALE_KEY: Record<string, string> = {
  "/me/dashboard": "nav.dashboard",
  "/me/attendance": "nav.attendance",
  "/me/leave": "nav.leave",
  "/me/payroll": "nav.payroll",
  "/me/expenses": "nav.expenses",
  "/me/profile": "nav.profile",
  "/me/documents": "nav.documents",
  "/me/assets": "nav.assets",
  "/me/helpdesk": "nav.helpdesk",
  "/me/learning": "nav.learning",
  "/me/performance": "nav.performance",
  "/hr/dashboard": "nav.hrDashboard",
  "/hr/employees": "nav.employees",
  "/hr/recruitment": "nav.recruitment",
  "/hr/onboarding": "nav.onboarding",
  "/hr/attendance": "nav.hrAttendance",
  "/hr/attendance/shifts": "nav.shifts",
  "/hr/leave": "nav.hrLeave",
  "/hr/payroll": "nav.hrPayroll",
  "/expenses": "nav.hrExpenses",
  "/hr/assets": "nav.hrAssets",
  "/hr/organization": "nav.organization",
  "/hr/performance": "nav.performance",
  "/smart-reports": "nav.reports",
  "/tenant/settings": "nav.settings",
};

function resolveSidebarLocaleLabel(
  path: string | undefined,
  fallback: string,
  t: (key: string, fallback?: string) => string
): string {
  if (!path) return fallback;
  const key = SIDEBAR_PATH_TO_LOCALE_KEY[path];
  return key ? t(key, fallback) : fallback;
}

const EMPLOYEE_SUBMENU_KEY_MAP: Record<string, string> = {
  "Todo & Tasks": "meTodo",
  "My Tasks & Todo": "meTodo",
  Organization: "meOrg",
  "Organization Structure": "meOrg",
  "Company & Holidays": "meOrg",
  Attendance: "meAttendance",
  "My Attendance": "meAttendance",
  "Attendance & Time Management": "meAttendance",
  "Leave Management": "meLeave",
  "My Leave": "meLeave",
  Recruitment: "meRecruitment",
  "Internal Careers & Referrals": "meRecruitment",
  "Recruitment & Career": "meRecruitment",
  "Employee Lifecycle": "meLifecycle",
  "My Career Journey": "meLifecycle",
  Performance: "mePerformance",
  "My Performance": "mePerformance",
  "Performance Management": "mePerformance",
  Training: "meTraining",
  "My Learning & Training": "meTraining",
  "Training & Development": "meTraining",
  Payroll: "mePayroll",
  "My Pay & Tax": "mePayroll",
  "Payroll Management": "mePayroll",
  "Payroll & Finance": "mePayroll",
  Assets: "meAssets",
  "My Assets": "meAssets",
  "Assets Management": "meAssets",
  Meetings: "meMeetings",
  "My Meetings": "meMeetings",
  "Meetings & Collaboration": "meMeetings",
  Documents: "meDocs",
  "My Documents": "meDocs",
  "Documents & Files": "meDocs",
  "Documents & Contracts": "meDocs",
  "Media Library": "meMedia",
  Projects: "meProjects",
  "My Projects": "meProjects",
  Chat: "meChat",
};

const HR_SUBMENU_KEY_MAP: Record<string, string> = {
  Approval: "hrApprovals",
  Approvals: "hrApprovals",
  Organization: "hrOrg",
  "Organization Structure": "hrOrg",
  Attendance: "hrAttendance",
  "Leave Management": "hrLeave",
  "Additional HR Tools": "hrAdditional",
  "Recruitment (ATS)": "hrRecruitment",
  Recruitment: "hrRecruitment",
  "Employee Lifecycle": "hrLifecycle",
  "Performance & OKRs": "hrPerformance",
  Performance: "hrPerformance",
  "Performance Management": "hrPerformance",
  "Training & LMS": "hrTraining",
  Training: "hrTraining",
  "Training & Development": "hrTraining",
  "Engagement & Awards": "hrEngagement",
  "Payroll Management": "hrPayroll",
  Payroll: "hrPayroll",
  "Benefits & Compliance": "hrBenefits",
  "Assets Management": "hrAssets",
  Assets: "hrAssets",
  "Meetings & Video": "hrMeetings",
  Meetings: "hrMeetings",
  "Documents & Contracts": "hrDocs",
  "Company Documents": "hrDocs",
  "Media, Files & Bot": "hrMedia",
  "HR Reports": "hrReports",
  Employees: "hrEmployees",
  "Approvals Center": "hrApprovals",
  "Strategic Planning": "hrPlanning",
  Applications: "hrApps",
  Chat: "hrAppsChat",
  Projects: "hrProjects",
  "Todo & Tasks": "hrAppsTodo",
  Settings: "hrSettings",
  "Settings & Administration": "hrSettingsAdmin",
};

const HR_ICON_MAP: Record<string, string> = {
  // Applications
  Applications: "ph-grid-four",
  Chat: "ph-chat-circle-dots",
  Projects: "ph-kanban",
  "Projects Workspace": "ph-kanban",
  "My Projects": "ph-kanban",
  "Notification Settings": "ph-bell-ringing",
  "File Manager": "ph-folder-open",
  Files: "ph-folder-open",
  "Todo & Tasks": "ph-check-square-offset",
  Todo: "ph-check-square",
  Gantt: "ph-chart-bar-horizontal",
  "All Apps Catalog": "ph-storefront",
  Email: "ph-envelope-simple",
  "Email Mailbox": "ph-envelope-simple",

  // 01. Overview
  Dashboard: "ph-squares-four",
  Calendar: "ph-calendar",
  "My Tasks": "ph-check-square",
  "Team Chat": "ph-chat-circle-dots",
  Approval: "ph-check-circle",
  Approvals: "ph-check-circle",
  Notifications: "ph-bell",

  // 02. Workspace Management
  Employees: "ph-users",
  "Organization Tree": "ph-git-fork",
  Organization: "ph-tree-structure",
  "Organization Structure": "ph-tree-structure",
  Attendance: "ph-clock",
  "Leave Management": "ph-calendar-blank",
  "Additional HR Tools": "ph-dots-three-circle",

  // 03. Talent & Growth
  Recruitment: "ph-user-plus",
  "Employee Lifecycle": "ph-arrows-clockwise",
  Performance: "ph-trend-up",
  "Performance Management": "ph-trend-up",
  Training: "ph-graduation-cap",
  "Training & Development": "ph-graduation-cap",

  // 04. Finance & Assets
  "Engagement & Awards": "ph-trophy",
  "Payroll Management": "ph-money",
  "Benefits & Compliance": "ph-shield-check",
  "Assets Management": "ph-laptop",
  "Meetings & Video": "ph-video-camera",
  "Documents & Contracts": "ph-file-text",
  "Media, Files & Bot": "ph-folders",
  "HR Reports": "ph-chart-bar",
  "Reports, Analytics & AI": "ph-chart-bar",
  "HR & System Settings": "ph-gear",
  Payroll: "ph-receipt",
  Assets: "ph-hard-drive",

  // 05. Communications & Content
  Meetings: "ph-video-camera",
  "Company Documents": "ph-file-text",
  "Media Library": "ph-image",
  "My Profile": "ph-user",
  "HR Settings": "ph-gear",

  // 06. Reports & Analytics
  Reports: "ph-chart-bar",
  "Reports & Analytics": "ph-chart-bar",
  Headcount: "ph-chart-bar",
  Attrition: "ph-user-minus",
  Statutory: "ph-shield-check",
  "Custom Reports": "ph-file-magnifying-glass",
  "Custom Report": "ph-file-magnifying-glass",
  "Smart Reports": "ph-presentation-chart",

  // 07. Add-ons & Integrations
  "App Marketplace": "ph-storefront",
  "Installed Add-ons": "ph-puzzle-piece",
  "Strategy Studio": "ph-compass",
  "Custom Fields": "ph-sliders-horizontal",
  "SMS Gateway": "ph-chats-circle",
  "Support Tickets": "ph-lifebuoy",
  "Contracts Management": "ph-file-lock",
  "Contracts": "ph-file-lock",
  "E-Commerce": "ph-shopping-bag",
  "E-Commerce Cloud Suite": "ph-shopping-bag",
  "Smart Dashboard": "ph-chart-pie",
  "AI Business Advisor": "ph-brain",
  "Strategic Planning": "ph-target",
  Challenges: "ph-lightning",
  "Initiative Charters": "ph-scroll",
  "Planning Kanban": "ph-kanban",
  OKRs: "ph-compass",
  "Learning Analytics": "ph-chart-pie-slice",
  "Biometric Sync": "ph-fingerprint",
  "Biometric Hardware Hub": "ph-fingerprint",
  "Notice Board": "ph-megaphone",
  "AI Assistant Usage": "ph-robot",
  "AI Document Generator": "ph-file-arrow-up",
  "Webhook Endpoints": "ph-webhooks-logo",
  "Suggestion Box": "ph-lightbulb",
  "Call History": "ph-phone-call",
  "System States": "ph-stack",
  "System States Directory": "ph-stack",

  // 08. Settings & System
  "Settings & System": "ph-gear",
  "Settings & Administration": "ph-gear",
  "General Settings": "ph-gear",
  Settings: "ph-sliders-horizontal",
  "Settings Quick Hub": "ph-squares-four",
  "Workspace Branding": "ph-paint-brush-broad",
  "Company Profile": "ph-buildings",
  "Custom Domain": "ph-globe",
  "Dynamic Custom Fields": "ph-code",
  "Users & Roles": "ph-user-gear",
  "Email Accounts": "ph-envelope",
  "Subscription & Billing": "ph-credit-card",
};

interface DreamsSidebarProps {
  profile: ProfileWithRoles | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  fullView?: boolean;
  onToggleFullView?: () => void;
}

const FAILED_SIDEBAR_LOGO_URLS = new Set<string>();

function SidebarBrandLogo({
  primarySrc,
  isDark,
  mini = false,
  alt,
  className,
}: {
  primarySrc?: string | null;
  isDark: boolean;
  mini?: boolean;
  alt: string;
  className: string;
}) {
  const candidates = mini
    ? Array.from(new Set([primarySrc, "/favicon.webp"].filter((s): s is string => Boolean(s && s.trim()))))
    : Array.from(
        new Set(
          [primarySrc, isDark ? "/white-logo.webp" : "/logo.webp", isDark ? "/logo.webp" : "/white-logo.webp"].filter(
            (s): s is string => Boolean(s && s.trim())
          )
        )
      );

  const [step, setStep] = useState<number>(() => {
    const idx = candidates.findIndex((u) => !FAILED_SIDEBAR_LOGO_URLS.has(u));
    return idx >= 0 ? idx : candidates.length;
  });
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const idx = candidates.findIndex((u) => !FAILED_SIDEBAR_LOGO_URLS.has(u));
    setStep(idx >= 0 ? idx : candidates.length);
  }, [primarySrc, isDark, mini]);

  useEffect(() => {
    const el = imgRef.current;
    if (!el) return;
    if (el.complete && el.naturalWidth === 0) {
      const current = candidates[step];
      if (current) FAILED_SIDEBAR_LOGO_URLS.add(current);
      setStep((prev) => prev + 1);
    }
  }, [step, primarySrc, isDark, mini]);

  const currentSrc = candidates[step];
  if (!currentSrc) {
    return (
      <span
        className="inline-flex items-center gap-2 font-bold tracking-tight text-sm text-foreground select-none"
        aria-label={alt}
      >
        <svg
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="shrink-0 text-primary"
        >
          <rect width="24" height="24" rx="6" fill="currentColor" fillOpacity="0.14" />
          <path
            d="M6.5 17V7h2.4l3.1 4.9L15.1 7h2.4v10h-2.3v-6.1l-2.6 4.1h-1.2L8.8 10.9V17H6.5Z"
            fill="currentColor"
          />
        </svg>
        {!mini && <span className="truncate max-w-[155px]">{alt}</span>}
      </span>
    );
  }

  return (
    <img
      ref={imgRef}
      src={currentSrc}
      alt={alt}
      className={className}
      decoding="async"
      onError={() => {
        FAILED_SIDEBAR_LOGO_URLS.add(currentSrc);
        setStep((prev) => prev + 1);
      }}
    />
  );
}

function AddonSectionHeading({
  label,
  tag = "ADD-ON",
  icon = "ph-puzzle-piece",
}: {
  label: string;
  tag?: string;
  icon?: string;
}) {
  return (
    <li className="menu-title menu-title-addon">
      <div className="menu-title-addon-inner">
        <span className="menu-title-addon-label">
          <i className={cn("ph-duotone", icon)} aria-hidden="true" />
          <span className="menu-title-addon-text">{label.toUpperCase()}</span>
        </span>
        <span className="menu-title-addon-badge">{tag}</span>
      </div>
    </li>
  );
}

export function DreamsSidebar({
  profile,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  fullView = false,
  onToggleFullView,
}: DreamsSidebarProps) {
  const { branding, isDark } = useTenantBranding();
  const { brand: wsBrand, tenant: wsTenant } = useWorkspaceSettings();
  const { isEntitled } = useNavigationResolver();
  const navigate = useNavigate();
  const currentPath = useRouterState({ select: (r) => r.location.pathname });
  const currentProjectTab = useRouterState({ select: (r) => String(r.location.search?.tab || "") });
  const [isHovered, setIsHovered] = useState(false);
  const [ignoreHover, setIgnoreHover] = useState(false);
  const isMiniLayout = wsBrand?.layoutMode === "mini";
  const isHoverLayout = wsBrand?.layoutMode === "hoverview";
  const domLayout =
    typeof document !== "undefined"
      ? document.documentElement.getAttribute("data-layout")
      : null;
  const effectiveMini =
    domLayout === "mini"
      ? true
      : domLayout === "full-width"
      ? false
      : isMiniLayout;
  const isMini =
    ((effectiveMini || isHoverLayout || collapsed) && !isHovered);
  // Submenu toggle states
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({
    dashboards: true,
    aiCenter: true,
    hrm: true,
    apps: false,
    inventory: false,
    sales: false,
    talent: false,
    operations: false,
    ecommerce: false,
    extensions: false,
    meTodo: false,
    meOrg: false,
    meAttendance: false,
    meLeave: false,
    meRecruitment: false,
    meLifecycle: false,
    mePerformance: false,
    meTraining: false,
    mePayroll: false,
    meAssets: false,
    meMeetings: false,
    meDocs: false,
    meMedia: false,
    // HR portal submenus
    hrApprovals: false,
    hrOrg: false,
    hrAttendance: false,
    hrLeave: false,
    hrUndefined: false,
    hrRecruitment: false,
    hrLifecycle: false,
    hrPerformance: false,
    hrTraining: false,
    hrPayroll: false,
    hrAssets: false,
    hrMeetings: false,
    hrDocs: false,
    hrPlanning: false,
    hrProjects: false,
    meProjects: false,
    meChat: false,
    hrAppsChat: false,
    tenantChat: false,
    tenantWorkspace: true,
    userManagement: false,
  });

  const toggleSubmenu = (menuKey: string) => {
    setOpenMenus((prev) => ({
      ...prev,
      [menuKey]: !prev[menuKey],
    }));
  };

  // Auto-expand matching employee, HR, and ordered tenant submenus on route navigation
  useEffect(() => {
    const activeTab = currentProjectTab || null;
    const activeTenantKeys = [
      ...collectActiveTenantMenuKeys(
        TENANT_SIDEBAR_SECTIONS.flatMap((s) => s.items),
        currentPath,
        activeTab,
      ),
      ...collectActiveTenantMenuKeys(TENANT_UNDEFINED_GROUPS, currentPath, activeTab),
      ...collectActiveTenantMenuKeys(
        VENDOR_SIDEBAR_SECTIONS.flatMap((s) => s.items),
        currentPath,
        activeTab,
      ),
      ...collectActiveTenantMenuKeys(
        CUSTOMER_SIDEBAR_SECTIONS.flatMap((s) => s.items),
        currentPath,
        activeTab,
      ),
    ];
    if (activeTenantKeys.length > 0) {
      setOpenMenus((prev) => {
        const next = { ...prev };
        let changed = false;
        for (const k of activeTenantKeys) {
          if (!next[k]) {
            next[k] = true;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }

    if (currentPath.startsWith("/manage-stock") || currentPath.startsWith("/stock-adjustment") || currentPath.startsWith("/stock-transfer")) {
      setOpenMenus((p) => ({ ...p, stock: true }));
    }
    if (currentPath.startsWith("/profit-loss") || currentPath.startsWith("/cashflow") || currentPath.startsWith("/tax-summary") || currentPath.startsWith("/income-expense")) {
      setOpenMenus((p) => ({ ...p, financeReports: true }));
    }
    if (currentPath.startsWith("/leave-types") || currentPath === "/leave") {
      setOpenMenus((p) => ({ ...p, hrmLeave: true }));
    }
    if (currentPath.startsWith("/me/todo")) setOpenMenus((p) => ({ ...p, meTodo: true }));
    if (currentPath.startsWith("/me/projects")) setOpenMenus((p) => ({ ...p, meProjects: true }));
    if (currentPath.startsWith("/projects") || currentPath.startsWith("/addons/projects")) {
      setOpenMenus((p) => ({ ...p, hrProjects: true }));
    }
    if (currentPath.startsWith("/me/organization")) {
      setOpenMenus((p) => ({ ...p, meOrg: true }));
    }
    if (currentPath.startsWith("/me/attendance")) {
      setOpenMenus((p) => ({ ...p, meAttendance: true }));
    }
    if (currentPath.startsWith("/me/leave")) {
      setOpenMenus((p) => ({ ...p, meLeave: true }));
    }
    if (currentPath.startsWith("/me/recruitment")) setOpenMenus((p) => ({ ...p, meRecruitment: true }));
    if (currentPath.startsWith("/me/lifecycle") || currentPath === "/me/awards") {
      setOpenMenus((p) => ({ ...p, meLifecycle: true }));
    }
    if (currentPath.startsWith("/me/performance") || currentPath === "/me/career-skills") {
      setOpenMenus((p) => ({ ...p, mePerformance: true }));
    }
    if (currentPath.startsWith("/me/training")) {
      setOpenMenus((p) => ({ ...p, meTraining: true }));
    }
    if (currentPath.startsWith("/me/payroll") || currentPath === "/me/benefits") {
      setOpenMenus((p) => ({ ...p, mePayroll: true }));
    }
    if (currentPath.startsWith("/me/assets")) {
      setOpenMenus((p) => ({ ...p, meAssets: true }));
    }
    if (currentPath.startsWith("/me/meetings")) setOpenMenus((p) => ({ ...p, meMeetings: true }));
    if (currentPath.startsWith("/me/documents")) {
      setOpenMenus((p) => ({ ...p, meDocs: true }));
    }
    if (currentPath.startsWith("/hr/approvals")) setOpenMenus((p) => ({ ...p, hrApprovals: true }));
    if (currentPath.startsWith("/hr/organization")) setOpenMenus((p) => ({ ...p, hrOrg: true }));
    if (currentPath.startsWith("/hr/attendance")) setOpenMenus((p) => ({ ...p, hrAttendance: true }));
    if (currentPath.startsWith("/hr/leave")) setOpenMenus((p) => ({ ...p, hrLeave: true }));
    if (currentPath.startsWith("/hr/recruitment")) setOpenMenus((p) => ({ ...p, hrRecruitment: true }));
    if (currentPath.startsWith("/hr/lifecycle")) setOpenMenus((p) => ({ ...p, hrLifecycle: true }));
    if (currentPath.startsWith("/hr/performance")) setOpenMenus((p) => ({ ...p, hrPerformance: true }));
    if (currentPath.startsWith("/hr/training")) setOpenMenus((p) => ({ ...p, hrTraining: true }));
    if (currentPath.startsWith("/hr/payroll")) setOpenMenus((p) => ({ ...p, hrPayroll: true }));
    if (currentPath.startsWith("/hr/assets")) setOpenMenus((p) => ({ ...p, hrAssets: true }));
    if (currentPath.startsWith("/hr/meetings")) setOpenMenus((p) => ({ ...p, hrMeetings: true }));
    if (currentPath.startsWith("/hr/documents")) setOpenMenus((p) => ({ ...p, hrDocs: true }));
    if (currentPath.startsWith("/hr/chat")) setOpenMenus((p) => ({ ...p, hrAppsChat: true, apps: true }));
    if (currentPath.startsWith("/addons/planning")) setOpenMenus((p) => ({ ...p, planning: true }));
    if (currentPath.startsWith("/smart-dashboard")) setOpenMenus((p) => ({ ...p, "smart-dashboard": true }));
    if (currentPath.startsWith("/smart-reports")) setOpenMenus((p) => ({ ...p, "smart-reports": true }));
    if (isTenantAddonHrRoute(currentPath) || currentPath === "/okr") {
      setOpenMenus((p) => ({ ...p, tenantHrAddons: true }));
    }
    if (
      TENANT_EXTRA_EXTENSION_ITEMS.some((i) => currentPath === i.path || currentPath.startsWith(`${i.path}/`)) ||
      currentPath === "/notice-board" ||
      currentPath === "/suggestion-box" ||
      currentPath === "/sms-gateway" ||
      currentPath === "/support" ||
      currentPath === "/backup-restore" ||
      currentPath === "/activity-logs" ||
      currentPath === "/public-api" ||
      currentPath === "/marketplace"
    ) {
      setOpenMenus((p) => ({ ...p, extensions: true }));
    }
    if (currentPath.startsWith("/tenant/chat")) setOpenMenus((p) => ({ ...p, tenantChat: true, tenantWorkspace: true }));
    if (currentPath === "/tenant/roles" || currentPath === "/tenant/users") {
      setOpenMenus((p) => ({ ...p, userManagement: true }));
    }
    if (currentPath.startsWith("/tenant")) setOpenMenus((p) => ({ ...p, tenantWorkspace: true }));
    if (currentPath === "/integrations" || currentPath === "/shopify") {
      setOpenMenus((p) => ({ ...p, ecommerce: true }));
    }
    for (const app of COMMON_APPS_REGISTRY) {
      const appKey = `common_app_${app.id}`;
      const matched = app.children.some((c) => {
        const portalRoute = c.routeByPortal[isEmployeeOnly ? (showManagerSection ? "manager" : "me") : isHrView ? "hr" : "tenant"] || c.routeByPortal.default;
        return portalRoute && (currentPath === portalRoute || currentPath.startsWith(portalRoute + "/"));
      });
      if (matched) {
        setOpenMenus((p) => (p[appKey] ? p : { ...p, [appKey]: true }));
      }
    }
    // Auto-expand active HR / Tenant-HR submenu for the current route
    for (const section of hrSidebar) {
      for (const item of section.children || []) {
        if (item.children && item.children.length > 0) {
          const matchesChild = item.children.some(
            (c) =>
              c.path &&
              (currentPath === c.path ||
                (c.path !== "/hr" && c.path !== "/hr/dashboard" && currentPath.startsWith(c.path + "/")))
          );
          if (matchesChild) {
            const mKey =
              HR_SUBMENU_KEY_MAP[item.label] ||
              `hr_${item.label.toLowerCase().replace(/[^a-z0-9]/g, "_")}`;
            setOpenMenus((p) => (p[mKey] ? p : { ...p, [mKey]: true }));
          }
        }
      }
    }
  }, [currentPath, currentProjectTab]);

  const userRoles = profile?.roles || [];
  const normalizedRoles = userRoles.map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
  const roleName = String(profile?.workspaceRole?.name || profile?.roles?.[0] || "").toLowerCase();
  const normalizedRoleName = roleName.replace(/[-_ ]/g, "");
  const isSuperAdmin = userRoles.includes("super_admin") || normalizedRoles.includes("superadmin") || roleName.includes("super admin");
  const isTenantAdmin = isWorkspaceAdminUser(profile);
  const hasDelegatedTenantAccess = hasAnyDelegatedTenantAdminPermission(profile);
  const isHrAdmin = normalizedRoles.some((r) => ["hradmin", "hr", "hrmanager", "hradministrator"].includes(r)) || normalizedRoleName === "hr" || normalizedRoleName.includes("hrmanager") || normalizedRoleName.includes("hradmin");
  const isRecruiter = normalizedRoles.some((r) => ["recruiter", "talentacquisition", "recruitmentmanager"].includes(r)) || normalizedRoleName.includes("recruiter");
  const isPayrollRole = normalizedRoles.some((r) => ["payroll", "payrolladmin", "payrollmanager", "financepayroll"].includes(r)) || normalizedRoleName.includes("payroll");
  const isCashierRole = normalizedRoles.includes("cashier") || normalizedRoleName.includes("cashier");
  const isStoreManagerRole = normalizedRoles.includes("storemanager") || normalizedRoleName.includes("storemanager");
  const hasManagementAccess = hasMappedManagementAccess(profile) || hasDelegatedTenantAccess;
  const isAdminOrSuper = isSuperAdmin || isTenantAdmin || isHrAdmin || hasManagementAccess;
  const isManager = normalizedRoles.includes("manager") || roleName.includes("manager");
  const isClientOnly =
    (normalizedRoles.includes("client") || normalizedRoles.includes("customer")) &&
    !isTenantAdmin &&
    !isHrAdmin &&
    !isSuperAdmin &&
    !hasManagementAccess;
  const isVendorOnly =
    (normalizedRoles.includes("vendor") || normalizedRoles.includes("supplier")) &&
    !isTenantAdmin &&
    !isHrAdmin &&
    !isSuperAdmin &&
    !hasManagementAccess &&
    !isClientOnly;
  const isTenantAddonHrPath = isTenantAddonHrRoute(currentPath);
  const {
    profileMode,
    setProfileMode,
    availableModes,
    activeRoleOption,
    canSwitchMode: canSwitchProfileMode,
  } = useWorkspaceProfileMode(currentPath, profile, {
    isSuperImpersonating: Boolean(profile?.isImpersonating),
  });

  const activeSidebarProfile = activeRoleOption?.sidebarProfile;

  const isEmployeeOnly =
    !isClientOnly &&
    !isVendorOnly &&
    !(isSuperAdmin && !profile?.tenant_id) &&
    (activeSidebarProfile === "employee" ||
      profileMode === "employee" ||
      (!canSwitchProfileMode &&
        !activeSidebarProfile &&
        (normalizedRoles.includes("employee") || isManager) &&
        !isTenantAdmin &&
        !isHrAdmin &&
        !isSuperAdmin &&
        !hasManagementAccess));

  const isManagerView =
    !isClientOnly &&
    !isVendorOnly &&
    !(isSuperAdmin && !profile?.tenant_id) &&
    (activeSidebarProfile === "manager" || profileMode === "manager");

  // Dedicated HR sidebar renders for Role-API "hr" sidebar profile (HR / Payroll / Recruiter modes)
  const isHrView =
    !isClientOnly &&
    !isVendorOnly &&
    !isEmployeeOnly &&
    !isManagerView &&
    !(isTenantAdmin || isSuperAdmin) &&
    (activeSidebarProfile === "hr" ||
      profileMode === "hr" ||
      profileMode === "payroll" ||
      profileMode === "recruiter" ||
      ((currentPath === "/hr" || currentPath.startsWith("/hr/")) && !isTenantAddonHrPath));

  const currentTenantSlug =
    profile?.tenant?.slug ||
    (profile as any)?.tenantSlug ||
    wsTenant?.slug ||
    (branding?.resolved ? branding.slug : null) ||
    null;
  const currentTenantId =
    profile?.tenant_id ||
    profile?.tenantId ||
    profile?.tenant?.id ||
    wsTenant?.id ||
    null;

  const enabledModules = profile?.enabledModules || (profile as any)?.tenant?.enabledModules || [];
  const coreModulesList: Array<{ key: string; effectiveEnabled: boolean }> =
    (profile as any)?.coreModules || [];
  const coreModuleActiveMap = new Map<string, boolean>(
    coreModulesList.map((m) => [m.key, Boolean(m.effectiveEnabled)])
  );

  const isCoreActive = (coreKey: string, legacyAliases: string[]) => {
    if (isSuperAdmin) return true;
    if (coreModuleActiveMap.has(coreKey)) {
      return coreModuleActiveMap.get(coreKey)!;
    }
    return enabledModules.includes(coreKey) || legacyAliases.some((a) => enabledModules.includes(a));
  };

  const filteredHrSidebar = useMemo(() => {
    return filterHRSidebar(hrSidebar, {
      isWorkspaceAdmin: isTenantAdmin || isSuperAdmin,
      isSuperAdmin,
      isHrAdmin,
      permissions: profile?.permissions || [],
      deniedPermissions: profile?.deniedPermissions || [],
      isAddonActive: (slug: string) => isEntitled(slug),
      isCoreModuleActive: (coreKey: string) => isCoreActive(coreKey, [coreKey]),
      tenantSlug: currentTenantSlug,
      tenantId: currentTenantId,
    });
  }, [isTenantAdmin, isSuperAdmin, isHrAdmin, profile?.permissions, profile?.deniedPermissions, isEntitled, currentTenantSlug, currentTenantId, coreModulesList]);

  const filteredTenantHrSidebar = useMemo(() => {
    return filterHRSidebar(hrSidebar, {
      isWorkspaceAdmin: isTenantAdmin || isSuperAdmin,
      isSuperAdmin,
      isHrAdmin,
      permissions: profile?.permissions || [],
      deniedPermissions: profile?.deniedPermissions || [],
      isAddonActive: (slug: string) => isEntitled(slug),
      isCoreModuleActive: (coreKey: string) => isCoreActive(coreKey, [coreKey]),
      tenantSlug: currentTenantSlug,
      tenantId: currentTenantId,
      forTenantPanel: true,
    });
  }, [isTenantAdmin, isSuperAdmin, isHrAdmin, profile?.permissions, profile?.deniedPermissions, isEntitled, currentTenantSlug, currentTenantId, coreModulesList]);

  const renderTenantNavItems = (items: TenantNavItem[], depth = 0): React.ReactNode => {
    const activeTab = currentProjectTab || null;
    return items.map((item) => {
      if (item.children && item.children.length > 0) {
        const isOpen = openMenus[item.key] ?? false;
        const isTreeActive = isTenantNavTreeActive(item, currentPath, activeTab);
        return (
          <li key={item.key} className="submenu">
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                toggleSubmenu(item.key);
              }}
              className={cn(
                "cursor-pointer",
                isOpen && "subdrop",
                isTreeActive && "active",
              )}
              title={item.label}
            >
              {depth === 0 && item.icon && (
                <i className={cn("ph-duotone", item.icon)}></i>
              )}
              <span className="truncate">{item.label}</span>
              <span className="menu-arrow"></span>
            </a>
            <ul style={{ display: !isMini && isOpen ? "block" : "none" }}>
              {renderTenantNavItems(item.children, depth + 1)}
            </ul>
          </li>
        );
      }

      const isActive = isTenantNavPathActive(item.path, currentPath, activeTab);
      return (
        <li key={item.key}>
          <Link
            to={item.path || "#"}
            onClick={onCloseMobile}
            className={cn(isActive && "active")}
            title={item.label}
          >
            {depth === 0 && item.icon && (
              <i className={cn("ph-duotone", item.icon)}></i>
            )}
            <span className="truncate">{item.label}</span>
            {item.addonSlug && (
              <>
                {" "}
                <span className="sidebar-addon-pill">Add-on</span>
              </>
            )}
          </Link>
        </li>
      );
    });
  };

  const renderHrMenuSections = (
    sections: HRMenuItem[],
    sectionPrefix: string,
    omitSectionTitles = false,
  ) =>
    sections.map((section) => {
      const isAddonSection = section.label.toLowerCase().includes("add-on");
      return (
        <Fragment key={`${sectionPrefix}-${section.label}`}>
          {!omitSectionTitles &&
            (isAddonSection ? (
              <AddonSectionHeading label={section.label} tag="ADD-ONS" icon="ph-puzzle-piece" />
            ) : (
              <li className="menu-title">
                <span>{section.label.toUpperCase()}</span>
              </li>
            ))}
          {section.children?.map((item) => {
            if (item.children && item.children.length > 0) {
              const menuKey =
                HR_SUBMENU_KEY_MAP[item.label] ||
                `hr_${item.label.toLowerCase().replace(/[^a-z0-9]/g, "_")}`;
              const isOpen = openMenus[menuKey] ?? false;
              const isSubActive = item.children.some(
                (c) =>
                  c.path &&
                  (currentPath === c.path ||
                    (c.path !== "/hr" &&
                      c.path !== "/hr/dashboard" &&
                      currentPath.startsWith(c.path + "/")))
              );
              const iconClass = item.icon || HR_ICON_MAP[item.label] || "ph-folder";

              return (
                <li key={`${sectionPrefix}-${item.label}`} className="submenu">
                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      toggleSubmenu(menuKey);
                    }}
                    className={cn("cursor-pointer", isOpen && "subdrop", isSubActive && "active")}
                  >
                    <i className={cn("ph-duotone", iconClass)}></i>
                    <span>{item.label}</span>
                    <span className="menu-arrow"></span>
                  </a>
                  <ul style={{ display: !isMini && isOpen ? "block" : "none" }}>
                    {item.children.map((child) => {
                      const currentPathClean = currentPath.split("?")[0];
                      const hasExactChildMatch = Boolean(
                        item.children?.some(
                          (c) => c.path && (currentPathClean === c.path || currentPath === c.path)
                        )
                      );
                      const isChildActive =
                        child.path &&
                        (currentPathClean === child.path ||
                          currentPath === child.path ||
                          (!hasExactChildMatch &&
                            child.path !== "/hr" &&
                            child.path !== "/hr/dashboard" &&
                            currentPath.startsWith(child.path + "/")));
                      return (
                        <li key={child.path || child.label}>
                          <Link
                            to={child.path!}
                            onClick={onCloseMobile}
                            className={cn(isChildActive && "active")}
                          >
                            <span className="truncate flex-1">{child.label}</span>
                            {!isAddonSection && child.addonSlug && (
                              <>
                                {" "}
                                <span className="sidebar-addon-pill">Add-on</span>
                              </>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            }

            const isActive =
              item.path &&
              (currentPath === item.path ||
                (item.path !== "/hr" &&
                  item.path !== "/hr/dashboard" &&
                  currentPath.startsWith(item.path + "/")) ||
                (item.label === "File Manager" &&
                  (currentPath.startsWith("/apps/file-manager") ||
                    currentPath === "/tenant/files" ||
                    currentPath === "/me/files" ||
                    currentPath === "/hr/files")));
            const iconClass = item.icon || HR_ICON_MAP[item.label] || "ph-circle";

            return (
              <li key={item.path || item.label}>
                <Link
                  to={item.path!}
                  onClick={onCloseMobile}
                  className={cn(isActive && "active")}
                >
                  <i className={cn("ph-duotone", iconClass)}></i>
                  <span>{item.label}</span>
                  {!isAddonSection && item.addonSlug && (
                    <>
                      {" "}
                      <span className="sidebar-addon-pill">Add-on</span>
                    </>
                  )}
                </Link>
              </li>
            );
          })}
        </Fragment>
      );
    });

  const hasDirectReports = Boolean(
    (profile as any)?.hasDirectReports ||
    (profile as any)?.directReportsCount > 0 ||
    userRoles.includes("manager")
  );
  const hasManagerDelegation = Boolean(
    (profile as any)?.hasManagerDelegation ||
    (profile?.permissions || []).some(
      (p) => p.startsWith("manager.") || p === "approvals.manage" || p === "manager.delegation"
    )
  );
  const showManagerSection = hasDirectReports || hasManagerDelegation;
  const canApprovals =
    showManagerSection || (profile?.permissions || []).some((p) => p.includes("approvals"));
  const canInterviews =
    (profile as any)?.isInterviewer !== false &&
    (!profile?.permissions?.length ||
      profile.permissions.some((p) => p.includes("interview") || p.includes("recruitment")));
  const canAssessments =
    (profile as any)?.hasAssessments !== false &&
    (!profile?.permissions?.length ||
      profile.permissions.some(
        (p) => p.includes("assessment") || p.includes("recruitment") || p.includes("training")
      ));

  const filteredEmployeeSidebar = useMemo(() => {
    return filterEmployeeSidebar(employeeSidebar, {
      isInterviewer: canInterviews,
      hasAssessments: canAssessments,
      hasDirectReports,
      hasManagerDelegation,
      permissions: profile?.permissions || [],
      isAddonActive: (slug: string) => isEntitled(slug),
      isCoreModuleActive: (coreKey: string) => isCoreActive(coreKey, [coreKey]),
    });
  }, [canInterviews, canAssessments, hasDirectReports, hasManagerDelegation, profile?.permissions, isEntitled, coreModulesList]);

  const isPosUnlocked = isSuperAdmin ||
    (isCoreActive("commerce", ["pos", "product_pos", "inventory", "ecommerce"]) && isModuleAllowed("pos", profile));

  const isFinanceUnlocked = isSuperAdmin ||
    (isCoreActive("finance", ["accounting", "finance", "product_finance"]) && isModuleAllowed("finance", profile));

  const isCrmUnlocked = isSuperAdmin ||
    (isCoreActive("crm", ["crm", "product_crm"]) && isModuleAllowed("crm", profile));

  const isHrmsUnlocked = isSuperAdmin ||
    (isCoreActive("hrms", ["hrm", "hrms", "product_hrms", "core_platform"]) && isModuleAllowed("hrm", profile));

  const isAiUnlocked = isSuperAdmin || isEntitled("ai-assistant") || isEntitled("ai-document") || isEntitled("ai-business-advisor");
  const isProjectsCoreActive =
    isSuperAdmin || isCoreActive("projects", ["projects", "project", "product_projects"]);
  const isProjectsUnlocked =
    isSuperAdmin || (isProjectsCoreActive && isModuleAllowed("project", profile));
  const isSupportUnlocked = isSuperAdmin ||
    (isCoreActive("support", ["support", "helpdesk"]) && isModuleAllowed("support", profile));

  const visibleCustomerSections = useMemo(() => {
    return CUSTOMER_SIDEBAR_SECTIONS.filter((section) => {
      if (section.key === "customer_project_management" && !isProjectsCoreActive) {
        return false;
      }
      return true;
    });
  }, [isProjectsCoreActive]);

  const deniedPermissions: string[] = Array.isArray((profile as any)?.deniedPermissions)
    ? (profile as any).deniedPermissions
    : [];

  const isCoreUnlockAllowed = (coreKey?: string): boolean => {
    if (!coreKey || isSuperAdmin) return true;
    switch (coreKey) {
      case "projects":
        return isProjectsUnlocked;
      case "crm":
        return isCrmUnlocked;
      case "finance":
        return isFinanceUnlocked;
      case "commerce":
      case "pos":
        return isPosUnlocked;
      case "support":
        return isSupportUnlocked;
      case "hrms":
      case "hrm":
        return isHrmsUnlocked;
      default:
        return isCoreActive(coreKey, [coreKey]);
    }
  };

  const visibleTenantSections = useMemo(() => {
    const sortByPriority = (items: TenantNavItem[]): TenantNavItem[] =>
      [...items].sort((a, b) => (a.priority ?? 50) - (b.priority ?? 50));

    const effectiveReportRoles = getEffectiveReportRoles(profile);
    const TENANT_ADMIN_ONLY_PREFIXES = [
      "/tenant/dashboard",
      "/tenant/calendar",
      "/tenant/roles",
      "/tenant/users",
      "/tenant/settings",
      "/tenant/communications",
      "/tenant/billing",
      "/tenant/subscription",
      "/tenant/plan",
      "/tenant/domain",
      "/tenant/domains",
      "/tenant/modules",
      "/tenant/audit-logs",
      "/tenant/activity-logs",
      "/tenant/backups",
      "/backup-restore",
      "/ban-ip-address",
      "/tenant/security",
      "/tenant/sso",
      "/tenant/api-keys",
      "/tenant/addon",
      "/tenant/mail-templates",
      "/tenant/mail-settings",
      "/tenant/integrations",
      "/tenant/whatsapp-onboarding",
      "/tenant/biometric-sync",
      "/tenant/hrm-setup",
      "/tenant/files",
      "/tenant/data",
      "/tenant/onboarding",
      "/tenant/support",
    ];
    const INTEGRATION_ADMIN_ONLY_PREFIXES = [
      "/integrations",
      "/shopify",
      "/google-workspace",
      "/tally-importer",
      "/whatsapp-alerts",
      "/razorpay-gateway",
    ];

    const isPathBlockedForCurrentUser = (rawPath?: string): boolean => {
      if (!rawPath) return false;
      const basePath = rawPath.split("?")[0].replace(/\/+$/, "") || "/";
      if (!isSuperAdmin && isPlatformOnlyRoute(basePath)) {
        return true;
      }
      if (
        !isSuperAdmin &&
        TENANT_ADMIN_ONLY_PREFIXES.some((p) => basePath === p || basePath.startsWith(p + "/"))
      ) {
        return !canAccessTenantAdminRoute(basePath, profile);
      }
      if (
        !isSuperAdmin &&
        !isTenantAdmin &&
        INTEGRATION_ADMIN_ONLY_PREFIXES.some((p) => basePath === p || basePath.startsWith(p + "/"))
      ) {
        return true;
      }
      const addonReq = resolveRouteAddonRequirement(basePath);
      if (addonReq && !isSuperAdmin && !isEntitled(addonReq.addonSlug)) {
        return true;
      }
      if (basePath.startsWith("/smart-reports/")) {
        const reportId = basePath.slice("/smart-reports/".length).split("/")[0];
        if (reportId && !isSuperAdmin && !isTenantAdmin && !isUserAuthorizedForReport(reportId, effectiveReportRoles)) {
          return true;
        }
      }
      return false;
    };

    const filterItems = (items: TenantNavItem[], inAdminOnlySection = false): TenantNavItem[] =>
      sortByPriority(items)
        .map((item): TenantNavItem | null => {
          if (item.superAdminOnly && !isSuperAdmin) {
            return null;
          }
          if ((item.adminOnly || inAdminOnlySection) && !isTenantAdmin && !isSuperAdmin) {
            const delegatedAllowed = Boolean(
              item.path &&
                TENANT_ADMIN_ONLY_PREFIXES.some(
                  (p) =>
                    item.path!.split("?")[0] === p ||
                    item.path!.split("?")[0].startsWith(p + "/")
                ) &&
                canAccessTenantAdminRoute(item.path, profile)
            );
            if (!delegatedAllowed) {
              return null;
            }
          }
          if (item.coreKey && !isCoreUnlockAllowed(item.coreKey)) {
            return null;
          }
          if (item.moduleKey && !isSuperAdmin && !isModuleAllowed(item.moduleKey, profile)) {
            return null;
          }
          if (item.addonSlug && !isSuperAdmin && !isEntitled(item.addonSlug)) {
            return null;
          }
          if (item.permission && !isSuperAdmin && !hasPermission(item.permission, profile)) {
            return null;
          }
          if (
            item.anyPermissions &&
            item.anyPermissions.length > 0 &&
            !isSuperAdmin &&
            !isTenantAdmin &&
            !item.anyPermissions.some((code) => hasPermission(code, profile))
          ) {
            return null;
          }
          if (item.path && isPathBlockedForCurrentUser(item.path)) {
            return null;
          }
          if (item.children && item.children.length > 0) {
            const nextChildren = filterItems(item.children, inAdminOnlySection || Boolean(item.adminOnly));
            if (nextChildren.length === 0 && !item.path) return null;
            return { ...item, children: nextChildren };
          }
          return item;
        })
        .filter((i): i is TenantNavItem => i !== null);

    return TENANT_SIDEBAR_SECTIONS.map((section) => {
      if (section.superAdminOnly && !isSuperAdmin) {
        return null;
      }
      if (section.adminOnly && !isTenantAdmin && !isSuperAdmin && !hasDelegatedTenantAccess) {
        return null;
      }
      if (section.key === "project_management" && !isProjectsUnlocked) {
        return null;
      }
      const nextItems = filterItems(section.items, Boolean(section.adminOnly));
      if (nextItems.length === 0) return null;
      return { ...section, items: nextItems };
    }).filter((s): s is (typeof TENANT_SIDEBAR_SECTIONS)[number] => s !== null);
  }, [
    isProjectsUnlocked,
    isCrmUnlocked,
    isFinanceUnlocked,
    isPosUnlocked,
    isSupportUnlocked,
    isHrmsUnlocked,
    isSuperAdmin,
    isTenantAdmin,
    hasDelegatedTenantAccess,
    profile,
    isEntitled,
  ]);

  const modeScopedTenantSections = useMemo(() => {
    // Full Tenant Admin or API-authorized wildcard mode sees all permission-authorized sections
    const apiSectionKeys = activeRoleOption?.allowedSectionKeys;
    if (
      profileMode === "tenant" ||
      profileMode === "custom" ||
      isTenantAdmin ||
      isSuperAdmin ||
      (Array.isArray(apiSectionKeys) && apiSectionKeys.includes("*"))
    ) {
      return visibleTenantSections;
    }

    const MODE_ALLOWED_SECTIONS: Partial<Record<string, Set<string>>> = {
      pos: new Set(["dashboard", "procurement_inventory", "sales_crm", "reports_analytics"]),
      procurement: new Set(["dashboard", "procurement_inventory", "reports_analytics"]),
      crm: new Set(["dashboard", "sales_crm", "communication_collaboration", "reports_analytics"]),
      finance: new Set(["dashboard", "finance_accounting", "sales_crm", "reports_analytics"]),
      projects: new Set(["dashboard", "work_management", "communication_collaboration", "reports_analytics"]),
      support: new Set(["dashboard", "customer_support", "communication_collaboration"]),
      analytics: new Set(["dashboard", "reports_analytics"]),
    };

    const allowedSectionKeys =
      Array.isArray(apiSectionKeys) && apiSectionKeys.length > 0
        ? new Set(apiSectionKeys)
        : MODE_ALLOWED_SECTIONS[profileMode];
    if (!allowedSectionKeys) {
      return visibleTenantSections;
    }

    return visibleTenantSections
      .filter(
        (section) =>
          allowedSectionKeys.has(section.key) ||
          (hasDelegatedTenantAccess && section.key === "workspace_administration")
      )
      .map((section) => {
        if (section.key === "sales_crm" && profileMode === "pos") {
          const commerceItems = section.items.filter((i) =>
            ["sr_sales_invoice", "sr_quotation", "sr_ecommerce"].includes(i.key)
          );
          return commerceItems.length > 0 ? { ...section, items: commerceItems } : null;
        }
        if (section.key === "sales_crm" && profileMode === "crm") {
          const crmItems = section.items.filter((i) =>
            ["sc_crm", "sr_proposal", "sr_quotation"].includes(i.key)
          );
          return crmItems.length > 0 ? { ...section, items: crmItems } : null;
        }
        if (section.key === "sales_crm" && profileMode === "finance") {
          const billingItems = section.items.filter((i) => ["sr_sales_invoice"].includes(i.key));
          return billingItems.length > 0 ? { ...section, items: billingItems } : null;
        }
        return section;
      })
      .filter((s): s is (typeof visibleTenantSections)[number] => s !== null);
  }, [visibleTenantSections, profileMode, activeRoleOption?.allowedSectionKeys, isTenantAdmin, isSuperAdmin]);

  const [activeTenantSuite] = useTenantSuitePreference();
  const { t: tLocale } = useIndianLocale();

  const tenantDashboardSections = useMemo(
    () => modeScopedTenantSections.filter((s) => s.tier === "dashboard"),
    [modeScopedTenantSections],
  );
  const tenantModuleSections = useMemo(() => {
    const allModules = modeScopedTenantSections.filter((s) => s.tier !== "dashboard");
    const allowedSuiteKeys = getAllowedSectionKeysForSuite(activeTenantSuite);
    if (!allowedSuiteKeys) return allModules;
    const filtered = allModules.filter((s) => allowedSuiteKeys.has(s.key));
    return filtered.length > 0 ? filtered : allModules;
  }, [modeScopedTenantSections, activeTenantSuite]);

  const commonAppsContext = useMemo(
    () => ({
      portal: (isEmployeeOnly
        ? "me"
        : isManagerView
          ? "manager"
          : isHrView
            ? "hr"
            : isTenantAdmin || isSuperAdmin
              ? "tenant"
              : "me") as "tenant" | "hr" | "me" | "manager",
      tenantId: currentTenantId,
      isWorkspaceAdmin: isTenantAdmin || isSuperAdmin,
      isHrAdmin,
      isManager: isManager || showManagerSection,
      permissions: profile?.permissions || [],
      deniedPermissions,
      isAddonActive: (slug: string) => isSuperAdmin || isEntitled(slug),
    }),
    [
      isEmployeeOnly,
      isManagerView,
      isTenantAdmin,
      isSuperAdmin,
      isHrView,
      showManagerSection,
      currentTenantId,
      isHrAdmin,
      isManager,
      profile?.permissions,
      deniedPermissions,
      isEntitled,
    ],
  );

  const handleSelectSidebarRole = (option: WorkspaceRoleOption) => {
    setProfileMode(option.id);
    onCloseMobile();
    navigate({ to: option.route as any });
  };

  const homeRoute = isSuperAdmin && !profile?.tenant_id
    ? "/super"
    : activeRoleOption?.route
      ? activeRoleOption.route
      : profile?.defaultDashboardRoute
        ? profile.defaultDashboardRoute
        : isEmployeeOnly
          ? "/me/dashboard"
          : isTenantAdmin
            ? "/tenant/dashboard"
            : isClientOnly
              ? "/customer/dashboard"
              : isVendorOnly
                ? "/vendor/dashboard"
                : isCashierRole
                  ? "/sales-dashboard"
                  : isStoreManagerRole
                    ? "/pos-dashboard"
                    : isHrAdmin
                      ? "/hr/dashboard"
                      : "/me/dashboard";

  return (
    <aside
      className={cn("sidebar border-r border-border/70 bg-card/95 backdrop-blur-md shadow-2xs", mobileOpen && "opened")}
      id="sidebar"
      data-lenis-prevent="true"
      data-lenis-prevent-wheel="true"
      data-lenis-prevent-touch="true"
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100dvh",
        maxHeight: "100dvh",
        overflow: "hidden",
      }}
      onMouseEnter={() => {
        if ((collapsed || isHoverLayout || effectiveMini) && !ignoreHover) {
          setIsHovered(true);
          document.body.classList.add("expand-menu");
          document.documentElement.classList.add("sidebar-hovered");
          document.querySelector(".main-wrapper")?.classList.add("expand-menu");
        }
      }}
      onMouseLeave={() => {
        setIgnoreHover(false);
        if (collapsed || isHoverLayout || effectiveMini) {
          setIsHovered(false);
          document.body.classList.remove("expand-menu");
          document.documentElement.classList.remove("sidebar-hovered");
          document.querySelector(".main-wrapper")?.classList.remove("expand-menu");
        }
      }}
    >
      {/* Sidebar Logo Header */}
      <div className={cn("sidebar-logo flex items-center h-16 border-b border-border/70 gap-2 bg-card/40", isMini ? "justify-center px-2" : "px-3")}>
        {isMini ? (
          /* Mini Mode Centered Favicon */
          <Link
            to={homeRoute}
            className="flex items-center justify-center size-10 rounded-xl hover:bg-muted/70 transition-colors"
            title={branding.name || "Master HRMS & ERP"}
          >
            <SidebarBrandLogo
              primarySrc={branding.faviconUrl}
              isDark={isDark}
              mini
              alt={branding.name || "Master HRMS"}
              className="size-9 object-contain"
            />
          </Link>
        ) : (
          <>
            {/* Full Brand Logo */}
            <Link
              to={homeRoute}
              className="brand-logo logo flex items-center gap-2 flex-1 min-w-0 overflow-hidden py-1"
              onClick={onCloseMobile}
            >
              <SidebarBrandLogo
                primarySrc={branding.activeLogo || (isDark ? branding.logoDark : branding.logoUrl)}
                isDark={isDark}
                alt={branding.name || "Master HRMS & ERP"}
                className="h-12 max-h-12 w-full max-w-[220px] object-contain object-left"
              />
            </Link>

            {/* Mobile Close X Button */}
            <button
              type="button"
              className="sidebar-close lg:hidden h-11 w-11 min-h-11 min-w-11 rounded-xl flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 cursor-pointer border border-border/70 transition-colors"
              onClick={onCloseMobile}
              aria-label="Close Mobile Menu"
            >
              <i className="ph-bold ph-x text-base"></i>
            </button>
          </>
        )}
      </div>

      {/* Sidenav Scrollable Menu */}
      <div
        className="sidebar-inner custom-scrollbar"
        data-lenis-prevent="true"
        data-lenis-prevent-wheel="true"
        data-lenis-prevent-touch="true"
        onWheel={(e) => {
          e.stopPropagation();
        }}
        style={{
          position: "relative",
          overflowY: "auto",
          overflowX: "hidden",
          height: "calc(100dvh - 64px)",
          maxHeight: "calc(100dvh - 64px)",
          minHeight: 0,
          flex: "1 1 0%",
          overscrollBehaviorY: "contain",
          touchAction: "pan-y",
          WebkitOverflowScrolling: "touch",
        }}
        onClick={(e) => {
          const target = e.target as HTMLElement;
          const anchor = target.closest("a");
          if (anchor && anchor.getAttribute("href") !== "#") {
            onCloseMobile();
          }
        }}
      >
        <nav aria-label="Primary workspace navigation" id="sidebar-menu" className="sidebar-menu">
          {canSwitchProfileMode && !isMini && (
            <WorkspaceRoleSwitcher
              availableModes={availableModes}
              activeMode={profileMode}
              onSelectMode={handleSelectSidebarRole}
              variant="sidebar"
            />
          )}
          <PageTabsMenu onNavigate={onCloseMobile} />
          {isSuperAdmin && !profile?.tenant_id ? (
            <ul>
              <li className="menu-title">
                <span>PLATFORM CONTROL PLANE</span>
              </li>
              <li>
                <Link
                  to="/super"
                  onClick={onCloseMobile}
                  className={cn(currentPath.startsWith("/super") && "active", "text-primary font-semibold")}
                >
                  <i className="ph-duotone ph-shield-check"></i>
                  <span>Super Admin Console</span>
                </Link>
              </li>
              <li className="menu-title">
                <span>CENTRALIZED AUTOMATIONS</span>
              </li>
              <li>
                <Link
                  to="/cronjob"
                  onClick={onCloseMobile}
                  className={cn(currentPath === "/cronjob" && "active")}
                >
                  <i className="ph-duotone ph-clock"></i>
                  <span>Centralized Cron Jobs</span>
                </Link>
              </li>
              <li className="menu-title">
                <span>SHARED PLATFORM WORKFLOWS</span>
              </li>
              <li>
                <Link
                  to="/clear-cache"
                  onClick={onCloseMobile}
                  className={cn(currentPath === "/clear-cache" && "active")}
                >
                  <i className="ph-duotone ph-arrows-clockwise"></i>
                  <span>Clear Cache & Maintenance</span>
                </Link>
              </li>
              <li>
                <Link
                  to="/ai-configuration"
                  onClick={onCloseMobile}
                  className={cn(currentPath === "/ai-configuration" && "active")}
                >
                  <i className="ph-duotone ph-sliders"></i>
                  <span>AI Engine Configuration</span>
                </Link>
              </li>
              <li>
                <Link
                  to="/ai-settings"
                  onClick={onCloseMobile}
                  className={cn(currentPath === "/ai-settings" && "active")}
                >
                  <i className="ph-duotone ph-gear"></i>
                  <span>AI API Credentials</span>
                </Link>
              </li>
            </ul>
          ) : isClientOnly ? (
            <ul>
              <li className="menu-title">
                <span>ROLE: CUSTOMER PORTAL</span>
              </li>
              {visibleCustomerSections.map((section) => (
                <Fragment key={section.key}>
                  <li className="menu-title">
                    <span>{section.title.toUpperCase()}</span>
                  </li>
                  {renderTenantNavItems(section.items, 0)}
                </Fragment>
              ))}
            </ul>
          ) : isVendorOnly ? (
            <ul>
              <li className="menu-title">
                <span>ROLE: VENDOR PORTAL</span>
              </li>
              {VENDOR_SIDEBAR_SECTIONS.map((section) => (
                <Fragment key={section.key}>
                  <li className="menu-title">
                    <span>{section.title.toUpperCase()}</span>
                  </li>
                  {renderTenantNavItems(section.items, 0)}
                </Fragment>
              ))}
            </ul>
          ) : isManagerView ? (
            <ul>
              <li className="menu-title">
                <span>MANAGER WORKSPACE</span>
              </li>
              <li>
                <Link
                  to="/me/team"
                  onClick={onCloseMobile}
                  className={cn(currentPath === "/me/team" && "active")}
                >
                  <i className="ph-duotone ph-users-four"></i>
                  <span>My Team & Reports</span>
                </Link>
              </li>
              <li>
                <Link
                  to="/manager-hub"
                  onClick={onCloseMobile}
                  className={cn(
                    (currentPath === "/manager-hub" ||
                      currentPath.startsWith("/manager-hub/") ||
                      currentPath === "/me/team/hub" ||
                      currentPath.startsWith("/me/team/hub/")) &&
                      "active"
                  )}
                >
                  <i className="ph-duotone ph-gauge"></i>
                  <span>Manager Command Hub</span>
                </Link>
              </li>
              <li>
                <Link
                  to="/me/approvals"
                  onClick={onCloseMobile}
                  className={cn((currentPath === "/me/approvals" || currentPath.startsWith("/me/approvals/")) && "active")}
                >
                  <i className="ph-duotone ph-check-circle"></i>
                  <span>Team Approvals</span>
                </Link>
              </li>
              <li>
                <Link
                  to="/me/leave/team-calendar"
                  onClick={onCloseMobile}
                  className={cn(
                    (currentPath === "/me/leave/team-calendar" ||
                      currentPath.startsWith("/me/leave/team-calendar/")) &&
                      "active"
                  )}
                >
                  <i className="ph-duotone ph-calendar-blank"></i>
                  <span>Team Absence Calendar</span>
                </Link>
              </li>
              <CommonAppsNavigation
                context={commonAppsContext}
                currentPath={currentPath}
                isMini={isMini}
                openMenus={openMenus}
                onToggleSubmenu={toggleSubmenu}
                onNavigate={onCloseMobile}
              />
              {filteredEmployeeSidebar.slice(1).map((section) => (
                <Fragment key={`mgr-${section.label}`}>
                  <li className="menu-title">
                    <span>{section.label.toUpperCase()}</span>
                  </li>
                  {section.children?.map((item) => {
                    if (!item.path) return null;
                    const isActive =
                      currentPath === item.path ||
                      (item.path !== "/me" && item.path !== "/me/dashboard" && currentPath.startsWith(item.path + "/"));
                    return (
                      <li key={`mgr-${item.path}`}>
                        <Link
                          to={item.path}
                          onClick={onCloseMobile}
                          className={cn(isActive && "active")}
                        >
                          <i className={cn("ph-duotone", item.icon || "ph-circle")}></i>
                          <span>{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </Fragment>
              ))}
            </ul>
          ) : isEmployeeOnly ? (
            <ul>
              {filteredEmployeeSidebar.slice(0, 1).map((section) => (
                <Fragment key={section.label}>
                  <li className="menu-title">
                    <span>{section.label.toUpperCase()}</span>
                  </li>
                  {section.children?.map((item) => {
                    if (item.children && item.children.length > 0) {
                      const menuKey =
                        EMPLOYEE_SUBMENU_KEY_MAP[item.label] ||
                        `me_${item.label.toLowerCase().replace(/[^a-z0-9]/g, "_")}`;
                      const isOpen = openMenus[menuKey] ?? false;
                      const isSubActive = item.children.some(
                        (c) =>
                          c.path &&
                          (currentPath === c.path ||
                            (c.path !== "/me" &&
                              c.path !== "/me/dashboard" &&
                              currentPath.startsWith(c.path + "/")))
                      );
                      const iconClass = item.icon || "ph-folder";

                      return (
                        <li key={item.label} className="submenu">
                          <a
                            href="#"
                            onClick={(e) => {
                              e.preventDefault();
                              toggleSubmenu(menuKey);
                            }}
                            className={cn(
                              "cursor-pointer",
                              isOpen && "subdrop",
                              isSubActive && "active"
                            )}
                          >
                            <i className={cn("ph-duotone", iconClass)}></i>
                            <span>
                              {resolveSidebarLocaleLabel(item.path, item.label, tLocale)}
                            </span>
                            <span className="menu-arrow"></span>
                          </a>
                          <ul style={{ display: !isMini && isOpen ? "block" : "none" }}>
                            {item.children.map((child) => {
                              const currentPathClean = currentPath.split("?")[0];
                              const activeTabParam = currentProjectTab || null;
                              const hasExactChildMatch = Boolean(
                                item.children?.some(
                                  (c) =>
                                    c.path &&
                                    (isTenantNavPathActive(c.path, currentPathClean, activeTabParam) ||
                                      currentPath === c.path)
                                )
                              );
                              const isChildActive =
                                child.path &&
                                (child.path.includes("?")
                                  ? isTenantNavPathActive(child.path, currentPathClean, activeTabParam)
                                  : (!activeTabParam && (currentPathClean === child.path || currentPath === child.path)) ||
                                    (!hasExactChildMatch &&
                                      child.path !== "/me" &&
                                      child.path !== "/me/dashboard" &&
                                      currentPath.startsWith(child.path + "/")));
                                return (
                                  <li key={child.path || child.label}>
                                    <Link
                                      to={child.path!}
                                      onClick={onCloseMobile}
                                      className={cn(isChildActive && "active")}
                                    >
                                      <span className="truncate flex-1">{child.label}</span>
                                      {child.addonSlug && (
                                        <>
                                          {" "}
                                          <span className="sidebar-addon-pill">Add-on</span>
                                        </>
                                      )}
                                    </Link>
                                  </li>
                                );
                              })}
                            </ul>
                          </li>
                        );
                      }

                      const isActive =
                        item.path &&
                        (currentPath === item.path ||
                          (item.path === "/me/dashboard" && currentPath === "/me") ||
                          (item.path !== "/me" &&
                            item.path !== "/me/dashboard" &&
                            currentPath.startsWith(item.path + "/")));
                      const iconClass = item.icon || "ph-circle";

                      return (
                        <li key={item.path || item.label}>
                          <Link
                            to={item.path!}
                            onClick={onCloseMobile}
                            className={cn(isActive && "active")}
                          >
                            <i className={cn("ph-duotone", iconClass)}></i>
                            <span>
                              {resolveSidebarLocaleLabel(item.path, item.label, tLocale)}
                            </span>
                            {item.addonSlug && (
                              <>
                                {" "}
                                <span className="sidebar-addon-pill">Add-on</span>
                              </>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                </Fragment>
              ))}
              <CommonAppsNavigation
                context={commonAppsContext}
                currentPath={currentPath}
                isMini={isMini}
                openMenus={openMenus}
                onToggleSubmenu={toggleSubmenu}
                onNavigate={onCloseMobile}
              />
              {filteredEmployeeSidebar.slice(1).map((section) => (
                <Fragment key={section.label}>
                  <li className="menu-title">
                    <span>{section.label.toUpperCase()}</span>
                  </li>
                  {section.children?.map((item) => {
                    if (item.children && item.children.length > 0) {
                      const menuKey =
                        EMPLOYEE_SUBMENU_KEY_MAP[item.label] ||
                        `me_${item.label.toLowerCase().replace(/[^a-z0-9]/g, "_")}`;
                      const isOpen = openMenus[menuKey] ?? false;
                      const isSubActive = item.children.some(
                        (c) =>
                          c.path &&
                          (currentPath === c.path ||
                            (c.path !== "/me" &&
                              c.path !== "/me/dashboard" &&
                              currentPath.startsWith(c.path + "/")))
                      );
                      const iconClass = item.icon || "ph-folder";

                      return (
                        <li key={item.label} className="submenu">
                          <a
                            href="#"
                            onClick={(e) => {
                              e.preventDefault();
                              toggleSubmenu(menuKey);
                            }}
                            className={cn(
                              "cursor-pointer",
                              isOpen && "subdrop",
                              isSubActive && "active"
                            )}
                          >
                            <i className={cn("ph-duotone", iconClass)}></i>
                            <span>
                              {resolveSidebarLocaleLabel(item.path, item.label, tLocale)}
                            </span>
                            <span className="menu-arrow"></span>
                          </a>
                          <ul style={{ display: !isMini && isOpen ? "block" : "none" }}>
                            {item.children.map((child) => {
                              const currentPathClean = currentPath.split("?")[0];
                              const activeTabParam = currentProjectTab || null;
                              const hasExactChildMatch = Boolean(
                                item.children?.some(
                                  (c) =>
                                    c.path &&
                                    (isTenantNavPathActive(c.path, currentPathClean, activeTabParam) ||
                                      currentPath === c.path)
                                )
                              );
                              const isChildActive =
                                child.path &&
                                (child.path.includes("?")
                                  ? isTenantNavPathActive(child.path, currentPathClean, activeTabParam)
                                  : (!activeTabParam && (currentPathClean === child.path || currentPath === child.path)) ||
                                    (!hasExactChildMatch &&
                                      child.path !== "/me" &&
                                      child.path !== "/me/dashboard" &&
                                      currentPath.startsWith(child.path + "/")));
                                return (
                                  <li key={child.path || child.label}>
                                    <Link
                                      to={child.path!}
                                      onClick={onCloseMobile}
                                      className={cn(isChildActive && "active")}
                                    >
                                      <span className="truncate flex-1">{child.label}</span>
                                      {child.addonSlug && (
                                        <>
                                          {" "}
                                          <span className="sidebar-addon-pill">Add-on</span>
                                        </>
                                      )}
                                    </Link>
                                  </li>
                                );
                              })}
                            </ul>
                          </li>
                        );
                      }

                      const isActive =
                        item.path &&
                        (currentPath === item.path ||
                          (item.path === "/me/dashboard" && currentPath === "/me") ||
                          (item.path !== "/me" &&
                            item.path !== "/me/dashboard" &&
                            currentPath.startsWith(item.path + "/")));
                      const iconClass = item.icon || "ph-circle";

                      return (
                        <li key={item.path || item.label}>
                          <Link
                            to={item.path!}
                            onClick={onCloseMobile}
                            className={cn(isActive && "active")}
                          >
                            <i className={cn("ph-duotone", iconClass)}></i>
                            <span>
                              {resolveSidebarLocaleLabel(item.path, item.label, tLocale)}
                            </span>
                            {item.addonSlug && (
                              <>
                                {" "}
                                <span className="sidebar-addon-pill">Add-on</span>
                              </>
                            )}
                          </Link>
                        </li>
                      );
                  })}
                </Fragment>
              ))}

            </ul>
          ) : isHrView ? (
            <ul>
              {renderHrMenuSections(filteredHrSidebar.slice(0, 1), "hrpanel")}
              <CommonAppsNavigation
                context={commonAppsContext}
                currentPath={currentPath}
                isMini={isMini}
                openMenus={openMenus}
                onToggleSubmenu={toggleSubmenu}
                onNavigate={onCloseMobile}
              />
              {renderHrMenuSections(filteredHrSidebar.slice(1), "hrpanel")}
            </ul>
          ) : (
            <ul>
              {/* ===================== SECTION 1: DASHBOARD ===================== */}
              {tenantDashboardSections.map((section) => (
                <Fragment key={section.key}>
                  <li className="menu-title">
                    <span>{section.title.toUpperCase()}</span>
                  </li>
                  {renderTenantNavItems(section.items, 0)}
                </Fragment>
              ))}

              {/* ===================== SECTION 2: APPS ===================== */}
              <CommonAppsNavigation
                context={commonAppsContext}
                currentPath={currentPath}
                isMini={isMini}
                openMenus={openMenus}
                onToggleSubmenu={toggleSubmenu}
                onNavigate={onCloseMobile}
              />

              {/* ===================== SECTION 3: BUSINESS MODULES ===================== */}
              {tenantModuleSections.map((section) => (
                <Fragment key={section.key}>
                  <li className="menu-title">
                    <span>{section.title.toUpperCase()}</span>
                  </li>
                  {renderTenantNavItems(section.items, 0)}
                </Fragment>
              ))}

            {/* Super Admin Platform Operations (STRICTLY HIDDEN for Tenant Admin) */}
            {isSuperAdmin && (
              <>
                <li className="menu-title">
                  <span>PLATFORM CONTROL PLANE</span>
                </li>
                <li>
                  <Link
                    to="/ban-ip-address"
                    onClick={onCloseMobile}
                    className={cn(currentPath === "/ban-ip-address" && "active")}
                  >
                    <i className="ph-duotone ph-shield-warning"></i>
                    <span>Ban IP Address</span>
                  </Link>
                </li>
                <li>
                  <Link
                    to="/clear-cache"
                    onClick={onCloseMobile}
                    className={cn(currentPath === "/clear-cache" && "active")}
                    title="Clear Cache & Maintenance"
                    aria-label="Clear Cache and Maintenance"
                  >
                    <i className="ph-duotone ph-broom" aria-hidden="true"></i>
                    <span>System Cache</span>
                  </Link>
                </li>
                <li>
                  <Link
                    to="/cronjob"
                    onClick={onCloseMobile}
                    className={cn(currentPath === "/cronjob" && "active")}
                  >
                    <i className="ph-duotone ph-clock-counter-clockwise"></i>
                    <span>Cronjob Management</span>
                  </Link>
                </li>
                <li>
                  <Link
                    to="/super"
                    onClick={onCloseMobile}
                    className={cn(
                      "text-primary font-semibold",
                      currentPath.startsWith("/super") && "active"
                    )}
                  >
                    <i className="ph-duotone ph-shield-check"></i>
                    <span>Super Admin Console</span>
                  </Link>
                </li>
              </>
            )}
          </ul>
          )}
        </nav>
      </div>
    </aside>
  );
}

