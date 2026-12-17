'use client';

import React from "react";

export type ProductivityProviderId =
  // Cloud Productivity (5)
  | "google-slides"
  | "google-sheets"
  | "onenote"
  | "google-form"
  | "google-docs"
  // Meetings & Calendars (6)
  | "google-meet"
  | "google-calendar"
  | "outlook-calendar"
  | "microsoft-teams"
  | "zoho-meeting"
  | "zoom-meeting"
  // Accounting & Finance (3)
  | "sage"
  | "xero"
  | "quickbooks"
  // Commerce, CRM & PM (4)
  | "woocommerce"
  | "shopify"
  | "jira"
  | "salesforce";

export type IntegrationGroupId = "productivity" | "meetings" | "accounting" | "commerce_crm";
export type ConnectionMethodTab = "platform" | "manual";

export interface XeroAccountOption {
  accountId: string;
  code: string;
  name: string;
  type: string;
}

export interface ProductivityProviderState {
  provider: ProductivityProviderId;
  name: string;
  group: IntegrationGroupId;
  vendor: string;
  authMechanism:
    | "oauth"
    | "oauth_pkce"
    | "service_account_or_oauth"
    | "s2s_oauth"
    | "api_key"
    | "shopify_dual"
    | "api_token";
  platformVendorKey?: "google" | "onenote" | "zoom" | "zoho" | null;
  callbackPath?: string | null;
  enabled: boolean;
  connectionMode?: ConnectionMethodTab;
  platformAvailable?: boolean;
  clientId: string;
  hasClientSecret: boolean;
  clientSecretMasked: string;
  email?: string;
  calendarId?: string;
  hasServiceAccountJson?: boolean;
  serviceAccountEmail?: string | null;
  serviceAccountProjectId?: string | null;
  azureTenantId?: string;
  zohoRegion?: string;
  accountId?: string;
  environmentMode?: "sandbox" | "live";
  defaultSalesAccount?: string;
  defaultPurchaseAccount?: string;
  xeroTenantId?: string | null;
  xeroTenantName?: string | null;
  xeroAccounts?: XeroAccountOption[];
  realmId?: string | null;
  storeUrl?: string;
  consumerKey?: string;
  hasConsumerSecret?: boolean;
  consumerSecretMasked?: string;
  shopifyAuthMode?: "client_credentials" | "access_token";
  hasAccessToken?: boolean;
  accessTokenMasked?: string;
  jiraUrl?: string;
  jiraEmail?: string;
  hasApiToken?: boolean;
  apiTokenMasked?: string;
  salesforceLoginUrl?: string;
  instanceUrl?: string | null;
  canAuthenticate: boolean;
  canAuthenticateManual?: boolean;
  authenticated: boolean;
  connectedAccountEmail?: string | null;
  connectedAccountName?: string | null;
  authenticatedAt?: string | null;
  tokenExpiresAt?: string | null;
  lastError?: string | null;
  updatedAt?: string | null;
}

export interface InstructionStep {
  prefix?: string;
  linkText?: string;
  linkUrl?: string;
  code?: string;
  text: string;
}

export interface ProductivityProviderSpec {
  id: ProductivityProviderId;
  requiredAddonSlugs: string[];
  group: IntegrationGroupId;
  groupLabel: string;
  hubCategory: "Communication" | "Productivity" | "Accounting" | "Payment" | "Developer" | "Biometric";
  hubBadge: string;
  apiVersion: string;
  title: string;
  shortName: string;
  subtitle: string;
  enableTitle: string;
  enableDescription: string;
  redirectNote?: string;
  callbackPath?: string;
  supportsPlatformOneClick?: boolean;
  platformVendorLabel?: "Google" | "Microsoft Azure" | "Zoom" | "Zoho";
  vendor: string;
  authMechanism:
    | "oauth"
    | "oauth_pkce"
    | "service_account_or_oauth"
    | "s2s_oauth"
    | "api_key"
    | "shopify_dual"
    | "api_token";
  hasEmailField?: boolean;
  clientIdLabel?: string;
  clientSecretLabel?: string;
  consoleUrl: string;
  consoleLabel: string;
  authButtonLabel: string;
  oneClickButtonLabel?: string;
  iconBg: string;
  instructionsHeading?: string;
  modernizationNote?: string;
  instructions: InstructionStep[];
}

export const INTEGRATION_GROUP_META: Array<{ id: IntegrationGroupId; label: string; icon: string }> = [
  { id: "productivity", label: "Cloud Productivity", icon: "ph-files" },
  { id: "meetings", label: "Meetings & Calendars", icon: "ph-video-camera" },
  { id: "accounting", label: "Accounting & Finance", icon: "ph-calculator" },
  { id: "commerce_crm", label: "Commerce, CRM & PM", icon: "ph-storefront" },
];

