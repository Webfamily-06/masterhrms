'use client';
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { Link, useNavigate } from "@/src/lib/router-compat";
import { useEffect, useRef, useState } from "react";
import { DreamsSidebar } from "@/components/dreams-sidebar";
import { useSession, useCurrentProfile, SESSION_USER_QUERY_KEY } from "@/lib/session";
import { useWorkspaceBootstrap } from "@/hooks/use-workspace-bootstrap";
import { useWorkspaceSubscription } from "@/hooks/use-workspace-subscription";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Loader2,
  User,
  ShieldCheck,
  Settings,
  CreditCard,
  LogOut,
  Building2,
  Sparkles,
  Lock,
  Compass,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { api, clearToken, setToken, getAuthToken } from "@/lib/api";
import { extractRolesFromToken } from "@/lib/auth-navigation";
import {
  resolveTenantSubdomainOrigin,
  isTenantSubdomainReachable,
  isTenantWorkspaceHost,
  resolvePlatformRootOrigin,
} from "@/lib/platform-domain";
import { toast } from "sonner";
import { useAppConfig } from "@/lib/useAppConfig";
import { useTenantBranding } from "@/lib/useTenantBranding";
import {
  isSuperAdminUser,
  isSharedRoute,
  isPlatformOnlyRoute,
  isWorkspaceAdminUser,
  isHrAdminUser,
  isModuleAllowed,
  hasPermission,
  hasAnyPermission,
  hasMappedManagementAccess,
  resolveHrRouteRequiredPermissions,
  canAccessTenantAdminRoute,
  hasAnyDelegatedTenantAdminPermission,
} from "@/lib/permissions";
import {
  CUSTOMER_ALLOWED_PREFIXES,
  VENDOR_ALLOWED_PREFIXES,
} from "@/nav/partner-sidebars";
import { cn } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type ResolvedCoreModuleState } from "@/lib/core-modules";
import { useNavigationResolver, resolveRouteAddonRequirement } from "@/lib/navigation-resolver";
import { CommonAppRouteGuard } from "@/components/navigation/common-apps-navigation";
import { useWorkspaceProfileMode, type WorkspaceRoleOption } from "@/lib/profile-mode";
import { WorkspaceRoleSwitcher } from "@/components/navigation/WorkspaceRoleSwitcher";
import { launchGuidedProductTour } from "@/components/onboarding/GuidedProductTour";
import { TenantSuiteSwitcher, type TenantSuiteKey } from "@/components/layout/TenantSuiteSwitcher";
import { IndianLocaleSwitcher } from "@/components/layout/IndianLocaleSwitcher";

// M-P1-27: Lazy-load heavy global drawers, modals & infrequent views so non-open modals never bloat initial route JS
const GuidedProductTour = dynamic(
  () => import("@/components/onboarding/GuidedProductTour").then((m) => m.GuidedProductTour),
  { ssr: false }
);
const RealtimeNotificationDrawer = dynamic(
  () => import("@/components/realtime-notification-drawer").then((m) => m.RealtimeNotificationDrawer),
  { ssr: false }
);
const RetailHeaderTools = dynamic(
  () => import("@/components/layout/retail-header-tools").then((m) => m.RetailHeaderTools),
  { ssr: false }
);
const AICopilotWidget = dynamic(
  () => import("@/components/ai-copilot-widget").then((m) => m.AICopilotWidget),
  { ssr: false }
);
const HrSuperAgentPanel = dynamic(
  () => import("@/components/ai/hr-super-agent-panel").then((m) => m.HrSuperAgentPanel),
  { ssr: false }
);
const WorkspaceCommandDialog = dynamic(
  () => import("@/components/layout/WorkspaceCommandDialog").then((m) => m.WorkspaceCommandDialog),
  { ssr: false }
);
const PlatformBroadcastBanner = dynamic(
  () => import("@/components/layout/PlatformBroadcastBanner").then((m) => m.PlatformBroadcastBanner),
  { ssr: false }
);
const CommonFlowHost = dynamic(
  () => import("@/common-flows/CommonFlowHost").then((m) => m.CommonFlowHost),
  { ssr: false }
);
const WorkspaceUnavailableView = dynamic(
  () => import("@/components/workspace-unavailable-view").then((m) => m.WorkspaceUnavailableView),
  { ssr: false }
);
const AccessDenied = dynamic(
  () => import("@/components/access-denied").then((m) => m.AccessDenied),
  { ssr: false }
);
const SuspendedAccountView = dynamic(
  () => import("@/components/subscription/suspended-account-view").then((m) => m.SuspendedAccountView),
  { ssr: false }
);
const ExpiredSubscriptionView = dynamic(
  () => import("@/components/subscription/expired-subscription-view").then((m) => m.ExpiredSubscriptionView),
  { ssr: false }
);
const SubscriptionWarningPopup = dynamic(
  () => import("@/components/subscription/subscription-warning-popup").then((m) => m.SubscriptionWarningPopup),
  { ssr: false }
);
const SubscriptionFooterBar = dynamic(
  () => import("@/components/subscription/subscription-footer-bar").then((m) => m.SubscriptionFooterBar),
  { ssr: false }
);
const AddonNotInstalled = dynamic(
  () => import("@/components/addon-not-installed").then((m) => m.AddonNotInstalled),
  { ssr: false }
);
const CoreModuleLockedView = dynamic(
  () => import("@/components/core-module-guard").then((m) => m.CoreModuleLockedView),
  { ssr: false }
);

const CRM_ROUTE_PREFIXES = [
  "/crm",
  "/crm-dashboard",
  "/deals-dashboard",
  "/leads-dashboard",
  "/contacts",
  "/companies",
  "/proposals",
  "/pipeline",
  "/campaigns",
];

const POS_ROUTE_PREFIXES = [
  "/pos",
  "/pos-dashboard",
  "/inventory-dashboard",
  "/products",
  "/purchases",
  "/transfers",
  "/adjustments",
  "/suppliers",
  "/store",
  "/returns",
];

const FINANCE_ROUTE_PREFIXES = [
  "/accounting",
  "/finance-dashboard",
  "/invoices",
  "/recurring-invoices",
  "/budgets",
  "/taxes",
  "/currencies",
];

const HRMS_ADMIN_ROUTE_PREFIXES = [
  "/hr",
  "/hrm-dashboard",
  "/payroll-dashboard",
  "/recruitment-dashboard",
  "/learning-analytics",
  "/asset-dashboard",
  "/it-admin-dashboard",
  "/biometric",
  "/biometric-sync",
];

const PROJECTS_ROUTE_PREFIXES = [
  "/projects",
  "/projects/portfolio",
  "/projects/workload",
  "/projects/capacity",
  "/projects/templates",
  "/addons/projects",
  "/me/projects",
  "/customer/projects",
  "/tasks",
  "/task-board",
  "/project",
  "/project-dashboard",
  "/project-report",
  "/timesheets",
  "/milestones",
  "/resource-allocation",
  "/project-analytics",
];

const SUPPORT_ROUTE_PREFIXES = [
  "/support-dashboard",
  "/help-desk-dashboard",
  "/tickets",
  "/knowledge-base",
  "/sla-management",
  "/support",
  "/helpdesk",
  "/me/support",
];

function isPathMatchingPrefixes(pathname: string, prefixes: string[]) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

// Track known-broken remote logo URLs (e.g., stale /uploads/branding/*) so every shell slot skips them immediately
const FAILED_BRAND_LOGO_URLS = new Set<string>();

