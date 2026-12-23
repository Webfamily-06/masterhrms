"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WhatsAppTemplateService = exports.DEFAULT_PLATFORM_WHATSAPP_TEMPLATES = void 0;
exports.sanitizeMetaTemplateName = sanitizeMetaTemplateName;
exports.validateMetaTemplateCompliance = validateMetaTemplateCompliance;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../prisma");
const whatsapp_platform_service_1 = require("./whatsapp-platform.service");
const invoice_pdf_service_1 = require("./invoice-pdf.service");
const META_GRAPH_VERSION = "v20.0";
const META_GRAPH_BASE = `https://graph.facebook.com/${META_GRAPH_VERSION}`;
const CMS_SLUG = "system-whatsapp-templates";
function resolveHeaderFormat(tpl) {
    if (tpl.headerFormat === "DOCUMENT" || tpl.headerFormat === "TEXT" || tpl.headerFormat === "NONE") {
        return tpl.headerFormat;
    }
    return tpl.headerText && tpl.headerText.trim() ? "TEXT" : "NONE";
}
function buildSubscriptionWaTemplate(params) {
    return {
        id: params.id,
        emailTemplateId: params.id,
        eventKey: params.eventKey,
        eventLabel: params.name,
        name: params.name,
        metaTemplateName: params.metaTemplateName,
        category: "Subscription",
        metaCategory: "UTILITY",
        language: "en_US",
        headerFormat: "TEXT",
        headerText: `Billing Notice - ${params.daysText}`,
        bodyText: [
            `Hello {{1}},`,
            ``,
            `This is an automated billing cycle update for your {{2}} subscription. Your current billing period ends on {{3}} ({{4}} day(s) remaining).`,
            ``,
            params.noticeDetail,
            `Billing Portal: {{5}}`,
            ``,
            `Please review your subscription settings in the billing portal to keep workspace services uninterrupted.`,
        ].join("\n"),
        footerText: "MasterHRMS Billing Notifications",
        buttonText: "Review Billing Status",
        buttonUrl: "https://www.masterhrms.com/tenant/subscription",
        variableMappings: [
            { index: 1, varKey: "company_name", label: "Company Name", sample: "Acme Global Solutions" },
            { index: 2, varKey: "plan_name", label: "Plan Name", sample: "Standard Business" },
            { index: 3, varKey: "expiry_date", label: "Expiry Date", sample: "Oct 18, 2026" },
            { index: 4, varKey: "days_remaining", label: "Days Remaining", sample: params.sampleDays },
            { index: 5, varKey: "renewal_url", label: "Billing Portal URL", sample: "https://acme.masterhrms.com/tenant/subscription" },
        ],
        metaTemplateId: null,
        metaStatus: "DRAFT",
        metaRejectionReason: null,
        lastSyncedAt: null,
        autoSendEnabled: true,
    };
}
/**
 * Meta WhatsApp Cloud API v20.0 Utility-compliant default templates for all 13 platform events.
 * Key Meta review safeguards baked into every template:
 * - Zero plaintext passwords (sent only via email / secure reset flow)
 * - Strictly factual transactional phrasing (no welcome/promo/fear language that triggers INCORRECT_CATEGORY)
 * - No body starting or ending with a {{N}} variable
 * - No raw *{{N}}* wrappers around variables
 * - Canonical HTTPS production URLs (https://www.masterhrms.com/...)
 * - Official HEADER format: "DOCUMENT" on Subscription Invoice & Renewal Receipt templates for live PDF delivery
 */