export const PRODUCTIVITY_PROVIDER_SPECS: ProductivityProviderSpec[] = [
  // ─── 1. CLOUD PRODUCTIVITY (5) ─────────────────────────────────────────────
  {
    id: "google-slides",
    requiredAddonSlugs: ["google-slides"],
    group: "productivity",
    groupLabel: "Cloud Productivity",
    hubCategory: "Productivity",
    hubBadge: "Google Slides",
    apiVersion: "Slides API v1",
    title: "Google Slides Settings",
    shortName: "Google Slides",
    subtitle: "Configure Google Slides integration and OAuth settings",
    enableTitle: "Enable Google Slides Integration",
    enableDescription: "Allow data to be synced with Google Slides",
    redirectNote: 'While creating OAuth credentials add this URL in "Authorised redirect URIs" Section',
    callbackPath: "/google-slides/oauth/callback",
    supportsPlatformOneClick: true,
    platformVendorLabel: "Google",
    vendor: "google",
    authMechanism: "oauth",
    consoleUrl: "https://console.cloud.google.com/apis/credentials",
    consoleLabel: "Google Cloud Console",
    authButtonLabel: "Authenticate with Google",
    oneClickButtonLabel: "Connect Google Slides with One Click",
    iconBg: "bg-amber-500/10 border-amber-500/25",
    instructions: [
      { prefix: "Go to ", linkText: "Google Cloud Console", linkUrl: "https://console.cloud.google.com/apis/credentials", text: " and create OAuth 2.0 credentials" },
      { text: "Enable Google Slides API in your project" },
      { text: "Add the redirect URI shown above to authorized redirect URIs" },
      { text: "Copy Client ID and Client Secret to the fields above" },
      { text: "Save settings and authenticate with Google" },
    ],
  },
  {
    id: "google-sheets",
    requiredAddonSlugs: ["google-sheets", "spreadsheet"],
    group: "productivity",
    groupLabel: "Cloud Productivity",
    hubCategory: "Productivity",
    hubBadge: "Google Sheets",
    apiVersion: "Sheets API v4",
    title: "Google Sheets Settings",
    shortName: "Google Sheets",
    subtitle: "Configure Google Sheets integration and OAuth settings",
    enableTitle: "Enable Google Sheets Integration",
    enableDescription: "Allow data to be synced with Google Sheets",
    redirectNote: 'While creating OAuth credentials add this URL in "Authorised redirect URIs" Section',
    callbackPath: "/google-sheets/oauth/callback",
    supportsPlatformOneClick: true,
    platformVendorLabel: "Google",
    vendor: "google",
    authMechanism: "oauth",
    consoleUrl: "https://console.cloud.google.com/apis/credentials",
    consoleLabel: "Google Cloud Console",
    authButtonLabel: "Authenticate with Google",
    oneClickButtonLabel: "Connect Google Sheets with One Click",
    iconBg: "bg-emerald-500/10 border-emerald-500/25",
    instructions: [
      { prefix: "Go to ", linkText: "Google Cloud Console", linkUrl: "https://console.cloud.google.com/apis/credentials", text: " and create OAuth 2.0 credentials" },
      { text: "Enable Google Sheets API in your project" },
      { text: "Add the redirect URI shown above to authorized redirect URIs" },
      { text: "Copy Client ID and Client Secret to the fields above" },
      { text: "Save settings and authenticate with Google" },
    ],
  },
  {
    id: "onenote",
    requiredAddonSlugs: ["onenote"],
    group: "productivity",
    groupLabel: "Cloud Productivity",
    hubCategory: "Productivity",
    hubBadge: "Microsoft 365",
    apiVersion: "Graph API v1.0",
    title: "OneNote Settings",
    shortName: "OneNote",
    subtitle: "Configure OneNote integration settings",
    enableTitle: "Enable OneNote Integration",
    enableDescription: "Allow notes to be stored in OneNote",
    redirectNote: 'While creating app registration add this URL in "Redirect URIs" Section',
    callbackPath: "/auth/onenote/callback",
    supportsPlatformOneClick: true,
    platformVendorLabel: "Microsoft Azure",
    vendor: "microsoft",
    authMechanism: "oauth",
    hasEmailField: true,
    consoleUrl: "https://portal.azure.com/",
    consoleLabel: "Azure Portal",
    authButtonLabel: "Authenticate with OneNote",
    oneClickButtonLabel: "Connect OneNote with One Click",
    iconBg: "bg-purple-500/10 border-purple-500/25",
    instructions: [
      { prefix: "Go to ", linkText: "Azure Portal", linkUrl: "https://portal.azure.com/", text: " and create app registration" },
      { text: "Navigate to Azure Active Directory → App registrations" },
      { text: "Add the redirect URI shown above to your app" },
      { text: "Copy Application (client) ID and Client Secret" },
      { text: "Save settings and authenticate with OneNote" },
    ],
  },
  {
    id: "google-form",
    requiredAddonSlugs: ["google-forms", "google-form"],
    group: "productivity",
    groupLabel: "Cloud Productivity",
    hubCategory: "Productivity",
    hubBadge: "Google Forms",
    apiVersion: "Forms API v1",
    title: "Google Form Settings",
    shortName: "Google Form",
    subtitle: "Configure Google Form integration and OAuth settings",
    enableTitle: "Enable Google Form Integration",
    enableDescription: "Allow data to be synced with Google Forms",
    redirectNote: 'While creating OAuth credentials add this URL in "Authorised redirect URIs" Section',
    callbackPath: "/google-form/oauth/callback",
    supportsPlatformOneClick: true,
    platformVendorLabel: "Google",
    vendor: "google",
    authMechanism: "oauth",
    consoleUrl: "https://console.cloud.google.com/apis/credentials",
    consoleLabel: "Google Cloud Console",
    authButtonLabel: "Authenticate with Google",
    oneClickButtonLabel: "Connect Google Form with One Click",
    iconBg: "bg-violet-500/10 border-violet-500/25",
    instructions: [
      { prefix: "Go to ", linkText: "Google Cloud Console", linkUrl: "https://console.cloud.google.com/apis/credentials", text: " and create OAuth 2.0 credentials" },
      { text: "Enable Google Forms API in your project" },
      { text: "Add the redirect URI shown above to authorized redirect URIs" },
      { text: "Copy Client ID and Client Secret to the fields above" },
      { text: "Save settings and authenticate with Google" },
    ],
  },
  {
    id: "google-docs",
    requiredAddonSlugs: ["google-docs", "documents"],
    group: "productivity",
    groupLabel: "Cloud Productivity",
    hubCategory: "Productivity",
    hubBadge: "Google Docs",
    apiVersion: "Docs API v1",
    title: "Google Docs Settings",
    shortName: "Google Docs",
    subtitle: "Configure Google Docs integration and OAuth settings",
    enableTitle: "Enable Google Docs Integration",
    enableDescription: "Allow data to be synced with Google Docs",
    redirectNote: 'While creating OAuth credentials add this URL in "Authorised redirect URIs" Section',
    callbackPath: "/google-docs/oauth/callback",
    supportsPlatformOneClick: true,
    platformVendorLabel: "Google",
    vendor: "google",
    authMechanism: "oauth",
    consoleUrl: "https://console.cloud.google.com/apis/credentials",
    consoleLabel: "Google Cloud Console",
    authButtonLabel: "Authenticate with Google",
    oneClickButtonLabel: "Connect Google Docs with One Click",
    iconBg: "bg-sky-500/10 border-sky-500/25",
    instructions: [
      { prefix: "Go to ", linkText: "Google Cloud Console", linkUrl: "https://console.cloud.google.com/apis/credentials", text: " and create OAuth 2.0 credentials" },
      { text: "Enable Google Docs API in your project" },
      { text: "Add the redirect URI shown above to authorized redirect URIs" },
      { text: "Copy Client ID and Client Secret to the fields above" },
      { text: "Save settings and authenticate with Google" },
    ],
  },

  // ─── 2. MEETINGS & CALENDARS (5) ───────────────────────────────────────────
  {
    id: "google-meet",
    requiredAddonSlugs: ["google-meet"],
    group: "meetings",
    groupLabel: "Meetings & Calendars",
    hubCategory: "Communication",
    hubBadge: "Google Meet",
    apiVersion: "Calendar + Meet API",
    title: "Google Meet Settings",
    shortName: "Google Meet",
    subtitle: "Configure Google Meet integration and OAuth settings",
    enableTitle: "Enable Google Meet Integration",
    enableDescription: "Allow meetings to be created via Google Meet",
    redirectNote: 'While creating OAuth credentials add this URL in "Authorised redirect URIs" Section',
    callbackPath: "/google-meet/oauth/callback",
    supportsPlatformOneClick: true,
    platformVendorLabel: "Google",
    vendor: "google",
    authMechanism: "oauth",
    consoleUrl: "https://console.cloud.google.com/apis/credentials",
    consoleLabel: "Google Cloud Console",
    authButtonLabel: "Authenticate with Google",
    oneClickButtonLabel: "Connect Google Meet with One Click",
    iconBg: "bg-teal-500/10 border-teal-500/25",
    instructions: [
      { prefix: "Go to ", linkText: "Google Cloud Console", linkUrl: "https://console.cloud.google.com/apis/credentials", text: " and create OAuth 2.0 credentials" },
      { text: "Enable Google Calendar API in your project" },
      { text: "Add the redirect URI shown above to authorized redirect URIs" },
      { text: "Copy Client ID and Client Secret to the fields above (optional Calendar ID defaults to primary)" },
      { text: "Save settings and authenticate with Google" },
    ],
  },
  {
    id: "google-calendar",
    requiredAddonSlugs: ["google-calendar"],
    group: "meetings",
    groupLabel: "Meetings & Calendars",
    hubCategory: "Productivity",
    hubBadge: "Google Calendar",
    apiVersion: "Calendar API v3",
    title: "Google Calendar Settings",
    shortName: "Google Calendar",
    subtitle: "Configure Google Calendar integration settings",
    enableTitle: "Enable Google Calendar Integration",
    enableDescription: "Allow events to be synced with Google Calendar",
    redirectNote: 'While creating OAuth credentials add this URL in "Authorised redirect URIs" Section',
    callbackPath: "/google-calendar/oauth/callback",
    supportsPlatformOneClick: true,
    platformVendorLabel: "Google",
    vendor: "google",
    authMechanism: "service_account_or_oauth",
    consoleUrl: "https://console.cloud.google.com/",
    consoleLabel: "Google Cloud Console",
    authButtonLabel: "Verify Service Account",
    oneClickButtonLabel: "Connect Google Calendar with One Click",
    iconBg: "bg-blue-500/10 border-blue-500/25",
    instructionsHeading: "How to get Google Calendar JSON File",
    modernizationNote:
      "Supports both Service Account JSON key file (share your Google Calendar with the service account email) and modern OAuth 2.0 One-Click Connect (recommended if your Google Workspace blocks JSON key downloads).",
    instructions: [
      { prefix: "Go to ", linkText: "Google Cloud Console", linkUrl: "https://console.cloud.google.com/", text: "" },
      { text: "Create a new project or select an existing one" },
      { text: "Enable Google Calendar API in APIs & Services" },
      { text: "Go to Credentials → Create Credentials → Service Account" },
      { text: "Create service account and download JSON key file (then share your calendar with its client_email)" },
      { text: "Upload the JSON file above or paste its content and click Save Changes" },
    ],
  },
  {
    id: "outlook-calendar",
    requiredAddonSlugs: ["outlook-calendar"],
    group: "meetings",
    groupLabel: "Meetings & Calendars",
    hubCategory: "Productivity",
    hubBadge: "Outlook Calendar",
    apiVersion: "Graph API v1.0",
    title: "Outlook Calendar Settings",
    shortName: "Outlook Calendar",
    subtitle: "Configure Microsoft Outlook Calendar integration settings",
    enableTitle: "Enable Outlook Calendar Integration",
    enableDescription: "Allow events to be synced with Microsoft Outlook Calendar",
    redirectNote: 'While creating Azure App Registration add this URL in "Authorised redirect URIs" Section',
    callbackPath: "/outlook-calendar/callback",
    supportsPlatformOneClick: true,
    platformVendorLabel: "Microsoft Azure",
    vendor: "microsoft",
    authMechanism: "oauth",
    consoleUrl: "https://portal.azure.com/#blade/Microsoft_AAD_RegisteredApps/ApplicationsListBlade",
    consoleLabel: "Azure Portal",
    authButtonLabel: "Connect with Microsoft",
    oneClickButtonLabel: "Connect Outlook Calendar with One Click",
    iconBg: "bg-sky-600/10 border-sky-600/25",
    instructions: [
      { prefix: "Go to ", linkText: "Azure Portal", linkUrl: "https://portal.azure.com/#blade/Microsoft_AAD_RegisteredApps/ApplicationsListBlade", text: " and create app registration" },
      { text: "Add the redirect URI shown above to authorized redirect URIs" },
      { text: "Generate a client secret in Certificates & secrets" },
      { text: "Add Microsoft Graph delegated permissions: ", code: "Calendars.ReadWrite, User.Read, offline_access" },
      { text: "Copy Client ID and Secret to the fields above" },
      { text: "Save settings and connect with Microsoft" },
    ],
  },
  {
    id: "microsoft-teams",
    requiredAddonSlugs: ["microsoft-teams", "teams", "outlook-calendar"],
    group: "meetings",
    groupLabel: "Meetings & Calendars",
    hubCategory: "Communication",
    hubBadge: "Microsoft Teams",
    apiVersion: "Graph API v1.0",
    title: "Microsoft Teams Settings",
    shortName: "Microsoft Teams",
    subtitle: "Configure Microsoft Teams online meeting scheduling via Microsoft Entra ID & Graph API",
    enableTitle: "Enable Microsoft Teams Integration",
    enableDescription: "Allow live Microsoft Teams meetings to be created and attached to HRMS schedules",
    redirectNote: 'While creating Azure App Registration add this URL in "Authorised redirect URIs" Section',
    callbackPath: "/api/integrations/productivity/microsoft-teams/oauth/callback",
    supportsPlatformOneClick: true,
    platformVendorLabel: "Microsoft Azure",
    vendor: "microsoft",
    authMechanism: "oauth",
    consoleUrl: "https://portal.azure.com/#blade/Microsoft_AAD_RegisteredApps/ApplicationsListBlade",
    consoleLabel: "Azure Portal",
    authButtonLabel: "Connect Microsoft Teams",
    oneClickButtonLabel: "Connect Microsoft Teams with One Click",
    iconBg: "bg-indigo-600/10 border-indigo-600/25",
    modernizationNote:
      "Supports both One-Click Platform Microsoft 365 OAuth and custom Azure Entra ID App Registrations for online meeting creation.",
    instructions: [
      { prefix: "Go to ", linkText: "Azure Portal", linkUrl: "https://portal.azure.com/#blade/Microsoft_AAD_RegisteredApps/ApplicationsListBlade", text: " and open or create an App Registration" },
      { text: "Add the redirect URI shown above to Web Redirect URIs" },
      { text: "Generate a client secret in Certificates & secrets" },
      { text: "Add Microsoft Graph delegated permissions: ", code: "OnlineMeetings.ReadWrite, Calendars.ReadWrite, User.Read, offline_access" },
      { text: "Copy Application (Client) ID and Client Secret Value above" },
      { text: "Save settings and connect Microsoft Teams" },
    ],
  },
  {
    id: "zoho-meeting",
    requiredAddonSlugs: ["zoho", "zoho-meeting"],
    group: "meetings",
    groupLabel: "Meetings & Calendars",
    hubCategory: "Communication",
    hubBadge: "Zoho Meeting",
    apiVersion: "Zoho OAuth v2",
    title: "Zoho Meeting Settings",
    shortName: "Zoho Meeting",
    subtitle: "Configure Zoho Meeting OAuth 2.0 & live Zoho meeting scheduling",
    enableTitle: "Enable Zoho Meeting Integration",
    enableDescription: "Allow live meetings to be scheduled and created via Zoho Meeting",
    redirectNote: 'Add this URL to Zoho API Console "Authorized Redirect URIs"',
    callbackPath: "/api/integrations/productivity/zoho-meeting/oauth/callback",
    supportsPlatformOneClick: true,
    platformVendorLabel: "Zoho",
    vendor: "zoho",
    authMechanism: "oauth",
    consoleUrl: "https://api-console.zoho.com/",
    consoleLabel: "Zoho API Console",
    authButtonLabel: "Authenticate with Zoho",
    oneClickButtonLabel: "Connect Zoho Meeting with One Click",
    iconBg: "bg-indigo-500/10 border-indigo-500/25",
    modernizationNote:
      "Supports One-Click Platform Zoho OAuth and multi-data-center custom Zoho Apps (.com US, .in India, .eu Europe, .com.au AU, .jp JP).",
    instructions: [
      { prefix: "Go to ", linkText: "Zoho API Console", linkUrl: "https://api-console.zoho.com/", text: " and create Server-based OAuth credentials" },
      { text: "Grant required Zoho Meeting scopes: ", code: "ZohoMeeting.meeting.ALL, ZohoMeeting.manageOrg.READ" },
      { text: "Add the redirect URI shown above to authorized redirect URIs" },
      { text: "Select your Zoho Data Center region and copy Client ID and Client Secret above" },
      { text: "Save settings and authenticate with Zoho" },
    ],
  },
  {
    id: "zoom-meeting",
    requiredAddonSlugs: ["zoom", "zoom-meeting"],
    group: "meetings",
    groupLabel: "Meetings & Calendars",
    hubCategory: "Communication",
    hubBadge: "Zoom Video",
    apiVersion: "Zoom OAuth 2.0",
    title: "Zoom Meeting Settings",
    shortName: "Zoom Meeting",
    subtitle: "Configure Zoom Meeting OAuth 2.0 & real-time Zoom meeting scheduling",
    enableTitle: "Enable Zoom Integration",
    enableDescription: "Allow live meetings to be scheduled and created directly via Zoom API",
    redirectNote: 'Add this URL to Zoom App Marketplace → OAuth Allow List & Redirect URL for OAuth',
    callbackPath: "/api/integrations/productivity/zoom-meeting/oauth/callback",
    supportsPlatformOneClick: true,
    platformVendorLabel: "Zoom",
    vendor: "zoom",
    authMechanism: "oauth",
    consoleUrl: "https://marketplace.zoom.us/develop/create",
    consoleLabel: "Zoom Marketplace",
    authButtonLabel: "Connect with Zoom",
    oneClickButtonLabel: "Connect Zoom Meeting with One Click",
    iconBg: "bg-blue-500/10 border-blue-500/25",
    modernizationNote:
      "Supports both One-Click Platform Zoom OAuth and custom Zoom Marketplace General OAuth 2.0 Apps (or optional S2S Account ID). Add the Redirect URL above in Zoom App Marketplace.",
    instructions: [
      { prefix: "Go to ", linkText: "Zoom Marketplace", linkUrl: "https://marketplace.zoom.us/develop/create", text: " and create a General App (OAuth 2.0)" },
      { text: "Add the OAuth Redirect URL shown above to Redirect URL for OAuth & OAuth Allow List" },
      { text: "Copy Client ID and Client Secret, and select Zoom Granular Scopes: ", code: "meeting:write:meeting, meeting:read:meeting, meeting:update:meeting, meeting:delete:meeting, user:read:user" },
      { text: "Save settings and click Connect with Zoom (or enter optional Account ID for Server-to-Server OAuth)" },
    ],
  },

  // ─── 3. ACCOUNTING & FINANCE (3) ───────────────────────────────────────────
  {
    id: "sage",
    requiredAddonSlugs: ["sage"],
    group: "accounting",
    groupLabel: "Accounting & Finance",
    hubCategory: "Accounting",
    hubBadge: "Sage Cloud",
    apiVersion: "Sage API v3.1",
    title: "Sage Settings",
    shortName: "Sage",
    subtitle: "Configure Sage integration for accounting and financial data synchronization",
    enableTitle: "Enable Sage",
    enableDescription: "Enable or disable Sage integration",
    redirectNote: "Add this callback URL in your Sage application configuration",
    callbackPath: "/sage/auth/callback",
    vendor: "sage",
    authMechanism: "oauth",
    consoleUrl: "https://developer.sage.com/",
    consoleLabel: "Sage Developer Portal",
    authButtonLabel: "Connect Sage Account",
    iconBg: "bg-emerald-600/10 border-emerald-600/25",
    instructionsHeading: "How to get Sage API credentials",
    instructions: [
      { prefix: "Go to ", linkText: "Sage Developer Portal", linkUrl: "https://developer.sage.com/", text: "" },
      { text: "Sign in to your Sage developer account or create a new one" },
      { text: "Create a new application in the developer dashboard" },
      { text: "Copy the Client ID and Client Secret from your application" },
      { text: "Add the callback URL above to your application's redirect URIs" },
      { text: "Save settings and click Connect Sage Account (requests full_access scope)" },
    ],
  },
  {
    id: "xero",
    requiredAddonSlugs: ["xero"],
    group: "accounting",
    groupLabel: "Accounting & Finance",
    hubCategory: "Accounting",
    hubBadge: "Xero Accounting",
    apiVersion: "Xero OAuth 2.0",
    title: "Xero Settings",
    shortName: "Xero",
    subtitle: "Configure Xero integration for financial data synchronization",
    enableTitle: "Enable Xero",
    enableDescription: "Enable or disable Xero integration",
    redirectNote: "Add this callback URL in your Xero app configuration",
    callbackPath: "/xero/auth/callback",
    vendor: "xero",
    authMechanism: "oauth",
    consoleUrl: "https://developer.xero.com/",
    consoleLabel: "Xero Developer",
    authButtonLabel: "Connect Xero Account",
    iconBg: "bg-cyan-500/10 border-cyan-500/25",
    instructionsHeading: "How to get Xero API credentials",
    instructions: [
      { prefix: "Go to ", linkText: "Xero Developer", linkUrl: "https://developer.xero.com/", text: "" },
      { text: "Sign in to your Xero account or create a new one" },
      { text: "Create a new Web App in the developer console" },
      { text: "Copy the Client ID and Client Secret from your app" },
      { text: "Add the callback URL above to your app configuration (HTTPS required; http://localhost allowed in dev)" },
      { text: 'Select "Sandbox" mode (Demo Company) for testing or "Live" mode for production, Save, and click Connect Xero Account' },
    ],
  },
  {
    id: "quickbooks",
    requiredAddonSlugs: ["quickbooks"],
    group: "accounting",
    groupLabel: "Accounting & Finance",
    hubCategory: "Accounting",
    hubBadge: "QuickBooks Online",
    apiVersion: "Intuit OAuth 2.0",
    title: "QuickBooks Settings",
    shortName: "QuickBooks",
    subtitle: "Configure QuickBooks integration for financial data synchronization",
    enableTitle: "Enable QuickBooks",
    enableDescription: "Enable or disable QuickBooks integration",
    redirectNote: "Add this callback URL in your QuickBooks OAuth Redirect URIs configuration",
    callbackPath: "/quickbooks/auth/callback",
    vendor: "quickbooks",
    authMechanism: "oauth",
    clientSecretLabel: "Client Secret Key",
    consoleUrl: "https://developer.intuit.com/app/developer/dashboard",
    consoleLabel: "QuickBooks Developer",
    authButtonLabel: "Connect QuickBooks Account",
    iconBg: "bg-green-600/10 border-green-600/25",
    instructionsHeading: "How to get QuickBooks API credentials",
    instructions: [
      { prefix: "Go to ", linkText: "QuickBooks Developer", linkUrl: "https://developer.intuit.com/app/developer/dashboard", text: "" },
      { text: "Sign in to your QuickBooks Intuit developer account or create a new one" },
      { text: "Create a new app in the developer dashboard with Accounting scope" },
      { text: "Copy the Client ID and Client Secret Key from Keys & Credentials" },
      { text: "Add the callback URL above to your app's Redirect URIs configuration" },
      { text: 'Select "Sandbox" mode for testing or "Live" mode for production, Save, and connect' },
    ],
  },

  // ─── 4. COMMERCE, CRM & PROJECT MANAGEMENT (4) ─────────────────────────────
  {
    id: "woocommerce",
    requiredAddonSlugs: ["woocommerce-sync", "woocommerce-hub", "woocommerce"],
    group: "commerce_crm",
    groupLabel: "Commerce, CRM & PM",
    hubCategory: "Developer",
    hubBadge: "WooCommerce",
    apiVersion: "REST API v3",
    title: "WooCommerce Settings",
    shortName: "WooCommerce",
    subtitle: "Configure WooCommerce integration settings",
    enableTitle: "Enable WooCommerce Integration",
    enableDescription: "Allow data to be synced with WooCommerce store",
    vendor: "woocommerce",
    authMechanism: "api_key",
    consoleUrl: "https://woocommerce.github.io/woocommerce-rest-api-docs/",
    consoleLabel: "WooCommerce REST Docs",
    authButtonLabel: "Verify Store Connection",
    iconBg: "bg-purple-600/10 border-purple-600/25",
    instructions: [
      { text: "In WordPress Admin, navigate to WooCommerce → Settings → Advanced → REST API" },
      { text: "Click Add Key, assign an admin user, and set Permissions to Read/Write" },
      { text: "Copy the generated Consumer Key (ck_...) and Consumer Secret (cs_...)" },
      { text: "Enter your HTTPS WordPress Store URL and keys above, Save Changes, and verify connection" },
    ],
  },
  {
    id: "shopify",
    requiredAddonSlugs: ["shopify-sync", "shopify"],
    group: "commerce_crm",
    groupLabel: "Commerce, CRM & PM",
    hubCategory: "Developer",
    hubBadge: "Shopify",
    apiVersion: "Admin API 2025-01",
    title: "Shopify Settings",
    shortName: "Shopify",
    subtitle: "Configure Shopify store integration settings",
    enableTitle: "Enable Shopify Integration",
    enableDescription: "Allow synchronization with your Shopify store",
    vendor: "shopify",
    authMechanism: "shopify_dual",
    consoleUrl: "https://dev.shopify.com/",
    consoleLabel: "Shopify Dev Dashboard",
    authButtonLabel: "Verify Shopify Connection",
    iconBg: "bg-lime-600/10 border-lime-600/25",
    modernizationNote:
      "Shopify retired new Legacy Custom App static tokens (shpat_...) in 2026 in favor of Shopify Dev Dashboard Client Credentials Grant (Client ID + Client Secret). Both modern Client Credentials and existing Legacy Access Tokens are supported below.",
    instructions: [
      { prefix: "For new apps (2026+): Go to ", linkText: "Shopify Dev Dashboard", linkUrl: "https://dev.shopify.com/", text: " and create a custom app" },
      { text: "Configure required Admin API scopes, release a version, and install the app on your store" },
      { text: "Copy Client ID and Client Secret (or use your existing shpat_... Access Token in Legacy Token mode)" },
      { text: "Enter your store domain (*.myshopify.com), Save Changes, and verify connection" },
    ],
  },
  {
    id: "jira",
    requiredAddonSlugs: ["jira"],
    group: "commerce_crm",
    groupLabel: "Commerce, CRM & PM",
    hubCategory: "Productivity",
    hubBadge: "Jira Cloud",
    apiVersion: "Cloud REST v3",
    title: "Jira Settings",
    shortName: "Jira",
    subtitle: "Configure Jira integration and API settings",
    enableTitle: "Enable Jira Integration",
    enableDescription: "Allow integration with Jira for project management",
    vendor: "jira",
    authMechanism: "api_token",
    consoleUrl: "https://id.atlassian.com/manage-profile/security/api-tokens",
    consoleLabel: "Atlassian API Tokens",
    authButtonLabel: "Verify Jira Connection",
    iconBg: "bg-blue-600/10 border-blue-600/25",
    instructions: [
      { prefix: "Go to ", linkText: "Atlassian API Tokens", linkUrl: "https://id.atlassian.com/manage-profile/security/api-tokens", text: " and click Create API Token" },
      { text: "Enter your Atlassian site URL (e.g. https://yourcompany.atlassian.net)" },
      { text: "Enter the Atlassian account email and paste the generated API Token" },
      { text: "Save Changes and click Verify Jira Connection to validate credentials" },
    ],
  },
  {
    id: "salesforce",
    requiredAddonSlugs: ["salesforce"],
    group: "commerce_crm",
    groupLabel: "Commerce, CRM & PM",
    hubCategory: "Productivity",
    hubBadge: "Salesforce CRM",
    apiVersion: "OAuth 2.0 + PKCE",
    title: "Salesforce Settings",
    shortName: "Salesforce",
    subtitle: "Configure Salesforce integration and OAuth settings",
    enableTitle: "Enable Salesforce Integration",
    enableDescription: "Allow data to be synced with Salesforce",
    redirectNote: 'While creating External Client App / Connected App add this URL in "Callback URL" Section',
    callbackPath: "/salesforce/auth/callback",
    vendor: "salesforce",
    authMechanism: "oauth_pkce",
    clientIdLabel: "Consumer Key",
    clientSecretLabel: "Consumer Secret",
    consoleUrl: "https://login.salesforce.com/",
    consoleLabel: "Salesforce Setup",
    authButtonLabel: "Authenticate with Salesforce",
    iconBg: "bg-sky-500/10 border-sky-500/25",
    modernizationNote:
      "Modernized for Salesforce 2026 Security: automatically sends OAuth 2.0 PKCE (S256) challenge/verifier so both External Client Apps (ECA) and legacy Connected Apps authenticate cleanly.",
    instructions: [
      { prefix: "Go to ", linkText: "Salesforce Setup", linkUrl: "https://login.salesforce.com/", text: " → App Manager / External Client App Manager and create an External Client App (or Connected App)" },
      { text: "Enable OAuth Settings with Web Server Flow & PKCE, and grant scopes: ", code: "api, refresh_token, openid, email, profile" },
      { text: "Add the callback URL shown above to authorized Callback URLs" },
      { text: "Copy Consumer Key and Consumer Secret to the fields above" },
      { text: "Save settings and authenticate with Salesforce" },
    ],
  },
];

