import { z } from "zod";

export type SettingScopeType = "PLATFORM" | "TENANT" | "USER";

export type SettingValueType =
  | "string"
  | "number"
  | "boolean"
  | "color"
  | "media"
  | "secret"
  | "json";

export interface SettingDefinition<T = any> {
  key: string;
  group: string;
  label: string;
  help?: string;
  type: SettingValueType;
  default: T;
  scopes: SettingScopeType[];
  isSecret?: boolean;
  validation?: (value: any) => { valid: boolean; error?: string };
  applyStrategy: "INSTANT" | "NEXT_REQUEST" | "NEEDS_RESTART";
  realtimeTopic?: string;
}

const hexColorRegex = /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/;

export const SETTINGS_REGISTRY: Record<string, SettingDefinition> = {
  // ─── Branding & Identity ───────────────────────────────────────
  "branding.app_name": {
    key: "branding.app_name",
    group: "branding",
    label: "Application Name",
    help: "Public display name of the platform shown in headers, page titles, and notification emails.",
    type: "string",
    default: "Master HRMS",
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      if (typeof val !== "string" || val.trim().length === 0) {
        return { valid: false, error: "Application name is required" };
      }
      if (val.length > 100) {
        return { valid: false, error: "Application name cannot exceed 100 characters" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  "branding.support_email": {
    key: "branding.support_email",
    group: "branding",
    label: "Support Email",
    help: "Contact email shown to users for support, helpdesk escalation, and inquiries.",
    type: "string",
    default: "support@masterhrms.com",
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (typeof val !== "string" || !emailRegex.test(val)) {
        return { valid: false, error: "Valid support email address is required" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  "branding.primary_color": {
    key: "branding.primary_color",
    group: "branding",
    label: "Primary Accent Color",
    help: "Brand accent color used across buttons, active states, banners, and theme highlights.",
    type: "color",
    default: "#2563EB",
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      if (typeof val !== "string" || !hexColorRegex.test(val)) {
        return { valid: false, error: "Must be a valid hex color code (e.g. #FF6B00 or #10B981)" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  "branding.logo_light_id": {
    key: "branding.logo_light_id",
    group: "branding",
    label: "Light Theme Logo",
    help: "Logo displayed on dark navigation bars and headers in light mode.",
    type: "media",
    default: null,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  "branding.logo_dark_id": {
    key: "branding.logo_dark_id",
    group: "branding",
    label: "Dark Theme Logo",
    help: "Logo displayed on light backgrounds and in dark mode.",
    type: "media",
    default: null,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  "branding.favicon_id": {
    key: "branding.favicon_id",
    group: "branding",
    label: "Favicon",
    help: "Browser tab icon (32x32, 64x64, .ico or .png recommended).",
    type: "media",
    default: null,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  "branding.footer_text": {
    key: "branding.footer_text",
    group: "branding",
    label: "Footer Copyright Text",
    help: "Copyright and legal disclaimer appearing in portals and transactional emails.",
    type: "string",
    default: "© 2026 Webfamily Tech Solutions. All rights reserved.",
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      if (typeof val !== "string") return { valid: false, error: "Footer text must be string" };
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── Currency & Locale (Base defaults) ─────────────────────────
  "locale.default_currency": {
    key: "locale.default_currency",
    group: "locale",
    label: "Default Currency",
    help: "Default platform ISO currency code.",
    type: "string",
    default: "INR",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  "locale.currency_symbol": {
    key: "locale.currency_symbol",
    group: "locale",
    label: "Currency Symbol",
    help: "Display symbol for primary currency.",
    type: "string",
    default: "₹",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  "locale.timezone": {
    key: "locale.timezone",
    group: "locale",
    label: "System Timezone",
    help: "Standard timezone used for timestamps and scheduler.",
    type: "string",
    default: "Asia/Kolkata",
    scopes: ["PLATFORM", "TENANT", "USER"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  "locale.date_format": {
    key: "locale.date_format",
    group: "locale",
    label: "Date Format",
    help: "Default display format for calendar dates.",
    type: "string",
    default: "DD/MM/YYYY",
    scopes: ["PLATFORM", "TENANT", "USER"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  "locale.time_format": {
    key: "locale.time_format",
    group: "locale",
    label: "Time Format",
    help: "12-hour or 24-hour clock.",
    type: "string",
    default: "12",
    scopes: ["PLATFORM", "TENANT", "USER"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── Phase A6 Add-on Engines ──────────────────────────────────
  "integration.connector.woocommerce": {
    key: "integration.connector.woocommerce",
    group: "integration",
    label: "WooCommerce Connector",
    type: "json",
    default: null,
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
  },
  "integration.connector.shopify": {
    key: "integration.connector.shopify",
    group: "integration",
    label: "Shopify Connector",
    type: "json",
    default: null,
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
  },
  "integration.connector.google-workspace": {
    key: "integration.connector.google-workspace",
    group: "integration",
    label: "Google Workspace Connector",
    type: "json",
    default: null,
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
  },
  "integration.connector.webhook": {
    key: "integration.connector.webhook",
    group: "integration",
    label: "Webhook Connector",
    type: "json",
    default: null,
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
  },
  "integration.connector.razorpay": {
    key: "integration.connector.razorpay",
    group: "integration",
    label: "Razorpay Gateway Connector",
    type: "json",
    default: null,
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
  },
  "integration.connector.whatsapp": {
    key: "integration.connector.whatsapp",
    group: "integration",
    label: "WhatsApp Alerts Connector",
    type: "json",
    default: null,
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
  },
  "integration.connector.tally": {
    key: "integration.connector.tally",
    group: "integration",
    label: "Tally Importer Connector",
    type: "json",
    default: null,
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
  },
  "integration.connector.external-gateways": {
    key: "integration.connector.external-gateways",
    group: "integration",
    label: "External Communication & Meeting Gateways Config",
    type: "json",
    default: null,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
  },
  "messaging.gateway.config": {
    key: "messaging.gateway.config",
    group: "messaging",
    label: "Messaging Gateway Config",
    type: "json",
    default: null,
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
  },
  "messaging.sms_enabled": {
    key: "messaging.sms_enabled",
    group: "messaging",
    label: "SMS Gateway Enabled",
    help: "Toggle SMS dispatch for notifications, 2FA OTPs, and alerts.",
    type: "boolean",
    default: true,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "messaging.sms_provider": {
    key: "messaging.sms_provider",
    group: "messaging",
    label: "SMS Provider Service",
    help: "Underlying SMS gateway provider (fast2sms, msg91, twilio, mock-sandbox).",
    type: "string",
    default: "fast2sms",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "messaging.sms_sender_id": {
    key: "messaging.sms_sender_id",
    group: "messaging",
    label: "SMS Sender ID (DLT/Alpha)",
    help: "Approved 6-character DLT Header or Alpha Sender ID for outbound SMS.",
    type: "string",
    default: "MHRMS",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "ai.service.config": {
    key: "ai.service.config",
    group: "ai",
    label: "AI Service Config",
    type: "json",
    default: null,
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
  },

  // ─── Email / SMTP ─────────────────────────────────────────────
  "email.provider_type": {
    key: "email.provider_type",
    group: "email",
    label: "Email Delivery Provider",
    help: "Transport provider used for transactional and notification emails (smtp, custom, gmail, hostinger, cpanel, resend, sendgrid, ses).",
    type: "string",
    default: "smtp",
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      const allowed = ["smtp", "custom", "gmail", "cpanel", "hostinger", "resend", "sendgrid", "ses", "mailgun", "postmark"];
      if (typeof val !== "string" || !allowed.includes(val.toLowerCase())) {
        return { valid: false, error: `Provider must be one of: ${allowed.join(", ")}` };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "email.smtp_host": {
    key: "email.smtp_host",
    group: "email",
    label: "SMTP Server Host",
    help: "Hostname or IP address of the outgoing mail server (e.g. smtp.sendgrid.net, smtp.mailgun.org).",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "email.smtp_port": {
    key: "email.smtp_port",
    group: "email",
    label: "SMTP Server Port",
    help: "TCP port for SMTP server (usually 587 for STARTTLS, 465 for SSL/TLS, 25 for local relay).",
    type: "number",
    default: 587,
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      const num = Number(val);
      if (isNaN(num) || num < 1 || num > 65535) {
        return { valid: false, error: "Port must be an integer between 1 and 65535" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "email.smtp_user": {
    key: "email.smtp_user",
    group: "email",
    label: "SMTP Username",
    help: "Authentication username for SMTP relay.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "email.smtp_password": {
    key: "email.smtp_password",
    group: "email",
    label: "SMTP Password",
    help: "Secret password or API key for SMTP relay (encrypted with AES-256-GCM).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "email.smtp_encryption": {
    key: "email.smtp_encryption",
    group: "email",
    label: "SMTP Encryption Protocol",
    help: "Transport encryption standard: 'tls' (STARTTLS), 'ssl' (implicit TLS/SSL), or 'none'.",
    type: "string",
    default: "tls",
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      const allowed = ["ssl", "tls", "none"];
      if (typeof val !== "string" || !allowed.includes(val.toLowerCase())) {
        return { valid: false, error: "Encryption must be 'ssl', 'tls', or 'none'" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "email.from_name": {
    key: "email.from_name",
    group: "email",
    label: "Sender Display Name",
    help: "Display name shown in the recipient's email client inbox.",
    type: "string",
    default: "Master HRMS System",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "email.from_email": {
    key: "email.from_email",
    group: "email",
    label: "Sender Email Address",
    help: "From email address for system emails.",
    type: "string",
    default: "notifications@masterhrms.com",
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      if (!val) return { valid: true };
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(val)) {
        return { valid: false, error: "Must be a valid email address" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "email.reply_to": {
    key: "email.reply_to",
    group: "email",
    label: "Reply-To Address",
    help: "Destination email when a recipient clicks Reply.",
    type: "string",
    default: "support@masterhrms.com",
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      if (!val) return { valid: true };
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(val)) {
        return { valid: false, error: "Must be a valid email address" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "email.ignore_tls": {
    key: "email.ignore_tls",
    group: "email",
    label: "Ignore TLS Certificate Errors",
    help: "Disable TLS validation for self-signed certificates or cPanel/Hostinger relay bypasses.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "email.resend_enabled": {
    key: "email.resend_enabled",
    group: "email",
    label: "Resend API Delivery Enabled",
    help: "Toggle Resend HTTPS API for transactional email delivery.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "email.resend_api_key": {
    key: "email.resend_api_key",
    group: "email",
    label: "Resend API Key",
    help: "API key from Resend Dashboard (re_..., AES-256-GCM encrypted).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "email.resend_from_name": {
    key: "email.resend_from_name",
    group: "email",
    label: "Resend Sender Name",
    help: "Sender display name used for emails dispatched via Resend.",
    type: "string",
    default: "Master HRMS",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "email.resend_from_email": {
    key: "email.resend_from_email",
    group: "email",
    label: "Resend Verified From Email",
    help: "Verified sender email address registered in Resend Domains.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "email.resend_reply_to": {
    key: "email.resend_reply_to",
    group: "email",
    label: "Resend Reply-To Email",
    help: "Optional reply-to address for emails dispatched via Resend.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "email.mcp_enabled": {
    key: "email.mcp_enabled",
    group: "email",
    label: "Enable Mail MCP Tool Bridge",
    help: "Allow platform AI & Mail assistants to connect via an external Mail MCP server endpoint.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "email.mcp_provider": {
    key: "email.mcp_provider",
    group: "email",
    label: "Mail MCP Provider",
    help: "External MCP server flavor (zoho_mcp, google_mcp, outlook_mcp, custom).",
    type: "string",
    default: "zoho_mcp",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "email.mcp_server_url": {
    key: "email.mcp_server_url",
    group: "email",
    label: "Mail MCP Server URL",
    help: "HTTPS Streamable-HTTP / SSE MCP endpoint URL (e.g. Zoho MCP, Zapier MCP, or custom Mail MCP gateway).",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "email.mcp_api_key": {
    key: "email.mcp_api_key",
    group: "email",
    label: "Mail MCP Bearer / API Token",
    help: "Secret Bearer token or API key for authenticating against the external Mail MCP server (AES-256-GCM encrypted).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── OAuth 2.0 & Social Identity ──────────────────────────────
  "oauth.google_enabled": {
    key: "oauth.google_enabled",
    group: "oauth",
    label: "Enable Google Workspace Sign-In",
    help: "Allow users to log in or register using Google OAuth 2.0.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.google_client_id": {
    key: "oauth.google_client_id",
    group: "oauth",
    label: "Google Client ID",
    help: "OAuth 2.0 Client ID generated in Google Cloud Console.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.google_client_secret": {
    key: "oauth.google_client_secret",
    group: "oauth",
    label: "Google Client Secret",
    help: "OAuth 2.0 Client Secret (encrypted with AES-256-GCM).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.github_enabled": {
    key: "oauth.github_enabled",
    group: "oauth",
    label: "Enable GitHub Sign-In",
    help: "Platform-only social login for developer/engineer platform users.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM"], // Platform-only!
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.github_client_id": {
    key: "oauth.github_client_id",
    group: "oauth",
    label: "GitHub OAuth App Client ID",
    help: "Client ID from GitHub OAuth App.",
    type: "string",
    default: "",
    scopes: ["PLATFORM"], // Platform-only!
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.github_client_secret": {
    key: "oauth.github_client_secret",
    group: "oauth",
    label: "GitHub OAuth App Client Secret",
    help: "Client Secret from GitHub OAuth App (AES-256-GCM encrypted).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM"], // Platform-only!
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.microsoft_enabled": {
    key: "oauth.microsoft_enabled",
    group: "oauth",
    label: "Enable Microsoft Entra ID (Azure AD) Sign-In",
    help: "Enterprise single sign-on via Microsoft identity platform.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.microsoft_client_id": {
    key: "oauth.microsoft_client_id",
    group: "oauth",
    label: "Microsoft Application (client) ID",
    help: "App ID from Azure App Registration.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.microsoft_client_secret": {
    key: "oauth.microsoft_client_secret",
    group: "oauth",
    label: "Microsoft Client Secret",
    help: "Client Secret from Azure App Registration (AES-256-GCM encrypted).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.microsoft_tenant_id": {
    key: "oauth.microsoft_tenant_id",
    group: "oauth",
    label: "Microsoft Directory (tenant) ID",
    help: "Azure Directory ID or 'common' for enterprise Entra ID SSO.",
    type: "string",
    default: "common",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.microsoft_mail_tenant_id": {
    key: "oauth.microsoft_mail_tenant_id",
    group: "oauth",
    label: "Microsoft Mail OAuth Authority",
    help: "Use 'common' to allow both Microsoft 365 org mailboxes and personal Outlook.com accounts via Microsoft Graph; only set a tenant GUID to restrict mail OAuth to one Entra directory.",
    type: "string",
    default: "common",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.zoho_enabled": {
    key: "oauth.zoho_enabled",
    group: "oauth",
    label: "Enable Zoho Mail OAuth",
    help: "Allow workspace users to connect Zoho Mail accounts directly via Zoho OAuth 2.0.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.zoho_client_id": {
    key: "oauth.zoho_client_id",
    group: "oauth",
    label: "Zoho OAuth Client ID",
    help: "Client ID from Zoho API Console (api-console.zoho.com / api-console.zoho.in).",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.zoho_client_secret": {
    key: "oauth.zoho_client_secret",
    group: "oauth",
    label: "Zoho OAuth Client Secret",
    help: "Client Secret from Zoho API Console (encrypted with AES-256-GCM).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.zoho_region": {
    key: "oauth.zoho_region",
    group: "oauth",
    label: "Zoho Data Center Region",
    help: "Zoho API region (.com, .in, .eu, .com.au, .jp).",
    type: "string",
    default: "in",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.yahoo_enabled": {
    key: "oauth.yahoo_enabled",
    group: "oauth",
    label: "Enable Yahoo Mail OAuth",
    help: "Allow workspace users to connect Yahoo Mail accounts via Yahoo OAuth 2.0.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.yahoo_client_id": {
    key: "oauth.yahoo_client_id",
    group: "oauth",
    label: "Yahoo OAuth Client ID",
    help: "Client ID from Yahoo Developer Network.",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.yahoo_client_secret": {
    key: "oauth.yahoo_client_secret",
    group: "oauth",
    label: "Yahoo OAuth Client Secret",
    help: "Client Secret from Yahoo Developer Network (encrypted with AES-256-GCM).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.facebook_enabled": {
    key: "oauth.facebook_enabled",
    group: "oauth",
    label: "Enable Facebook Sign-In",
    help: "Allow users to log in or register using Facebook Login.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.facebook_app_id": {
    key: "oauth.facebook_app_id",
    group: "oauth",
    label: "Facebook App ID",
    help: "Application ID from Meta for Developers Console.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.facebook_app_secret": {
    key: "oauth.facebook_app_secret",
    group: "oauth",
    label: "Facebook App Secret",
    help: "App Secret from Meta for Developers Console (AES-256-GCM encrypted).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.linkedin_enabled": {
    key: "oauth.linkedin_enabled",
    group: "oauth",
    label: "Enable LinkedIn Sign-In",
    help: "Allow users to log in or register using LinkedIn OpenID Connect.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.linkedin_client_id": {
    key: "oauth.linkedin_client_id",
    group: "oauth",
    label: "LinkedIn Client ID",
    help: "Client ID from LinkedIn Developer Portal.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.linkedin_client_secret": {
    key: "oauth.linkedin_client_secret",
    group: "oauth",
    label: "LinkedIn Client Secret",
    help: "Client Secret from LinkedIn Developer Portal (AES-256-GCM encrypted).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.slack_enabled": {
    key: "oauth.slack_enabled",
    group: "oauth",
    label: "Enable Slack Sign-In",
    help: "Allow users to log in or register using Slack OpenID Connect.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.slack_client_id": {
    key: "oauth.slack_client_id",
    group: "oauth",
    label: "Slack Client ID",
    help: "Client ID from Slack API App Dashboard.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.slack_client_secret": {
    key: "oauth.slack_client_secret",
    group: "oauth",
    label: "Slack Client Secret",
    help: "Client Secret from Slack API App Dashboard (AES-256-GCM encrypted).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.apple_enabled": {
    key: "oauth.apple_enabled",
    group: "oauth",
    label: "Enable Apple Sign-In",
    help: "Allow users to sign in with Apple ID.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.apple_client_id": {
    key: "oauth.apple_client_id",
    group: "oauth",
    label: "Apple Service / Client ID",
    help: "Services ID identifier from Apple Developer Console (e.g. com.company.hrms.web).",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.apple_team_id": {
    key: "oauth.apple_team_id",
    group: "oauth",
    label: "Apple Team ID",
    help: "10-character Apple Developer Team ID.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.apple_key_id": {
    key: "oauth.apple_key_id",
    group: "oauth",
    label: "Apple Key ID",
    help: "10-character Sign in with Apple Key ID.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "oauth.apple_private_key": {
    key: "oauth.apple_private_key",
    group: "oauth",
    label: "Apple Private Key (.p8)",
    help: "PEM private key downloaded from Apple Developer Console (AES-256-GCM encrypted).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── Storage Subsystem ────────────────────────────────────────
  "storage.provider": {
    key: "storage.provider",
    group: "storage",
    label: "File Storage Driver",
    help: "Backend storage driver ('local', 's3', 'gcs', 'r2').",
    type: "string",
    default: "local",
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      const allowed = ["local", "s3", "gcs", "r2"];
      if (typeof val !== "string" || !allowed.includes(val.toLowerCase())) {
        return { valid: false, error: `Storage provider must be one of: ${allowed.join(", ")}` };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.s3_bucket": {
    key: "storage.s3_bucket",
    group: "storage",
    label: "S3 / Cloud Storage Bucket Name",
    help: "Target storage bucket name.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.s3_region": {
    key: "storage.s3_region",
    group: "storage",
    label: "S3 Storage Region",
    help: "AWS/Cloud region identifier (e.g. ap-south-1, us-east-1).",
    type: "string",
    default: "ap-south-1",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.s3_access_key": {
    key: "storage.s3_access_key",
    group: "storage",
    label: "S3 Access Key ID",
    help: "IAM Access Key ID for S3-compatible cloud storage.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.s3_secret_key": {
    key: "storage.s3_secret_key",
    group: "storage",
    label: "S3 Secret Access Key",
    help: "IAM Secret Access Key (AES-256-GCM encrypted).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.s3_endpoint": {
    key: "storage.s3_endpoint",
    group: "storage",
    label: "Custom S3 Endpoint URL",
    help: "Optional endpoint for Cloudflare R2, MinIO, or Wasabi.",
    type: "string",
    default: "https://6ee2405f8bca6108f0ce4f9d57058214.r2.cloudflarestorage.com",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.r2_account_id": {
    key: "storage.r2_account_id",
    group: "storage",
    label: "Cloudflare R2 Account ID",
    help: "Cloudflare 32-character account identifier hosting the R2 buckets.",
    type: "string",
    default: "6ee2405f8bca6108f0ce4f9d57058214",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.r2_location": {
    key: "storage.r2_location",
    group: "storage",
    label: "Cloudflare R2 Location Hint",
    help: "Geographic location hint for R2 buckets (e.g. APAC, WNAM, ENAM, WEUR, EEUR, OC).",
    type: "string",
    default: "APAC",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.r2_catalog_url": {
    key: "storage.r2_catalog_url",
    group: "storage",
    label: "Cloudflare R2 Data Catalog URL",
    help: "R2 Iceberg / Data Catalog endpoint URL for the master bucket.",
    type: "string",
    default: "https://catalog.cloudflarestorage.com/6ee2405f8bca6108f0ce4f9d57058214/masterhrms",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.r2_warehouse_name": {
    key: "storage.r2_warehouse_name",
    group: "storage",
    label: "Cloudflare R2 Warehouse Name",
    help: "R2 Data Catalog warehouse identifier.",
    type: "string",
    default: "6ee2405f8bca6108f0ce4f9d57058214_masterhrms",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.r2_public_url": {
    key: "storage.r2_public_url",
    group: "storage",
    label: "Cloudflare R2 Public CDN URL",
    help: "Optional custom public domain or r2.dev URL for publicly flagged assets.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.r2_isolation_mode": {
    key: "storage.r2_isolation_mode",
    group: "storage",
    label: "Organization R2 Isolation Mode",
    help: "Controls whether each organization receives a dedicated R2 bucket ('dedicated_bucket') or isolated prefix ('dedicated_prefix').",
    type: "string",
    default: "dedicated_bucket",
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      const allowed = ["dedicated_bucket", "dedicated_prefix"];
      if (typeof val !== "string" || !allowed.includes(val)) {
        return { valid: false, error: `Isolation mode must be one of: ${allowed.join(", ")}` };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.r2_bucket_prefix": {
    key: "storage.r2_bucket_prefix",
    group: "storage",
    label: "Dedicated Org Bucket Name Prefix",
    help: "Prefix applied when generating dedicated R2 bucket names per organization (e.g. masterhrms -> masterhrms-<org-slug>).",
    type: "string",
    default: "masterhrms",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.r2_key_prefix": {
    key: "storage.r2_key_prefix",
    group: "storage",
    label: "Tenant R2 Object Key Prefix",
    help: "Dedicated key namespace inside the bucket (empty for dedicated bucket mode; organizations/<slug>/ for prefix mode).",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.r2_auto_provision": {
    key: "storage.r2_auto_provision",
    group: "storage",
    label: "Auto-Provision Dedicated Org Bucket",
    help: "Automatically assign and provision a dedicated Cloudflare R2 bucket whenever a new organization is created.",
    type: "boolean",
    default: true,
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.r2_provision_status": {
    key: "storage.r2_provision_status",
    group: "storage",
    label: "R2 Bucket Provisioning Status",
    help: "Live provisioning state of this organization's dedicated R2 bucket.",
    type: "string",
    default: "assigned_pending_credentials",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.r2_provision_meta": {
    key: "storage.r2_provision_meta",
    group: "storage",
    label: "R2 Bucket Provisioning Metadata",
    help: "Last verified timestamp, bucket creation note, and live telemetry metadata.",
    type: "json",
    default: null,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.r2_cf_api_token": {
    key: "storage.r2_cf_api_token",
    group: "storage",
    label: "Cloudflare Account API Token (Optional)",
    help: "Optional Cloudflare REST API token with R2 Bucket Write permission for bucket management.",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.aws_s3_bucket": {
    key: "storage.aws_s3_bucket",
    group: "storage",
    label: "AWS S3 Bucket Name",
    help: "Dedicated AWS S3 bucket name for S3 storage driver.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.aws_s3_region": {
    key: "storage.aws_s3_region",
    group: "storage",
    label: "AWS S3 Region",
    help: "AWS region code (e.g. ap-south-1, us-east-1).",
    type: "string",
    default: "ap-south-1",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.aws_s3_endpoint": {
    key: "storage.aws_s3_endpoint",
    group: "storage",
    label: "AWS S3 Custom Endpoint (Optional)",
    help: "Optional S3-compatible endpoint URL (leave blank for standard AWS S3).",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.aws_s3_access_key": {
    key: "storage.aws_s3_access_key",
    group: "storage",
    label: "AWS S3 Access Key ID",
    help: "IAM Access Key ID for AWS S3 bucket operations.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.aws_s3_secret_key": {
    key: "storage.aws_s3_secret_key",
    group: "storage",
    label: "AWS S3 Secret Access Key",
    help: "IAM Secret Access Key for AWS S3 (AES-256-GCM encrypted).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.gcs_bucket": {
    key: "storage.gcs_bucket",
    group: "storage",
    label: "Google Cloud Storage Bucket",
    help: "GCS bucket name for platform file storage.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.gcs_project_id": {
    key: "storage.gcs_project_id",
    group: "storage",
    label: "Google Cloud Project ID",
    help: "GCP Project ID owning the GCS bucket.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.gcs_service_account_json": {
    key: "storage.gcs_service_account_json",
    group: "storage",
    label: "GCS Service Account JSON",
    help: "GCP Service Account JSON credentials with Storage Object Admin access (AES-256-GCM encrypted).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.encryption_enabled": {
    key: "storage.encryption_enabled",
    group: "storage",
    label: "At-Rest Disk Encryption Enabled",
    help: "Enforce AES-256-GCM authenticated encryption for stored sensitive documents.",
    type: "boolean",
    default: true,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.max_file_size_mb": {
    key: "storage.max_file_size_mb",
    group: "storage",
    label: "Maximum File Upload Limit (MB)",
    help: "Maximum allowed file size per upload in megabytes.",
    type: "number",
    default: 10,
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      const num = Number(val);
      if (isNaN(num) || num < 1 || num > 100) {
        return { valid: false, error: "Max file size must be between 1MB and 100MB" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── Security & Authentication Controls ───────────────────────
  "security.mfa_enforced": {
    key: "security.mfa_enforced",
    group: "security",
    label: "Enforce Two-Factor Authentication (2FA)",
    help: "Require all workspace users to register and verify TOTP 2FA before accessing system.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "security.session_timeout_minutes": {
    key: "security.session_timeout_minutes",
    group: "security",
    label: "Inactivity Session Timeout (Minutes)",
    help: "Duration of user inactivity before an active session expires.",
    type: "number",
    default: 1440,
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      const num = Number(val);
      if (isNaN(num) || num < 5 || num > 10080) {
        return { valid: false, error: "Session timeout must be between 5 and 10080 minutes (7 days)" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "security.max_login_attempts": {
    key: "security.max_login_attempts",
    group: "security",
    label: "Max Failed Login Attempts",
    help: "Failed login threshold before an account or IP is temporarily locked.",
    type: "number",
    default: 5,
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      const num = Number(val);
      if (isNaN(num) || num < 3 || num > 20) {
        return { valid: false, error: "Max login attempts must be between 3 and 20" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "security.lockout_duration_minutes": {
    key: "security.lockout_duration_minutes",
    group: "security",
    label: "Account Lockout Duration (Minutes)",
    help: "Lockout cool-down period after maximum failed attempts are exceeded.",
    type: "number",
    default: 15,
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      const num = Number(val);
      if (isNaN(num) || num < 1 || num > 1440) {
        return { valid: false, error: "Lockout duration must be between 1 and 1440 minutes" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "security.password_min_length": {
    key: "security.password_min_length",
    group: "security",
    label: "Minimum Password Length",
    help: "Minimum character length required for user passwords.",
    type: "number",
    default: 8,
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      const num = Number(val);
      if (isNaN(num) || num < 8 || num > 128) {
        return { valid: false, error: "Password length must be between 8 and 128 characters" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "security.password_require_special": {
    key: "security.password_require_special",
    group: "security",
    label: "Require Special Character in Password",
    help: "Enforce at least one non-alphanumeric character in new passwords.",
    type: "boolean",
    default: true,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "security.password_expiry_days": {
    key: "security.password_expiry_days",
    group: "security",
    label: "Password Expiry Interval (Days)",
    help: "Days before users are prompted to change their password (0 disables expiry).",
    type: "number",
    default: 90,
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      const num = Number(val);
      if (isNaN(num) || num < 0 || num > 365) {
        return { valid: false, error: "Password expiry must be between 0 and 365 days" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "security.ip_allowlist": {
    key: "security.ip_allowlist",
    group: "security",
    label: "Workspace IP Allowlist (CIDR)",
    help: "Comma-separated list of IPv4/IPv6 addresses or CIDR blocks permitted to access (empty permits all).",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "security.rate_limit_rpm": {
    key: "security.rate_limit_rpm",
    group: "security",
    label: "Global API Rate Limit (Requests/Minute)",
    help: "Platform-level inbound rate limit per IP address across all endpoints.",
    type: "number",
    default: 120,
    scopes: ["PLATFORM"], // Platform-only!
    validation: (val) => {
      const num = Number(val);
      if (isNaN(num) || num < 10 || num > 10000) {
        return { valid: false, error: "Rate limit must be between 10 and 10000 req/min" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── Payments & Financial Gateways ────────────────────────────
  "payments.currency": {
    key: "payments.currency",
    group: "payments",
    label: "Base Currency Code",
    help: "Default ISO 4217 currency code for transactions and billing (e.g. INR, USD, EUR).",
    type: "string",
    default: "INR",
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      if (typeof val !== "string" || val.trim().length !== 3) {
        return { valid: false, error: "Currency must be a 3-letter ISO code (e.g. INR, USD)" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "payments.razorpay_enabled": {
    key: "payments.razorpay_enabled",
    group: "payments",
    label: "Enable Razorpay Gateway",
    help: "Enable Razorpay payment processing for checkouts, invoices, and payments.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "payments.razorpay_key_id": {
    key: "payments.razorpay_key_id",
    group: "payments",
    label: "Razorpay Key ID",
    help: "Public Key ID issued by Razorpay dashboard (rzp_test_* or rzp_live_*).",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "payments.razorpay_key_secret": {
    key: "payments.razorpay_key_secret",
    group: "payments",
    label: "Razorpay Key Secret",
    help: "Confidential Key Secret issued by Razorpay. Stored with AES-256-GCM encryption.",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "payments.paypal_enabled": {
    key: "payments.paypal_enabled",
    group: "payments",
    label: "Enable PayPal Gateway",
    help: "Enable PayPal checkout for international currency billing.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "payments.paypal_client_id": {
    key: "payments.paypal_client_id",
    group: "payments",
    label: "PayPal Client ID",
    help: "Public Client ID issued by PayPal Developer Portal.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "payments.paypal_secret": {
    key: "payments.paypal_secret",
    group: "payments",
    label: "PayPal Secret Key",
    help: "Confidential Client Secret issued by PayPal. Stored with AES-256-GCM encryption.",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "payments.paypal_mode": {
    key: "payments.paypal_mode",
    group: "payments",
    label: "PayPal Environment Mode",
    help: "Environment mode: 'sandbox' for testing, 'live' for production transactions.",
    type: "string",
    default: "sandbox",
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      if (val !== "sandbox" && val !== "live") {
        return { valid: false, error: "PayPal mode must be 'sandbox' or 'live'" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "payments.stripe_enabled": {
    key: "payments.stripe_enabled",
    group: "payments",
    label: "Enable Stripe Gateway",
    help: "Enable Stripe credit card processing.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "payments.stripe_publishable_key": {
    key: "payments.stripe_publishable_key",
    group: "payments",
    label: "Stripe Publishable Key",
    help: "Stripe public publishable key (pk_test_* or pk_live_*).",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "payments.stripe_secret_key": {
    key: "payments.stripe_secret_key",
    group: "payments",
    label: "Stripe Secret Key",
    help: "Stripe confidential API key. Stored with AES-256-GCM encryption.",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "payments.bank_transfer_enabled": {
    key: "payments.bank_transfer_enabled",
    group: "payments",
    label: "Enable Direct Bank Wire",
    help: "Allow offline bank transfer / RTGS payments with manual settlement confirmation.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "payments.bank_details": {
    key: "payments.bank_details",
    group: "payments",
    label: "Bank Account Settlement Details",
    help: "Bank name, Account Number, IFSC/SWIFT code, and Beneficiary instructions shown on invoices.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── Platform System Operations ────────────────────────────────
  "system.maintenance_mode": {
    key: "system.maintenance_mode",
    group: "system",
    label: "System Maintenance Mode",
    help: "Activate platform-wide emergency maintenance mode. Locks non-admin access.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM"], // Super Admin only!
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "system.maintenance_message": {
    key: "system.maintenance_message",
    group: "system",
    label: "Maintenance Banner Message",
    help: "Informational announcement displayed to users during maintenance downtime.",
    type: "string",
    default: "Master HRMS is currently undergoing scheduled maintenance. Please check back shortly.",
    scopes: ["PLATFORM"], // Super Admin only!
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "system.allowed_admin_ips": {
    key: "system.allowed_admin_ips",
    group: "system",
    label: "Super Admin Allowed CIDR / IP List",
    help: "IP allowlist permitted to bypass maintenance mode (empty allows all authenticated super admins).",
    type: "string",
    default: "",
    scopes: ["PLATFORM"], // Super Admin only!
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── HR Employee System ID Settings ──────────────────────────────
  "hr.employee_id.auto_generate": {
    key: "hr.employee_id.auto_generate",
    group: "hr",
    label: "Auto-Generate Employee System ID",
    help: "Automatically generate a standardized, immutable system identifier when a new employee is onboarded.",
    type: "boolean",
    default: true,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "hr.employee_id.company_prefix": {
    key: "hr.employee_id.company_prefix",
    group: "hr",
    label: "Company Prefix Source / Custom Value",
    help: "Enter 'AUTO' to use first 3 characters of company name, or specify a custom prefix (e.g. ACM, TSV).",
    type: "string",
    default: "AUTO",
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      if (typeof val !== "string" || val.trim().length === 0) return { valid: false, error: "Company prefix is required" };
      if (!/^[A-Za-z0-9_-]{1,10}$/.test(val.trim())) return { valid: false, error: "Company prefix must be 1-10 alphanumeric characters" };
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "hr.employee_id.location_prefix": {
    key: "hr.employee_id.location_prefix",
    group: "hr",
    label: "Location / Branch Prefix Source",
    help: "Enter 'NONE' to omit location prefix, 'AUTO' to use first 3 characters of branch/location name or branch code, or specify a custom prefix.",
    type: "string",
    default: "NONE",
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      if (typeof val !== "string") return { valid: false, error: "Location prefix must be a string" };
      const trimmed = val.trim();
      if (trimmed.length === 0) return { valid: true };
      if (!/^[A-Za-z0-9_-]{1,10}$/.test(trimmed)) return { valid: false, error: "Location prefix must be 1-10 alphanumeric characters (or 'NONE' / 'AUTO')" };
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "hr.employee_id.sequence_start": {
    key: "hr.employee_id.sequence_start",
    group: "hr",
    label: "Sequence Number Start",
    help: "Initial numeric counter for auto-generated employee identifiers (default 1).",
    type: "number",
    default: 1,
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      const num = Number(val);
      if (isNaN(num) || num < 1 || num > 9999999) return { valid: false, error: "Sequence start must be between 1 and 9,999,999" };
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "hr.employee_id.sequence_digits": {
    key: "hr.employee_id.sequence_digits",
    group: "hr",
    label: "Sequence Display Width (Digits)",
    help: "Number of zero-padded digits in the sequence number (e.g. 3 produces 001, 4 produces 0001).",
    type: "number",
    default: 3,
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      const num = Number(val);
      if (isNaN(num) || num < 2 || num > 8) return { valid: false, error: "Display width must be between 2 and 8 digits" };
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "hr.employee_id.separator": {
    key: "hr.employee_id.separator",
    group: "hr",
    label: "Identifier Separator",
    help: "Character used to separate company, location, and sequence components (leave empty for MAS001 format, or use '-', '/', '.', '_').",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      if (typeof val !== "string" || !["", "-", "/", ".", "_"].includes(val.trim())) {
        return { valid: false, error: "Separator must be empty or one of: '-', '/', '.', '_'" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── User Personal Preferences ───────────────────────────────────
  "user.theme_mode": {
    key: "user.theme_mode",
    group: "user",
    label: "Theme Mode",
    help: "Personal display mode preference (light, dark, or system default).",
    type: "string",
    default: "system",
    scopes: ["USER"],
    validation: (val) => {
      if (!["light", "dark", "system"].includes(val)) {
        return { valid: false, error: "Theme mode must be 'light', 'dark', or 'system'" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "user.locale": {
    key: "user.locale",
    group: "user",
    label: "Display Language",
    help: "Preferred language and regional formatting.",
    type: "string",
    default: "en-US",
    scopes: ["USER"],
    applyStrategy: "NEXT_REQUEST",
    realtimeTopic: "settings.updated",
  },
  "user.primary_color": {
    key: "user.primary_color",
    group: "user",
    label: "Personal Theme Accent Color",
    help: "Individual employee theme accent color applied to buttons, active highlights, focus rings, and badges for this user only.",
    type: "color",
    default: null,
    scopes: ["USER"],
    validation: (val) => {
      if (val === null || val === "") return { valid: true };
      if (typeof val !== "string" || !/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(val.trim())) {
        return { valid: false, error: "Personal accent color must be a valid hex color (e.g. #0D9488)" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "user.timezone": {
    key: "user.timezone",
    group: "user",
    label: "Personal Timezone",
    help: "Optional personal timezone override. Leave blank to automatically sync with the Tenant Workspace Timezone.",
    type: "string",
    default: "",
    scopes: ["USER"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "user.date_format": {
    key: "user.date_format",
    group: "user",
    label: "Preferred Date Format",
    help: "Format used to display dates across the personal dashboard and timesheets.",
    type: "string",
    default: "YYYY-MM-DD",
    scopes: ["USER"],
    validation: (val) => {
      if (!["YYYY-MM-DD", "DD/MM/YYYY", "MM/DD/YYYY", "DD-MMM-YYYY"].includes(val)) {
        return { valid: false, error: "Invalid date format specification" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "user.time_format": {
    key: "user.time_format",
    group: "user",
    label: "Preferred Time Format",
    help: "12-hour or 24-hour clock display preference.",
    type: "string",
    default: "HH:mm",
    scopes: ["USER"],
    validation: (val) => {
      if (!["HH:mm", "hh:mm A"].includes(val)) {
        return { valid: false, error: "Time format must be 'HH:mm' (24h) or 'hh:mm A' (12h)" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "user.notifications_email": {
    key: "user.notifications_email",
    group: "user",
    label: "Email Notifications",
    help: "Receive email notifications for approvals, tasks, and company announcements.",
    type: "boolean",
    default: true,
    scopes: ["USER"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "user.notifications_inapp": {
    key: "user.notifications_inapp",
    group: "user",
    label: "In-App Notifications",
    help: "Show popups and badges for active alerts in the header dock.",
    type: "boolean",
    default: true,
    scopes: ["USER"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "user.notifications_push": {
    key: "user.notifications_push",
    group: "user",
    label: "Browser & Mobile Push Notifications",
    help: "Allow browser and mobile web push notifications.",
    type: "boolean",
    default: false,
    scopes: ["USER"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "user.quiet_hours_enabled": {
    key: "user.quiet_hours_enabled",
    group: "user",
    label: "Enable Quiet Hours",
    help: "Suppress all non-urgent sound and push notifications during specified hours.",
    type: "boolean",
    default: false,
    scopes: ["USER"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "user.quiet_hours_start": {
    key: "user.quiet_hours_start",
    group: "user",
    label: "Quiet Hours Start Time",
    help: "Time when silent notifications take effect (e.g. 22:00).",
    type: "string",
    default: "22:00",
    scopes: ["USER"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "user.quiet_hours_end": {
    key: "user.quiet_hours_end",
    group: "user",
    label: "Quiet Hours End Time",
    help: "Time when notifications resume normal sound and delivery (e.g. 07:00).",
    type: "string",
    default: "07:00",
    scopes: ["USER"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "user.calendar_first_day": {
    key: "user.calendar_first_day",
    group: "user",
    label: "Calendar First Day of Week",
    help: "Choose whether the personal calendar week starts on Sunday (0) or Monday (1).",
    type: "number",
    default: 1,
    scopes: ["USER"],
    validation: (val) => {
      const num = Number(val);
      if (num !== 0 && num !== 1) {
        return { valid: false, error: "Calendar first day must be 0 (Sunday) or 1 (Monday)" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── Platform & Tenant Appearance ────────────────────────────────
  "appearance.theme_mode": {
    key: "appearance.theme_mode",
    group: "appearance",
    label: "Default Workspace Theme",
    help: "Default theme applied to newly onboarded workspace members.",
    type: "string",
    default: "system",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "appearance.sidebar_layout": {
    key: "appearance.sidebar_layout",
    group: "appearance",
    label: "Sidebar Navigation Layout",
    help: "Default layout style for sidebar navigation (vertical or compact).",
    type: "string",
    default: "vertical",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "appearance.density": {
    key: "appearance.density",
    group: "appearance",
    label: "Display Density",
    help: "Controls table and list item padding (compact, comfortable, relaxed).",
    type: "string",
    default: "comfortable",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── Platform SEO & Metadata ─────────────────────────────────────
  "seo.meta_title": {
    key: "seo.meta_title",
    group: "seo",
    label: "Meta Title",
    help: "Primary title tag rendered in public page headers and search engine crawlers.",
    type: "string",
    default: "Master HRMS — Enterprise Human Resource Platform",
    scopes: ["PLATFORM"],
    validation: (val) => {
      if (typeof val !== "string" || val.trim().length === 0) return { valid: false, error: "SEO title is required" };
      return { valid: true };
    },
    applyStrategy: "NEXT_REQUEST",
    realtimeTopic: "settings.updated",
  },
  "seo.meta_description": {
    key: "seo.meta_description",
    group: "seo",
    label: "Meta Description",
    help: "Public summary snippet displayed in search engine results and social previews.",
    type: "string",
    default: "Next-generation Enterprise HRMS, Payroll, Attendance, and Performance Platform.",
    scopes: ["PLATFORM"],
    applyStrategy: "NEXT_REQUEST",
    realtimeTopic: "settings.updated",
  },
  "seo.canonical_url": {
    key: "seo.canonical_url",
    group: "seo",
    label: "Canonical URL",
    help: "Official canonical URL prefix used for open graph metadata.",
    type: "string",
    default: "https://masterhrms.com",
    scopes: ["PLATFORM"],
    applyStrategy: "NEXT_REQUEST",
    realtimeTopic: "settings.updated",
  },
  "seo.robots_index": {
    key: "seo.robots_index",
    group: "seo",
    label: "Search Engine Indexing",
    help: "When enabled, robots.txt and meta tags permit indexation of public landing and registration pages.",
    type: "boolean",
    default: true,
    scopes: ["PLATFORM"],
    applyStrategy: "NEXT_REQUEST",
    realtimeTopic: "settings.updated",
  },

  // ─── Invoicing & Billing Defaults ────────────────────────────────
  "invoicing.recurring_default_interval": {
    key: "invoicing.recurring_default_interval",
    group: "invoicing",
    label: "Default Billing Cycle Interval",
    help: "Default periodicity for automated recurring invoice cycles (MONTHLY, QUARTERLY, ANNUALLY).",
    type: "string",
    default: "MONTHLY",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "invoicing.auto_post": {
    key: "invoicing.auto_post",
    group: "invoicing",
    label: "Automated Ledger Posting",
    help: "Automatically post generated recurring invoices to the accounting ledger.",
    type: "boolean",
    default: true,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "invoicing.default_terms": {
    key: "invoicing.default_terms",
    group: "invoicing",
    label: "Standard Payment Terms",
    help: "Default terms and conditions printed on corporate invoices.",
    type: "string",
    default: "Net 30 days. Payment is due within 30 days from invoice generation date.",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── AI Governance & Provider ────────────────────────────────────
  "ai.provider": {
    key: "ai.provider",
    group: "ai",
    label: "AI Model Provider",
    help: "Provider used for smart assistant and automated leave/attendance insights.",
    type: "string",
    default: "openai",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "ai.model": {
    key: "ai.model",
    group: "ai",
    label: "AI Model Identifier",
    help: "Model identifier (e.g., gpt-4o, claude-3-5-sonnet, gemini-1.5-pro).",
    type: "string",
    default: "gpt-4o",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "ai.quota_per_tenant": {
    key: "ai.quota_per_tenant",
    group: "ai",
    label: "Tenant Monthly Token Quota",
    help: "Maximum AI token allocation per tenant per billing month.",
    type: "number",
    default: 100000,
    scopes: ["PLATFORM"],
    validation: (val) => {
      const num = Number(val);
      if (isNaN(num) || num < 0) return { valid: false, error: "Quota must be a non-negative number" };
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── Pusher WebSockets (Realtime Channels) ───────────────────────
  "pusher.enabled": {
    key: "pusher.enabled",
    group: "pusher",
    label: "Enable Pusher Channels",
    help: "Enable Pusher WebSockets for distributed realtime signaling, chat, and call events.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "pusher.app_id": {
    key: "pusher.app_id",
    group: "pusher",
    label: "Pusher App ID",
    help: "Numeric Application ID from your Pusher Channels dashboard.",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "pusher.key": {
    key: "pusher.key",
    group: "pusher",
    label: "Pusher App Key",
    help: "Public client key used by browser clients to connect to Pusher.",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "pusher.secret": {
    key: "pusher.secret",
    group: "pusher",
    label: "Pusher App Secret",
    help: "Server-side signing secret encrypted at rest with AES-256-GCM.",
    type: "secret",
    default: null,
    isSecret: true,
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
  },
  "pusher.cluster": {
    key: "pusher.cluster",
    group: "pusher",
    label: "Pusher Cluster",
    help: "Pusher regional cluster code (e.g. ap2, mt1, eu, us2).",
    type: "string",
    default: "ap2",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── Firebase Cloud Messaging & Client SDK ───────────────────────
  "firebase.enabled": {
    key: "firebase.enabled",
    group: "firebase",
    label: "Enable Firebase Cloud Messaging",
    help: "Enable Firebase SDK & FCM push notifications across web and mobile clients.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "firebase.api_key": {
    key: "firebase.api_key",
    group: "firebase",
    label: "Firebase Web API Key",
    help: "Public Firebase Web API Key from Project Settings.",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "firebase.auth_domain": {
    key: "firebase.auth_domain",
    group: "firebase",
    label: "Firebase Auth Domain",
    help: "Firebase Auth Domain (e.g. your-project.firebaseapp.com).",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "firebase.project_id": {
    key: "firebase.project_id",
    group: "firebase",
    label: "Firebase Project ID",
    help: "Unique Google Cloud / Firebase Project ID.",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "firebase.storage_bucket": {
    key: "firebase.storage_bucket",
    group: "firebase",
    label: "Firebase Storage Bucket",
    help: "Firebase Cloud Storage bucket (e.g. your-project.appspot.com).",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "firebase.messaging_sender_id": {
    key: "firebase.messaging_sender_id",
    group: "firebase",
    label: "FCM Messaging Sender ID",
    help: "Numeric Cloud Messaging Sender ID.",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "firebase.app_id": {
    key: "firebase.app_id",
    group: "firebase",
    label: "Firebase App ID",
    help: "Firebase Web App ID (e.g. 1:1234567890:web:abcdef).",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "firebase.measurement_id": {
    key: "firebase.measurement_id",
    group: "firebase",
    label: "Google Analytics Measurement ID",
    help: "Optional Measurement ID (e.g. G-XXXXXXXXXX).",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "firebase.vapid_key": {
    key: "firebase.vapid_key",
    group: "firebase",
    label: "FCM Web Push VAPID Public Key",
    help: "Web Push certificate key pair (public key) from Firebase Cloud Messaging.",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "firebase.service_account_json": {
    key: "firebase.service_account_json",
    group: "firebase",
    label: "Firebase Admin Service Account JSON",
    help: "Server-side Firebase Admin SDK Service Account JSON encrypted at rest with AES-256-GCM.",
    type: "secret",
    default: null,
    isSecret: true,
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
  },

  // ─── Extended Payments & SaaS Billing Lifecycle ──────────────────
  "payments.razorpay_mode": {
    key: "payments.razorpay_mode",
    group: "payments",
    label: "Razorpay Environment Mode",
    help: "Environment mode for Razorpay: 'sandbox' for rzp_test_* keys, 'live' for rzp_live_* keys.",
    type: "string",
    default: "sandbox",
    scopes: ["PLATFORM", "TENANT"],
    validation: (val) => {
      if (val !== "sandbox" && val !== "live") {
        return { valid: false, error: "Razorpay mode must be 'sandbox' or 'live'" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "payments.razorpay_webhook_secret": {
    key: "payments.razorpay_webhook_secret",
    group: "payments",
    label: "Razorpay Webhook Secret",
    help: "HMAC signing secret for verifying Razorpay subscription & payment webhooks (AES-256-GCM encrypted).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
  },
  "payments.stripe_webhook_secret": {
    key: "payments.stripe_webhook_secret",
    group: "payments",
    label: "Stripe Webhook Signing Secret",
    help: "Signing secret (whsec_...) for verifying inbound Stripe webhook events (AES-256-GCM encrypted).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
  },
  "billing.default_trial_days": {
    key: "billing.default_trial_days",
    group: "billing",
    label: "Default Free Trial Duration (Days)",
    help: "Number of free trial days granted automatically to newly registered tenant workspaces.",
    type: "number",
    default: 14,
    scopes: ["PLATFORM"],
    validation: (val) => {
      const n = Number(val);
      if (isNaN(n) || n < 0 || n > 365) return { valid: false, error: "Trial days must be between 0 and 365" };
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "billing.grace_period_days": {
    key: "billing.grace_period_days",
    group: "billing",
    label: "Post-Expiry Grace Period (Days)",
    help: "Days after subscription expiry before automated dunning suspends workspace access.",
    type: "number",
    default: 7,
    scopes: ["PLATFORM"],
    validation: (val) => {
      const n = Number(val);
      if (isNaN(n) || n < 0 || n > 90) return { valid: false, error: "Grace period must be between 0 and 90 days" };
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "billing.auto_suspend_overdue": {
    key: "billing.auto_suspend_overdue",
    group: "billing",
    label: "Auto-Suspend Overdue Workspaces",
    help: "Automatically suspend tenant workspaces once the post-expiry grace period elapses without payment.",
    type: "boolean",
    default: true,
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "billing.default_tax_rate": {
    key: "billing.default_tax_rate",
    group: "billing",
    label: "Default GST / Tax Rate (%)",
    help: "Default tax percentage applied to SaaS subscription invoices (e.g. 18 for GST).",
    type: "number",
    default: 18,
    scopes: ["PLATFORM"],
    validation: (val) => {
      const n = Number(val);
      if (isNaN(n) || n < 0 || n > 50) return { valid: false, error: "Tax rate must be between 0 and 50%" };
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "billing.invoice_prefix": {
    key: "billing.invoice_prefix",
    group: "billing",
    label: "Platform Invoice Number Prefix",
    help: "Prefix prepended to generated SaaS subscription invoice numbers (e.g. INV-, MHRMS-).",
    type: "string",
    default: "INV-",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── Extended Cloud Storage & Antivirus ──────────────────────────
  "storage.default_tenant_quota_gb": {
    key: "storage.default_tenant_quota_gb",
    group: "storage",
    label: "Default Tenant Storage Quota (GB)",
    help: "Default storage cap assigned to new tenant workspaces when not overridden by their plan.",
    type: "number",
    default: 10,
    scopes: ["PLATFORM"],
    validation: (val) => {
      const n = Number(val);
      if (isNaN(n) || n < 1 || n > 10000) return { valid: false, error: "Storage quota must be between 1 and 10000 GB" };
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "storage.clamav_host": {
    key: "storage.clamav_host",
    group: "storage",
    label: "ClamAV Antivirus Daemon Host",
    help: "Optional ClamAV scanner host:port (e.g. 127.0.0.1:3310) for scanning uploaded documents.",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── Extended Security, Registration & Cloudflare Turnstile ──────
  "security.allow_public_registration": {
    key: "security.allow_public_registration",
    group: "security",
    label: "Allow Public Workspace Registration",
    help: "Permit new organizations to self-register on the public signup portal.",
    type: "boolean",
    default: true,
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "security.require_email_verification": {
    key: "security.require_email_verification",
    group: "security",
    label: "Require Email Verification on Signup",
    help: "Require newly registered admins to verify their email address before full workspace access.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "security.turnstile_enabled": {
    key: "security.turnstile_enabled",
    group: "security",
    label: "Enable Cloudflare Turnstile Bot Protection",
    help: "Protect login, registration, and Super Admin portals with Cloudflare Turnstile anti-bot verification.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "security.turnstile_mode": {
    key: "security.turnstile_mode",
    group: "security",
    label: "Turnstile Enforcement Mode",
    help: "'enforce' blocks invalid tokens, 'monitor' logs challenges without blocking, 'off' disables checks.",
    type: "string",
    default: "enforce",
    scopes: ["PLATFORM"],
    validation: (val) => {
      if (!["enforce", "monitor", "off"].includes(String(val))) {
        return { valid: false, error: "Turnstile mode must be 'enforce', 'monitor', or 'off'" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "security.turnstile_site_key": {
    key: "security.turnstile_site_key",
    group: "security",
    label: "Cloudflare Turnstile Site Key",
    help: "Public Turnstile widget Site Key from Cloudflare Dashboard.",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "security.turnstile_secret_key": {
    key: "security.turnstile_secret_key",
    group: "security",
    label: "Cloudflare Turnstile Secret Key",
    help: "Server-side Turnstile verification Secret Key (AES-256-GCM encrypted).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
  },
  "security.turnstile_hostnames": {
    key: "security.turnstile_hostnames",
    group: "security",
    label: "Turnstile Allowed Hostnames",
    help: "Comma-separated list of permitted hostnames (e.g. app.masterhrms.com, www.masterhrms.com).",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── Extended SMS & WhatsApp Cloud Gateways ──────────────────────
  "messaging.sms_api_key": {
    key: "messaging.sms_api_key",
    group: "messaging",
    label: "SMS Gateway API Key / Auth Token",
    help: "API Key or Auth Token for the selected SMS provider (AES-256-GCM encrypted).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
  },
  "messaging.whatsapp_enabled": {
    key: "messaging.whatsapp_enabled",
    group: "messaging",
    label: "Enable Platform WhatsApp Cloud API",
    help: "Enable Meta WhatsApp Cloud API for platform-level transactional alerts and OTPs.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "messaging.whatsapp_phone_number_id": {
    key: "messaging.whatsapp_phone_number_id",
    group: "messaging",
    label: "WhatsApp Phone Number ID",
    help: "Meta Cloud API Phone Number ID from WhatsApp Business Manager.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "messaging.whatsapp_business_account_id": {
    key: "messaging.whatsapp_business_account_id",
    group: "messaging",
    label: "WhatsApp Business Account ID (WABA)",
    help: "Optional Meta WhatsApp Business Account identifier.",
    type: "string",
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "messaging.whatsapp_access_token": {
    key: "messaging.whatsapp_access_token",
    group: "messaging",
    label: "WhatsApp Permanent System Token",
    help: "Permanent Graph API System User Access Token (AES-256-GCM encrypted).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
  },
  "messaging.whatsapp_verify_token": {
    key: "messaging.whatsapp_verify_token",
    group: "messaging",
    label: "WhatsApp Webhook Verify Token",
    help: "Shared verification token entered in Meta App Dashboard -> WhatsApp -> Configuration -> Webhook.",
    type: "string",
    default: "masterhrms-wa-verify",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "messaging.whatsapp_app_secret": {
    key: "messaging.whatsapp_app_secret",
    group: "messaging",
    label: "Meta App Secret (Optional Signature Check)",
    help: "Optional Meta App Secret used to validate X-Hub-Signature-256 webhook payloads.",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
  },
  "messaging.whatsapp_default_template": {
    key: "messaging.whatsapp_default_template",
    group: "messaging",
    label: "Default Approved Meta Template Name",
    help: "Pre-approved Meta WhatsApp template used for outbound notifications and test dispatches (e.g. hello_world).",
    type: "string",
    default: "hello_world",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "messaging.whatsapp_template_language": {
    key: "messaging.whatsapp_template_language",
    group: "messaging",
    label: "Default Meta Template Language Code",
    help: "BCP-47 locale registered with your Meta template (e.g. en_US, en, hi).",
    type: "string",
    default: "en_US",
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "messaging.whatsapp_embedded_signup_enabled": {
    key: "messaging.whatsapp_embedded_signup_enabled",
    group: "messaging",
    label: "Enable Meta WhatsApp Embedded Signup",
    help: "Allow tenants to onboard their own WhatsApp Business Account via the official Meta Embedded Signup popup using this platform Meta App.",
    type: "boolean",
    default: true,
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "messaging.whatsapp_meta_app_id": {
    key: "messaging.whatsapp_meta_app_id",
    group: "messaging",
    label: "Meta App ID (Embedded Signup)",
    help: "Meta Developer App ID used to initialize Facebook JS SDK and exchange Embedded Signup OAuth codes.",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "messaging.whatsapp_embedded_signup_config_id": {
    key: "messaging.whatsapp_embedded_signup_config_id",
    group: "messaging",
    label: "Meta Embedded Signup Configuration ID",
    help: "Configuration ID from Meta App Dashboard -> Facebook Login for Business -> Configurations (WhatsApp Embedded Signup).",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "messaging.whatsapp_embedded_signup_meta": {
    key: "messaging.whatsapp_embedded_signup_meta",
    group: "messaging",
    label: "WhatsApp Embedded Signup Connection Metadata",
    help: "Synced WABA business profile, display phone number, quality rating, and webhook subscription status for Platform or Tenant scope.",
    type: "json",
    default: null,
    scopes: ["PLATFORM", "TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── WebRTC Calling & TURN/STUN Infrastructure ───────────────────
  "calling.turn_urls": {
    key: "calling.turn_urls",
    group: "calling",
    label: "TURN / STUN Server URLs",
    help: "Comma-separated ICE server URLs (e.g. stun:stun.l.google.com:19302, turn:turn.masterhrms.com:3478).",
    type: "string",
    default: "stun:stun.l.google.com:19302",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "calling.turn_username": {
    key: "calling.turn_username",
    group: "calling",
    label: "TURN Server Username",
    help: "Static username for TURN relay authentication (optional when using ephemeral shared secret).",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "calling.turn_credential": {
    key: "calling.turn_credential",
    group: "calling",
    label: "TURN Credential / Shared Secret",
    help: "TURN password or coturn HMAC shared secret (AES-256-GCM encrypted).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
  },
  "calling.reconnect_grace_ms": {
    key: "calling.reconnect_grace_ms",
    group: "calling",
    label: "Call Reconnect Grace Window (ms)",
    help: "Milliseconds to hold an active audio/video call open during temporary network drop.",
    type: "number",
    default: 15000,
    scopes: ["PLATFORM"],
    validation: (val) => {
      const n = Number(val);
      if (isNaN(n) || n < 3000 || n > 120000) return { valid: false, error: "Reconnect grace must be between 3000 and 120000 ms" };
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── Extended AI Platform Governance ─────────────────────────────
  "ai.enabled": {
    key: "ai.enabled",
    group: "ai",
    label: "Enable AI Features Globally",
    help: "Master platform switch for AI Copilot, Resume Parsing, Document OCR, and Smart Insights.",
    type: "boolean",
    default: true,
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "ai.api_key": {
    key: "ai.api_key",
    group: "ai",
    label: "Platform Master AI API Key",
    help: "Default platform LLM API key used when tenants do not provide their own key (AES-256-GCM encrypted).",
    type: "secret",
    isSecret: true,
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
  },
  "ai.allow_tenant_byok": {
    key: "ai.allow_tenant_byok",
    group: "ai",
    label: "Allow Tenant Bring-Your-Own-Key (BYOK)",
    help: "Permit tenant admins to configure their own OpenAI/Gemini/Claude keys in Workspace Settings.",
    type: "boolean",
    default: true,
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── Domains, Provisioning & Social/App Links ────────────────────
  "domains.base_domain": {
    key: "domains.base_domain",
    group: "domains",
    label: "Platform Base Domain",
    help: "Root domain used for tenant subdomains (e.g. masterhrms.com -> tenant.masterhrms.com).",
    type: "string",
    default: "masterhrms.com",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "domains.cname_target": {
    key: "domains.cname_target",
    group: "domains",
    label: "Custom Domain CNAME Target",
    help: "Authoritative DNS CNAME target tenants must point their custom domains to.",
    type: "string",
    default: "cname.masterhrms.com",
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "domains.auto_approve_custom_domains": {
    key: "domains.auto_approve_custom_domains",
    group: "domains",
    label: "Auto-Approve Verified Custom Domains",
    help: "Automatically activate custom domains once DNS CNAME & TXT verification passes without manual approval.",
    type: "boolean",
    default: false,
    scopes: ["PLATFORM"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "seo.social_linkedin": {
    key: "seo.social_linkedin",
    group: "seo",
    label: "LinkedIn Page URL",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "NEXT_REQUEST",
  },
  "seo.social_x": {
    key: "seo.social_x",
    group: "seo",
    label: "X (Twitter) Profile URL",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "NEXT_REQUEST",
  },
  "seo.social_instagram": {
    key: "seo.social_instagram",
    group: "seo",
    label: "Instagram Profile URL",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "NEXT_REQUEST",
  },
  "seo.social_facebook": {
    key: "seo.social_facebook",
    group: "seo",
    label: "Facebook Page URL",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "NEXT_REQUEST",
  },
  "seo.social_youtube": {
    key: "seo.social_youtube",
    group: "seo",
    label: "YouTube Channel URL",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "NEXT_REQUEST",
  },
  "seo.appstore_url": {
    key: "seo.appstore_url",
    group: "seo",
    label: "Apple App Store URL",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "NEXT_REQUEST",
  },
  "seo.playstore_url": {
    key: "seo.playstore_url",
    group: "seo",
    label: "Google Play Store URL",
    type: "string",
    default: "",
    scopes: ["PLATFORM"],
    applyStrategy: "NEXT_REQUEST",
  },

  // ─── Automated Backup & Audit Log Retention ──────────────────────
  "system.backup_schedule": {
    key: "system.backup_schedule",
    group: "system",
    label: "Automated Backup Cadence",
    help: "Schedule for automated database snapshots ('daily', 'weekly', 'manual').",
    type: "string",
    default: "daily",
    scopes: ["PLATFORM"],
    validation: (val) => {
      if (!["daily", "weekly", "manual"].includes(String(val))) {
        return { valid: false, error: "Backup schedule must be 'daily', 'weekly', or 'manual'" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "system.backup_retention_days": {
    key: "system.backup_retention_days",
    group: "system",
    label: "Backup Snapshot Retention (Days)",
    help: "Number of days to retain automated database backup snapshots before rotation.",
    type: "number",
    default: 30,
    scopes: ["PLATFORM"],
    validation: (val) => {
      const n = Number(val);
      if (isNaN(n) || n < 1 || n > 3650) return { valid: false, error: "Backup retention must be between 1 and 3650 days" };
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "system.audit_retention_days": {
    key: "system.audit_retention_days",
    group: "system",
    label: "Audit Log Retention (Days)",
    help: "Days to retain immutable Super Admin & compliance audit trails (minimum 30 days).",
    type: "number",
    default: 365,
    scopes: ["PLATFORM"],
    validation: (val) => {
      const n = Number(val);
      if (isNaN(n) || n < 30 || n > 3650) return { valid: false, error: "Audit retention must be between 30 and 3650 days" };
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  // ─── Hybrid Mail Architecture (default mail + optional provider addons) ───
  "mail.tenant_settings": {
    key: "mail.tenant_settings",
    group: "mail",
    label: "Tenant Mail Settings",
    help: "Tenant default sender, approved business display name, Reply-To, signature and daily quota for the default mail service.",
    type: "json",
    default: null,
    scopes: ["TENANT"],
    validation: (val) => {
      if (val === null || val === undefined) return { valid: true };
      if (typeof val !== "object" || Array.isArray(val)) return { valid: false, error: "Tenant mail settings must be an object" };
      if (val.replyTo !== undefined && val.replyTo !== null && val.replyTo !== "") {
        if (typeof val.replyTo !== "string" || !/^[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[^\s@<>()[\],;:"]+$/.test(val.replyTo.trim())) {
          return { valid: false, error: "Reply-To must be a valid email address" };
        }
      }
      if (val.dailyQuota !== undefined && val.dailyQuota !== null) {
        const n = Number(val.dailyQuota);
        if (!Number.isFinite(n) || n < 1 || n > 100000) return { valid: false, error: "dailyQuota must be between 1 and 100000" };
      }
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "mail.module_routing": {
    key: "mail.module_routing",
    group: "mail",
    label: "Module Mail Sender Routing",
    help: "Per-module tenant default sender mapping (finance, crm, recruitment, hr, projects, helpdesk, procurement, ...).",
    type: "json",
    default: null,
    scopes: ["TENANT"],
    validation: (val) => {
      if (val === null || val === undefined) return { valid: true };
      if (typeof val !== "object" || Array.isArray(val)) return { valid: false, error: "Module routing must be an object mapping module keys to sender references" };
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "mail.shared_mailboxes": {
    key: "mail.shared_mailboxes",
    group: "mail",
    label: "Shared Mailboxes",
    help: "Tenant shared mailbox definitions backed by connected accounts with explicit user/role authorization.",
    type: "json",
    default: null,
    scopes: ["TENANT"],
    validation: (val) => {
      if (val === null || val === undefined) return { valid: true };
      if (!Array.isArray(val)) return { valid: false, error: "Shared mailboxes must be an array" };
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "mail.user_preferences": {
    key: "mail.user_preferences",
    group: "mail",
    label: "User Mail Preferences",
    help: "User preferred default sender and per-module sender overrides.",
    type: "json",
    default: null,
    scopes: ["USER"],
    validation: (val) => {
      if (val === null || val === undefined) return { valid: true };
      if (typeof val !== "object" || Array.isArray(val)) return { valid: false, error: "User mail preferences must be an object" };
      return { valid: true };
    },
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── POS Terminal & Receipt Settings (`pos`) ────────────────────
  "pos.require_open_shift": {
    key: "pos.require_open_shift",
    group: "pos",
    label: "Require an Open Register Shift",
    help: "Block POS sales until the cashier opens a register shift with an opening float.",
    type: "boolean",
    default: false,
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "pos.allow_offline_cash": {
    key: "pos.allow_offline_cash",
    group: "pos",
    label: "Allow Offline Cash Sales",
    help: "Queue cash checkouts locally when internet drops and replay idempotently on reconnect.",
    type: "boolean",
    default: true,
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "pos.auto_lock_minutes": {
    key: "pos.auto_lock_minutes",
    group: "pos",
    label: "Auto-Lock Till After (Minutes)",
    help: "Automatically lock the POS till after inactivity (0 disables auto-lock).",
    type: "number",
    default: 15,
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "pos.receipt_paper_size": {
    key: "pos.receipt_paper_size",
    group: "pos",
    label: "Receipt Paper Size",
    help: "Default thermal or standard print format (80mm, 58mm, A4).",
    type: "string",
    default: "80mm",
    scopes: ["TENANT", "USER"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "pos.receipt_copies": {
    key: "pos.receipt_copies",
    group: "pos",
    label: "Receipt Print Copies",
    help: "Number of receipt copies printed per completed sale.",
    type: "number",
    default: 1,
    scopes: ["TENANT", "USER"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "pos.auto_print_receipt": {
    key: "pos.auto_print_receipt",
    group: "pos",
    label: "Print Receipt Automatically",
    help: "Automatically open print dialog after completing a POS sale.",
    type: "boolean",
    default: false,
    scopes: ["TENANT", "USER"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "pos.item_add_sound": {
    key: "pos.item_add_sound",
    group: "pos",
    label: "Sound When Item Is Added",
    help: "Play a crisp scanner beep whenever an item is scanned or added to the POS cart.",
    type: "boolean",
    default: true,
    scopes: ["TENANT", "USER"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "pos.receipt_header_terms": {
    key: "pos.receipt_header_terms",
    group: "pos",
    label: "Receipt Header Notice",
    help: "Custom header text printed on POS receipts and retail invoices.",
    type: "string",
    default: "",
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "pos.receipt_footer_terms": {
    key: "pos.receipt_footer_terms",
    group: "pos",
    label: "Receipt Footer Terms",
    help: "Return policy or thank-you message printed at the bottom of receipts.",
    type: "string",
    default: "Thank you for shopping with us! Goods sold can be exchanged within 7 days with original receipt.",
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── Manager POS Approval Thresholds (`pos_approvals`) ──────────
  "pos_approvals.manual_discount_threshold_pct": {
    key: "pos_approvals.manual_discount_threshold_pct",
    group: "pos_approvals",
    label: "Require Manager Override for Discount Above (%)",
    help: "Any manual till discount exceeding this percentage requires a Store Manager or Admin override PIN.",
    type: "number",
    default: 15,
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "pos_approvals.refund_threshold_amount": {
    key: "pos_approvals.refund_threshold_amount",
    group: "pos_approvals",
    label: "Require Manager Override for Refund Above",
    help: "Refunds exceeding this amount require Store Manager or Admin approval.",
    type: "number",
    default: 2000,
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "pos_approvals.shift_variance_threshold_amount": {
    key: "pos_approvals.shift_variance_threshold_amount",
    group: "pos_approvals",
    label: "Require Manager Override for Shift Cash Variance Above",
    help: "When closing a shift, cash drawer discrepancy beyond this amount requires Manager override.",
    type: "number",
    default: 250,
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── Stock & Expiry Rules (`inventory_rules`) ───────────────────
  "inventory_rules.default_low_stock_threshold": {
    key: "inventory_rules.default_low_stock_threshold",
    group: "inventory_rules",
    label: "Default Low-Stock Alert Level",
    help: "Default reorder threshold applied to newly created products.",
    type: "number",
    default: 10,
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "inventory_rules.expiring_soon_window_days": {
    key: "inventory_rules.expiring_soon_window_days",
    group: "inventory_rules",
    label: "Expiring-Soon Window (Days)",
    help: "Number of days before batch expiry to flag items as Expiring Soon.",
    type: "number",
    default: 30,
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "inventory_rules.fefo_batch_deduction": {
    key: "inventory_rules.fefo_batch_deduction",
    group: "inventory_rules",
    label: "Automatic FEFO Batch Deduction",
    help: "Automatically deduct from the earliest-expiring live batch during POS sales.",
    type: "boolean",
    default: true,
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── Document Prefixes (`prefixes`) ─────────────────────────────
  "prefixes.sku_prefix": {
    key: "prefixes.sku_prefix",
    group: "prefixes",
    label: "Product SKU Prefix",
    type: "string",
    default: "SKU-",
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "prefixes.po_prefix": {
    key: "prefixes.po_prefix",
    group: "prefixes",
    label: "Purchase Order Prefix",
    type: "string",
    default: "PO-",
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "prefixes.purchase_return_prefix": {
    key: "prefixes.purchase_return_prefix",
    group: "prefixes",
    label: "Purchase Return Prefix",
    type: "string",
    default: "PR-",
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "prefixes.pos_receipt_prefix": {
    key: "prefixes.pos_receipt_prefix",
    group: "prefixes",
    label: "POS Receipt Prefix",
    type: "string",
    default: "REC-",
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "prefixes.quotation_prefix": {
    key: "prefixes.quotation_prefix",
    group: "prefixes",
    label: "Quotation Prefix",
    type: "string",
    default: "QT-",
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },

  // ─── Retail Multi-Store & Modules (`retail_modules`) ────────────
  "retail_modules.store_mode": {
    key: "retail_modules.store_mode",
    group: "retail_modules",
    label: "Store Mode",
    help: "Operate in 'single' store mode or 'multi' store mode.",
    type: "string",
    default: "multi",
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
  "retail_modules.disabled_features": {
    key: "retail_modules.disabled_features",
    group: "retail_modules",
    label: "Disabled Optional Retail Sub-Features",
    help: "Array of optional retail sub-feature keys disabled by tenant admin.",
    type: "json",
    default: [],
    scopes: ["TENANT"],
    applyStrategy: "INSTANT",
    realtimeTopic: "settings.updated",
  },
};

export function getSettingDefinition(key: string): SettingDefinition | undefined {
  return SETTINGS_REGISTRY[key];
}

export function getGroupDefinitions(group: string): SettingDefinition[] {
  return Object.values(SETTINGS_REGISTRY).filter((def) => def.group === group);
}

export function validateSettingValue(key: string, value: any, scope?: SettingScopeType): { valid: boolean; error?: string } {
  const def = getSettingDefinition(key);
  if (!def) {
    return { valid: false, error: `Unrecognized setting key: ${key}` };
  }
  // Scope access check
  if (scope && !def.scopes.includes(scope)) {
    return { valid: false, error: `Setting '${key}' cannot be configured in '${scope}' scope` };
  }
  // In TENANT or USER scope, setting value to null or empty string resets the override to fallback
  if ((scope === "TENANT" || scope === "USER") && (value === null || value === undefined || value === "")) {
    return { valid: true };
  }
  // If the setting default is null and value is null, it's valid
  if (value === null && def.default === null) {
    return { valid: true };
  }
  if (def.validation) {
    return def.validation(value);
  }
  return { valid: true };
}
