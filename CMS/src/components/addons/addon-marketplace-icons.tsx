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
  twilio: "/addons-icons/Twilio.png",
  "twilio-sms": "/addons-icons/Twilio.png",
  "sms-gateway": "/addons-icons/BulkSMS.png",

  // Cloud Productivity
  "google-slides": "/addons-icons/GoogleSlides.png",
  "google-sheets": "/addons-icons/Spreadsheet.png",
  spreadsheet: "/addons-icons/Spreadsheet.png",
  onenote: "/addons-icons/OneNote.png",
  "google-form": "/addons-icons/GoogleForm.png",
  "google-forms": "/addons-icons/GoogleForm.png",
  "google-docs": "/addons-icons/GoogleDocs.png",
  documents: "/addons-icons/GoogleDocs.png",
  "google-workspace": "/addons-icons/GoogleDocs.png",
  "google-workspace-integration": "/addons-icons/GoogleDocs.png",

  // Meetings & Calendars
  "google-meet": "/addons-icons/GoogleMeet.png",
  "google-calendar": "/addons-icons/GoogleCalendar.png",
  "outlook-calendar": "/addons-icons/OutlookCalendar.png",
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

  // Commerce, CRM & PM
  woocommerce: "/addons-icons/WordpressWoocommerce.png",
  "woocommerce-sync": "/addons-icons/WordpressWoocommerce.png",
  "woocommerce-hub": "/addons-icons/WordpressWoocommerce.png",
  shopify: "/addons-icons/ShopifySync.png",
  "shopify-sync": "/addons-icons/ShopifySync.png",
  jira: "/addons-icons/Jira.png",
  salesforce: "/addons-icons/SalesForce.png",
  github: "/addons-icons/Signinwithgithub.png",
  "github-oauth": "/addons-icons/Signinwithgithub.png",
  "webhook-gateway": "/addons-icons/Webhook.png",
  "outbound-webhooks": "/addons-icons/Webhook.png",

  // Payments & Hardware
  razorpay: "/Payment/razorpay.png",
  "razorpay-gateway": "/Payment/razorpay.png",
  stripe: "/Payment/stripe.png",
  "stripe-gateway": "/Payment/stripe.png",
  zkteco: "/addons-icons/BiometricAttendance.png",
  "biometric-sync": "/addons-icons/BiometricAttendance.png",
};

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
 * Renders the exact App Marketplace icon tile (`<img>` from `/addons-icons/*` or `/Payment/*`),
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

  const sizeClass =
    size === "sm"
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