export const ALL_MANAGED_INTEGRATION_IDS = new Set<string>(
  PRODUCTIVITY_PROVIDER_SPECS.map((s) => s.id),
);

export function renderProductivityLogo(id: ProductivityProviderId, size = 24) {
  switch (id) {
    case "google-slides":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-label="Google Slides">
          <path d="M6 2h8l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" fill="#FBBC04" />
          <path d="M14 2l5 5h-3.5A1.5 1.5 0 0 1 14 5.5V2Z" fill="#F29900" />
          <rect x="7" y="10" width="10" height="7" rx="1" fill="#FFFFFF" />
          <rect x="8.5" y="11.5" width="7" height="4" rx="0.5" fill="#FBBC04" />
        </svg>
      );
    case "google-sheets":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-label="Google Sheets">
          <path d="M6 2h8l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" fill="#0F9D58" />
          <path d="M14 2l5 5h-3.5A1.5 1.5 0 0 1 14 5.5V2Z" fill="#0B8043" />
          <path d="M7.5 11h9v1.5h-9V11Zm0 3h9v1.5h-9V14Zm0 3h9v1.5h-9V17Z" fill="#FFFFFF" />
          <path d="M11.25 11h1.5v7.5h-1.5V11Z" fill="#FFFFFF" />
        </svg>
      );
    case "onenote":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-label="Microsoft OneNote">
          <rect x="2.5" y="2.5" width="19" height="19" rx="3.5" fill="#7719AA" />
          <rect x="16" y="4.5" width="4" height="3.5" rx="0.8" fill="#B472DF" />
          <rect x="16" y="9" width="4" height="3.5" rx="0.8" fill="#9B4FD0" />
          <rect x="16" y="13.5" width="4" height="3.5" rx="0.8" fill="#8430BC" />
          <path d="M6.8 16.5V7.5h1.9l3.1 5.4V7.5h1.8v9h-1.8l-3.2-5.6v5.6H6.8Z" fill="#FFFFFF" />
        </svg>
      );
    case "google-form":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-label="Google Forms">
          <path d="M6 2h8l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" fill="#7248B9" />
          <path d="M14 2l5 5h-3.5A1.5 1.5 0 0 1 14 5.5V2Z" fill="#563298" />
          <circle cx="8.2" cy="11.7" r="1" fill="#FFFFFF" />
          <rect x="10.4" y="11" width="5.8" height="1.4" rx="0.7" fill="#FFFFFF" />
          <circle cx="8.2" cy="14.7" r="1" fill="#FFFFFF" />
          <rect x="10.4" y="14" width="5.8" height="1.4" rx="0.7" fill="#FFFFFF" />
          <circle cx="8.2" cy="17.7" r="1" fill="#FFFFFF" />
          <rect x="10.4" y="17" width="4.2" height="1.4" rx="0.7" fill="#FFFFFF" />
        </svg>
      );
    case "google-docs":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-label="Google Docs">
          <path d="M6 2h8l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" fill="#4285F4" />
          <path d="M14 2l5 5h-3.5A1.5 1.5 0 0 1 14 5.5V2Z" fill="#1967D2" />
          <rect x="7.5" y="10.8" width="9" height="1.5" rx="0.75" fill="#FFFFFF" />
          <rect x="7.5" y="13.8" width="9" height="1.5" rx="0.75" fill="#FFFFFF" />
          <rect x="7.5" y="16.8" width="6" height="1.5" rx="0.75" fill="#FFFFFF" />
        </svg>
      );
    case "google-meet":
      return (
        <img src="/addons-icons/GoogleMeet.png" alt="Google Meet" width={size} height={size} className="object-contain" />
      );
    case "google-calendar":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-label="Google Calendar">
          <rect x="3" y="3" width="18" height="18" rx="3" fill="#4285F4" />
          <rect x="6.5" y="7" width="11" height="10.5" rx="1.2" fill="#FFFFFF" />
          <path d="M16 17.5h5v-3.5l-5 3.5Z" fill="#EA4335" />
          <rect x="17.5" y="7" width="3.5" height="7" fill="#FBBC04" />
          <rect x="6.5" y="17.5" width="9.5" height="3.5" fill="#34A853" />
          <text x="12" y="14.5" textAnchor="middle" fill="#1967D2" fontSize="6.5" fontWeight="700">31</text>
        </svg>
      );
    case "outlook-calendar":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-label="Outlook Calendar">
          <rect x="2.5" y="3.5" width="19" height="17" rx="3" fill="#0078D4" />
          <rect x="2.5" y="3.5" width="19" height="4.5" rx="2" fill="#0364B8" />
          <rect x="5.5" y="10" width="3.2" height="2.6" rx="0.6" fill="#FFFFFF" />
          <rect x="10.4" y="10" width="3.2" height="2.6" rx="0.6" fill="#FFFFFF" />
          <rect x="15.3" y="10" width="3.2" height="2.6" rx="0.6" fill="#50E6FF" />
          <rect x="5.5" y="14.4" width="3.2" height="2.6" rx="0.6" fill="#FFFFFF" />
          <rect x="10.4" y="14.4" width="3.2" height="2.6" rx="0.6" fill="#50E6FF" />
          <rect x="15.3" y="14.4" width="3.2" height="2.6" rx="0.6" fill="#FFFFFF" />
        </svg>
      );
    case "microsoft-teams":
      return (
        <img src="/addons-icons/MicrosoftTeams.svg" alt="Microsoft Teams" width={size} height={size} className="object-contain" />
      );
    case "zoho-meeting":
      return (
        <img src="/addons-icons/ZohoMeeting.png" alt="Zoho Meeting" width={size} height={size} className="object-contain" />
      );
    case "zoom-meeting":
      return (
        <img src="/addons-icons/ZoomMeeting.png" alt="Zoom Meeting" width={size} height={size} className="object-contain" />
      );
    case "sage":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-label="Sage">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#00D639" />
          <path d="M15.5 8.5c-.9-.7-2.1-1-3.4-1-2.3 0-3.8 1.2-3.8 2.9 0 1.8 1.4 2.5 3.6 3 1.4.3 2 .7 2 1.4 0 .8-.8 1.3-2 1.3-1.2 0-2.3-.4-3.2-1.1l-1 1.7c1.1.8 2.5 1.3 4.1 1.3 2.6 0 4.3-1.3 4.3-3.2 0-1.9-1.3-2.6-3.7-3.1-1.4-.3-1.9-.6-1.9-1.3 0-.7.7-1.1 1.7-1.1 1 0 1.9.3 2.5.8l.8-1.6Z" fill="#062E18" />
        </svg>
      );
    case "xero":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-label="Xero">
          <circle cx="12" cy="12" r="10.5" fill="#13B5EA" />
          <path d="M7.8 8.3l8.4 7.4M16.2 8.3l-8.4 7.4" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case "quickbooks":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-label="QuickBooks">
          <circle cx="12" cy="12" r="10.5" fill="#2CA01C" />
          <path d="M6.5 12a3 3 0 0 1 3-3h1.2v6.8a1 1 0 0 1-1 1h-.6v-5.3H9.5a1.5 1.5 0 0 0 0 3h.4v1.5h-.4a3 3 0 0 1-3-3Z" fill="#FFFFFF" />
          <path d="M17.5 12a3 3 0 0 1-3 3h-1.2V8.2a1 1 0 0 1 1-1h.6v5.3h.6a1.5 1.5 0 0 0 0-3h-.4V8h.4a3 3 0 0 1 3 3Z" fill="#FFFFFF" />
        </svg>
      );
    case "woocommerce":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-label="WooCommerce">
          <rect x="2" y="4" width="20" height="14" rx="4" fill="#7F54B3" />
          <path d="M13.5 18l3 3.2V18h-3Z" fill="#7F54B3" />
          <path d="M5.4 8.2l1.2 5.6 1.7-3.4 1.4 3.4 1.3-5.6M13.3 9.2c-1 0-1.7.8-1.7 2s.7 2 1.7 2 1.7-.8 1.7-2-.7-2-1.7-2Zm4.2 0c-1 0-1.7.8-1.7 2s.7 2 1.7 2 1.7-.8 1.7-2-.7-2-1.7-2Z" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "shopify":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-label="Shopify">
          <path d="M18.6 6.2c-.1-.5-.5-.8-.9-.8h-1.5c-.3-1.9-1.6-3.4-3.3-3.4-.3 0-.6.1-.9.2-.6-.6-1.3-.9-2.1-.9-1.9 0-3.5 1.9-4.1 4.1H4.4c-.5 0-.9.3-1 .8L2 19.6c-.1.8.5 1.4 1.3 1.4h14.4l2.3-.7-1.4-14.1Z" fill="#95BF47" />
          <path d="M17.7 5.4h-1.5l1.5 15.6 2.3-.7-1.4-14.1c-.1-.5-.5-.8-.9-.8Z" fill="#5E8E3E" />
          <path d="M12.7 10.6c-.4-.2-1-.4-1.6-.4-.9 0-1.5.4-1.5 1.1 0 .6.4 1 1.4 1.4 1.3.5 1.9 1.2 1.9 2.3 0 1.4-1.1 2.4-2.8 2.4-1 0-1.9-.3-2.5-.8l.5-1.3c.6.4 1.2.6 1.9.6.8 0 1.3-.4 1.3-1 0-.6-.4-1-1.3-1.4-1.3-.5-2-1.2-2-2.2 0-1.4 1.1-2.4 2.7-2.4.9 0 1.7.2 2.2.6l-.2 1.1Z" fill="#FFFFFF" />
        </svg>
      );
    case "jira":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-label="Jira">
          <path d="M11.53 2c0 2.4 1.97 4.35 4.35 4.35h1.78v1.7c0 2.4 1.94 4.34 4.34 4.35V2.84a.84.84 0 0 0-.84-.84h-9.63Z" fill="#2684FF" />
          <path d="M6.77 6.8a4.36 4.36 0 0 0 4.34 4.34h1.8v1.72a4.36 4.36 0 0 0 4.34 4.34V7.63a.84.84 0 0 0-.83-.83H6.77Z" fill="#0052CC" />
          <path d="M2 11.6c0 2.4 1.95 4.34 4.35 4.35h1.78v1.7c.01 2.39 1.95 4.34 4.34 4.35v-9.57a.84.84 0 0 0-.84-.83H2Z" fill="#2684FF" />
        </svg>
      );
    case "salesforce":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-label="Salesforce">
          <path d="M9.6 6.2a4.3 4.3 0 0 1 3.7-2.1 4.4 4.4 0 0 1 4.2 3.1 3.7 3.7 0 0 1 4.5 3.6c0 2.1-1.7 3.8-3.8 3.8h-.5a3.2 3.2 0 0 1-5.6 1.2 3.6 3.6 0 0 1-5.5-.6 3.7 3.7 0 0 1-4.6-3.6 3.7 3.7 0 0 1 3-3.6 4.1 4.1 0 0 1 4.6-1.8Z" fill="#00A1E0" />
        </svg>
      );
  }
}
