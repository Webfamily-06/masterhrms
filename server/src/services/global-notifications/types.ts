import { z } from "zod";

export const GLOBAL_NOTIFICATION_CATEGORIES = [
  "general_announcement",
  "important_announcement",
  "maintenance",
  "emergency",
  "hr_announcement",
  "employee_announcement",
  "birthday_wishes",
  "work_anniversary",
  "festival_wishes",
  "product_updates",
  "policy_updates",
  "security_alerts",
  "custom",
] as const;

export type GlobalNotificationCategory = (typeof GLOBAL_NOTIFICATION_CATEGORIES)[number];

export const GLOBAL_NOTIFICATION_PRIORITIES = ["low", "normal", "high", "critical"] as const;
export type GlobalNotificationPriority = (typeof GLOBAL_NOTIFICATION_PRIORITIES)[number];

export const GLOBAL_NOTIFICATION_STATUSES = [
  "draft",
  "scheduled",
  "queued",
  "processing",
  "published",
  "active",
  "completed",
  "expired",
  "cancelled",
  "failed",
] as const;
export type GlobalNotificationStatus = (typeof GLOBAL_NOTIFICATION_STATUSES)[number];

export const POPUP_FREQUENCIES = [
  "once_per_user",
  "once_per_session",
  "every_login_until_acknowledged",
  "until_expiry",
  "custom",
] as const;
export type PopupFrequency = (typeof POPUP_FREQUENCIES)[number];

export const POPUP_TYPES = [
  "standard_announcement",
  "image_announcement",
  "maintenance_warning",
  "critical_emergency",
  "festival_wishes",
  "birthday_wishes",
  "work_anniversary",
  "product_update",
  "policy_update",
] as const;
export type PopupType = (typeof POPUP_TYPES)[number];

export const MAINTENANCE_TYPES = [
  "scheduled_maintenance",
  "emergency_maintenance",
  "partial_service_interruption",
  "database_maintenance",
  "api_maintenance",
  "mobile_app_maintenance",
  "infrastructure_maintenance",
  "feature_specific_maintenance",
] as const;
export type MaintenanceType = (typeof MAINTENANCE_TYPES)[number];

export const MAINTENANCE_LIFECYCLE_STATUSES = [
  "draft",
  "scheduled",
  "notification_sent",
  "maintenance_active",
  "maintenance_completed",
  "cancelled",
] as const;
export type MaintenanceLifecycleStatus = (typeof MAINTENANCE_LIFECYCLE_STATUSES)[number];

export const AUDIENCE_MODES = [
  "global_all_tenants",
  "global_all_hr",
  "global_all_employees",
  "global_all_users",
  "global_mobile_users",
  "tenant_selected",
  "tenant_plans",
  "tenant_admins",
  "tenant_hr",
  "tenant_employees",
  "role_based",
  "department_based",
  "individual",
] as const;
export type AudienceMode = (typeof AUDIENCE_MODES)[number];

export interface NotificationChannelsConfig {
  inApp: boolean;
  mobilePush: boolean;
  inAppPopup: boolean;
  webPush: boolean;
  email: boolean;
}

export interface NotificationDisplayConfig {
  showInNotificationCenter: boolean;
  showAsPopup: boolean;
  showAsPush: boolean;
  showOnDashboard: boolean;
  showOnLogin: boolean;
  pinAnnouncement: boolean;
  allowDismiss: boolean;
  requireAcknowledgement: boolean;
  popupFrequency: PopupFrequency;
  customFrequencyHours?: number | null;
  popupType?: PopupType;
}

export interface MaintenanceConfigPayload {
  maintenanceType: MaintenanceType;
  severity: GlobalNotificationPriority;
  affectedApplication: "all" | "web_cms" | "mobile_app" | "api" | "ess" | "hr";
  affectedModules: string[];
  instructions?: string | null;
  supportContact?: string | null;
  lifecycleStatus: MaintenanceLifecycleStatus;
  startAt?: string | null;
  expectedEndAt?: string | null;
  actualEndAt?: string | null;
  completionNotifiedAt?: string | null;
}

export interface AudienceSelectionPayload {
  mode: AudienceMode;
  tenantIds?: string[];
  planIds?: string[];
  roleNames?: string[];
  workspaceRoleIds?: string[];
  departmentIds?: string[];
  branchIds?: string[];
  userIds?: string[];
}

export const optionalSafeUrlSchema = z
  .string()
  .trim()
  .max(1000)
  .refine(
    (v) =>
      v === "" ||
      (v.startsWith("/") && !v.startsWith("//")) ||
      /^https?:\/\//i.test(v),
    { message: "URL must be a safe relative path (/...) or http(s):// link." }
  )
  .nullable()
  .optional();

