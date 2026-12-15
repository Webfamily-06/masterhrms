'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCurrentProfile } from "@/lib/session";
import { formatSystemAmount, getCurrencySymbol } from "@/lib/currency";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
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
  RefreshCw,
  KeyRound,
  PlugZap,
  Lock,
  ShoppingBag,
  ArrowUpRight,
} from "lucide-react";
import { WhatsAppEmbeddedSignupPlugin } from "@/components/whatsapp/WhatsAppEmbeddedSignupPlugin";
import {
  MarketplaceAddonIcon,
  resolveMarketplaceAddonIconUrl,
} from "@/components/addons/addon-marketplace-icons";
import { AddonConnectModalShowcase } from "@/components/addons/AddonConnectModalShowcase";
import {
  useTenantIntegrationEntitlements,
  type ResolvedIntegrationEntitlement,
} from "@/hooks/useTenantIntegrationEntitlements";
import {
  ALL_MANAGED_INTEGRATION_IDS,
  PRODUCTIVITY_PROVIDER_SPECS,
  renderProductivityLogo,
  type ConnectionMethodTab,
  type ProductivityProviderId,
  type ProductivityProviderState,
} from "./integration-provider-specs";
import { TenantAddonConfigForm } from "./TenantAddonConfigForm";

export type TenantIntegrationCategoryId =
  | "all"
  | "messaging"
  | "productivity"
  | "meetings"
  | "accounting"
  | "commerce_crm"
  | "payments_hardware";

export type TenantIntegrationId =
  | "whatsapp"
  | ProductivityProviderId
  | "slack"
  | "telegram"
  | "twilio"
  | "google-workspace"
  | "tally"
  | "razorpay"
  | "stripe"
  | "github"
  | "zkteco"
  | "webhook-gateway"
  | "clickup"
  | "asana"
  | "wrike";

interface TenantIntegrationCatalogItem {
  id: TenantIntegrationId;
  name: string;
  category: Exclude<TenantIntegrationCategoryId, "all">;
  categoryLabel: string;
  description: string;
  requiredAddonSlugs: string[];
  kind: "whatsapp" | "productivity" | "workspace_connector";
  testLabel?: string;
}

const CATEGORIES: Array<{ id: TenantIntegrationCategoryId; label: string; icon: string }> = [
  { id: "all", label: "All Integrations", icon: "ph-squares-four" },
  { id: "messaging", label: "WhatsApp & Messaging", icon: "ph-chat-teardrop-text" },
  { id: "productivity", label: "Cloud Productivity", icon: "ph-files" },
  { id: "meetings", label: "Meetings & Calendars", icon: "ph-video-camera" },
  { id: "accounting", label: "Accounting & Finance", icon: "ph-calculator" },
  { id: "commerce_crm", label: "Commerce, CRM & PM", icon: "ph-storefront" },
  { id: "payments_hardware", label: "Payments & Hardware", icon: "ph-credit-card" },
];

const WORKSPACE_PERSISTED_SECTIONS = new Set([
  "slack",
  "telegram",
  "twilio",
  "clickup",
  "asana",
  "wrike",
]);

const WORKSPACE_FIELD_LABELS: Record<
  string,
  {
    idLabel: string;
    idPlaceholder: string;
    secretLabel: string;
    secretPlaceholder: string;
    webhookLabel?: string;
    webhookPlaceholder?: string;
  }
> = {
  slack: {
    idLabel: "Default Channel / App ID",
    idPlaceholder: "#hr-updates",
    secretLabel: "Slack Bot User OAuth Token",
    secretPlaceholder: "xoxb-...",
    webhookLabel: "Incoming Webhook URL",
    webhookPlaceholder: "https://hooks.slack.com/services/...",
  },
  telegram: {
    idLabel: "Target Chat / Group ID",
    idPlaceholder: "-1001234567890",
    secretLabel: "Telegram Bot Token (@BotFather)",
    secretPlaceholder: "123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11",
  },
  twilio: {
    idLabel: "Twilio Account SID",
    idPlaceholder: "ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
    secretLabel: "Twilio Auth Token",
    secretPlaceholder: "Enter Twilio Auth Token",
    webhookLabel: "Sender Phone Number (From)",
    webhookPlaceholder: "+15551234567",
  },
  "google-workspace": {
    idLabel: "Google Workspace Client ID",
    idPlaceholder: "xxxx.apps.googleusercontent.com",
    secretLabel: "Google Workspace Client Secret",
    secretPlaceholder: "GOCSPX-...",
  },
  tally: {
    idLabel: "Tally Server Host / Company Name",
    idPlaceholder: "http://localhost:9000",
    secretLabel: "Tally Sync Secret / XML Token",
    secretPlaceholder: "Enter Tally XML token",
  },
  razorpay: {
    idLabel: "Razorpay Key ID",
    idPlaceholder: "rzp_live_... or rzp_test_...",
    secretLabel: "Razorpay Key Secret",
    secretPlaceholder: "Enter Razorpay Key Secret",
  },
  stripe: {
    idLabel: "Stripe Publishable Key",
    idPlaceholder: "pk_live_... or pk_test_...",
    secretLabel: "Stripe Secret Key",
    secretPlaceholder: "sk_live_... or sk_test_...",
  },
  github: {
    idLabel: "GitHub Organization / App ID",
    idPlaceholder: "my-enterprise-org",
    secretLabel: "Personal Access Token / App Token",
    secretPlaceholder: "ghp_... or github_pat_...",
  },
  zkteco: {
    idLabel: "Device Serial Number / Push Server Key",
    idPlaceholder: "ZK-BIO-001",
    secretLabel: "Biometric Push API Secret",
    secretPlaceholder: "Enter push verification token",
  },
  "webhook-gateway": {
    idLabel: "Webhook Signing Key ID",
    idPlaceholder: "whsec_tenant_primary",
    secretLabel: "HMAC-SHA256 Signing Secret",
    secretPlaceholder: "Enter signing secret",
    webhookLabel: "Target Webhook Endpoint URL",
    webhookPlaceholder: "https://your-service.example.com/webhooks/hrms",
  },
  clickup: {
    idLabel: "ClickUp Team / Workspace ID",
    idPlaceholder: "901234567",
    secretLabel: "ClickUp Personal / OAuth Token",
    secretPlaceholder: "pk_...",
    webhookLabel: "ClickUp Webhook URL (Optional)",
    webhookPlaceholder: "https://your-domain.com/api/webhooks/clickup",
  },
  asana: {
    idLabel: "Asana Workspace GID",
    idPlaceholder: "120456789012345",
    secretLabel: "Asana Personal Access Token",
    secretPlaceholder: "1/120456...:...",
    webhookLabel: "Asana Project Webhook URL (Optional)",
    webhookPlaceholder: "https://your-domain.com/api/webhooks/asana",
  },
  wrike: {
    idLabel: "Wrike Account / Space ID",
    idPlaceholder: "IEAA...",
    secretLabel: "Wrike Permanent Access Token",
    secretPlaceholder: "Enter Wrike permanent token",
    webhookLabel: "Wrike Callback URL (Optional)",
    webhookPlaceholder: "https://your-domain.com/api/webhooks/wrike",
  },
};

