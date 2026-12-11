export interface GlobalNotificationItem {
  id: string;
  title: string;
  shortDescription?: string | null;
  message: string;
  category: string;
  customCategory?: string | null;
  priority: "low" | "normal" | "high" | "critical";
  icon?: string | null;
  imageUrl?: string | null;
  attachmentMetadata?: {
    url?: string | null;
    fileName?: string;
    mimeType?: string;
    sizeBytes?: number;
  } | null;
  actionLabel?: string | null;
  actionUrl?: string | null;
  audienceType: string;
  audienceConfigJson?: AudienceConfig | null;
  channelsJson?: ChannelsConfig | null;
  displayConfigJson?: DisplayConfig | null;
  maintenanceJson?: MaintenanceConfig | null;
  isRecurring?: boolean;
  recurrenceRule?: string | null;
  templateId?: string | null;
  status: string;
  scheduledAt?: string | null;
  publishedAt?: string | null;
  expiresAt?: string | null;
  cancelledAt?: string | null;
  targetTenantCount: number;
  targetUserCount: number;
  deliveredCount: number;
  failedCount: number;
  pendingCount: number;
  readCount: number;
  acknowledgedCount: number;
  createdBy: string;
  createdByEmail?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AudienceConfig {
  mode: string;
  tenantIds?: string[];
  planIds?: string[];
  roleNames?: string[];
  workspaceRoleIds?: string[];
  departmentIds?: string[];
  branchIds?: string[];
  userIds?: string[];
}

export interface ChannelsConfig {
  inApp: boolean;
  mobilePush: boolean;
  inAppPopup: boolean;
  webPush: boolean;
  email: boolean;
}

export interface DisplayConfig {
  showInNotificationCenter: boolean;
  showAsPopup: boolean;
  showAsPush: boolean;
  showOnDashboard: boolean;
  showOnLogin: boolean;
  pinAnnouncement: boolean;
  allowDismiss: boolean;
  requireAcknowledgement: boolean;
  popupFrequency:
    | "once_per_user"
    | "once_per_session"
    | "every_login_until_acknowledged"
    | "until_expiry"
    | "custom";
  customFrequencyHours?: number | null;
  popupType?: string;
}

export interface MaintenanceConfig {
  maintenanceType: string;
  severity: "low" | "normal" | "high" | "critical";
  affectedApplication: "all" | "web_cms" | "mobile_app" | "api" | "ess" | "hr";
  affectedModules: string[];
  instructions?: string | null;
  supportContact?: string | null;
  lifecycleStatus:
    | "draft"
    | "scheduled"
    | "notification_sent"
    | "maintenance_active"
    | "maintenance_completed"
    | "cancelled";
  startAt?: string | null;
  expectedEndAt?: string | null;
  actualEndAt?: string | null;
  completionNotifiedAt?: string | null;
}

export interface ChannelHealth {
  inApp: { configured: boolean; status: string; detail: string };
  inAppPopup: { configured: boolean; status: string; detail: string };
  mobilePush: {
    configured: boolean;
    fcmConfigured: boolean;
    fcmProjectId: string | null;
    expoConfigured: boolean;
    iosRichImageNote: string;
    status: string;
    detail: string;
  };
  webPush: { configured: boolean; status: string; detail: string };
  email: { configured: boolean; status: string; detail: string };
  realtime: { socketIo: boolean; pusher: boolean; status: string };
}

export interface NotificationTemplateItem {
  id: string;
  name: string;
  category: string;
  title: string;
  shortDescription?: string | null;
  message: string;
  defaultImageUrl?: string | null;
  defaultPriority: "low" | "normal" | "high" | "critical";
  defaultChannelsJson?: ChannelsConfig | null;
  defaultPopupConfigJson?: DisplayConfig | null;
  defaultCtaLabel?: string | null;
  defaultCtaUrl?: string | null;
  language: string;
  status: "active" | "inactive";
  isSystem: boolean;
  updatedAt: string;
}

export interface TenantWishesItem {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  enabled: boolean;
  birthdayEnabled: boolean;
  workAnniversaryEnabled: boolean;
  festivalEnabled: boolean;
  companyAnniversaryEnabled: boolean;
  companyFoundedDate?: string | null;
  audienceScope: "recipient_only" | "department" | "tenant_all";
  sendTimeUtc: string;
  channelsJson: ChannelsConfig;
  lastRunDate?: string | null;
}

export const CATEGORY_OPTIONS = [
  { value: "general_announcement", label: "General Announcement", icon: "ph-duotone ph-megaphone" },
  { value: "important_announcement", label: "Important Announcement", icon: "ph-duotone ph-bell-ringing" },
  { value: "maintenance", label: "Maintenance", icon: "ph-duotone ph-wrench" },
  { value: "emergency", label: "Emergency", icon: "ph-duotone ph-warning-octagon" },
  { value: "hr_announcement", label: "HR Announcement", icon: "ph-duotone ph-users-three" },
  { value: "employee_announcement", label: "Employee Announcement", icon: "ph-duotone ph-identification-badge" },
  { value: "birthday_wishes", label: "Birthday Wishes", icon: "ph-duotone ph-cake" },
  { value: "work_anniversary", label: "Work Anniversary", icon: "ph-duotone ph-medal" },
  { value: "festival_wishes", label: "Festival Wishes", icon: "ph-duotone ph-confetti" },
  { value: "product_updates", label: "Product Updates", icon: "ph-duotone ph-rocket-launch" },
  { value: "policy_updates", label: "Policy Updates", icon: "ph-duotone ph-file-text" },
  { value: "security_alerts", label: "Security Alerts", icon: "ph-duotone ph-shield-warning" },
  { value: "custom", label: "Custom Category", icon: "ph-duotone ph-tag" },
] as const;

export const PRIORITY_OPTIONS = [
  { value: "low", label: "Low", badge: "secondary" as const },
  { value: "normal", label: "Normal", badge: "info" as const },
  { value: "high", label: "High", badge: "warning" as const },
  { value: "critical", label: "Critical", badge: "destructive" as const },
] as const;

export const POPUP_TYPE_OPTIONS = [
  { value: "standard_announcement", label: "Standard Announcement Popup" },
  { value: "image_announcement", label: "Image Announcement Popup" },
  { value: "maintenance_warning", label: "Maintenance Warning Popup" },
  { value: "critical_emergency", label: "Critical Emergency Popup" },
  { value: "festival_wishes", label: "Festival Wishes Popup" },
  { value: "birthday_wishes", label: "Birthday Wishes Popup" },
  { value: "work_anniversary", label: "Work Anniversary Popup" },
  { value: "product_update", label: "Product Update Popup" },
  { value: "policy_update", label: "Policy Update Popup" },
] as const;

export const POPUP_FREQUENCY_OPTIONS = [
  { value: "once_per_user", label: "Once per user" },
  { value: "once_per_session", label: "Once per session" },
  { value: "every_login_until_acknowledged", label: "Every login until acknowledged" },
  { value: "until_expiry", label: "Until expiry" },
  { value: "custom", label: "Custom interval (hours)" },
] as const;

export const MAINTENANCE_TYPE_OPTIONS = [
  { value: "scheduled_maintenance", label: "Scheduled Maintenance" },
  { value: "emergency_maintenance", label: "Emergency Maintenance" },
  { value: "partial_service_interruption", label: "Partial Service Interruption" },
  { value: "database_maintenance", label: "Database Maintenance" },
  { value: "api_maintenance", label: "API Maintenance" },
  { value: "mobile_app_maintenance", label: "Mobile App Maintenance" },
  { value: "infrastructure_maintenance", label: "Infrastructure Maintenance" },
  { value: "feature_specific_maintenance", label: "Feature-Specific Maintenance" },
] as const;

export const TEMPLATE_PLACEHOLDERS = [
  "{{employee_name}}",
  "{{tenant_name}}",
  "{{event_date}}",
  "{{maintenance_start}}",
  "{{maintenance_end}}",
  "{{years_of_service}}",
  "{{support_contact}}",
  "{{festival_name}}",
  "{{affected_modules}}",
] as const;

export function resolvePreviewImageUrl(url?: string | null): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("data:")) return trimmed;
  if (trimmed.startsWith("/uploads/")) return `/api${trimmed}`;
  return trimmed;
}

export function formatCategoryLabel(category: string, customCategory?: string | null): string {
  if (category === "custom" && customCategory) return customCategory;
  const hit = CATEGORY_OPTIONS.find((c) => c.value === category);
  return hit ? hit.label : category.replace(/_/g, " ");
}

export function priorityBadgeVariant(
  priority: string
): "destructive" | "warning" | "info" | "secondary" {
  if (priority === "critical") return "destructive";
  if (priority === "high") return "warning";
  if (priority === "normal") return "info";
  return "secondary";
}

export function statusBadgeVariant(
  status: string
): "success" | "warning" | "info" | "destructive" | "secondary" | "purple" {
  switch (status) {
    case "active":
    case "published":
    case "delivered":
    case "completed":
    case "maintenance_completed":
      return "success";
    case "accepted":
    case "queued":
    case "processing":
    case "notification_sent":
      return "info";
    case "scheduled":
    case "retrying":
    case "maintenance_active":
      return "warning";
    case "failed":
    case "dead_letter":
    case "cancelled":
      return "destructive";
    default:
      return "secondary";
  }
}
