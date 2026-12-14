/**
 * MASTERHRMS — Tenant Panel Add-ons Navigation Manifest
 *
 * All HR, Workforce, Compliance, Analytics, and Extension Add-ons live in the
 * Tenant Panel until granular per-role visibility is configured in Tenant Roles.
 */

export interface TenantAddonNavItem {
  id: string;
  label: string;
  path: string;
  icon: string;
  addonSlug?: string;
}

/**
 * HR & Workforce Add-ons moved from HR Sidebar into Tenant Sidebar.
 */
export const TENANT_HR_ADDON_ITEMS: TenantAddonNavItem[] = [
  { id: "addon-smart-attendance", label: "Smart Attendance & Selfie", path: "/hr/attendance/smart", icon: "ph-scan-smiley", addonSlug: "smart-attendance" },
  { id: "addon-kiosk", label: "Shop-Floor Kiosk Mode", path: "/hr/attendance/kiosk", icon: "ph-device-tablet-camera", addonSlug: "smart-attendance" },
  { id: "addon-workforce-planning", label: "Workforce Planning", path: "/hr/workforce-planning", icon: "ph-users-four", addonSlug: "workforce-planning" },
  { id: "addon-preboarding", label: "Pre-boarding & KYC/BGV", path: "/hr/recruitment/preboarding", icon: "ph-identification-card", addonSlug: "preboarding-bgv" },
  { id: "addon-exit-intelligence", label: "Exit 2.0 & Alumni", path: "/hr/lifecycle/exit-intelligence", icon: "ph-arrows-counter-clockwise", addonSlug: "exit-intelligence" },
  { id: "addon-appraisals", label: "Appraisal Cycles", path: "/hr/performance/appraisals", icon: "ph-medal", addonSlug: "appraisal-cycles" },
  { id: "addon-feedback", label: "Continuous Feedback", path: "/hr/performance/feedback", icon: "ph-chats-circle", addonSlug: "appraisal-cycles" },
  { id: "addon-succession-skills", label: "Succession & Skills", path: "/hr/talent/succession-skills", icon: "ph-crown", addonSlug: "succession-skills" },
  { id: "addon-compensation", label: "Compensation Planning", path: "/hr/payroll/compensation", icon: "ph-trend-up", addonSlug: "compensation-planning" },
  { id: "addon-ewa", label: "Earned Wage Access (EWA)", path: "/hr/payroll/ewa", icon: "ph-lightning", addonSlug: "earned-wage-access" },
  { id: "addon-benefits", label: "Benefits, NPS & ESOP", path: "/hr/benefits", icon: "ph-shield-plus", addonSlug: "benefits-admin" },
  { id: "addon-posh-calendar", label: "POSH & Statutory Calendar", path: "/hr/compliance/posh-calendar", icon: "ph-scales", addonSlug: "posh-compliance" },
  { id: "addon-clra", label: "Contract Labour (CLRA)", path: "/hr/compliance/clra", icon: "ph-hard-hat", addonSlug: "clra-management" },
  { id: "addon-whatsapp-bot", label: "WhatsApp ESS Bot", path: "/hr/communications/whatsapp-bot", icon: "ph-whatsapp-logo", addonSlug: "whatsapp-ess-bot" },
  { id: "addon-engagement", label: "Engagement Suite", path: "/hr/engagement", icon: "ph-heart-half", addonSlug: "engagement-suite" },
  { id: "addon-people-ai", label: "People Analytics & AI", path: "/hr/analytics/people-ai", icon: "ph-sparkle", addonSlug: "people-analytics-ai" },
  { id: "addon-enterprise-integrations", label: "Enterprise Integrations", path: "/hr/integrations/enterprise", icon: "ph-plugs-connected", addonSlug: "enterprise-integrations" },
  { id: "addon-plant-ops", label: "Plant Operations", path: "/hr/plant-operations", icon: "ph-factory", addonSlug: "plant-operations" },
  { id: "addon-okr", label: "Strategic OKRs & Goals", path: "/okr", icon: "ph-compass", addonSlug: "okr-performance" },
];

/**
 * Additional Extension & Connector Add-on routes moved into Tenant Sidebar
 * (merged & deduplicated with resolveExtensionItems).
 */
export const TENANT_EXTRA_EXTENSION_ITEMS: TenantAddonNavItem[] = [
  { id: "ext-all-apps", label: "All Apps Catalog", path: "/apps/integrations/all-apps", icon: "ph-storefront" },
  { id: "ext-planning-kanban", label: "Planning Kanban", path: "/addons/planning/charters/kanban", icon: "ph-kanban", addonSlug: "planning" },
  { id: "ext-learning-analytics", label: "Learning Analytics", path: "/learning-analytics", icon: "ph-chart-pie-slice", addonSlug: "learning-lms" },
  { id: "ext-ai-usage", label: "AI Assistant Usage", path: "/addons/ai-assistant/usage", icon: "ph-robot", addonSlug: "ai-assistant" },
  { id: "ext-ai-doc", label: "AI Document Generator", path: "/addons/ai-document/generate", icon: "ph-file-arrow-up", addonSlug: "ai-document" },
  { id: "ext-webhook-endpoints", label: "Webhook Endpoints", path: "/addons/webhook/endpoints", icon: "ph-webhooks-logo", addonSlug: "webhook" },
  { id: "ext-call-history", label: "Call History", path: "/call-history", icon: "ph-phone-call", addonSlug: "twilio-sms" },
  { id: "ext-tally", label: "TallyPrime XML Bridge", path: "/tally-importer", icon: "ph-arrows-left-right", addonSlug: "tally-importer" },
  { id: "ext-currencies", label: "Currencies & FX", path: "/currencies", icon: "ph-coins", addonSlug: "multi-currency" },
  { id: "ext-biometric-sync", label: "Biometric Sync", path: "/tenant/biometric-sync", icon: "ph-fingerprint", addonSlug: "biometric-sync" },
  { id: "ext-custom-fields", label: "Dynamic Custom Fields", path: "/custom-fields", icon: "ph-sliders-horizontal", addonSlug: "custom-fields" },
  { id: "ext-workflow-studio", label: "Workflow DAG & iPaaS Studio", path: "/workflows", icon: "ph-flow-arrow", addonSlug: "workflows" },
  { id: "ext-esignature", label: "E-Signature Studio", path: "/esignature", icon: "ph-signature", addonSlug: "signature" },
  { id: "ext-performance-indicator", label: "Performance Indicators & XP", path: "/hr/performance/indicators", icon: "ph-chart-line-up", addonSlug: "okr-performance" },
];

/**
 * All /hr/*-prefixed paths that belong to Tenant Add-ons.
 * Used to keep Tenant/Super Admins inside the Tenant Sidebar when opening these
 * add-ons and to exclude add-on routes from HR-only search.
 */
export const TENANT_ADDON_HR_PATHS: string[] = TENANT_HR_ADDON_ITEMS
  .map((i) => i.path)
  .filter((p) => p.startsWith("/hr/"));

export function isTenantAddonHrRoute(pathname: string): boolean {
  const clean = String(pathname || "").split("?")[0].replace(/\/+$/, "");
  return TENANT_ADDON_HR_PATHS.some((p) => clean === p || clean.startsWith(`${p}/`));
}