function buildCatalog(): TenantIntegrationCatalogItem[] {
  const whatsappItem: TenantIntegrationCatalogItem = {
    id: "whatsapp",
    name: "WhatsApp Business Gateway",
    category: "messaging",
    categoryLabel: "WhatsApp & Messaging",
    description:
      "Connect your organization's Meta WhatsApp Cloud API via Embedded Signup or Manual Integration for payslips, leave alerts, and ESS chat.",
    requiredAddonSlugs: ["whatsapp-alerts", "whatsapp-ess-bot", "whatsapp"],
    kind: "whatsapp",
  };

  const productivityItems: TenantIntegrationCatalogItem[] = PRODUCTIVITY_PROVIDER_SPECS.map((spec) => ({
    id: spec.id,
    name: spec.shortName,
    category: spec.group,
    categoryLabel: spec.groupLabel,
    description: spec.subtitle,
    requiredAddonSlugs: spec.requiredAddonSlugs,
    kind: "productivity",
  }));

  const extraWorkspaceItems: TenantIntegrationCatalogItem[] = [
    {
      id: "slack",
      name: "Slack",
      category: "messaging",
      categoryLabel: "WhatsApp & Messaging",
      description:
        "Broadcast instant leave approvals, clock-in reminders, and company announcements into dedicated Slack channels.",
      requiredAddonSlugs: ["slack", "slack-oauth"],
      kind: "workspace_connector",
      testLabel: "Verify Slack Connection",
    },
    {
      id: "telegram",
      name: "Telegram Bot",
      category: "messaging",
      categoryLabel: "WhatsApp & Messaging",
      description:
        "Deliver instant HR notifications, leave approvals, and attendance alerts directly to Telegram groups via BotFather.",
      requiredAddonSlugs: ["telegram"],
      kind: "workspace_connector",
      testLabel: "Verify Telegram Bot",
    },
    {
      id: "twilio",
      name: "Twilio SMS",
      category: "messaging",
      categoryLabel: "WhatsApp & Messaging",
      description:
        "Send instant SMS alerts, interview reminders, shift notifications, and two-factor OTP verification codes via Twilio.",
      requiredAddonSlugs: ["twilio-sms", "sms-gateway", "twilio"],
      kind: "workspace_connector",
      testLabel: "Verify Twilio SMS",
    },
    {
      id: "google-workspace",
      name: "Google Workspace",
      category: "productivity",
      categoryLabel: "Cloud Productivity",
      description:
        "Sync corporate Google Workspace directory contacts, Drive vaults, and calendar feeds across your organization.",
      requiredAddonSlugs: ["google-workspace", "google-workspace-integration"],
      kind: "workspace_connector",
      testLabel: "Verify Google Workspace",
    },
    {
      id: "tally",
      name: "Tally Prime ERP",
      category: "accounting",
      categoryLabel: "Accounting & Finance",
      description:
        "Bi-directional XML sync of monthly payroll cost centers, PF/ESI statutory challans, and compensation vouchers.",
      requiredAddonSlugs: ["tally-importer", "enterprise-integrations", "tally"],
      kind: "workspace_connector",
      testLabel: "Verify Tally Connection",
    },
    {
      id: "razorpay",
      name: "Razorpay PG",
      category: "payments_hardware",
      categoryLabel: "Payments & Hardware",
      description:
        "Process UPI, NetBanking, cards, and automated payroll payouts for domestic India operations.",
      requiredAddonSlugs: ["razorpay-gateway", "razorpay"],
      kind: "workspace_connector",
      testLabel: "Verify Razorpay API",
    },
    {
      id: "stripe",
      name: "Stripe Billing",
      category: "payments_hardware",
      categoryLabel: "Payments & Hardware",
      description:
        "Process international payments, automated invoice collection, and webhook reconciliation via Stripe.",
      requiredAddonSlugs: ["stripe-gateway", "stripe"],
      kind: "workspace_connector",
      testLabel: "Verify Stripe API",
    },
    {
      id: "github",
      name: "GitHub Enterprise",
      category: "commerce_crm",
      categoryLabel: "Commerce, CRM & PM",
      description:
        "Provision GitHub organization access for engineering hires, map SSO teams, and automate offboarding.",
      requiredAddonSlugs: ["github-oauth", "github"],
      kind: "workspace_connector",
      testLabel: "Verify GitHub Token",
    },
    {
      id: "zkteco",
      name: "ZKTeco Biometrics",
      category: "payments_hardware",
      categoryLabel: "Payments & Hardware",
      description:
        "Direct TCP/IP and HTTP push biometric attendance sync from on-premise fingerprint and facial turnstiles.",
      requiredAddonSlugs: ["biometric-sync", "zkteco"],
      kind: "workspace_connector",
      testLabel: "Test Biometric Push",
    },
    {
      id: "webhook-gateway",
      name: "Outbox Webhooks",
      category: "commerce_crm",
      categoryLabel: "Commerce, CRM & PM",
      description:
        "Custom HMAC-SHA256 signed HTTP POST event notifications dispatched to your microservices or automation stack.",
      requiredAddonSlugs: ["outbound-webhooks"],
      kind: "workspace_connector",
      testLabel: "Test Webhook Endpoint",
    },
    {
      id: "clickup",
      name: "ClickUp",
      category: "commerce_crm",
      categoryLabel: "Commerce, CRM & PM",
      description:
        "Sync project tasks, lists, assignees, and milestone status seamlessly with your organization's ClickUp workspace.",
      requiredAddonSlugs: ["projects", "clickup"],
      kind: "workspace_connector",
      testLabel: "Verify ClickUp Connection",
    },
    {
      id: "asana",
      name: "Asana",
      category: "commerce_crm",
      categoryLabel: "Commerce, CRM & PM",
      description:
        "Synchronize Asana projects, task pipelines, due dates, and team assignments directly with HRMS Projects.",
      requiredAddonSlugs: ["projects", "asana"],
      kind: "workspace_connector",
      testLabel: "Verify Asana Connection",
    },
    {
      id: "wrike",
      name: "Wrike",
      category: "commerce_crm",
      categoryLabel: "Commerce, CRM & PM",
      description:
        "Connect Wrike folders, collaborative workflows, and sprint tasks across your organization workspace.",
      requiredAddonSlugs: ["projects", "wrike"],
      kind: "workspace_connector",
      testLabel: "Verify Wrike Connection",
    },
  ];

  return [whatsappItem, ...productivityItems, ...extraWorkspaceItems];
}

const FULL_CATALOG = buildCatalog();