export const isoDateOptSchema = z
  .string()
  .min(1)
  .refine((v) => !Number.isNaN(Date.parse(v)), { message: "Invalid ISO timestamp" })
  .nullable()
  .optional();

export const channelsSchema = z
  .object({
    inApp: z.boolean().default(true),
    mobilePush: z.boolean().default(true),
    inAppPopup: z.boolean().default(false),
    webPush: z.boolean().default(true),
    email: z.boolean().default(false),
  })
  .default({
    inApp: true,
    mobilePush: true,
    inAppPopup: false,
    webPush: true,
    email: false,
  });

export const displayConfigSchema = z
  .object({
    showInNotificationCenter: z.boolean().default(true),
    showAsPopup: z.boolean().default(false),
    showAsPush: z.boolean().default(true),
    showOnDashboard: z.boolean().default(false),
    showOnLogin: z.boolean().default(false),
    pinAnnouncement: z.boolean().default(false),
    allowDismiss: z.boolean().default(true),
    requireAcknowledgement: z.boolean().default(false),
    popupFrequency: z.enum(POPUP_FREQUENCIES).default("once_per_user"),
    customFrequencyHours: z.number().int().min(1).max(720).nullable().optional(),
    popupType: z.enum(POPUP_TYPES).optional(),
  })
  .default({
    showInNotificationCenter: true,
    showAsPopup: false,
    showAsPush: true,
    showOnDashboard: false,
    showOnLogin: false,
    pinAnnouncement: false,
    allowDismiss: true,
    requireAcknowledgement: false,
    popupFrequency: "once_per_user",
  });

export const audienceSelectionSchema = z
  .object({
    mode: z.enum(AUDIENCE_MODES).default("global_all_tenants"),
    tenantIds: z.array(z.string().trim().min(1)).max(500).optional(),
    planIds: z.array(z.string().trim().min(1)).max(50).optional(),
    roleNames: z.array(z.string().trim().min(1)).max(50).optional(),
    workspaceRoleIds: z.array(z.string().trim().min(1)).max(100).optional(),
    departmentIds: z.array(z.string().trim().min(1)).max(200).optional(),
    branchIds: z.array(z.string().trim().min(1)).max(200).optional(),
    userIds: z.array(z.string().trim().min(1)).max(500).optional(),
  })
  .default({ mode: "global_all_tenants" });

export const maintenanceSchema = z
  .object({
    maintenanceType: z.enum(MAINTENANCE_TYPES).default("scheduled_maintenance"),
    severity: z.enum(GLOBAL_NOTIFICATION_PRIORITIES).default("high"),
    affectedApplication: z
      .enum(["all", "web_cms", "mobile_app", "api", "ess", "hr"])
      .default("all"),
    affectedModules: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
    instructions: z.string().trim().max(2000).nullable().optional(),
    supportContact: z.string().trim().max(200).nullable().optional(),
    lifecycleStatus: z.enum(MAINTENANCE_LIFECYCLE_STATUSES).default("draft"),
    startAt: isoDateOptSchema,
    expectedEndAt: isoDateOptSchema,
    actualEndAt: isoDateOptSchema,
    completionNotifiedAt: isoDateOptSchema,
  })
  .nullable()
  .optional();

