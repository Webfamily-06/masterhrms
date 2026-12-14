"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tenantWishesSettingSchema = exports.templatePayloadSchema = exports.updateGlobalNotificationSchema = exports.createGlobalNotificationSchema = exports.maintenanceSchema = exports.audienceSelectionSchema = exports.displayConfigSchema = exports.channelsSchema = exports.isoDateOptSchema = exports.optionalSafeUrlSchema = exports.AUDIENCE_MODES = exports.MAINTENANCE_LIFECYCLE_STATUSES = exports.MAINTENANCE_TYPES = exports.POPUP_TYPES = exports.POPUP_FREQUENCIES = exports.GLOBAL_NOTIFICATION_STATUSES = exports.GLOBAL_NOTIFICATION_PRIORITIES = exports.GLOBAL_NOTIFICATION_CATEGORIES = void 0;
const zod_1 = require("zod");
exports.GLOBAL_NOTIFICATION_CATEGORIES = [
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
];
exports.GLOBAL_NOTIFICATION_PRIORITIES = ["low", "normal", "high", "critical"];
exports.GLOBAL_NOTIFICATION_STATUSES = [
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
];
exports.POPUP_FREQUENCIES = [
    "once_per_user",
    "once_per_session",
    "every_login_until_acknowledged",
    "until_expiry",
    "custom",
];
exports.POPUP_TYPES = [
    "standard_announcement",
    "image_announcement",
    "maintenance_warning",
    "critical_emergency",
    "festival_wishes",
    "birthday_wishes",
    "work_anniversary",
    "product_update",
    "policy_update",
];
exports.MAINTENANCE_TYPES = [
    "scheduled_maintenance",
    "emergency_maintenance",
    "partial_service_interruption",
    "database_maintenance",
    "api_maintenance",
    "mobile_app_maintenance",
    "infrastructure_maintenance",
    "feature_specific_maintenance",
];
exports.MAINTENANCE_LIFECYCLE_STATUSES = [
    "draft",
    "scheduled",
    "notification_sent",
    "maintenance_active",
    "maintenance_completed",
    "cancelled",
];
exports.AUDIENCE_MODES = [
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
];
exports.optionalSafeUrlSchema = zod_1.z
    .string()
    .trim()
    .max(1000)
    .refine((v) => v === "" ||
    (v.startsWith("/") && !v.startsWith("//")) ||
    /^https?:\/\//i.test(v), { message: "URL must be a safe relative path (/...) or http(s):// link." })
    .nullable()
    .optional();
exports.isoDateOptSchema = zod_1.z
    .string()
    .min(1)
    .refine((v) => !Number.isNaN(Date.parse(v)), { message: "Invalid ISO timestamp" })
    .nullable()
    .optional();
exports.channelsSchema = zod_1.z
    .object({
    inApp: zod_1.z.boolean().default(true),
    mobilePush: zod_1.z.boolean().default(true),
    inAppPopup: zod_1.z.boolean().default(false),
    webPush: zod_1.z.boolean().default(true),
    email: zod_1.z.boolean().default(false),
})
    .default({
    inApp: true,
    mobilePush: true,
    inAppPopup: false,
    webPush: true,
    email: false,
});
exports.displayConfigSchema = zod_1.z
    .object({
    showInNotificationCenter: zod_1.z.boolean().default(true),
    showAsPopup: zod_1.z.boolean().default(false),
    showAsPush: zod_1.z.boolean().default(true),
    showOnDashboard: zod_1.z.boolean().default(false),
    showOnLogin: zod_1.z.boolean().default(false),
    pinAnnouncement: zod_1.z.boolean().default(false),
    allowDismiss: zod_1.z.boolean().default(true),
    requireAcknowledgement: zod_1.z.boolean().default(false),
    popupFrequency: zod_1.z.enum(exports.POPUP_FREQUENCIES).default("once_per_user"),
    customFrequencyHours: zod_1.z.number().int().min(1).max(720).nullable().optional(),
    popupType: zod_1.z.enum(exports.POPUP_TYPES).optional(),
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
exports.audienceSelectionSchema = zod_1.z
    .object({
    mode: zod_1.z.enum(exports.AUDIENCE_MODES).default("global_all_tenants"),
    tenantIds: zod_1.z.array(zod_1.z.string().trim().min(1)).max(500).optional(),
    planIds: zod_1.z.array(zod_1.z.string().trim().min(1)).max(50).optional(),
    roleNames: zod_1.z.array(zod_1.z.string().trim().min(1)).max(50).optional(),
    workspaceRoleIds: zod_1.z.array(zod_1.z.string().trim().min(1)).max(100).optional(),
    departmentIds: zod_1.z.array(zod_1.z.string().trim().min(1)).max(200).optional(),
    branchIds: zod_1.z.array(zod_1.z.string().trim().min(1)).max(200).optional(),
    userIds: zod_1.z.array(zod_1.z.string().trim().min(1)).max(500).optional(),
})
    .default({ mode: "global_all_tenants" });
exports.maintenanceSchema = zod_1.z
    .object({
    maintenanceType: zod_1.z.enum(exports.MAINTENANCE_TYPES).default("scheduled_maintenance"),
    severity: zod_1.z.enum(exports.GLOBAL_NOTIFICATION_PRIORITIES).default("high"),
    affectedApplication: zod_1.z
        .enum(["all", "web_cms", "mobile_app", "api", "ess", "hr"])
        .default("all"),
    affectedModules: zod_1.z.array(zod_1.z.string().trim().min(1).max(80)).max(30).default([]),
    instructions: zod_1.z.string().trim().max(2000).nullable().optional(),
    supportContact: zod_1.z.string().trim().max(200).nullable().optional(),
    lifecycleStatus: zod_1.z.enum(exports.MAINTENANCE_LIFECYCLE_STATUSES).default("draft"),
    startAt: exports.isoDateOptSchema,
    expectedEndAt: exports.isoDateOptSchema,
    actualEndAt: exports.isoDateOptSchema,
    completionNotifiedAt: exports.isoDateOptSchema,
})
    .nullable()
    .optional();
exports.createGlobalNotificationSchema = zod_1.z
    .object({
    title: zod_1.z.string().trim().min(1, "Title is required").max(200),
    shortDescription: zod_1.z.string().trim().max(320).nullable().optional(),
    message: zod_1.z.string().trim().min(1, "Message is required").max(5000),
    category: zod_1.z.enum(exports.GLOBAL_NOTIFICATION_CATEGORIES).default("general_announcement"),
    customCategory: zod_1.z.string().trim().max(80).nullable().optional(),
    priority: zod_1.z.enum(exports.GLOBAL_NOTIFICATION_PRIORITIES).default("normal"),
    icon: zod_1.z.string().trim().max(80).nullable().optional(),
    imageUrl: exports.optionalSafeUrlSchema,
    attachmentMetadata: zod_1.z
        .object({
        url: exports.optionalSafeUrlSchema,
        fileName: zod_1.z.string().trim().max(200).optional(),
        mimeType: zod_1.z.string().trim().max(120).optional(),
        sizeBytes: zod_1.z.number().int().nonnegative().optional(),
    })
        .nullable()
        .optional(),
    actionLabel: zod_1.z.string().trim().max(80).nullable().optional(),
    actionUrl: exports.optionalSafeUrlSchema,
    audience: exports.audienceSelectionSchema,
    channels: exports.channelsSchema,
    displayConfig: exports.displayConfigSchema,
    maintenance: exports.maintenanceSchema,
    isRecurring: zod_1.z.boolean().default(false),
    recurrenceRule: zod_1.z.string().trim().max(120).nullable().optional(),
    templateId: zod_1.z.string().trim().max(36).nullable().optional(),
    publishMode: zod_1.z.enum(["draft", "immediate", "scheduled"]).default("draft"),
    scheduledAt: exports.isoDateOptSchema,
    expiresAt: exports.isoDateOptSchema,
})
    .superRefine((data, ctx) => {
    if (data.publishMode === "scheduled" && !data.scheduledAt) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["scheduledAt"],
            message: "Scheduled timestamp is required when scheduling a notification.",
        });
    }
    if (data.scheduledAt && data.expiresAt) {
        if (Date.parse(data.expiresAt) <= Date.parse(data.scheduledAt)) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ["expiresAt"],
                message: "Expiry time must be after scheduled start time.",
            });
        }
    }
    if ((data.audience.mode === "tenant_selected" ||
        data.audience.mode === "tenant_admins" ||
        data.audience.mode === "tenant_hr" ||
        data.audience.mode === "tenant_employees") &&
        (!data.audience.tenantIds || data.audience.tenantIds.length === 0)) {
        // Allow tenant_admins / tenant_hr / tenant_employees across all tenants if tenantIds omitted,
        // but require tenantIds for explicit tenant_selected mode.
        if (data.audience.mode === "tenant_selected") {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ["audience", "tenantIds"],
                message: "Select at least one tenant workspace.",
            });
        }
    }
    if (data.audience.mode === "tenant_plans" && (!data.audience.planIds || data.audience.planIds.length === 0)) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["audience", "planIds"],
            message: "Select at least one subscription plan.",
        });
    }
    if (data.audience.mode === "individual" &&
        (!data.audience.userIds || data.audience.userIds.length === 0)) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["audience", "userIds"],
            message: "Select at least one individual user.",
        });
    }
});
exports.updateGlobalNotificationSchema = zod_1.z.object({
    title: zod_1.z.string().trim().min(1).max(200).optional(),
    shortDescription: zod_1.z.string().trim().max(320).nullable().optional(),
    message: zod_1.z.string().trim().min(1).max(5000).optional(),
    category: zod_1.z.enum(exports.GLOBAL_NOTIFICATION_CATEGORIES).optional(),
    customCategory: zod_1.z.string().trim().max(80).nullable().optional(),
    priority: zod_1.z.enum(exports.GLOBAL_NOTIFICATION_PRIORITIES).optional(),
    icon: zod_1.z.string().trim().max(80).nullable().optional(),
    imageUrl: exports.optionalSafeUrlSchema,
    attachmentMetadata: zod_1.z.any().nullable().optional(),
    actionLabel: zod_1.z.string().trim().max(80).nullable().optional(),
    actionUrl: exports.optionalSafeUrlSchema,
    audience: exports.audienceSelectionSchema.optional(),
    channels: exports.channelsSchema.optional(),
    displayConfig: exports.displayConfigSchema.optional(),
    maintenance: exports.maintenanceSchema,
    isRecurring: zod_1.z.boolean().optional(),
    recurrenceRule: zod_1.z.string().trim().max(120).nullable().optional(),
    scheduledAt: exports.isoDateOptSchema,
    expiresAt: exports.isoDateOptSchema,
    status: zod_1.z.enum(exports.GLOBAL_NOTIFICATION_STATUSES).optional(),
});
exports.templatePayloadSchema = zod_1.z.object({
    name: zod_1.z.string().trim().min(1, "Template name is required").max(160),
    category: zod_1.z.enum(exports.GLOBAL_NOTIFICATION_CATEGORIES).default("general_announcement"),
    title: zod_1.z.string().trim().min(1, "Title is required").max(200),
    shortDescription: zod_1.z.string().trim().max(320).nullable().optional(),
    message: zod_1.z.string().trim().min(1, "Message is required").max(5000),
    defaultImageUrl: exports.optionalSafeUrlSchema,
    defaultPriority: zod_1.z.enum(exports.GLOBAL_NOTIFICATION_PRIORITIES).default("normal"),
    defaultChannelsJson: exports.channelsSchema.optional(),
    defaultPopupConfigJson: exports.displayConfigSchema.optional(),
    defaultCtaLabel: zod_1.z.string().trim().max(80).nullable().optional(),
    defaultCtaUrl: exports.optionalSafeUrlSchema,
    language: zod_1.z.string().trim().min(2).max(16).default("en"),
    status: zod_1.z.enum(["active", "inactive"]).default("active"),
});
exports.tenantWishesSettingSchema = zod_1.z.object({
    tenantId: zod_1.z.string().trim().min(1),
    enabled: zod_1.z.boolean(),
    birthdayEnabled: zod_1.z.boolean().default(true),
    workAnniversaryEnabled: zod_1.z.boolean().default(true),
    festivalEnabled: zod_1.z.boolean().default(true),
    companyAnniversaryEnabled: zod_1.z.boolean().default(false),
    companyFoundedDate: exports.isoDateOptSchema,
    audienceScope: zod_1.z.enum(["recipient_only", "department", "tenant_all"]).default("recipient_only"),
    sendTimeUtc: zod_1.z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm UTC format")
        .default("09:00"),
    channelsJson: exports.channelsSchema.optional(),
    birthdayTemplateId: zod_1.z.string().trim().max(36).nullable().optional(),
    anniversaryTemplateId: zod_1.z.string().trim().max(36).nullable().optional(),
    festivalTemplateId: zod_1.z.string().trim().max(36).nullable().optional(),
});