function renderFallbackVectorIcon(id: TenantIntegrationId) {
  if (ALL_MANAGED_INTEGRATION_IDS.has(id)) {
    return renderProductivityLogo(id as ProductivityProviderId, 24);
  }
  switch (id) {
    case "whatsapp":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="WhatsApp Business">
          <circle cx="12" cy="12" r="10.5" fill="#25D366" />
          <path
            d="M16.9 14.3c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1-.2.2-.7.8-.8 1-.2.2-.3.2-.5.1-.2-.1-1-.4-2-1.2-.7-.6-1.2-1.4-1.4-1.7-.1-.2 0-.4.1-.5.1-.1.2-.3.4-.4.1-.1.2-.2.2-.4.1-.1 0-.3 0-.4-.1-.1-.6-1.4-.8-1.9-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.7.3-.2.2-.9.9-.9 2.1s.9 2.5 1 2.6c.1.2 1.8 2.8 4.4 3.9.6.3 1.1.4 1.5.5.6.2 1.2.2 1.6.1.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2-.1-.1-.2-.2-.4-.3z"
            fill="#ffffff"
          />
        </svg>
      );
    case "slack":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Slack">
          <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zm1.271 0a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" fill="#E01E5A" />
          <path d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zm0 1.271a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" fill="#36C5F0" />
          <path d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zm-1.268 0a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" fill="#2EB67D" />
          <path d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zm0-1.268a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" fill="#ECB22E" />
        </svg>
      );
    case "telegram":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Telegram">
          <circle cx="12" cy="12" r="11" fill="#26A5E4" />
          <path d="M17.2 7.4L15.1 17.3c-.16.7-.57.87-1.15.54l-3.18-2.34-1.53 1.48c-.17.17-.31.31-.64.31l.23-3.24 5.9-5.33c.26-.23-.06-.35-.4-.13l-7.29 4.59-3.14-.98c-.68-.21-.7-.68.14-1.01l12.27-4.73c.57-.21 1.07.13.89.94z" fill="#ffffff" />
        </svg>
      );
    case "twilio":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Twilio">
          <circle cx="12" cy="12" r="10.5" stroke="#F22F46" strokeWidth="2.4" />
          <circle cx="9.2" cy="9.2" r="1.9" fill="#F22F46" />
          <circle cx="14.8" cy="9.2" r="1.9" fill="#F22F46" />
          <circle cx="9.2" cy="14.8" r="1.9" fill="#F22F46" />
          <circle cx="14.8" cy="14.8" r="1.9" fill="#F22F46" />
        </svg>
      );
    case "google-workspace":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Google Workspace">
          <path d="M21.8 12.23c0-.72-.06-1.41-.18-2.08H12v3.94h5.5a4.7 4.7 0 0 1-2.04 3.09v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.51z" fill="#4285F4" />
          <path d="M12 22c2.76 0 5.07-.91 6.76-2.48l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.91-1.8-5.71-4.21H2.88v2.64A10.2 10.2 0 0 0 12 22z" fill="#34A853" />
          <path d="M6.29 13.73A6.14 6.14 0 0 1 5.97 12c0-.6.11-1.18.32-1.73V7.63H2.88A10.2 10.2 0 0 0 1.8 12c0 1.65.39 3.21 1.08 4.37l3.41-2.64z" fill="#FBBC05" />
          <path d="M12 6.06c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 2.99 14.76 2 12 2a10.2 10.2 0 0 0-9.12 5.63l3.41 2.64C7.09 7.86 9.34 6.06 12 6.06z" fill="#EA4335" />
        </svg>
      );
    case "tally":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Tally Prime">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#EA580C" />
          <path d="M6.5 7.5h11v2.8h-4v7.2h-3v-7.2h-4V7.5z" fill="#ffffff" />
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
    case "stripe":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Stripe">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#635BFF" />
          <path d="M11.3 9.7c0-.7.58-1 1.53-1 1.37 0 3.1.42 4.47 1.16V6.43c-1.5-.6-2.98-.83-4.47-.83-3.65 0-6.08 1.91-6.08 5.1 0 4.98 6.86 4.18 6.86 6.33 0 .83-.72 1.1-1.73 1.1-1.5 0-3.42-.62-4.94-1.45v3.48c1.68.72 3.38 1.04 4.94 1.04 3.74 0 6.32-1.85 6.32-5.08 0-5.38-6.9-4.42-6.9-6.42z" fill="#ffffff" />
        </svg>
      );
    case "github":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="#0f172a" className="dark:fill-white" aria-label="GitHub">
          <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
        </svg>
      );
    case "zkteco":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#d97706" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-label="ZKTeco Biometrics">
          <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
          <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
          <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />
          <path d="M2 12a10 10 0 0 1 18-6" />
          <path d="M2 16h.01" />
          <path d="M21.8 16c.2-2 .131-5.354 0-6" />
          <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
          <path d="M8.65 22c.21-.66.45-1.32.57-2" />
          <path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
        </svg>
      );
    case "webhook-gateway":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-label="Outbox Webhooks">
          <path d="M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 0 1 2 17c.01-.7.2-1.4.57-2" />
          <path d="m6 17 3.13-5.78c.53-.97.1-2.18-.5-3.1a4 4 0 1 1 6.89-4.06" />
          <path d="m12 6 3.13 5.73C15.66 12.7 16.9 13 18 13a4 4 0 0 1 0 8" />
        </svg>
      );
    case "clickup":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="ClickUp">
          <path d="M5.2 14.9L7.6 13c1.2 1.6 2.7 2.4 4.4 2.4s3.1-.8 4.4-2.4l2.4 1.9C17 17.3 14.7 18.5 12 18.5s-5-1.2-6.8-3.6Z" fill="#7B68EE" />
          <path d="M12 5.4L6.4 10.2l2 2.3L12 9.4l3.6 3.1 2-2.3L12 5.4Z" fill="#FF02F0" />
        </svg>
      );
    case "asana":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Asana">
          <circle cx="12" cy="7.2" r="3.4" fill="#F06A6A" />
          <circle cx="6.8" cy="15.8" r="3.4" fill="#F06A6A" />
          <circle cx="17.2" cy="15.8" r="3.4" fill="#F06A6A" />
        </svg>
      );
    case "wrike":
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="Wrike">
          <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="#08CF65" />
          <path d="M6.5 9.2l2.6 5.8 2.9-3.9 2.9 3.9 2.6-5.8h-2.1l-1.1 2.7-2.3-3-2.3 3-1.1-2.7H6.5Z" fill="#FFFFFF" />
        </svg>
      );
  }
}

