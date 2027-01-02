'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { getCanonicalPublicOrigin } from "@/lib/platform-domain";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Search,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  KeyRound,
  PlugZap,
} from "lucide-react";
import { WhatsAppEmbeddedSignupPlugin } from "@/components/whatsapp/WhatsAppEmbeddedSignupPlugin";
import { PlatformDigitalWalletPanel } from "@/components/super/integrations/PlatformDigitalWalletPanel";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";

export type PlatformIntegrationId =
  | "smtp"
  | "resend"
  | "razorpay"
  | "paypal"
  | "stripe"
  | "r2"
  | "s3"
  | "gcs"
  | "sms"
  | "whatsapp-embedded-signup"
  | "whatsapp"
  | "oauth-google-auth"
  | "oauth-google-mail"
  | "prod-google-slides"
  | "prod-google-sheets"
  | "prod-google-calendar"
  | "prod-google-forms"
  | "prod-google-docs"
  | "prod-google-meet"
  | "oauth-microsoft-auth"
  | "oauth-microsoft-mail"
  | "prod-onenote"
  | "prod-outlook-calendar"
  | "prod-microsoft-teams"
  | "prod-zoho-meeting"
  | "prod-zoom-meeting"
  | "oauth-apple"
  | "oauth-linkedin"
  | "oauth-facebook"
  | "oauth-zoho"
  | "icloud-mail"
  | "oauth-github"
  | "pusher"
  | "firebase";

type CategoryId =
  | "all"
  | "google"
  | "microsoft"
  | "meetings"
  | "email"
  | "oauth"
  | "wallets"
  | "payments"
  | "storage"
  | "messaging"
  | "push";

type ProductivityCatalogId =
  | "prod-google-slides"
  | "prod-google-sheets"
  | "prod-google-calendar"
  | "prod-google-forms"
  | "prod-google-docs"
  | "prod-google-meet"
  | "prod-onenote"
  | "prod-outlook-calendar"
  | "prod-microsoft-teams"
  | "prod-zoho-meeting"
  | "prod-zoom-meeting";

const PRODUCTIVITY_APP_META: Record<
  ProductivityCatalogId,
  {
    vendor: "google" | "onenote" | "zoom" | "zoho";
    appName: string;
    callbackSuffix: string;
    scopesLabel: string;
    apiRequirement: string;
    consoleLabel: string;
    defaultConsoleUrl: string;
  }
> = {
  "prod-google-slides": {
    vendor: "google",
    appName: "Google Slides",
    callbackSuffix: "/google-slides/oauth/callback",
    scopesLabel: "presentations, drive.file",
    apiRequirement: "Enable Google Slides API & Google Drive API in Google Cloud Console.",
    consoleLabel: "Google Cloud Credentials",
    defaultConsoleUrl: "https://console.cloud.google.com/apis/credentials",
  },
  "prod-google-sheets": {
    vendor: "google",
    appName: "Google Sheets",
    callbackSuffix: "/google-sheets/oauth/callback",
    scopesLabel: "spreadsheets, drive.file",
    apiRequirement: "Enable Google Sheets API & Google Drive API in Google Cloud Console.",
    consoleLabel: "Google Cloud Credentials",
    defaultConsoleUrl: "https://console.cloud.google.com/apis/credentials",
  },
  "prod-google-calendar": {
    vendor: "google",
    appName: "Google Calendar",
    callbackSuffix: "/google-calendar/oauth/callback",
    scopesLabel: "calendar, calendar.events",
    apiRequirement: "Enable Google Calendar API in Google Cloud Console.",
    consoleLabel: "Google Cloud Credentials",
    defaultConsoleUrl: "https://console.cloud.google.com/apis/credentials",
  },
  "prod-google-forms": {
    vendor: "google",
    appName: "Google Forms",
    callbackSuffix: "/google-form/oauth/callback",
    scopesLabel: "forms.body, forms.responses.readonly",
    apiRequirement: "Enable Google Forms API in Google Cloud Console.",
    consoleLabel: "Google Cloud Credentials",
    defaultConsoleUrl: "https://console.cloud.google.com/apis/credentials",
  },
  "prod-google-docs": {
    vendor: "google",
    appName: "Google Docs",
    callbackSuffix: "/google-docs/oauth/callback",
    scopesLabel: "documents, drive.file",
    apiRequirement: "Enable Google Docs API & Google Drive API in Google Cloud Console.",
    consoleLabel: "Google Cloud Credentials",
    defaultConsoleUrl: "https://console.cloud.google.com/apis/credentials",
  },
  "prod-google-meet": {
    vendor: "google",
    appName: "Google Meet",
    callbackSuffix: "/google-meet/oauth/callback",
    scopesLabel: "meetings.space.created, calendar.events",
    apiRequirement: "Enable Google Meet REST API & Google Calendar API in Google Cloud Console.",
    consoleLabel: "Google Cloud Credentials",
    defaultConsoleUrl: "https://console.cloud.google.com/apis/credentials",
  },
  "prod-onenote": {
    vendor: "onenote",
    appName: "Microsoft OneNote",
    callbackSuffix: "/auth/onenote/callback",
    scopesLabel: "Notes.ReadWrite.All, User.Read, offline_access",
    apiRequirement: "Grant Microsoft Graph Notes.ReadWrite.All delegated permission in Azure App Registration.",
    consoleLabel: "Microsoft Entra App Registrations",
    defaultConsoleUrl: "https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade",
  },
  "prod-outlook-calendar": {
    vendor: "onenote",
    appName: "Outlook Calendar",
    callbackSuffix: "/outlook-calendar/callback",
    scopesLabel: "Calendars.ReadWrite, User.Read, offline_access",
    apiRequirement: "Grant Microsoft Graph Calendars.ReadWrite delegated permission in Azure App Registration.",
    consoleLabel: "Microsoft Entra App Registrations",
    defaultConsoleUrl: "https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade",
  },
  "prod-zoom-meeting": {
    vendor: "zoom",
    appName: "Zoom Meeting",
    callbackSuffix: "/api/integrations/productivity/zoom-meeting/oauth/callback",
    scopesLabel: "meeting:write:meeting, meeting:read:meeting, meeting:update:meeting, meeting:delete:meeting, user:read:user",
    apiRequirement: "Create a General OAuth 2.0 App in Zoom App Marketplace, add this Redirect URI to OAuth Allow List & Redirect URL, and enable Meeting write/read/update/delete scopes.",
    consoleLabel: "Zoom App Marketplace",
    defaultConsoleUrl: "https://marketplace.zoom.us/develop/create",
  },
  "prod-zoho-meeting": {
    vendor: "zoho",
    appName: "Zoho Meeting",
    callbackSuffix: "/api/integrations/productivity/zoho-meeting/oauth/callback",
    scopesLabel: "ZohoMeeting.meeting.ALL, ZohoMeeting.manageOrg.READ",
    apiRequirement: "Create a Server-based Application in Zoho API Console for your data center (.com / .in / .eu) and add this Redirect URI to Authorized Redirect URIs.",
    consoleLabel: "Zoho API Console",
    defaultConsoleUrl: "https://api-console.zoho.com/",
  },
  "prod-microsoft-teams": {
    vendor: "onenote",
    appName: "Microsoft Teams",
    callbackSuffix: "/api/integrations/productivity/microsoft-teams/oauth/callback",
    scopesLabel: "OnlineMeetings.ReadWrite, Calendars.ReadWrite, User.Read, offline_access",
    apiRequirement: "Grant Microsoft Graph OnlineMeetings.ReadWrite & Calendars.ReadWrite delegated permissions in Azure App Registration and register this Redirect URI.",
    consoleLabel: "Microsoft Entra App Registrations",
    defaultConsoleUrl: "https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade",
  },
};

function isProductivityCatalogId(id: PlatformIntegrationId | string): id is ProductivityCatalogId {
  return id in PRODUCTIVITY_APP_META;
}

interface IntegrationCatalogItem {
  id: PlatformIntegrationId;
  name: string;
  category: Exclude<CategoryId, "all" | "wallets">;
  categories?: Array<Exclude<CategoryId, "all" | "wallets">>;
  categoryLabel: string;
  sharedGroupLabel?: string;
  description: string;
  icon: string;
  accentClass: string;
  testLabel: string;
}

const CATALOG: IntegrationCatalogItem[] = [
  // Email Delivery
  {
    id: "smtp",
    name: "SMTP Server",
    category: "email",
    categoryLabel: "Email Delivery",
    description: "Outgoing SMTP mail relay for OTPs, onboarding invites, payslips, and billing invoices.",
    icon: "ph-envelope-simple",
    accentClass: "bg-sky-500/10 text-sky-600 border-sky-500/20",
    testLabel: "Test SMTP / Send Test Email",
  },
  {
    id: "resend",
    name: "Resend",
    category: "email",
    categoryLabel: "Email Delivery",
    description: "Transactional email delivery via Resend HTTPS API with domain verification and tracking.",
    icon: "ph-paper-plane-tilt",
    accentClass: "bg-slate-900/10 text-slate-900 dark:bg-slate-100/10 dark:text-slate-100 border-slate-500/20",
    testLabel: "Verify Resend API / Send Test",
  },
  // Payment Gateways
  {
    id: "razorpay",
    name: "Razorpay",
    category: "payments",
    categoryLabel: "Payments",
    description: "India payment gateway for UPI, NetBanking, RuPay, cards, and recurring SaaS billing.",
    icon: "ph-credit-card",
    accentClass: "bg-blue-500/10 text-blue-600 border-blue-500/20",
    testLabel: "Verify Razorpay API",
  },
  {
    id: "paypal",
    name: "PayPal",
    category: "payments",
    categoryLabel: "Payments",
    description: "Global PayPal Checkout and subscription billing with Sandbox and Live OAuth credentials.",
    icon: "ph-wallet",
    accentClass: "bg-indigo-500/10 text-indigo-600 border-indigo-500/20",
    testLabel: "Verify PayPal OAuth",
  },
  {
    id: "stripe",
    name: "Stripe",
    category: "payments",
    categoryLabel: "Payments",
    description: "International card checkout, Apple Pay, and automated subscription webhook verification.",
    icon: "ph-currency-circle-dollar",
    accentClass: "bg-violet-500/10 text-violet-600 border-violet-500/20",
    testLabel: "Verify Stripe Balance API",
  },
  // Cloud Storage
  {
    id: "r2",
    name: "Cloudflare R2",
    category: "storage",
    categoryLabel: "Cloud Storage",
    description: "Zero-egress Cloudflare R2 master vault with dedicated per-organization buckets.",
    icon: "ph-cloud-arrow-up",
    accentClass: "bg-orange-500/10 text-orange-600 border-orange-500/20",
    testLabel: "Test R2 Bucket Connection",
  },
  {
    id: "s3",
    name: "AWS S3",
    category: "storage",
    categoryLabel: "Cloud Storage",
    description: "Amazon S3 or S3-compatible object storage (MinIO / Wasabi) for encrypted HR vaults.",
    icon: "ph-hard-drives",
    accentClass: "bg-amber-500/10 text-amber-600 border-amber-500/20",
    testLabel: "Test AWS S3 Bucket",
  },
  {
    id: "gcs",
    name: "Google Cloud Storage (GCS)",
    category: "storage",
    categoryLabel: "Cloud Storage",
    description: "Google Cloud Storage buckets authenticated via GCP Service Account JSON credentials.",
    icon: "ph-database",
    accentClass: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    testLabel: "Verify GCS Credentials & Bucket",
  },
  // SMS & Messaging
  {
    id: "sms",
    name: "SMS Gateway",
    category: "messaging",
    categoryLabel: "Messaging",
    description: "OTP verification and shift alerts via Fast2SMS (India DLT), MSG91, or Twilio Global SMS.",
    icon: "ph-chat-teardrop-text",
    accentClass: "bg-rose-500/10 text-rose-600 border-rose-500/20",
    testLabel: "Test SMS Gateway",
  },
  {
    id: "whatsapp-embedded-signup",
    name: "Meta Embedded Signup",
    category: "messaging",
    categoryLabel: "Messaging",
    description: "Dedicated Meta Tech Provider App (App ID, Secret & Config ID) powering one-click WhatsApp onboarding for Super Admin and Tenants.",
    icon: "ph-plugs-connected",
    accentClass: "bg-blue-500/10 text-blue-600 border-blue-500/20",
    testLabel: "Verify Meta Embedded Signup App",
  },
  {
    id: "whatsapp",
    name: "WhatsApp Business Gateway",
    category: "messaging",
    categoryLabel: "Messaging",
    description: "Connect Meta WhatsApp Cloud API via one-click Embedded Signup or Manual Integration for payslips, leave alerts, and ESS chat.",
    icon: "ph-whatsapp-logo",
    accentClass: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    testLabel: "Verify Meta WhatsApp API",
  },
  // Google Workspace Dedicated Integrations
  {
    id: "oauth-google-auth",
    name: "Google Auth",
    category: "google",
    categories: ["oauth"],
    categoryLabel: "Google · OAuth SSO",
    sharedGroupLabel: "Shared Google OAuth",
    description: "Sign in with Google Workspace OAuth 2.0 across Super Admin, Tenant Admin, HR, and ESS portals.",
    icon: "ph-google-logo",
    accentClass: "bg-blue-500/10 text-blue-600 border-blue-500/20",
    testLabel: "Test Google Auth",
  },
  {
    id: "oauth-google-mail",
    name: "Google Mail",
    category: "google",
    categories: ["email", "oauth"],
    categoryLabel: "Google · Email",
    sharedGroupLabel: "Shared Google OAuth",
    description: "1-click Gmail & Google Workspace OAuth mailbox sync, attachments, and sending on /email.",
    icon: "ph-envelope-simple",
    accentClass: "bg-rose-500/10 text-rose-600 border-rose-500/20",
    testLabel: "Test Google Mail OAuth",
  },
  {
    id: "prod-google-slides",
    name: "Google Slides",
    category: "google",
    categoryLabel: "Google Workspace",
    sharedGroupLabel: "Google Productivity OAuth",
    description: "1-click tenant authorization to open, preview, and embed Google Slides presentations.",
    icon: "ph-presentation-chart",
    accentClass: "bg-amber-500/10 text-amber-600 border-amber-500/20",
    testLabel: "Verify Google Slides Config",
  },
  {
    id: "prod-google-sheets",
    name: "Google Sheets",
    category: "google",
    categoryLabel: "Google Workspace",
    sharedGroupLabel: "Google Productivity OAuth",
    description: "1-click tenant authorization for Google Sheets sync, exports, and payroll spreadsheets.",
    icon: "ph-table",
    accentClass: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    testLabel: "Verify Google Sheets Config",
  },
  {
    id: "prod-google-calendar",
    name: "Google Calendar",
    category: "google",
    categoryLabel: "Google Workspace",
    sharedGroupLabel: "Google Productivity OAuth",
    description: "1-click two-way Google Calendar sync for interviews, leave blocks, and team events.",
    icon: "ph-calendar",
    accentClass: "bg-blue-500/10 text-blue-600 border-blue-500/20",
    testLabel: "Verify Google Calendar Config",
  },
  {
    id: "prod-google-forms",
    name: "Google Forms",
    category: "google",
    categoryLabel: "Google Workspace",
    sharedGroupLabel: "Google Productivity OAuth",
    description: "1-click tenant OAuth to link Google Forms surveys, onboarding forms, and candidate responses.",
    icon: "ph-clipboard-text",
    accentClass: "bg-purple-500/10 text-purple-600 border-purple-500/20",
    testLabel: "Verify Google Forms Config",
  },
  {
    id: "prod-google-docs",
    name: "Google Docs",
    category: "google",
    categoryLabel: "Google Workspace",
    sharedGroupLabel: "Google Productivity OAuth",
    description: "1-click tenant authorization for Google Docs offer letters, policies, and HR templates.",
    icon: "ph-file-text",
    accentClass: "bg-sky-500/10 text-sky-600 border-sky-500/20",
    testLabel: "Verify Google Docs Config",
  },
  {
    id: "prod-google-meet",
    name: "Google Meet",
    category: "google",
    categories: ["meetings"],
    categoryLabel: "Google Workspace",
    sharedGroupLabel: "Google Productivity OAuth",
    description: "1-click Google Meet OAuth for instant interview links and meeting room generation.",
    icon: "ph-video-camera",
    accentClass: "bg-teal-500/10 text-teal-600 border-teal-500/20",
    testLabel: "Verify Google Meet Config",
  },
  // Microsoft 365 Dedicated Integrations
  {
    id: "oauth-microsoft-auth",
    name: "Microsoft Auth",
    category: "microsoft",
    categories: ["oauth"],
    categoryLabel: "Microsoft · Entra SSO",
    sharedGroupLabel: "Shared Microsoft OAuth",
    description: "Enterprise Microsoft Entra ID / Azure AD single sign-on across workspace login portals.",
    icon: "ph-windows-logo",
    accentClass: "bg-cyan-500/10 text-cyan-600 border-cyan-500/20",
    testLabel: "Test Microsoft Auth",
  },
  {
    id: "oauth-microsoft-mail",
    name: "Microsoft Mail (Outlook)",
    category: "microsoft",
    categories: ["email", "oauth"],
    categoryLabel: "Microsoft · Email",
    sharedGroupLabel: "Shared Microsoft OAuth",
    description: "1-click Outlook & Microsoft 365 / GoDaddy M365 Graph API mail sync on /email.",
    icon: "ph-envelope-simple",
    accentClass: "bg-blue-500/10 text-blue-600 border-blue-500/20",
    testLabel: "Test Outlook Mail OAuth",
  },
  {
    id: "prod-onenote",
    name: "OneNote",
    category: "microsoft",
    categoryLabel: "Microsoft 365",
    sharedGroupLabel: "Microsoft 365 OAuth",
    description: "1-click Microsoft OneNote notebook & section sync via Azure AD Graph API.",
    icon: "ph-notebook",
    accentClass: "bg-purple-500/10 text-purple-600 border-purple-500/20",
    testLabel: "Verify OneNote Config",
  },
  {
    id: "prod-outlook-calendar",
    name: "Outlook Calendar",
    category: "microsoft",
    categoryLabel: "Microsoft 365",
    sharedGroupLabel: "Microsoft 365 OAuth",
    description: "1-click Outlook Calendar event sync & Teams meeting scheduling via Microsoft Graph.",
    icon: "ph-calendar-check",
    accentClass: "bg-sky-500/10 text-sky-600 border-sky-500/20",
    testLabel: "Verify Outlook Calendar Config",
  },
  // Meetings & Video Conferencing (Exact 4 Meeting Add-ons)
  {
    id: "prod-zoom-meeting",
    name: "Zoom Meeting",
    category: "meetings",
    categories: ["oauth"],
    categoryLabel: "Zoom · Video Meetings",
    sharedGroupLabel: "Zoom Meeting OAuth",
    description: "1-click Zoom OAuth 2.0 for live HR Zoom meeting scheduling, instant join/start URLs, and calendar video conferencing.",
    icon: "ph-video-camera",
    accentClass: "bg-blue-500/10 text-blue-600 border-blue-500/20",
    testLabel: "Verify Zoom OAuth & Redirect URI",
  },
  {
    id: "prod-zoho-meeting",
    name: "Zoho Meeting",
    category: "meetings",
    categories: ["oauth"],
    categoryLabel: "Zoho · Video Meetings",
    sharedGroupLabel: "Zoho Meeting OAuth",
    description: "1-click Zoho Meeting OAuth 2.0 for regional (.com / .in / .eu) online meeting scheduling and calendar video conferencing.",
    icon: "ph-video-camera",
    accentClass: "bg-indigo-500/10 text-indigo-600 border-indigo-500/20",
    testLabel: "Verify Zoho Meeting OAuth",
  },
  {
    id: "prod-microsoft-teams",
    name: "Microsoft Teams",
    category: "meetings",
    categories: ["microsoft", "oauth"],
    categoryLabel: "Microsoft 365 · Video Meetings",
    sharedGroupLabel: "Microsoft 365 OAuth",
    description: "1-click Microsoft Teams Online Meetings via Microsoft Entra ID & Graph API for interviews, standups, and calendar links.",
    icon: "ph-video-camera",
    accentClass: "bg-indigo-600/10 text-indigo-600 border-indigo-600/20",
    testLabel: "Verify Microsoft Teams OAuth",
  },
  // Other OAuth & Mail Providers
  {
    id: "oauth-apple",
    name: "Apple Sign-In",
    category: "oauth",
    categoryLabel: "OAuth & SSO",
    description: "Sign in with Apple using Service ID, Team ID, Key ID, and encrypted .p8 private key.",
    icon: "ph-apple-logo",
    accentClass: "bg-slate-900/10 text-slate-900 dark:bg-slate-100/10 dark:text-slate-100 border-slate-500/20",
    testLabel: "Validate Apple Credentials",
  },
  {
    id: "oauth-linkedin",
    name: "LinkedIn OAuth",
    category: "oauth",
    categoryLabel: "OAuth & SSO",
    description: "Sign in with LinkedIn OpenID Connect for candidates, recruiters, and corporate staff.",
    icon: "ph-linkedin-logo",
    accentClass: "bg-sky-600/10 text-sky-700 border-sky-600/20",
    testLabel: "Test LinkedIn OAuth",
  },
  {
    id: "oauth-facebook",
    name: "Facebook OAuth",
    category: "oauth",
    categoryLabel: "OAuth & SSO",
    description: "Meta Facebook Login OAuth integration with encrypted App Secret verification.",
    icon: "ph-facebook-logo",
    accentClass: "bg-blue-600/10 text-blue-700 border-blue-600/20",
    testLabel: "Test Facebook OAuth",
  },
  {
    id: "oauth-zoho",
    name: "Zoho Mail OAuth",
    category: "oauth",
    categories: ["email"],
    categoryLabel: "Email & OAuth",
    description: "Zoho API Console Client ID & Secret for 1-click Zoho Mail (.com / .in / .eu) inbox & SMTP sync.",
    icon: "ph-envelope-simple",
    accentClass: "bg-amber-500/10 text-amber-600 border-amber-500/20",
    testLabel: "Test Zoho OAuth",
  },
  {
    id: "icloud-mail",
    name: "iCloud Mail",
    category: "email",
    categoryLabel: "Apple iCloud",
    description: "Configure and test Apple iCloud Mail (@icloud.com / @me.com) IMAP & STARTTLS SMTP, then publish live to Tenant Add-ons & Mailboxes.",
    icon: "ph-cloud",
    accentClass: "bg-sky-500/10 text-sky-600 border-sky-500/20",
    testLabel: "Test iCloud Servers / Auth",
  },
  {
    id: "oauth-github",
    name: "GitHub OAuth",
    category: "oauth",
    categoryLabel: "OAuth & SSO",
    description: "GitHub OAuth sign-in for engineering teams and platform administrators.",
    icon: "ph-github-logo",
    accentClass: "bg-slate-900/10 text-slate-900 dark:bg-slate-100/10 dark:text-slate-100 border-slate-500/20",
    testLabel: "Test GitHub OAuth",
  },
  // WebSockets & Push
  {
    id: "pusher",
    name: "WebSockets (Pusher)",
    category: "push",
    categoryLabel: "WebSockets & Push",
    description: "Pusher Channels credentials for instant portal notifications, chat, and attendance events.",
    icon: "ph-broadcast",
    accentClass: "bg-purple-500/10 text-purple-600 border-purple-500/20",
    testLabel: "Trigger Test Event",
  },
  {
    id: "firebase",
    name: "Firebase Push (FCM)",
    category: "push",
    categoryLabel: "WebSockets & Push",
    description: "Firebase Cloud Messaging web/mobile push config, VAPID key, and Service Account JSON.",
    icon: "ph-bell-ringing",
    accentClass: "bg-amber-500/10 text-amber-600 border-amber-500/20",
    testLabel: "Verify FCM Credentials",
  },
];

