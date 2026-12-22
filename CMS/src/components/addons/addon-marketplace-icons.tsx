'use client';

import React, { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Authoritative App Marketplace icon assets mapped by integration ID and canonical Addon slug.
 * Mirrors the exact `/addons-icons/*` and `/Payment/*` assets used in `/tenant/addon`
 * (`TenantAddonStorefront`) and PostgreSQL `Addon.icon`.
 */
export const MARKETPLACE_ADDON_ICONS: Record<string, string> = {
  // WhatsApp & Messaging
  whatsapp: "/addons-icons/WhatsAppChat.png",
  "whatsapp-alerts": "/addons-icons/WhatsAppChat.png",
  "whatsapp-ess-bot": "/addons-icons/WhatsAppChat.png",
  slack: "/addons-icons/Slack.png",
  "slack-oauth": "/addons-icons/SignInWithSlack.png",
  telegram: "/addons-icons/Telegram.png",
  twilio: "/addons-icons/Twilio Icon.svg",
  "twilio-sms": "/addons-icons/Twilio Icon.svg",
  "sms-gateway": "/addons-icons/BulkSMS.png",
  gmail: "/addons-icons/Gmail.png",
  "email-box": "/addons-icons/Gmail.png",
  "outlook-mail": "/addons-icons/outlook.png",
  outlook: "/addons-icons/outlook.png",
  "godaddy-mail": "/addons-icons/GoDaddy.svg",
  godaddy: "/addons-icons/GoDaddy.svg",
  "hostinger-mail": "/addons-icons/Hostinger.svg",
  hostinger: "/addons-icons/Hostinger.svg",
  "zoho-mail": "/addons-icons/Zoho Mail Logo - Colored - zonalogo.com.svg",
  "titan-mail": "/addons-icons/TITAN-MAIL.svg",
  titan: "/addons-icons/TITAN-MAIL.svg",
  "yahoo-mail": "/addons-icons/Yahoo Logo.svg",
  yahoo: "/addons-icons/Yahoo Logo.svg",
  "icloud-mail": "/addons-icons/ICloud.svg",
  icloud: "/addons-icons/ICloud.svg",
  resend: "/addons-icons/resend.svg",

  // Cloud Productivity
  "google-slides": "/addons-icons/GoogleSlides.png",
  "google-sheets": "/addons-icons/GoogleSheet.png",
  spreadsheet: "/addons-icons/Spreadsheet.png",
  onenote: "/addons-icons/OneNote.png",
  onedrive: "/addons-icons/microsoft_onedrive.svg",
  "google-form": "/addons-icons/GoogleForm.png",
  "google-forms": "/addons-icons/GoogleForm.png",
  "google-docs": "/addons-icons/GoogleDocs.png",
  documents: "/addons-icons/GoogleDocs.png",
  "google-workspace": "/addons-icons/GoogleDocs.png",
  "google-workspace-integration": "/addons-icons/GoogleDocs.png",

  // Meetings & Calendars
  "google-meet": "/addons-icons/GoogleMeet.png",
  "google-calendar": "/addons-icons/GoogleCalendar.svg",
  "outlook-calendar": "/addons-icons/OutlookCalendar.png",
  "microsoft-teams": "/addons-icons/MicrosoftTeams.svg",
  "microsoft_teams": "/addons-icons/MicrosoftTeams.svg",
  teams: "/addons-icons/MicrosoftTeams.svg",
  "zoho-meeting": "/addons-icons/ZohoMeeting.png",
  zoho: "/addons-icons/ZohoMeeting.png",
  "zoom-meeting": "/addons-icons/ZoomMeeting.png",
  zoom: "/addons-icons/ZoomMeeting.png",

  // Accounting & Finance
  sage: "/addons-icons/Sage.png",
  xero: "/addons-icons/Xero.png",
  quickbooks: "/addons-icons/QuickBooks.png",
  tally: "/addons-icons/DoubleEntryAccounting.png",
  "tally-importer": "/addons-icons/DoubleEntryAccounting.png",
  "enterprise-integrations": "/addons-icons/APIModule.png",

  // Commerce, CRM, AI & PM
  woocommerce: "/addons-icons/WordpressWoocommerce.png",
  "woocommerce-sync": "/addons-icons/WordpressWoocommerce.png",
  "woocommerce-hub": "/addons-icons/WordpressWoocommerce.png",
  shopify: "/addons-icons/ShopifySync.png",
  "shopify-sync": "/addons-icons/ShopifySync.png",
  jira: "/addons-icons/Jira.png",
  clickup: "/addons-icons/clickup.svg",
  hubspot: "/addons-icons/hubspot.svg",
  salesforce: "/addons-icons/salesforce.svg",
  n8n: "/addons-icons/n8n.svg",
  "google-analytics": "/addons-icons/google_analytics.svg",
  github: "/addons-icons/Signinwithgithub.png",
  "github-oauth": "/addons-icons/Signinwithgithub.png",
  "webhook-gateway": "/addons-icons/Webhook.png",
  "outbound-webhooks": "/addons-icons/Webhook.png",
  aws: "/addons-icons/AWS Logo.svg",
  cloudflare: "/addons-icons/Cloudflare Icon.svg",
  chatgpt: "/addons-icons/ChatGPT.png",
  openai: "/addons-icons/openai.svg",
  claude: "/addons-icons/Claude AI Logo.svg",
  gemini: "/addons-icons/Google Gemini.svg",

  // Payments & Hardware
  razorpay: "/Payment/razorpay.png",
  "razorpay-gateway": "/Payment/razorpay.png",
  paypal: "/addons-icons/paypal.svg",
  stripe: "/Payment/stripe.png",
  "stripe-gateway": "/Payment/stripe.png",
  zkteco: "/addons-icons/BiometricAttendance.png",
  "biometric-sync": "/addons-icons/BiometricAttendance.png",
};

const WIDE_LOGO_PATTERNS = [
  "godaddy.svg",
  "hostinger.svg",
  "gmail.png",
  "outlook.png",
  "zoho mail logo",
  "titan-mail.svg",
  "yahoo logo.svg",
  "icloud.svg",
  "aws logo",
  "cloudflare logo",
  "cloudflare icon",
  "microsoft logo",
  "twilio logo",
  "claude ai logo",
  "google gemini",
  "chatgpt.png",
];

/**
 * Returns true when an asset URL is a wide horizontal wordmark/logo
 * so containers render it full-width & full-height instead of cropping inside a small square.
 */
export function isWideAddonLogoUrl(url?: string | null): boolean {
  if (!url) return false;
  const lower = decodeURIComponent(url).toLowerCase();
  return WIDE_LOGO_PATTERNS.some((p) => lower.includes(p));
}

function normalizeAssetUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (
    trimmed.startsWith("/addons-icons/") ||
    trimmed.startsWith("/Payment/") ||
    trimmed.startsWith("/Integration/") ||
    trimmed.startsWith("/uploads/") ||
    trimmed.startsWith("/images/") ||
    trimmed.startsWith("/assets/") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }

  if (/\.(png|svg|jpg|jpeg|webp)$/i.test(trimmed)) {
    return trimmed.startsWith("/") ? trimmed : `/addons-icons/${trimmed}`;
  }
  return null;
}

