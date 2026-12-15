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

export type PlatformIntegrationId =
  | "smtp"
  | "resend"
  | "email-mcp"
  | "razorpay"
  | "paypal"
  | "stripe"
  | "r2"
  | "s3"
  | "gcs"
  | "sms"
  | "whatsapp-embedded-signup"
  | "whatsapp"
  | "oauth-google"
  | "oauth-apple"
  | "oauth-linkedin"
  | "oauth-facebook"
  | "oauth-microsoft"
  | "oauth-zoho"
  | "oauth-yahoo"
  | "oauth-github"
  | "pusher"
  | "firebase";

type CategoryId = "all" | "email" | "payments" | "storage" | "messaging" | "oauth" | "push";

interface IntegrationCatalogItem {
  id: PlatformIntegrationId;
  name: string;
  category: Exclude<CategoryId, "all">;
  categories?: Array<Exclude<CategoryId, "all">>;
  categoryLabel: string;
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
  {
    id: "email-mcp",
    name: "Mail MCP Tool Server",
    category: "email",
    categoryLabel: "Email & MCP Bridge",
    description: "Connect an external Zoho MCP, Google Mail MCP, Outlook MCP, or custom Streamable-HTTP MCP server for AI & direct mail tools.",
    icon: "ph-plugs-connected",
    accentClass: "bg-indigo-500/10 text-indigo-600 border-indigo-500/20",
    testLabel: "Test MCP Handshake",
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
  // OAuth & Social Login
  {
    id: "oauth-google",
    name: "Google OAuth & Gmail Connect",
    category: "oauth",
    categories: ["email"],
    categoryLabel: "Email & OAuth",
    description: "Sign in with Google Workspace plus 1-click Gmail / Google Workspace mailbox connect on /email.",
    icon: "ph-google-logo",
    accentClass: "bg-blue-500/10 text-blue-600 border-blue-500/20",
    testLabel: "Test Google OAuth",
  },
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
    id: "oauth-microsoft",
    name: "Microsoft Entra ID & Outlook Mail",
    category: "oauth",
    categories: ["email"],
    categoryLabel: "Email & OAuth",
    description: "Enterprise Azure AD / Microsoft 365 SSO plus 1-click Outlook / GoDaddy M365 Mail connect.",
    icon: "ph-windows-logo",
    accentClass: "bg-cyan-500/10 text-cyan-600 border-cyan-500/20",
    testLabel: "Test Microsoft OAuth",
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
    id: "oauth-yahoo",
    name: "Yahoo Mail OAuth",
    category: "oauth",
    categories: ["email"],
    categoryLabel: "Email & OAuth",
    description: "Yahoo Developer OAuth credentials for 1-click Yahoo Mail IMAP/SMTP XOAUTH2 connection.",
    icon: "ph-envelope-open",
    accentClass: "bg-purple-500/10 text-purple-600 border-purple-500/20",
    testLabel: "Test Yahoo OAuth",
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
  { id: "email", label: "Email", icon: "ph-envelope-simple" },
  { id: "payments", label: "Payments", icon: "ph-credit-card" },
  { id: "storage", label: "Storage", icon: "ph-hard-drives" },
  { id: "messaging", label: "SMS & WhatsApp", icon: "ph-chat-teardrop-text" },
  { id: "oauth", label: "OAuth & SSO", icon: "ph-key" },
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
  "email-mcp:apiKey": { group: "email", key: "email.mcp_api_key" },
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
  "oauth-google:clientSecret": { group: "oauth", key: "oauth.google_client_secret" },
  "oauth-apple:privateKey": { group: "oauth", key: "oauth.apple_private_key" },
  "oauth-linkedin:clientSecret": { group: "oauth", key: "oauth.linkedin_client_secret" },
  "oauth-facebook:clientSecret": { group: "oauth", key: "oauth.facebook_app_secret" },
  "oauth-microsoft:clientSecret": { group: "oauth", key: "oauth.microsoft_client_secret" },
  "oauth-zoho:clientSecret": { group: "oauth", key: "oauth.zoho_client_secret" },
  "oauth-yahoo:clientSecret": { group: "oauth", key: "oauth.yahoo_client_secret" },
  "oauth-github:clientSecret": { group: "oauth", key: "oauth.github_client_secret" },
  "pusher:secret": { group: "pusher", key: "pusher.secret" },
};

interface SecretFieldContextValue {
  draft: Record<string, any>;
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
  const isMaskedPlaceholder = rawVal === MASK;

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
          value={isMaskedPlaceholder ? "" : rawVal}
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
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Resend">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#0F172A" />
          <path d="M7.5 17V7h5.2c2.2 0 3.6 1.2 3.6 3.1 0 1.5-.9 2.5-2.3 2.9l2.6 4h-2.5l-2.3-3.7H9.8V17H7.5zm2.3-5.6h2.7c1 0 1.6-.5 1.6-1.3 0-.8-.6-1.3-1.6-1.3H9.8v2.6z" fill="#ffffff" />
        </svg>
      );
    case "email-mcp":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Mail MCP">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#4F46E5" />
          <path d="M7.5 9.5a2 2 0 1 1 0-4 2 2 0 0 1 0 4Zm9 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4ZM12 18.5a2.2 2.2 0 1 1 0-4.4 2.2 2.2 0 0 1 0 4.4Z" fill="#FFFFFF" />
          <path d="M8.8 9l2.4 5.3M15.2 9l-2.4 5.3M9.5 7.5h5" stroke="#C7D2FE" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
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
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="PayPal">
          <path d="M7.8 20.5H5.2a.7.7 0 0 1-.69-.82L6.9 4.5a1.1 1.1 0 0 1 1.09-.93h6.1c2.8 0 4.6 1.4 4.1 4.4-.5 3.1-2.6 4.7-5.6 4.7H10.3l-.95 5.9a1.1 1.1 0 0 1-1.08.93H7.8z" fill="#003087" />
          <path d="M10.7 21h-2.1a.6.6 0 0 1-.59-.7l1.9-11.6a.9.9 0 0 1 .89-.76h4.8c2.3 0 3.7 1.2 3.3 3.7-.4 2.5-2.1 3.9-4.6 3.9h-2.1l-.78 4.7a.9.9 0 0 1-.82.76z" fill="#0079C1" opacity="0.92" />
        </svg>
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
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Cloudflare R2">
          <path d="M17.3 15.8c.2-.6.1-1.2-.2-1.6-.3-.4-.8-.6-1.4-.6l-9.9-.1c-.1 0-.2-.1-.2-.2s.1-.2.2-.3l10-.1c1.2-.1 2.4-1 2.8-2.2l.5-1.4c.1-.2.1-.4 0-.5-.6-2.7-3-4.7-5.9-4.7-2.6 0-4.9 1.7-5.7 4-.5-.4-1.2-.6-1.9-.5-1.3.1-2.3 1.2-2.4 2.5 0 .3 0 .6.1.9C1.8 11.1.8 12.4.8 14c0 .3.1.6.1.8.1.1.2.2.3.2h15.7c.2 0 .4-.1.4-.2v-1z" fill="#F38020" />
          <path d="M19.8 10.6h-.4c-.1 0-.2.1-.2.2l-.3 1.2c-.2.6-.1 1.2.2 1.6.3.4.8.6 1.4.6l1.7.1c.1 0 .2.1.2.2s-.1.2-.2.3l-1.8.1c-1.2.1-2.4 1-2.8 2.2l-.1.4c0 .1.1.2.2.2h5.1c.2 0 .3-.1.3-.3.1-.5.2-1 .2-1.5 0-2.9-2.2-5.3-3.5-5.3z" fill="#FAAE40" />
        </svg>
      );
    case "s3":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="AWS S3">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#E05243" />
          <path d="M7.5 8.2L12 6.2l4.5 2v7.6L12 17.8l-4.5-2V8.2z" stroke="#ffffff" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M7.5 8.2L12 10.3l4.5-2.1M12 10.3v7.5" stroke="#ffffff" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      );
    case "gcs":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Google Cloud Storage">
          <path d="M12 4a6 6 0 0 0-5.6 3.8A4.5 4.5 0 0 0 6.5 16.8h11a4.2 4.2 0 0 0 .8-8.3A6 6 0 0 0 12 4z" fill="#4285F4" />
          <rect x="6.5" y="10.2" width="11" height="2.4" rx="1.2" fill="#ffffff" />
          <rect x="6.5" y="13.8" width="11" height="2.4" rx="1.2" fill="#E2E8F0" />
          <circle cx="15.5" cy="11.4" r="0.8" fill="#34A853" />
          <circle cx="15.5" cy="15" r="0.8" fill="#FBBC05" />
        </svg>
      );
    case "sms":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="SMS Gateway">
          <circle cx="12" cy="12" r="10.5" stroke="#F22F46" strokeWidth="2.2" />
          <circle cx="9.2" cy="9.2" r="1.8" fill="#F22F46" />
          <circle cx="14.8" cy="9.2" r="1.8" fill="#F22F46" />
          <circle cx="9.2" cy="14.8" r="1.8" fill="#F22F46" />
          <circle cx="14.8" cy="14.8" r="1.8" fill="#F22F46" />
        </svg>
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
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="WhatsApp Business">
          <circle cx="12" cy="12" r="10.5" fill="#25D366" />
          <path d="M16.9 14.3c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1-.2.2-.7.8-.8 1-.2.2-.3.2-.5.1-.2-.1-1-.4-2-1.2-.7-.6-1.2-1.4-1.4-1.7-.1-.2 0-.4.1-.5.1-.1.2-.3.4-.4.1-.1.2-.2.2-.4.1-.1 0-.3 0-.4-.1-.1-.6-1.4-.8-1.9-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.7.3-.2.2-.9.9-.9 2.1s.9 2.5 1 2.6c.1.2 1.8 2.8 4.4 3.9.6.3 1.1.4 1.5.5.6.2 1.2.2 1.6.1.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2-.1-.1-.2-.2-.4-.3z" fill="#ffffff" />
        </svg>
      );
    case "oauth-google":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Google">
          <path d="M21.8 12.23c0-.72-.06-1.41-.18-2.08H12v3.94h5.5a4.7 4.7 0 0 1-2.04 3.09v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.51z" fill="#4285F4" />
          <path d="M12 22c2.76 0 5.07-.91 6.76-2.48l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.91-1.8-5.71-4.21H2.88v2.64A10.2 10.2 0 0 0 12 22z" fill="#34A853" />
          <path d="M6.29 13.73A6.14 6.14 0 0 1 5.97 12c0-.6.11-1.18.32-1.73V7.63H2.88A10.2 10.2 0 0 0 1.8 12c0 1.65.39 3.21 1.08 4.37l3.41-2.64z" fill="#FBBC05" />
          <path d="M12 6.06c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 2.99 14.76 2 12 2a10.2 10.2 0 0 0-9.12 5.63l3.41 2.64C7.09 7.86 9.34 6.06 12 6.06z" fill="#EA4335" />
        </svg>
      );
    case "oauth-apple":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="#0F172A" className="dark:fill-white" aria-label="Apple">
          <path d="M16.36 12.63c-.02-2.1 1.72-3.11 1.8-3.16-.98-1.44-2.51-1.63-3.05-1.66-1.29-.13-2.53.76-3.19.76-.66 0-1.67-.74-2.75-.72-1.41.02-2.72.82-3.45 2.09-1.48 2.56-.38 6.35 1.05 8.43.7 1.02 1.54 2.16 2.64 2.12 1.06-.04 1.46-.68 2.75-.68 1.28 0 1.64.68 2.76.66 1.14-.02 1.86-1.03 2.55-2.05.81-1.18 1.14-2.32 1.16-2.38-.03-.01-2.25-.86-2.27-3.41zM14.27 6.39c.58-.71.97-1.69.86-2.67-.84.03-1.85.56-2.45 1.26-.53.61-.99 1.61-.87 2.57.93.07 1.88-.47 2.46-1.16z" />
        </svg>
      );
    case "oauth-linkedin":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="LinkedIn">
          <rect x="2" y="2" width="20" height="20" rx="4" fill="#0A66C2" />
          <path d="M8.1 17.5H5.5V9.8h2.6v7.7zM6.8 8.7c-.84 0-1.5-.68-1.5-1.52 0-.84.66-1.52 1.5-1.52.83 0 1.5.68 1.5 1.52 0 .84-.67 1.52-1.5 1.52zM18.5 17.5h-2.6v-4c0-.95-.02-2.18-1.33-2.18-1.33 0-1.53 1.04-1.53 2.11v4.07h-2.6V9.8h2.5v1.05h.04c.35-.66 1.2-1.35 2.47-1.35 2.64 0 3.05 1.74 3.05 4v4z" fill="#ffffff" />
        </svg>
      );
    case "oauth-facebook":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Facebook">
          <circle cx="12" cy="12" r="10.5" fill="#1877F2" />
          <path d="M15.4 15.2l.45-2.9h-2.8v-1.88c0-.79.39-1.57 1.64-1.57h1.27V6.38s-1.15-.2-2.25-.2c-2.3 0-3.8 1.39-3.8 3.92v2.2H7.3v2.9h2.61v7.05a10.4 10.4 0 0 0 3.14 0V15.2h2.35z" fill="#ffffff" />
        </svg>
      );
    case "oauth-microsoft":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Microsoft Entra ID">
          <rect x="2.5" y="2.5" width="8.8" height="8.8" rx="1" fill="#F25022" />
          <rect x="12.7" y="2.5" width="8.8" height="8.8" rx="1" fill="#7FBA00" />
          <rect x="2.5" y="12.7" width="8.8" height="8.8" rx="1" fill="#00A4EF" />
          <rect x="12.7" y="12.7" width="8.8" height="8.8" rx="1" fill="#FFB900" />
        </svg>
      );
    case "oauth-zoho":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Zoho Mail">
          <rect x="2" y="4.5" width="20" height="15" rx="3" fill="#0F172A" className="dark:fill-slate-800" />
          <rect x="3.5" y="6" width="4" height="4" rx="1" fill="#E42527" />
          <rect x="8.2" y="6" width="4" height="4" rx="1" fill="#089949" />
          <rect x="12.9" y="6" width="4" height="4" rx="1" fill="#226DB4" />
          <rect x="17.6" y="6" width="2.9" height="4" rx="0.9" fill="#F9B21D" />
          <path d="M4 11.8l8 5.1 8-5.1v5.9a1.2 1.2 0 0 1-1.2 1.2H5.2A1.2 1.2 0 0 1 4 17.7v-5.9Z" fill="#F8FAFC" />
        </svg>
      );
    case "oauth-yahoo":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Yahoo Mail">
          <rect x="2" y="2.5" width="20" height="19" rx="5" fill="#6001D2" />
          <path d="M6.5 7.5h2.7l2.2 4.9 2.2-4.9h2.7l-3.6 7.4v3.4h-2.5v-3.4L6.5 7.5Z" fill="#FFFFFF" />
          <circle cx="17.3" cy="16.8" r="1.3" fill="#FFFFFF" />
        </svg>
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

  // Load all canonical PLATFORM settings groups in a single batched request (avoids DB pool contention)
  const { data: groups, isLoading, isFetching, refetch } = useQuery({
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

  // Compute live status & subtitle metadata for each card
  const statusMap = useMemo(() => {
    const g = groups || { email: {}, payments: {}, storage: {}, messaging: {}, oauth: {}, pusher: {}, firebase: {} };
    const activeEmail = String(g.email["email.provider_type"] || "smtp").toLowerCase();
    const activeStorage = String(g.storage["storage.provider"] || "local").toLowerCase();

    const make = (configured: boolean, active: boolean, meta: string, badge?: string) => ({
      configured,
      active,
      meta,
      badge,
    });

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
      "email-mcp": make(
        Boolean(g.email["email.mcp_server_url"]),
        Boolean(g.email["email.mcp_enabled"]) && Boolean(g.email["email.mcp_server_url"]),
        g.email["email.mcp_server_url"]
          ? `${String(g.email["email.mcp_provider"] || "mcp")} · ${String(g.email["email.mcp_server_url"]).slice(0, 26)}…`
          : "Not configured",
        Boolean(g.email["email.mcp_enabled"]) ? "MCP Ready" : undefined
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
      "oauth-google": make(
        Boolean(g.oauth["oauth.google_client_id"]) && isSecretSet(g.oauth["oauth.google_client_secret"]),
        Boolean(g.oauth["oauth.google_enabled"]),
        g.oauth["oauth.google_client_id"] ? `${String(g.oauth["oauth.google_client_id"]).slice(0, 18)}…` : "Not configured"
      ),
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
      "oauth-microsoft": make(
        Boolean(g.oauth["oauth.microsoft_client_id"]) && isSecretSet(g.oauth["oauth.microsoft_client_secret"]),
        Boolean(g.oauth["oauth.microsoft_enabled"]),
        g.oauth["oauth.microsoft_client_id"]
          ? `Tenant: ${g.oauth["oauth.microsoft_tenant_id"] || "common"}`
          : "Not configured"
      ),
      "oauth-zoho": make(
        Boolean(g.oauth["oauth.zoho_client_id"]) && isSecretSet(g.oauth["oauth.zoho_client_secret"]),
        Boolean(g.oauth["oauth.zoho_enabled"]),
        g.oauth["oauth.zoho_client_id"]
          ? `Region: .${g.oauth["oauth.zoho_region"] || "in"}`
          : "Not configured"
      ),
      "oauth-yahoo": make(
        Boolean(g.oauth["oauth.yahoo_client_id"]) && isSecretSet(g.oauth["oauth.yahoo_client_secret"]),
        Boolean(g.oauth["oauth.yahoo_enabled"]),
        g.oauth["oauth.yahoo_client_id"]
          ? `${String(g.oauth["oauth.yahoo_client_id"]).slice(0, 18)}…`
          : "Not configured"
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
  }, [groups]);

  // Open deep-linked category or focus integration from query params (e.g. redirected from /super/settings)
  useEffect(() => {
    const cat = searchParams?.get("category") as CategoryId | null;
    if (cat && CATEGORIES.some((c) => c.id === cat)) {
      setCategory(cat);
    }
    const focus = searchParams?.get("focus") as PlatformIntegrationId | null;
    if (focus && groups && CATALOG.some((c) => c.id === focus)) {
      openIntegration(focus);
    }
  }, [searchParams, Boolean(groups)]);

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
    } else if (id === "email-mcp") {
      setDraft({
        enabled: Boolean(g.email["email.mcp_enabled"]),
        mcpProvider: String(g.email["email.mcp_provider"] || "zoho_mcp"),
        serverUrl: String(g.email["email.mcp_server_url"] || ""),
        apiKey: isSecretSet(g.email["email.mcp_api_key"]) ? MASK : "",
        hasApiKey: isSecretSet(g.email["email.mcp_api_key"]),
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
        accountId: String(g.storage["storage.r2_account_id"] || "6ee2405f8bca6108f0ce4f9d57058214"),
        bucket: String(g.storage["storage.s3_bucket"] || "masterhrms"),
        location: String(g.storage["storage.r2_location"] || "APAC"),
        endpoint: String(
          g.storage["storage.s3_endpoint"] || "https://6ee2405f8bca6108f0ce4f9d57058214.r2.cloudflarestorage.com"
        ),
        catalogUrl: String(
          g.storage["storage.r2_catalog_url"] || "https://catalog.cloudflarestorage.com/6ee2405f8bca6108f0ce4f9d57058214/masterhrms"
        ),
        warehouseName: String(g.storage["storage.r2_warehouse_name"] || "6ee2405f8bca6108f0ce4f9d57058214_masterhrms"),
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
    } else if (id === "oauth-google") {
      setDraft({
        enabled: Boolean(g.oauth["oauth.google_enabled"]),
        clientId: String(g.oauth["oauth.google_client_id"] || ""),
        clientSecret: isSecretSet(g.oauth["oauth.google_client_secret"]) ? MASK : "",
        hasSecret: isSecretSet(g.oauth["oauth.google_client_secret"]),
        callbackUrl: `${getOAuthBackendOrigin()}/api/auth/oauth/google/callback`,
        mailCallbackUrl: `${getOAuthBackendOrigin()}/api/oauth/mail/google/callback`,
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
    } else if (id === "oauth-microsoft") {
      setDraft({
        enabled: Boolean(g.oauth["oauth.microsoft_enabled"]),
        clientId: String(g.oauth["oauth.microsoft_client_id"] || ""),
        clientSecret: isSecretSet(g.oauth["oauth.microsoft_client_secret"]) ? MASK : "",
        hasSecret: isSecretSet(g.oauth["oauth.microsoft_client_secret"]),
        tenantId: String(g.oauth["oauth.microsoft_tenant_id"] || "common"),
        callbackUrl: `${getOAuthBackendOrigin()}/api/auth/oauth/microsoft/callback`,
        mailCallbackUrl: `${getOAuthBackendOrigin()}/api/oauth/mail/microsoft/callback`,
      });
    } else if (id === "oauth-zoho") {
      setDraft({
        enabled: Boolean(g.oauth["oauth.zoho_enabled"]),
        clientId: String(g.oauth["oauth.zoho_client_id"] || ""),
        clientSecret: isSecretSet(g.oauth["oauth.zoho_client_secret"]) ? MASK : "",
        hasSecret: isSecretSet(g.oauth["oauth.zoho_client_secret"]),
        zohoRegion: String(g.oauth["oauth.zoho_region"] || "in"),
        callbackUrl: `${getOAuthBackendOrigin()}/api/oauth/mail/zoho/callback`,
      });
    } else if (id === "oauth-yahoo") {
      setDraft({
        enabled: Boolean(g.oauth["oauth.yahoo_enabled"]),
        clientId: String(g.oauth["oauth.yahoo_client_id"] || ""),
        clientSecret: isSecretSet(g.oauth["oauth.yahoo_client_secret"]) ? MASK : "",
        hasSecret: isSecretSet(g.oauth["oauth.yahoo_client_secret"]),
        callbackUrl: `${getOAuthBackendOrigin()}/api/oauth/mail/yahoo/callback`,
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
      } else if (activeId === "email-mcp") {
        const payload: Record<string, any> = {
          "email.mcp_enabled": Boolean(draft.enabled),
          "email.mcp_provider": String(draft.mcpProvider || "zoho_mcp").trim(),
          "email.mcp_server_url": String(draft.serverUrl || "").trim(),
        };
        if (draft.apiKey && !String(draft.apiKey).includes("••••")) {
          payload["email.mcp_api_key"] = String(draft.apiKey).trim();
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
      } else if (activeId === "oauth-google") {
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
      } else if (activeId === "oauth-microsoft") {
        const payload: Record<string, any> = {
          "oauth.microsoft_enabled": Boolean(draft.enabled),
          "oauth.microsoft_client_id": String(draft.clientId || "").trim(),
          "oauth.microsoft_tenant_id": String(draft.tenantId || "common").trim(),
        };
        if (draft.clientSecret && !String(draft.clientSecret).includes("••••")) {
          payload["oauth.microsoft_client_secret"] = String(draft.clientSecret).trim();
        }
        await api.put("/v1/settings/PLATFORM/oauth", payload);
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
      } else if (activeId === "oauth-yahoo") {
        const payload: Record<string, any> = {
          "oauth.yahoo_enabled": Boolean(draft.enabled),
          "oauth.yahoo_client_id": String(draft.clientId || "").trim(),
        };
        if (draft.clientSecret && !String(draft.clientSecret).includes("••••")) {
          payload["oauth.yahoo_client_secret"] = String(draft.clientSecret).trim();
        }
        await api.put("/v1/settings/PLATFORM/oauth", payload);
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
        queryClient.invalidateQueries({ queryKey: ["super-platform-integrations-all"] }),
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
          pass: draft.pass,
          encryption: draft.encryption,
          ignoreTls: draft.ignoreTls,
          fromName: draft.fromName,
          fromEmail: draft.fromEmail,
          testEmail: draft.testEmail,
        });
      } else if (activeId === "resend") {
        res = await api.post("/v1/settings/PLATFORM/email/test", {
          provider: "resend",
          apiKey: draft.apiKey,
          fromName: draft.fromName,
          fromEmail: draft.fromEmail,
          testEmail: draft.testEmail,
        });
      } else if (activeId === "email-mcp") {
        res = await api.post("/v1/settings/PLATFORM/email/test", {
          provider: "mcp",
          mcpProvider: draft.mcpProvider,
          serverUrl: draft.serverUrl,
          apiKey: draft.apiKey,
        });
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
        const provider = activeId.replace("oauth-", "");
        res = await api.post("/v1/settings/PLATFORM/oauth/test", {
          provider,
          clientId: draft.clientId,
          clientSecret: draft.clientSecret,
          teamId: draft.teamId,
          keyId: draft.keyId,
          privateKey: draft.privateKey,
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
        const msg = res.warning ? `${res.message || "SMTP accepted mail."} ⚠️ ${res.warning}` : (res.message || "Verification passed.");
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

  const filteredCatalog = useMemo(() => {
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

  const activeCount = useMemo(
    () => CATALOG.filter((item) => statusMap[item.id]?.active).length,
    [statusMap]
  );
  const configuredCount = useMemo(
    () => CATALOG.filter((item) => statusMap[item.id]?.configured).length,
    [statusMap]
  );

  const activeItem = activeId ? CATALOG.find((c) => c.id === activeId) || null : null;

  const updateSecretField = useCallback((fieldKey: string, value: string) => {
    setDraft((p) => ({ ...p, [fieldKey]: value }));
  }, []);

  const toggleSecretVisibility = useCallback(
    async (fieldKey: string, hasStored?: boolean) => {
      const currentlyVisible = Boolean(showSecrets[fieldKey]);
      if (currentlyVisible) {
        setShowSecrets((p) => ({ ...p, [fieldKey]: false }));
        return;
      }

      const currentVal = String(draft[fieldKey] ?? "");
      const needsServerReveal = Boolean(hasStored && (!currentVal || currentVal === MASK));
      const mapping = activeId ? SECRET_SETTING_KEYS[`${activeId}:${fieldKey}`] : undefined;

      if (needsServerReveal && mapping) {
        setRevealingSecrets((p) => ({ ...p, [fieldKey]: true }));
        try {
          const res: any = await api.post(`/v1/settings/PLATFORM/${mapping.group}/reveal`, {
            key: mapping.key,
          });
          const revealed = String(res?.value ?? "");
          if (revealed) {
            setDraft((p) => ({ ...p, [fieldKey]: revealed }));
          }
          setShowSecrets((p) => ({ ...p, [fieldKey]: true }));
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
      showSecrets,
      revealingSecrets,
      updateField: updateSecretField,
      toggleSecretVisibility,
    }),
    [draft, showSecrets, revealingSecrets, updateSecretField, toggleSecretVisibility]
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
              onClick={() => refetch()}
              disabled={isFetching}
              className="gap-1.5"
            >
              <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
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

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Total Providers</p>
              <p className="text-2xl font-bold text-foreground mt-0.5 tabular-nums">{CATALOG.length}</p>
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
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i} className="border border-border/80 rounded-xl bg-card h-44 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
          {filteredCatalog.map((item) => {
            const st = statusMap[item.id];
            return (
              <Card
                key={item.id}
                data-testid={`integration-card-${item.id}`}
                className="border border-border/80 rounded-xl bg-card shadow-xs hover:border-primary/40 transition-all flex flex-col justify-between min-w-0"
              >
                <CardContent className="p-5 flex flex-col justify-between h-full gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="size-11 rounded-xl border border-border/80 bg-muted/30 flex items-center justify-center shrink-0 shadow-2xs">
                          {renderProviderBrandIcon(item.id)}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-foreground truncate">{item.name}</h3>
                          <span className="text-[11px] text-muted-foreground">{item.categoryLabel}</span>
                        </div>
                      </div>
                      <Badge
                        variant={st.active ? "success" : st.configured ? "info" : "soft"}
                        className="text-[10px] shrink-0"
                      >
                        {st.active ? (st.badge || "Active") : st.configured ? "Configured" : "Not Set"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                      {item.description}
                    </p>
                  </div>

                  <div className="space-y-3 pt-2 border-t border-border/60">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span className="truncate font-mono" title={st.meta}>{st.meta}</span>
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
                  <div className="size-11 rounded-xl border border-border/80 bg-muted/30 flex items-center justify-center shrink-0 shadow-2xs">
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

                {/* ── MAIL MCP TOOL BRIDGE ── */}
                {activeItem.id === "email-mcp" && (
                  <>
                    <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Enable Mail MCP Tool Server</p>
                        <p className="text-[11px] text-muted-foreground">Connect an external Zoho MCP, Google Workspace MCP, Outlook MCP, or custom Streamable-HTTP MCP gateway.</p>
                      </div>
                      <Switch checked={Boolean(draft.enabled)} onCheckedChange={(v) => setDraft((p) => ({ ...p, enabled: v }))} />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">MCP Provider Preset</Label>
                      <Select value={draft.mcpProvider || "zoho_mcp"} onValueChange={(v) => setDraft((p) => ({ ...p, mcpProvider: v }))}>
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="zoho_mcp">Zoho Mail MCP</SelectItem>
                          <SelectItem value="google_mcp">Google / Gmail MCP</SelectItem>
                          <SelectItem value="outlook_mcp">Microsoft Outlook / M365 MCP</SelectItem>
                          <SelectItem value="custom">Custom Streamable-HTTP / SSE MCP</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">MCP Server Endpoint URL *</Label>
                      <Input
                        value={draft.serverUrl || ""}
                        onChange={(e) => setDraft((p) => ({ ...p, serverUrl: e.target.value }))}
                        placeholder="https://mcp.example.com/mail/mcp"
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                    <SecretInput
                      fieldKey="apiKey"
                      label="Bearer / API Key (Optional if public or tokenless)"
                      placeholder="Enter MCP Bearer Token or API Key"
                      hasStored={draft.hasApiKey}
                    />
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
                                const rand = Math.random().toString(36).slice(2, 10);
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
                                  const rand = Math.random().toString(36).slice(2, 10);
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
                              <Link href="/hr/communications/whatsapp-bot" className="text-primary hover:underline font-mono text-[10px] inline-flex items-center gap-0.5">
                                /hr/communications/whatsapp-bot <ExternalLink className="size-2.5" />
                              </Link>
                              <span className="text-muted-foreground">&middot;</span>
                              <Link href="/me/whatsapp-assistant" className="text-primary hover:underline font-mono text-[10px] inline-flex items-center gap-0.5">
                                /me/whatsapp-assistant <ExternalLink className="size-2.5" />
                              </Link>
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
                    <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Enable {activeItem.name}</p>
                        <p className="text-[11px] text-muted-foreground">Show this login button on platform and workspace sign-in screens.</p>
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
                      <SecretInput
                        fieldKey="clientSecret"
                        label={activeItem.id === "oauth-facebook" ? "Facebook App Secret" : "Client Secret"}
                        placeholder="Enter Client Secret"
                        hasStored={draft.hasSecret}
                      />
                    )}
                    {activeItem.id === "oauth-microsoft" && (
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
                      <Label className="text-xs font-semibold">Authorized Redirect / Callback URI</Label>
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
                    {draft.mailCallbackUrl && (
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Mailbox OAuth Redirect URI (for /email 1-Click Connect)</Label>
                        <div className="flex items-center gap-2">
                          <Input readOnly value={draft.mailCallbackUrl || ""} className="h-9 text-xs font-mono bg-muted/40" />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              navigator.clipboard?.writeText(draft.mailCallbackUrl || "");
                              toast.success("Mailbox OAuth Callback URI copied");
                            }}
                            className="h-9 shrink-0"
                          >
                            <Copy className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </>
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
                        placeholder='{"type":"service_account","project_id":"masterhrms-ab50b",...}'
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
                    <div className="flex items-center gap-2">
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