const CATEGORIES: Array<{ id: CategoryId; label: string; icon: string }> = [
  { id: "all", label: "All Integrations", icon: "ph-squares-four" },
  { id: "google", label: "Google Workspace", icon: "ph-google-logo" },
  { id: "microsoft", label: "Microsoft 365", icon: "ph-windows-logo" },
  { id: "meetings", label: "Meetings & Video", icon: "ph-video-camera" },
  { id: "email", label: "Email", icon: "ph-envelope-simple" },
  { id: "oauth", label: "OAuth & SSO", icon: "ph-key" },
  { id: "wallets", label: "Digital Wallets", icon: "ph-wallet" },
  { id: "payments", label: "Payments", icon: "ph-credit-card" },
  { id: "storage", label: "Storage", icon: "ph-hard-drives" },
  { id: "messaging", label: "SMS & WhatsApp", icon: "ph-chat-teardrop-text" },
  { id: "push", label: "WebSockets & Push", icon: "ph-broadcast" },
];

const PUSHER_CLUSTERS = [
  { value: "ap2", label: "ap2 — Mumbai, India" },
  { value: "us2", label: "us2 — US East (Ohio)" },
  { value: "us3", label: "us3 — US West (Oregon)" },
  { value: "eu", label: "eu — Dublin, Europe" },
  { value: "ap1", label: "ap1 — Singapore" },
  { value: "ap3", label: "ap3 — Tokyo, Japan" },
  { value: "ap4", label: "ap4 — Sydney, Australia" },
  { value: "mt1", label: "mt1 — US East (Virginia)" },
];

const MASK = "••••••••••••••••";

const SECRET_SETTING_KEYS: Record<string, { group: string; key: string }> = {
  "smtp:pass": { group: "email", key: "email.smtp_password" },
  "resend:apiKey": { group: "email", key: "email.resend_api_key" },
  "razorpay:keySecret": { group: "payments", key: "payments.razorpay_key_secret" },
  "razorpay:webhookSecret": { group: "payments", key: "payments.razorpay_webhook_secret" },
  "paypal:secret": { group: "payments", key: "payments.paypal_secret" },
  "stripe:secretKey": { group: "payments", key: "payments.stripe_secret_key" },
  "stripe:webhookSecret": { group: "payments", key: "payments.stripe_webhook_secret" },
  "r2:secretKey": { group: "storage", key: "storage.s3_secret_key" },
  "r2:cfApiToken": { group: "storage", key: "storage.r2_cf_api_token" },
  "s3:secretKey": { group: "storage", key: "storage.aws_s3_secret_key" },
  "sms:apiKey": { group: "messaging", key: "messaging.sms_api_key" },
  "whatsapp-embedded-signup:appSecret": { group: "messaging", key: "messaging.whatsapp_app_secret" },
  "whatsapp:accessToken": { group: "messaging", key: "messaging.whatsapp_access_token" },
  "oauth-google-auth:clientSecret": { group: "oauth", key: "oauth.google_client_secret" },
  "oauth-google-mail:clientSecret": { group: "oauth", key: "oauth.google_client_secret" },
  "oauth-apple:privateKey": { group: "oauth", key: "oauth.apple_private_key" },
  "oauth-linkedin:clientSecret": { group: "oauth", key: "oauth.linkedin_client_secret" },
  "oauth-facebook:clientSecret": { group: "oauth", key: "oauth.facebook_app_secret" },
  "oauth-microsoft-auth:clientSecret": { group: "oauth", key: "oauth.microsoft_client_secret" },
  "oauth-microsoft-mail:clientSecret": { group: "oauth", key: "oauth.microsoft_client_secret" },
  "oauth-zoho:clientSecret": { group: "oauth", key: "oauth.zoho_client_secret" },
  "oauth-github:clientSecret": { group: "oauth", key: "oauth.github_client_secret" },
  "pusher:secret": { group: "pusher", key: "pusher.secret" },
};

interface SecretFieldContextValue {
  draft: Record<string, any>;
  revealedSecrets: Record<string, string>;
  showSecrets: Record<string, boolean>;
  revealingSecrets: Record<string, boolean>;
  updateField: (fieldKey: string, value: string) => void;
  toggleSecretVisibility: (fieldKey: string, hasStored?: boolean) => void;
}

const SecretFieldContext = createContext<SecretFieldContextValue | null>(null);

function SecretInput({
  fieldKey,
  label,
  placeholder,
  hasStored,
}: {
  fieldKey: string;
  label: string;
  placeholder: string;
  hasStored?: boolean;
}) {
  const ctx = useContext(SecretFieldContext);
  if (!ctx) return null;

  const visible = Boolean(ctx.showSecrets[fieldKey]);
  const isRevealing = Boolean(ctx.revealingSecrets[fieldKey]);
  const rawVal = String(ctx.draft[fieldKey] ?? "");
  const ephemeralRevealed = visible && rawVal === MASK ? (ctx.revealedSecrets[fieldKey] ?? "") : "";
  const isMaskedPlaceholder = rawVal === MASK && !ephemeralRevealed;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs font-semibold">{label}</Label>
        <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
          {hasStored ? "Encrypted & Stored" : "Not set"}
        </span>
      </div>
      <div className="relative">
        <Input
          type={visible ? "text" : "password"}
          value={ephemeralRevealed || (isMaskedPlaceholder ? "" : rawVal)}
          onChange={(e) => ctx.updateField(fieldKey, e.target.value)}
          placeholder={
            isMaskedPlaceholder
              ? "Stored securely (click eye to view or type to replace)"
              : placeholder
          }
          autoComplete="new-password"
          data-testid={`secret-input-${fieldKey}`}
          className="h-9 text-sm pr-10 font-sans"
        />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => ctx.toggleSecretVisibility(fieldKey, hasStored)}
          disabled={isRevealing}
          data-testid={`secret-toggle-${fieldKey}`}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 inline-flex items-center justify-center rounded p-1 text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer disabled:opacity-50"
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
          title={visible ? "Hide password" : "Show password"}
        >
          {isRevealing ? (
            <Loader2 className="size-4 animate-spin" />
          ) : visible ? (
            <EyeOff className="size-4" />
          ) : (
            <Eye className="size-4" />
          )}
        </button>
      </div>
    </div>
  );
}

function getOAuthBackendOrigin() {
  return getCanonicalPublicOrigin();
}

function isSecretSet(val: any): boolean {
  return Boolean(val && typeof val === "object" && val.set === true);
}

function hasSecretDecryptError(val: any): boolean {
  return Boolean(val && typeof val === "object" && val.decryptFailed === true);
}

function isSecretReadable(val: any): boolean {
  return isSecretSet(val) && !hasSecretDecryptError(val);
}

const WIDE_BRAND_INTEGRATION_IDS = new Set<PlatformIntegrationId>([
  "r2",
  "s3",
  "sms",
  "oauth-zoho",
]);

function renderProviderBrandIcon(id: PlatformIntegrationId) {
  switch (id) {
    case "smtp":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="SMTP Server">
          <rect x="2" y="4" width="20" height="16" rx="3.5" fill="#0284C7" />
          <path d="M3.8 6.5L12 12.6L20.2 6.5" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "resend":
      return (
        <img src="/addons-icons/resend.svg" alt="Resend" width={24} height={24} className="size-6 object-contain dark:invert" />
      );
    case "razorpay":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Razorpay">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#072654" />
          <path d="M14.9 6L11.4 13.1L14.1 13.1L12.1 18.5L17.8 6H14.9Z" fill="#3395FF" />
          <path d="M10.4 11.2L6.8 18.5H10.2L12.7 13.1L10.4 11.2Z" fill="#ffffff" />
        </svg>
      );
    case "paypal":
      return (
        <img src="/addons-icons/paypal.svg" alt="PayPal" width={24} height={24} className="size-6 object-contain" />
      );
    case "stripe":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Stripe">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#635BFF" />
          <path d="M11.3 9.7c0-.7.58-1 1.53-1 1.37 0 3.1.42 4.47 1.16V6.43c-1.5-.6-2.98-.83-4.47-.83-3.65 0-6.08 1.91-6.08 5.1 0 4.98 6.86 4.18 6.86 6.33 0 .83-.72 1.1-1.73 1.1-1.5 0-3.42-.62-4.94-1.45v3.48c1.68.72 3.38 1.04 4.94 1.04 3.74 0 6.32-1.85 6.32-5.08 0-5.38-6.9-4.42-6.9-6.42z" fill="#ffffff" />
        </svg>
      );
    case "r2":
      return (
        <img src="/addons-icons/Cloudflare Logo - Colored.svg" alt="Cloudflare R2" className="w-full h-full object-contain" />
      );
    case "s3":
      return (
        <>
          <img src="/addons-icons/AWS Logo.svg" alt="AWS S3" className="w-full h-full object-contain dark:hidden" />
          <img src="/addons-icons/AWS Logo - light.svg" alt="AWS S3" className="w-full h-full object-contain hidden dark:block" />
        </>
      );
    case "gcs":
      return (
        <img src="/addons-icons/google_cloud_platform.svg" alt="Google Cloud Storage" className="w-full h-full object-contain" />
      );
    case "sms":
      return (
        <img src="/addons-icons/Twilio Logo.svg" alt="Twilio / SMS Gateway" className="w-full h-full object-contain" />
      );
    case "whatsapp-embedded-signup":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Meta Embedded Signup">
          <rect x="2" y="2" width="20" height="20" rx="5.5" fill="#0866FF" />
          <path
            d="M7.6 15.2c-1.5 0-2.6-1.3-2.6-3.1 0-1.9 1.2-3.3 2.8-3.3 1.4 0 2.5 1.1 3.7 2.8l.5.7.5-.7c1.2-1.7 2.3-2.8 3.7-2.8 1.6 0 2.8 1.4 2.8 3.3 0 1.8-1.1 3.1-2.6 3.1-1.3 0-2.3-.9-3.6-2.7l-.8-1.1-.8 1.1c-1.3 1.8-2.3 2.7-3.6 2.7z"
            stroke="#ffffff"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "whatsapp":
      return (
        <img src="/addons-icons/Whatsapp.png" alt="WhatsApp Business" className="w-full h-full object-contain" />
      );
    case "oauth-google-auth":
      return (
        <img src="/addons-icons/SignInWithGoogle.png" alt="Google Auth" className="w-full h-full object-contain" />
      );
    case "oauth-google-mail":
      return (
        <img src="/addons-icons/google_mail.svg" alt="Google Mail" className="w-full h-full object-contain" />
      );
    case "prod-google-slides":
      return (
        <img src="/addons-icons/GoogleSlides.png" alt="Google Slides" className="w-full h-full object-contain" />
      );
    case "prod-google-sheets":
      return (
        <img src="/addons-icons/GoogleSheet.png" alt="Google Sheets" className="w-full h-full object-contain" />
      );
    case "prod-google-calendar":
      return (
        <img src="/addons-icons/GoogleCalendar.png" alt="Google Calendar" className="w-full h-full object-contain" />
      );
    case "prod-google-forms":
      return (
        <img src="/addons-icons/GoogleForm.png" alt="Google Forms" className="w-full h-full object-contain" />
      );
    case "prod-google-docs":
      return (
        <img src="/addons-icons/GoogleDocs.png" alt="Google Docs" className="w-full h-full object-contain" />
      );
    case "prod-google-meet":
      return (
        <img src="/addons-icons/GoogleMeet.png" alt="Google Meet" className="w-full h-full object-contain" />
      );
    case "oauth-microsoft-auth":
      return (
        <img src="/addons-icons/SignInWithMicrosoft.png" alt="Microsoft Auth" className="w-full h-full object-contain" />
      );
    case "oauth-microsoft-mail":
      return (
        <img src="/addons-icons/OutlookMail.png" alt="Microsoft Mail (Outlook)" className="w-full h-full object-contain" />
      );
    case "prod-onenote":
      return (
        <img src="/addons-icons/OneNote.png" alt="Microsoft OneNote" className="w-full h-full object-contain" />
      );
    case "prod-outlook-calendar":
      return (
        <img src="/addons-icons/OutlookCalendar.png" alt="Outlook Calendar" className="w-full h-full object-contain" />
      );
    case "prod-zoom-meeting":
      return (
        <img src="/addons-icons/ZoomMeeting.png" alt="Zoom Meeting" className="w-full h-full object-contain" />
      );
    case "prod-zoho-meeting":
      return (
        <img src="/addons-icons/ZohoMeeting.png" alt="Zoho Meeting" className="w-full h-full object-contain" />
      );
    case "prod-microsoft-teams":
      return (
        <img src="/addons-icons/MicrosoftTeams.svg" alt="Microsoft Teams" className="w-full h-full object-contain" />
      );
    case "oauth-apple":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="#0F172A" className="dark:fill-white" aria-label="Apple">
          <path d="M16.36 12.63c-.02-2.1 1.72-3.11 1.8-3.16-.98-1.44-2.51-1.63-3.05-1.66-1.29-.13-2.53.76-3.19.76-.66 0-1.67-.74-2.75-.72-1.41.02-2.72.82-3.45 2.09-1.48 2.56-.38 6.35 1.05 8.43.7 1.02 1.54 2.16 2.64 2.12 1.06-.04 1.46-.68 2.75-.68 1.28 0 1.64.68 2.76.66 1.14-.02 1.86-1.03 2.55-2.05.81-1.18 1.14-2.32 1.16-2.38-.03-.01-2.25-.86-2.27-3.41zM14.27 6.39c.58-.71.97-1.69.86-2.67-.84.03-1.85.56-2.45 1.26-.53.61-.99 1.61-.87 2.57.93.07 1.88-.47 2.46-1.16z" />
        </svg>
      );
    case "oauth-linkedin":
      return (
        <img src="/addons-icons/linkedin.svg" alt="LinkedIn" width={24} height={24} className="size-6 object-contain" />
      );
    case "oauth-facebook":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Facebook">
          <circle cx="12" cy="12" r="10.5" fill="#1877F2" />
          <path d="M15.4 15.2l.45-2.9h-2.8v-1.88c0-.79.39-1.57 1.64-1.57h1.27V6.38s-1.15-.2-2.25-.2c-2.3 0-3.8 1.39-3.8 3.92v2.2H7.3v2.9h2.61v7.05a10.4 10.4 0 0 0 3.14 0V15.2h2.35z" fill="#ffffff" />
        </svg>
      );
    case "oauth-zoho":
      return (
        <img src="/addons-icons/Zoho Mail Logo - Colored - zonalogo.com.svg" alt="Zoho Mail" className="w-full h-full object-contain" />
      );
    case "icloud-mail":
      return (
        <img src="/addons-icons/ICloud.svg" alt="iCloud Mail" className="w-full h-full object-contain" />
      );
    case "oauth-github":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="#0f172a" className="dark:fill-white" aria-label="GitHub">
          <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
        </svg>
      );
    case "pusher":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Pusher">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#300D4F" />
          <path d="M8.2 17.5V6.5h4.3c2.4 0 3.9 1.3 3.9 3.5s-1.5 3.6-3.9 3.6h-2v3.9H8.2zm2.3-5.9h1.8c1.1 0 1.8-.6 1.8-1.6 0-1-.7-1.5-1.8-1.5h-1.8v3.1z" fill="#ffffff" />
          <circle cx="16.5" cy="16.5" r="1.7" fill="#5CE1E6" />
        </svg>
      );
    case "firebase":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Firebase">
          <path d="M5.5 18.2L7.7 4.4c.1-.5.8-.7 1.1-.2l2.7 5-6 9z" fill="#FFA000" />
          <path d="M18.5 18.2L16.7 7.6c-.1-.5-.7-.7-1.1-.3L5.5 18.2l5.8 3.2c.4.2 1 .2 1.4 0l5.8-3.2z" fill="#FFCA28" />
          <path d="M11.5 9.2l-2.3-4.3c-.2-.4-.8-.3-.9.2L5.5 18.2l6-9z" fill="#F57C00" opacity="0.85" />
        </svg>
      );
  }
}