/**
 * Resolves the exact App Marketplace icon URL for an integration or add-on:
 * 1. Live catalog product `image` or `icon` from `/api/commerce/catalog`
 * 2. Static canonical `/addons-icons/*` or `/Payment/*` mapping by integration ID or add-on slugs
 */
export function resolveMarketplaceAddonIconUrl(params: {
  integrationId?: string;
  addonSlugs?: string[];
  catalogImage?: string | null;
  catalogIcon?: string | null;
}): string | null {
  const fromCatalog =
    normalizeAssetUrl(params.catalogImage) || normalizeAssetUrl(params.catalogIcon);
  if (fromCatalog) return fromCatalog;

  const keys: string[] = [];
  if (params.integrationId) keys.push(params.integrationId.toLowerCase());
  if (Array.isArray(params.addonSlugs)) {
    for (const slug of params.addonSlugs) {
      if (slug) keys.push(slug.toLowerCase());
    }
  }

  for (const key of keys) {
    const mapped = MARKETPLACE_ADDON_ICONS[key];
    if (mapped) return mapped;
  }

  return null;
}

export interface MarketplaceAddonIconProps {
  name: string;
  integrationId?: string;
  addonSlugs?: string[];
  catalogImage?: string | null;
  catalogIcon?: string | null;
  fallback?: React.ReactNode;
  size?: "sm" | "md" | "lg";
  locked?: boolean;
  className?: string;
}

/**
 * Renders the exact App Marketplace icon tile (`<img alt="">` from `/addons-icons/*` or `/Payment/*`),
 * with automatic fallback if an asset fails to load.
 */
export function MarketplaceAddonIcon({
  name,
  integrationId,
  addonSlugs,
  catalogImage,
  catalogIcon,
  fallback,
  size = "md",
  locked = false,
  className,
}: MarketplaceAddonIconProps) {
  const resolvedUrl = resolveMarketplaceAddonIconUrl({
    integrationId,
    addonSlugs,
    catalogImage,
    catalogIcon,
  });
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imgFailed = Boolean(resolvedUrl && failedUrl === resolvedUrl);

  const wideLogo = isWideAddonLogoUrl(resolvedUrl);
  const sizeClass = wideLogo
    ? size === "sm"
      ? "h-9 w-28 rounded-lg px-2 py-1"
      : size === "lg"
        ? "h-12 w-40 rounded-xl px-2.5 py-1.5"
        : "h-11 w-32 rounded-xl px-2.5 py-1.5"
    : size === "sm"
      ? "size-9 rounded-lg p-1"
      : size === "lg"
        ? "size-12 rounded-xl p-1.5"
        : "size-11 rounded-xl p-1.5";

  if (resolvedUrl && !imgFailed) {
    return (
      <div
        className={cn(
          sizeClass,
          "border border-border/80 bg-background dark:bg-slate-900/70 flex items-center justify-center shrink-0 overflow-hidden shadow-2xs",
          locked && "grayscale opacity-80",
          className
        )}
      >
        <img
          src={resolvedUrl}
          alt={name}
          className="size-full object-contain"
          loading="lazy"
          onError={() => setFailedUrl(resolvedUrl)}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        sizeClass,
        "border border-border/80 bg-muted/30 flex items-center justify-center shrink-0 shadow-2xs",
        locked && "grayscale opacity-75",
        className
      )}
    >
      {fallback || <i className="ph-duotone ph-puzzle-piece text-xl text-primary" aria-hidden="true" />}
    </div>
  );
}