function WorkspaceBrandLogo({
  primarySrc,
  isDark,
  alt,
  className,
}: {
  primarySrc?: string | null;
  isDark: boolean;
  alt: string;
  className: string;
}) {
  const defaultSrc = isDark ? "/white-logo.webp" : "/logo.webp";
  const alternateSrc = isDark ? "/logo.webp" : "/white-logo.webp";
  const candidates = Array.from(
    new Set([primarySrc, defaultSrc, alternateSrc].filter((s): s is string => Boolean(s && s.trim())))
  );

  const [step, setStep] = useState<number>(() => {
    const firstValid = candidates.findIndex((url) => !FAILED_BRAND_LOGO_URLS.has(url));
    return firstValid >= 0 ? firstValid : candidates.length;
  });
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Reset step cleanly whenever primarySrc or theme mode changes
  useEffect(() => {
    const firstValid = candidates.findIndex((url) => !FAILED_BRAND_LOGO_URLS.has(url));
    setStep(firstValid >= 0 ? firstValid : candidates.length);
  }, [primarySrc, isDark]);

  // Recover if an image failed prior to hydration (complete && naturalWidth === 0)
  useEffect(() => {
    const el = imgRef.current;
    if (!el) return;
    if (el.complete && el.naturalWidth === 0) {
      const currentUrl = candidates[step];
      if (currentUrl) FAILED_BRAND_LOGO_URLS.add(currentUrl);
      setStep((prev) => prev + 1);
    }
  }, [step, primarySrc, isDark]);

  const currentSrc = candidates[step];

  if (!currentSrc) {
    return (
      <span
        className="inline-flex items-center gap-1.5 font-bold tracking-tight text-sm text-foreground select-none"
        aria-label={alt}
      >
        <svg
          width="24"
          height="24"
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
        <span className="truncate max-w-[140px]">{alt}</span>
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
        FAILED_BRAND_LOGO_URLS.add(currentSrc);
        setStep((prev) => prev + 1);
      }}
    />
  );
}

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  // M-P2-05/Bootstrap: Fetch /api/v1/workspace/bootstrap once and seed TanStack Query caches gracefully
  const { data: bootstrapData } = useWorkspaceBootstrap({ forceCheck: true });
  const { data: profile, isLoading, error: profileError, refetch: reloadProfile } = useCurrentProfile(undefined, { required: true });
  const { loading } = useSession({ required: true });
  const { branding, isDark } = useTenantBranding();
  const { appConfig } = useAppConfig();
  const navigate = useNavigate();
  // Use usePathname() directly so ?tab= query changes never re-render WorkspaceShell (avoids top-level useSearchParams subscription)
  const path = usePathname() || "/";

  const activeToken = typeof window !== "undefined" ? getAuthToken() : "";
  const tokenClaims = extractRolesFromToken(activeToken);
  const isSuperImpersonating = Boolean(
    profile?.isImpersonating ||
      tokenClaims.isImpersonating ||
      (typeof window !== "undefined" && sessionStorage.getItem("hrms_impersonation_active") === "super")
  );
  const isTenantImpersonating = Boolean(
    !isSuperImpersonating &&
      (profile?.impersonationType === "tenant_admin" ||
        (typeof window !== "undefined" && sessionStorage.getItem("hrms_impersonation_active") === "tenant"))
  );
  const anyImpersonating = isSuperImpersonating || isTenantImpersonating;

  const userRoles = profile?.roles || [];
  const isSuperAdmin = isSuperAdminUser(profile);
  const isWorkspaceAdmin = isWorkspaceAdminUser(profile);
  const isHrAdmin = isHrAdminUser(profile);
  const normalizedUserRoles = userRoles.map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
  const isTenantAdmin =
    isWorkspaceAdmin ||
    normalizedUserRoles.some((r) =>
      ["admin", "administrator", "tenantadmin", "workspaceadmin", "organizationadmin", "companyadmin", "owner"].includes(r)
    );
  const hasDelegatedTenantAccess = hasAnyDelegatedTenantAdminPermission(profile);
  const hasManagementAccess = hasMappedManagementAccess(profile) || hasDelegatedTenantAccess;
  const isAdminOrSuper = isSuperAdmin || isWorkspaceAdmin || isHrAdmin || userRoles.some((r) =>
    ["admin", "administrator", "super_admin", "tenant_admin", "company_admin", "companyadmin", "hr_admin", "hr_manager", "hr"].includes(r)
  );
  const isManager = userRoles.includes("manager");
  const isRecruiter = normalizedUserRoles.some((r) => ["recruiter", "talentacquisition", "recruitmentmanager"].includes(r));
  const isPayrollRole = normalizedUserRoles.some((r) => ["payroll", "payrolladmin", "payrollmanager", "financepayroll"].includes(r));
  const isClientOnly =
    (normalizedUserRoles.includes("client") || normalizedUserRoles.includes("customer")) &&
    !isAdminOrSuper &&
    !hasManagementAccess;
  const isVendorOnly =
    (normalizedUserRoles.includes("vendor") || normalizedUserRoles.includes("supplier")) &&
    !isAdminOrSuper &&
    !hasManagementAccess &&
    !isClientOnly;
  const hasApiDomainModes = Boolean(
    Array.isArray(profile?.workspaceModes) &&
      profile.workspaceModes.some((m) => !m.isEmployeeSelfService && m.id !== "manager")
  );
  const isEmployeeOnly =
    !isClientOnly &&
    !isVendorOnly &&
    !hasApiDomainModes &&
    (userRoles.includes("employee") || isManager) &&
    !isAdminOrSuper &&
    !isRecruiter &&
    !isPayrollRole &&
    !hasManagementAccess;

  const wsRoleLower = String(profile?.workspaceRole?.name || "").toLowerCase().trim();
  const isCashierRole =
    wsRoleLower === "cashier" ||
    wsRoleLower.includes("cashier") ||
    normalizedUserRoles.includes("cashier");
  const isStoreManagerRole =
    wsRoleLower === "store manager" ||
    wsRoleLower.includes("store manager") ||
    normalizedUserRoles.includes("storemanager");

  type ExtendedWorkspaceProfile = NonNullable<typeof profile> & {
    tenant?: { enabledModules?: string[]; isOnboarded?: boolean };
    coreModules?: ResolvedCoreModuleState[];
    hasDirectReports?: boolean;
    directReportsCount?: number;
    hasManagerDelegation?: boolean;
  };
  const extProfile = profile as ExtendedWorkspaceProfile | null | undefined;

  // Phase 3b: Detect Read-Only Alumni Mode from bootstrap / auth-me / employee status / API 403 ALUMNI_READ_ONLY
  const [alumniReadOnlyFromApi, setAlumniReadOnlyFromApi] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onForbidden = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      const msg = String(detail?.message || "").toLowerCase();
      if (msg.includes("alumni") || msg.includes("alumni_read_only")) {
        setAlumniReadOnlyFromApi(true);
      }
    };
    window.addEventListener("auth:forbidden", onForbidden);
    return () => window.removeEventListener("auth:forbidden", onForbidden);
  }, []);

  const rawSessionUser = qc.getQueryData<any>(SESSION_USER_QUERY_KEY) || null;
  const bootstrapUser = bootstrapData?.user || rawSessionUser || null;
  const resolvedEmployeeStatus = String(
    bootstrapUser?.employee?.status ??
      bootstrapUser?.employeeStatus ??
      bootstrapUser?.profile?.employeeStatus ??
      (Array.isArray(bootstrapUser?.employees) ? bootstrapUser.employees[0]?.status : "") ??
      ""
  )
    .toLowerCase()
    .trim();

  const hasAlumniRoleOrFlag =
    normalizedUserRoles.some((r) => ["alumni", "alumnireadonly", "exemployee"].includes(r)) ||
    wsRoleLower === "alumni" ||
    wsRoleLower.includes("alumni") ||
    Boolean(
      bootstrapUser?.isAlumni ||
        bootstrapUser?.alumniMode ||
        bootstrapUser?.alumniPortalOnly ||
        bootstrapUser?.profile?.isAlumni
    ) ||
    resolvedEmployeeStatus === "terminated" ||
    resolvedEmployeeStatus === "exited" ||
    alumniReadOnlyFromApi;

  const isAlumniMode = Boolean(
    profile?.tenant_id &&
      !isAdminOrSuper &&
      !isSuperImpersonating &&
      !isClientOnly &&
      !isVendorOnly &&
      hasAlumniRoleOrFlag
  );

  // Dynamic role-based workspace switcher (Tenant ⇄ Employee, HR ⇄ Employee, POS/CRM/Manager/Custom ⇄ Employee, etc.)
  const {
    profileMode,
    setProfileMode,
    availableModes,
    activeRoleOption,
    canSwitchMode: canSwitchProfileMode,
  } = useWorkspaceProfileMode(path, profile, {
    isSuperImpersonating,
    isAlumniMode,
  });
  const isEmployeeViewMode = isEmployeeOnly || (canSwitchProfileMode && profileMode === "employee");

  // Global HR Super Agent Copilot Drawer visibility (BOTH HR Admins AND Active Employees across all workspace pages)
  const canUseHrCopilot = Boolean(
    profile?.tenant_id &&
      !isClientOnly &&
      !isVendorOnly &&
      !isAlumniMode &&
      (!isSuperAdmin || isSuperImpersonating)
  );

  function handleSwitchProfileMode(option: WorkspaceRoleOption) {
    if (!canSwitchProfileMode) return;
    setProfileMode(option.id);
    toast.success(`Switched to ${option.label}`);
    navigate({ to: option.route as any });
  }

  const enabledModules = profile?.enabledModules || extProfile?.tenant?.enabledModules || [];
  const coreModulesList: ResolvedCoreModuleState[] = extProfile?.coreModules || [];
  const coreModuleMap = new Map<string, ResolvedCoreModuleState>(
    coreModulesList.map((m) => [m.key, m])
  );

  const isCoreActive = (coreKey: string, legacyAliases: string[]) => {
    if (isSuperAdmin) return true;
    const state = coreModuleMap.get(coreKey);
    if (state) return Boolean(state.effectiveEnabled);
    if (coreKey === "hrms" && enabledModules.length === 0) return true;
    return enabledModules.includes(coreKey) || legacyAliases.some((a) => enabledModules.includes(a));
  };

  const isPosEntitled = isCoreActive("commerce", ["pos", "product_pos", "inventory", "ecommerce"]);
  const canAccessPos = isPosEntitled && (isModuleAllowed("pos", profile) || hasPermission("pos.terminal.view", profile) || hasPermission("pos.dashboard.view", profile));

  const isFinanceEntitled = isCoreActive("finance", ["accounting", "finance", "product_finance"]);

  const isCrmEntitled = isCoreActive("crm", ["crm", "product_crm"]);

  const isHrmsEntitled = isCoreActive("hrms", ["hrm", "hrms", "product_hrms"]);

  const isProjectsEntitled = isCoreActive("projects", ["projects", "project", "product_projects"]);
  const isSupportEntitled = isCoreActive("support", ["support", "helpdesk"]);

  const isCrmRoute = isPathMatchingPrefixes(path, CRM_ROUTE_PREFIXES);
  const isPosRoute = isPathMatchingPrefixes(path, POS_ROUTE_PREFIXES);
  const isFinanceRoute = isPathMatchingPrefixes(path, FINANCE_ROUTE_PREFIXES);
  const isHrmsAdminRoute = isPathMatchingPrefixes(path, HRMS_ADMIN_ROUTE_PREFIXES);
  const isProjectsRoute = isPathMatchingPrefixes(path, PROJECTS_ROUTE_PREFIXES);
  const isSupportRoute = isPathMatchingPrefixes(path, SUPPORT_ROUTE_PREFIXES);

  const { isEntitled, isLoading: isEntitlementsLoading, filterSearchItems } = useNavigationResolver();
  const routeAddonRequirement = resolveRouteAddonRequirement(path);
  const isIntegrationConfigRoute = isPathMatchingPrefixes(path, [
    "/integrations",
    "/shopify",
    "/google-workspace",
    "/tally-importer",
    "/whatsapp-alerts",
    "/razorpay-gateway",
  ]);
  const isTenantAdminOnlyRoute = isPathMatchingPrefixes(path, [
    "/tenant/calendar",
    "/tenant/roles",
    "/tenant/users",
    "/tenant/settings",
    "/tenant/communications",
    "/tenant/integrations",
    "/tenant/support",
    "/tenant/onboarding",
    "/onboarding",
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
    "/tenant/hrm-setup",
    "/tenant/data",
    "/tenant/files",
    "/tenant/whatsapp-onboarding",
    "/tenant/biometric-sync",
    "/tenant/dashboard",
  ]);
  const isTenantAdminAuthorized = canAccessTenantAdminRoute(path, profile);

  // P1-RBAC-008: Enforce route-level RBAC on /hr/* routes for non-ESS custom roles and explicit DENY overrides
  const hrRouteRequiredPerms = resolveHrRouteRequiredPermissions(path);
  const isHrRouteDenied = Boolean(
    hrRouteRequiredPerms &&
      !isSuperAdmin &&
      !hasAnyPermission(hrRouteRequiredPerms, profile) &&
      !(
        isPayrollRole &&
        (profile?.permissions || []).length === 0 &&
        (path === "/payroll-dashboard" || path === "/hr/payroll" || path.startsWith("/hr/payroll/")) &&
        !(profile?.deniedPermissions || []).length
      ) &&
      !(
        isRecruiter &&
        (profile?.permissions || []).length === 0 &&
        (path === "/recruitment-dashboard" || path === "/hr/recruitment" || path.startsWith("/hr/recruitment/")) &&
        !(profile?.deniedPermissions || []).length
      )
  );

  const homeRoute = isSuperAdmin && !profile?.tenant_id
    ? "/super"
    : activeRoleOption?.route
      ? activeRoleOption.route
      : profile?.defaultDashboardRoute
        ? profile.defaultDashboardRoute
        : isEmployeeViewMode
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
                  : isRecruiter && !isHrAdmin && !isTenantAdmin && !hasManagementAccess
                    ? "/hr/recruitment"
                    : isPayrollRole && !isHrAdmin && !isTenantAdmin && !hasManagementAccess
                      ? "/hr/payroll"
                      : hasPermission("tenant.dashboard.view", profile)
                        ? "/tenant/dashboard"
                        : isHrAdmin
                          ? "/hr/dashboard"
                          : isPosEntitled && hasPermission("pos.dashboard.view", profile)
                            ? "/pos-dashboard"
                            : isCrmEntitled && hasPermission("crm.dashboard.view", profile)
                              ? "/crm-dashboard"
                              : isFinanceEntitled && hasPermission("finance.dashboard.view", profile)
                                ? "/finance-dashboard"
                                : isHrmsEntitled
                                  ? "/hr/dashboard"
                                  : "/me/dashboard";
  const isPlatformOrShared = isPlatformOnlyRoute(path) || isSharedRoute(path);

  const { data: subscription, isLoading: isSubLoading, refetch: reloadSubscription } = useWorkspaceSubscription({
    tenantId: profile?.tenant_id,
    enabled: !!profile?.tenant_id && !isSuperAdmin,
  });

  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const syncNow = () => setNowMs(Date.now());
    const raf = window.requestAnimationFrame(syncNow);
    const id = window.setInterval(syncNow, 60_000);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(id);
    };
  }, []);

  const isSuspended =
    !isSuperAdmin && !isSuperImpersonating && !!profile?.tenant_id && subscription?.status === "suspended";
  const isExpired =
    !isSuperAdmin &&
    !isSuperImpersonating &&
    !!profile?.tenant_id &&
    (subscription?.status === "expired" ||
      subscription?.isExpired === true ||
      (!!subscription?.expiresAt && nowMs !== null && new Date(subscription.expiresAt).getTime() < nowMs));

  // REM-013 (DEFECT-005 / API-003): Back off maintenance polling from 15s -> 120s and pause in background tabs
  const { data: maintenanceStatus } = useQuery({
    queryKey: ["platform-maintenance-guard"],
    queryFn: () => api.get("/system/maintenance-status"),
    staleTime: 60000,
    refetchInterval: 120000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
  });

  const isMaintenanceActive =
    !isSuperAdmin &&
    !isSuperImpersonating &&
    (maintenanceStatus?.active === true || maintenanceStatus?.status === "active");

  // P3-CA01-001: Perform maintenance redirect inside useEffect instead of synchronous render-time navigate()
  useEffect(() => {
    if (isMaintenanceActive && path !== "/maintenance") {
      navigate({ to: "/maintenance" });
    }
  }, [isMaintenanceActive, path, navigate]);

  const EMPLOYEE_ALLOWED_PREFIXES = [
    "/me",
    "/leave",
    "/work-from-home",
    "/awards",
    "/helpdesk",
    "/chat",
    "/todo",
    "/calendar",
    "/email",
    "/settings/email-accounts",
    "/apps",
    "/profile",
    "/manager-hub",
    "/daily-report",
    "/settings",
    "/clear-cache",
    "/offline",
    "/ui-",
    "/form-",
    "/tables-",
    "/chart-",
    "/data-tables",
  ];

  const CLIENT_ALLOWED_PREFIXES = [
    "/client-dashboard",
    "/invoices",
    "/projects",
    "/task-board",
    "/helpdesk",
    "/chat",
    "/portal",
    "/profile",
    "/clear-cache",
    "/offline",
  ];

  const needsMandatoryOnboarding = Boolean(
    !loading &&
      !isLoading &&
      profile &&
      !isSuperAdmin &&
      !isSuperImpersonating &&
      isTenantAdmin &&
      profile.tenant_id &&
      (profile.requiresOnboarding === true || extProfile?.tenant?.isOnboarded === false)
  );

  const resolvedOnboardingTarget =
    typeof profile?.onboardingRoute === "string" && profile.onboardingRoute.startsWith("/onboarding")
      ? profile.onboardingRoute
      : "/onboarding";

  useEffect(() => {
    if (!loading && !isLoading && !profile) {
      // Redirect to /login only when server confirmed unauthenticated (401) or no active session exists.
      // Transient 5xx/network errors stay on WorkspaceUnavailableView with Retry instead of logging out.
      const isUnauthorized =
        !profileError ||
        ((profileError as any)?.status === 401);
      if (isUnauthorized) {
        window.location.href = "/login";
        return;
      }
    }
    if (!loading && !isLoading && profile && !profile.tenant_id) {
      if (isSuperAdmin) {
        if (!isPlatformOrShared && (path === "/hrm-dashboard" || path === "/dashboard" || path === "/")) {
          navigate({ to: "/super" });
        }
      } else if (isTenantAdmin) {
        window.location.replace("/onboarding");
      }
      return;
    }

    // Enforce mandatory pre-dashboard onboarding STRICTLY OUTSIDE the dashboard shell for incomplete Tenant Admins ONLY
    if (needsMandatoryOnboarding) {
      window.location.replace(resolvedOnboardingTarget);
      return;
    }

    // Role-based Deep Link Enforcement
    if (!loading && !isLoading && profile) {
      const hasManagerPortalAccess = Boolean(
        isManager ||
          normalizedUserRoles.includes("manager") ||
          String(profile?.workspaceRole?.name || "").toLowerCase().includes("manager") ||
          extProfile?.hasDirectReports ||
          (extProfile?.directReportsCount ?? 0) > 0 ||
          extProfile?.hasManagerDelegation ||
          (profile?.permissions || []).some(
            (p) => p.startsWith("manager.") || p === "approvals.manage" || p === "manager.delegation"
          )
      );
      if (isEmployeeOnly) {
        if (isAlumniMode) {
          const isAlumniAllowed =
            path === "/me/alumni" ||
            path.startsWith("/me/alumni/") ||
            path === "/me/profile" ||
            path === "/profile" ||
            path === "/offline" ||
            path === "/clear-cache";
          if (!isAlumniAllowed) {
            navigate({ to: "/me/alumni" });
            return;
          }
        }
        const isAllowed =
          EMPLOYEE_ALLOWED_PREFIXES.some(
            (p) => path === p || path.startsWith(p + "/") || (p.endsWith("-") && path.startsWith(p))
          ) ||
          (hasManagerPortalAccess && (path === "/timesheets" || path.startsWith("/timesheets/")));
        if (!isAllowed) {
          navigate({ to: isAlumniMode ? "/me/alumni" : "/me/dashboard" });
          return;
        }
      }
      if (!isEmployeeOnly && isAlumniMode && path.startsWith("/me/") && path !== "/me/alumni" && !path.startsWith("/me/alumni/") && path !== "/me/profile") {
        navigate({ to: "/me/alumni" });
        return;
      }
      if (isClientOnly) {
        const isAllowed = CUSTOMER_ALLOWED_PREFIXES.some(
          (p) => path === p || path.startsWith(p + "/")
        );
        if (!isAllowed) {
          navigate({ to: "/customer/dashboard" });
          return;
        }
      }
      if (isVendorOnly) {
        const isAllowed = VENDOR_ALLOWED_PREFIXES.some(
          (p) => path === p || path.startsWith(p + "/")
        );
        if (!isAllowed) {
          navigate({ to: "/vendor/dashboard" });
          return;
        }
      }
    }
  }, [loading, isLoading, profile, isSuperAdmin, isSuperImpersonating, isTenantAdmin, needsMandatoryOnboarding, resolvedOnboardingTarget, isPlatformOrShared, isEmployeeOnly, isAlumniMode, isClientOnly, isVendorOnly, path, navigate]);

  // Sidebar collapse state with localStorage persistence
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("master_hrms_sidebar_collapsed") === "true";
    } catch {
      return false;
    }
  });

  // Full View Dashboard mode state (hides sidebar completely for true full-width screen)
  const [fullView, setFullView] = useState<boolean>(() => {
    try {
      return localStorage.getItem("master_hrms_full_view") === "true";
    } catch {
      return false;
    }
  });

  // Browser native fullscreen state
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => {
    return typeof document !== "undefined" && !!document.fullscreenElement;
  });

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  const toggleBrowserFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => { });
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => { });
      }
    }
  };

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [leavingImpersonation, setLeavingImpersonation] = useState(false);
  const deriveRecentPageTitle = (routePath: string): string => {
    return (
      routePath
        .replace(/^\/+/, "")
        .split("/")
        .filter(Boolean)
        .slice(-2)
        .map((seg: string) => seg.replace(/-/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase()))
        .join(" · ") || "Workspace Home"
    );
  };

  const [recentPages, setRecentPages] = useState<Array<{ url: string; title: string }>>(() => {
    if (typeof window === "undefined") return [];
    let existing: Array<{ url: string; title: string }> = [];
    try {
      const raw = localStorage.getItem("master_hrms_recent_pages");
      const parsed = raw ? JSON.parse(raw) : [];
      existing = Array.isArray(parsed) ? parsed.slice(0, 6) : [];
    } catch {
      existing = [];
    }
    if (path && path !== "/login" && path !== "/signup") {
      const title = deriveRecentPageTitle(path);
      return [{ url: path, title }, ...existing.filter((p) => p.url !== path)].slice(0, 6);
    }
    return existing;
  });

  // Adjust route-derived state during render (avoids cascading setState calls inside effects)
  const [trackedPath, setTrackedPath] = useState<string>(path);
  if (path !== trackedPath) {
    setTrackedPath(path);
    setMobileOpen(false);
    if (path && path !== "/login" && path !== "/signup") {
      const derivedTitle = deriveRecentPageTitle(path);
      setRecentPages((prev) =>
        [{ url: path, title: derivedTitle }, ...prev.filter((p) => p.url !== path)].slice(0, 6)
      );
    }
  }

  // Persist recently visited workspace pages for instant ⌘K resume
  useEffect(() => {
    if (typeof window === "undefined" || recentPages.length === 0) return;
    try {
      localStorage.setItem("master_hrms_recent_pages", JSON.stringify(recentPages));
    } catch {
      // storage unavailable
    }
  }, [recentPages]);

  // Synchronize full-view, mini-sidebar classes on document.body immediately without clobbering brand data-layout
  useEffect(() => {
    if (fullView) {
      document.body.classList.add("full-view", "full-width");
      document.body.classList.remove("mini-sidebar", "expand-menu");
    } else {
      document.body.classList.remove("full-view", "full-width");
      if (collapsed) {
        document.body.classList.add("mini-sidebar");
      } else {
        document.body.classList.remove("mini-sidebar", "expand-menu");
      }
    }
    try {
      localStorage.setItem("master_hrms_full_view", String(fullView));
      localStorage.setItem("master_hrms_sidebar_collapsed", String(collapsed));
    } catch { }
  }, [fullView, collapsed]);

  // Synchronize mobile slide-nav on document.body and html
  useEffect(() => {
    if (mobileOpen) {
      document.body.classList.add("slide-nav");
      document.documentElement.classList.add("menu-opened");
      document.body.style.overflow = "hidden";
    } else {
      document.body.classList.remove("slide-nav");
      document.documentElement.classList.remove("menu-opened");
      document.body.style.overflow = "";
    }
  }, [mobileOpen]);

  // Global keyboard shortcut: ⌘K for search, ⌘J for HR Copilot, ⌘B for sidebar toggle, Escape for mobile drawer dismissal
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
      if ((e.key === "j" || e.key === "J") && (e.metaKey || e.ctrlKey) && canUseHrCopilot) {
        e.preventDefault();
        setCopilotOpen((o) => !o);
      }
      if ((e.key === "b" || e.key === "B") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setFullView((v) => !v);
      }
      if (e.key === "Escape" && mobileOpen) {
        e.preventDefault();
        setMobileOpen(false);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [mobileOpen, canUseHrCopilot]);

  // Auto-dismiss mobile drawer on viewport resize to desktop (>= 1024px)
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileOpen(false);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const impersonationBannerRef = useRef<HTMLDivElement>(null);
  const isChatRoute = /^\/(hr\/chat|me\/chat|tenant\/chat|vendor\/chat|customer\/messenger|chat)(\/|$)/.test(path);

  useEffect(() => {
    if (isChatRoute && typeof window !== "undefined") {
      window.scrollTo(0, 0);
    }
  }, [isChatRoute, path]);

  // Keep non-sensitive sessionStorage UI banner metadata synced (never store raw JWTs in storage)
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      if (profile?.isImpersonating || tokenClaims.isImpersonating) {
        sessionStorage.setItem("hrms_impersonation_active", "super");
        if (profile?.tenant?.name) {
          sessionStorage.setItem("hrms_impersonated_tenant_name", profile.tenant.name);
        }
        if (profile?.tenant?.slug) {
          sessionStorage.setItem("hrms_impersonated_tenant_slug", profile.tenant.slug);
        }
      } else if (profile?.impersonationType === "tenant_admin") {
        sessionStorage.setItem("hrms_impersonation_active", "tenant");
      }
    } catch {}
  }, [profile?.isImpersonating, profile?.impersonationType, profile?.tenant?.name, profile?.tenant?.slug, tokenClaims.isImpersonating]);

  useEffect(() => {
    if (!anyImpersonating || !impersonationBannerRef.current) {
      document.documentElement.style.removeProperty("--impersonation-banner-height");
      return;
    }

    const updateHeight = () => {
      if (impersonationBannerRef.current) {
        const height = impersonationBannerRef.current.offsetHeight;
        document.documentElement.style.setProperty("--impersonation-banner-height", `${height}px`);
      }
    };

    updateHeight();

    const ro = new ResizeObserver(updateHeight);
    ro.observe(impersonationBannerRef.current);

    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty("--impersonation-banner-height");
    };
  }, [anyImpersonating, Boolean(profile)]);

  // Enforce tenant subdomain routing ONLY for normal tenant users — NEVER bounce Super Admin or
  // Super Admin impersonation sessions off the platform origin onto a foreign tenant login host.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!profile || !profile.tenant?.slug) return;
    if (isSuperAdminUser(profile) || isSuperImpersonating) return;

    const targetOrigin = resolveTenantSubdomainOrigin({
      tenantSlug: profile.tenant.slug,
    });
    if (!targetOrigin) return;

    let cancelled = false;
    isTenantSubdomainReachable(targetOrigin).then(async (reachable) => {
      if (cancelled || !reachable) return;
      const rawFullPath = `${window.location.pathname}${window.location.search}`;
      const safeFullPath =
        rawFullPath.startsWith("/") && !rawFullPath.startsWith("//") ? rawFullPath : "/";
      try {
        const handoff: any = await api.post("/auth/handoff-code", { redirect: safeFullPath });
        if (!cancelled && handoff?.code) {
          window.location.href = `${targetOrigin}/auth?code=${encodeURIComponent(handoff.code)}&redirect=${encodeURIComponent(safeFullPath)}`;
          return;
        }
      } catch {
        // Fall back to direct subdomain navigation ONLY when sharing a registrable production base domain
        // (where .masterhrms.com HttpOnly cookies carry the session); skip raw bounce on localhost to avoid loops.
      }
      if (!cancelled) {
        const host = window.location.hostname.toLowerCase();
        if (host !== "localhost" && !host.endsWith(".localhost")) {
          window.location.href = `${targetOrigin}${safeFullPath}`;
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [profile, isSuperImpersonating]);

  function clearSuperImpersonationStorage() {
    if (typeof window === "undefined") return;
    try {
      sessionStorage.removeItem("hrms_impersonation_active");
      sessionStorage.removeItem("hrms_impersonated_tenant_name");
      sessionStorage.removeItem("hrms_impersonated_tenant_slug");
      sessionStorage.removeItem("hrms_super_admin_return_origin");
      sessionStorage.removeItem("hrms_super_admin_return_path");
      sessionStorage.removeItem("hrms_tenant_impersonated_user_name");
      sessionStorage.removeItem("hrms_tenant_impersonated_user_email");
      // Purge any legacy localStorage impersonation & raw token keys
      localStorage.removeItem("hrms_impersonation_active");
      localStorage.removeItem("hrms_impersonated_tenant_name");
      localStorage.removeItem("hrms_impersonated_tenant_slug");
      localStorage.removeItem("hrms_super_admin_backup_token");
      localStorage.removeItem("hrms_super_admin_return_origin");
      localStorage.removeItem("hrms_super_admin_return_path");
      localStorage.removeItem("hrms_tenant_impersonation_active");
      localStorage.removeItem("hrms_tenant_admin_backup_token");
      localStorage.removeItem("hrms_tenant_impersonated_user_name");
      localStorage.removeItem("hrms_tenant_impersonated_user_email");
      localStorage.removeItem("auth_token");
      localStorage.removeItem("token");
      localStorage.removeItem("master_hrms_token");
      localStorage.removeItem("hrms_auth_token");
    } catch {}
  }

  async function handleLeaveImpersonation() {
    setLeavingImpersonation(true);
    const savedReturnOrigin =
      typeof window !== "undefined" ? sessionStorage.getItem("hrms_super_admin_return_origin") : null;
    const savedReturnPath =
      (typeof window !== "undefined" ? sessionStorage.getItem("hrms_super_admin_return_path") : null) ||
      "/super/tenants";
    const safeReturnPath = savedReturnPath.startsWith("/super") ? savedReturnPath : "/super/tenants";

    const navigateBackToSuper = () => {
      qc.clear();
      if (typeof window !== "undefined" && isTenantWorkspaceHost()) {
        const rootOrigin = savedReturnOrigin || resolvePlatformRootOrigin();
        window.location.href = `${rootOrigin}${safeReturnPath}`;
      } else {
        window.location.href = safeReturnPath;
      }
    };

    try {
      const res = await api.post("/super/leave-impersonation", {}, { credentials: "include" });
      const restoredToken = res?.token || res?.data?.token;
      if (restoredToken) {
        setToken(restoredToken);
      }
      clearSuperImpersonationStorage();
      toast.success("Returned to Super Admin Panel.");
      navigateBackToSuper();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to return to Super Admin Panel.");
    } finally {
      setLeavingImpersonation(false);
    }
  }

  async function handleSignOut() {
    try { await api.post("/auth/logout"); } catch { }
    clearToken();
    clearSuperImpersonationStorage();
    localStorage.removeItem("auth_token");
    localStorage.removeItem("hrms_auth_token");
    sessionStorage.removeItem("auth_token");
    sessionStorage.removeItem("hrms_auth_token");
    navigate({ to: "/auth" });
  }

  if (profileError) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        {isSuperImpersonating && (
          <div className="bg-amber-600 dark:bg-amber-700 text-white px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-semibold shadow-md">
            <span className="flex items-center gap-2">
              <i className="ph-bold ph-shield-check text-sm" />
              Super Admin Impersonation Active — Unable to load tenant profile.
            </span>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-[11px] font-bold px-3 bg-white text-amber-800 hover:bg-slate-100 border-none cursor-pointer gap-1.5"
              onClick={handleLeaveImpersonation}
              disabled={leavingImpersonation}
            >
              {leavingImpersonation ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <i className="ph-bold ph-arrow-u-up-left text-xs" />
              )}
              Back to Super Admin Panel
            </Button>
          </div>
        )}
        <div className="flex-1">
          <WorkspaceUnavailableView
            error={profileError}
            onRetry={() => reloadProfile()}
            onSignOut={handleSignOut}
          />
        </div>
      </div>
    );
  }

  if (loading || isLoading || !profile) {
    return (
      <div className="min-h-screen grid place-items-center bg-background" suppressHydrationWarning>
        <div className="flex flex-col items-center gap-3" suppressHydrationWarning>
          <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center" suppressHydrationWarning>
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Loading workspace...</p>
        </div>
      </div>
    );
  }

  if (!profile.tenant_id && !profile.roles?.includes("super_admin")) {
    return (
      <div className="min-h-screen grid place-items-center bg-background p-6">
        <div className="flex flex-col items-center gap-3 text-center max-w-sm">
          <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
          <h2 className="text-base font-bold">Workspace Configuration Required</h2>
          <p className="text-xs text-muted-foreground">
            {isTenantAdmin
              ? "Please complete the organization onboarding setup to activate your workspace."
              : "Your workspace has not finished initial setup yet. Please contact your Tenant Administrator."}
          </p>
          {isTenantAdmin ? (
            <Button size="sm" className="mt-2 text-xs font-bold" onClick={() => window.location.replace("/onboarding")}>
              Continue Onboarding Setup
            </Button>
          ) : (
            <Button size="sm" variant="outline" className="mt-2 text-xs font-bold" onClick={handleSignOut}>
              Sign Out
            </Button>
          )}
        </div>
      </div>
    );
  }

  // Mandatory Pre-Dashboard Onboarding Gate: Never render dashboard chrome for an un-onboarded Tenant Admin
  if (needsMandatoryOnboarding) {
    return (
      <div className="min-h-screen grid place-items-center bg-background p-6" data-testid="onboarding-redirect-guard">
        <div className="flex flex-col items-center gap-3 text-center max-w-sm">
          <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
          <h2 className="text-base font-bold">Completing Workspace Setup</h2>
          <p className="text-xs text-muted-foreground">
            Taking you to your required onboarding step before opening the dashboard...
          </p>
        </div>
      </div>
    );
  }

  // 0. Maintenance Mode Guard: Restrict tenant application access during active maintenance (redirect handled via useEffect)
  if (isMaintenanceActive) {
    return null;
  }

  // 1. Suspension Guard: Lock full workspace if tenant account is suspended
  if (isSuspended) {
    return (
      <SuspendedAccountView
        companyName={profile.tenant?.name || branding.name || "Workspace"}
        tenantId={profile.tenant_id ?? undefined}
        planName={subscription?.planName}
        suspensionReason={subscription?.suspensionReason}
        onSignOut={handleSignOut}
        onRefresh={() => reloadSubscription()}
      />
    );
  }

  // 2. Expiration Guard: Lock full workspace if subscription has expired (except billing/subscription renewal page)
  if (isExpired && path !== "/subscription" && path !== "/tenant/billing") {
    return (
      <ExpiredSubscriptionView
        companyName={profile.tenant?.name || branding.name || "Workspace"}
        tenantId={profile.tenant_id ?? undefined}
        planName={subscription?.planName}
        expiryDate={subscription?.expiresAt}
        renewalUrl="/tenant/billing?tab=subscription"
        onSignOut={handleSignOut}
        onRefresh={() => reloadSubscription()}
      />
    );
  }

  const initials = (profile?.full_name || profile?.email || "U")
    .split(/\s+/)
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const roleLabel = (profile.roles?.[0] || "member").replace(/_/g, " ");

  const isImpersonating = isSuperImpersonating;
  const impersonatedUserName =
    (typeof window !== "undefined" ? sessionStorage.getItem("hrms_tenant_impersonated_user_name") : null) ||
    profile?.full_name ||
    "User";
  const impersonatedUserEmail =
    (typeof window !== "undefined" ? sessionStorage.getItem("hrms_tenant_impersonated_user_email") : null) ||
    profile?.email ||
    "";
  const impersonatedTenantName =
    profile?.tenant?.name ||
    (typeof window !== "undefined" ? sessionStorage.getItem("hrms_impersonated_tenant_name") : null) ||
    "Workspace";
  const impersonatedTenantSlug =
    profile?.tenant?.slug ||
    (typeof window !== "undefined" ? sessionStorage.getItem("hrms_impersonated_tenant_slug") : null) ||
    "";

  async function handleReturnToTenantPortal() {
    setLeavingImpersonation(true);
    try {
      const res: any = await api.post("/workspace/users/leave-impersonation", {}, { credentials: "include" });
      const restoredToken = res?.token || res?.data?.token;
      if (restoredToken) {
        setToken(restoredToken);
      }
      clearSuperImpersonationStorage();
      qc.clear();
      toast.success("Returned to Tenant Portal.");
      window.location.href = res?.returnPath || "/tenant/users";
    } catch (e: unknown) {
      toast.error(
        e instanceof Error
          ? e.message
          : "Tenant Admin return session expired or unavailable. Please sign in again."
      );
    } finally {
      setLeavingImpersonation(false);
    }
  }

  return (
    <div
      className={cn(
        "main-wrapper min-h-screen w-full relative bg-background",
        mobileOpen && "slide-nav",
        !fullView && collapsed && "mini-sidebar",
        fullView && "full-view full-width",
        anyImpersonating && "has-impersonation-banner"
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
      {/* Super Admin Impersonation Banner */}
      {isImpersonating && (
        <div
          ref={impersonationBannerRef}
          className="impersonation-top-banner bg-amber-600 dark:bg-amber-700 text-white px-3 sm:px-4 py-2 flex items-center justify-between gap-3 text-xs font-semibold shadow-md"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="size-2 rounded-full bg-white animate-pulse shrink-0" />
            <i className="ph-bold ph-shield-check text-sm shrink-0" />
            <span className="leading-snug truncate">
              Super Admin Mode: Viewing{" "}
              <strong className="underline underline-offset-2">{impersonatedTenantName}</strong>
              {impersonatedTenantSlug ? ` (${impersonatedTenantSlug})` : ""} — Actions affect this tenant&apos;s live workspace.
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] font-bold px-3 py-0 bg-white text-amber-800 hover:bg-slate-100 border-none shadow-xs shrink-0 cursor-pointer gap-1.5"
            onClick={handleLeaveImpersonation}
            disabled={leavingImpersonation}
          >
            {leavingImpersonation ? (
              <Loader2 className="size-3 animate-spin" />
            ) : (
              <i className="ph-bold ph-arrow-u-up-left text-xs" />
            )}
            Back to Super Admin Panel
          </Button>
        </div>
      )}

      {/* Tenant Admin Login-As-User Exit Banner */}
      {!isImpersonating && isTenantImpersonating && (
        <div
          ref={impersonationBannerRef}
          className="impersonation-top-banner bg-primary text-primary-foreground px-3 sm:px-4 py-2 flex items-center justify-between gap-3 text-xs font-semibold shadow-md"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="size-2 rounded-full bg-white animate-pulse shrink-0" />
            <span className="leading-snug truncate">
              Logged in as <strong>{impersonatedUserName}</strong>
              {impersonatedUserEmail ? ` (${impersonatedUserEmail})` : ""} — Viewing user portal as Tenant Admin.
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="min-h-9 text-xs font-bold px-3 py-0 bg-white text-slate-900 hover:bg-slate-100 border-none shadow-xs shrink-0 cursor-pointer gap-1.5"
            onClick={() => void handleReturnToTenantPortal()}
            disabled={leavingImpersonation}
          >
            {leavingImpersonation ? (
              <Loader2 className="size-3 animate-spin" />
            ) : (
              <i className="ph-bold ph-arrow-u-up-left text-xs" />
            )}
            Back to Tenant Portal
          </Button>
        </div>
      )}

      {/* Master HRMS Sidenav */}
      <DreamsSidebar
        profile={profile}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        fullView={fullView}
        onToggleFullView={() => setFullView((v) => !v)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      {/* Topbar Header */}
      <header className="navbar-header flex items-center max-lg:w-full h-15 lg:h-16 border-b border-border/50 bg-card/95 backdrop-blur-md transition-colors overflow-hidden">
        <div className="topbar-menu flex items-center justify-between w-full min-w-0 gap-1.5 sm:gap-2 px-0.5 sm:px-2 flex-nowrap">
          {/* Left section: mobile hamburger + mobile brand logo + desktop collapse toggle + workspace */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 lg:flex-initial overflow-hidden">
            {/* Mobile Sidenav Hamburger Button */}
            <button
              type="button"
              id="mobile_btn"
              className="mobile-btn lg:hidden flex items-center justify-center size-11 shrink-0 rounded-xl border border-border/70 bg-card hover:bg-muted/70 text-foreground shadow-2xs cursor-pointer transition-colors"
              onClick={() => setMobileOpen((m) => !m)}
              aria-label="Toggle Navigation Menu"
            >
              <i className="ph-duotone ph-list text-xl"></i>
            </button>

            {/* Mobile Brand Logo (Visible only on mobile / tablet < 1024px) */}
            <Link to={homeRoute} className="logo lg:hidden flex items-center gap-1.5 min-w-0 max-w-[118px] sm:max-w-[152px] overflow-hidden">
              <WorkspaceBrandLogo
                primarySrc={branding.activeLogo || (isDark ? branding.logoDark : branding.logoUrl)}
                isDark={isDark}
                alt={branding.name || "Master Platform"}
                className="h-7 max-h-7 max-w-full w-auto object-contain object-left"
              />
            </Link>

            {/* Single Desktop Full Sidebar / Mini Sidebar Toggle Button */}
            <button
              type="button"
              id="toggle_btn2"
              onClick={() => {
                const currentLayout =
                  typeof document !== "undefined"
                    ? document.documentElement.getAttribute("data-layout")
                    : null;
                const isCurrentlyCollapsed =
                  fullView || collapsed || currentLayout === "mini" || currentLayout === "hidden";

                if (isCurrentlyCollapsed) {
                  setFullView(false);
                  setCollapsed(false);
                  if (typeof document !== "undefined") {
                    document.documentElement.setAttribute("data-layout", "full-width");
                    document.body.classList.remove("mini-sidebar", "expand-menu");
                  }
                } else {
                  setFullView(false);
                  setCollapsed(true);
                  if (typeof document !== "undefined") {
                    document.documentElement.setAttribute("data-layout", "mini");
                    document.body.classList.add("mini-sidebar");
                    document.body.classList.remove("expand-menu");
                  }
                }
              }}
              className={cn(
                "sidenav-toggle-btn topbar-link shrink-0 size-8.5 text-[18px] hidden lg:flex items-center justify-center rounded-xl border transition-all cursor-pointer shadow-2xs",
                collapsed
                  ? "bg-primary/10 border-primary/20 text-primary hover:bg-primary/20"
                  : "bg-card border-border/70 hover:bg-muted/70 text-foreground"
              )}
              aria-label="Toggle Sidebar Mini Rail"
              title={collapsed ? "Expand Sidebar to Full Width (252px)" : "Collapse Sidebar to Mini Rail (76px)"}
            >
              <i className={cn("ph-duotone", collapsed ? "ph-arrow-line-right" : "ph-arrow-line-left")}></i>
            </button>

            {/* Active Company / Workspace Brand Logo & Selector (Desktop >= 1024px) */}
            {isWorkspaceAdmin ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <div className="header-item hidden lg:flex relative company-dropdown me-auto cursor-pointer">
                    <div className="bg-card border border-border/70 rounded-xl py-1 px-3 flex items-center justify-between gap-2.5 shadow-2xs hover:border-primary/40 hover:bg-muted/40 transition-colors">
                      <WorkspaceBrandLogo
                        primarySrc={branding.activeLogo || (isDark ? branding.logoDark : branding.logoUrl)}
                        isDark={isDark}
                        alt={branding.name || "Workspace"}
                        className="h-6 max-h-6 w-auto object-contain"
                      />
                      <i className="ph-duotone ph-caret-down text-xs text-muted-foreground"></i>
                    </div>
                  </div>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-60 p-2 rounded-xl border border-border/70 shadow-md font-sans" align="start">
                  <DropdownMenuLabel className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider px-2 py-1">
                    Active Workspace
                  </DropdownMenuLabel>
                  <DropdownMenuItem className="flex items-center gap-2 p-2 rounded-lg font-medium text-xs">
                    <WorkspaceBrandLogo
                      primarySrc={branding.activeLogo || (isDark ? branding.logoDark : branding.logoUrl)}
                      isDark={isDark}
                      alt="Tenant"
                      className="h-5 max-h-5 w-auto object-contain"
                    />
                    <span className="truncate text-muted-foreground text-[11px]">{profile.tenant?.name || branding.name || "Workspace"}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link to="/tenant/settings" className="flex items-center gap-2 p-2 cursor-pointer text-xs rounded-lg hover:bg-muted/60 transition-colors">
                      <Settings className="size-3.5 text-muted-foreground" />
                      <span>Workspace Settings</span>
                    </Link>
                  </DropdownMenuItem>
                  {isImpersonating && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={handleLeaveImpersonation}
                        disabled={leavingImpersonation}
                        className="flex items-center gap-2 p-2 cursor-pointer text-xs font-semibold rounded-lg text-amber-700 dark:text-amber-400 hover:bg-amber-500/10 transition-colors"
                      >
                        <i className="ph-bold ph-arrow-u-up-left text-sm" />
                        <span>Back to Super Admin Panel</span>
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <div className="header-item hidden lg:flex relative me-auto">
                <div className="bg-card border border-border/70 rounded-xl py-1 px-3 flex items-center gap-2 shadow-2xs">
                  <WorkspaceBrandLogo
                    primarySrc={branding.activeLogo || (isDark ? branding.logoDark : branding.logoUrl)}
                    isDark={isDark}
                    alt={branding.name || "Workspace"}
                    className="h-6 max-h-6 w-auto object-contain"
                  />
                </div>
              </div>
            )}
          </div>

          {/* FIX-043: Tenant Top-Bar Suite Switcher (desktop/tablet in topbar; mobile in profile menu to prevent 360px overflow) */}
          {isTenantAdmin && profileMode === "tenant" && (
            <TenantSuiteSwitcher
              className="hidden md:flex mx-1 lg:mx-2 shrink-0"
              availableSuites={
                [
                  "all",
                  "hrms",
                  "projects",
                  "crm",
                  canAccessPos ? "pos" : null,
                  "finance",
                  "admin",
                ].filter(Boolean) as TenantSuiteKey[]
              }
            />
          )}

          {/* Right section items */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 ml-auto">
            {/* FIX-047: English / Tamil / Hindi Locale Switcher */}
            <IndianLocaleSwitcher className="hidden xl:inline-flex" />

            {/* Global Store Switcher & 9-Action Add New Popover */}
            {canAccessPos && <RetailHeaderTools />}

            {/* Quick POS Terminal Button (Role & Module Gated - Desktop >= 1024px) */}
            {canAccessPos && (
              <Link
                to="/pos"
                className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium border border-border/80 bg-card hover:bg-muted/70 text-foreground transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] shrink-0"
                title="Open POS Terminal"
              >
                <i className="ph-duotone ph-shopping-cart text-sm"></i>
                <span>POS Register</span>
              </Link>
            )}

            {/* Customer Display New Window Launch (Role & Module Gated) */}
            {canAccessPos && (
              <a
                href="/customer-display"
                target="_blank"
                rel="noopener noreferrer"
                className="header-item topbar-link hidden xl:flex items-center justify-center size-8.5 rounded-xl border border-border/70 bg-card hover:bg-muted/70 text-foreground shadow-2xs transition-colors"
                title="Open Dual Customer Display in New Window"
              >
                <i className="ph-duotone ph-monitor text-base"></i>
              </a>
            )}

            {/* Dynamic Role-Based Workspace Switcher */}
            {canSwitchProfileMode && (
              <WorkspaceRoleSwitcher
                availableModes={availableModes}
                activeMode={profileMode}
                onSelectMode={handleSwitchProfileMode}
                variant="topbar"
              />
            )}

            {/* Global HR Copilot Super Agent Trigger Button (Ctrl+J / ⌘J) */}
            {canUseHrCopilot && (
              <button
                type="button"
                onClick={() => setCopilotOpen(true)}
                data-testid="topbar-hr-copilot-btn"
                className="header-item flex items-center justify-center gap-1.5 size-11 xl:w-auto xl:px-3 rounded-xl border border-primary/25 bg-primary/10 hover:bg-primary/15 text-primary text-xs font-semibold transition-colors shadow-2xs cursor-pointer shrink-0"
                aria-label="HR Copilot"
                title="Open HR Copilot Super Agent (Ctrl+J / ⌘J)"
              >
                <Sparkles className="size-4 shrink-0" />
                <span className="hidden xl:inline">HR Copilot</span>
                <kbd className="hidden 2xl:inline-flex pointer-events-none h-4.5 items-center gap-0.5 rounded-md border border-primary/20 bg-background/80 px-1.5 font-mono text-[9px] font-semibold text-primary/80 shadow-2xs">⌘J</kbd>
              </button>
            )}

            {/* Global Search Trigger Button */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="header-item flex items-center justify-center gap-2 size-11 xl:w-auto xl:px-3 rounded-xl border border-border/70 bg-muted/40 hover:bg-muted/70 text-muted-foreground hover:text-foreground text-xs transition-colors shadow-2xs cursor-pointer shrink-0"
              aria-label="Global Search"
            >
              <i className="ph-duotone ph-magnifying-glass text-base"></i>
              <span className="hidden xl:inline font-medium">Search...</span>
              <kbd className="hidden 2xl:inline-flex pointer-events-none h-4.5 items-center gap-0.5 rounded-md border border-border/60 bg-background px-1.5 font-mono text-[9px] font-semibold text-muted-foreground shadow-2xs">⌘K</kbd>
            </button>

            {/* Realtime Notification Drawer */}
            <div className="header-item shrink-0">
              <RealtimeNotificationDrawer />
            </div>

            {/* M-P1-17: Common Apps Quick Access (Calendar, To-Do, Chat, Mail) — wide desktop only so tablet/mobile never overflow */}
            {!isClientOnly && !isVendorOnly && Boolean(profile?.tenant_id) && (
              <div className="header-item hidden 2xl:flex items-center gap-1" data-testid="topbar-common-apps">
                <Link
                  to={isEmployeeViewMode ? "/me/calendar" : isTenantAdmin ? "/tenant/calendar" : isAdminOrSuper ? "/hr/calendar" : "/me/calendar"}
                  className="topbar-link flex items-center justify-center size-10 rounded-xl border border-border/70 bg-card hover:bg-muted/70 text-foreground shadow-2xs transition-colors"
                  title="Calendar"
                  aria-label="Calendar"
                >
                  <i className="ph-duotone ph-calendar-blank text-base"></i>
                </Link>
                <Link
                  to={isEmployeeViewMode ? "/me/todo" : isTenantAdmin ? "/tenant/todo" : isAdminOrSuper ? "/hr/todo" : "/me/todo"}
                  className="topbar-link flex items-center justify-center size-10 rounded-xl border border-border/70 bg-card hover:bg-muted/70 text-foreground shadow-2xs transition-colors"
                  title="Tasks & To-Do"
                  aria-label="Tasks and To-Do"
                >
                  <i className="ph-duotone ph-check-square-offset text-base"></i>
                </Link>
                <Link
                  to={isEmployeeViewMode ? "/me/chat" : isTenantAdmin ? "/tenant/chat" : isAdminOrSuper ? "/hr/chat" : "/me/chat"}
                  className="topbar-link flex items-center justify-center size-10 rounded-xl border border-border/70 bg-card hover:bg-muted/70 text-foreground shadow-2xs transition-colors"
                  title="Team Chat"
                  aria-label="Team Chat"
                >
                  <i className="ph-duotone ph-chats-circle text-base"></i>
                </Link>
                <Link
                  to="/email"
                  className="topbar-link flex items-center justify-center size-10 rounded-xl border border-border/70 bg-card hover:bg-muted/70 text-foreground shadow-2xs transition-colors"
                  title="Mail Inbox"
                  aria-label="Mail Inbox"
                >
                  <i className="ph-duotone ph-envelope-simple text-base"></i>
                </Link>
              </div>
            )}

            {/* Full View Canvas Toggle (Hide / Show Sidebar) */}
            <div className="header-item hidden xl:flex">
              <button
                type="button"
                id="btn_full_view"
                onClick={() => setFullView((v) => !v)}
                className={cn(
                  "topbar-link flex items-center justify-center size-10 rounded-xl border transition-all cursor-pointer shadow-2xs",
                  fullView
                    ? "bg-primary text-white border-primary hover:bg-primary/90"
                    : "bg-card border-border/70 hover:bg-muted/70 text-foreground"
                )}
                title={fullView ? "Exit Full View (Show Sidebar) (⌘B)" : "Full View Canvas (Hide Sidebar) (⌘B)"}
                aria-label="Toggle Full View Canvas"
              >
                <i className={cn("text-base ph-duotone", fullView ? "ph-sidebar-simple" : "ph-arrows-out-line-horizontal")}></i>
              </button>
            </div>

            {/* Native Fullscreen / Full View Screen Toggle */}
            <div className="header-item hidden xl:flex">
              <button
                type="button"
                id="btn_fullscreen"
                onClick={toggleBrowserFullscreen}
                className="topbar-link flex items-center justify-center size-10 rounded-xl border border-border/70 bg-card hover:bg-muted/70 text-foreground shadow-2xs cursor-pointer transition-colors"
                title={isFullscreen ? "Exit Fullscreen (Esc)" : "Full View Screen (Fullscreen)"}
                aria-label="Toggle Fullscreen"
              >
                <i className={cn("text-base ph-duotone", isFullscreen ? "ph-arrows-in" : "ph-arrows-out")}></i>
              </button>
            </div>

            {/* Help & Guided Tour Trigger */}
            {!isSuperAdmin && profile?.tenant_id && (
              <div className="header-item hidden xl:flex">
                <button
                  type="button"
                  data-testid="topbar-guided-tour-btn"
                  onClick={() => launchGuidedProductTour()}
                  className="topbar-link flex items-center justify-center size-10 rounded-xl border border-border/70 bg-card hover:bg-muted/70 text-foreground shadow-2xs cursor-pointer transition-colors"
                  title="Help & Guided Product Tour"
                  aria-label="Start Guided Product Tour"
                >
                  <Compass className="size-4 text-primary" />
                </button>
              </div>
            )}

            {/* Light / Dark Mode Toggle (also accessible inside Profile menu on < 640px mobile phones) */}
            <div className="header-item hidden sm:flex shrink-0">
              <ThemeToggle />
            </div>

            {/* User Profile Dropdown */}
            <div className="profile-dropdown shrink-0">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="flex items-center justify-center size-11 rounded-full hover:bg-muted/60 transition-all cursor-pointer"
                    aria-label="User Profile"
                  >
                    <Avatar className="size-8 ring-2 ring-primary/20 hover:ring-primary/40">
                      <AvatarImage src={profile.avatar_url || "/favicon.webp"} alt={profile.full_name || "User"} />
                      <AvatarFallback className="bg-primary/10 text-primary text-xs font-bold">{initials}</AvatarFallback>
                    </Avatar>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-64 p-3 rounded-2xl border border-border/70 shadow-lg font-sans" align="end" forceMount>
                  <DropdownMenuLabel className="p-1">
                    <div className="flex items-center gap-3">
                      <Avatar className="size-10 ring-2 ring-primary/20">
                        <AvatarImage src={profile.avatar_url || "/favicon.webp"} alt={profile.full_name || "User"} />
                        <AvatarFallback className="bg-primary/10 text-primary text-sm font-bold">{initials}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <p className="text-sm font-bold leading-tight truncate text-foreground">{profile.full_name || "User"}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{profile.email}</p>
                        <div className="flex items-center gap-1 pt-0.5">
                          <Badge variant="outline" className="text-[9px] capitalize font-bold py-0 h-4 px-1.5 bg-primary/5 text-primary border-primary/20">
                            {roleLabel}
                          </Badge>
                          <Badge variant="secondary" className="text-[9px] py-0 h-4 px-1.5 truncate max-w-[90px]">
                            {profile.tenant?.name || branding.name || "Workspace"}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator className="my-2" />

                  {/* Dynamic Workspace Role Switcher inside Profile Menu */}
                  {canSwitchProfileMode && (
                    <WorkspaceRoleSwitcher
                      availableModes={availableModes}
                      activeMode={profileMode}
                      onSelectMode={handleSwitchProfileMode}
                      variant="dropdown"
                    />
                  )}

                  {/* Mobile Suite Switcher (kept off cramped <768px topbar) */}
                  {isTenantAdmin && profileMode === "tenant" && (
                    <TenantSuiteSwitcher
                      variant="dropdown"
                      className="md:hidden mb-2"
                      availableSuites={
                        [
                          "all",
                          "hrms",
                          "projects",
                          "crm",
                          canAccessPos ? "pos" : null,
                          "finance",
                          "admin",
                        ].filter(Boolean) as TenantSuiteKey[]
                      }
                    />
                  )}

                  {/* Mobile Appearance & Locale Quick Controls */}
                  <div className="xl:hidden mb-2 flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/30 px-2.5 py-1.5">
                    <div className="sm:hidden flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-muted-foreground">Theme</span>
                      <ThemeToggle showLabel size="sm" variant="outline" />
                    </div>
                    <IndianLocaleSwitcher className="inline-flex" />
                  </div>

                  {/* 2FA Security Status Indicator */}
                  <div className="px-2.5 py-1.5 rounded-xl bg-muted/40 border border-border/60 text-[11px] flex items-center justify-between mb-1">
                    <span className="font-semibold text-muted-foreground flex items-center gap-1.5">
                      <ShieldCheck className="size-3.5 text-primary" />
                      2FA Status
                    </span>
                    {profile.twoFactorEnabled ? (
                      <Link to="/me/profile?tab=security">
                        <Badge variant="outline" className="text-[10px] font-bold py-0 h-4 px-1.5 border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 cursor-pointer">
                          ● Enabled
                        </Badge>
                      </Link>
                    ) : (
                      <Link to="/me/profile?tab=security">
                        <Badge variant="outline" className="text-[10px] font-bold py-0 h-4 px-1.5 border-amber-500/40 text-amber-600 bg-amber-500/10 hover:bg-amber-500/20 cursor-pointer">
                          ○ Setup Required
                        </Badge>
                      </Link>
                    )}
                  </div>

                  <DropdownMenuItem asChild>
                    <Link
                      to="/me/profile"
                      className="flex items-center gap-2.5 cursor-pointer py-1.5 text-xs font-medium rounded-lg hover:bg-muted/60 transition-colors"
                    >
                      <User className="size-3.5 text-muted-foreground" />
                      <span>Profile Settings</span>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/me/profile?tab=security" className="flex items-center gap-2.5 cursor-pointer py-1.5 text-xs font-medium rounded-lg hover:bg-muted/60 transition-colors">
                      <ShieldCheck className="size-3.5 text-emerald-500" />
                      <span>Security &amp; 2FA</span>
                    </Link>
                  </DropdownMenuItem>

                  {/* Administration Options - Workspace Admins Only */}
                  {isWorkspaceAdmin && (
                    <>
                      <DropdownMenuItem asChild>
                        <Link to="/tenant/settings" className="flex items-center gap-2.5 cursor-pointer py-1.5 text-xs font-medium rounded-lg hover:bg-muted/60 transition-colors">
                          <Settings className="size-3.5 text-muted-foreground" />
                          <span>Workspace Settings</span>
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link to="/tenant/billing?tab=subscription" className="flex items-center gap-2.5 cursor-pointer py-1.5 text-xs font-medium rounded-lg hover:bg-muted/60 transition-colors">
                          <CreditCard className="size-3.5 text-muted-foreground" />
                          <span>Subscription &amp; Plan</span>
                        </Link>
                      </DropdownMenuItem>
                    </>
                  )}

                  {!isSuperAdmin && profile?.tenant_id && (
                    <DropdownMenuItem
                      data-testid="menu-guided-tour-item"
                      onClick={() => launchGuidedProductTour()}
                      className="flex items-center gap-2.5 cursor-pointer py-1.5 text-xs font-medium rounded-lg hover:bg-muted/60 transition-colors"
                    >
                      <Compass className="size-3.5 text-primary" />
                      <span>Help &amp; Guided Tour</span>
                    </DropdownMenuItem>
                  )}

                  {isImpersonating && (
                    <>
                      <DropdownMenuSeparator className="my-1" />
                      <DropdownMenuItem
                        onClick={handleLeaveImpersonation}
                        disabled={leavingImpersonation}
                        className="flex items-center gap-2.5 cursor-pointer py-2 text-amber-700 dark:text-amber-400 font-semibold rounded-lg hover:bg-amber-500/10 transition-colors"
                      >
                        <i className="ph-bold ph-arrow-u-up-left text-sm" />
                        <span>Back to Super Admin Panel</span>
                      </DropdownMenuItem>
                    </>
                  )}

                  {!isImpersonating && profile.roles?.includes("super_admin") && (
                    <>
                      <DropdownMenuSeparator className="my-1" />
                      <DropdownMenuItem asChild>
                        <Link to="/super" className="flex items-center gap-2.5 cursor-pointer py-2 text-purple-600 dark:text-purple-400 font-semibold rounded-lg hover:bg-muted/60 transition-colors">
                          <ShieldCheck className="size-4" />
                          <span>Super Admin Console</span>
                        </Link>
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuSeparator className="my-2" />
                  <DropdownMenuItem onClick={handleSignOut} className="flex items-center gap-2.5 cursor-pointer text-destructive focus:text-destructive py-2 rounded-lg hover:bg-destructive/10 transition-colors">
                    <LogOut className="size-4" />
                    <span>Log out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </header>

      {/* Main Page Wrapper */}
      <div className={cn("page-wrapper flex flex-col justify-between bg-background", isChatRoute && "chat-page-wrapper")}>
        <main id="main-content" tabIndex={-1} className={cn("content min-w-0 flex-1 bg-background outline-none", isChatRoute && "chat-page-content")}>
          {!isChatRoute && <CommonFlowHost />}
          {!isChatRoute && <PlatformBroadcastBanner />}
          {isAlumniMode && (
            <div
              data-testid="alumni-readonly-banner"
              className="mx-4 mt-3 mb-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span className="font-medium leading-snug">
                  <strong>Read-Only Alumni Portal:</strong> Your active employment has concluded. Historical payslips, Form 16, F&amp;F statements, and relieving letters remain available in your Alumni Archive.
                </span>
              </div>
              {path !== "/me/alumni" && !path.startsWith("/me/alumni/") && (
                <Link
                  to="/me/alumni"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700 transition-colors shrink-0"
                >
                  Open Alumni Portal
                </Link>
              )}
            </div>
          )}
          {isSuperAdmin && !profile?.tenant_id && !isPlatformOrShared ? (
            <AccessDenied
              moduleName="Tenant Workspace"
              message="Platform Super Administrators are restricted from accessing tenant-only workspaces. Please switch to the Platform Super Admin Console or sign in with authorized tenant credentials."
            />
          ) : isIntegrationConfigRoute && !isAdminOrSuper ? (
            <AccessDenied
              moduleName="Integration Management"
              message="Your current user role does not have administrative permissions to configure workspace connectors."
            />
          ) : isTenantAdminOnlyRoute && !isTenantAdminAuthorized ? (
            <AccessDenied
              moduleName="Workspace Administration"
              message="Only Workspace Owners and authorized Tenant Administrators can access workspace administration controls."
            />
          ) : routeAddonRequirement && !isEntitlementsLoading && !isEntitled(routeAddonRequirement.addonSlug) ? (
            <AddonNotInstalled
              addonName={routeAddonRequirement.addonName}
              addonSlug={routeAddonRequirement.addonSlug}
              category={routeAddonRequirement.category}
              description={`Your workspace does not have active access to ${routeAddonRequirement.addonName}. It may be disabled by the Platform Super Admin or require installation from the Add-ons Marketplace.`}
            />
          ) : isCrmRoute && !isCrmEntitled ? (
            <CoreModuleLockedView moduleKey="crm" state={coreModuleMap.get("crm")} />
          ) : isPosRoute && !isPosEntitled ? (
            <CoreModuleLockedView moduleKey="commerce" state={coreModuleMap.get("commerce")} />
          ) : isFinanceRoute && !isFinanceEntitled ? (
            <CoreModuleLockedView moduleKey="finance" state={coreModuleMap.get("finance")} />
          ) : isProjectsRoute && !isProjectsEntitled ? (
            <CoreModuleLockedView moduleKey="projects" state={coreModuleMap.get("projects")} />
          ) : isSupportRoute && !isSupportEntitled ? (
            <CoreModuleLockedView moduleKey="support" state={coreModuleMap.get("support")} />
          ) : isHrmsAdminRoute && !isHrmsEntitled ? (
            <CoreModuleLockedView moduleKey="hrms" state={coreModuleMap.get("hrms")} />
          ) : isHrRouteDenied ? (
            <AccessDenied
              moduleName="HR Management"
              message="Your current role or permission policy does not grant access to this HR module. Contact your Workspace Administrator if you need access."
            />
          ) : (
            <CommonAppRouteGuard
              pathname={path}
              context={{
                portal:
                  isTenantAdmin || isSuperAdmin
                    ? "tenant"
                    : isHrAdmin || isRecruiter || isPayrollRole
                      ? "hr"
                      : isManager
                        ? "manager"
                        : "me",
                tenantId: profile?.tenant_id || null,
                isWorkspaceAdmin: isTenantAdmin || isSuperAdmin,
                isHrAdmin,
                isManager,
                permissions: profile?.permissions || [],
                deniedPermissions: profile?.deniedPermissions || [],
                isAddonActive: (slug: string) => isSuperAdmin || isEntitled(slug),
              }}
            >
              <div className={cn(!isChatRoute && "mh-app-grid-shell")}>{children}</div>
            </CommonAppRouteGuard>
          )}
        </main>
        {!isChatRoute && (
          <footer className="mt-auto py-3 px-6 border-t border-border-color/60 text-xs text-muted-foreground flex flex-col sm:flex-row items-center justify-between gap-2" data-testid="workspace-footer">
            <span data-testid="workspace-footer-text">
              {branding.footerText && !branding.footerText.includes("Apex HRMS") && !branding.footerText.includes("Persisted Forever")
                ? branding.footerText
                : (appConfig.footerText && !appConfig.footerText.includes("Apex HRMS") && !appConfig.footerText.includes("Persisted Forever")
                  ? appConfig.footerText
                  : `© ${new Date().getFullYear()} Webfamily Tech Solutions. All rights reserved.`)}
            </span>
            <span>{branding.name || appConfig.appName}</span>
          </footer>
        )}
      </div>

      {/* Mobile Sidebar Overlay */}
      <div
        className={cn("sidebar-overlay cursor-pointer", mobileOpen && "opened")}
        onClick={() => setMobileOpen(false)}
      />

      {/* ⌘K Global Search Dialog (Lazy-loaded on open — M-P1-27) */}
      {searchOpen && (
        <WorkspaceCommandDialog
          open={searchOpen}
          onOpenChange={setSearchOpen}
          path={path}
          tenantId={profile?.tenant_id}
          isSuperAdmin={isSuperAdmin}
          isTenantAdmin={isTenantAdmin}
          isHrAdmin={isHrAdmin}
          isEmployeeOnly={isEmployeeOnly}
          isEmployeeViewMode={isEmployeeViewMode}
          isClientOnly={isClientOnly}
          isVendorOnly={isVendorOnly}
          fullView={fullView}
          onToggleFullView={() => setFullView((v) => !v)}
          recentPages={recentPages}
          filterSearchItems={filterSearchItems}
          onNavigate={(href) => navigate({ to: href })}
        />
      )}

      {/* Expiry Warning Popup (Dismissible with threshold persistence) */}
      {!isSuperAdmin && profile?.tenant_id && subscription?.expiresAt && !isExpired && !isSuspended && (
        <SubscriptionWarningPopup
          tenantId={profile.tenant_id}
          planName={subscription.planName}
          expiresAt={subscription.expiresAt}
          renewalUrl="/tenant/billing?tab=subscription"
        />
      )}

      {/* Persistent Footer-side Warning Bar */}
      {!isSuperAdmin && profile?.tenant_id && subscription?.expiresAt && !isExpired && !isSuspended && (
        <SubscriptionFooterBar
          planName={subscription.planName}
          expiresAt={subscription.expiresAt}
          renewalUrl="/tenant/billing?tab=subscription"
        />
      )}

      {/* Global HR Copilot Super Agent Slide-Over Drawer (Lazy-loaded via next/dynamic on open — Ctrl+J / ⌘J) */}
      {canUseHrCopilot && copilotOpen && (
        <Sheet open={copilotOpen} onOpenChange={setCopilotOpen}>
          <SheetContent
            side="right"
            className="w-full sm:max-w-2xl overflow-y-auto p-5"
            data-testid="global-hr-copilot-drawer"
          >
            <SheetHeader className="pb-4 border-b border-border/60 mb-4">
              <SheetTitle className="flex items-center gap-2 text-base">
                <Sparkles className="size-4 text-primary" />
                <span>HR Copilot</span>
              </SheetTitle>
              <SheetDescription className="text-xs">
                Omnichannel HR Super Agent — natural-language Leave, Payslips, Helpdesk, Approvals &amp; Policy Q&amp;A with dry-run previews and 7-day undo.
              </SheetDescription>
            </SheetHeader>
            <HrSuperAgentPanel compact defaultChannel="web" />
          </SheetContent>
        </Sheet>
      )}

      {/* AI Copilot Widget */}
      {!isChatRoute && <AICopilotWidget />}

      {/* Interactive Guided Product Tour (Optional & Relaunchable anytime from Help menu) */}
      {!isSuperAdmin && profile?.tenant_id && <GuidedProductTour profile={profile} />}
    </div>
  );
}