export const createGlobalNotificationSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(200),
    shortDescription: z.string().trim().max(320).nullable().optional(),
    message: z.string().trim().min(1, "Message is required").max(5000),
    category: z.enum(GLOBAL_NOTIFICATION_CATEGORIES).default("general_announcement"),
    customCategory: z.string().trim().max(80).nullable().optional(),
    priority: z.enum(GLOBAL_NOTIFICATION_PRIORITIES).default("normal"),
    icon: z.string().trim().max(80).nullable().optional(),
    imageUrl: optionalSafeUrlSchema,
    attachmentMetadata: z
      .object({
        url: optionalSafeUrlSchema,
        fileName: z.string().trim().max(200).optional(),
        mimeType: z.string().trim().max(120).optional(),
        sizeBytes: z.number().int().nonnegative().optional(),
      })
      .nullable()
      .optional(),
    actionLabel: z.string().trim().max(80).nullable().optional(),
    actionUrl: optionalSafeUrlSchema,
    audience: audienceSelectionSchema,
    channels: channelsSchema,
    displayConfig: displayConfigSchema,
    maintenance: maintenanceSchema,
    isRecurring: z.boolean().default(false),
    recurrenceRule: z.string().trim().max(120).nullable().optional(),
    templateId: z.string().trim().max(36).nullable().optional(),
    publishMode: z.enum(["draft", "immediate", "scheduled"]).default("draft"),
    scheduledAt: isoDateOptSchema,
    expiresAt: isoDateOptSchema,
  })
  .superRefine((data, ctx) => {
    if (data.publishMode === "scheduled" && !data.scheduledAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["scheduledAt"],
        message: "Scheduled timestamp is required when scheduling a notification.",
      });
    }
    if (data.scheduledAt && data.expiresAt) {
      if (Date.parse(data.expiresAt) <= Date.parse(data.scheduledAt)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["expiresAt"],
          message: "Expiry time must be after scheduled start time.",
        });
      }
    }
    if (
      (data.audience.mode === "tenant_selected" ||
        data.audience.mode === "tenant_admins" ||
        data.audience.mode === "tenant_hr" ||
        data.audience.mode === "tenant_employees") &&
      (!data.audience.tenantIds || data.audience.tenantIds.length === 0)
    ) {
      // Allow tenant_admins / tenant_hr / tenant_employees across all tenants if tenantIds omitted,
      // but require tenantIds for explicit tenant_selected mode.
      if (data.audience.mode === "tenant_selected") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["audience", "tenantIds"],
          message: "Select at least one tenant workspace.",
        });
      }
    }
    if (data.audience.mode === "tenant_plans" && (!data.audience.planIds || data.audience.planIds.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["audience", "planIds"],
        message: "Select at least one subscription plan.",
      });
    }
    if (
      data.audience.mode === "individual" &&
      (!data.audience.userIds || data.audience.userIds.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["audience", "userIds"],
        message: "Select at least one individual user.",
      });
    }
  });

export const updateGlobalNotificationSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  shortDescription: z.string().trim().max(320).nullable().optional(),
  message: z.string().trim().min(1).max(5000).optional(),
  category: z.enum(GLOBAL_NOTIFICATION_CATEGORIES).optional(),
  customCategory: z.string().trim().max(80).nullable().optional(),
  priority: z.enum(GLOBAL_NOTIFICATION_PRIORITIES).optional(),
  icon: z.string().trim().max(80).nullable().optional(),
  imageUrl: optionalSafeUrlSchema,
  attachmentMetadata: z.any().nullable().optional(),
  actionLabel: z.string().trim().max(80).nullable().optional(),
  actionUrl: optionalSafeUrlSchema,
  audience: audienceSelectionSchema.optional(),
  channels: channelsSchema.optional(),
  displayConfig: displayConfigSchema.optional(),
  maintenance: maintenanceSchema,
  isRecurring: z.boolean().optional(),
  recurrenceRule: z.string().trim().max(120).nullable().optional(),
  scheduledAt: isoDateOptSchema,
  expiresAt: isoDateOptSchema,
  status: z.enum(GLOBAL_NOTIFICATION_STATUSES).optional(),
});

export const templatePayloadSchema = z.object({
  name: z.string().trim().min(1, "Template name is required").max(160),
  category: z.enum(GLOBAL_NOTIFICATION_CATEGORIES).default("general_announcement"),
  title: z.string().trim().min(1, "Title is required").max(200),
  shortDescription: z.string().trim().max(320).nullable().optional(),
  message: z.string().trim().min(1, "Message is required").max(5000),
  defaultImageUrl: optionalSafeUrlSchema,
  defaultPriority: z.enum(GLOBAL_NOTIFICATION_PRIORITIES).default("normal"),
  defaultChannelsJson: channelsSchema.optional(),
  defaultPopupConfigJson: displayConfigSchema.optional(),
  defaultCtaLabel: z.string().trim().max(80).nullable().optional(),
  defaultCtaUrl: optionalSafeUrlSchema,
  language: z.string().trim().min(2).max(16).default("en"),
  status: z.enum(["active", "inactive"]).default("active"),
});

export const tenantWishesSettingSchema = z.object({
  tenantId: z.string().trim().min(1),
  enabled: z.boolean(),
  birthdayEnabled: z.boolean().default(true),
  workAnniversaryEnabled: z.boolean().default(true),
  festivalEnabled: z.boolean().default(true),
  companyAnniversaryEnabled: z.boolean().default(false),
  companyFoundedDate: isoDateOptSchema,
  audienceScope: z.enum(["recipient_only", "department", "tenant_all"]).default("recipient_only"),
  sendTimeUtc: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm UTC format")
    .default("09:00"),
  channelsJson: channelsSchema.optional(),
  birthdayTemplateId: z.string().trim().max(36).nullable().optional(),
  anniversaryTemplateId: z.string().trim().max(36).nullable().optional(),
  festivalTemplateId: z.string().trim().max(36).nullable().optional(),
});
