"use strict";
/**
 * MASTERHRMS — Super Admin Platform Email Templates (Universal Email Design System)
 * =================================================================================
 * All 12 platform-level SaaS email templates (10 Subscription Lifecycle + 1 Onboarding + 1 Security)
 * rendered through renderUniversalEmail() with the exact MasterHRMS Universal Email Design System:
 * - Header: Left logo (fits bar height) + Right company name & tagline
 * - Hero: Enterprise SaaS light-blue band + category + badge
 * - Body: Reusable DetailsCard, ReminderBanner, Primary CTA (dynamic .env URL)
 * - Footer: 2-column MasterHRMS Platform Footer (logo, social icons, Play Store & App Store, clean domain without https://)
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.UNIVERSAL_SUPER_ADMIN_TEMPLATES = void 0;
const index_1 = require("./index");
function buildSubscriptionReminder(params) {
    return {
        id: params.id,
        name: params.name,
        subject: params.subject,
        category: "Subscription",
        variables: [
            "{{tenant_logo_url}}",
            "{{company_name}}",
            "{{plan_name}}",
            "{{expiry_date}}",
            "{{days_remaining}}",
            "{{renewal_url}}",
            "{{support_email}}",
        ],
        html_body: (0, index_1.renderUniversalEmail)({
            id: params.id,
            subject: params.subject,
            category: "Subscription Lifecycle",
            heroTitle: params.heroTitle,
            heroSubtitle: params.heroSubtitle,
            statusBadge: { label: params.daysLabel, tone: params.badgeTone },
            greeting: "Hello {{company_name}} Team,",
            messages: [
                "This is an automated subscription notice regarding your <strong>{{plan_name}}</strong> workspace plan.",
            ],
            detailsTitle: "Subscription Summary",
            details: [
                { label: "Organization", value: "{{company_name}}" },
                { label: "Active Plan", value: "{{plan_name}}" },
                { label: "Expiration Date", value: "{{expiry_date}}" },
                { label: "Days Remaining", value: "{{days_remaining}} day(s)", badgeTone: params.badgeTone },
            ],
            reminder: {
                title: params.bannerTitle,
                message: params.bannerMessage,
                tone: params.bannerTone,
            },
            primaryAction: {
                label: params.ctaLabel,
                url: "{{renewal_url}}",
                tone: params.ctaTone,
            },
            supportingNote: "Renew before your expiration date to keep all HR, Payroll, Attendance, and Workforce modules running without interruption.",
        }, index_1.TEMPLATE_PLACEHOLDER_BRANDING),
    };
}
exports.UNIVERSAL_SUPER_ADMIN_TEMPLATES = [
    buildSubscriptionReminder({
        id: "subscription-reminder-15d",
        name: "Subscription Expiry — 15 Days",
        subject: "Reminder: Your {{company_name}} subscription expires in 15 days",
        daysLabel: "15 Days Remaining",
        heroTitle: "Subscription Renewal Reminder",
        heroSubtitle: "Your {{plan_name}} plan expires on {{expiry_date}}",
        badgeTone: "info",
        bannerTitle: "Plan Ahead for Seamless Renewal",
        bannerMessage: "Renew your workspace plan anytime over the next 15 days to guarantee uninterrupted access for your team.",
        bannerTone: "info",
        ctaLabel: "Renew Subscription",
        ctaTone: "primary",
    }),
    buildSubscriptionReminder({
        id: "subscription-reminder-10d",
        name: "Subscription Expiry — 10 Days",
        subject: "Action Notice: Your {{company_name}} subscription expires in 10 days",
        daysLabel: "10 Days Remaining",
        heroTitle: "Subscription Expires in 10 Days",
        heroSubtitle: "Action recommended before {{expiry_date}}",
        badgeTone: "info",
        bannerTitle: "10 Days Until Plan Expiration",
        bannerMessage: "Review your billing details and renew your {{plan_name}} subscription to avoid service interruption.",
        bannerTone: "info",
        ctaLabel: "Renew Plan Now",
        ctaTone: "primary",
    }),
    buildSubscriptionReminder({
        id: "subscription-reminder-5d",
        name: "Subscription Expiry — 5 Days",
        subject: "Important: Your {{company_name}} subscription expires in 5 days",
        daysLabel: "5 Days Remaining",
        heroTitle: "5 Days Left on Your Subscription",
        heroSubtitle: "Expiration scheduled for {{expiry_date}}",
        badgeTone: "warning",
        bannerTitle: "Renewal Window Closing Soon",
        bannerMessage: "Your workspace plan expires in 5 days. Renew now so employee attendance, leave, and payroll workflows continue smoothly.",
        bannerTone: "warning",
        ctaLabel: "Renew Subscription",
        ctaTone: "primary",
    }),
    buildSubscriptionReminder({
        id: "subscription-reminder-3d",
        name: "Subscription Expiry — 3 Days",
        subject: "Urgent: Your {{company_name}} subscription expires in 3 days",
        daysLabel: "3 Days Remaining",
        heroTitle: "Subscription Expires in 3 Days",
        heroSubtitle: "Immediate renewal recommended",
        badgeTone: "warning",
        bannerTitle: "Only 3 Days Remaining",
        bannerMessage: "Renew your {{plan_name}} subscription before {{expiry_date}} to prevent automatic account restriction.",
        bannerTone: "warning",
        ctaLabel: "Complete Renewal Now",
        ctaTone: "primary",
    }),
    buildSubscriptionReminder({
        id: "subscription-reminder-2d",
        name: "Subscription Expiry — 2 Days",
        subject: "Urgent: Your {{company_name}} subscription expires in 2 days",
        daysLabel: "2 Days Remaining",
        heroTitle: "48 Hours Until Subscription Expiry",
        heroSubtitle: "Plan expires on {{expiry_date}}",
        badgeTone: "danger",
        bannerTitle: "Urgent Action Required",
        bannerMessage: "Your organization workspace has 2 days remaining before subscription expiration. Renew now to prevent downtime.",
        bannerTone: "danger",
        ctaLabel: "Renew Immediately",
        ctaTone: "danger",
    }),
    buildSubscriptionReminder({
        id: "subscription-reminder-1d",
        name: "Subscription Expiry — 1 Day",
        subject: "Final Reminder: Your {{company_name}} subscription expires tomorrow",
        daysLabel: "Expires Tomorrow",
        heroTitle: "Final 24-Hour Renewal Notice",
        heroSubtitle: "Your {{plan_name}} plan expires tomorrow ({{expiry_date}})",
        badgeTone: "danger",
        bannerTitle: "Final Warning — 1 Day Remaining",
        bannerMessage: "Complete payment before {{expiry_date}} to keep your workspace active without interruption.",
        bannerTone: "danger",
        ctaLabel: "Renew Subscription Today",
        ctaTone: "danger",
    }),
    {
        id: "subscription-expired",
        name: "Subscription Expired",
        subject: "Notice: Your {{company_name}} subscription has expired",
        category: "Subscription",
        variables: [
            "{{tenant_logo_url}}",
            "{{company_name}}",
            "{{plan_name}}",
            "{{expiry_date}}",
            "{{renewal_url}}",
            "{{support_email}}",
        ],
        html_body: (0, index_1.renderUniversalEmail)({
            id: "subscription-expired",
            subject: "Notice: Your {{company_name}} subscription has expired",
            category: "Subscription Lifecycle",
            heroTitle: "Subscription Expired",
            heroSubtitle: "Your {{plan_name}} plan ended on {{expiry_date}}",
            statusBadge: { label: "Expired", tone: "danger" },
            greeting: "Hello {{company_name}} Team,",
            messages: [
                "Your subscription for <strong>{{plan_name}}</strong> expired on <strong>{{expiry_date}}</strong>. Your organization data remains securely preserved, and full access will be restored immediately upon renewal.",
            ],
            detailsTitle: "Expired Subscription Details",
            details: [
                { label: "Organization", value: "{{company_name}}" },
                { label: "Plan", value: "{{plan_name}}" },
                { label: "Expired On", value: "{{expiry_date}}" },
                { label: "Status", value: "Expired", badgeTone: "danger" },
            ],
            reminder: {
                title: "Restore Instant Access",
                message: "Renew your subscription to reactivate all employee portals, payroll, and HR modules immediately.",
                tone: "danger",
            },
            primaryAction: {
                label: "Renew & Restore Access",
                url: "{{renewal_url}}",
                tone: "danger",
            },
        }, index_1.TEMPLATE_PLACEHOLDER_BRANDING),
    },
    {
        id: "tenant-account-suspended",
        name: "Tenant Account Suspended",
        subject: "Account Suspended: Action required for {{company_name}}",
        category: "Subscription",
        variables: [
            "{{tenant_logo_url}}",
            "{{company_name}}",
            "{{tenant_id}}",
            "{{suspension_date}}",
            "{{suspension_reason}}",
            "{{renewal_url}}",
            "{{support_email}}",
        ],
        html_body: (0, index_1.renderUniversalEmail)({
            id: "tenant-account-suspended",
            subject: "Account Suspended: Action required for {{company_name}}",
            category: "Account Status",
            heroTitle: "Workspace Account Suspended",
            heroSubtitle: "Action required to restore organization access",
            statusBadge: { label: "Suspended", tone: "danger" },
            greeting: "Hello {{company_name}} Administrator,",
            messages: [
                "Access to your organization workspace (<strong>{{tenant_id}}</strong>) has been temporarily suspended as of <strong>{{suspension_date}}</strong>.",
            ],
            detailsTitle: "Suspension Details",
            details: [
                { label: "Organization", value: "{{company_name}}" },
                { label: "Tenant ID", value: "{{tenant_id}}" },
                { label: "Suspended On", value: "{{suspension_date}}" },
                { label: "Reason", value: "{{suspension_reason}}" },
            ],
            reminder: {
                title: "Your Data Is Safe",
                message: "All organization records remain encrypted and preserved. Resolve your billing status or contact support to reactivate your workspace.",
                tone: "danger",
            },
            primaryAction: {
                label: "Resolve & Reactivate",
                url: "{{renewal_url}}",
                tone: "danger",
            },
        }, index_1.TEMPLATE_PLACEHOLDER_BRANDING),
    },
    {
        id: "tenant-account-reactivated",
        name: "Tenant Account Reactivated",
        subject: "Workspace Reactivated: Welcome back {{company_name}}",
        category: "Subscription",
        variables: [
            "{{tenant_logo_url}}",
            "{{company_name}}",
            "{{plan_name}}",
            "{{login_url}}",
            "{{support_email}}",
        ],
        html_body: (0, index_1.renderUniversalEmail)({
            id: "tenant-account-reactivated",
            subject: "Workspace Reactivated: Welcome back {{company_name}}",
            category: "Account Status",
            heroTitle: "Workspace Account Reactivated",
            heroSubtitle: "Full platform access has been restored",
            statusBadge: { label: "Active", tone: "success" },
            greeting: "Hello {{company_name}} Team,",
            messages: [
                "Great news! Your organization workspace on the <strong>{{plan_name}}</strong> plan has been reactivated. All users and employees can sign in normally.",
            ],
            detailsTitle: "Account Status",
            details: [
                { label: "Organization", value: "{{company_name}}" },
                { label: "Active Plan", value: "{{plan_name}}" },
                { label: "Status", value: "Active", badgeTone: "success" },
            ],
            primaryAction: {
                label: "Sign In to Workspace",
                url: "{{login_url}}",
                tone: "primary",
            },
        }, index_1.TEMPLATE_PLACEHOLDER_BRANDING),
    },
    {
        id: "subscription-renewed",
        name: "Subscription Renewed",
        subject: "Confirmation: {{company_name}} subscription renewed successfully",
        category: "Subscription",
        variables: [
            "{{tenant_logo_url}}",
            "{{company_name}}",
            "{{plan_name}}",
            "{{expiry_date}}",
            "{{login_url}}",
            "{{support_email}}",
        ],
        html_body: (0, index_1.renderUniversalEmail)({
            id: "subscription-renewed",
            subject: "Confirmation: {{company_name}} subscription renewed successfully",
            category: "Subscription Lifecycle",
            heroTitle: "Subscription Renewed Successfully",
            heroSubtitle: "Thank you for continuing with MasterHRMS",
            statusBadge: { label: "Renewed", tone: "success" },
            greeting: "Hello {{company_name}} Team,",
            messages: [
                "Your <strong>{{plan_name}}</strong> subscription has been renewed successfully. Your workspace remains active through <strong>{{expiry_date}}</strong>.",
            ],
            detailsTitle: "Renewal Confirmation",
            details: [
                { label: "Organization", value: "{{company_name}}" },
                { label: "Plan", value: "{{plan_name}}" },
                { label: "Valid Through", value: "{{expiry_date}}" },
                { label: "Status", value: "Active", badgeTone: "success" },
            ],
            primaryAction: {
                label: "Open Workspace Dashboard",
                url: "{{login_url}}",
                tone: "primary",
            },
        }, index_1.TEMPLATE_PLACEHOLDER_BRANDING),
    },
    {
        id: "et-1",
        name: "Welcome & Workspace Setup Email",
        subject: "Welcome to MasterHRMS — {{company_name}} Account Access & Login Credentials",
        category: "Onboarding",
        variables: [
            "{{tenant_logo_url}}",
            "{{company_name}}",
            "{{admin_name}}",
            "{{plan_name}}",
            "{{login_url}}",
            "{{login_email}}",
            "{{username}}",
            "{{password}}",
            "{{support_email}}",
        ],
        html_body: (0, index_1.renderUniversalEmail)({
            id: "et-1",
            subject: "Welcome to MasterHRMS — {{company_name}} Account Access & Login Credentials",
            category: "Onboarding",
            heroTitle: "Welcome to MasterHRMS",
            heroSubtitle: "Your workspace for {{company_name}} is ready to launch",
            statusBadge: { label: "Workspace Ready", tone: "success" },
            greeting: "Hello {{admin_name}},",
            messages: [
                "Your organization workspace for <strong>{{company_name}}</strong> has been provisioned on the <strong>{{plan_name}}</strong> plan. Use your account access credentials below to sign in, configure departments, invite employees, and launch HR operations.",
            ],
            detailsTitle: "Account Access & Login Credentials",
            details: [
                { label: "Organization", value: "{{company_name}}" },
                { label: "Administrator", value: "{{admin_name}}" },
                { label: "Subscribed Plan", value: "{{plan_name}}" },
                { label: "Account Login URL", value: "{{login_url}}" },
                { label: "Username / Email ID", value: "{{login_email}}" },
                { label: "Password", value: "{{password}}", badgeTone: "info" },
            ],
            reminder: {
                title: "Keep Your Credentials Secure",
                message: "Sign in with the Login URL, Email ID, and Password above. For account security, we recommend updating your password right after your first sign-in under Profile & Security.",
                tone: "info",
            },
            primaryAction: {
                label: "Sign In to Workspace",
                url: "{{login_url}}",
                tone: "primary",
            },
            supportingNote: "If the button above does not open, paste your direct login URL in a browser: {{login_url}}",
        }, index_1.TEMPLATE_PLACEHOLDER_BRANDING),
    },
    {
        id: "PASSWORD_RESET",
        name: "Password Reset Request",
        subject: "Reset Your Password — {{company_name}}",
        category: "Security",
        variables: [
            "{{tenant_logo_url}}",
            "{{company_name}}",
            "{{user_name}}",
            "{{reset_url}}",
            "{{expiry_minutes}}",
            "{{support_email}}",
        ],
        html_body: (0, index_1.renderUniversalEmail)({
            id: "PASSWORD_RESET",
            subject: "Reset Your Password — {{company_name}}",
            category: "Account Security",
            heroTitle: "Reset Your Password",
            heroSubtitle: "Secure password recovery link inside",
            statusBadge: { label: "Security Request", tone: "warning" },
            greeting: "Hello {{user_name}},",
            messages: [
                "We received a request to reset the password for your <strong>{{company_name}}</strong> account. Click the button below to choose a new password.",
            ],
            reminder: {
                title: "Link Expires in {{expiry_minutes}} Minutes",
                message: "For your security, this password reset link is single-use and will expire automatically after {{expiry_minutes}} minutes. If you did not request a password reset, you can safely ignore this email.",
                tone: "warning",
            },
            primaryAction: {
                label: "Reset Password",
                url: "{{reset_url}}",
                tone: "primary",
            },
            supportingNote: "If the button above does not work, copy and paste this URL into your browser: {{reset_url}}",
        }, index_1.TEMPLATE_PLACEHOLDER_BRANDING),
    },
    {
        id: "storage-over-usage",
        name: "Account Storage Over Usage Alert",
        subject: "Storage Quota Alert: {{company_name}} reached {{usage_percent}} of allocated storage",
        category: "Storage",
        variables: [
            "{{tenant_logo_url}}",
            "{{company_name}}",
            "{{admin_name}}",
            "{{storage_used}}",
            "{{storage_limit}}",
            "{{usage_percent}}",
            "{{storage_url}}",
            "{{support_email}}",
        ],
        html_body: (0, index_1.renderUniversalEmail)({
            id: "storage-over-usage",
            subject: "Storage Quota Alert: {{company_name}} reached {{usage_percent}} of allocated storage",
            category: "Storage & Quota Governance",
            heroTitle: "Account Storage Quota Exceeded",
            heroSubtitle: "Your workspace has reached {{usage_percent}} of its storage allocation",
            statusBadge: { label: "Storage Over Usage", tone: "danger" },
            greeting: "Hello {{admin_name}},",
            messages: [
                "Your organization workspace <strong>{{company_name}}</strong> has reached or exceeded its allocated cloud storage limit. New file uploads, document archives, and payroll attachments may be temporarily blocked until space is freed or storage capacity is expanded.",
            ],
            detailsTitle: "Current Storage Usage Summary",
            details: [
                { label: "Organization", value: "{{company_name}}" },
                { label: "Storage Used", value: "{{storage_used}}", badgeTone: "danger" },
                { label: "Allocated Quota", value: "{{storage_limit}}" },
                { label: "Utilization", value: "{{usage_percent}}", badgeTone: "warning" },
            ],
            reminder: {
                title: "Prevent Upload Interruptions",
                message: "Review unused files and archived documents in Storage Management, or upgrade your workspace storage quota to resume uninterrupted document uploads.",
                tone: "danger",
            },
            primaryAction: {
                label: "Manage Storage & Quota",
                url: "{{storage_url}}",
                tone: "danger",
            },
            supportingNote: "Existing documents remain safe and readable. Visit {{storage_url}} or contact {{support_email}} for custom storage expansion.",
        }, index_1.TEMPLATE_PLACEHOLDER_BRANDING),
    },
    {
        id: "addon-purchased-invoice",
        name: "Add-on Purchased & Tax Invoice",
        subject: "Add-on Activated & Tax Invoice {{invoice_number}} — {{addon_name}}",
        category: "Billing",
        variables: [
            "{{tenant_logo_url}}",
            "{{company_name}}",
            "{{admin_name}}",
            "{{addon_name}}",
            "{{invoice_number}}",
            "{{billing_cycle}}",
            "{{total_amount}}",
            "{{payment_method}}",
            "{{renews_at}}",
            "{{billing_url}}",
            "{{support_email}}",
        ],
        html_body: (0, index_1.renderUniversalEmail)({
            id: "addon-purchased-invoice",
            subject: "Add-on Activated & Tax Invoice {{invoice_number}} — {{addon_name}}",
            category: "Add-on Billing & Tax Invoice",
            heroTitle: "Add-on Activated & Invoice Ready",
            heroSubtitle: "{{addon_name}} is now active for {{company_name}}",
            statusBadge: { label: "Paid & Installed", tone: "success" },
            greeting: "Hello {{admin_name}},",
            messages: [
                "Your add-on purchase for <strong>{{addon_name}}</strong> has been processed and installed in <strong>{{company_name}}</strong>. Your official GST Tax Invoice PDF is attached to this email for your accounting records.",
            ],
            detailsTitle: "Add-on Purchase & Invoice Summary",
            details: [
                { label: "Organization", value: "{{company_name}}" },
                { label: "Purchased Add-on", value: "{{addon_name}}" },
                { label: "Invoice Number", value: "{{invoice_number}}" },
                { label: "Billing Cycle", value: "{{billing_cycle}}" },
                { label: "Total Paid", value: "{{total_amount}}", badgeTone: "success" },
                { label: "Payment Method", value: "{{payment_method}}" },
                { label: "Active Through", value: "{{renews_at}}" },
            ],
            reminder: {
                title: "Tax Invoice PDF Attached",
                message: "A PDF copy of Invoice {{invoice_number}} is attached to this email and is also available anytime under Workspace Billing & Add-ons.",
                tone: "info",
            },
            primaryAction: {
                label: "Open Installed Add-ons",
                url: "{{billing_url}}",
                tone: "primary",
            },
        }, index_1.TEMPLATE_PLACEHOLDER_BRANDING),
    },
    {
        id: "org-user-created",
        name: "New Organization User & Employee Account",
        subject: "Your {{company_name}} Workspace Account Is Ready — Login Details Inside",
        category: "Onboarding",
        variables: [
            "{{tenant_logo_url}}",
            "{{company_name}}",
            "{{user_name}}",
            "{{user_role}}",
            "{{department_name}}",
            "{{employee_code}}",
            "{{login_url}}",
            "{{login_email}}",
            "{{password}}",
            "{{support_email}}",
        ],
        html_body: (0, index_1.renderUniversalEmail)({
            id: "org-user-created",
            subject: "Your {{company_name}} Workspace Account Is Ready — Login Details Inside",
            category: "User & Employee Onboarding",
            heroTitle: "Your Organization Account Is Ready",
            heroSubtitle: "Welcome to {{company_name}} on MasterHRMS",
            statusBadge: { label: "Account Created", tone: "success" },
            greeting: "Hello {{user_name}},",
            messages: [
                "An administrator at <strong>{{company_name}}</strong> has created your workspace account. Use the login credentials below to access your employee portal, attendance, payslips, leave requests, and assigned team tools.",
            ],
            detailsTitle: "Your Account & Access Credentials",
            details: [
                { label: "Organization", value: "{{company_name}}" },
                { label: "Role / Designation", value: "{{user_role}}" },
                { label: "Department", value: "{{department_name}}" },
                { label: "Employee ID", value: "{{employee_code}}" },
                { label: "Portal Login URL", value: "{{login_url}}" },
                { label: "Login Email", value: "{{login_email}}" },
                { label: "Temporary Password", value: "{{password}}", badgeTone: "info" },
            ],
            reminder: {
                title: "First Sign-In Security Tip",
                message: "Please sign in using the link above and update your temporary password under Profile & Security on your first visit.",
                tone: "info",
            },
            primaryAction: {
                label: "Sign In to Organization Portal",
                url: "{{login_url}}",
                tone: "primary",
            },
            supportingNote: "If the button above does not open, paste this login URL in your browser: {{login_url}}",
        }, index_1.TEMPLATE_PLACEHOLDER_BRANDING),
    },
    {
        id: "tenant-onboarding-invitation",
        name: "Tenant Administrator Onboarding & Activation Invitation",
        subject: "Activate Your {{company_name}} Workspace on MasterHRMS",
        category: "Onboarding",
        variables: [
            "{{tenant_logo_url}}",
            "{{company_name}}",
            "{{admin_name}}",
            "{{admin_email}}",
            "{{plan_name}}",
            "{{workspace_url}}",
            "{{activation_url}}",
            "{{expires_in_hours}}",
            "{{support_email}}",
        ],
        html_body: (0, index_1.renderUniversalEmail)({
            id: "tenant-onboarding-invitation",
            subject: "Activate Your {{company_name}} Workspace on MasterHRMS",
            category: "Tenant Workspace Activation",
            heroTitle: "Activate Your Organization Workspace",
            heroSubtitle: "Complete your secure onboarding for {{company_name}} before launching your dashboard",
            statusBadge: { label: "Action Required · {{expires_in_hours}}h Link", tone: "info" },
            greeting: "Hello {{admin_name}},",
            messages: [
                "Your dedicated <strong>{{company_name}}</strong> workspace on the <strong>{{plan_name}}</strong> plan has been provisioned by a Platform Administrator.",
                "For enterprise security, please verify your email identity, create your administrator password, and complete your company profile setup using the secure activation link below.",
            ],
            customBlockHtml: `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 18px 0 22px 0; border: 1px dashed #cbd5e1; border-radius: 10px; background-color: #f8fafc;">
  <tr>
    <td style="padding: 16px 18px;">
      <div style="font-family: 'Public Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 13px; font-weight: 600; color: #64748b; margin-bottom: 12px;">
        Your Guided Onboarding Roadmap (4 Quick Steps)
      </div>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
        <tr>
          <td width="25%" valign="top" style="padding-right: 8px; font-family: 'Public Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
            <div style="display: inline-block; width: 22px; height: 22px; line-height: 22px; text-align: center; border-radius: 6px; background-color: #0f172a; color: #ffffff; font-size: 13px; font-weight: 700; margin-bottom: 6px;">1</div>
            <div style="font-size: 13px; font-weight: 700; color: #0f172a;">Verify Email</div>
            <div style="font-size: 13px; color: #64748b; line-height: 1.4;">6-digit OTP security check</div>
          </td>
          <td width="25%" valign="top" style="padding-right: 8px; font-family: 'Public Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
            <div style="display: inline-block; width: 22px; height: 22px; line-height: 22px; text-align: center; border-radius: 6px; background-color: #e2e8f0; color: #0f172a; font-size: 13px; font-weight: 700; margin-bottom: 6px;">2</div>
            <div style="font-size: 13px; font-weight: 700; color: #0f172a;">Set Password</div>
            <div style="font-size: 13px; color: #64748b; line-height: 1.4;">Create your admin password</div>
          </td>
          <td width="25%" valign="top" style="padding-right: 8px; font-family: 'Public Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
            <div style="display: inline-block; width: 22px; height: 22px; line-height: 22px; text-align: center; border-radius: 6px; background-color: #e2e8f0; color: #0f172a; font-size: 13px; font-weight: 700; margin-bottom: 6px;">3</div>
            <div style="font-size: 13px; font-weight: 700; color: #0f172a;">Company Setup</div>
            <div style="font-size: 13px; color: #64748b; line-height: 1.4;">Profile, logo &amp; compliance</div>
          </td>
          <td width="25%" valign="top" style="font-family: 'Public Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
            <div style="display: inline-block; width: 22px; height: 22px; line-height: 22px; text-align: center; border-radius: 6px; background-color: #e2e8f0; color: #0f172a; font-size: 13px; font-weight: 700; margin-bottom: 6px;">4</div>
            <div style="font-size: 13px; font-weight: 700; color: #0f172a;">Launch Live</div>
            <div style="font-size: 13px; color: #64748b; line-height: 1.4;">Workspace init &amp; tour</div>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`,
            detailsTitle: "Provisioned Workspace Details",
            details: [
                { label: "Organization", value: "{{company_name}}" },
                { label: "Primary Administrator", value: "{{admin_name}}" },
                { label: "Registered Email", value: "{{admin_email}}" },
                { label: "Subscription Plan", value: "{{plan_name}}", badgeTone: "success" },
                { label: "Workspace URL", value: "{{workspace_url}}" },
                { label: "Link Validity", value: "Expires in {{expires_in_hours}} hours", badgeTone: "warning" },
            ],
            reminder: {
                title: "Zero Plaintext Passwords — Single-Use Secure Invitation",
                message: "This activation link is cryptographically signed, tied to {{admin_email}}, and becomes invalid immediately after you configure your password or after {{expires_in_hours}} hours.",
                tone: "info",
            },
            primaryAction: {
                label: "Verify & Activate Workspace →",
                url: "{{activation_url}}",
                tone: "dark",
            },
            supportingNote: "Button not working? Copy and paste this secure activation URL into your browser: <br /><span style=\"font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 11px; color: #0f172a; word-break: break-all;\">{{activation_url}}</span>",
        }, index_1.TEMPLATE_PLACEHOLDER_BRANDING),
    },
];