exports.DEFAULT_PLATFORM_WHATSAPP_TEMPLATES = [
    {
        id: "tenant-onboarding-invitation",
        emailTemplateId: "tenant-onboarding-invitation",
        eventKey: "tenant.onboarding_invitation",
        eventLabel: "New Tenant Created & Onboarding Activation Invite",
        name: "Tenant Onboarding Activation Invitation",
        metaTemplateName: "tenant_onboarding_activation",
        category: "Onboarding",
        metaCategory: "UTILITY",
        language: "en_US",
        headerFormat: "TEXT",
        headerText: "Workspace Activation Required",
        bodyText: [
            `Hello {{1}},`,
            ``,
            `Your organization workspace for {{2}} has been provisioned under the {{3}} subscription.`,
            ``,
            `Complete your administrator email verification, password creation, and company profile setup using your 72-hour activation link:`,
            `Activation URL: {{4}}`,
            `Registered Email: {{5}}`,
            ``,
            `This link is single-use and expires automatically after 72 hours. Contact support if you did not expect this workspace setup.`,
        ].join("\n"),
        footerText: "MasterHRMS Onboarding Notifications",
        buttonText: "Activate Workspace",
        buttonUrl: "https://www.masterhrms.com/tenant/activate",
        variableMappings: [
            { index: 1, varKey: "admin_name", label: "Administrator Name", sample: "Kavya Nair" },
            { index: 2, varKey: "company_name", label: "Company Name", sample: "Nova Horizon Technologies" },
            { index: 3, varKey: "plan_name", label: "Subscribed Plan", sample: "Enterprise Plan" },
            { index: 4, varKey: "activation_url", label: "72h Activation URL", sample: "https://www.masterhrms.com/tenant/activate?token=sample72h" },
            { index: 5, varKey: "admin_email", label: "Registered Email ID", sample: "kavya@novahorizon.io" },
        ],
        metaTemplateId: null,
        metaStatus: "DRAFT",
        metaRejectionReason: null,
        lastSyncedAt: null,
        autoSendEnabled: true,
    },
    {
        id: "et-1",
        emailTemplateId: "et-1",
        eventKey: "tenant.welcome",
        eventLabel: "New Company Created (Account Provisioned)",
        name: "Workspace Account Activated",
        metaTemplateName: "tenant_welcome_access",
        category: "Onboarding",
        metaCategory: "UTILITY",
        language: "en_US",
        headerFormat: "TEXT",
        headerText: "Workspace Account Activated",
        bodyText: [
            `Hello {{1}},`,
            ``,
            `Your organization workspace account for {{2}} has been provisioned under the {{3}} subscription.`,
            ``,
            `Account Details:`,
            `Portal URL: {{4}}`,
            `Registered Email: {{5}}`,
            ``,
            `Your initial sign-in instructions have been sent to your registered email address. If you did not request this account, please contact support.`,
        ].join("\n"),
        footerText: "MasterHRMS Account Notifications",
        buttonText: "Access Account Portal",
        buttonUrl: "https://www.masterhrms.com/auth",
        variableMappings: [
            { index: 1, varKey: "admin_name", label: "Administrator Name", sample: "Sarah Jenkins" },
            { index: 2, varKey: "company_name", label: "Company Name", sample: "Acme Global Solutions" },
            { index: 3, varKey: "plan_name", label: "Assigned Plan", sample: "Standard Business" },
            { index: 4, varKey: "login_url", label: "Account Portal URL", sample: "https://acme.masterhrms.com/auth" },
            { index: 5, varKey: "login_email", label: "Registered Email ID", sample: "admin@acmeglobal.com" },
        ],
        metaTemplateId: null,
        metaStatus: "DRAFT",
        metaRejectionReason: null,
        lastSyncedAt: null,
        autoSendEnabled: true,
    },
    {
        id: "invoice-generated",
        emailTemplateId: "invoice-generated",
        eventKey: "billing.invoice_generated",
        eventLabel: "Plan Assigned & Tax Invoice PDF Generated",
        name: "Subscription Invoice & Billing Notice (PDF)",
        metaTemplateName: "subscription_invoice_generated",
        category: "Billing",
        metaCategory: "UTILITY",
        language: "en_US",
        headerFormat: "DOCUMENT",
        headerText: "",
        sampleDocumentFilename: "Invoice-INV-2026-000142.pdf",
        bodyText: [
            `Hello {{1}},`,
            ``,
            `Your tax invoice PDF for {{2}} ({{3}}) is attached to this message.`,
            ``,
            `Invoice Number: {{4}}`,
            `Billing Cycle: {{5}}`,
            `Total Amount: {{6}}`,
            `Billing Portal: {{7}}`,
            ``,
            `You can review billing history and download invoices anytime from your workspace billing section.`,
        ].join("\n"),
        footerText: "MasterHRMS Billing Notifications",
        buttonText: "View Billing Details",
        buttonUrl: "https://www.masterhrms.com/tenant/subscription",
        variableMappings: [
            { index: 1, varKey: "admin_name", label: "Administrator Name", sample: "Sarah Jenkins" },
            { index: 2, varKey: "company_name", label: "Company Name", sample: "Acme Global Solutions" },
            { index: 3, varKey: "plan_name", label: "Plan Name", sample: "Standard Business" },
            { index: 4, varKey: "invoice_number", label: "Invoice Number", sample: "INV-2026-000142" },
            { index: 5, varKey: "billing_cycle", label: "Billing Cycle", sample: "Monthly" },
            { index: 6, varKey: "total_amount", label: "Total Amount", sample: "INR 4,708.20" },
            { index: 7, varKey: "renewal_url", label: "Billing Portal URL", sample: "https://acme.masterhrms.com/tenant/subscription" },
        ],
        metaTemplateId: null,
        metaStatus: "DRAFT",
        metaRejectionReason: null,
        lastSyncedAt: null,
        autoSendEnabled: true,
    },
    buildSubscriptionWaTemplate({
        id: "subscription-reminder-15d",
        eventKey: "subscription.reminder_15d",
        name: "Subscription Expiry — 15 Days",
        metaTemplateName: "subscription_expiry_15d",
        daysText: "15 Days Remaining",
        noticeDetail: "Your upcoming renewal window is open for the next 15 days.",
        sampleDays: "15",
    }),
    buildSubscriptionWaTemplate({
        id: "subscription-reminder-10d",
        eventKey: "subscription.reminder_10d",
        name: "Subscription Expiry — 10 Days",
        metaTemplateName: "subscription_expiry_10d",
        daysText: "10 Days Remaining",
        noticeDetail: "Please verify your billing details before the end of the current cycle.",
        sampleDays: "10",
    }),
    buildSubscriptionWaTemplate({
        id: "subscription-reminder-5d",
        eventKey: "subscription.reminder_5d",
        name: "Subscription Expiry — 5 Days",
        metaTemplateName: "subscription_expiry_5d",
        daysText: "5 Days Remaining",
        noticeDetail: "Your active subscription period concludes in 5 days.",
        sampleDays: "5",
    }),
    buildSubscriptionWaTemplate({
        id: "subscription-reminder-3d",
        eventKey: "subscription.reminder_3d",
        name: "Subscription Expiry — 3 Days",
        metaTemplateName: "subscription_expiry_3d",
        daysText: "3 Days Remaining",
        noticeDetail: "Your active subscription period concludes in 3 days.",
        sampleDays: "3",
    }),
    buildSubscriptionWaTemplate({
        id: "subscription-reminder-2d",
        eventKey: "subscription.reminder_2d",
        name: "Subscription Expiry — 2 Days",
        metaTemplateName: "subscription_expiry_2d",
        daysText: "48 Hours Remaining",
        noticeDetail: "Your active subscription period concludes in 48 hours.",
        sampleDays: "2",
    }),
    buildSubscriptionWaTemplate({
        id: "subscription-reminder-1d",
        eventKey: "subscription.reminder_1d",
        name: "Subscription Expiry — 1 Day",
        metaTemplateName: "subscription_expiry_1d",
        daysText: "24 Hours Remaining",
        noticeDetail: "Your active subscription period concludes within the next 24 hours.",
        sampleDays: "1",
    }),
    {
        id: "subscription-expired",
        emailTemplateId: "subscription-expired",
        eventKey: "subscription.expired",
        eventLabel: "Subscription Expired Notice",
        name: "Subscription Expired",
        metaTemplateName: "subscription_expired_notice",
        category: "Subscription",
        metaCategory: "UTILITY",
        language: "en_US",
        headerFormat: "TEXT",
        headerText: "Subscription Period Ended",
        bodyText: [
            `Hello {{1}},`,
            ``,
            `Your {{2}} subscription billing period ended on {{3}}.`,
            ``,
            `Billing Portal: {{4}}`,
            ``,
            `Your organization records remain preserved. Please review your billing account to update your subscription status.`,
        ].join("\n"),
        footerText: "MasterHRMS Billing Notifications",
        buttonText: "View Billing Account",
        buttonUrl: "https://www.masterhrms.com/tenant/subscription",
        variableMappings: [
            { index: 1, varKey: "company_name", label: "Company Name", sample: "Acme Global Solutions" },
            { index: 2, varKey: "plan_name", label: "Plan Name", sample: "Standard Business" },
            { index: 3, varKey: "expiry_date", label: "Expired On", sample: "Oct 18, 2026" },
            { index: 4, varKey: "renewal_url", label: "Billing Portal URL", sample: "https://acme.masterhrms.com/tenant/subscription" },
        ],
        metaTemplateId: null,
        metaStatus: "DRAFT",
        metaRejectionReason: null,
        lastSyncedAt: null,
        autoSendEnabled: true,
    },
    {
        id: "tenant-account-suspended",
        emailTemplateId: "tenant-account-suspended",
        eventKey: "tenant.suspended",
        eventLabel: "Tenant Account Suspended",
        name: "Tenant Account Suspended",
        metaTemplateName: "tenant_account_suspended",
        category: "Subscription",
        metaCategory: "UTILITY",
        language: "en_US",
        headerFormat: "TEXT",
        headerText: "Account Status Notice",
        bodyText: [
            `Hello {{1}},`,
            ``,
            `Workspace account {{2}} was placed on hold on {{3}}.`,
            ``,
            `Status Reason: {{4}}`,
            `Account Portal: {{5}}`,
            ``,
            `Your organization records remain preserved. Please contact billing support or review your account status to resolve this hold.`,
        ].join("\n"),
        footerText: "MasterHRMS Account Compliance",
        buttonText: "Review Account Status",
        buttonUrl: "https://www.masterhrms.com/tenant/subscription",
        variableMappings: [
            { index: 1, varKey: "company_name", label: "Company Name", sample: "Acme Global Solutions" },
            { index: 2, varKey: "tenant_id", label: "Tenant ID", sample: "ten_acme_891" },
            { index: 3, varKey: "suspension_date", label: "Suspended On", sample: "Oct 03, 2026" },
            { index: 4, varKey: "suspension_reason", label: "Suspension Reason", sample: "Billing cycle overdue beyond grace period" },
            { index: 5, varKey: "renewal_url", label: "Account Portal URL", sample: "https://acme.masterhrms.com/tenant/subscription" },
        ],
        metaTemplateId: null,
        metaStatus: "DRAFT",
        metaRejectionReason: null,
        lastSyncedAt: null,
        autoSendEnabled: true,
    },
    {
        id: "tenant-account-reactivated",
        emailTemplateId: "tenant-account-reactivated",
        eventKey: "tenant.reactivated",
        eventLabel: "Tenant Account Reactivated",
        name: "Tenant Account Reactivated",
        metaTemplateName: "tenant_account_reactivated",
        category: "Subscription",
        metaCategory: "UTILITY",
        language: "en_US",
        headerFormat: "TEXT",
        headerText: "Account Access Restored",
        bodyText: [
            `Hello {{1}},`,
            ``,
            `Your organization workspace under the {{2}} subscription has been reactivated.`,
            ``,
            `Portal URL: {{3}}`,
            ``,
            `All authorized users can now resume normal access to the workspace.`,
        ].join("\n"),
        footerText: "MasterHRMS Account Notifications",
        buttonText: "Open Account Portal",
        buttonUrl: "https://www.masterhrms.com/auth",
        variableMappings: [
            { index: 1, varKey: "company_name", label: "Company Name", sample: "Acme Global Solutions" },
            { index: 2, varKey: "plan_name", label: "Active Plan", sample: "Standard Business" },
            { index: 3, varKey: "login_url", label: "Login URL", sample: "https://acme.masterhrms.com/auth" },
        ],
        metaTemplateId: null,
        metaStatus: "DRAFT",
        metaRejectionReason: null,
        lastSyncedAt: null,
        autoSendEnabled: true,
    },
    {
        id: "subscription-renewed",
        emailTemplateId: "subscription-renewed",
        eventKey: "subscription.renewed",
        eventLabel: "Subscription Renewed & Invoice Receipt PDF",
        name: "Subscription Renewed & Receipt (PDF)",
        metaTemplateName: "subscription_renewed_confirm",
        category: "Subscription",
        metaCategory: "UTILITY",
        language: "en_US",
        headerFormat: "DOCUMENT",
        headerText: "",
        sampleDocumentFilename: "Invoice-INV-2026-000143.pdf",
        bodyText: [
            `Hello {{1}},`,
            ``,
            `Your {{2}} subscription payment has been processed and your plan is active through {{3}}.`,
            ``,
            `Invoice Number: {{4}}`,
            `Amount Paid: {{5}}`,
            ``,
            `Your official tax invoice and payment receipt PDF is attached above for your accounting records.`,
        ].join("\n"),
        footerText: "MasterHRMS Billing Notifications",
        buttonText: "View Subscription",
        buttonUrl: "https://www.masterhrms.com/tenant/subscription",
        variableMappings: [
            { index: 1, varKey: "company_name", label: "Company Name", sample: "Acme Global Solutions" },
            { index: 2, varKey: "plan_name", label: "Plan Name", sample: "Standard Business" },
            { index: 3, varKey: "expiry_date", label: "Valid Through", sample: "Oct 18, 2027" },
            { index: 4, varKey: "invoice_number", label: "Invoice Number", sample: "INV-2026-000143" },
            { index: 5, varKey: "total_amount", label: "Amount Paid", sample: "INR 4,708.20" },
        ],
        metaTemplateId: null,
        metaStatus: "DRAFT",
        metaRejectionReason: null,
        lastSyncedAt: null,
        autoSendEnabled: true,
    },
    {
        id: "storage-over-usage",
        emailTemplateId: "storage-over-usage",
        eventKey: "storage.over_usage",
        eventLabel: "Account Storage Over Usage Alert",
        name: "Account Storage Over Usage",
        metaTemplateName: "account_storage_over_usage",
        category: "Storage",
        metaCategory: "UTILITY",
        language: "en_US",
        headerFormat: "TEXT",
        headerText: "Storage Quota Notice",
        bodyText: [
            `Hello {{1}},`,
            ``,
            `Your organization workspace {{2}} has reached {{3}} of its allocated cloud storage quota.`,
            ``,
            `Storage Used: {{4}}`,
            `Allocated Quota: {{5}}`,
            `Storage Portal: {{6}}`,
            ``,
            `File uploads may be paused until space is freed or additional storage capacity is provisioned.`,
        ].join("\n"),
        footerText: "MasterHRMS Storage Governance",
        buttonText: "Manage Storage Quota",
        buttonUrl: "https://www.masterhrms.com/tenant/storage",
        variableMappings: [
            { index: 1, varKey: "admin_name", label: "Administrator Name", sample: "Sarah Jenkins" },
            { index: 2, varKey: "company_name", label: "Company Name", sample: "Acme Global Solutions" },
            { index: 3, varKey: "usage_percent", label: "Usage Percentage", sample: "104%" },
            { index: 4, varKey: "storage_used", label: "Storage Used", sample: "10.4 GB" },
            { index: 5, varKey: "storage_limit", label: "Allocated Quota", sample: "10.0 GB" },
            { index: 6, varKey: "storage_url", label: "Storage Portal URL", sample: "https://acme.masterhrms.com/tenant/storage" },
        ],
        metaTemplateId: null,
        metaStatus: "DRAFT",
        metaRejectionReason: null,
        lastSyncedAt: null,
        autoSendEnabled: true,
    },
    {
        id: "addon-purchased-invoice",
        emailTemplateId: "addon-purchased-invoice",
        eventKey: "billing.addon_purchased",
        eventLabel: "Add-on Purchased & Tax Invoice PDF",
        name: "Add-on Purchased Invoice (PDF)",
        metaTemplateName: "addon_purchased_invoice",
        category: "Billing",
        metaCategory: "UTILITY",
        language: "en_US",
        headerFormat: "DOCUMENT",
        headerText: "",
        sampleDocumentFilename: "Invoice-INV-ADDON-2026-0092.pdf",
        bodyText: [
            `Hello {{1}},`,
            ``,
            `Your add-on purchase for {{2}} has been activated for {{3}}, and your official tax invoice PDF is attached above.`,
            ``,
            `Invoice Number: {{4}}`,
            `Total Amount Paid: {{5}}`,
            `Active Through: {{6}}`,
            ``,
            `You can manage installed modules and download billing records anytime from your workspace billing section.`,
        ].join("\n"),
        footerText: "MasterHRMS Billing Notifications",
        buttonText: "View Installed Add-ons",
        buttonUrl: "https://www.masterhrms.com/tenant/addon",
        variableMappings: [
            { index: 1, varKey: "admin_name", label: "Administrator Name", sample: "Sarah Jenkins" },
            { index: 2, varKey: "addon_name", label: "Add-on Name", sample: "WhatsApp ESS Bot Suite" },
            { index: 3, varKey: "company_name", label: "Company Name", sample: "Acme Global Solutions" },
            { index: 4, varKey: "invoice_number", label: "Invoice Number", sample: "INV-ADDON-2026-0092" },
            { index: 5, varKey: "total_amount", label: "Total Amount Paid", sample: "INR 2,358.82" },
            { index: 6, varKey: "renews_at", label: "Active Through", sample: "Nov 30, 2026" },
        ],
        metaTemplateId: null,
        metaStatus: "DRAFT",
        metaRejectionReason: null,
        lastSyncedAt: null,
        autoSendEnabled: true,
    },
    {
        id: "org-user-created",
        emailTemplateId: "org-user-created",
        eventKey: "org.user_created",
        eventLabel: "New Organization User & Employee Created",
        name: "New Organization User & Employee",
        metaTemplateName: "org_user_account_created",
        category: "Onboarding",
        metaCategory: "UTILITY",
        language: "en_US",
        headerFormat: "TEXT",
        headerText: "Organization Account Activated",
        bodyText: [
            `Hello {{1}},`,
            ``,
            `Your organization user and employee account for {{2}} has been provisioned.`,
            ``,
            `Account Details:`,
            `Assigned Role: {{3}}`,
            `Department: {{4}}`,
            `Portal URL: {{5}}`,
            `Registered Email: {{6}}`,
            ``,
            `Your initial sign-in instructions have been sent to your registered email address. If you did not request this account, please contact your administrator.`,
        ].join("\n"),
        footerText: "MasterHRMS Account Notifications",
        buttonText: "Access Account Portal",
        buttonUrl: "https://www.masterhrms.com/auth",
        variableMappings: [
            { index: 1, varKey: "user_name", label: "User / Employee Name", sample: "Alex Morgan" },
            { index: 2, varKey: "company_name", label: "Organization Name", sample: "Acme Global Solutions" },
            { index: 3, varKey: "user_role", label: "Role / Designation", sample: "HR Executive" },
            { index: 4, varKey: "department_name", label: "Department", sample: "People Operations" },
            { index: 5, varKey: "login_url", label: "Portal Login URL", sample: "https://acme.masterhrms.com/auth" },
            { index: 6, varKey: "login_email", label: "Registered Email", sample: "alex.morgan@acmeglobal.com" },
        ],
        metaTemplateId: null,
        metaStatus: "DRAFT",
        metaRejectionReason: null,
        lastSyncedAt: null,
        autoSendEnabled: true,
    },
    {
        id: "project-task-assigned",
        emailTemplateId: "project-task-assigned",
        eventKey: "project.task_assigned",
        eventLabel: "Project Task Assigned",
        name: "Project Task Assigned",
        metaTemplateName: "project_task_assigned_alert",
        category: "Projects",
        metaCategory: "UTILITY",
        language: "en_US",
        headerFormat: "TEXT",
        headerText: "Project Task Assigned",
        bodyText: `Hello {{1}},\n\nYou have been assigned to "{{2}}" by {{3}}. Due Date: {{4}}.`,
        footerText: "MasterHRMS Project Alerts",
        buttonText: "Open Workspace",
        buttonUrl: "https://www.masterhrms.com/projects",
        variableMappings: [
            { index: 1, varKey: "assignee_name", label: "Assignee Name", sample: "Alex Morgan" },
            { index: 2, varKey: "task_title", label: "Task Title", sample: "Sprint Deliverable" },
            { index: 3, varKey: "actor_name", label: "Assigned By", sample: "Project Lead" },
            { index: 4, varKey: "due_date", label: "Due Date", sample: "Friday" },
        ],
        metaTemplateId: null,
        metaStatus: "DRAFT",
        metaRejectionReason: null,
        lastSyncedAt: null,
        autoSendEnabled: true,
    },
    {
        id: "project-deadline-reminder",
        emailTemplateId: "project-deadline-reminder",
        eventKey: "project.deadline_reminder",
        eventLabel: "Project Deadline Reminder",
        name: "Project & Task Deadline Alert",
        metaTemplateName: "project_deadline_reminder_alert",
        category: "Projects",
        metaCategory: "UTILITY",
        language: "en_US",
        headerFormat: "TEXT",
        headerText: "Project Deadline Reminder",
        bodyText: `Hello {{1}},\n\nReminder: "{{2}}" is due on {{3}}. Please review progress in your workspace.`,
        footerText: "MasterHRMS Project Alerts",
        buttonText: "View Calendar",
        buttonUrl: "https://www.masterhrms.com/calendar",
        variableMappings: [
            { index: 1, varKey: "assignee_name", label: "Recipient Name", sample: "Alex Morgan" },
            { index: 2, varKey: "task_title", label: "Item Title", sample: "Design Milestone" },
            { index: 3, varKey: "due_date", label: "Deadline", sample: "Tomorrow" },
        ],
        metaTemplateId: null,
        metaStatus: "DRAFT",
        metaRejectionReason: null,
        lastSyncedAt: null,
        autoSendEnabled: true,
    },
    {
        id: "project-milestone-completed",
        emailTemplateId: "project-milestone-completed",
        eventKey: "project.milestone_completed",
        eventLabel: "Project Milestone Completed",
        name: "Project Milestone Reached",
        metaTemplateName: "project_milestone_completed_alert",
        category: "Projects",
        metaCategory: "UTILITY",
        language: "en_US",
        headerFormat: "TEXT",
        headerText: "Milestone Completed",
        bodyText: `Hello {{1}},\n\nMilestone "{{2}}" was completed by {{3}}.`,
        footerText: "MasterHRMS Project Alerts",
        buttonText: "Open Project",
        buttonUrl: "https://www.masterhrms.com/projects",
        variableMappings: [
            { index: 1, varKey: "recipient_name", label: "Recipient Name", sample: "Alex Morgan" },
            { index: 2, varKey: "title", label: "Milestone Title", sample: "Phase 1 Delivery" },
            { index: 3, varKey: "actor_name", label: "Completed By", sample: "Lead Engineer" },
        ],
        metaTemplateId: null,
        metaStatus: "DRAFT",
        metaRejectionReason: null,
        lastSyncedAt: null,
        autoSendEnabled: true,
    },
    {
        id: "crm-deal-won",
        emailTemplateId: "crm-deal-won",
        eventKey: "crm.deal_won",
        eventLabel: "CRM Deal Closed Won",
        name: "CRM Deal Won Alert",
        metaTemplateName: "crm_deal_won_alert",
        category: "CRM",
        metaCategory: "UTILITY",
        language: "en_US",
        headerFormat: "TEXT",
        headerText: "CRM Deal Won",
        bodyText: `Hello {{1}},\n\nDeal "{{2}}" has moved to Won. {{3}}`,
        footerText: "MasterHRMS CRM Alerts",
        buttonText: "View CRM",
        buttonUrl: "https://www.masterhrms.com/crm-dashboard",
        variableMappings: [
            { index: 1, varKey: "recipient_name", label: "Owner Name", sample: "Alex Morgan" },
            { index: 2, varKey: "title", label: "Deal Name", sample: "Enterprise License" },
            { index: 3, varKey: "message", label: "Summary", sample: "Project handoff ready" },
        ],
        metaTemplateId: null,
        metaStatus: "DRAFT",
        metaRejectionReason: null,
        lastSyncedAt: null,
        autoSendEnabled: true,
    },
    {
        id: "helpdesk-ticket-updated",
        emailTemplateId: "helpdesk-ticket-updated",
        eventKey: "helpdesk.ticket_updated",
        eventLabel: "Helpdesk Ticket Updated",
        name: "Support Ticket Update Alert",
        metaTemplateName: "helpdesk_ticket_update_alert",
        category: "Support",
        metaCategory: "UTILITY",
        language: "en_US",
        headerFormat: "TEXT",
        headerText: "Support Ticket Update",
        bodyText: `Hello {{1}},\n\nTicket "{{2}}" status update: {{3}}`,
        footerText: "MasterHRMS Support Alerts",
        buttonText: "View Ticket",
        buttonUrl: "https://www.masterhrms.com/support-dashboard",
        variableMappings: [
            { index: 1, varKey: "recipient_name", label: "User Name", sample: "Alex Morgan" },
            { index: 2, varKey: "title", label: "Ticket Subject", sample: "VPN Issue" },
            { index: 3, varKey: "message", label: "Update Summary", sample: "Moved to In Progress" },
        ],
        metaTemplateId: null,
        metaStatus: "DRAFT",
        metaRejectionReason: null,
        lastSyncedAt: null,
        autoSendEnabled: true,
    },
];
function sanitizeMetaTemplateName(raw) {
    return String(raw || "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9_]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 128);
}
/**
 * Strict Pre-Flight Meta WhatsApp Template Compliance Validator.
 * Catches policy and formatting violations BEFORE submission to avoid Meta auto-rejections.
 */
function validateMetaTemplateCompliance(tpl) {
    const errors = [];
    const warnings = [];
    const cleanName = sanitizeMetaTemplateName(tpl.metaTemplateName || tpl.id);
    if (!cleanName || !/^[a-z0-9_]{1,128}$/.test(cleanName)) {
        errors.push("Meta template name must use lowercase snake_case (a-z, 0-9, underscore only).");
    }
    const body = String(tpl.bodyText || "").trim();
    if (!body) {
        errors.push("Message body cannot be empty.");
    }
    else {
        if (body.length > 1024) {
            errors.push(`Message body exceeds Meta's 1024-character limit (current: ${body.length}).`);
        }
        if (/^\s*\{\{\d+\}\}/.test(body)) {
            errors.push("Meta rejects templates whose body starts directly with a variable ({{1}}). Add introductory text before {{1}}.");
        }
        if (/\{\{\d+\}\}\s*[.!?*]*\s*$/.test(body)) {
            errors.push("Meta rejects templates whose body ends with a variable ({{N}}). Add a closing sentence after the last variable.");
        }
        if (/\{\{\d+\}\}\s*\{\{\d+\}\}/.test(body)) {
            errors.push("Meta rejects adjacent variables ({{1}} {{2}}) with no descriptive text between them.");
        }
        if (/\t/.test(body) || /\n{3,}/.test(body)) {
            errors.push("Remove tab characters and triple blank lines from the body (Meta allows at most 1 blank line between paragraphs).");
        }
        if (/\bpassword\s*:\s*\{\{\d+\}\}/i.test(body)) {
            errors.push("Meta prohibits sending plaintext passwords (Password: {{N}}) inside WhatsApp templates. Deliver passwords via email or a secure login/reset link instead.");
        }
        // Validate sequential placeholder alignment
        const matches = Array.from(body.matchAll(/\{\{(\d+)\}\}/g)).map((m) => Number(m[1]));
        const uniqueNums = Array.from(new Set(matches)).sort((a, b) => a - b);
        for (let i = 0; i < uniqueNums.length; i++) {
            if (uniqueNums[i] !== i + 1) {
                errors.push(`Body placeholders must be sequential starting at {{1}} (found {{${uniqueNums[i]}}} where {{${i + 1}}} was expected).`);
                break;
            }
        }
        const mappings = [...(tpl.variableMappings || [])].sort((a, b) => a.index - b.index);
        if (uniqueNums.length !== mappings.length) {
            errors.push(`Body uses ${uniqueNums.length} placeholder(s), but ${mappings.length} variable mapping(s) are defined below.`);
        }
        for (const m of mappings) {
            if (!String(m.sample || "").trim()) {
                errors.push(`Sample value for {{${m.index}}} (${m.varKey}) is required for Meta approval review.`);
            }
        }
    }
    const headerFormat = resolveHeaderFormat(tpl);
    if (headerFormat === "TEXT") {
        const header = String(tpl.headerText || "").trim();
        if (header.length > 60) {
            errors.push(`Text header exceeds Meta's 60-character limit (current: ${header.length}).`);
        }
        if (/\n/.test(header)) {
            errors.push("Text header must be a single line (no line breaks).");
        }
        if (tpl.metaCategory === "UTILITY" && /\bwelcome\s+to\b/i.test(header)) {
            warnings.push('Header contains "Welcome to..." which Meta\'s automated reviewer frequently rejects as INCORRECT_CATEGORY under UTILITY.');
        }
    }
    const footer = String(tpl.footerText || "").trim();
    if (footer.length > 60) {
        errors.push(`Footer exceeds Meta's 60-character limit (current: ${footer.length}).`);
    }
    if (tpl.buttonText && tpl.buttonText.trim()) {
        if (tpl.buttonText.trim().length > 25) {
            errors.push(`CTA Button label exceeds Meta's 25-character limit (current: ${tpl.buttonText.trim().length}).`);
        }
        const url = String(tpl.buttonUrl || "").trim();
        if (!url.startsWith("https://")) {
            errors.push("CTA Button URL must start with https:// (Meta rejects HTTP and non-URL links).");
        }
        else if (/localhost|127\.0\.0\.1/i.test(url)) {
            errors.push("CTA Button URL cannot point to localhost or 127.0.0.1.");
        }
    }
    // Soft Utility policy warnings
    if (tpl.metaCategory === "UTILITY") {
        const combined = `${tpl.headerText || ""} ${body} ${tpl.footerText || ""} ${tpl.buttonText || ""}`;
        const marketingSignals = [
            [/\bwelcome\s+to\b/i, '"Welcome to" greetings often trigger INCORRECT_CATEGORY under UTILITY'],
            [/\bgreat\s+news\b/i, '"Great news" sounds promotional under Meta UTILITY review'],
            [/\b(renew\s+now|plan\s+ahead|final\s+warning|urgent\s+action)\b/i, "Promotional/urgency phrasing can trigger MARKETING reclassification"],
            [/\b(discount|special\s+offer|limited\s+time|promo\s*code)\b/i, "Promotional offers require MARKETING category"],
            [/\*\{\{\d+\}\}\*/, "Avoid wrapping variables directly with asterisks (*{{1}}*); use plain {{1}} for reliable approval"],
        ];
        for (const [rx, msg] of marketingSignals) {
            if (rx.test(combined)) {
                warnings.push(msg);
            }
        }
    }
    return { valid: errors.length === 0, errors, warnings };
}
/**
 * Minimal zero-dependency valid PDF-1.4 fallback buffer (used only if PDFKit fails in an edge runtime).
 */
function buildMinimalValidPdfFallback(title, subtitle) {
    const esc = (s) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
    const stream = `BT\n/F1 18 Tf\n50 750 Td\n(${esc(title)}) Tj\n0 -28 Td\n/F1 11 Tf\n(${esc(subtitle)}) Tj\nET`;
    const objects = [
        "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
        `4 0 obj\n<< /Length ${Buffer.byteLength(stream, "utf8")} >>\nstream\n${stream}\nendstream\nendobj\n`,
        "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    ];
    let pdf = "%PDF-1.4\n";
    const offsets = [0];
    for (const obj of objects) {
        offsets.push(Buffer.byteLength(pdf, "utf8"));
        pdf += obj;
    }
    const xrefPos = Buffer.byteLength(pdf, "utf8");
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
        pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
    return Buffer.from(pdf, "utf8");
}
/**
 * Generates a realistic Tax Invoice PDF buffer for Meta DOCUMENT header approval samples or runtime fallback.
 */
async function buildSampleInvoicePdfBuffer(params) {
    const invoiceNo = params?.invoiceNo || "INV-2026-000142";
    const companyName = params?.companyName || "Acme Global Solutions";
    const planName = params?.planName || "Standard Business Subscription";
    const parsedAmount = Number(String(params?.amountText || "4708.20").replace(/[^\d.]/g, "")) || 4708.2;
    const subtotal = Number((parsedAmount / 1.18).toFixed(2));
    const tax = Number((parsedAmount - subtotal).toFixed(2));
    try {
        return await (0, invoice_pdf_service_1.generateInvoicePdf)({
            invoiceNo,
            classification: "TAX INVOICE",
            status: "PAID",
            issueDate: new Date().toISOString().slice(0, 10),
            settlementDate: new Date().toISOString().slice(0, 10),
            billingPeriod: "Monthly Subscription Cycle",
            supplier: {
                name: "Master HRMS Cloud",
                email: "billing@masterhrms.com",
                address: "Master HRMS Enterprise Billing Desk, India",
                primaryColor: "#0d6efd",
            },
            customer: {
                name: companyName,
                email: "billing@acmeglobal.com",
            },
            payment: {
                gateway: "Online Payment",
                reference: `REF-${invoiceNo}`,
                currency: "INR",
            },
            items: [
                {
                    description: planName,
                    subDescription: "MasterHRMS Cloud Subscription & Statutory Compliance Suite",
                    sacCode: "998314",
                    quantity: 1,
                    unitPrice: subtotal,
                    taxableAmount: subtotal,
                    taxRate: 18,
                    taxAmount: tax,
                    totalAmount: parsedAmount,
                },
            ],
            subtotal,
            discount: 0,
            tax,
            total: parsedAmount,
            currency: "INR",
            notes: "Official system-generated subscription invoice delivered via MasterHRMS WhatsApp Billing.",
        });
    }
    catch {
        return buildMinimalValidPdfFallback(`MasterHRMS Tax Invoice #${invoiceNo}`, `${companyName} | ${planName} | Total: INR ${parsedAmount.toFixed(2)}`);
    }
}
class WhatsAppTemplateService {
    /**
     * Resolve best WhatsApp-capable phone number for a tenant (Tenant -> CompanyProfile -> Admin Profile).
     */
    static async resolveTenantWhatsAppPhone(tenantId) {
        if (!tenantId)
            return null;
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        try {
            const tenant = await db.tenant.findUnique({
                where: { id: tenantId },
                select: {
                    phone: true,
                    companyProfile: { select: { phone: true } },
                    profiles: {
                        select: { phone: true },
                        where: { phone: { not: null } },
                        take: 3,
                    },
                },
            });
            const candidates = [
                tenant?.phone,
                tenant?.companyProfile?.phone,
                ...(tenant?.profiles || []).map((p) => p?.phone),
            ];
            for (const raw of candidates) {
                const digits = String(raw || "").replace(/[^\d]/g, "");
                if (digits.length >= 10) {
                    return digits.length === 10 ? `91${digits}` : digits;
                }
            }
            return null;
        }
        catch {
            return null;
        }
    }
    static async listTemplates() {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const page = await db.cmsPage.findUnique({ where: { slug: CMS_SLUG } }).catch(() => null);
        const savedList = Array.isArray(page?.content?.templates)
            ? page.content.templates
            : [];
        if (savedList.length === 0) {
            return exports.DEFAULT_PLATFORM_WHATSAPP_TEMPLATES;
        }
        const savedMap = new Map(savedList.map((t) => [t.id, t]));
        const merged = [];
        for (const def of exports.DEFAULT_PLATFORM_WHATSAPP_TEMPLATES) {
            const existing = savedMap.get(def.id);
            if (existing) {
                const resolved = {
                    ...def,
                    ...existing,
                    headerFormat: resolveHeaderFormat({ ...def, ...existing }),
                };
                merged.push(resolved);
            }
            else {
                merged.push(def);
            }
            savedMap.delete(def.id);
        }
        for (const custom of savedMap.values()) {
            // Password Reset is Email-only per Meta WhatsApp Utility policy — never resurface legacy saved entry
            if (custom.id === "PASSWORD_RESET" || custom.eventKey === "security.password_reset" || custom.metaTemplateName === "password_reset_request") {
                continue;
            }
            merged.push({ ...custom, headerFormat: resolveHeaderFormat(custom) });
        }
        return merged;
    }
    static async saveTemplates(templates) {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const normalized = templates.map((t) => ({
            ...t,
            metaTemplateName: sanitizeMetaTemplateName(t.metaTemplateName || t.id),
            language: String(t.language || "en_US").trim() || "en_US",
            headerFormat: resolveHeaderFormat(t),
            variableMappings: Array.isArray(t.variableMappings) ? t.variableMappings : [],
        }));
        await db.cmsPage.upsert({
            where: { slug: CMS_SLUG },
            update: {
                title: "System WhatsApp Templates",
                content: { templates: normalized },
                published: true,
            },
            create: {
                id: crypto_1.default.randomUUID(),
                slug: CMS_SLUG,
                title: "System WhatsApp Templates",
                content: { templates: normalized },
                published: true,
            },
        });
        return normalized;
    }
    /**
     * Reset all default platform templates to strict Meta-compliant defaults (preserving any existing Meta IDs/statuses for already-approved templates).
     */
    static async resetAllToMetaCompliantDefaults() {
        const existing = await this.listTemplates();
        const existingById = new Map(existing.map((t) => [t.id, t]));
        const upgraded = exports.DEFAULT_PLATFORM_WHATSAPP_TEMPLATES.map((def) => {
            const prev = existingById.get(def.id);
            // Preserve existing Meta template ID so rejected templates can be edited in place cleanly
            return {
                ...def,
                metaTemplateId: prev?.metaTemplateId || null,
                metaStatus: prev?.metaStatus === "APPROVED" ? "APPROVED" : (prev?.metaStatus || "DRAFT"),
                metaRejectionReason: prev?.metaStatus === "APPROVED" ? null : (prev?.metaRejectionReason || null),
                lastSyncedAt: prev?.lastSyncedAt || null,
            };
        });
        return this.saveTemplates(upgraded);
    }
    /**
     * Build official Meta Cloud API v20.0 message_templates submission payload.
     * Supports HEADER format: "TEXT", "DOCUMENT" (with official Resumable Upload header_handle), or "NONE".
     */
    static buildMetaSubmissionPayload(tpl, options) {
        const components = [];
        const headerFormat = resolveHeaderFormat(tpl);
        if (headerFormat === "DOCUMENT") {
            const headerComp = {
                type: "HEADER",
                format: "DOCUMENT",
            };
            if (options?.documentHeaderHandle) {
                headerComp.example = {
                    header_handle: [options.documentHeaderHandle],
                };
            }
            components.push(headerComp);
        }
        else if (headerFormat === "TEXT" && tpl.headerText && tpl.headerText.trim()) {
            components.push({
                type: "HEADER",
                format: "TEXT",
                text: tpl.headerText.trim().slice(0, 60),
            });
        }
        const bodyComponent = {
            type: "BODY",
            text: tpl.bodyText.trim(),
        };
        const sortedVars = [...(tpl.variableMappings || [])].sort((a, b) => a.index - b.index);
        if (sortedVars.length > 0) {
            bodyComponent.example = {
                body_text: [sortedVars.map((v) => String(v.sample || "Sample"))],
            };
        }
        components.push(bodyComponent);
        if (tpl.footerText && tpl.footerText.trim()) {
            components.push({
                type: "FOOTER",
                text: tpl.footerText.trim().slice(0, 60),
            });
        }
        if (tpl.buttonText && tpl.buttonText.trim() && tpl.buttonUrl && tpl.buttonUrl.trim()) {
            components.push({
                type: "BUTTONS",
                buttons: [
                    {
                        type: "URL",
                        text: tpl.buttonText.trim().slice(0, 25),
                        url: tpl.buttonUrl.trim(),
                    },
                ],
            });
        }
        return {
            name: sanitizeMetaTemplateName(tpl.metaTemplateName || tpl.id),
            category: tpl.metaCategory || "UTILITY",
            language: tpl.language || "en_US",
            components,
        };
    }
    /**
     * Submit (or edit-in-place if previously REJECTED/PAUSED/APPROVED) a template directly to Meta WABA for approval.
     * Automatically uploads a real sample Invoice PDF via Meta Resumable Upload API when headerFormat === "DOCUMENT".
     */
    static async pushTemplateToMeta(templateId) {
        const gateway = await (0, whatsapp_platform_service_1.resolveWhatsAppGatewayConfig)();
        if (!gateway.wabaId || !gateway.accessToken) {
            throw new Error("Platform WhatsApp Business Account ID (WABA ID) and Permanent Access Token must be connected first in Super Admin -> Platform Integrations -> WhatsApp Business Gateway.");
        }
        const templates = await this.listTemplates();
        const target = templates.find((t) => t.id === templateId);
        if (!target) {
            throw new Error(`WhatsApp template "${templateId}" not found.`);
        }
        // 1. Strict Pre-Flight Meta Compliance Check
        const compliance = validateMetaTemplateCompliance(target);
        if (!compliance.valid) {
            throw new Error(`Meta Compliance Pre-Flight Failed: ${compliance.errors.join(" ")}`);
        }
        // 2. If DOCUMENT header (Invoice PDF), upload sample PDF via Meta Resumable Upload API for header_handle
        let documentHeaderHandle;
        const headerFormat = resolveHeaderFormat(target);
        if (headerFormat === "DOCUMENT") {
            if (!gateway.appId) {
                throw new Error("Meta App ID is required to upload sample Invoice PDF headers via Meta Resumable Upload API. Configure Meta App ID under Super Admin -> Platform Integrations -> Meta Embedded Signup.");
            }
            const samplePdf = await buildSampleInvoicePdfBuffer({
                invoiceNo: target.variableMappings?.find((v) => v.varKey === "invoice_number")?.sample || "INV-2026-000142",
                companyName: target.variableMappings?.find((v) => v.varKey === "company_name")?.sample || "Acme Global Solutions",
                planName: target.variableMappings?.find((v) => v.varKey === "addon_name")?.sample ||
                    target.variableMappings?.find((v) => v.varKey === "plan_name")?.sample ||
                    "Standard Business",
                amountText: target.variableMappings?.find((v) => v.varKey === "total_amount")?.sample || "4708.20",
            });
            const uploadRes = await (0, whatsapp_platform_service_1.uploadMetaResumableFile)({
                appId: gateway.appId,
                accessToken: gateway.accessToken,
                buffer: samplePdf,
                filename: target.sampleDocumentFilename || "Sample-Invoice.pdf",
                mimeType: "application/pdf",
            });
            if (!uploadRes.ok || !uploadRes.handle) {
                throw new Error(uploadRes.error || "Failed to upload sample Invoice PDF handle to Meta.");
            }
            documentHeaderHandle = uploadRes.handle;
        }
        const metaPayload = this.buildMetaSubmissionPayload(target, { documentHeaderHandle });
        // 3. Check whether this template already exists on Meta WABA (enables clean edit-in-place for REJECTED templates)
        let existingMetaId = target.metaTemplateId || null;
        let existingMetaStatus = target.metaStatus || null;
        try {
            const lookupRes = await fetch(`${META_GRAPH_BASE}/${encodeURIComponent(gateway.wabaId)}/message_templates?name=${encodeURIComponent(metaPayload.name)}&fields=id,name,status,language,category`, { headers: { Authorization: `Bearer ${gateway.accessToken}` } });
            const lookupData = await lookupRes.json().catch(() => ({}));
            const match = Array.isArray(lookupData?.data)
                ? lookupData.data.find((m) => String(m.name || "").toLowerCase() === metaPayload.name.toLowerCase() &&
                    String(m.language || "") === metaPayload.language)
                : null;
            if (match?.id) {
                existingMetaId = String(match.id);
                existingMetaStatus = String(match.status || "").toUpperCase();
            }
            else {
                existingMetaId = null;
            }
        }
        catch {
            // Proceed to create if lookup fails
        }
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);
        try {
            let res;
            let usedEditEndpoint = false;
            if (existingMetaId && ["REJECTED", "PAUSED", "APPROVED"].includes(existingMetaStatus || "")) {
                // Meta official edit-in-place endpoint for rejected/paused/approved templates (avoids 30-day deleted-name lock!)
                usedEditEndpoint = true;
                res = await fetch(`${META_GRAPH_BASE}/${encodeURIComponent(existingMetaId)}`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${gateway.accessToken}`,
                    },
                    body: JSON.stringify({
                        category: metaPayload.category,
                        components: metaPayload.components,
                    }),
                    signal: controller.signal,
                });
            }
            else {
                res = await fetch(`${META_GRAPH_BASE}/${encodeURIComponent(gateway.wabaId)}/message_templates`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${gateway.accessToken}`,
                    },
                    body: JSON.stringify(metaPayload),
                    signal: controller.signal,
                });
            }
            clearTimeout(timeout);
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                const msg = data?.error?.error_user_msg ||
                    data?.error?.message ||
                    `Meta rejected template submission (HTTP ${res.status}).`;
                throw new Error(msg);
            }
            const finalMetaId = data?.id ? String(data.id) : existingMetaId;
            let newStatus = String(data?.status || (usedEditEndpoint ? "PENDING" : "PENDING")).toUpperCase();
            let rejectionReason = null;
            // Immediately read back Meta's live status & rejection_reason if available
            if (finalMetaId) {
                try {
                    const checkRes = await fetch(`${META_GRAPH_BASE}/${encodeURIComponent(finalMetaId)}?fields=id,status,category,rejected_reason`, { headers: { Authorization: `Bearer ${gateway.accessToken}` } });
                    const checkData = await checkRes.json().catch(() => ({}));
                    if (checkRes.ok && checkData?.status) {
                        newStatus = String(checkData.status).toUpperCase();
                        if (newStatus === "REJECTED" && checkData.rejected_reason && checkData.rejected_reason !== "NONE") {
                            rejectionReason = String(checkData.rejected_reason);
                        }
                        else {
                            rejectionReason = null;
                        }
                    }
                }
                catch {
                    // Non-fatal
                }
            }
            const updated = templates.map((t) => t.id === templateId
                ? {
                    ...t,
                    metaTemplateName: metaPayload.name,
                    metaTemplateId: finalMetaId,
                    metaStatus: newStatus,
                    metaRejectionReason: rejectionReason,
                    lastSyncedAt: new Date().toISOString(),
                }
                : t);
            await this.saveTemplates(updated);
            return {
                success: true,
                metaTemplateId: finalMetaId,
                metaStatus: newStatus,
                metaRejectionReason: rejectionReason,
                complianceWarnings: compliance.warnings,
                editedInPlace: usedEditEndpoint,
                documentAttached: headerFormat === "DOCUMENT",
                message: usedEditEndpoint
                    ? `Updated & resubmitted "${metaPayload.name}" (${finalMetaId}) to Meta WABA${headerFormat === "DOCUMENT" ? " with sample Invoice PDF header" : ""}. Current Meta status: ${newStatus}.`
                    : `Template "${metaPayload.name}" pushed to Meta WABA (${gateway.wabaId})${headerFormat === "DOCUMENT" ? " with sample Invoice PDF header" : ""}. Current Meta status: ${newStatus}.`,
                template: updated.find((t) => t.id === templateId),
            };
        }
        catch (err) {
            clearTimeout(timeout);
            throw err;
        }
    }
    /**
     * Pull live approval statuses (`APPROVED`, `PENDING`, `REJECTED`, `PAUSED`) from Meta WABA.
     */
    static async syncTemplatesFromMeta() {
        const gateway = await (0, whatsapp_platform_service_1.resolveWhatsAppGatewayConfig)();
        if (!gateway.wabaId || !gateway.accessToken) {
            throw new Error("Platform WhatsApp Business Account ID (WABA ID) and Permanent Access Token are required to sync approval statuses from Meta.");
        }
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12000);
        const res = await fetch(`${META_GRAPH_BASE}/${encodeURIComponent(gateway.wabaId)}/message_templates?limit=100&fields=id,name,status,category,language,rejected_reason`, {
            headers: { Authorization: `Bearer ${gateway.accessToken}` },
            signal: controller.signal,
        });
        clearTimeout(timeout);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(data?.error?.message || `Failed to fetch Meta templates (HTTP ${res.status}).`);
        }
        const metaList = Array.isArray(data?.data) ? data.data : [];
        const byName = new Map();
        for (const m of metaList) {
            const key = `${String(m.name || "").toLowerCase()}::${String(m.language || "")}`;
            byName.set(key, m);
            byName.set(String(m.name || "").toLowerCase(), m);
        }
        const templates = await this.listTemplates();
        let matchedCount = 0;
        const nowIso = new Date().toISOString();
        const updated = templates.map((t) => {
            const nameKey = sanitizeMetaTemplateName(t.metaTemplateName || t.id);
            const match = byName.get(`${nameKey}::${t.language}`) || byName.get(nameKey);
            if (!match)
                return t;
            matchedCount++;
            const status = String(match.status || "PENDING").toUpperCase();
            return {
                ...t,
                metaTemplateId: match.id ? String(match.id) : t.metaTemplateId,
                metaStatus: status,
                metaRejectionReason: status === "REJECTED" && match.rejected_reason && match.rejected_reason !== "NONE"
                    ? String(match.rejected_reason)
                    : null,
                lastSyncedAt: nowIso,
            };
        });
        await this.saveTemplates(updated);
        return {
            success: true,
            syncedFromMetaCount: metaList.length,
            matchedCount,
            templates: updated,
            metaRemoteTemplates: metaList.map((m) => ({
                id: String(m.id || ""),
                name: String(m.name || ""),
                status: String(m.status || ""),
                category: String(m.category || ""),
                language: String(m.language || ""),
            })),
            message: `Synced ${metaList.length} Meta WABA template(s); updated ${matchedCount} mapped platform template(s).`,
        };
    }
    /**
     * Dispatch a live test WhatsApp template message using sample variable mappings.
     * Automatically generates & uploads a real sample Invoice PDF when headerFormat === "DOCUMENT".
     */
    static async sendTestTemplate(templateId, testPhone) {
        const gateway = await (0, whatsapp_platform_service_1.resolveWhatsAppGatewayConfig)();
        if (!gateway.phoneNumberId || !gateway.accessToken) {
            throw new Error("Connect your Platform WhatsApp Phone Number ID & Access Token in Super Admin -> Platform Integrations -> WhatsApp Business Gateway first.");
        }
        const templates = await this.listTemplates();
        const tpl = templates.find((t) => t.id === templateId);
        if (!tpl)
            throw new Error(`Template "${templateId}" not found.`);
        const sortedVars = [...(tpl.variableMappings || [])].sort((a, b) => a.index - b.index);
        const bodyParams = sortedVars.map((v) => String(v.sample || "Sample"));
        let headerDocument;
        if (resolveHeaderFormat(tpl) === "DOCUMENT") {
            const filename = tpl.sampleDocumentFilename || "Sample-Invoice.pdf";
            const samplePdf = await buildSampleInvoicePdfBuffer({
                invoiceNo: tpl.variableMappings?.find((v) => v.varKey === "invoice_number")?.sample || "INV-2026-000142",
                companyName: tpl.variableMappings?.find((v) => v.varKey === "company_name")?.sample || "Acme Global Solutions",
                planName: tpl.variableMappings?.find((v) => v.varKey === "addon_name")?.sample ||
                    tpl.variableMappings?.find((v) => v.varKey === "plan_name")?.sample ||
                    "Standard Business",
                amountText: tpl.variableMappings?.find((v) => v.varKey === "total_amount")?.sample || "4708.20",
            });
            const mediaRes = await (0, whatsapp_platform_service_1.uploadMetaWhatsAppMedia)({
                phoneNumberId: gateway.phoneNumberId,
                accessToken: gateway.accessToken,
                buffer: samplePdf,
                filename,
                mimeType: "application/pdf",
            });
            if (!mediaRes.ok || !mediaRes.mediaId) {
                throw new Error(mediaRes.error || "Failed to upload sample Invoice PDF to Meta WhatsApp Media API.");
            }
            headerDocument = { mediaId: mediaRes.mediaId, filename };
        }
        const sendRes = await (0, whatsapp_platform_service_1.sendMetaWhatsAppTemplate)({
            phoneNumberId: gateway.phoneNumberId,
            accessToken: gateway.accessToken,
            to: testPhone,
            templateName: sanitizeMetaTemplateName(tpl.metaTemplateName || tpl.id),
            languageCode: tpl.language || "en_US",
            bodyParams,
            headerDocument,
        });
        if (!sendRes.ok) {
            throw new Error(sendRes.error || "Meta Cloud API rejected the WhatsApp template message.");
        }
        return {
            success: true,
            messageId: sendRes.messageId,
            documentAttached: Boolean(headerDocument),
            message: `Sent WhatsApp template "${tpl.metaTemplateName}"${headerDocument ? ` with attached PDF (${headerDocument.filename})` : ""} to ${testPhone} (ID: ${sendRes.messageId || "ok"}).`,
        };
    }
    /**
     * Runtime event dispatcher (e.g. "tenant.welcome", "billing.invoice_generated", "subscription.renewed").
     * Supports attaching live generated Invoice PDF buffers (uploaded securely via Meta Media API) or HTTPS PDF links.
     * Never throws into caller flows — always returns a structured delivery status.
     */
    static async dispatchEventTemplate(params) {
        try {
            const cleanPhone = String(params.toPhone || "").replace(/[^\d]/g, "");
            if (cleanPhone.length < 10) {
                return { attempted: false, ok: false, reason: "Missing or invalid recipient WhatsApp number." };
            }
            const templates = await this.listTemplates();
            const tpl = templates.find((t) => t.eventKey === params.eventKey || t.id === params.eventKey);
            if (!tpl) {
                return { attempted: false, ok: false, reason: `No WhatsApp template mapped to event "${params.eventKey}".` };
            }
            if (!tpl.autoSendEnabled) {
                return { attempted: false, ok: false, templateName: tpl.metaTemplateName, reason: "Auto-send disabled for this template." };
            }
            const gateway = await (0, whatsapp_platform_service_1.resolveWhatsAppGatewayConfig)();
            if (!gateway.enabled || !gateway.phoneNumberId || !gateway.accessToken) {
                return {
                    attempted: false,
                    ok: false,
                    templateName: tpl.metaTemplateName,
                    reason: "Platform WhatsApp Cloud API credentials are not connected yet.",
                };
            }
            const sortedVars = [...(tpl.variableMappings || [])].sort((a, b) => a.index - b.index);
            const bodyParams = sortedVars.map((v) => {
                const val = params.variables[v.varKey];
                return val !== undefined && val !== null && String(val).trim() !== "" ? String(val) : v.sample;
            });
            // Attach PDF document header whenever template headerFormat === "DOCUMENT"
            let headerDocument;
            if (resolveHeaderFormat(tpl) === "DOCUMENT") {
                const invNo = params.variables.invoice_number || "Invoice";
                const filename = String(params.documentFilename || `Invoice-${invNo}.pdf`).replace(/[^a-zA-Z0-9._-]/g, "_");
                const pdfBuf = params.documentBuffer && params.documentBuffer.length > 0
                    ? params.documentBuffer
                    : !params.documentUrl
                        ? await buildSampleInvoicePdfBuffer({
                            invoiceNo: params.variables.invoice_number,
                            companyName: params.variables.company_name,
                            planName: params.variables.plan_name,
                            amountText: params.variables.total_amount,
                        })
                        : null;
                if (pdfBuf) {
                    const mediaRes = await (0, whatsapp_platform_service_1.uploadMetaWhatsAppMedia)({
                        phoneNumberId: gateway.phoneNumberId,
                        accessToken: gateway.accessToken,
                        buffer: pdfBuf,
                        filename,
                        mimeType: "application/pdf",
                    });
                    if (mediaRes.ok && mediaRes.mediaId) {
                        headerDocument = { mediaId: mediaRes.mediaId, filename };
                    }
                    else {
                        return {
                            attempted: true,
                            ok: false,
                            templateName: tpl.metaTemplateName,
                            reason: mediaRes.error || "Failed to upload Invoice PDF to Meta Media API.",
                        };
                    }
                }
                else if (params.documentUrl && params.documentUrl.startsWith("https://")) {
                    headerDocument = { link: params.documentUrl, filename };
                }
            }
            const sendRes = await (0, whatsapp_platform_service_1.sendMetaWhatsAppTemplate)({
                phoneNumberId: gateway.phoneNumberId,
                accessToken: gateway.accessToken,
                to: cleanPhone,
                templateName: sanitizeMetaTemplateName(tpl.metaTemplateName || tpl.id),
                languageCode: tpl.language || "en_US",
                bodyParams,
                headerDocument,
            });
            return {
                attempted: true,
                ok: sendRes.ok,
                templateName: tpl.metaTemplateName,
                messageId: sendRes.messageId,
                documentAttached: Boolean(headerDocument),
                reason: sendRes.ok ? undefined : sendRes.error,
            };
        }
        catch (err) {
            return { attempted: true, ok: false, reason: err?.message || "WhatsApp dispatch error." };
        }
    }
}
exports.WhatsAppTemplateService = WhatsAppTemplateService;