export function TenantIntegrationsStudio() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { data: currentProfile } = useCurrentProfile();
  const isProjectsCoreEnabled = useMemo(() => {
    const mods: Array<{ key: string; effectiveEnabled: boolean }> =
      (currentProfile as any)?.coreModules || [];
    const projMod = mods.find((m) => m.key === "projects");
    return projMod ? Boolean(projMod.effectiveEnabled) : true;
  }, [currentProfile]);

  // Single authoritative hook: Tenant Add-on Entitlements + Live App Marketplace Catalog (Icons & Pricing)
  const {
    tenantId,
    resolveIntegration,
    isLoading: isLoadingEntitlements,
    isFetching: isFetchingEntitlements,
    refetch: refetchEntitlements,
  } = useTenantIntegrationEntitlements();

  const [category, setCategory] = useState<TenantIntegrationCategoryId>(() => {
    const cat = searchParams?.get("category") as TenantIntegrationCategoryId | null;
    return cat && CATEGORIES.some((c) => c.id === cat) ? cat : "all";
  });
  const [statusFilter, setStatusFilter] = useState<"all" | "unlocked" | "active" | "locked">("all");
  const [search, setSearch] = useState("");
  const [activeId, setActiveId] = useState<TenantIntegrationId | null>(null);
  const [oauthReturnMode, setOauthReturnMode] = useState<ConnectionMethodTab | undefined>(undefined);

  // WhatsApp modal 2-tab mode (Using Embedded Signup 1st -> Manual Integration 2nd)
  const [whatsappModalMode, setWhatsappModalMode] = useState<"embedded" | "manual">("embedded");
  const [liveWhatsAppStatus, setLiveWhatsAppStatus] = useState<{
    platformReady: boolean;
    connected: boolean;
    mode: "embedded_signup" | "manual_token" | "sandbox";
  } | null>(null);

  // Workspace legacy connector modal form state (Slack, Telegram, Twilio, etc.)
  const [connectorDraft, setConnectorDraft] = useState<{
    enabled: boolean;
    environment: "production" | "sandbox";
    clientId: string;
    clientSecret: string;
    webhookUrl: string;
  }>({
    enabled: false,
    environment: "production",
    clientId: "",
    clientSecret: "",
    webhookUrl: "",
  });
  const [showConnectorSecret, setShowConnectorSecret] = useState(false);
  const [isSavingConnector, setIsSavingConnector] = useState(false);
  const [isTestingConnector, setIsTestingConnector] = useState(false);
  const [connectorTestBanner, setConnectorTestBanner] = useState<{
    status: "idle" | "success" | "failed";
    message: string;
  }>({ status: "idle", message: "" });

  const handledCallbackRef = useRef(false);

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

  // Resolve entitlement + marketplace metadata for EVERY catalog item
  const resolvedItems = useMemo(() => {
    const projectCoreConnectors = new Set<TenantIntegrationId>(["clickup", "asana", "wrike"]);
    return FULL_CATALOG.map((item) => {
      const entitlement = resolveIntegration(item.requiredAddonSlugs, item.name);
      if (isProjectsCoreEnabled && projectCoreConnectors.has(item.id) && !entitlement.isUnlocked) {
        return {
          item,
          entitlement: {
            ...entitlement,
            isUnlocked: true,
            lockReason: null,
          },
        };
      }
      return { item, entitlement };
    });
  }, [resolveIntegration, isProjectsCoreEnabled]);

  const entitlementById = useMemo(() => {
    const map = new Map<TenantIntegrationId, ResolvedIntegrationEntitlement>();
    for (const entry of resolvedItems) {
      map.set(entry.item.id, entry.entitlement);
    }
    return map;
  }, [resolvedItems]);

  const unlockedEntries = useMemo(
    () => resolvedItems.filter((entry) => entry.entitlement.isUnlocked),
    [resolvedItems]
  );

  const lockedEntries = useMemo(
    () => resolvedItems.filter((entry) => !entry.entitlement.isUnlocked),
    [resolvedItems]
  );

  const whatsappUnlocked = Boolean(entitlementById.get("whatsapp")?.isUnlocked);

  // Tenant-scoped OAuth & API states (strictly isolated by tenantId)
  const {
    data: productivityMap = {},
    isLoading: isLoadingProductivity,
    isFetching: isFetchingProductivity,
    refetch: refetchProductivity,
  } = useQuery<Record<string, ProductivityProviderState>>({
    queryKey: ["tenant-productivity-oauth", tenantId || "current"],
    staleTime: 20_000,
    refetchOnWindowFocus: false,
    retry: 1,
    queryFn: async () => {
      const res: any = await api.get("/integrations/productivity");
      const unwrapped = res?.data || res || {};
      return unwrapped.integrations || {};
    },
  });

  // Tenant-scoped workspace settings (Slack, Telegram, Twilio, ClickUp, Asana, Wrike)
  const {
    data: workspaceSettings = {},
    isFetching: isFetchingWorkspace,
    refetch: refetchWorkspace,
  } = useQuery<Record<string, any>>({
    queryKey: ["tenant-integrations-workspace-settings", tenantId || "current"],
    staleTime: 20_000,
    refetchOnWindowFocus: false,
    retry: 1,
    queryFn: async () => {
      const res: any = await api.get("/workspace/system-settings");
      return res?.data?.settings || res?.settings || {};
    },
  });

  // Tenant-scoped Integration Hub connector statuses (/integrations/status)
  const {
    data: connectorHubMap = {},
    isFetching: isFetchingConnectors,
    refetch: refetchConnectors,
  } = useQuery<Record<string, any>>({
    queryKey: ["tenant-integrations-hub-status", tenantId || "current"],
    staleTime: 20_000,
    refetchOnWindowFocus: false,
    retry: 1,
    queryFn: async () => {
      const res: any = await api.get("/integrations/status");
      const list = res?.data?.connectors || res?.connectors || [];
      const map: Record<string, any> = {};
      if (Array.isArray(list)) {
        for (const c of list) {
          if (c?.connector) map[c.connector] = c;
        }
      }
      return map;
    },
  });

  // Tenant-scoped WhatsApp Business Gateway status (ONLY queried when WhatsApp add-on is unlocked; strictly isolated from PLATFORM)
  const {
    data: whatsappConfig,
    isFetching: isFetchingWhatsApp,
    refetch: refetchWhatsApp,
  } = useQuery<any>({
    queryKey: ["whatsapp-embedded-signup-config", "TENANT", tenantId || "current"],
    enabled: whatsappUnlocked,
    staleTime: 20_000,
    refetchOnWindowFocus: false,
    retry: false,
    queryFn: async () => {
      const res: any = await api.get("/whatsapp/embedded-signup/config?scope=TENANT");
      return res?.data || res || null;
    },
  });

  const refetchAll = useCallback(() => {
    refetchEntitlements();
    refetchProductivity();
    refetchWorkspace();
    refetchConnectors();
    if (whatsappUnlocked) {
      refetchWhatsApp();
    }
    queryClient.invalidateQueries({ queryKey: ["whatsapp-embedded-signup-config", "TENANT"] });
    queryClient.invalidateQueries({ queryKey: ["tenant-productivity-oauth"] });
    queryClient.invalidateQueries({ queryKey: ["tenant-integrations-hub-status"] });
  }, [refetchEntitlements, refetchProductivity, refetchWorkspace, refetchConnectors, refetchWhatsApp, whatsappUnlocked, queryClient]);

  // Live status metadata per integration (ONLY for unlocked integrations — isolated to this tenant)
  const statusMap = useMemo(() => {
    const map: Record<
      string,
      { configured: boolean; active: boolean; meta: string; badge?: string }
    > = {};

    for (const item of FULL_CATALOG) {
      if (item.id === "whatsapp") {
        const conn = whatsappConfig?.connection;
        const plat = whatsappConfig?.platform;
        const connected = Boolean(liveWhatsAppStatus?.connected ?? conn?.connected);
        const mode = liveWhatsAppStatus?.mode ?? conn?.mode;
        const platformReady = Boolean(liveWhatsAppStatus?.platformReady ?? plat?.ready);
        const hasCreds = Boolean(conn?.phoneNumberId || conn?.hasAccessToken);

        map[item.id] = {
          configured: connected || hasCreds,
          active: connected,
          meta: connected
            ? conn?.displayPhone
              ? `${conn.displayPhone}${conn.verifiedName ? ` · ${conn.verifiedName}` : ""}`
              : conn?.phoneNumberId
                ? `Phone ID: ${conn.phoneNumberId}`
                : "Connected"
            : platformReady
              ? "Embedded Signup Ready"
              : "Not connected",
          badge: connected
            ? mode === "embedded_signup"
              ? "Embedded"
              : "Connected"
            : platformReady
              ? "1-Click Ready"
              : undefined,
        };
      } else if (item.kind === "productivity") {
        const st = productivityMap[item.id];
        const authed = Boolean(st?.authenticated);
        const enabled = Boolean(st?.enabled);
        const hasCreds = Boolean(
          st?.clientId ||
            st?.hasClientSecret ||
            st?.hasServiceAccountJson ||
            st?.consumerKey ||
            st?.hasAccessToken ||
            st?.hasApiToken
        );
        const oneClickReady = Boolean(st?.platformAvailable);

        map[item.id] = {
          configured: authed || hasCreds,
          active: authed,
          meta: authed
            ? st?.connectedAccountEmail ||
              st?.connectedAccountName ||
              st?.xeroTenantName ||
              (st?.realmId ? `Realm ${st.realmId}` : "Authenticated")
            : enabled
              ? "Enabled · Pending Auth"
              : oneClickReady
                ? "One-Click Ready"
                : hasCreds
                  ? "Credentials saved"
                  : "Not configured",
          badge: authed
            ? st?.connectionMode === "platform"
              ? "One-Click"
              : "Connected"
            : undefined,
        };
      } else {
        const hubConn = connectorHubMap[item.id];
        const hubCfg = hubConn?.config || {};
        const saved = { ...hubCfg, ...(workspaceSettings[item.id] || {}) };
        const enabled = Boolean(saved.enabled ?? (hubConn?.status === "connected"));
        const hasCreds = Boolean(
          hubConn?.configured ||
            saved.botToken ||
            saved.webhookUrl ||
            saved.accountSid ||
            saved.authToken ||
            saved.clientId ||
            saved.keyId ||
            saved.companyName
        );
        const testedConnected = hubConn?.status === "connected";
        map[item.id] = {
          configured: enabled || hasCreds,
          active: enabled || testedConnected,
          meta:
            enabled || testedConnected
              ? saved.defaultChannel ||
                saved.chatId ||
                saved.fromNumber ||
                saved.companyName ||
                saved.clientId ||
                saved.keyId ||
                (testedConnected ? "Verified & Connected" : "Enabled & Active")
              : hasCreds
                ? "Saved (Disabled)"
                : "Not configured",
          badge: testedConnected ? "Connected" : undefined,
        };
      }
    }

    return map;
  }, [productivityMap, workspaceSettings, connectorHubMap, whatsappConfig, liveWhatsAppStatus]);

  // Open an integration's dedicated popup (STRICTLY ONLY IF UNLOCKED / ACTIVATED FOR THIS TENANT)
  const openIntegration = useCallback(
    (id: TenantIntegrationId, preferredMode?: ConnectionMethodTab) => {
      const ent = entitlementById.get(id);
      if (!ent?.isUnlocked) return;
      const target = FULL_CATALOG.find((c) => c.id === id);
      if (!target) return;

      setOauthReturnMode(preferredMode);
      setConnectorTestBanner({ status: "idle", message: "" });
      setShowConnectorSecret(false);

      if (id === "whatsapp") {
        const mode = liveWhatsAppStatus?.mode ?? whatsappConfig?.connection?.mode;
        const connected = Boolean(liveWhatsAppStatus?.connected ?? whatsappConfig?.connection?.connected);
        setWhatsappModalMode(connected && mode === "manual_token" ? "manual" : "embedded");
      } else if (target.kind === "workspace_connector") {
        const hubConn = connectorHubMap[id];
        const saved = { ...(hubConn?.config || {}), ...(workspaceSettings[id] || {}) };
        if (id === "slack") {
          setConnectorDraft({
            enabled: Boolean(saved.enabled ?? (hubConn?.status === "connected")),
            environment: "production",
            clientId: saved.defaultChannel || "#hr-updates",
            clientSecret: saved.botToken || "",
            webhookUrl: saved.webhookUrl || "",
          });
        } else if (id === "telegram") {
          setConnectorDraft({
            enabled: Boolean(saved.enabled ?? (hubConn?.status === "connected")),
            environment: "production",
            clientId: saved.chatId || "",
            clientSecret: saved.botToken || "",
            webhookUrl: "",
          });
        } else if (id === "twilio") {
          setConnectorDraft({
            enabled: Boolean(saved.enabled ?? (hubConn?.status === "connected")),
            environment: "production",
            clientId: saved.accountSid || "",
            clientSecret: saved.authToken || "",
            webhookUrl: saved.fromNumber || "",
          });
        } else {
          setConnectorDraft({
            enabled: Boolean(saved.enabled ?? (hubConn?.status === "connected")),
            environment: saved.environment === "sandbox" ? "sandbox" : "production",
            clientId: saved.clientId || saved.keyId || saved.companyName || "",
            clientSecret: saved.clientSecret || saved.keySecret || saved.secretKey || "",
            webhookUrl: saved.webhookUrl || "",
          });
        }
      }

      setActiveId(id);
    },
    [entitlementById, workspaceSettings, connectorHubMap, whatsappConfig, liveWhatsAppStatus]
  );

  // Handle OAuth callback redirects (?productivity_oauth=<provider>&oauth_status=connected|error)
  useEffect(() => {
    if (handledCallbackRef.current || isLoadingEntitlements || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const providerParam = url.searchParams.get("productivity_oauth") as TenantIntegrationId | null;
    const focusParam = url.searchParams.get("focus") as TenantIntegrationId | null;
    const oauthStatus = url.searchParams.get("oauth_status");
    const oauthError = url.searchParams.get("oauth_error");
    const oauthMode = url.searchParams.get("oauth_mode") as ConnectionMethodTab | null;

    if (!providerParam && !oauthError && !focusParam) return;
    handledCallbackRef.current = true;

    const targetId = providerParam || focusParam;
    if (targetId && entitlementById.get(targetId)?.isUnlocked) {
      openIntegration(targetId, oauthMode === "platform" || oauthMode === "manual" ? oauthMode : undefined);
    }

    if (oauthStatus === "connected" && providerParam) {
      const spec = PRODUCTIVITY_PROVIDER_SPECS.find((s) => s.id === providerParam);
      toast.success(`${spec?.shortName || providerParam} authenticated successfully!`);
      refetchProductivity();
    } else if (oauthError) {
      toast.error(oauthError);
      refetchProductivity();
    }

    if (providerParam || oauthStatus || oauthError || oauthMode) {
      url.searchParams.delete("productivity_oauth");
      url.searchParams.delete("oauth_status");
      url.searchParams.delete("oauth_error");
      url.searchParams.delete("oauth_mode");
      window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }, [isLoadingEntitlements, entitlementById, openIntegration, refetchProductivity]);

  // Apply search, category, and status filter to BOTH Unlocked (top) and Locked (bottom) sections
  const matchesFilter = useCallback(
    (entry: { item: TenantIntegrationCatalogItem; entitlement: ResolvedIntegrationEntitlement }) => {
      const { item, entitlement } = entry;
      if (category !== "all" && item.category !== category) return false;
      const st = statusMap[item.id];
      if (statusFilter === "unlocked" && !entitlement.isUnlocked) return false;
      if (statusFilter === "locked" && entitlement.isUnlocked) return false;
      if (statusFilter === "active" && (!entitlement.isUnlocked || !st?.active)) return false;

      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q) ||
        (entitlement.matchedProduct?.name || "").toLowerCase().includes(q)
      );
    },
    [category, statusFilter, search, statusMap]
  );

  const filteredUnlocked = useMemo(
    () => unlockedEntries.filter(matchesFilter),
    [unlockedEntries, matchesFilter]
  );

  const filteredLocked = useMemo(
    () => lockedEntries.filter(matchesFilter),
    [lockedEntries, matchesFilter]
  );

  const activeCount = useMemo(
    () => unlockedEntries.filter(({ item }) => statusMap[item.id]?.active).length,
    [unlockedEntries, statusMap]
  );

  // Only allow modal to stay open if the add-on is still unlocked for this tenant
  const activeEntry = useMemo(() => {
    if (!activeId) return null;
    const found = resolvedItems.find((e) => e.item.id === activeId);
    if (!found || !found.entitlement.isUnlocked) return null;
    return found;
  }, [activeId, resolvedItems]);
  const activeItem = activeEntry?.item || null;

  // Save handler for workspace_connector items (Slack, Telegram, Twilio, etc.)
  async function handleSaveConnector() {
    if (!activeItem || activeItem.kind !== "workspace_connector") return;
    setIsSavingConnector(true);
    try {
      if (WORKSPACE_PERSISTED_SECTIONS.has(activeItem.id)) {
        const existing = workspaceSettings[activeItem.id] || {};
        let payload: Record<string, any> = { ...existing, enabled: connectorDraft.enabled };
        if (activeItem.id === "slack") {
          payload = {
            ...payload,
            defaultChannel: connectorDraft.clientId.trim(),
            botToken: connectorDraft.clientSecret.trim(),
            webhookUrl: connectorDraft.webhookUrl.trim(),
          };
        } else if (activeItem.id === "telegram") {
          payload = {
            ...payload,
            chatId: connectorDraft.clientId.trim(),
            botToken: connectorDraft.clientSecret.trim(),
          };
        } else if (activeItem.id === "twilio") {
          payload = {
            ...payload,
            accountSid: connectorDraft.clientId.trim(),
            authToken: connectorDraft.clientSecret.trim(),
            fromNumber: connectorDraft.webhookUrl.trim(),
          };
        } else {
          payload = {
            ...payload,
            clientId: connectorDraft.clientId.trim(),
            clientSecret: connectorDraft.clientSecret.trim(),
            webhookUrl: connectorDraft.webhookUrl.trim(),
          };
        }
        await api.put(`/workspace/system-settings/${activeItem.id}`, payload);
      } else {
        await api.post(`/integrations/${activeItem.id}/config`, {
          enabled: connectorDraft.enabled,
          environment: connectorDraft.environment,
          keyId: connectorDraft.clientId.trim(),
          keySecret: connectorDraft.clientSecret.trim(),
          clientId: connectorDraft.clientId.trim(),
          clientSecret: connectorDraft.clientSecret.trim(),
          webhookUrl: connectorDraft.webhookUrl.trim(),
        });
      }
      toast.success(`${activeItem.name} configuration saved securely for your organization.`);
      refetchWorkspace();
      refetchConnectors();
      setActiveId(null);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to save configuration.");
    } finally {
      setIsSavingConnector(false);
    }
  }

  async function handleTestConnector() {
    if (!activeItem || activeItem.kind !== "workspace_connector") return;
    setIsTestingConnector(true);
    setConnectorTestBanner({ status: "idle", message: "" });
    try {
      const res: any = await api.post(`/integrations/${activeItem.id}/test`, {
        environment: connectorDraft.environment,
        keyId: connectorDraft.clientId.trim(),
        keySecret: connectorDraft.clientSecret.trim(),
        clientId: connectorDraft.clientId.trim(),
        clientSecret: connectorDraft.clientSecret.trim(),
        webhookUrl: connectorDraft.webhookUrl.trim(),
      });
      if (res?.ok || res?.success) {
        const msg = res.message || "Connection verified successfully.";
        setConnectorTestBanner({ status: "success", message: msg });
        toast.success(msg);
      } else {
        const msg = res?.error || res?.message || "Connection test failed.";
        setConnectorTestBanner({ status: "failed", message: msg });
        toast.error(msg);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.message || "Connection test failed.";
      setConnectorTestBanner({ status: "failed", message: msg });
      toast.error(msg);
    } finally {
      setIsTestingConnector(false);
    }
  }

  const isLoading = isLoadingEntitlements || isLoadingProductivity;
  const isFetching =
    isFetchingEntitlements || isFetchingProductivity || isFetchingWorkspace || isFetchingConnectors || isFetchingWhatsApp;

  const showUnlockedSection = statusFilter !== "locked";
  const showLockedSection = statusFilter !== "unlocked" && statusFilter !== "active";

  return (
    <div data-testid="tenant-integrations-studio" className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Tenant Integrations"
        description="Configure your organization's installed add-ons individually. Every configuration is strictly isolated to your workspace — un-purchased add-ons below stay locked until activated."
        icon={<i className="ph-duotone ph-plugs-connected text-2xl" />}
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={refetchAll}
              disabled={isFetching}
              className="gap-1.5"
            >
              <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button type="button" variant="outline" size="sm" asChild className="gap-1.5">
              <Link href="/tenant/addon">
                <i className="ph ph-storefront text-sm" />
                Add-on Marketplace
              </Link>
            </Button>
          </div>
        }
      />

      {/* Summary KPI Strip — exact parity with Super Admin PlatformIntegrationsStudio */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Installed &amp; Activated
              </p>
              <p
                data-testid="tenant-integrations-kpi-enabled"
                className="text-2xl font-bold text-foreground mt-0.5 tabular-nums"
              >
                {unlockedEntries.length}
              </p>
            </div>
            <div className="size-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center">
              <i className="ph-duotone ph-plugs-connected text-xl" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Active &amp; Connected
              </p>
              <p
                data-testid="tenant-integrations-kpi-active"
                className="text-2xl font-bold text-emerald-600 mt-0.5 tabular-nums"
              >
                {activeCount}
              </p>
            </div>
            <div className="size-10 rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 flex items-center justify-center">
              <i className="ph-duotone ph-check-circle text-xl" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Locked / Available
              </p>
              <p
                data-testid="tenant-integrations-kpi-locked"
                className="text-2xl font-bold text-amber-600 mt-0.5 tabular-nums"
              >
                {lockedEntries.length}
              </p>
            </div>
            <div className="size-10 rounded-xl bg-amber-500/10 text-amber-600 border border-amber-500/20 flex items-center justify-center">
              <i className="ph-duotone ph-lock-simple text-xl" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Category Tabs (Screenshot 1 Underline Tabs) & Search Toolbar */}
      <div className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-foreground">All integrations</h2>
            <p className="text-xs text-muted-foreground">
              Toggle active connections or click any integration to review permissions and authenticate.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 sm:w-64 min-w-0">
              <Search className="size-4 text-muted-foreground absolute left-3 top-2.5 pointer-events-none" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search integrations..."
                className="pl-9 h-9 text-xs bg-card"
              />
            </div>
            <Select value={statusFilter} onValueChange={(v: any) => setStatusFilter(v)}>
              <SelectTrigger className="h-9 w-[170px] text-xs bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="unlocked">Installed Only</SelectItem>
                <SelectItem value="active">Connected Only</SelectItem>
                <SelectItem value="locked">Locked Only</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="border-b border-border flex items-center gap-1 overflow-x-auto no-scrollbar">
          {CATEGORIES.map((cat) => {
            const activeTab = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                data-testid={`tenant-integration-category-${cat.id}`}
                onClick={() => setCategory(cat.id)}
                className={`px-3 py-2 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                  activeTab
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
                }`}
              >
                <i className={`ph ${cat.icon} text-sm`} />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i} className="border border-border/80 rounded-xl bg-card h-44 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-8">
          {/* ═══ SECTION 1: INSTALLED & ACTIVATED ADD-ONS (UNLOCKED — CONFIGURABLE) ═══ */}
          {showUnlockedSection && (
            <section data-testid="tenant-integrations-unlocked-section" className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="size-8 rounded-lg bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 flex items-center justify-center">
                    <i className="ph-duotone ph-check-circle text-base" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-foreground">Installed &amp; Activated Add-ons</h2>
                      <Badge variant="success" className="text-[10px] px-2 py-0 h-4">
                        {filteredUnlocked.length} Unlocked
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Ready to configure for your organization. Credentials and tokens stay isolated to this workspace.
                    </p>
                  </div>
                </div>
              </div>

              {unlockedEntries.length === 0 ? (
                <Card
                  data-testid="tenant-integrations-no-unlocked"
                  className="border border-border/80 rounded-xl bg-card shadow-xs"
                >
                  <CardContent className="py-8 px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 text-center sm:text-left">
                      <div className="size-11 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
                        <i className="ph-duotone ph-puzzle-piece text-xl" />
                      </div>
                      <div className="space-y-0.5">
                        <h3 className="text-sm font-bold text-foreground">
                          No Integration Add-ons Activated Yet
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Unlock any add-on from the locked catalog below or browse the App Marketplace to start configuring integrations.
                        </p>
                      </div>
                    </div>
                    <Button type="button" size="sm" asChild className="gap-1.5 shrink-0">
                      <Link href="/tenant/addon">
                        <ShoppingBag className="size-3.5" />
                        Browse App Marketplace
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              ) : filteredUnlocked.length === 0 ? (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="py-6 px-5 text-center text-xs text-muted-foreground">
                    No activated add-ons match your current search or filter.
                  </CardContent>
                </Card>
              ) : (
                <div
                  data-testid="tenant-integrations-grid"
                  className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
                >
                  {filteredUnlocked.map(({ item, entitlement }) => {
                    const st = statusMap[item.id] || {
                      configured: false,
                      active: false,
                      meta: "Not configured",
                    };
                    return (
                      <Card
                        key={item.id}
                        data-testid={`tenant-integration-card-${item.id}`}
                        className="border border-border/80 rounded-xl bg-card shadow-xs hover:border-primary/40 transition-all flex flex-col justify-between min-w-0"
                      >
                        <CardContent className="p-5 flex flex-col justify-between h-full gap-4">
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div
                                className="flex items-center gap-3 min-w-0 cursor-pointer"
                                onClick={() => openIntegration(item.id)}
                              >
                                <MarketplaceAddonIcon
                                  name={item.name}
                                  integrationId={item.id}
                                  addonSlugs={item.requiredAddonSlugs}
                                  catalogImage={entitlement.matchedProduct?.image}
                                  catalogIcon={entitlement.matchedProduct?.icon}
                                  fallback={renderFallbackVectorIcon(item.id)}
                                />
                                <div className="min-w-0">
                                  <h3 className="text-sm font-bold text-foreground truncate">{item.name}</h3>
                                  <span className="text-[11px] text-muted-foreground">{item.categoryLabel}</span>
                                </div>
                              </div>
                              <Switch
                                checked={Boolean(st.active)}
                                onCheckedChange={() => openIntegration(item.id)}
                                aria-label={`Configure ${item.name}`}
                              />
                            </div>
                            <p
                              className="text-xs text-muted-foreground leading-relaxed line-clamp-2 cursor-pointer"
                              onClick={() => openIntegration(item.id)}
                            >
                              {item.description}
                            </p>
                          </div>

                          <div className="space-y-3 pt-2 border-t border-border/60">
                            <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                              <span className="truncate font-mono" title={st.meta}>
                                {st.meta}
                              </span>
                              <Badge
                                variant={st.active ? "success" : st.configured ? "info" : "soft"}
                                className="text-[10px] shrink-0"
                              >
                                {st.active ? st.badge || "Active" : st.configured ? "Configured" : "Not Set"}
                              </Badge>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant={st.active ? "outline" : "primary"}
                              data-testid={`tenant-integration-configure-${item.id}`}
                              onClick={() => openIntegration(item.id)}
                              className="w-full h-8 text-xs gap-1.5"
                            >
                              <i className="ph ph-sliders-horizontal text-sm" />
                              <span>Configure &amp; Connect</span>
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* ═══ SECTION 2: UN-PURCHASED / LOCKED ADD-ONS (CLICK -> GO TO PURCHASE PAGE) ═══ */}
          {showLockedSection && filteredLocked.length > 0 && (
            <section data-testid="tenant-integrations-locked-section" className="space-y-3.5 pt-2 border-t border-border/60">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="size-8 rounded-lg bg-amber-500/10 text-amber-600 border border-amber-500/20 flex items-center justify-center">
                    <Lock className="size-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-foreground">
                        Available Add-ons (Locked)
                      </h2>
                      <Badge variant="warning" className="text-[10px] px-2 py-0 h-4 gap-1">
                        <Lock className="size-2.5" />
                        {filteredLocked.length} Locked
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Purchase or activate an add-on in the App Marketplace to unlock its configuration popup here.
                    </p>
                  </div>
                </div>
                <Button type="button" variant="outline" size="sm" asChild className="h-8 text-xs gap-1.5">
                  <Link href="/tenant/addon">
                    <ShoppingBag className="size-3.5" />
                    View All in Marketplace
                  </Link>
                </Button>
              </div>

              <div
                data-testid="tenant-integrations-locked-grid"
                className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4"
              >
                {filteredLocked.map(({ item, entitlement }) => {
                  const lockBadgeLabel =
                    entitlement.lockReason === "disabled"
                      ? "Disabled"
                      : entitlement.lockReason === "available_in_plan"
                        ? "In Your Plan"
                        : entitlement.lockReason === "expired"
                          ? "Expired"
                          : "Locked";

                  const ctaLabel =
                    entitlement.lockReason === "disabled"
                      ? "Enable in Add-ons"
                      : entitlement.lockReason === "available_in_plan"
                        ? "Install in Add-ons"
                        : "Go to Purchase";

                  const priceLabel = entitlement.isFreeOrIncluded
                    ? entitlement.lockReason === "available_in_plan"
                      ? "Included in Plan"
                      : "Free Add-on"
                    : typeof entitlement.monthlyPrice === "number" && entitlement.monthlyPrice > 0
                      ? `${formatSystemAmount(entitlement.monthlyPrice, {
                          defaultCurrency: entitlement.currency,
                          currencySymbol: getCurrencySymbol(entitlement.currency),
                        })}/mo`
                      : "Marketplace Add-on";

                  return (
                    <Card
                      key={item.id}
                      data-testid={`tenant-integration-locked-card-${item.id}`}
                      className="border border-dashed border-border/80 rounded-xl bg-muted/20 shadow-none hover:border-amber-500/40 hover:bg-muted/30 transition-all flex flex-col justify-between min-w-0"
                    >
                      <CardContent className="p-5 flex flex-col justify-between h-full gap-4">
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="relative shrink-0">
                                <MarketplaceAddonIcon
                                  name={item.name}
                                  integrationId={item.id}
                                  addonSlugs={item.requiredAddonSlugs}
                                  catalogImage={entitlement.matchedProduct?.image}
                                  catalogIcon={entitlement.matchedProduct?.icon}
                                  fallback={renderFallbackVectorIcon(item.id)}
                                  locked
                                />
                                <span
                                  className="absolute -bottom-1 -right-1 size-5 rounded-full bg-background border border-border flex items-center justify-center text-amber-600 shadow-2xs"
                                  aria-hidden="true"
                                >
                                  <Lock className="size-2.5" />
                                </span>
                              </div>
                              <div className="min-w-0">
                                <h3 className="text-sm font-bold text-foreground/85 truncate">{item.name}</h3>
                                <span className="text-[11px] text-muted-foreground">{item.categoryLabel}</span>
                              </div>
                            </div>
                            <Badge variant="soft" className="text-[10px] shrink-0 gap-1 text-muted-foreground">
                              <Lock className="size-2.5" />
                              {lockBadgeLabel}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground/90 leading-relaxed line-clamp-2">
                            {item.description}
                          </p>
                        </div>

                        <div className="space-y-3 pt-2 border-t border-border/50">
                          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                            <span className="truncate font-medium">{priceLabel}</span>
                            <span className="text-[10px] text-amber-600 font-semibold shrink-0">
                              Purchase to unlock
                            </span>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            asChild
                            data-testid={`tenant-integration-purchase-${item.id}`}
                            className="w-full h-8 text-xs gap-1.5 border-amber-500/35 text-foreground hover:bg-amber-500/10 hover:text-amber-700 dark:hover:text-amber-300"
                          >
                            <Link href={entitlement.purchaseUrl}>
                              <Lock className="size-3.5 text-amber-600" />
                              <span>{ctaLabel}</span>
                              <ArrowUpRight className="size-3.5 ml-auto opacity-70" />
                            </Link>
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Dedicated Per-Integration Configuration Popup Dialog (ONLY opens for Unlocked / Activated add-ons) */}
      <Dialog open={Boolean(activeItem)} onOpenChange={(open) => !open && setActiveId(null)}>
        <DialogContent
          data-testid={activeItem ? `tenant-integration-modal-${activeItem.id}` : undefined}
          className={
            activeItem?.id === "whatsapp" || activeItem?.kind === "productivity"
              ? "max-w-2xl max-h-[90vh] overflow-y-auto"
              : "max-w-xl max-h-[90vh] overflow-y-auto"
          }
        >
          {activeItem && activeEntry && (
            <>
              <DialogHeader className="sr-only">
                <DialogTitle>{activeItem.name}</DialogTitle>
                <DialogDescription>{activeItem.description}</DialogDescription>
              </DialogHeader>
              {/* ── SCREENSHOT 2 PRESENTATION: [ORG LOGO] + [ADDON LOGO] + PERMISSIONS + COPY LINK ── */}
              <AddonConnectModalShowcase
                compact
                addonName={activeItem.name}
                description={activeItem.description}
                addonImageUrl={resolveMarketplaceAddonIconUrl({
                  integrationId: activeItem.id,
                  addonSlugs: activeItem.requiredAddonSlugs,
                  catalogImage: activeEntry.entitlement.matchedProduct?.image,
                  catalogIcon: activeEntry.entitlement.matchedProduct?.icon,
                })}
                addonLogo={
                  !resolveMarketplaceAddonIconUrl({
                    integrationId: activeItem.id,
                    addonSlugs: activeItem.requiredAddonSlugs,
                    catalogImage: activeEntry.entitlement.matchedProduct?.image,
                    catalogIcon: activeEntry.entitlement.matchedProduct?.icon,
                  })
                    ? renderFallbackVectorIcon(activeItem.id)
                    : undefined
                }
                permissions={[
                  `Connect ${activeItem.name} strictly within your organization's isolated tenant context`,
                  `Synchronize ${activeItem.categoryLabel.toLowerCase()} workflows and webhook events`,
                  "Encrypt OAuth tokens and API secrets at rest using AES-256-GCM",
                ]}
                className="pb-3 border-b border-border/60"
              />

              {/* ── A. DEDICATED WHATSAPP BUSINESS GATEWAY POPUP (STRICTLY TENANT-ISOLATED) ── */}
              {activeItem.id === "whatsapp" &&
                (() => {
                  const isEmbeddedReady = Boolean(
                    liveWhatsAppStatus?.platformReady ?? whatsappConfig?.platform?.ready
                  );
                  const isWaConnected = Boolean(
                    liveWhatsAppStatus?.connected ?? whatsappConfig?.connection?.connected
                  );
                  const activeConnMode =
                    liveWhatsAppStatus?.mode ?? whatsappConfig?.connection?.mode ?? "sandbox";
                  const isEmbeddedConnected = isWaConnected && activeConnMode === "embedded_signup";
                  const isManualConnected = isWaConnected && activeConnMode === "manual_token";

                  return (
                    <div className="space-y-4 py-2">
                      {/* 2-Button Connection Method Selector: Embedded Signup (1st) -> Manual Integration (2nd) */}
                      <div
                        data-testid="tenant-whatsapp-mode-switcher"
                        className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-1.5 rounded-xl border border-border/80 bg-muted/30"
                      >
                        <button
                          type="button"
                          data-testid="tenant-whatsapp-mode-embedded"
                          onClick={() => setWhatsappModalMode("embedded")}
                          className={`flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-left transition-all border cursor-pointer ${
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
                              Connect your own company WhatsApp via Meta
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          data-testid="tenant-whatsapp-mode-manual"
                          onClick={() => setWhatsappModalMode("manual")}
                          className={`flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-left transition-all border cursor-pointer ${
                            whatsappModalMode === "manual"
                              ? "bg-background border-primary/40 shadow-xs text-foreground"
                              : "border-transparent text-muted-foreground hover:text-foreground hover:bg-background/50"
                          }`}
                        >
                          <div
                            className={`size-9 rounded-lg flex items-center justify-center shrink-0 ${
                              whatsappModalMode === "manual"
                                ? "bg-primary/10 text-primary"
                                : "bg-muted text-muted-foreground"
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

                      <WhatsAppEmbeddedSignupPlugin
                        key={whatsappModalMode}
                        scope="TENANT"
                        defaultMode={whatsappModalMode}
                        frameless
                        hideModeSwitch
                        compact
                        onStatusLoaded={handleLiveWhatsAppStatus}
                        onConnectionChange={refetchAll}
                      />

                      <DialogFooter className="border-t border-border/60 pt-3">
                        <Button type="button" variant="outline" size="sm" onClick={() => setActiveId(null)}>
                          Close
                        </Button>
                      </DialogFooter>
                    </div>
                  );
                })()}

              {/* ── B. ANY OF THE 17 OAUTH & API ADD-ONS (DEDICATED POPUP FORM) ── */}
              {activeItem.kind === "productivity" && (
                <div className="py-2">
                  <TenantAddonConfigForm
                    key={activeItem.id}
                    providerId={activeItem.id as ProductivityProviderId}
                    remoteState={productivityMap[activeItem.id]}
                    initialMethodTab={oauthReturnMode}
                    onSavedOrChanged={refetchAll}
                    onClose={() => setActiveId(null)}
                  />
                </div>
              )}

              {/* ── C. WORKSPACE CONNECTOR POPUP (SLACK, TELEGRAM, TWILIO, ETC.) ── */}
              {activeItem.kind === "workspace_connector" &&
                (() => {
                  const labels = WORKSPACE_FIELD_LABELS[activeItem.id] || {
                    idLabel: "Client ID / Key ID",
                    idPlaceholder: "Enter key or client ID",
                    secretLabel: "API Secret / Token",
                    secretPlaceholder: "Enter API secret",
                  };
                  return (
                    <>
                      <div className="space-y-4 py-2">
                        <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5">
                          <div>
                            <p className="text-xs font-semibold text-foreground">
                              Enable {activeItem.name}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              Activate live notifications and syncing strictly for this organization.
                            </p>
                          </div>
                          <Switch
                            checked={connectorDraft.enabled}
                            onCheckedChange={(v) => setConnectorDraft((p) => ({ ...p, enabled: v }))}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold">{labels.idLabel}</Label>
                          <Input
                            value={connectorDraft.clientId}
                            onChange={(e) =>
                              setConnectorDraft((p) => ({ ...p, clientId: e.target.value }))
                            }
                            placeholder={labels.idPlaceholder}
                            className="h-9 text-xs font-mono"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <Label className="text-xs font-semibold">{labels.secretLabel}</Label>
                            <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                              AES-256 Encrypted
                            </span>
                          </div>
                          <div className="relative">
                            <Input
                              type={showConnectorSecret ? "text" : "password"}
                              value={connectorDraft.clientSecret}
                              onChange={(e) =>
                                setConnectorDraft((p) => ({ ...p, clientSecret: e.target.value }))
                              }
                              placeholder={labels.secretPlaceholder}
                              className="h-9 text-xs pr-9 font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => setShowConnectorSecret((v) => !v)}
                              className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground cursor-pointer"
                              aria-label={showConnectorSecret ? "Hide secret" : "Show secret"}
                            >
                              {showConnectorSecret ? (
                                <EyeOff className="size-4" />
                              ) : (
                                <Eye className="size-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        {labels.webhookLabel && (
                          <div className="space-y-1.5">
                            <Label className="text-xs font-semibold">{labels.webhookLabel}</Label>
                            <Input
                              value={connectorDraft.webhookUrl}
                              onChange={(e) =>
                                setConnectorDraft((p) => ({ ...p, webhookUrl: e.target.value }))
                              }
                              placeholder={labels.webhookPlaceholder}
                              className="h-9 text-xs font-mono"
                            />
                          </div>
                        )}

                        {connectorTestBanner.status !== "idle" && (
                          <div
                            className={`rounded-lg border p-3 text-xs flex items-start gap-2 ${
                              connectorTestBanner.status === "success"
                                ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                                : "bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300"
                            }`}
                          >
                            {connectorTestBanner.status === "success" ? (
                              <CheckCircle2 className="size-4 shrink-0 mt-0.5" />
                            ) : (
                              <AlertCircle className="size-4 shrink-0 mt-0.5" />
                            )}
                            <p className="min-w-0 flex-1 break-words">{connectorTestBanner.message}</p>
                          </div>
                        )}
                      </div>

                      <DialogFooter className="border-t border-border/60 pt-3 flex-wrap gap-2 sm:justify-between">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isTestingConnector}
                          onClick={handleTestConnector}
                          className="gap-1.5"
                        >
                          {isTestingConnector ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <i className="ph ph-plugs-connected text-sm" />
                          )}
                          <span>{isTestingConnector ? "Testing..." : activeItem.testLabel || "Test Connection"}</span>
                        </Button>
                        <div className="flex items-center gap-2">
                          <Button type="button" variant="outline" size="sm" onClick={() => setActiveId(null)}>
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={isSavingConnector}
                            onClick={handleSaveConnector}
                            className="gap-1.5"
                          >
                            {isSavingConnector ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <i className="ph ph-floppy-disk text-sm" />
                            )}
                            <span>Save Configuration</span>
                          </Button>
                        </div>
                      </DialogFooter>
                    </>
                  );
                })()}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default TenantIntegrationsStudio;