export function PlatformIntegrationsStudio() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const [category, setCategory] = useState<CategoryId>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [search, setSearch] = useState("");
  const [activeId, setActiveId] = useState<PlatformIntegrationId | null>(null);

  // Per-modal working form state & UI helpers
  const [draft, setDraft] = useState<Record<string, any>>({});
  const [showSecrets, setShowSecrets] = useState<Record<string, boolean>>({});
  const [revealingSecrets, setRevealingSecrets] = useState<Record<string, boolean>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isPublishingIcloud, setIsPublishingIcloud] = useState(false);
  const [showIcloudTestPassword, setShowIcloudTestPassword] = useState(false);
  const [testBanner, setTestBanner] = useState<{ status: "idle" | "success" | "failed"; message: string; latencyMs?: number }>({
    status: "idle",
    message: "",
  });
  const [copiedCallback, setCopiedCallback] = useState(false);
  const [copiedVerifyToken, setCopiedVerifyToken] = useState(false);
  const [copiedFieldKey, setCopiedFieldKey] = useState<string | null>(null);
  const [whatsappModalMode, setWhatsappModalMode] = useState<"embedded" | "manual">("embedded");
  const [liveWhatsAppStatus, setLiveWhatsAppStatus] = useState<{
    platformReady: boolean;
    connected: boolean;
    mode: "embedded_signup" | "manual_token" | "sandbox";
  } | null>(null);

  const handleLiveWhatsAppStatus = useCallback(
    (info: { platformReady: boolean; connected: boolean; mode: "embedded_signup" | "manual_token" | "sandbox" }) => {
      setLiveWhatsAppStatus((prev) =>
        prev &&
        prev.platformReady === info.platformReady &&
        prev.connected === info.connected &&
        prev.mode === info.mode
          ? prev
          : info
      );
    },
    []
  );

  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, string>>({});

  // Load all canonical PLATFORM settings groups in a single batched request (avoids DB pool contention)
  const { data: groups, isLoading, isFetching, isError: isGroupsError, error: groupsError, refetch } = useQuery({
    queryKey: ["super-platform-integrations-all"],
    staleTime: 0,
    refetchOnWindowFocus: true,
    retry: 1,
    queryFn: async () => {
      const groupKeys = ["email", "payments", "storage", "messaging", "oauth", "pusher", "firebase"] as const;
      try {
        const res: any = await api.get(`/v1/settings/PLATFORM/batch?groups=${groupKeys.join(",")}`);
        const payload = res?.groups || res?.data?.groups;
        if (payload && typeof payload === "object") {
          return {
            email: payload.email?.values || {},
            payments: payload.payments?.values || {},
            storage: payload.storage?.values || {},
            messaging: payload.messaging?.values || {},
            oauth: payload.oauth?.values || {},
            pusher: payload.pusher?.values || {},
            firebase: payload.firebase?.values || {},
          };
        }
      } catch {
        // Fallback to sequential-chunked fetch if /batch is unavailable during rolling deploys
      }
      const out: Record<string, Record<string, any>> = {};
      for (const k of groupKeys) {
        out[k] = await api.get(`/v1/settings/PLATFORM/${k}`).then((r: any) => r?.values || {}).catch(() => ({}));
      }
      return {
        email: out.email || {},
        payments: out.payments || {},
        storage: out.storage || {},
        messaging: out.messaging || {},
        oauth: out.oauth || {},
        pusher: out.pusher || {},
        firebase: out.firebase || {},
      };
    },
  });

  // Load productivity OAuth central credentials & digital wallet status
  const {
    data: prodData,
    isFetching: isFetchingProd,
    isError: isProdError,
    refetch: refetchProd,
  } = useQuery({
    queryKey: ["super-platform-productivity-oauth"],
    staleTime: 20_000,
    queryFn: async () => {
      const res: any = await api.get("/integrations/productivity/platform");
      const unwrapped = res?.data || res || {};
      return {
        defaultCallbackBaseUrl: unwrapped.defaultCallbackBaseUrl || "https://masterhrms.com",
        googleCloud: unwrapped.googleCloud || null,
        platform: unwrapped.platform || {},
      };
    },
  });

  const {
    data: walletData,
    isFetching: isFetchingWallet,
    isError: isWalletError,
    refetch: refetchWallet,
  } = useQuery({
    queryKey: ["super-platform-digital-wallet"],
    staleTime: 20_000,
    queryFn: async () => {
      const res: any = await api.get("/super/integrations/digital-wallet");
      return res?.data || res || null;
    },
  });

  const {
    data: icloudData,
    refetch: refetchIcloud,
  } = useQuery({
    queryKey: ["super-platform-icloud-mail"],
    staleTime: 15_000,
    queryFn: async () => {
      const res: any = await api.get("/super/integrations/icloud-mail");
      return res?.data || res || null;
    },
  });

  // Compute live status & subtitle metadata for each card
  const statusMap = useMemo(() => {
    const g = groups || { email: {}, payments: {}, storage: {}, messaging: {}, oauth: {}, pusher: {}, firebase: {} };
    const p = prodData?.platform || {};
    const activeEmail = String(g.email["email.provider_type"] || "smtp").toLowerCase();
    const activeStorage = String(g.storage["storage.provider"] || "local").toLowerCase();

    const make = (configured: boolean, active: boolean, meta: string, badge?: string) => ({
      configured,
      active,
      meta,
      badge,
    });

    const googleAuthConfigured =
      Boolean(g.oauth["oauth.google_client_id"]) && isSecretReadable(g.oauth["oauth.google_client_secret"]);
    const googleAuthActive = Boolean(g.oauth["oauth.google_enabled"]) && googleAuthConfigured;
    const googleDecryptError = hasSecretDecryptError(g.oauth["oauth.google_client_secret"]);

    const msConfigured =
      Boolean(g.oauth["oauth.microsoft_client_id"]) && isSecretReadable(g.oauth["oauth.microsoft_client_secret"]);
    const msActive = Boolean(g.oauth["oauth.microsoft_enabled"]) && msConfigured;
    const msDecryptError = hasSecretDecryptError(g.oauth["oauth.microsoft_client_secret"]);

    const makeProdStatus = (appId: ProductivityCatalogId) => {
      const meta = PRODUCTIVITY_APP_META[appId];
      const remote = p?.[meta.vendor];
      const configured = Boolean(remote?.configured);
      const active = Boolean(remote?.ready);
      return make(
        configured,
        active,
        active
          ? meta.vendor === "zoom"
            ? "Zoom OAuth App · Ready"
            : meta.vendor === "zoho"
              ? "Zoho Meeting OAuth · Ready"
              : `Shared ${meta.vendor === "google" ? "Google" : "Azure"} App · Ready`
          : configured
          ? "Saved (Disabled)"
          : "Not configured",
      );
    };

    return {
      smtp: make(
        Boolean(g.email["email.smtp_host"]),
        activeEmail !== "resend" && Boolean(g.email["email.smtp_host"]),
        g.email["email.smtp_host"] ? `${g.email["email.smtp_host"]}:${g.email["email.smtp_port"] || 587}` : "Not configured",
        activeEmail !== "resend" ? "Active Driver" : undefined
      ),
      resend: make(
        isSecretSet(g.email["email.resend_api_key"]),
        activeEmail === "resend" && isSecretSet(g.email["email.resend_api_key"]),
        g.email["email.resend_from_email"] || (isSecretSet(g.email["email.resend_api_key"]) ? "API key stored" : "Not configured"),
        activeEmail === "resend" ? "Active Driver" : undefined
      ),
      razorpay: make(
        Boolean(g.payments["payments.razorpay_key_id"]) && isSecretSet(g.payments["payments.razorpay_key_secret"]),
        Boolean(g.payments["payments.razorpay_enabled"]),
        g.payments["payments.razorpay_key_id"]
          ? `${String(g.payments["payments.razorpay_key_id"]).slice(0, 14)}… (${g.payments["payments.razorpay_mode"] || "sandbox"})`
          : "Not configured",
        g.payments["payments.razorpay_enabled"] ? String(g.payments["payments.razorpay_mode"] || "sandbox").toUpperCase() : undefined
      ),
      paypal: make(
        Boolean(g.payments["payments.paypal_client_id"]) && isSecretSet(g.payments["payments.paypal_secret"]),
        Boolean(g.payments["payments.paypal_enabled"]),
        g.payments["payments.paypal_client_id"]
          ? `Mode: ${g.payments["payments.paypal_mode"] || "sandbox"}`
          : "Not configured"
      ),
      stripe: make(
        Boolean(g.payments["payments.stripe_publishable_key"]) && isSecretSet(g.payments["payments.stripe_secret_key"]),
        Boolean(g.payments["payments.stripe_enabled"]),
        g.payments["payments.stripe_publishable_key"]
          ? `${String(g.payments["payments.stripe_publishable_key"]).slice(0, 14)}…`
          : "Not configured"
      ),
      r2: make(
        Boolean(g.storage["storage.r2_account_id"] || g.storage["storage.s3_bucket"]),
        activeStorage === "r2",
        g.storage["storage.s3_bucket"]
          ? `Bucket: ${g.storage["storage.s3_bucket"]} (${g.storage["storage.r2_location"] || "APAC"})`
          : "Not configured",
        activeStorage === "r2" ? "Active Driver" : undefined
      ),
      s3: make(
        Boolean(g.storage["storage.aws_s3_bucket"]) && Boolean(g.storage["storage.aws_s3_access_key"]),
        activeStorage === "s3",
        g.storage["storage.aws_s3_bucket"]
          ? `Bucket: ${g.storage["storage.aws_s3_bucket"]} (${g.storage["storage.aws_s3_region"] || "ap-south-1"})`
          : "Not configured",
        activeStorage === "s3" ? "Active Driver" : undefined
      ),
      gcs: make(
        Boolean(g.storage["storage.gcs_bucket"]) && isSecretSet(g.storage["storage.gcs_service_account_json"]),
        activeStorage === "gcs",
        g.storage["storage.gcs_bucket"]
          ? `Bucket: ${g.storage["storage.gcs_bucket"]} (${g.storage["storage.gcs_project_id"] || "GCP"})`
          : "Not configured",
        activeStorage === "gcs" ? "Active Driver" : undefined
      ),
      sms: make(
        isSecretSet(g.messaging["messaging.sms_api_key"]) || g.messaging["messaging.sms_provider"] === "mock-sandbox",
        Boolean(g.messaging["messaging.sms_enabled"]),
        g.messaging["messaging.sms_provider"]
          ? `Provider: ${String(g.messaging["messaging.sms_provider"]).toUpperCase()} (${g.messaging["messaging.sms_sender_id"] || "MHRMS"})`
          : "Not configured"
      ),
      "whatsapp-embedded-signup": make(
        Boolean(g.messaging["messaging.whatsapp_meta_app_id"]) &&
          Boolean(g.messaging["messaging.whatsapp_embedded_signup_config_id"]) &&
          isSecretSet(g.messaging["messaging.whatsapp_app_secret"]),
        g.messaging["messaging.whatsapp_embedded_signup_enabled"] !== false &&
          Boolean(g.messaging["messaging.whatsapp_meta_app_id"]) &&
          Boolean(g.messaging["messaging.whatsapp_embedded_signup_config_id"]) &&
          isSecretSet(g.messaging["messaging.whatsapp_app_secret"]),
        g.messaging["messaging.whatsapp_meta_app_id"]
          ? `App ID: ${g.messaging["messaging.whatsapp_meta_app_id"]}${g.messaging["messaging.whatsapp_embedded_signup_config_id"] ? ` · Config ${String(g.messaging["messaging.whatsapp_embedded_signup_config_id"]).slice(0, 10)}…` : ""}`
          : "Not configured"
      ),
      whatsapp: make(
        Boolean(g.messaging["messaging.whatsapp_phone_number_id"]) && isSecretSet(g.messaging["messaging.whatsapp_access_token"]),
        Boolean(g.messaging["messaging.whatsapp_enabled"]) &&
          Boolean(g.messaging["messaging.whatsapp_phone_number_id"]) &&
          isSecretSet(g.messaging["messaging.whatsapp_access_token"]),
        g.messaging["messaging.whatsapp_phone_number_id"]
          ? `Phone ID: ${g.messaging["messaging.whatsapp_phone_number_id"]}`
          : "Not connected"
      ),
      "oauth-google-auth": make(
        googleAuthConfigured,
        googleAuthActive,
        googleDecryptError
          ? "Secret key mismatch — re-enter secret"
          : g.oauth["oauth.google_client_id"]
          ? `SSO · ${String(g.oauth["oauth.google_client_id"]).slice(0, 18)}…`
          : "Not configured",
        googleDecryptError ? "Key Mismatch" : undefined
      ),
      "oauth-google-mail": make(
        googleAuthConfigured,
        googleAuthActive,
        googleDecryptError
          ? "Secret key mismatch — re-enter secret"
          : g.oauth["oauth.google_client_id"]
          ? `Gmail OAuth · ${String(g.oauth["oauth.google_client_id"]).slice(0, 16)}…`
          : "Not configured",
        googleDecryptError ? "Key Mismatch" : undefined
      ),
      "prod-google-slides": makeProdStatus("prod-google-slides"),
      "prod-google-sheets": makeProdStatus("prod-google-sheets"),
      "prod-google-calendar": makeProdStatus("prod-google-calendar"),
      "prod-google-forms": makeProdStatus("prod-google-forms"),
      "prod-google-docs": makeProdStatus("prod-google-docs"),
      "prod-google-meet": makeProdStatus("prod-google-meet"),
      "oauth-microsoft-auth": make(
        msConfigured,
        msActive,
        msDecryptError
          ? "Secret key mismatch — re-enter secret"
          : g.oauth["oauth.microsoft_client_id"]
          ? `Entra SSO · Tenant: ${g.oauth["oauth.microsoft_tenant_id"] || "common"}`
          : "Not configured",
        msDecryptError ? "Key Mismatch" : undefined
      ),
      "oauth-microsoft-mail": make(
        msConfigured,
        msActive,
        msDecryptError
          ? "Secret key mismatch — re-enter secret"
          : g.oauth["oauth.microsoft_client_id"]
          ? `Outlook Graph · Tenant: ${g.oauth["oauth.microsoft_tenant_id"] || "common"}`
          : "Not configured",
        msDecryptError ? "Key Mismatch" : undefined
      ),
      "prod-onenote": makeProdStatus("prod-onenote"),
      "prod-outlook-calendar": makeProdStatus("prod-outlook-calendar"),
      "prod-microsoft-teams": makeProdStatus("prod-microsoft-teams"),
      "prod-zoho-meeting": makeProdStatus("prod-zoho-meeting"),
      "prod-zoom-meeting": makeProdStatus("prod-zoom-meeting"),
      "oauth-apple": make(
        Boolean(g.oauth["oauth.apple_client_id"]) && isSecretSet(g.oauth["oauth.apple_private_key"]),
        Boolean(g.oauth["oauth.apple_enabled"]),
        g.oauth["oauth.apple_client_id"] || "Not configured"
      ),
      "oauth-linkedin": make(
        Boolean(g.oauth["oauth.linkedin_client_id"]) && isSecretSet(g.oauth["oauth.linkedin_client_secret"]),
        Boolean(g.oauth["oauth.linkedin_enabled"]),
        g.oauth["oauth.linkedin_client_id"] || "Not configured"
      ),
      "oauth-facebook": make(
        Boolean(g.oauth["oauth.facebook_app_id"]) && isSecretSet(g.oauth["oauth.facebook_app_secret"]),
        Boolean(g.oauth["oauth.facebook_enabled"]),
        g.oauth["oauth.facebook_app_id"] || "Not configured"
      ),
      "oauth-zoho": make(
        Boolean(g.oauth["oauth.zoho_client_id"]) && isSecretReadable(g.oauth["oauth.zoho_client_secret"]),
        Boolean(g.oauth["oauth.zoho_enabled"]) &&
          Boolean(g.oauth["oauth.zoho_client_id"]) &&
          isSecretReadable(g.oauth["oauth.zoho_client_secret"]),
        hasSecretDecryptError(g.oauth["oauth.zoho_client_secret"])
          ? "Secret key mismatch — re-enter secret"
          : g.oauth["oauth.zoho_client_id"]
          ? `Region: .${g.oauth["oauth.zoho_region"] || "in"}`
          : "Not configured",
        hasSecretDecryptError(g.oauth["oauth.zoho_client_secret"]) ? "Key Mismatch" : undefined
      ),
      "icloud-mail": make(
        Boolean(icloudData?.configured ?? true),
        Boolean(icloudData?.published && icloudData?.enabled),
        icloudData?.published
          ? `Published · ${icloudData?.incomingHost || "imap.mail.me.com"}:${icloudData?.incomingPort || 993}`
          : `Pre-Booking · ${icloudData?.incomingHost || "imap.mail.me.com"}:${icloudData?.incomingPort || 993}`,
        icloudData?.published ? "Published" : "Pre-Booking"
      ),
      "oauth-github": make(
        Boolean(g.oauth["oauth.github_client_id"]) && isSecretSet(g.oauth["oauth.github_client_secret"]),
        Boolean(g.oauth["oauth.github_enabled"]),
        g.oauth["oauth.github_client_id"] || "Not configured"
      ),
      pusher: make(
        Boolean(g.pusher["pusher.app_id"]) && Boolean(g.pusher["pusher.key"]),
        Boolean(g.pusher["pusher.enabled"]),
        g.pusher["pusher.app_id"]
          ? `App #${g.pusher["pusher.app_id"]} · Cluster ${g.pusher["pusher.cluster"] || "ap2"}`
          : "Not configured"
      ),
      firebase: make(
        Boolean(g.firebase["firebase.project_id"]) && Boolean(g.firebase["firebase.api_key"]),
        Boolean(g.firebase["firebase.enabled"]),
        g.firebase["firebase.project_id"]
          ? `Project: ${g.firebase["firebase.project_id"]}`
          : "Not configured"
      ),
    } as Record<PlatformIntegrationId, { configured: boolean; active: boolean; meta: string; badge?: string }>;
  }, [groups, prodData, icloudData]);

  // Open deep-linked category or focus integration from query params (e.g. redirected from /super/settings)
  useEffect(() => {
    const cat = searchParams?.get("category") as CategoryId | null;
    if (cat && CATEGORIES.some((c) => c.id === cat)) {
      setCategory(cat);
    }
    const rawFocus = searchParams?.get("focus");
    const mappedFocus = (
      rawFocus === "oauth-google"
        ? "oauth-google-auth"
        : rawFocus === "oauth-microsoft"
        ? "oauth-microsoft-auth"
        : rawFocus
    ) as PlatformIntegrationId | null;
    if (mappedFocus && groups && CATALOG.some((c) => c.id === mappedFocus)) {
      openIntegration(mappedFocus);
    }
  }, [searchParams, Boolean(groups), Boolean(prodData)]);

  function openIntegration(id: PlatformIntegrationId) {
    const g = groups || { email: {}, payments: {}, storage: {}, messaging: {}, oauth: {}, pusher: {}, firebase: {} };
    setTestBanner({ status: "idle", message: "" });
    setShowSecrets({});
    setRevealingSecrets({});
    setCopiedCallback(false);

    if (id === "smtp") {
      setDraft({
        setActiveDriver: String(g.email["email.provider_type"] || "smtp").toLowerCase() !== "resend",
        host: String(g.email["email.smtp_host"] || ""),
        port: String(g.email["email.smtp_port"] || "587"),
        encryption: String(g.email["email.smtp_encryption"] || "tls"),
        user: String(g.email["email.smtp_user"] || ""),
        pass: isSecretSet(g.email["email.smtp_password"]) ? MASK : "",
        hasPass: isSecretSet(g.email["email.smtp_password"]),
        fromName: String(g.email["email.from_name"] || "Master HRMS"),
        fromEmail: String(g.email["email.from_email"] || ""),
        replyTo: String(g.email["email.reply_to"] || ""),
        ignoreTls: Boolean(g.email["email.ignore_tls"]),
        testEmail: "",
      });
    } else if (id === "resend") {
      setDraft({
        setActiveDriver: String(g.email["email.provider_type"] || "smtp").toLowerCase() === "resend",
        enabled: Boolean(g.email["email.resend_enabled"]),
        apiKey: isSecretSet(g.email["email.resend_api_key"]) ? MASK : "",
        hasApiKey: isSecretSet(g.email["email.resend_api_key"]),
        fromName: String(g.email["email.resend_from_name"] || g.email["email.from_name"] || "Master HRMS"),
        fromEmail: String(g.email["email.resend_from_email"] || ""),
        replyTo: String(g.email["email.resend_reply_to"] || ""),
        testEmail: "",
      });
    } else if (id === "razorpay") {
      setDraft({
        enabled: Boolean(g.payments["payments.razorpay_enabled"]),
        mode: String(g.payments["payments.razorpay_mode"] || "sandbox"),
        keyId: String(g.payments["payments.razorpay_key_id"] || ""),
        keySecret: isSecretSet(g.payments["payments.razorpay_key_secret"]) ? MASK : "",
        hasSecret: isSecretSet(g.payments["payments.razorpay_key_secret"]),
        webhookSecret: isSecretSet(g.payments["payments.razorpay_webhook_secret"]) ? MASK : "",
        hasWebhookSecret: isSecretSet(g.payments["payments.razorpay_webhook_secret"]),
      });
    } else if (id === "paypal") {
      setDraft({
        enabled: Boolean(g.payments["payments.paypal_enabled"]),
        mode: String(g.payments["payments.paypal_mode"] || "sandbox"),
        clientId: String(g.payments["payments.paypal_client_id"] || ""),
        secret: isSecretSet(g.payments["payments.paypal_secret"]) ? MASK : "",
        hasSecret: isSecretSet(g.payments["payments.paypal_secret"]),
      });
    } else if (id === "stripe") {
      setDraft({
        enabled: Boolean(g.payments["payments.stripe_enabled"]),
        publishableKey: String(g.payments["payments.stripe_publishable_key"] || ""),
        secretKey: isSecretSet(g.payments["payments.stripe_secret_key"]) ? MASK : "",
        hasSecret: isSecretSet(g.payments["payments.stripe_secret_key"]),
        webhookSecret: isSecretSet(g.payments["payments.stripe_webhook_secret"]) ? MASK : "",
        hasWebhookSecret: isSecretSet(g.payments["payments.stripe_webhook_secret"]),
      });
    } else if (id === "r2") {
      setDraft({
        setActiveDriver: String(g.storage["storage.provider"] || "local") === "r2",
        accountId: String(g.storage["storage.r2_account_id"] || ""),
        bucket: String(g.storage["storage.s3_bucket"] || "masterhrms"),
        location: String(g.storage["storage.r2_location"] || "APAC"),
        endpoint: String(g.storage["storage.s3_endpoint"] || ""),
        catalogUrl: String(g.storage["storage.r2_catalog_url"] || ""),
        warehouseName: String(g.storage["storage.r2_warehouse_name"] || ""),
        publicUrl: String(g.storage["storage.r2_public_url"] || ""),
        accessKey: String(g.storage["storage.s3_access_key"] || ""),
        secretKey: isSecretSet(g.storage["storage.s3_secret_key"]) ? MASK : "",
        hasSecret: isSecretSet(g.storage["storage.s3_secret_key"]),
        cfApiToken: isSecretSet(g.storage["storage.r2_cf_api_token"]) ? MASK : "",
        hasCfToken: isSecretSet(g.storage["storage.r2_cf_api_token"]),
        isolationMode: String(g.storage["storage.r2_isolation_mode"] || "dedicated_bucket"),
        bucketPrefix: String(g.storage["storage.r2_bucket_prefix"] || "masterhrms"),
        autoProvision: g.storage["storage.r2_auto_provision"] !== false,
      });
    } else if (id === "s3") {
      setDraft({
        setActiveDriver: String(g.storage["storage.provider"] || "local") === "s3",
        bucket: String(g.storage["storage.aws_s3_bucket"] || ""),
        region: String(g.storage["storage.aws_s3_region"] || "ap-south-1"),
        endpoint: String(g.storage["storage.aws_s3_endpoint"] || ""),
        accessKey: String(g.storage["storage.aws_s3_access_key"] || ""),
        secretKey: isSecretSet(g.storage["storage.aws_s3_secret_key"]) ? MASK : "",
        hasSecret: isSecretSet(g.storage["storage.aws_s3_secret_key"]),
      });
    } else if (id === "gcs") {
      setDraft({
        setActiveDriver: String(g.storage["storage.provider"] || "local") === "gcs",
        bucket: String(g.storage["storage.gcs_bucket"] || ""),
        projectId: String(g.storage["storage.gcs_project_id"] || ""),
        serviceAccountJson: isSecretSet(g.storage["storage.gcs_service_account_json"]) ? MASK : "",
        hasSecret: isSecretSet(g.storage["storage.gcs_service_account_json"]),
      });
    } else if (id === "sms") {
      setDraft({
        enabled: g.messaging["messaging.sms_enabled"] !== false,
        provider: String(g.messaging["messaging.sms_provider"] || "fast2sms"),
        senderId: String(g.messaging["messaging.sms_sender_id"] || "MHRMS"),
        apiKey: isSecretSet(g.messaging["messaging.sms_api_key"]) ? MASK : "",
        hasKey: isSecretSet(g.messaging["messaging.sms_api_key"]),
      });
    } else if (id === "whatsapp-embedded-signup") {
      const publicOrigin = getCanonicalPublicOrigin();
      setDraft({
        embeddedSignupEnabled: g.messaging["messaging.whatsapp_embedded_signup_enabled"] !== false,
        metaAppId: String(g.messaging["messaging.whatsapp_meta_app_id"] || ""),
        embeddedSignupConfigId: String(g.messaging["messaging.whatsapp_embedded_signup_config_id"] || ""),
        appSecret: isSecretSet(g.messaging["messaging.whatsapp_app_secret"]) ? MASK : "",
        hasAppSecret: isSecretSet(g.messaging["messaging.whatsapp_app_secret"]),
        verifyToken: String(g.messaging["messaging.whatsapp_verify_token"] || "masterhrms-wa-verify"),
        prodOAuthCallback: `${publicOrigin}/api/public/whatsapp-ess/embedded-signup-callback`,
        prodWebhookUrl: `${publicOrigin}/api/public/whatsapp-ess/webhook`,
      });
    } else if (id === "whatsapp") {
      const metaInfo = (g.messaging["messaging.whatsapp_embedded_signup_meta"] || {}) as Record<string, any>;
      const hasDirectManualOnly =
        Boolean(g.messaging["messaging.whatsapp_phone_number_id"]) &&
        isSecretSet(g.messaging["messaging.whatsapp_access_token"]) &&
        metaInfo?.mode === "manual_token";
      // Embedded Signup opens 1st by default; Manual Integration is the 2nd tab
      setWhatsappModalMode(hasDirectManualOnly ? "manual" : "embedded");
      setDraft({
        enabled: Boolean(g.messaging["messaging.whatsapp_enabled"]),
        phoneNumberId: String(g.messaging["messaging.whatsapp_phone_number_id"] || ""),
        wabaId: String(g.messaging["messaging.whatsapp_business_account_id"] || ""),
        accessToken: isSecretSet(g.messaging["messaging.whatsapp_access_token"]) ? MASK : "",
        hasToken: isSecretSet(g.messaging["messaging.whatsapp_access_token"]),
        verifyToken: String(g.messaging["messaging.whatsapp_verify_token"] || "masterhrms-wa-verify"),
        defaultTemplate: String(g.messaging["messaging.whatsapp_default_template"] || "hello_world"),
        templateLanguage: String(g.messaging["messaging.whatsapp_template_language"] || "en_US"),
        callbackUrl: `${getOAuthBackendOrigin()}/api/public/whatsapp-ess/webhook`,
        testPhone: "",
      });
    } else if (id === "oauth-google-auth" || id === "oauth-google-mail") {
      setDraft({
        enabled: Boolean(g.oauth["oauth.google_enabled"]),
        clientId: String(g.oauth["oauth.google_client_id"] || ""),
        clientSecret: isSecretReadable(g.oauth["oauth.google_client_secret"]) ? MASK : "",
        hasSecret: isSecretSet(g.oauth["oauth.google_client_secret"]),
        secretDecryptError: hasSecretDecryptError(g.oauth["oauth.google_client_secret"]),
        callbackUrl:
          id === "oauth-google-mail"
            ? `${getOAuthBackendOrigin()}/api/oauth/mail/google/callback`
            : `${getOAuthBackendOrigin()}/api/auth/oauth/google/callback`,
      });
    } else if (id === "oauth-apple") {
      setDraft({
        enabled: Boolean(g.oauth["oauth.apple_enabled"]),
        clientId: String(g.oauth["oauth.apple_client_id"] || ""),
        teamId: String(g.oauth["oauth.apple_team_id"] || ""),
        keyId: String(g.oauth["oauth.apple_key_id"] || ""),
        privateKey: isSecretSet(g.oauth["oauth.apple_private_key"]) ? MASK : "",
        hasSecret: isSecretSet(g.oauth["oauth.apple_private_key"]),
        callbackUrl: `${getOAuthBackendOrigin()}/api/auth/oauth/apple/callback`,
      });
    } else if (id === "oauth-linkedin") {
      setDraft({
        enabled: Boolean(g.oauth["oauth.linkedin_enabled"]),
        clientId: String(g.oauth["oauth.linkedin_client_id"] || ""),
        clientSecret: isSecretSet(g.oauth["oauth.linkedin_client_secret"]) ? MASK : "",
        hasSecret: isSecretSet(g.oauth["oauth.linkedin_client_secret"]),
        callbackUrl: `${getOAuthBackendOrigin()}/api/auth/oauth/linkedin/callback`,
      });
    } else if (id === "oauth-facebook") {
      setDraft({
        enabled: Boolean(g.oauth["oauth.facebook_enabled"]),
        clientId: String(g.oauth["oauth.facebook_app_id"] || ""),
        clientSecret: isSecretSet(g.oauth["oauth.facebook_app_secret"]) ? MASK : "",
        hasSecret: isSecretSet(g.oauth["oauth.facebook_app_secret"]),
        callbackUrl: `${getOAuthBackendOrigin()}/api/auth/oauth/facebook/callback`,
      });
    } else if (id === "oauth-microsoft-auth" || id === "oauth-microsoft-mail") {
      setDraft({
        enabled: Boolean(g.oauth["oauth.microsoft_enabled"]),
        clientId: String(g.oauth["oauth.microsoft_client_id"] || ""),
        clientSecret: isSecretReadable(g.oauth["oauth.microsoft_client_secret"]) ? MASK : "",
        hasSecret: isSecretSet(g.oauth["oauth.microsoft_client_secret"]),
        secretDecryptError: hasSecretDecryptError(g.oauth["oauth.microsoft_client_secret"]),
        tenantId: String(g.oauth["oauth.microsoft_tenant_id"] || "common"),
        callbackUrl:
          id === "oauth-microsoft-mail"
            ? `${getOAuthBackendOrigin()}/api/oauth/mail/microsoft/callback`
            : `${getOAuthBackendOrigin()}/api/auth/oauth/microsoft/callback`,
      });
    } else if (isProductivityCatalogId(id)) {
      const meta = PRODUCTIVITY_APP_META[id];
      const remote = prodData?.platform?.[meta.vendor];
      const fallbackOrigin =
        prodData?.defaultCallbackBaseUrl && !prodData.defaultCallbackBaseUrl.includes("localhost")
          ? prodData.defaultCallbackBaseUrl
          : "https://masterhrms.com";
      setDraft({
        enabled: Boolean(remote?.enabled),
        clientId: String(remote?.clientId || ""),
        clientSecret: remote?.hasClientSecret ? (remote.clientSecretMasked || MASK) : "",
        hasSecret: Boolean(remote?.hasClientSecret),
        callbackBaseUrl: String(remote?.callbackBaseUrl || ""),
        azureTenantId: String(remote?.azureTenantId || "common"),
        zohoRegion: String(remote?.zohoRegion || "com"),
        accountId: String(remote?.accountId || ""),
        fallbackOrigin,
      });
    } else if (id === "oauth-zoho") {
      setDraft({
        enabled: Boolean(g.oauth["oauth.zoho_enabled"]),
        clientId: String(g.oauth["oauth.zoho_client_id"] || ""),
        clientSecret: isSecretReadable(g.oauth["oauth.zoho_client_secret"]) ? MASK : "",
        hasSecret: isSecretSet(g.oauth["oauth.zoho_client_secret"]),
        secretDecryptError: hasSecretDecryptError(g.oauth["oauth.zoho_client_secret"]),
        zohoRegion: String(g.oauth["oauth.zoho_region"] || "in"),
        callbackUrl: `${getOAuthBackendOrigin()}/api/oauth/mail/zoho/callback`,
      });
    } else if (id === "icloud-mail") {
      setShowIcloudTestPassword(false);
      setDraft({
        enabled: Boolean(icloudData?.enabled ?? true),
        published: Boolean(icloudData?.published ?? false),
        addonStatus: String(icloudData?.addonStatus || "coming_soon"),
        incomingProtocol: String(icloudData?.incomingProtocol || "IMAP"),
        incomingHost: String(icloudData?.incomingHost || "imap.mail.me.com"),
        incomingPort: String(icloudData?.incomingPort ?? 993),
        incomingSecurity: String(icloudData?.incomingSecurity || "SSL/TLS"),
        smtpHost: String(icloudData?.smtpHost || "smtp.mail.me.com"),
        smtpPort: String(icloudData?.smtpPort ?? 587),
        smtpSecurity: String(icloudData?.smtpSecurity || "STARTTLS"),
        testEmail: String(icloudData?.testEmail || ""),
        testAppPassword: icloudData?.hasTestAppPassword ? MASK : "",
        hasTestAppPassword: Boolean(icloudData?.hasTestAppPassword),
        lastTestedAt: icloudData?.lastTestedAt || null,
        lastTestStatus: icloudData?.lastTestStatus || "idle",
        lastTestMessage: icloudData?.lastTestMessage || null,
      });
    } else if (id === "oauth-github") {
      setDraft({
        enabled: Boolean(g.oauth["oauth.github_enabled"]),
        clientId: String(g.oauth["oauth.github_client_id"] || ""),
        clientSecret: isSecretSet(g.oauth["oauth.github_client_secret"]) ? MASK : "",
        hasSecret: isSecretSet(g.oauth["oauth.github_client_secret"]),
        callbackUrl: `${getOAuthBackendOrigin()}/api/auth/oauth/github/callback`,
      });
    } else if (id === "pusher") {
      setDraft({
        enabled: Boolean(g.pusher["pusher.enabled"]),
        appId: String(g.pusher["pusher.app_id"] || ""),
        key: String(g.pusher["pusher.key"] || ""),
        secret: isSecretSet(g.pusher["pusher.secret"]) ? MASK : "",
        hasSecret: isSecretSet(g.pusher["pusher.secret"]),
        cluster: String(g.pusher["pusher.cluster"] || "ap2"),
      });
    } else if (id === "firebase") {
      setDraft({
        enabled: Boolean(g.firebase["firebase.enabled"]),
        projectId: String(g.firebase["firebase.project_id"] || ""),
        apiKey: String(g.firebase["firebase.api_key"] || ""),
        authDomain: String(g.firebase["firebase.auth_domain"] || ""),
        storageBucket: String(g.firebase["firebase.storage_bucket"] || ""),
        messagingSenderId: String(g.firebase["firebase.messaging_sender_id"] || ""),
        appId: String(g.firebase["firebase.app_id"] || ""),
        measurementId: String(g.firebase["firebase.measurement_id"] || ""),
        vapidKey: String(g.firebase["firebase.vapid_key"] || ""),
        serviceAccountJson: isSecretSet(g.firebase["firebase.service_account_json"]) ? MASK : "",
        hasSaJson: isSecretSet(g.firebase["firebase.service_account_json"]),
      });
    }

    setActiveId(id);
  }

  async function handleSave() {
    if (!activeId) return;
    setIsSaving(true);
    try {
      if (activeId === "smtp") {
        const payload: Record<string, any> = {
          ...(draft.setActiveDriver ? { "email.provider_type": "smtp" } : {}),
          "email.smtp_host": String(draft.host || "").trim(),
          "email.smtp_port": parseInt(String(draft.port || "587"), 10) || 587,
          "email.smtp_encryption": String(draft.encryption || "tls"),
          "email.smtp_user": String(draft.user || "").trim(),
          "email.from_name": String(draft.fromName || "Master HRMS").trim(),
          "email.from_email": String(draft.fromEmail || "").trim(),
          "email.reply_to": String(draft.replyTo || "").trim(),
          "email.ignore_tls": Boolean(draft.ignoreTls),
        };
        if (draft.pass && !String(draft.pass).includes("••••")) {
          payload["email.smtp_password"] = String(draft.pass).trim();
        }
        await api.put("/v1/settings/PLATFORM/email", payload);
      } else if (activeId === "resend") {
        const payload: Record<string, any> = {
          ...(draft.setActiveDriver ? { "email.provider_type": "resend" } : {}),
          "email.resend_enabled": Boolean(draft.enabled),
          "email.resend_from_name": String(draft.fromName || "Master HRMS").trim(),
          "email.resend_from_email": String(draft.fromEmail || "").trim(),
          "email.resend_reply_to": String(draft.replyTo || "").trim(),
        };
        if (draft.apiKey && !String(draft.apiKey).includes("••••")) {
          payload["email.resend_api_key"] = String(draft.apiKey).trim();
        }
        await api.put("/v1/settings/PLATFORM/email", payload);
      } else if (activeId === "razorpay") {
        const payload: Record<string, any> = {
          "payments.razorpay_enabled": Boolean(draft.enabled),
          "payments.razorpay_mode": String(draft.mode || "sandbox"),
          "payments.razorpay_key_id": String(draft.keyId || "").trim(),
        };
        if (draft.keySecret && !String(draft.keySecret).includes("••••")) {
          payload["payments.razorpay_key_secret"] = String(draft.keySecret).trim();
        }
        if (draft.webhookSecret && !String(draft.webhookSecret).includes("••••")) {
          payload["payments.razorpay_webhook_secret"] = String(draft.webhookSecret).trim();
        }
        await api.put("/v1/settings/PLATFORM/payments", payload);
      } else if (activeId === "paypal") {
        const payload: Record<string, any> = {
          "payments.paypal_enabled": Boolean(draft.enabled),
          "payments.paypal_mode": String(draft.mode || "sandbox"),
          "payments.paypal_client_id": String(draft.clientId || "").trim(),
        };
        if (draft.secret && !String(draft.secret).includes("••••")) {
          payload["payments.paypal_secret"] = String(draft.secret).trim();
        }
        await api.put("/v1/settings/PLATFORM/payments", payload);
      } else if (activeId === "stripe") {
        const payload: Record<string, any> = {
          "payments.stripe_enabled": Boolean(draft.enabled),
          "payments.stripe_publishable_key": String(draft.publishableKey || "").trim(),
        };
        if (draft.secretKey && !String(draft.secretKey).includes("••••")) {
          payload["payments.stripe_secret_key"] = String(draft.secretKey).trim();
        }
        if (draft.webhookSecret && !String(draft.webhookSecret).includes("••••")) {
          payload["payments.stripe_webhook_secret"] = String(draft.webhookSecret).trim();
        }
        await api.put("/v1/settings/PLATFORM/payments", payload);
      } else if (activeId === "r2") {
        const payload: Record<string, any> = {
          ...(draft.setActiveDriver ? { "storage.provider": "r2" } : {}),
          "storage.r2_account_id": String(draft.accountId || "").trim(),
          "storage.s3_bucket": String(draft.bucket || "masterhrms").trim(),
          "storage.r2_location": String(draft.location || "APAC").trim(),
          "storage.s3_region": String(draft.location || "APAC").trim(),
          "storage.s3_endpoint": String(draft.endpoint || "").trim(),
          "storage.r2_catalog_url": String(draft.catalogUrl || "").trim(),
          "storage.r2_warehouse_name": String(draft.warehouseName || "").trim(),
          "storage.r2_public_url": String(draft.publicUrl || "").trim(),
          "storage.s3_access_key": String(draft.accessKey || "").trim(),
          "storage.r2_isolation_mode": String(draft.isolationMode || "dedicated_bucket"),
          "storage.r2_bucket_prefix": String(draft.bucketPrefix || "masterhrms").trim(),
          "storage.r2_auto_provision": Boolean(draft.autoProvision),
        };
        if (draft.secretKey && !String(draft.secretKey).includes("••••")) {
          payload["storage.s3_secret_key"] = String(draft.secretKey).trim();
        }
        if (draft.cfApiToken && !String(draft.cfApiToken).includes("••••")) {
          payload["storage.r2_cf_api_token"] = String(draft.cfApiToken).trim();
        }
        await api.put("/v1/settings/PLATFORM/storage", payload);
      } else if (activeId === "s3") {
        const payload: Record<string, any> = {
          ...(draft.setActiveDriver ? { "storage.provider": "s3" } : {}),
          "storage.aws_s3_bucket": String(draft.bucket || "").trim(),
          "storage.aws_s3_region": String(draft.region || "ap-south-1").trim(),
          "storage.aws_s3_endpoint": String(draft.endpoint || "").trim(),
          "storage.aws_s3_access_key": String(draft.accessKey || "").trim(),
        };
        if (draft.secretKey && !String(draft.secretKey).includes("••••")) {
          payload["storage.aws_s3_secret_key"] = String(draft.secretKey).trim();
        }
        await api.put("/v1/settings/PLATFORM/storage", payload);
      } else if (activeId === "gcs") {
        const payload: Record<string, any> = {
          ...(draft.setActiveDriver ? { "storage.provider": "gcs" } : {}),
          "storage.gcs_bucket": String(draft.bucket || "").trim(),
          "storage.gcs_project_id": String(draft.projectId || "").trim(),
        };
        if (draft.serviceAccountJson && !String(draft.serviceAccountJson).includes("••••")) {
          payload["storage.gcs_service_account_json"] = String(draft.serviceAccountJson).trim();
        }
        await api.put("/v1/settings/PLATFORM/storage", payload);
      } else if (activeId === "sms") {
        const payload: Record<string, any> = {
          "messaging.sms_enabled": Boolean(draft.enabled),
          "messaging.sms_provider": String(draft.provider || "fast2sms"),
          "messaging.sms_sender_id": String(draft.senderId || "MHRMS").trim(),
        };
        if (draft.apiKey && !String(draft.apiKey).includes("••••")) {
          payload["messaging.sms_api_key"] = String(draft.apiKey).trim();
        }
        await api.put("/v1/settings/PLATFORM/messaging", payload);
      } else if (activeId === "whatsapp-embedded-signup") {
        const payload: Record<string, any> = {
          "messaging.whatsapp_embedded_signup_enabled": Boolean(draft.embeddedSignupEnabled),
          "messaging.whatsapp_meta_app_id": String(draft.metaAppId || "").trim(),
          "messaging.whatsapp_embedded_signup_config_id": String(draft.embeddedSignupConfigId || "").trim(),
          "messaging.whatsapp_verify_token": String(draft.verifyToken || "masterhrms-wa-verify").trim(),
        };
        if (draft.appSecret && !String(draft.appSecret).includes("••••")) {
          payload["messaging.whatsapp_app_secret"] = String(draft.appSecret).trim();
        }
        await api.put("/v1/settings/PLATFORM/messaging", payload);
      } else if (activeId === "whatsapp") {
        const payload: Record<string, any> = {
          "messaging.whatsapp_enabled": Boolean(draft.enabled),
          "messaging.whatsapp_phone_number_id": String(draft.phoneNumberId || "").trim(),
          "messaging.whatsapp_business_account_id": String(draft.wabaId || "").trim(),
          "messaging.whatsapp_verify_token": String(draft.verifyToken || "masterhrms-wa-verify").trim(),
          "messaging.whatsapp_default_template": String(draft.defaultTemplate || "hello_world").trim(),
          "messaging.whatsapp_template_language": String(draft.templateLanguage || "en_US").trim(),
        };
        if (draft.accessToken && !String(draft.accessToken).includes("••••")) {
          payload["messaging.whatsapp_access_token"] = String(draft.accessToken).trim();
        }
        await api.put("/v1/settings/PLATFORM/messaging", payload);
      } else if (activeId === "oauth-google-auth" || activeId === "oauth-google-mail") {
        const payload: Record<string, any> = {
          "oauth.google_enabled": Boolean(draft.enabled),
          "oauth.google_client_id": String(draft.clientId || "").trim(),
        };
        if (draft.clientSecret && !String(draft.clientSecret).includes("••••")) {
          payload["oauth.google_client_secret"] = String(draft.clientSecret).trim();
        }
        await api.put("/v1/settings/PLATFORM/oauth", payload);
      } else if (activeId === "oauth-apple") {
        const payload: Record<string, any> = {
          "oauth.apple_enabled": Boolean(draft.enabled),
          "oauth.apple_client_id": String(draft.clientId || "").trim(),
          "oauth.apple_team_id": String(draft.teamId || "").trim(),
          "oauth.apple_key_id": String(draft.keyId || "").trim(),
        };
        if (draft.privateKey && !String(draft.privateKey).includes("••••")) {
          payload["oauth.apple_private_key"] = String(draft.privateKey).trim();
        }
        await api.put("/v1/settings/PLATFORM/oauth", payload);
      } else if (activeId === "oauth-linkedin") {
        const payload: Record<string, any> = {
          "oauth.linkedin_enabled": Boolean(draft.enabled),
          "oauth.linkedin_client_id": String(draft.clientId || "").trim(),
        };
        if (draft.clientSecret && !String(draft.clientSecret).includes("••••")) {
          payload["oauth.linkedin_client_secret"] = String(draft.clientSecret).trim();
        }
        await api.put("/v1/settings/PLATFORM/oauth", payload);
      } else if (activeId === "oauth-facebook") {
        const payload: Record<string, any> = {
          "oauth.facebook_enabled": Boolean(draft.enabled),
          "oauth.facebook_app_id": String(draft.clientId || "").trim(),
        };
        if (draft.clientSecret && !String(draft.clientSecret).includes("••••")) {
          payload["oauth.facebook_app_secret"] = String(draft.clientSecret).trim();
        }
        await api.put("/v1/settings/PLATFORM/oauth", payload);
      } else if (activeId === "oauth-microsoft-auth" || activeId === "oauth-microsoft-mail") {
        const payload: Record<string, any> = {
          "oauth.microsoft_enabled": Boolean(draft.enabled),
          "oauth.microsoft_client_id": String(draft.clientId || "").trim(),
          "oauth.microsoft_tenant_id": String(draft.tenantId || "common").trim(),
        };
        if (draft.clientSecret && !String(draft.clientSecret).includes("••••")) {
          payload["oauth.microsoft_client_secret"] = String(draft.clientSecret).trim();
        }
        await api.put("/v1/settings/PLATFORM/oauth", payload);
      } else if (isProductivityCatalogId(activeId)) {
        const meta = PRODUCTIVITY_APP_META[activeId];
        const payload: Record<string, any> = {
          enabled: Boolean(draft.enabled),
          clientId: String(draft.clientId || "").trim(),
          callbackBaseUrl: String(draft.callbackBaseUrl || "").trim(),
        };
        if (draft.clientSecret && !String(draft.clientSecret).includes("••••")) {
          payload.clientSecret = String(draft.clientSecret).trim();
        }
        if (meta.vendor === "onenote") {
          payload.azureTenantId = String(draft.azureTenantId || "common").trim() || "common";
        } else if (meta.vendor === "zoho") {
          payload.zohoRegion = String(draft.zohoRegion || "com").trim() || "com";
        } else if (meta.vendor === "zoom") {
          payload.accountId = String(draft.accountId || "").trim();
        }
        await api.put(`/integrations/productivity/platform/${meta.vendor}`, payload);
      } else if (activeId === "oauth-zoho") {
        const payload: Record<string, any> = {
          "oauth.zoho_enabled": Boolean(draft.enabled),
          "oauth.zoho_client_id": String(draft.clientId || "").trim(),
          "oauth.zoho_region": String(draft.zohoRegion || "in").trim(),
        };
        if (draft.clientSecret && !String(draft.clientSecret).includes("••••")) {
          payload["oauth.zoho_client_secret"] = String(draft.clientSecret).trim();
        }
        await api.put("/v1/settings/PLATFORM/oauth", payload);
      } else if (activeId === "icloud-mail") {
        const icloudRes: any = await api.put("/super/integrations/icloud-mail", {
          enabled: Boolean(draft.enabled),
          incomingProtocol: draft.incomingProtocol || "IMAP",
          incomingHost: String(draft.incomingHost || "imap.mail.me.com").trim(),
          incomingPort: Number(draft.incomingPort) || 993,
          incomingSecurity: draft.incomingSecurity || "SSL/TLS",
          smtpHost: String(draft.smtpHost || "smtp.mail.me.com").trim(),
          smtpPort: Number(draft.smtpPort) || 587,
          smtpSecurity: draft.smtpSecurity || "STARTTLS",
          testEmail: String(draft.testEmail || "").trim(),
          testAppPassword:
            draft.testAppPassword && !String(draft.testAppPassword).includes("••••")
              ? String(draft.testAppPassword).trim()
              : undefined,
        });
        const updated = icloudRes?.data;
        if (updated) {
          setDraft((p) => ({
            ...p,
            published: Boolean(updated.published),
            addonStatus: updated.addonStatus,
            hasTestAppPassword: Boolean(updated.hasTestAppPassword),
          }));
        }
        await refetchIcloud();
      } else if (activeId === "oauth-github") {
        const payload: Record<string, any> = {
          "oauth.github_enabled": Boolean(draft.enabled),
          "oauth.github_client_id": String(draft.clientId || "").trim(),
        };
        if (draft.clientSecret && !String(draft.clientSecret).includes("••••")) {
          payload["oauth.github_client_secret"] = String(draft.clientSecret).trim();
        }
        await api.put("/v1/settings/PLATFORM/oauth", payload);
      } else if (activeId === "pusher") {
        const payload: Record<string, any> = {
          "pusher.enabled": Boolean(draft.enabled),
          "pusher.app_id": String(draft.appId || "").trim(),
          "pusher.key": String(draft.key || "").trim(),
          "pusher.cluster": String(draft.cluster || "ap2").trim(),
        };
        if (draft.secret && !String(draft.secret).includes("••••")) {
          payload["pusher.secret"] = String(draft.secret).trim();
        }
        await api.put("/v1/settings/PLATFORM/pusher", payload);
      } else if (activeId === "firebase") {
        const payload: Record<string, any> = {
          "firebase.enabled": Boolean(draft.enabled),
          "firebase.project_id": String(draft.projectId || "").trim(),
          "firebase.api_key": String(draft.apiKey || "").trim(),
          "firebase.auth_domain": String(draft.authDomain || "").trim(),
          "firebase.storage_bucket": String(draft.storageBucket || "").trim(),
          "firebase.messaging_sender_id": String(draft.messagingSenderId || "").trim(),
          "firebase.app_id": String(draft.appId || "").trim(),
          "firebase.measurement_id": String(draft.measurementId || "").trim(),
          "firebase.vapid_key": String(draft.vapidKey || "").trim(),
        };
        if (draft.serviceAccountJson && !String(draft.serviceAccountJson).includes("••••")) {
          payload["firebase.service_account_json"] = String(draft.serviceAccountJson).trim();
        }
        await api.put("/v1/settings/PLATFORM/firebase", payload);
      }

      const itemName = CATALOG.find((c) => c.id === activeId)?.name || "Integration";
      toast.success(`${itemName} configuration saved and activated in real time.`);
      await Promise.all([
        refetch(),
        refetchProd(),
        queryClient.invalidateQueries({ queryKey: ["super-platform-integrations-all"] }),
        queryClient.invalidateQueries({ queryKey: ["super-platform-icloud-mail"] }),
        queryClient.invalidateQueries({ queryKey: ["mail-oauth-providers"] }),
        queryClient.invalidateQueries({ queryKey: ["super-addons"] }),
        queryClient.invalidateQueries({ queryKey: ["unified-catalog"] }),
        queryClient.invalidateQueries({ queryKey: ["addons-catalog"] }),
        queryClient.invalidateQueries({ queryKey: ["super-platform-productivity-oauth"] }),
        queryClient.invalidateQueries({ queryKey: ["realtime-platform-settings"] }),
        queryClient.invalidateQueries({ queryKey: ["app-config"] }),
        queryClient.invalidateQueries({ queryKey: ["email-status"] }),
      ]);
      try {
        if (typeof BroadcastChannel !== "undefined") {
          const bc = new BroadcastChannel("masterhrms_settings");
          bc.postMessage({ type: "settings_updated", integration: activeId });
          bc.close();
        }
      } catch {}
      setActiveId(null);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to save configuration.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleRunTest() {
    if (!activeId) return;
    setIsTesting(true);
    setTestBanner({ status: "idle", message: "" });
    try {
      let res: any;
      if (activeId === "smtp") {
        res = await api.post("/v1/settings/PLATFORM/email/test", {
          provider: "smtp",
          host: draft.host,
          port: draft.port,
          user: draft.user,
          pass: draft.pass && !String(draft.pass).includes("••••") ? draft.pass : undefined,
          encryption: draft.encryption,
          ignoreTls: draft.ignoreTls,
          fromName: draft.fromName,
          fromEmail: draft.fromEmail,
          testEmail: draft.testEmail,
        });
      } else if (activeId === "resend") {
        res = await api.post("/v1/settings/PLATFORM/email/test", {
          provider: "resend",
          apiKey: draft.apiKey && !String(draft.apiKey).includes("••••") ? draft.apiKey : undefined,
          fromName: draft.fromName,
          fromEmail: draft.fromEmail,
          testEmail: draft.testEmail,
        });
      } else if (activeId === "icloud-mail") {
        res = await api.post("/super/integrations/icloud-mail/test", {
          incomingProtocol: draft.incomingProtocol || "IMAP",
          incomingHost: String(draft.incomingHost || "imap.mail.me.com").trim(),
          incomingPort: Number(draft.incomingPort) || 993,
          incomingSecurity: draft.incomingSecurity || "SSL/TLS",
          smtpHost: String(draft.smtpHost || "smtp.mail.me.com").trim(),
          smtpPort: Number(draft.smtpPort) || 587,
          smtpSecurity: draft.smtpSecurity || "STARTTLS",
          testEmail: String(draft.testEmail || "").trim(),
          testAppPassword:
            draft.testAppPassword && !String(draft.testAppPassword).includes("••••")
              ? String(draft.testAppPassword).trim()
              : undefined,
        });
        await refetchIcloud();
      } else if (activeId === "razorpay") {
        res = await api.post("/v1/settings/PLATFORM/payments/test", {
          provider: "razorpay",
          razorpayKeyId: draft.keyId,
          razorpayKeySecret: draft.keySecret,
          razorpayMode: draft.mode,
        });
      } else if (activeId === "paypal") {
        res = await api.post("/v1/settings/PLATFORM/payments/test", {
          provider: "paypal",
          paypalClientId: draft.clientId,
          paypalSecret: draft.secret,
          paypalMode: draft.mode,
        });
      } else if (activeId === "stripe") {
        res = await api.post("/v1/settings/PLATFORM/payments/test", {
          provider: "stripe",
          stripeSecretKey: draft.secretKey,
        });
      } else if (activeId === "r2") {
        res = await api.post("/v1/settings/PLATFORM/storage/test", {
          provider: "r2",
          accountId: draft.accountId,
          bucket: draft.bucket,
          endpoint: draft.endpoint,
          accessKey: draft.accessKey,
          secretKey: draft.secretKey,
          location: draft.location,
        });
      } else if (activeId === "s3") {
        res = await api.post("/v1/settings/PLATFORM/storage/test", {
          provider: "s3",
          bucket: draft.bucket,
          region: draft.region,
          endpoint: draft.endpoint,
          accessKey: draft.accessKey,
          secretKey: draft.secretKey,
        });
      } else if (activeId === "gcs") {
        res = await api.post("/v1/settings/PLATFORM/storage/test", {
          provider: "gcs",
          bucket: draft.bucket,
          projectId: draft.projectId,
          serviceAccountJson: draft.serviceAccountJson,
        });
      } else if (activeId === "sms") {
        res = await api.post("/v1/settings/PLATFORM/messaging/test", { provider: "sms" });
      } else if (activeId === "whatsapp-embedded-signup") {
        res = await api.post("/v1/settings/PLATFORM/messaging/test", {
          provider: "whatsapp-embedded-signup",
          metaAppId: draft.metaAppId,
          appSecret: draft.appSecret,
          embeddedSignupConfigId: draft.embeddedSignupConfigId,
        });
      } else if (activeId === "whatsapp") {
        res = await api.post("/v1/settings/PLATFORM/messaging/test", {
          provider: "whatsapp",
          phoneNumberId: draft.phoneNumberId,
          accessToken: draft.accessToken,
          testPhone: draft.testPhone,
          defaultTemplate: draft.defaultTemplate,
          templateLanguage: draft.templateLanguage,
        });
      } else if (activeId.startsWith("oauth-")) {
        const provider =
          activeId === "oauth-google-auth" || activeId === "oauth-google-mail"
            ? "google"
            : activeId === "oauth-microsoft-auth" || activeId === "oauth-microsoft-mail"
            ? "microsoft"
            : activeId.replace("oauth-", "");
        res = await api.post("/v1/settings/PLATFORM/oauth/test", {
          provider,
          clientId: draft.clientId,
          clientSecret: draft.clientSecret,
          teamId: draft.teamId,
          keyId: draft.keyId,
          privateKey: draft.privateKey,
        });
      } else if (isProductivityCatalogId(activeId)) {
        const meta = PRODUCTIVITY_APP_META[activeId];
        res = await api.post(`/integrations/productivity/platform/${meta.vendor}/test`, {
          clientId: String(draft.clientId || "").trim(),
          clientSecret: String(draft.clientSecret || "").trim(),
          callbackBaseUrl: String(draft.callbackBaseUrl || "").trim(),
          azureTenantId: String(draft.azureTenantId || "common").trim(),
          zohoRegion: String(draft.zohoRegion || "com").trim(),
          accountId: String(draft.accountId || "").trim(),
        });
      } else if (activeId === "pusher") {
        res = await api.post("/v1/settings/PLATFORM/pusher/test", {
          appId: draft.appId,
          key: draft.key,
          secret: draft.secret,
          cluster: draft.cluster,
        });
      } else if (activeId === "firebase") {
        res = await api.post("/v1/settings/PLATFORM/firebase/test", {
          "firebase.api_key": draft.apiKey,
          "firebase.project_id": draft.projectId,
          "firebase.messaging_sender_id": draft.messagingSenderId,
          "firebase.app_id": draft.appId,
          "firebase.service_account_json": draft.serviceAccountJson,
        });
      }

      if (res?.success) {
        const msg = res.warning ? `${res.message || "SMTP accepted mail."} Warning: ${res.warning}` : (res.message || "Verification passed.");
        setTestBanner({ status: res.warning ? "failed" : "success", message: msg, latencyMs: res.latencyMs });
        if (res.warning) {
          toast.warning(res.warning, { duration: 9000 });
        } else {
          toast.success(msg);
        }
      } else {
        const msg = res?.error || res?.message || "Verification failed.";
        setTestBanner({ status: "failed", message: msg, latencyMs: res?.latencyMs });
        toast.error(msg);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.message || "Verification request failed.";
      setTestBanner({ status: "failed", message: msg });
      toast.error(msg);
    } finally {
      setIsTesting(false);
    }
  }

  async function handlePublishToggleIcloud() {
    if (activeId !== "icloud-mail") return;
    const nextPublish = !Boolean(draft.published);
    const confirmed = await confirmAction(
      nextPublish
        ? "Publish iCloud Mail live across all tenant marketplaces and Mail accounts?"
        : "Unpublish iCloud Mail and return it to Coming Soon status?"
    );
    if (!confirmed) return;
    setIsPublishingIcloud(true);
    try {
      const res: any = await api.post("/super/integrations/icloud-mail/publish", {
        publish: nextPublish,
      });
      const updated = res?.data;
      setDraft((p) => ({
        ...p,
        published: Boolean(updated?.published ?? nextPublish),
        enabled: Boolean(updated?.enabled ?? p.enabled),
        addonStatus: String(updated?.addonStatus || (nextPublish ? "active" : "coming_soon")),
      }));
      toast.success(
        res?.message ||
          (nextPublish
            ? "iCloud Mail published live across Marketplace & Email accounts."
            : "iCloud Mail switched back to Pre-Booking (Coming Soon).")
      );
      await Promise.all([
        refetchIcloud(),
        queryClient.invalidateQueries({ queryKey: ["super-platform-icloud-mail"] }),
        queryClient.invalidateQueries({ queryKey: ["mail-oauth-providers"] }),
        queryClient.invalidateQueries({ queryKey: ["super-addons"] }),
        queryClient.invalidateQueries({ queryKey: ["unified-catalog"] }),
        queryClient.invalidateQueries({ queryKey: ["addons-catalog"] }),
      ]);
      try {
        if (typeof BroadcastChannel !== "undefined") {
          const bc = new BroadcastChannel("masterhrms_settings");
          bc.postMessage({ type: "settings_updated", integration: "icloud-mail" });
          bc.close();
        }
      } catch {}
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to update iCloud Mail publish status.");
    } finally {
      setIsPublishingIcloud(false);
    }
  }

  const filteredCatalog = useMemo(() => {
    if (category === "wallets") return [];
    const q = search.trim().toLowerCase();
    return CATALOG.filter((item) => {
      if (category !== "all" && item.category !== category && !item.categories?.includes(category)) return false;
      const st = statusMap[item.id];
      if (statusFilter === "active" && !st.active) return false;
      if (statusFilter === "inactive" && st.active) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [category, statusFilter, search, statusMap]);

  const activeCount = useMemo(() => {
    const base = CATALOG.filter((item) => statusMap[item.id]?.active).length;
    const gWallet = walletData?.google?.enabled && walletData?.google?.configured ? 1 : 0;
    const aWallet = walletData?.apple?.enabled && walletData?.apple?.configured ? 1 : 0;
    return base + gWallet + aWallet;
  }, [statusMap, walletData]);

  const configuredCount = useMemo(() => {
    const base = CATALOG.filter((item) => statusMap[item.id]?.configured).length;
    const gWallet = walletData?.google?.configured ? 1 : 0;
    const aWallet = walletData?.apple?.configured ? 1 : 0;
    return base + gWallet + aWallet;
  }, [statusMap, walletData]);

  const totalProvidersCount = CATALOG.length + 2;

  const showWalletSection = useMemo(() => {
    const walletActive = Boolean((walletData?.google?.enabled && walletData?.google?.configured) || (walletData?.apple?.enabled && walletData?.apple?.configured));
    if (statusFilter === "active" && !walletActive) return false;
    if (statusFilter === "inactive" && walletActive) return false;
    if (category === "wallets") return true;
    if (category !== "all") return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return "google wallet apple wallet passkit digital wallets".includes(q);
  }, [category, search, statusFilter, walletData]);

  const activeItem = activeId ? CATALOG.find((c) => c.id === activeId) || null : null;

  const updateSecretField = useCallback((fieldKey: string, value: string) => {
    setRevealedSecrets((p) => {
      if (!(fieldKey in p)) return p;
      const next = { ...p };
      delete next[fieldKey];
      return next;
    });
    setDraft((p) => ({ ...p, [fieldKey]: value }));
  }, []);

  const toggleSecretVisibility = useCallback(
    async (fieldKey: string, hasStored?: boolean) => {
      const currentlyVisible = Boolean(showSecrets[fieldKey]);
      if (currentlyVisible) {
        setShowSecrets((p) => ({ ...p, [fieldKey]: false }));
        setRevealedSecrets((p) => {
          if (!(fieldKey in p)) return p;
          const next = { ...p };
          delete next[fieldKey];
          return next;
        });
        return;
      }

      const currentVal = String(draft[fieldKey] ?? "");
      const needsServerReveal = Boolean(hasStored && (!currentVal || currentVal === MASK));
      const mapping = activeId ? SECRET_SETTING_KEYS[`${activeId}:${fieldKey}`] : undefined;

      if (needsServerReveal && mapping) {
        const confirmed = await confirmAction(
          "Reveal this stored production secret on screen? This reveal event is recorded in the Super Admin security audit trail and will auto-hide after 30 seconds."
        );
        if (!confirmed) return;
        setRevealingSecrets((p) => ({ ...p, [fieldKey]: true }));
        try {
          const res: any = await api.post(`/v1/settings/PLATFORM/${mapping.group}/reveal`, {
            key: mapping.key,
          });
          const revealed = String(res?.value ?? "");
          if (revealed) {
            // Store revealed plaintext strictly in ephemeral view-only state (NEVER write into draft)
            setRevealedSecrets((p) => ({ ...p, [fieldKey]: revealed }));
          }
          setShowSecrets((p) => ({ ...p, [fieldKey]: true }));
          setTimeout(() => {
            setShowSecrets((p) => ({ ...p, [fieldKey]: false }));
            setRevealedSecrets((p) => {
              const next = { ...p };
              delete next[fieldKey];
              return next;
            });
          }, 30_000);
        } catch (err: any) {
          toast.error(err?.response?.data?.error || err?.message || "Could not reveal stored secret.");
        } finally {
          setRevealingSecrets((p) => ({ ...p, [fieldKey]: false }));
        }
        return;
      }

      setShowSecrets((p) => ({ ...p, [fieldKey]: true }));
    },
    [activeId, draft, showSecrets]
  );

  const secretContextValue = useMemo(
    () => ({
      draft,
      revealedSecrets,
      showSecrets,
      revealingSecrets,
      updateField: updateSecretField,
      toggleSecretVisibility,
    }),
    [draft, revealedSecrets, showSecrets, revealingSecrets, updateSecretField, toggleSecretVisibility]
  );

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Platform Integrations"
        description="Configure and test every platform mail, payment, cloud storage, messaging, OAuth, WebSocket, and push provider individually."
        icon={<i className="ph-duotone ph-plugs-connected text-2xl" />}
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => Promise.all([refetch(), refetchProd(), refetchWallet()])}
              disabled={isFetching || isFetchingProd || isFetchingWallet}
              className="gap-1.5"
            >
              <RefreshCw className={`size-3.5 ${isFetching || isFetchingProd || isFetchingWallet ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button type="button" variant="outline" size="sm" asChild className="gap-1.5">
              <Link href="/super/settings">
                <i className="ph ph-gear text-sm" />
                Platform Settings
              </Link>
            </Button>
          </div>
        }
      />

      {(isGroupsError || isProdError || isWalletError) && (
        <Card className="p-4 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0" />
            <span>
              Failed to load one or more platform integration groups:{" "}
              {(groupsError as any)?.message || "Check connectivity and retry."}
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => Promise.all([refetch(), refetchProd(), refetchWallet()])}
            className="min-h-11 shrink-0"
          >
            Retry
          </Button>
        </Card>
      )}

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Total Providers</p>
              <p className="text-2xl font-bold text-foreground mt-0.5 tabular-nums">{totalProvidersCount}</p>
            </div>
            <div className="size-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center">
              <i className="ph-duotone ph-plugs-connected text-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Active Services</p>
              <p className="text-2xl font-bold text-emerald-600 mt-0.5 tabular-nums">{activeCount}</p>
            </div>
            <div className="size-10 rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 flex items-center justify-center">
              <i className="ph-duotone ph-check-circle text-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Credentials Stored</p>
              <p className="text-2xl font-bold text-foreground mt-0.5 tabular-nums">{configuredCount}</p>
            </div>
            <div className="size-10 rounded-xl bg-sky-500/10 text-sky-600 border border-sky-500/20 flex items-center justify-center">
              <i className="ph-duotone ph-shield-check text-xl" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Category Tabs & Filter Toolbar */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => (
              <Button
                key={cat.id}
                type="button"
                size="sm"
                data-testid={`integration-category-${cat.id}`}
                variant={category === cat.id ? "primary" : "outline"}
                onClick={() => setCategory(cat.id)}
                className="h-8 text-xs gap-1.5"
              >
                <i className={`ph ${cat.icon} text-sm`} />
                <span>{cat.label}</span>
              </Button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1 min-w-0">
              <Search className="size-4 text-muted-foreground absolute left-3 top-2.5 pointer-events-none" />
              <Input
                id="super-integrations-search"
                name="superIntegrationsSearch"
                aria-label="Search integrations"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SMTP, Resend, Razorpay, PayPal, Stripe, R2, S3, GCS, SMS, WhatsApp, OAuth, Pusher, Firebase..."
                className="pl-9 h-9 text-xs"
              />
            </div>
            <Select value={statusFilter} onValueChange={(v: any) => setStatusFilter(v)}>
              <SelectTrigger className="h-9 w-full sm:w-[170px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="active">Active Only</SelectItem>
                <SelectItem value="inactive">Inactive / Setup Needed</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Integration Cards Grid */}
      {category !== "wallets" && (isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 items-stretch">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i} className="border border-border/80 rounded-xl bg-card h-44 animate-pulse" />
          ))}
        </div>
      ) : filteredCatalog.length === 0 ? (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-foreground">No matching integrations found</p>
            <p className="text-xs text-muted-foreground">
              Try clearing your search filter or switching integration category tabs.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 items-stretch">
          {filteredCatalog.map((item) => {
            const st = statusMap[item.id];
            return (
              <Card
                key={item.id}
                data-testid={`integration-card-${item.id}`}
                className="border border-border/80 rounded-xl bg-card shadow-xs hover:border-primary/40 transition-all flex flex-col justify-between h-full min-w-0"
              >
                <CardContent className="p-5 flex flex-col justify-between h-full gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={
                            WIDE_BRAND_INTEGRATION_IDS.has(item.id)
                              ? "h-11 w-24 rounded-xl border border-border/80 bg-background dark:bg-slate-900/70 px-2 py-1.5 flex items-center justify-center shrink-0 shadow-2xs"
                              : "size-11 rounded-xl border border-border/80 bg-muted/30 p-1.5 flex items-center justify-center shrink-0 shadow-2xs"
                          }
                        >
                          {renderProviderBrandIcon(item.id)}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-foreground truncate">{item.name}</h3>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] text-muted-foreground truncate">{item.categoryLabel}</span>
                          </div>
                        </div>
                      </div>
                      <Badge
                        variant={st.active ? "success" : st.badge ? "warning" : st.configured ? "info" : "soft"}
                        className="text-[10px] shrink-0"
                      >
                        {st.active ? (st.badge || "Active") : st.badge ? st.badge : st.configured ? "Configured" : "Not Set"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2 min-h-[2.25rem]">
                      {item.description}
                    </p>
                  </div>

                  <div className="space-y-3 pt-2 border-t border-border/60 mt-auto">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span className="truncate font-mono" title={st.meta}>{st.meta}</span>
                      {item.sharedGroupLabel && (
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                          Shared Config
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={st.active ? "outline" : "primary"}
                        data-testid={`integration-configure-${item.id}`}
                        onClick={() => openIntegration(item.id)}
                        className="w-full h-8 text-xs gap-1.5"
                      >
                        <i className="ph ph-sliders-horizontal text-sm" />
                        <span>Configure &amp; Test</span>
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ))}

      {/* Digital Wallets Section (Google Wallet & Apple Wallet) */}
      {showWalletSection && (
        <div className={category === "wallets" ? "w-full" : "pt-3 border-t border-border/60"}>
          <PlatformDigitalWalletPanel />
        </div>
      )}

      {/* Individual Integration Configuration & Live Test Dialog */}
      <Dialog open={Boolean(activeItem)} onOpenChange={(open) => !open && setActiveId(null)}>
        <DialogContent
          data-testid={activeItem ? `integration-modal-${activeItem.id}` : undefined}
          className={
            activeItem?.id === "whatsapp" || activeItem?.id === "whatsapp-embedded-signup"
              ? "max-w-2xl max-h-[90vh] overflow-y-auto"
              : "max-w-xl max-h-[90vh] overflow-y-auto"
          }
        >
          {activeItem && (
            <>
              <DialogHeader className="border-b border-border/60 pb-3">
                <div className="flex items-center gap-3">
                  <div
                    className={
                      WIDE_BRAND_INTEGRATION_IDS.has(activeItem.id)
                        ? "h-11 w-32 rounded-xl border border-border/80 bg-background dark:bg-slate-900/70 px-2.5 py-1.5 flex items-center justify-center shrink-0 shadow-2xs"
                        : "size-11 rounded-xl border border-border/80 bg-muted/30 p-1.5 flex items-center justify-center shrink-0 shadow-2xs"
                    }
                  >
                    {renderProviderBrandIcon(activeItem.id)}
                  </div>
                  <div className="min-w-0">
                    <DialogTitle className="text-base font-bold text-foreground">{activeItem.name}</DialogTitle>
                    <DialogDescription className="text-xs mt-0.5">{activeItem.description}</DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <SecretFieldContext.Provider value={secretContextValue}>
              <div className="space-y-4 py-2">
                {/* ── SMTP ── */}
                {activeItem.id === "smtp" && (
                  <>
                    <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Use SMTP as Active Email Driver</p>
                        <p className="text-[11px] text-muted-foreground">Powers Reset Password, Welcome Mail, OTP &amp; all platform templates in real time.</p>
                      </div>
                      <Switch checked={Boolean(draft.setActiveDriver)} onCheckedChange={(v) => setDraft((p) => ({ ...p, setActiveDriver: v }))} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label className="text-xs font-semibold">SMTP Host</Label>
                        <Input value={draft.host || ""} onChange={(e) => setDraft((p) => ({ ...p, host: e.target.value }))} placeholder="mail.webfamily.in" className="h-9 text-sm font-sans" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Port</Label>
                        <Input
                          type="number"
                          inputMode="numeric"
                          value={draft.port || "465"}
                          onChange={(e) => {
                            const nextPort = e.target.value;
                            setDraft((p) => ({
                              ...p,
                              port: nextPort,
                              ...(nextPort === "465" ? { encryption: "ssl" } : nextPort === "587" ? { encryption: "tls" } : {}),
                            }));
                          }}
                          placeholder="465"
                          className="h-9 text-sm font-sans"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">SMTP Username</Label>
                        <Input value={draft.user || ""} onChange={(e) => setDraft((p) => ({ ...p, user: e.target.value }))} placeholder="support@webfamily.in" className="h-9 text-sm font-sans" />
                      </div>
                      <SecretInput fieldKey="pass" label="SMTP Password" placeholder="Enter SMTP password" hasStored={draft.hasPass} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Encryption</Label>
                        <Select
                          value={draft.encryption || "ssl"}
                          onValueChange={(v) => {
                            setDraft((p) => {
                              const curPort = String(p.port || "");
                              const isStdPort = !curPort || ["25", "465", "587", "2525"].includes(curPort);
                              const nextPort = isStdPort
                                ? v === "ssl"
                                  ? "465"
                                  : v === "tls"
                                    ? "587"
                                    : "25"
                                : curPort;
                              return { ...p, encryption: v, port: nextPort };
                            });
                          }}
                        >
                          <SelectTrigger className="h-9 text-sm font-sans"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="tls">TLS (STARTTLS · 587)</SelectItem>
                            <SelectItem value="ssl">SSL (Implicit · 465)</SelectItem>
                            <SelectItem value="none">None (Port 25)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">From Name</Label>
                        <Input value={draft.fromName || ""} onChange={(e) => setDraft((p) => ({ ...p, fromName: e.target.value }))} placeholder="Master HRMS" className="h-9 text-sm font-sans" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">From Email</Label>
                        <Input type="email" value={draft.fromEmail || ""} onChange={(e) => setDraft((p) => ({ ...p, fromEmail: e.target.value }))} placeholder="support@webfamily.in" className="h-9 text-sm font-sans" />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Reply-To Email</Label>
                        <Input type="email" value={draft.replyTo || ""} onChange={(e) => setDraft((p) => ({ ...p, replyTo: e.target.value }))} placeholder="support@webfamily.in" className="h-9 text-sm font-sans" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Test Recipient Email (Optional)</Label>
                        <Input type="email" value={draft.testEmail || ""} onChange={(e) => setDraft((p) => ({ ...p, testEmail: e.target.value }))} placeholder="recipient@gmail.com (blank = handshake only)" className="h-9 text-sm font-sans" />
                      </div>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-border/70 px-3.5 py-2">
                      <span className="text-xs text-muted-foreground">Ignore self-signed TLS certificate errors</span>
                      <Switch checked={Boolean(draft.ignoreTls)} onCheckedChange={(v) => setDraft((p) => ({ ...p, ignoreTls: v }))} />
                    </div>
                  </>
                )}

                {/* ── RESEND ── */}
                {activeItem.id === "resend" && (
                  <>
                    <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Use Resend as Active Email Driver</p>
                        <p className="text-[11px] text-muted-foreground">Dispatch platform mail directly through Resend HTTPS API instead of SMTP.</p>
                      </div>
                      <Switch checked={Boolean(draft.setActiveDriver)} onCheckedChange={(v) => setDraft((p) => ({ ...p, setActiveDriver: v, enabled: v ? true : p.enabled }))} />
                    </div>
                    <SecretInput fieldKey="apiKey" label="Resend API Key" placeholder="re_xxxxxxxxxxxxxxxxxxxxxxxx" hasStored={draft.hasApiKey} />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Sender Display Name</Label>
                        <Input value={draft.fromName || ""} onChange={(e) => setDraft((p) => ({ ...p, fromName: e.target.value }))} placeholder="Master HRMS" className="h-9 text-xs" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Verified From Email</Label>
                        <Input type="email" value={draft.fromEmail || ""} onChange={(e) => setDraft((p) => ({ ...p, fromEmail: e.target.value }))} placeholder="notifications@masterhrms.com" className="h-9 text-xs" />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Reply-To Email</Label>
                        <Input type="email" value={draft.replyTo || ""} onChange={(e) => setDraft((p) => ({ ...p, replyTo: e.target.value }))} placeholder="support@masterhrms.com" className="h-9 text-xs" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Test Recipient Email (Optional)</Label>
                        <Input type="email" value={draft.testEmail || ""} onChange={(e) => setDraft((p) => ({ ...p, testEmail: e.target.value }))} placeholder="you@company.com (blank = verify key)" className="h-9 text-xs" />
                      </div>
                    </div>
                  </>
                )}

                {/* ── RAZORPAY ── */}
                {activeItem.id === "razorpay" && (
                  <>
                    <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Enable Razorpay Gateway</p>
                        <p className="text-[11px] text-muted-foreground">Accept UPI, cards, and NetBanking payments.</p>
                      </div>
                      <Switch checked={Boolean(draft.enabled)} onCheckedChange={(v) => setDraft((p) => ({ ...p, enabled: v }))} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Environment Mode</Label>
                        <Select value={draft.mode || "sandbox"} onValueChange={(v) => setDraft((p) => ({ ...p, mode: v }))}>
                          <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="sandbox">Sandbox (Test)</SelectItem>
                            <SelectItem value="live">Production (Live)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Razorpay Key ID</Label>
                        <Input value={draft.keyId || ""} onChange={(e) => setDraft((p) => ({ ...p, keyId: e.target.value }))} placeholder="rzp_test_... or rzp_live_..." className="h-9 text-xs font-mono" />
                      </div>
                    </div>
                    <SecretInput fieldKey="keySecret" label="Razorpay Key Secret" placeholder="Enter Razorpay Key Secret" hasStored={draft.hasSecret} />
                    <SecretInput fieldKey="webhookSecret" label="Webhook Signing Secret (Optional)" placeholder="Enter Razorpay Webhook Secret" hasStored={draft.hasWebhookSecret} />
                  </>
                )}

                {/* ── PAYPAL ── */}
                {activeItem.id === "paypal" && (
                  <>
                    <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Enable PayPal Gateway</p>
                        <p className="text-[11px] text-muted-foreground">Accept global PayPal subscriptions and checkouts.</p>
                      </div>
                      <Switch checked={Boolean(draft.enabled)} onCheckedChange={(v) => setDraft((p) => ({ ...p, enabled: v }))} />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Environment Mode</Label>
                      <Select value={draft.mode || "sandbox"} onValueChange={(v) => setDraft((p) => ({ ...p, mode: v }))}>
                        <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="sandbox">Sandbox</SelectItem>
                          <SelectItem value="live">Live Production</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">PayPal Client ID</Label>
                      <Input value={draft.clientId || ""} onChange={(e) => setDraft((p) => ({ ...p, clientId: e.target.value }))} placeholder="Enter PayPal Client ID" className="h-9 text-xs font-mono" />
                    </div>
                    <SecretInput fieldKey="secret" label="PayPal Client Secret" placeholder="Enter PayPal Client Secret" hasStored={draft.hasSecret} />
                  </>
                )}

                {/* ── STRIPE ── */}
                {activeItem.id === "stripe" && (
                  <>
                    <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Enable Stripe Gateway</p>
                        <p className="text-[11px] text-muted-foreground">International card billing and automated dunning.</p>
                      </div>
                      <Switch checked={Boolean(draft.enabled)} onCheckedChange={(v) => setDraft((p) => ({ ...p, enabled: v }))} />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Stripe Publishable Key</Label>
                      <Input value={draft.publishableKey || ""} onChange={(e) => setDraft((p) => ({ ...p, publishableKey: e.target.value }))} placeholder="pk_test_... or pk_live_..." className="h-9 text-xs font-mono" />
                    </div>
                    <SecretInput fieldKey="secretKey" label="Stripe Secret Key" placeholder="sk_test_... or sk_live_..." hasStored={draft.hasSecret} />
                    <SecretInput fieldKey="webhookSecret" label="Stripe Webhook Signing Secret" placeholder="whsec_..." hasStored={draft.hasWebhookSecret} />
                  </>
                )}

                {/* ── CLOUDFLARE R2 ── */}
                {activeItem.id === "r2" && (
                  <>
                    <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Use Cloudflare R2 as Active Storage Driver</p>
                        <p className="text-[11px] text-muted-foreground">Assign dedicated per-organization buckets under Cloudflare R2.</p>
                      </div>
                      <Switch checked={Boolean(draft.setActiveDriver)} onCheckedChange={(v) => setDraft((p) => ({ ...p, setActiveDriver: v }))} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Master Bucket</Label>
                        <Input value={draft.bucket || ""} onChange={(e) => setDraft((p) => ({ ...p, bucket: e.target.value }))} className="h-9 text-xs font-mono" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Location</Label>
                        <Input value={draft.location || "APAC"} onChange={(e) => setDraft((p) => ({ ...p, location: e.target.value }))} className="h-9 text-xs font-mono" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Account ID</Label>
                        <Input value={draft.accountId || ""} onChange={(e) => setDraft((p) => ({ ...p, accountId: e.target.value }))} className="h-9 text-xs font-mono" />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">R2 S3 API Endpoint</Label>
                      <Input value={draft.endpoint || ""} onChange={(e) => setDraft((p) => ({ ...p, endpoint: e.target.value }))} className="h-9 text-xs font-mono" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">R2 Access Key ID</Label>
                        <Input value={draft.accessKey || ""} onChange={(e) => setDraft((p) => ({ ...p, accessKey: e.target.value }))} placeholder="R2 S3 Access Key ID" className="h-9 text-xs font-mono" />
                      </div>
                      <SecretInput fieldKey="secretKey" label="R2 Secret Access Key" placeholder="R2 S3 Secret Access Key" hasStored={draft.hasSecret} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Catalog URL</Label>
                        <Input value={draft.catalogUrl || ""} onChange={(e) => setDraft((p) => ({ ...p, catalogUrl: e.target.value }))} className="h-9 text-xs font-mono" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Warehouse Name</Label>
                        <Input value={draft.warehouseName || ""} onChange={(e) => setDraft((p) => ({ ...p, warehouseName: e.target.value }))} className="h-9 text-xs font-mono" />
                      </div>
                    </div>
                    <SecretInput fieldKey="cfApiToken" label="Cloudflare API Token (Optional)" placeholder="Token with R2 Bucket Write permission" hasStored={draft.hasCfToken} />
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-muted-foreground">Manage dedicated tenant R2 buckets &amp; browse objects</span>
                      <Button type="button" size="xs" variant="outline" asChild className="gap-1">
                        <Link href="/super/files/storage">
                          Open R2 Explorer <ExternalLink className="size-3" />
                        </Link>
                      </Button>
                    </div>
                  </>
                )}

                {/* ── AWS S3 ── */}
                {activeItem.id === "s3" && (
                  <>
                    <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Use AWS S3 as Active Storage Driver</p>
                        <p className="text-[11px] text-muted-foreground">Store encrypted platform and tenant vaults in Amazon S3.</p>
                      </div>
                      <Switch checked={Boolean(draft.setActiveDriver)} onCheckedChange={(v) => setDraft((p) => ({ ...p, setActiveDriver: v }))} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">S3 Bucket Name</Label>
                        <Input value={draft.bucket || ""} onChange={(e) => setDraft((p) => ({ ...p, bucket: e.target.value }))} placeholder="my-hrms-prod-bucket" className="h-9 text-xs font-mono" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">AWS Region</Label>
                        <Input value={draft.region || "ap-south-1"} onChange={(e) => setDraft((p) => ({ ...p, region: e.target.value }))} placeholder="ap-south-1" className="h-9 text-xs font-mono" />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Custom S3 Endpoint (Optional)</Label>
                      <Input value={draft.endpoint || ""} onChange={(e) => setDraft((p) => ({ ...p, endpoint: e.target.value }))} placeholder="Leave blank for standard AWS S3" className="h-9 text-xs font-mono" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">IAM Access Key ID</Label>
                        <Input value={draft.accessKey || ""} onChange={(e) => setDraft((p) => ({ ...p, accessKey: e.target.value }))} placeholder="AKIA..." className="h-9 text-xs font-mono" />
                      </div>
                      <SecretInput fieldKey="secretKey" label="IAM Secret Access Key" placeholder="Enter AWS Secret Access Key" hasStored={draft.hasSecret} />
                    </div>
                  </>
                )}

                {/* ── GOOGLE CLOUD STORAGE (GCS) ── */}
                {activeItem.id === "gcs" && (
                  <>
                    <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Use GCS as Active Storage Driver</p>
                        <p className="text-[11px] text-muted-foreground">Store encrypted platform vaults in Google Cloud Storage.</p>
                      </div>
                      <Switch checked={Boolean(draft.setActiveDriver)} onCheckedChange={(v) => setDraft((p) => ({ ...p, setActiveDriver: v }))} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">GCS Bucket Name</Label>
                        <Input value={draft.bucket || ""} onChange={(e) => setDraft((p) => ({ ...p, bucket: e.target.value }))} placeholder="masterhrms-gcs-vault" className="h-9 text-xs font-mono" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">GCP Project ID</Label>
                        <Input value={draft.projectId || ""} onChange={(e) => setDraft((p) => ({ ...p, projectId: e.target.value }))} placeholder="my-gcp-project-id" className="h-9 text-xs font-mono" />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-semibold">GCP Service Account JSON</Label>
                        <span className="text-[10px] text-emerald-600">{draft.hasSecret ? "Encrypted & Stored" : "Not set"}</span>
                      </div>
                      <Textarea
                        rows={4}
                        value={draft.serviceAccountJson || ""}
                        onChange={(e) => setDraft((p) => ({ ...p, serviceAccountJson: e.target.value }))}
                        placeholder='{"type":"service_account","project_id":"...","client_email":"...","private_key":"-----BEGIN PRIVATE KEY-----..."}'
                        className="text-xs font-mono"
                      />
                    </div>
                  </>
                )}

                {/* ── SMS GATEWAY ── */}
                {activeItem.id === "sms" && (
                  <>
                    <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Enable SMS Delivery Gateway</p>
                        <p className="text-[11px] text-muted-foreground">Send 2FA OTPs and urgent shift alerts via SMS.</p>
                      </div>
                      <Switch checked={Boolean(draft.enabled)} onCheckedChange={(v) => setDraft((p) => ({ ...p, enabled: v }))} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">SMS Provider</Label>
                        <Select value={draft.provider || "fast2sms"} onValueChange={(v) => setDraft((p) => ({ ...p, provider: v }))}>
                          <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="fast2sms">Fast2SMS (India DLT)</SelectItem>
                            <SelectItem value="msg91">MSG91 Enterprise</SelectItem>
                            <SelectItem value="twilio">Twilio Global SMS</SelectItem>
                            <SelectItem value="mock-sandbox">Sandbox Logger</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">DLT / Alpha Sender ID</Label>
                        <Input value={draft.senderId || ""} onChange={(e) => setDraft((p) => ({ ...p, senderId: e.target.value }))} maxLength={11} placeholder="MHRMS" className="h-9 text-xs font-mono" />
                      </div>
                    </div>
                    <SecretInput fieldKey="apiKey" label="API Key / Auth Token" placeholder="Enter SMS API key or auth token" hasStored={draft.hasKey} />
                  </>
                )}

                {/* ── DEDICATED META EMBEDDED SIGNUP CONFIG ── */}
                {activeItem.id === "whatsapp-embedded-signup" && (
                  <>
                    {statusMap["whatsapp-embedded-signup"].active && (
                      <div className="flex items-center justify-between gap-3 flex-wrap rounded-lg border border-emerald-500/30 bg-emerald-500/[0.06] px-3.5 py-2.5">
                        <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="size-4 shrink-0" />
                          <span className="font-semibold">
                            Meta Embedded Signup App is active ({draft.metaAppId}) — ready for one-click WABA onboarding.
                          </span>
                        </div>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => openIntegration("whatsapp")}
                          className="gap-1 shrink-0"
                        >
                          Open WhatsApp Gateway
                          <ExternalLink className="size-3" />
                        </Button>
                      </div>
                    )}
                    <div
                      data-testid="meta-embedded-signup-dedicated-panel"
                      className="flex items-center justify-between gap-3 rounded-lg border border-blue-500/25 bg-blue-500/[0.04] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground">Enable Meta Embedded Signup Flow</p>
                        <p className="text-[11px] text-muted-foreground">
                          Allows Super Admin and all Tenants to click &ldquo;Using Embedded Signup&rdquo; inside WhatsApp modules using your configured production HTTPS callback.
                        </p>
                      </div>
                      <Switch
                        data-testid="whatsapp-embedded-signup-toggle"
                        className="shrink-0"
                        checked={Boolean(draft.embeddedSignupEnabled)}
                        onCheckedChange={(v) => setDraft((p) => ({ ...p, embeddedSignupEnabled: v }))}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Meta App ID *</Label>
                        <Input
                          data-testid="whatsapp-meta-app-id"
                          value={draft.metaAppId || ""}
                          onChange={(e) => setDraft((p) => ({ ...p, metaAppId: e.target.value }))}
                          placeholder="123456789012345"
                          className="h-9 text-xs font-mono"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Embedded Signup Config ID *</Label>
                        <Input
                          data-testid="whatsapp-embedded-config-id"
                          value={draft.embeddedSignupConfigId || ""}
                          onChange={(e) => setDraft((p) => ({ ...p, embeddedSignupConfigId: e.target.value }))}
                          placeholder="987654321098765"
                          className="h-9 text-xs font-mono"
                        />
                      </div>
                    </div>

                    <SecretInput
                      fieldKey="appSecret"
                      label="Meta App Secret * (Server-Side OAuth Code Exchange & Webhook HMAC)"
                      placeholder="Enter Meta App Secret"
                      hasStored={draft.hasAppSecret}
                    />

                    {/* Valid OAuth Redirect URI (.env Production HTTPS) */}
                    <div className="rounded-lg border border-border/80 bg-muted/20 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <i className="ph ph-globe text-base text-primary" />
                          <span className="text-xs font-bold text-foreground">Valid OAuth Redirect URI (Production HTTPS)</span>
                        </div>
                        <Badge variant="info" className="text-[10px]">Facebook Login for Business</Badge>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[11px] font-semibold text-muted-foreground">Production OAuth Redirect URI (.env Configured)</Label>
                        <div className="flex items-center gap-1.5">
                          <Input readOnly data-testid="embedded-prod-oauth-uri" value={draft.prodOAuthCallback || ""} className="h-8 text-[11px] font-mono bg-background" />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 px-2.5 shrink-0"
                            onClick={() => {
                              navigator.clipboard?.writeText(draft.prodOAuthCallback || "");
                              setCopiedFieldKey("prod-oauth");
                              toast.success("Production OAuth Redirect URI copied");
                              setTimeout(() => setCopiedFieldKey(null), 1800);
                            }}
                          >
                            {copiedFieldKey === "prod-oauth" ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                          </Button>
                        </div>
                      </div>

                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        Paste this exact HTTPS URL under <span className="font-semibold text-foreground">Meta App Dashboard &rarr; Facebook Login for Business &rarr; Settings &rarr; Valid OAuth Redirect URIs</span>. Resolved from your production <code className="font-mono text-[10px]">PUBLIC_APP_URL</code> / <code className="font-mono text-[10px]">NEXT_PUBLIC_APP_URL</code> environment config (Meta does not allow <code className="font-mono text-[10px]">localhost</code>).
                      </p>
                    </div>

                    {/* Shared Webhook Callback URL & Verify Token */}
                    <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.04] p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <i className="ph ph-webhooks-logo text-base text-emerald-600" />
                          <span className="text-xs font-bold text-foreground">Shared Meta Webhook Callback &amp; Verify Token</span>
                        </div>
                        <Badge variant="success" className="text-[10px]">Subscribe: messages</Badge>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <Label className="text-[11px] font-semibold text-muted-foreground">Production Webhook Callback URL</Label>
                          <div className="flex items-center gap-1.5">
                            <Input readOnly data-testid="embedded-prod-webhook-url" value={draft.prodWebhookUrl || ""} className="h-8 text-[11px] font-mono bg-background" />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-8 px-2 shrink-0"
                              onClick={() => {
                                navigator.clipboard?.writeText(draft.prodWebhookUrl || "");
                                setCopiedFieldKey("prod-wh");
                                toast.success("Production Webhook URL copied");
                                setTimeout(() => setCopiedFieldKey(null), 1800);
                              }}
                            >
                              {copiedFieldKey === "prod-wh" ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                            </Button>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-[11px] font-semibold text-muted-foreground">Webhook Verify Token</Label>
                          <div className="flex items-center gap-1.5">
                            <Input
                              data-testid="whatsapp-verify-token"
                              value={draft.verifyToken || ""}
                              onChange={(e) => setDraft((p) => ({ ...p, verifyToken: e.target.value }))}
                              placeholder="masterhrms-wa-verify"
                              className="h-8 text-[11px] font-mono bg-background"
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-8 px-2 shrink-0"
                              onClick={() => {
                                navigator.clipboard?.writeText(draft.verifyToken || "");
                                setCopiedVerifyToken(true);
                                toast.success("Verify token copied");
                                setTimeout(() => setCopiedVerifyToken(false), 1800);
                              }}
                            >
                              {copiedVerifyToken ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              title="Generate verify token"
                              className="h-8 px-2 shrink-0"
                              onClick={() => {
                                const randBytes = new Uint8Array(12); crypto.getRandomValues(randBytes); const rand = Array.from(randBytes, (b) => b.toString(16).padStart(2, "0")).join("");
                                setDraft((p) => ({ ...p, verifyToken: `masterhrms-wa-${rand}` }));
                              }}
                            >
                              <RefreshCw className="size-3.5" />
                            </Button>
                          </div>
                        </div>
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        Keep <span className="font-semibold text-foreground">&ldquo;Attach a client certificate to Webhook requests&rdquo;</span> turned <span className="font-semibold text-foreground">OFF</span> in Meta Webhooks settings so Vercel Edge TLS verifies cleanly with HTTP 200.
                      </p>
                    </div>
                  </>
                )}

                {/* ── DEDICATED WHATSAPP BUSINESS GATEWAY (2 TABS: EMBEDDED SIGNUP 1ST, MANUAL CONFIG 2ND) ── */}
                {activeItem.id === "whatsapp" && (() => {
                  const waMeta = (groups?.messaging?.["messaging.whatsapp_embedded_signup_meta"] || {}) as Record<string, any>;
                  const isEmbeddedReady = Boolean(liveWhatsAppStatus?.platformReady ?? statusMap["whatsapp-embedded-signup"].active);
                  const isWaConnected = Boolean(liveWhatsAppStatus?.connected ?? statusMap.whatsapp.active);
                  const activeConnMode = liveWhatsAppStatus?.mode || waMeta?.mode || (statusMap.whatsapp.active ? "manual_token" : "sandbox");
                  const isEmbeddedConnected = isWaConnected && activeConnMode === "embedded_signup";
                  const isManualConnected = isWaConnected && activeConnMode === "manual_token";

                  return (
                  <>
                    {/* 2-Button Connection Method Selector: Embedded Signup (1st) -> Manual Integration (2nd) */}
                    <div
                      data-testid="super-whatsapp-mode-switcher"
                      className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-1.5 rounded-xl border border-border/80 bg-muted/30"
                    >
                      <button
                        type="button"
                        data-testid="super-whatsapp-mode-embedded"
                        onClick={() => {
                          setWhatsappModalMode("embedded");
                          setTestBanner({ status: "idle", message: "" });
                        }}
                        className={`flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-left transition-all border ${
                          whatsappModalMode === "embedded"
                            ? "bg-background border-emerald-500/40 shadow-xs text-foreground"
                            : "border-transparent text-muted-foreground hover:text-foreground hover:bg-background/50"
                        }`}
                      >
                        <div
                          className={`size-9 rounded-lg flex items-center justify-center shrink-0 ${
                            whatsappModalMode === "embedded"
                              ? "bg-emerald-500/15 text-emerald-600"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          <PlugZap className="size-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-bold leading-tight">Using Embedded Signup</p>
                            <Badge
                              variant={isEmbeddedConnected || isEmbeddedReady ? "success" : "warning"}
                              className="text-[9px] px-1.5 py-0"
                            >
                              {isEmbeddedConnected ? "Connected" : isEmbeddedReady ? "Ready" : "Setup"}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                            Uses Meta Embedded Signup config (Production HTTPS)
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        data-testid="super-whatsapp-mode-manual"
                        onClick={() => {
                          setWhatsappModalMode("manual");
                          setTestBanner({ status: "idle", message: "" });
                        }}
                        className={`flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-left transition-all border ${
                          whatsappModalMode === "manual"
                            ? "bg-background border-primary/40 shadow-xs text-foreground"
                            : "border-transparent text-muted-foreground hover:text-foreground hover:bg-background/50"
                        }`}
                      >
                        <div
                          className={`size-9 rounded-lg flex items-center justify-center shrink-0 ${
                            whatsappModalMode === "manual" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                          }`}
                        >
                          <KeyRound className="size-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-bold leading-tight">Manual Integration</p>
                            {isManualConnected && (
                              <Badge variant="success" className="text-[9px] px-1.5 py-0">
                                Connected
                              </Badge>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                            Phone Number ID, WABA &amp; System Token
                          </p>
                        </div>
                      </button>
                    </div>

                    {whatsappModalMode === "embedded" ? (
                      <WhatsAppEmbeddedSignupPlugin
                        scope="PLATFORM"
                        defaultMode="embedded"
                        frameless
                        hideModeSwitch
                        compact
                        onOpenEmbeddedConfig={() => openIntegration("whatsapp-embedded-signup")}
                        onStatusLoaded={handleLiveWhatsAppStatus}
                        onConnectionChange={() => {
                          refetch();
                        }}
                      />
                    ) : (
                      <>
                        <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
                          <div>
                            <p className="text-xs font-semibold text-foreground">Enable Meta WhatsApp Cloud API</p>
                            <p className="text-[11px] text-muted-foreground">Super Admin &amp; platform-only WhatsApp gateway (strictly isolated from tenant workspaces).</p>
                          </div>
                          <Switch checked={Boolean(draft.enabled)} onCheckedChange={(v) => setDraft((p) => ({ ...p, enabled: v }))} />
                        </div>

                        {/* Meta API Credentials */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <Label className="text-xs font-semibold">Phone Number ID</Label>
                            <Input
                              value={draft.phoneNumberId || ""}
                              onChange={(e) => setDraft((p) => ({ ...p, phoneNumberId: e.target.value }))}
                              placeholder="109283746512345"
                              className="h-9 text-xs font-mono"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label className="text-xs font-semibold">WhatsApp Business Account ID (WABA)</Label>
                            <Input
                              value={draft.wabaId || ""}
                              onChange={(e) => setDraft((p) => ({ ...p, wabaId: e.target.value }))}
                              placeholder="Optional WABA ID"
                              className="h-9 text-xs font-mono"
                            />
                          </div>
                        </div>
                        <SecretInput
                          fieldKey="accessToken"
                          label="Permanent System User Access Token"
                          placeholder="EAAG..."
                          hasStored={draft.hasToken}
                        />

                        {/* Meta Webhook Callback URL & Verify Token */}
                        <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.04] p-3.5 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <i className="ph ph-webhooks-logo text-base text-emerald-600" />
                              <span className="text-xs font-bold text-foreground">Meta Webhook Configuration</span>
                            </div>
                            <Badge variant="success" className="text-[10px]">Subscribe: messages</Badge>
                          </div>

                          <div className="space-y-1.5">
                            <Label className="text-xs font-semibold">Webhook Callback URL</Label>
                            <div className="flex items-center gap-2">
                              <Input
                                readOnly
                                data-testid="whatsapp-callback-url"
                                value={draft.callbackUrl || ""}
                                className="h-9 text-xs font-mono bg-background"
                              />
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                data-testid="whatsapp-copy-callback"
                                onClick={() => {
                                  navigator.clipboard?.writeText(draft.callbackUrl || "");
                                  setCopiedCallback(true);
                                  toast.success("WhatsApp Webhook Callback URL copied");
                                  setTimeout(() => setCopiedCallback(false), 2000);
                                }}
                                className="h-9 shrink-0 gap-1.5 text-xs"
                              >
                                {copiedCallback ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                                Copy
                              </Button>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <Label className="text-xs font-semibold">Webhook Verify Token</Label>
                            <div className="flex items-center gap-1.5">
                              <Input
                                data-testid="whatsapp-verify-token"
                                value={draft.verifyToken || ""}
                                onChange={(e) => setDraft((p) => ({ ...p, verifyToken: e.target.value }))}
                                placeholder="masterhrms-wa-verify"
                                className="h-9 text-xs font-mono bg-background"
                              />
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                title="Copy verify token"
                                onClick={() => {
                                  navigator.clipboard?.writeText(draft.verifyToken || "");
                                  setCopiedVerifyToken(true);
                                  toast.success("Verify token copied");
                                  setTimeout(() => setCopiedVerifyToken(false), 2000);
                                }}
                                className="h-9 px-2.5 shrink-0"
                              >
                                {copiedVerifyToken ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                title="Generate new verify token"
                                onClick={() => {
                                  const randBytes = new Uint8Array(12); crypto.getRandomValues(randBytes); const rand = Array.from(randBytes, (b) => b.toString(16).padStart(2, "0")).join("");
                                  setDraft((p) => ({ ...p, verifyToken: `masterhrms-wa-${rand}` }));
                                }}
                                className="h-9 px-2.5 shrink-0"
                              >
                                <RefreshCw className="size-3.5" />
                              </Button>
                            </div>
                          </div>

                          <p className="text-[11px] text-muted-foreground leading-relaxed">
                            In Meta App Dashboard go to <span className="font-semibold text-foreground">WhatsApp &rarr; Configuration &rarr; Webhook</span>, paste the Callback URL and Verify Token above, keep <span className="font-semibold text-foreground">Attach a client certificate</span> turned <span className="font-semibold text-foreground">OFF</span>, click <span className="font-semibold text-foreground">Verify and save</span>, and subscribe to <code className="px-1 py-0.5 rounded bg-muted text-foreground font-mono text-[10px]">messages</code>.
                          </p>
                        </div>

                        {/* Outbound Template & Optional Live Test Recipient */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="space-y-1.5 sm:col-span-2">
                            <Label className="text-xs font-semibold">Default Approved Meta Template</Label>
                            <Input
                              data-testid="whatsapp-default-template"
                              value={draft.defaultTemplate || ""}
                              onChange={(e) => setDraft((p) => ({ ...p, defaultTemplate: e.target.value }))}
                              placeholder="hello_world"
                              className="h-9 text-xs font-mono"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label className="text-xs font-semibold">Template Language</Label>
                            <Input
                              value={draft.templateLanguage || ""}
                              onChange={(e) => setDraft((p) => ({ ...p, templateLanguage: e.target.value }))}
                              placeholder="en_US"
                              className="h-9 text-xs font-mono"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold">Test Recipient WhatsApp Number (Optional)</Label>
                          <Input
                            data-testid="whatsapp-test-phone"
                            value={draft.testPhone || ""}
                            onChange={(e) => setDraft((p) => ({ ...p, testPhone: e.target.value }))}
                            placeholder="919876543210 (leave blank to verify credentials only)"
                            className="h-9 text-xs font-mono"
                          />
                          <p className="text-[11px] text-muted-foreground">
                            Include country code without <code>+</code>. When filled, clicking <strong>Verify Meta WhatsApp API</strong> verifies your token and sends the configured Meta template above.
                          </p>
                        </div>
                      </>
                    )}

                    {/* Triggered Pages, How Messages Fire & Templates Guide */}
                    <div
                      data-testid="whatsapp-triggers-reference"
                      className="rounded-lg border border-border/80 bg-muted/20 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <i className="ph ph-git-branch text-base text-primary" />
                          <span className="text-xs font-bold text-foreground">Triggered Pages, Flows &amp; Templates</span>
                        </div>
                        <span className="text-[10px] font-medium text-muted-foreground">Graph API v20.0</span>
                      </div>

                      <div className="space-y-2 text-[11px]">
                        <div className="rounded-md border border-border/60 bg-background p-2.5 space-y-1">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="font-semibold text-foreground">1. Inbound ESS Bot &amp; Manager Approvals</span>
                            <div className="flex items-center gap-1.5">
                              <code className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">Tenant HR: /hr/communications/whatsapp-bot</code>
                              <span className="text-muted-foreground">&middot;</span>
                              <code className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">Tenant ESS: /me/whatsapp-assistant</code>
                            </div>
                          </div>
                          <p className="text-muted-foreground leading-relaxed">
                            <strong>Trigger:</strong> Employee sends a WhatsApp message to your WABA number (Meta posts to <code className="font-mono text-[10px]">/api/public/whatsapp-ess/webhook</code>) or tests via HR Simulator / Employee Assistant.
                          </p>
                          <p className="text-muted-foreground leading-relaxed">
                            <strong>Format / Commands:</strong> Session text replies within Meta&apos;s 24h window (no pre-approved template required): <code className="font-mono text-[10px]">MENU</code>, <code className="font-mono text-[10px]">LEAVE BALANCE</code>, <code className="font-mono text-[10px]">APPLY LEAVE</code>, <code className="font-mono text-[10px]">ATTENDANCE</code>, <code className="font-mono text-[10px]">PAYSLIP</code>, <code className="font-mono text-[10px]">FORM 130</code>, <code className="font-mono text-[10px]">TICKET</code>, <code className="font-mono text-[10px]">PENDING APPROVALS</code>, <code className="font-mono text-[10px]">APPROVE &lt;id&gt;</code>, <code className="font-mono text-[10px]">REJECT &lt;id&gt;</code>.
                          </p>
                        </div>

                        <div className="rounded-md border border-border/60 bg-background p-2.5 space-y-1">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="font-semibold text-foreground">2. Outbound WhatsApp Alerts &amp; Templates</span>
                            <Link href="/whatsapp-alerts" className="text-primary hover:underline font-mono text-[10px] inline-flex items-center gap-0.5">
                              /whatsapp-alerts <ExternalLink className="size-2.5" />
                            </Link>
                          </div>
                          <p className="text-muted-foreground leading-relaxed">
                            <strong>Trigger:</strong> Manual / API dispatch via <code className="font-mono text-[10px]">POST /api/alerts/whatsapp/send</code> and <code className="font-mono text-[10px]">POST /api/alerts/whatsapp</code> (automatically falls back to these Platform credentials when tenant keys are blank).
                          </p>
                          <p className="text-muted-foreground leading-relaxed">
                            <strong>Templates:</strong> Uses Meta-approved template payloads (<code className="font-mono text-[10px]">type: &quot;template&quot;</code>, e.g. <code className="font-mono text-[10px]">hello_world</code>) for business-initiated messages outside 24h. Managed trigger templates: Onboarding, Payslip Generated, Leave Approved/Rejected, Check-in Delayed, Appraisal Completed.
                          </p>
                        </div>
                      </div>
                    </div>
                  </>
                  );
                })()}

                {/* ── OAUTH PROVIDERS ── */}
                {activeItem.id.startsWith("oauth-") && (
                  <>
                    {(activeItem.id === "oauth-google-auth" ||
                      activeItem.id === "oauth-google-mail" ||
                      activeItem.id === "oauth-microsoft-auth" ||
                      activeItem.id === "oauth-microsoft-mail") && (
                      <div className="rounded-lg border border-sky-500/25 bg-sky-500/[0.05] px-3.5 py-2.5 text-[11px] text-sky-800 dark:text-sky-200 leading-relaxed">
                        {activeItem.id.startsWith("oauth-google-") ? (
                          <span>
                            <strong>Shared Google OAuth App:</strong> Saving here updates the central Google Cloud Client ID &amp; Secret used by both <strong>Google Auth (SSO)</strong> and <strong>Google Mail (Gmail)</strong>, while registering this dedicated redirect URI below.
                          </span>
                        ) : (
                          <span>
                            <strong>Shared Microsoft Entra App:</strong> Saving here updates the central Azure AD Client ID, Secret &amp; Tenant Authority used by both <strong>Microsoft Auth (SSO)</strong> and <strong>Microsoft Mail (Outlook)</strong>.
                          </span>
                        )}
                      </div>
                    )}
                    <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Enable {activeItem.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {activeItem.id === "oauth-google-mail" || activeItem.id === "oauth-microsoft-mail"
                            ? "Allow 1-click mailbox OAuth connection on /email."
                            : "Show this login button on platform and workspace sign-in screens."}
                        </p>
                      </div>
                      <Switch checked={Boolean(draft.enabled)} onCheckedChange={(v) => setDraft((p) => ({ ...p, enabled: v }))} />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">
                        {activeItem.id === "oauth-facebook" ? "Facebook App ID" : activeItem.id === "oauth-apple" ? "Apple Service / Client ID" : "Client ID"}
                      </Label>
                      <Input value={draft.clientId || ""} onChange={(e) => setDraft((p) => ({ ...p, clientId: e.target.value }))} placeholder="Enter OAuth Client / App ID" className="h-9 text-xs font-mono" />
                    </div>
                    {activeItem.id === "oauth-apple" ? (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <Label className="text-xs font-semibold">Apple Team ID</Label>
                            <Input value={draft.teamId || ""} onChange={(e) => setDraft((p) => ({ ...p, teamId: e.target.value }))} placeholder="10-char Team ID" className="h-9 text-xs font-mono" />
                          </div>
                          <div className="space-y-1.5">
                            <Label className="text-xs font-semibold">Apple Key ID</Label>
                            <Input value={draft.keyId || ""} onChange={(e) => setDraft((p) => ({ ...p, keyId: e.target.value }))} placeholder="10-char Key ID" className="h-9 text-xs font-mono" />
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Label className="text-xs font-semibold">Apple Private Key (.p8 PEM)</Label>
                            <span className="text-[10px] text-emerald-600">{draft.hasSecret ? "Encrypted & Stored" : "Not set"}</span>
                          </div>
                          <Textarea rows={3} value={draft.privateKey || ""} onChange={(e) => setDraft((p) => ({ ...p, privateKey: e.target.value }))} placeholder="-----BEGIN PRIVATE KEY-----..." className="text-xs font-mono" />
                        </div>
                      </>
                    ) : (
                      <div className="space-y-2">
                        {draft.secretDecryptError && (
                          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                            The stored Client Secret was encrypted with a different environment&apos;s <code className="font-mono">SETTINGS_ENCRYPTION_KEY</code> (e.g. production vs local) and cannot be decrypted here. Paste &amp; save the Client Secret below to re-encrypt it for this environment, or set the matching <code className="font-mono">SETTINGS_ENCRYPTION_KEY</code> in <code className="font-mono">server/.env</code>.
                          </div>
                        )}
                        <SecretInput
                          fieldKey="clientSecret"
                          label={activeItem.id === "oauth-facebook" ? "Facebook App Secret" : "Client Secret"}
                          placeholder="Enter Client Secret"
                          hasStored={draft.hasSecret && !draft.secretDecryptError}
                        />
                      </div>
                    )}
                    {(activeItem.id === "oauth-microsoft-auth" || activeItem.id === "oauth-microsoft-mail") && (
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Directory (Tenant) ID</Label>
                        <Input value={draft.tenantId || "common"} onChange={(e) => setDraft((p) => ({ ...p, tenantId: e.target.value }))} placeholder="common or Azure Tenant GUID" className="h-9 text-xs font-mono" />
                      </div>
                    )}
                    {activeItem.id === "oauth-zoho" && (
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Zoho Data Center Region</Label>
                        <Select value={draft.zohoRegion || "in"} onValueChange={(v) => setDraft((p) => ({ ...p, zohoRegion: v }))}>
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="in">India (.in)</SelectItem>
                            <SelectItem value="com">Global / US (.com)</SelectItem>
                            <SelectItem value="eu">Europe (.eu)</SelectItem>
                            <SelectItem value="com.au">Australia (.com.au)</SelectItem>
                            <SelectItem value="jp">Japan (.jp)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">
                        {activeItem.id === "oauth-google-mail" || activeItem.id === "oauth-microsoft-mail"
                          ? `Dedicated Mailbox OAuth Redirect URI (${activeItem.name})`
                          : `Dedicated Authorized Redirect / Callback URI (${activeItem.name})`}
                      </Label>
                      <div className="flex items-center gap-2">
                        <Input readOnly value={draft.callbackUrl || ""} className="h-9 text-xs font-mono bg-muted/40" />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            navigator.clipboard?.writeText(draft.callbackUrl || "");
                            setCopiedCallback(true);
                            toast.success("Callback URI copied");
                            setTimeout(() => setCopiedCallback(false), 2000);
                          }}
                          className="h-9 shrink-0"
                        >
                          {copiedCallback ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                        </Button>
                      </div>
                    </div>
                  </>
                )}

                {/* ── DEDICATED GOOGLE WORKSPACE & MICROSOFT 365 PRODUCTIVITY APPS ── */}
                {isProductivityCatalogId(activeItem.id) && (() => {
                  const meta = PRODUCTIVITY_APP_META[activeItem.id];
                  const baseOrigin = (
                    String(draft.callbackBaseUrl || "").trim() ||
                    String(draft.fallbackOrigin || "https://masterhrms.com")
                  ).replace(/\/+$/, "");
                  const dedicatedRedirectUri = `${baseOrigin}${meta.callbackSuffix}`;
                  const gCloud = prodData?.googleCloud;

                  return (
                    <>
                      <div className="rounded-lg border border-sky-500/25 bg-sky-500/[0.05] px-3.5 py-2.5 text-[11px] text-sky-800 dark:text-sky-200 leading-relaxed">
                        {meta.vendor === "google" ? (
                          <span>
                            <strong>Shared Google Workspace Productivity App:</strong> Shares OAuth credentials with Google Slides, Sheets, Calendar, Forms, Docs &amp; Meet so tenants connect via one-click OAuth. Register this dedicated URI in Google Cloud Console.
                          </span>
                        ) : meta.vendor === "zoom" ? (
                          <span>
                            <strong>Zoom Meeting One-Click OAuth &amp; Scheduling Flow:</strong> Configure your central Zoom Marketplace OAuth 2.0 App here. Tenant Admins connect in one click, and <strong>Schedule &amp; Create Zoom Meetings</strong> creates live Zoom meetings via <code className="font-mono text-[10px]">POST /v2/users/me/meetings</code>.
                          </span>
                        ) : meta.vendor === "zoho" ? (
                          <span>
                            <strong>Zoho Meeting One-Click OAuth &amp; Scheduling Flow:</strong> Configure your central Zoho API Console OAuth 2.0 App here. Select your Zoho Data Center and register the dedicated Redirect URI below so Tenant Admins can connect &amp; create live Zoho Meetings in one click.
                          </span>
                        ) : (
                          <span>
                            <strong>Shared Microsoft 365 Productivity App:</strong> Shares Azure Entra ID OAuth credentials with Microsoft Teams, OneNote, and Outlook Calendar. Register this dedicated URI in your Microsoft Entra App Registration.
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
                        <div>
                          <p className="text-xs font-semibold text-foreground">
                            Enable One-Click {meta.appName} Connect
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Allows Tenant Admins to connect {meta.appName} using the shared platform OAuth app.
                          </p>
                        </div>
                        <Switch
                          checked={Boolean(draft.enabled)}
                          onCheckedChange={(v) => setDraft((p) => ({ ...p, enabled: v }))}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold">
                            {meta.vendor === "google"
                              ? "Google OAuth Client ID *"
                              : meta.vendor === "zoom"
                                ? "Zoom OAuth Client ID *"
                                : meta.vendor === "zoho"
                                  ? "Zoho OAuth Client ID *"
                                  : "Azure Application (Client) ID *"}
                          </Label>
                          <Input
                            value={draft.clientId || ""}
                            onChange={(e) => setDraft((p) => ({ ...p, clientId: e.target.value }))}
                            placeholder={
                              meta.vendor === "google"
                                ? "123456-xxxx.apps.googleusercontent.com"
                                : meta.vendor === "zoom"
                                  ? "Zoom Marketplace App Client ID"
                                  : meta.vendor === "zoho"
                                    ? "1000.XXXXXXXXXXXX"
                                    : "Azure App Registration Client ID"
                            }
                            className="h-9 text-xs font-mono"
                          />
                        </div>
                        <SecretInput
                          fieldKey="clientSecret"
                          label="Client Secret *"
                          placeholder={
                            meta.vendor === "google"
                              ? "GOCSPX-..."
                              : meta.vendor === "zoom"
                                ? "Zoom OAuth Client Secret"
                                : meta.vendor === "zoho"
                                  ? "Zoho OAuth Client Secret"
                                  : "Azure Client Secret Value"
                          }
                          hasStored={draft.hasSecret}
                        />
                      </div>

                      {meta.vendor === "onenote" && (
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold">Azure Tenant Authority</Label>
                          <Input
                            value={draft.azureTenantId || "common"}
                            onChange={(e) => setDraft((p) => ({ ...p, azureTenantId: e.target.value }))}
                            placeholder="common"
                            className="h-9 text-xs font-mono"
                          />
                        </div>
                      )}

                      {meta.vendor === "zoho" && (
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold">Zoho Data Center Region</Label>
                          <Select
                            value={draft.zohoRegion || "com"}
                            onValueChange={(v) => setDraft((p) => ({ ...p, zohoRegion: v }))}
                          >
                            <SelectTrigger className="h-9 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="com">United States (.com)</SelectItem>
                              <SelectItem value="in">India (.in)</SelectItem>
                              <SelectItem value="eu">Europe (.eu)</SelectItem>
                              <SelectItem value="com.au">Australia (.com.au)</SelectItem>
                              <SelectItem value="jp">Japan (.jp)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      )}

                      {meta.vendor === "zoom" && (
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold">Zoom Account ID (Optional — for S2S Verification)</Label>
                          <Input
                            value={draft.accountId || ""}
                            onChange={(e) => setDraft((p) => ({ ...p, accountId: e.target.value }))}
                            placeholder="Leave blank for standard OAuth 2.0 App, or enter S2S Account ID to test token issuance"
                            className="h-9 text-xs font-mono"
                          />
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <Label className="text-xs font-semibold">Platform Callback Base URL</Label>
                          <div className="flex items-center gap-3">
                            {typeof window !== "undefined" && (
                              <button
                                type="button"
                                onClick={() => setDraft((p) => ({ ...p, callbackBaseUrl: window.location.origin }))}
                                className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                              >
                                Use {window.location.origin}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDraft((p) => ({ ...p, callbackBaseUrl: "https://masterhrms.com" }))}
                              className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                            >
                              Use https://masterhrms.com
                            </button>
                          </div>
                        </div>
                        <Input
                          value={draft.callbackBaseUrl || ""}
                          onChange={(e) => setDraft((p) => ({ ...p, callbackBaseUrl: e.target.value }))}
                          placeholder={draft.fallbackOrigin || "https://masterhrms.com"}
                          className="h-9 text-xs font-mono"
                        />
                      </div>

                      {meta.vendor === "zoom" && (
                        <div className="rounded-lg border border-border/80 bg-muted/20 p-3.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <Label className="text-xs font-bold text-foreground">Zoom Inbound Event Webhook URL</Label>
                            <Badge variant="secondary" className="text-[10px]">POST Webhook</Badge>
                          </div>
                          <div className="flex items-center gap-2">
                            <Input readOnly value={`${baseOrigin}/api/webhooks/zoom`} className="h-8 text-[11px] font-mono bg-background" />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                navigator.clipboard?.writeText(`${baseOrigin}/api/webhooks/zoom`);
                                toast.success("Zoom Webhook URL copied");
                              }}
                              className="h-8 shrink-0"
                            >
                              <Copy className="size-3.5" />
                            </Button>
                          </div>
                          <p className="text-[11px] text-muted-foreground leading-relaxed">
                            1. Register the OAuth Redirect URI below in Zoom Marketplace (OAuth Allow List). 2. Enable One-Click &amp; Save. 3. Tenants connect Zoom and schedule live Zoom meetings in <strong>HR → Zoom Meetings</strong>.
                          </p>
                        </div>
                      )}

                      {meta.vendor === "google" && gCloud && (
                        <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                            Project <strong className="font-mono">{gCloud.projectId}</strong> · {gCloud.enabledApis?.length || 9} APIs Enabled
                          </span>
                          <Badge variant="success" className="text-[10px]">Production Ready</Badge>
                        </div>
                      )}

                      <div className="rounded-lg border border-border/80 bg-muted/20 p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <Label className="text-xs font-bold text-foreground">
                            Dedicated {meta.appName} Redirect URI
                          </Label>
                          <a
                            href={meta.vendor === "google" ? (gCloud?.consoleCredentialsUrl || meta.defaultConsoleUrl) : meta.defaultConsoleUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-1"
                          >
                            {meta.consoleLabel} <ExternalLink className="size-3" />
                          </a>
                        </div>
                        <div className="flex items-center gap-2">
                          <Input readOnly value={dedicatedRedirectUri} className="h-8 text-[11px] font-mono bg-background" />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              navigator.clipboard?.writeText(dedicatedRedirectUri);
                              setCopiedCallback(true);
                              toast.success(`${meta.appName} Redirect URI copied`);
                              setTimeout(() => setCopiedCallback(false), 1800);
                            }}
                            className="h-8 shrink-0"
                          >
                            {copiedCallback ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                          </Button>
                        </div>
                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                          {meta.apiRequirement} Scopes: <code className="font-mono text-[10px]">{meta.scopesLabel}</code>
                        </p>
                      </div>
                    </>
                  );
                })()}

                {/* ── APPLE ICLOUD MAIL CONFIG, TESTING & PUBLISH ── */}
                {activeItem.id === "icloud-mail" && (
                  <div className="space-y-4">
                    <div
                      className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 ${
                        draft.published
                          ? "border-emerald-500/30 bg-emerald-500/10"
                          : "border-violet-500/30 bg-violet-500/10"
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge
                            className={
                              draft.published
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[10px]"
                                : "bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/25 text-[10px]"
                            }
                          >
                            {draft.published ? "Published · Live Add-on" : "Pre-Booking · Coming Soon"}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {draft.published
                            ? "iCloud Mail is live across Marketplace, Tenant Add-ons, and Email Account connection flows."
                            : "Configure and test Apple iCloud IMAP/SMTP below. Click Publish Add-on to unlock it across Marketplace and Tenant Email settings."}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Enable Apple iCloud Mail Configuration</p>
                        <p className="text-[11px] text-muted-foreground">Allow Tenants with the iCloud Mail add-on to connect @icloud.com and @me.com accounts.</p>
                      </div>
                      <Switch checked={Boolean(draft.enabled)} onCheckedChange={(v) => setDraft((p) => ({ ...p, enabled: v }))} />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Incoming Protocol</Label>
                        <Select
                          value={draft.incomingProtocol || "IMAP"}
                          onValueChange={(v) =>
                            setDraft((p) => ({
                              ...p,
                              incomingProtocol: v,
                              incomingPort: v === "POP3" ? "995" : "993",
                            }))
                          }
                        >
                          <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="IMAP">IMAP</SelectItem>
                            <SelectItem value="POP3">POP3</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Incoming Host</Label>
                        <Input
                          value={draft.incomingHost || ""}
                          onChange={(e) => setDraft((p) => ({ ...p, incomingHost: e.target.value }))}
                          placeholder="imap.mail.me.com"
                          className="h-9 text-xs font-mono"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold">Port</Label>
                          <Input
                            type="number"
                            value={draft.incomingPort || "993"}
                            onChange={(e) => setDraft((p) => ({ ...p, incomingPort: e.target.value }))}
                            className="h-9 text-xs font-mono"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold">Security</Label>
                          <Select
                            value={draft.incomingSecurity || "SSL/TLS"}
                            onValueChange={(v) => setDraft((p) => ({ ...p, incomingSecurity: v }))}
                          >
                            <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="SSL/TLS">SSL/TLS</SelectItem>
                              <SelectItem value="STARTTLS">STARTTLS</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1.5 sm:col-span-1">
                        <Label className="text-xs font-semibold">Outgoing SMTP Host</Label>
                        <Input
                          value={draft.smtpHost || ""}
                          onChange={(e) => setDraft((p) => ({ ...p, smtpHost: e.target.value }))}
                          placeholder="smtp.mail.me.com"
                          className="h-9 text-xs font-mono"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">SMTP Port</Label>
                        <Input
                          type="number"
                          value={draft.smtpPort || "587"}
                          onChange={(e) => setDraft((p) => ({ ...p, smtpPort: e.target.value }))}
                          className="h-9 text-xs font-mono"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">SMTP Security</Label>
                        <Select
                          value={draft.smtpSecurity || "STARTTLS"}
                          onValueChange={(v) => setDraft((p) => ({ ...p, smtpSecurity: v }))}
                        >
                          <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="STARTTLS">STARTTLS</SelectItem>
                            <SelectItem value="SSL/TLS">SSL/TLS</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-3">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Optional Apple Test Credentials</p>
                        <p className="text-[11px] text-muted-foreground">
                          Leave blank to test TLS/STARTTLS reachability against Apple servers, or enter an @icloud.com email + App-Specific Password to test full authentication.
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold">Test Apple ID / iCloud Email</Label>
                          <Input
                            type="email"
                            value={draft.testEmail || ""}
                            onChange={(e) => setDraft((p) => ({ ...p, testEmail: e.target.value }))}
                            placeholder="qa@icloud.com"
                            className="h-9 text-xs"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <Label className="text-xs font-semibold">App-Specific Password</Label>
                            <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                              {draft.hasTestAppPassword ? "Encrypted & Stored" : "Optional"}
                            </span>
                          </div>
                          <div className="relative">
                            <Input
                              type={showIcloudTestPassword ? "text" : "password"}
                              value={draft.testAppPassword === MASK ? "" : String(draft.testAppPassword || "")}
                              onChange={(e) => setDraft((p) => ({ ...p, testAppPassword: e.target.value }))}
                              placeholder={draft.hasTestAppPassword ? "Stored securely (type to replace)" : "xxxx-xxxx-xxxx-xxxx"}
                              autoComplete="new-password"
                              className="h-9 text-xs pr-9 font-sans"
                            />
                            <button
                              type="button"
                              onClick={() => setShowIcloudTestPassword((v) => !v)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                              aria-label={showIcloudTestPassword ? "Hide password" : "Show password"}
                            >
                              {showIcloudTestPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── PUSHER WEBSOCKETS ── */}
                {activeItem.id === "pusher" && (
                  <>
                    <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Enable Pusher WebSockets</p>
                        <p className="text-[11px] text-muted-foreground">Broadcast live notifications, chat messages, and portal updates.</p>
                      </div>
                      <Switch checked={Boolean(draft.enabled)} onCheckedChange={(v) => setDraft((p) => ({ ...p, enabled: v }))} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Pusher App ID</Label>
                        <Input value={draft.appId || ""} onChange={(e) => setDraft((p) => ({ ...p, appId: e.target.value }))} placeholder="e.g. 2208449" className="h-9 text-xs font-mono" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Cluster</Label>
                        <Select value={draft.cluster || "ap2"} onValueChange={(v) => setDraft((p) => ({ ...p, cluster: v }))}>
                          <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {PUSHER_CLUSTERS.map((c) => (
                              <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Pusher App Key</Label>
                      <Input value={draft.key || ""} onChange={(e) => setDraft((p) => ({ ...p, key: e.target.value }))} placeholder="Public Pusher Key" className="h-9 text-xs font-mono" />
                    </div>
                    <SecretInput fieldKey="secret" label="Pusher App Secret" placeholder="Enter Pusher Secret" hasStored={draft.hasSecret} />
                  </>
                )}

                {/* ── FIREBASE PUSH (FCM) ── */}
                {activeItem.id === "firebase" && (
                  <>
                    <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Enable Firebase Push Notifications (FCM)</p>
                        <p className="text-[11px] text-muted-foreground">Deliver browser and mobile push alerts via Firebase Cloud Messaging.</p>
                      </div>
                      <Switch checked={Boolean(draft.enabled)} onCheckedChange={(v) => setDraft((p) => ({ ...p, enabled: v }))} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Firebase Project ID</Label>
                        <Input value={draft.projectId || ""} onChange={(e) => setDraft((p) => ({ ...p, projectId: e.target.value }))} className="h-9 text-xs font-mono" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Web API Key</Label>
                        <Input value={draft.apiKey || ""} onChange={(e) => setDraft((p) => ({ ...p, apiKey: e.target.value }))} className="h-9 text-xs font-mono" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Auth Domain</Label>
                        <Input value={draft.authDomain || ""} onChange={(e) => setDraft((p) => ({ ...p, authDomain: e.target.value }))} className="h-9 text-xs font-mono" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Storage Bucket</Label>
                        <Input value={draft.storageBucket || ""} onChange={(e) => setDraft((p) => ({ ...p, storageBucket: e.target.value }))} className="h-9 text-xs font-mono" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Messaging Sender ID</Label>
                        <Input value={draft.messagingSenderId || ""} onChange={(e) => setDraft((p) => ({ ...p, messagingSenderId: e.target.value }))} className="h-9 text-xs font-mono" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Measurement ID</Label>
                        <Input value={draft.measurementId || ""} onChange={(e) => setDraft((p) => ({ ...p, measurementId: e.target.value }))} className="h-9 text-xs font-mono" />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Firebase App ID</Label>
                      <Input value={draft.appId || ""} onChange={(e) => setDraft((p) => ({ ...p, appId: e.target.value }))} className="h-9 text-xs font-mono" />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Web Push VAPID Public Key</Label>
                      <Input value={draft.vapidKey || ""} onChange={(e) => setDraft((p) => ({ ...p, vapidKey: e.target.value }))} className="h-9 text-xs font-mono" />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-semibold">Firebase Admin Service Account JSON (Optional)</Label>
                        <span className="text-[10px] text-emerald-600">{draft.hasSaJson ? "Encrypted & Stored" : "Not set"}</span>
                      </div>
                      <Textarea
                        rows={3}
                        value={draft.serviceAccountJson || ""}
                        onChange={(e) => setDraft((p) => ({ ...p, serviceAccountJson: e.target.value }))}
                        placeholder='{"type":"service_account","project_id":"your-firebase-project-id",...}'
                        className="text-xs font-mono"
                      />
                    </div>
                  </>
                )}

                {/* Live Test Result Banner */}
                {testBanner.status !== "idle" && (
                  <div
                    data-testid="integration-test-result"
                    className={`rounded-lg border p-3 text-xs flex items-start gap-2 ${testBanner.status === "success"
                      ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                      : "bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300"
                      }`}
                  >
                    {testBanner.status === "success" ? (
                      <CheckCircle2 className="size-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="size-4 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{testBanner.status === "success" ? "Verification Successful" : "Verification Failed"}</p>
                      <p className="mt-0.5 break-words">{testBanner.message}</p>
                      {typeof testBanner.latencyMs === "number" && (
                        <p className="text-[10px] opacity-80 mt-0.5 font-mono">Latency: {testBanner.latencyMs}ms</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
              </SecretFieldContext.Provider>

              <DialogFooter className="border-t border-border/60 pt-3 flex-wrap gap-2 sm:justify-between">
                {activeItem.id === "whatsapp" && whatsappModalMode === "embedded" ? (
                  <div className="flex items-center justify-end w-full">
                    <Button type="button" variant="outline" size="sm" onClick={() => setActiveId(null)}>
                      Close
                    </Button>
                  </div>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      data-testid="integration-run-test-btn"
                      disabled={isTesting}
                      onClick={handleRunTest}
                      className="gap-1.5"
                    >
                      {isTesting ? <Loader2 className="size-3.5 animate-spin" /> : <i className="ph ph-plugs-connected text-sm" />}
                      <span>{isTesting ? "Testing..." : activeItem.testLabel}</span>
                    </Button>
                    <div className="flex items-center gap-2 flex-wrap">
                      <Button type="button" variant="outline" size="sm" onClick={() => setActiveId(null)}>
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        data-testid="integration-save-btn"
                        disabled={isSaving}
                        onClick={handleSave}
                        className="gap-1.5"
                      >
                        {isSaving ? <Loader2 className="size-3.5 animate-spin" /> : <i className="ph ph-floppy-disk text-sm" />}
                        <span>Save Configuration</span>
                      </Button>
                      {activeItem.id === "icloud-mail" && (
                        <Button
                          type="button"
                          size="sm"
                          variant={draft.published ? "outline" : "primary"}
                          data-testid="icloud-publish-btn"
                          disabled={isPublishingIcloud}
                          onClick={handlePublishToggleIcloud}
                          className="gap-1.5"
                        >
                          {isPublishingIcloud ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : draft.published ? (
                            <i className="ph ph-eye-slash text-sm" />
                          ) : (
                            <i className="ph ph-rocket-launch text-sm" />
                          )}
                          <span>
                            {isPublishingIcloud
                              ? "Updating..."
                              : draft.published
                                ? "Unpublish (Pre-Booking)"
                                : "Publish Add-on"}
                          </span>
                        </Button>
                      )}
                    </div>
                  </>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
