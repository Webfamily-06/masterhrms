"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Mail,
  Server,
  ShieldCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Settings,
  Info,
  Crown,
  Lock,
  Check,
  ExternalLink,
  Database,
  KeyRound,
  AlertCircle,
  Clock,
  BellRing,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Link } from "@/lib/router-compat";
import { useNavigationResolver } from "@/lib/navigation-resolver";
import {
  EMAIL_PROVIDER_PRESETS,
  ORDERED_MAIL_PROVIDER_KEYS,
  ZOHO_MAIL_REGIONS,
  detectListedProviderForManualConfig,
  resolveProviderPresetSettings,
  type EmailProviderPresetKey,
  type ZohoRegionKey,
} from "@/lib/email-provider-presets";
import { MailProviderIcon, isWideMailLogo } from "./mail-provider-icon";
import { AddonConnectModalShowcase } from "@/components/addons/AddonConnectModalShowcase";
import {
  clearMailOAuthResult,
  readRecentMailOAuthResult,
  subscribeMailOAuthResult,
  type MailOAuthBridgeResult,
} from "@/lib/mail-oauth-bridge";

const QUERY_PROVIDER_ALIASES: Record<string, EmailProviderPresetKey> = {
  imap: "manual_imap",
  manual_imap: "manual_imap",
  pop: "manual_pop",
  pop3: "manual_pop",
  manual_pop: "manual_pop",
  gmail: "gmail",
  google: "gmail",
  outlook: "outlook",
  "outlook-mail": "outlook",
  zoho: "zoho",
  "zoho-mail": "zoho",
  godaddy: "godaddy",
  "godaddy-mail": "godaddy",
  hostinger: "hostinger",
  "hostinger-mail": "hostinger",
  titan: "titan",
  "titan-mail": "titan",
  yahoo: "yahoo",
  "yahoo-mail": "yahoo",
  icloud: "icloud",
  "icloud-mail": "icloud",
};

const EXTERNAL_PORTAL_LINKS: Partial<Record<EmailProviderPresetKey, { label: string; url: string }>> = {
  hostinger: { label: "Open Hostinger Email Portal", url: "https://hpanel.hostinger.com/emails" },
  titan: { label: "Open Titan Business Webmail", url: "https://app.titan.email" },
  yahoo: { label: "Generate Yahoo App Password", url: "https://login.yahoo.com/myaccount/security/app-password" },
  icloud: { label: "Generate Apple App-Specific Password", url: "https://appleid.apple.com/account/manage" },
};

export function EmailQuickConnect({
  onConnected,
  onCancel,
  compact = false,
  initialPreset,
  reconnectAccountId,
}: {
  onConnected?: (account: any) => void;
  onCancel?: () => void;
  compact?: boolean;
  initialPreset?: EmailProviderPresetKey;
  reconnectAccountId?: string | null;
}) {
  const {
    isEntitled,
    isLoading: entitlementLoading,
    isWorkspaceAdmin,
    isSuperAdmin,
  } = useNavigationResolver();
  const canPurchaseAddons = Boolean(isWorkspaceAdmin || isSuperAdmin);
  const qc = useQueryClient();

  const [selectedPreset, setSelectedPreset] = useState<EmailProviderPresetKey>(initialPreset || "gmail");
  const [zohoRegion, setZohoRegion] = useState<ZohoRegionKey>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);

  const [showPresetServerSettings, setShowPresetServerSettings] = useState(false);
  const [preBookedIcloud, setPreBookedIcloud] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem("masterhrms:prebook:icloud-mail") === "1";
    } catch {
      return false;
    }
  });

  const [incomingProtocol, setIncomingProtocol] = useState<"IMAP" | "POP3">("IMAP");
  const [incomingHost, setIncomingHost] = useState("imap.gmail.com");
  const [incomingPort, setIncomingPort] = useState(993);
  const [incomingSecurity, setIncomingSecurity] = useState<string>("SSL/TLS");

  const [smtpHost, setSmtpHost] = useState("smtp.gmail.com");
  const [smtpPort, setSmtpPort] = useState(465);
  const [smtpSecurity, setSmtpSecurity] = useState<string>("SSL/TLS");

  const [isConnecting, setIsConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [isOAuthRedirecting, setIsOAuthRedirecting] = useState(false);
  const [isWaitingExternalTab, setIsWaitingExternalTab] = useState(false);
  const authTabRef = useRef<Window | null>(null);
  const onConnectedRef = useRef(onConnected);
  onConnectedRef.current = onConnected;

  const { data: oauthAvailability } = useQuery<
    Record<
      string,
      {
        enabled?: boolean;
        configured?: boolean;
        ready?: boolean;
        published?: boolean;
        comingSoon?: boolean;
        secretUnreadable?: boolean;
        region?: string;
        incomingProtocol?: "IMAP" | "POP3";
        incomingHost?: string;
        incomingPort?: number;
        incomingSecurity?: "SSL/TLS" | "STARTTLS" | "NONE";
        smtpHost?: string;
        smtpPort?: number;
        smtpSecurity?: "SSL/TLS" | "STARTTLS" | "NONE";
      }
    >
  >({
    queryKey: ["mail-oauth-providers"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/user/email-accounts/oauth/providers");
        return res?.providers || {};
      } catch {
        return {};
      }
    },
    staleTime: 30_000,
  });

  const icloudAvailability = oauthAvailability?.icloud;
  const icloudPublished = Boolean(icloudAvailability?.published);

  const handleSelectPreset = useCallback(
    (key: EmailProviderPresetKey) => {
      setSelectedPreset(key);
      setShowPresetServerSettings(false);
      setPassword("");
      setConnectError(null);
      const meta = EMAIL_PROVIDER_PRESETS[key];
      const resolved = resolveProviderPresetSettings(key, {
        protocol: meta.incomingProtocol,
        zohoRegion,
      });
      if (key === "icloud" && icloudAvailability?.incomingHost) {
        setIncomingProtocol(icloudAvailability.incomingProtocol || resolved.incomingProtocol);
        setIncomingHost(icloudAvailability.incomingHost);
        setIncomingPort(icloudAvailability.incomingPort || resolved.incomingPort);
        setIncomingSecurity(icloudAvailability.incomingSecurity || resolved.incomingSecurity);
        setSmtpHost(icloudAvailability.smtpHost || resolved.smtpHost);
        setSmtpPort(icloudAvailability.smtpPort || resolved.smtpPort);
        setSmtpSecurity(icloudAvailability.smtpSecurity || resolved.smtpSecurity);
        return;
      }
      setIncomingProtocol(resolved.incomingProtocol);
      setIncomingHost(resolved.incomingHost);
      setIncomingPort(resolved.incomingPort);
      setIncomingSecurity(resolved.incomingSecurity);
      setSmtpHost(resolved.smtpHost);
      setSmtpPort(resolved.smtpPort);
      setSmtpSecurity(resolved.smtpSecurity);
    },
    [zohoRegion, icloudAvailability]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const rawProvider = new URLSearchParams(window.location.search).get("provider");
    if (!rawProvider) return;
    const mapped = QUERY_PROVIDER_ALIASES[rawProvider.toLowerCase().trim()];
    if (mapped) {
      handleSelectPreset(mapped);
    }
  }, [handleSelectPreset]);

  const handleOAuthBridgeCompletion = useCallback(
    (result: MailOAuthBridgeResult) => {
      setIsOAuthRedirecting(false);
      setIsWaitingExternalTab(false);
      authTabRef.current = null;
      clearMailOAuthResult();

      try {
        window.focus();
      } catch {}

      if (result.status === "success") {
        setConnectError(null);
        toast.success(
          result.email
            ? `${result.email} connected via ${String(result.provider || "OAuth").toUpperCase()}!`
            : `Connected via ${String(result.provider || "OAuth").toUpperCase()}!`
        );
        qc.invalidateQueries({ queryKey: ["user-email-accounts"] });
        onConnectedRef.current?.({
          email: result.email,
          provider: result.provider,
        });
      } else {
        const msg = `Mail OAuth connection failed: ${result.error || "Authorization aborted"}`;
        setConnectError(msg);
        toast.error(msg);
      }
    },
    [qc]
  );

  useEffect(() => {
    const unsubscribe = subscribeMailOAuthResult(handleOAuthBridgeCompletion);

    const checkPendingResultOnFocus = () => {
      const pending = readRecentMailOAuthResult();
      if (pending) {
        handleOAuthBridgeCompletion(pending);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        checkPendingResultOnFocus();
      }
    };

    window.addEventListener("focus", checkPendingResultOnFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      unsubscribe();
      window.removeEventListener("focus", checkPendingResultOnFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [handleOAuthBridgeCompletion]);

  const isProviderEntitled = useCallback(
    (key: EmailProviderPresetKey): boolean => {
      const meta = EMAIL_PROVIDER_PRESETS[key];
      if (meta.tier === "free" || !meta.addonSlug) return true;
      return isEntitled(meta.addonSlug);
    },
    [isEntitled]
  );

  const presetMeta = EMAIL_PROVIDER_PRESETS[selectedPreset];
  const oauthKey = presetMeta.oauthProvider;
  const oauthState = oauthKey ? oauthAvailability?.[oauthKey] : undefined;
  const isOAuthReady = Boolean(oauthState?.ready);
  const isSecretUnreadable = Boolean(oauthState?.secretUnreadable);
  const isComingSoon =
    selectedPreset === "icloud" ? !icloudPublished : Boolean(presetMeta.comingSoon);
  const isSelectedEntitled = !isComingSoon && isProviderEntitled(selectedPreset);
  const isProLocked = !isComingSoon && presetMeta.tier === "pro" && !isSelectedEntitled;

  const isPureOAuthProvider =
    selectedPreset === "gmail" ||
    selectedPreset === "outlook" ||
    selectedPreset === "zoho";

  const handleProtocolSwitch = useCallback(
    (nextProto: "IMAP" | "POP3") => {
      const resolved = resolveProviderPresetSettings(selectedPreset, {
        protocol: nextProto,
        zohoRegion,
      });
      setIncomingProtocol(resolved.incomingProtocol);
      setIncomingHost(resolved.incomingHost);
      setIncomingPort(resolved.incomingPort);
      setIncomingSecurity(resolved.incomingSecurity);
      setSmtpHost(resolved.smtpHost);
      setSmtpPort(resolved.smtpPort);
      setSmtpSecurity(resolved.smtpSecurity);
    },
    [selectedPreset, zohoRegion]
  );

  const handlePreBookIcloud = useCallback(() => {
    try {
      window.localStorage.setItem("masterhrms:prebook:icloud-mail", "1");
    } catch {}
    setPreBookedIcloud(true);
    toast.success("iCloud Mail pre-booked! You will be notified as soon as live connections open.");
  }, []);

  const manualListedConflict = presetMeta.isManual
    ? detectListedProviderForManualConfig({ email, incomingHost, smtpHost })
    : null;

  const handleOAuthConnect = async (overrideProvider?: "google" | "zoho" | "microsoft" | "yahoo") => {
    const targetOAuth = overrideProvider || oauthKey;
    if (!targetOAuth) return;
    if (isProLocked) {
      toast.info(
        canPurchaseAddons
          ? `Purchase ${presetMeta.title} in Tenant Add-ons to connect.`
          : "This is a Pro Add-on. Contact your Workspace Admin."
      );
      return;
    }

    clearMailOAuthResult();

    let authTab: Window | null = null;
    if (typeof window !== "undefined") {
      try {
        authTab = window.open("about:blank", "masterhrms-mail-oauth");
        if (authTab) {
          authTab.document.open();
          authTab.document.write(
            `<!doctype html><html><head><title>Connecting ${presetMeta.title} — MasterHRMS</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;"><div style="text-align:center;padding:24px;"><p style="font-size:15px;font-weight:600;margin:0 0 6px;">Opening ${presetMeta.title} Sign-In...</p><p style="font-size:13px;color:#64748b;margin:0;">Please complete verification here. You will return to MasterHRMS automatically.</p></div></body></html>`
          );
          authTab.document.close();
        }
      } catch {
        authTab = null;
      }
    }

    setIsOAuthRedirecting(true);
    try {
      const res: any = await api.post(`/user/email-accounts/oauth/${targetOAuth}/authorize`, {
        viaAddon: selectedPreset === "godaddy" ? "godaddy-mail" : undefined,
        zohoRegion: targetOAuth === "zoho" ? zohoRegion : undefined,
        reconnectAccountId: reconnectAccountId || undefined,
        returnOrigin: typeof window !== "undefined" ? window.location.origin : undefined,
        returnPath: typeof window !== "undefined" ? window.location.pathname : "/email",
        oauthFlow: authTab ? "tab" : "redirect",
      });
      if (res?.url) {
        if (authTab && !authTab.closed) {
          authTabRef.current = authTab;
          setIsWaitingExternalTab(true);
          authTab.location.href = res.url;
          try {
            authTab.focus();
          } catch {}
          return;
        }
        window.location.href = res.url;
        return;
      }
      if (authTab && !authTab.closed) {
        authTab.close();
      }
      setIsOAuthRedirecting(false);
      setConnectError(res?.error || "Could not start OAuth sign-in");
      toast.error(res?.error || "Could not start OAuth sign-in");
    } catch (err: any) {
      if (authTab && !authTab.closed) {
        authTab.close();
      }
      setIsOAuthRedirecting(false);
      setIsWaitingExternalTab(false);
      const errMsg = err?.response?.data?.error || err?.message || "Failed to initialize OAuth connection";
      setConnectError(errMsg);
      toast.error(errMsg);
    }
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isComingSoon) {
      toast.info("iCloud Mail is currently in Pre-Booking (Coming Soon).");
      return;
    }
    if (isProLocked) {
      toast.info(
        canPurchaseAddons
          ? `Purchase ${presetMeta.title} in Tenant Add-ons first.`
          : "This is a Pro Add-on. Contact your Workspace Admin."
      );
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      const msg = "Please enter a valid email address.";
      setConnectError(msg);
      toast.error(msg);
      return;
    }
    if (!password) {
      const msg = `Please enter your ${presetMeta.passwordLabel}.`;
      setConnectError(msg);
      toast.error(msg);
      return;
    }

    const resolvedDefaults = resolveProviderPresetSettings(selectedPreset, {
      protocol: presetMeta.isManual ? incomingProtocol : presetMeta.incomingProtocol,
    });
    const effectiveIncomingHost = (presetMeta.isManual ? incomingHost : resolvedDefaults.incomingHost).trim();
    const effectiveIncomingPort =
      Number(presetMeta.isManual ? incomingPort : resolvedDefaults.incomingPort) ||
      (incomingProtocol === "POP3" ? 995 : 993);
    const effectiveIncomingSecurity = presetMeta.isManual ? incomingSecurity : resolvedDefaults.incomingSecurity;
    const effectiveSmtpHost = (presetMeta.isManual ? smtpHost : resolvedDefaults.smtpHost).trim();
    const effectiveSmtpPort = Number(presetMeta.isManual ? smtpPort : resolvedDefaults.smtpPort) || 465;
    const effectiveSmtpSecurity = presetMeta.isManual ? smtpSecurity : resolvedDefaults.smtpSecurity;

    if (!effectiveIncomingHost || !effectiveSmtpHost) {
      const msg = "Incoming mail host and SMTP host are required.";
      setConnectError(msg);
      toast.error(msg);
      return;
    }

    if (presetMeta.isManual) {
      const conflict = detectListedProviderForManualConfig({
        email: trimmedEmail,
        incomingHost: effectiveIncomingHost,
        smtpHost: effectiveSmtpHost,
      });
      if (conflict) {
        const conflictIsComingSoon = conflict.key === "icloud" ? !icloudPublished : Boolean(conflict.comingSoon);
        const msg = conflictIsComingSoon
          ? `${conflict.title} is currently in Pre-Booking (Coming Soon) and cannot be added via generic ${incomingProtocol}.`
          : `${conflict.title} cannot be added through generic ${incomingProtocol}. Please select #${conflict.orderNumber} ${conflict.title} from the Mail Providers list${
              conflict.addonSlug ? ` (requires the '${conflict.addonSlug}' add-on)` : ""
            }.`;
        setConnectError(msg);
        toast.error(msg);
        return;
      }
    }

    setConnectError(null);
    setIsConnecting(true);
    let createdAccId: string | null = null;
    try {
      const derivedName = trimmedEmail.split("@")[0];
      const created: any = await api.post("/user/email-accounts", {
        providerKey: selectedPreset,
        email: trimmedEmail,
        displayName: derivedName,
        fromName: derivedName,
        username: trimmedEmail,
        incomingProtocol: presetMeta.isManual ? incomingProtocol : presetMeta.incomingProtocol,
        incomingHost: effectiveIncomingHost,
        incomingPort: effectiveIncomingPort,
        incomingSecurity: effectiveIncomingSecurity,
        incomingPassword: password,
        smtpHost: effectiveSmtpHost,
        smtpPort: effectiveSmtpPort,
        smtpSecurity: effectiveSmtpSecurity,
        smtpUser: trimmedEmail,
        smtpPassword: password,
        isDefault: true,
      });

      const accountObj = created?.data || created;
      const accId = accountObj?.id;
      createdAccId = accId || null;

      if (accId) {
        const [inRes, outRes] = await Promise.all([
          api
            .post(`/user/email-accounts/${accId}/test-incoming`)
            .catch((err) => ({ success: false, message: err?.message })),
          api
            .post(`/user/email-accounts/${accId}/test-outgoing`)
            .catch((err) => ({ success: false, message: err?.message })),
        ]);

        const inOk = Boolean((inRes as any)?.success);
        const outOk = Boolean((outRes as any)?.success);

        if (!inOk || !outOk) {
          // Do not leave a broken unverified account saved or navigate away; keep user on this form.
          await api.delete(`/user/email-accounts/${accId}`).catch(() => {});
          createdAccId = null;

          const errParts: string[] = [];
          if (!inOk) {
            errParts.push(
              `${presetMeta.isManual ? incomingProtocol : presetMeta.incomingProtocol}: ${
                (inRes as any)?.error || (inRes as any)?.message || "Authentication failed"
              }`
            );
          }
          if (!outOk) {
            errParts.push(
              `SMTP: ${(outRes as any)?.error || (outRes as any)?.message || "Authentication failed"}`
            );
          }
          const combinedErr = `Server check returned: ${errParts.join(" | ")}. Please verify your credentials and try again.`;
          setConnectError(combinedErr);
          toast.error(combinedErr);
          return;
        }
      }

      setConnectError(null);
      toast.success(`${trimmedEmail} connected & verified!`);
      qc.invalidateQueries({ queryKey: ["user-email-accounts"] });
      onConnected?.(accountObj);
    } catch (err: any) {
      if (createdAccId) {
        await api.delete(`/user/email-accounts/${createdAccId}`).catch(() => {});
      }
      const errMsg = err?.response?.data?.error || err?.message || "Failed to connect mailbox";
      setConnectError(errMsg);
      toast.error(errMsg);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleCancelFlow = useCallback(() => {
    try {
      if (authTabRef.current && !authTabRef.current.closed) {
        authTabRef.current.close();
      }
    } catch {}
    authTabRef.current = null;
    setIsWaitingExternalTab(false);
    setIsOAuthRedirecting(false);
    setConnectError(null);
    setPassword("");
    onCancel?.();
  }, [onCancel]);

  const portalLink = EXTERNAL_PORTAL_LINKS[selectedPreset];

  return (
    <div className={cn("w-full", compact ? "p-0" : "space-y-5")}>
      {/* ─── TOP HEADER BAR (FULL PAGE ONLY) ─── */}
      {!compact && (
        <div className="rounded-2xl border border-border bg-card p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <div className="size-13 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0 relative shadow-2xs">
              <Mail className="size-6 text-primary" />
              <span className="absolute -bottom-1 -right-1 size-5 rounded-full bg-emerald-500 text-white flex items-center justify-center ring-2 ring-card">
                <Check className="size-3 stroke-[3]" />
              </span>
            </div>
            <div className="min-w-0 space-y-1">
              <h2 className="text-xl font-bold text-foreground tracking-tight">
                Connect Your Email Account
              </h2>
              <p className="text-xs text-muted-foreground max-w-2xl leading-relaxed">
                Choose an activated Mail add-on to view requested permissions and connect directly in an external browser tab. MasterHRMS Default Mail works without any add-on.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start md:self-center">
            <Link to="/settings/email-accounts">
              <Button type="button" variant="outline" size="sm" className="h-9 text-xs gap-1.5">
                <Settings className="size-3.5" />
                Account Settings
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* ─── SINGLE-PAGE 2-COLUMN WORKSPACE ─── */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: ORDERED 1–10 MAIL PROVIDERS */}
        <div className="xl:col-span-7 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div>
              <h3 className="text-sm font-bold text-foreground">Select Mail Provider</h3>
              <p className="text-[11px] text-muted-foreground">
                1–10 are external mailbox connections requiring a Mail add-on (Email Box unlocks all providers; Outlook / Zoho / iCloud add-ons unlock their own). MasterHRMS Default Mail is always included.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {ORDERED_MAIL_PROVIDER_KEYS.map((key) => {
              const cfg = EMAIL_PROVIDER_PRESETS[key];
              const isSelected = selectedPreset === key;
              const isFree = cfg.tier === "free";
              const isComingSoonItem = key === "icloud" ? !icloudPublished : Boolean(cfg.comingSoon);
              const entitled = !isComingSoonItem && isProviderEntitled(key);
              const locked = !isFree && !isComingSoonItem && !entitled;
              const isWide = isWideMailLogo(key);

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectPreset(key)}
                  className={cn(
                    "text-left rounded-2xl border p-3.5 transition-all flex flex-col justify-between gap-2.5 cursor-pointer relative group",
                    isSelected
                      ? "bg-card border-primary ring-2 ring-primary/20 shadow-sm"
                      : isComingSoonItem
                      ? "bg-muted/20 border-violet-500/30 hover:border-violet-500/50"
                      : locked
                      ? "bg-muted/20 border-border/70 hover:border-amber-500/40"
                      : "bg-card border-border/80 hover:border-primary/40 shadow-2xs"
                  )}
                >
                  {/* Row 1: Order # and Free / Pro / Pre-Booking Badge */}
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span
                      className={cn(
                        "size-6 rounded-md text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums",
                        isSelected
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {cfg.orderNumber}
                    </span>

                    {isComingSoonItem ? (
                      <Badge className="bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/25 text-[10px] font-semibold gap-1 shrink-0">
                        <Clock className="size-2.5" /> Coming Soon
                      </Badge>
                    ) : isFree ? (
                      <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25 text-[10px] font-semibold shrink-0">
                        Free
                      </Badge>
                    ) : entitlementLoading ? (
                      <Badge variant="outline" className="text-[10px] shrink-0">
                        Checking...
                      </Badge>
                    ) : entitled ? (
                      <Badge className="bg-primary/15 text-primary border border-primary/25 text-[10px] font-semibold gap-1 shrink-0">
                        <CheckCircle2 className="size-3" /> Active
                      </Badge>
                    ) : (
                      <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/25 text-[10px] font-semibold gap-1 shrink-0">
                        <Lock className="size-2.5" /> Pro Add-on
                      </Badge>
                    )}
                  </div>

                  {/* Row 2: Full-Width Logo Slot for Horizontal Logos, Crisp Tile for Protocol Icons */}
                  <div
                    className={cn(
                      "w-full h-11 rounded-xl border border-border/70 flex items-center overflow-hidden shadow-2xs",
                      isWide
                        ? "bg-white dark:bg-slate-100 px-3 py-1.5 justify-center"
                        : "bg-background dark:bg-slate-900/70 px-2.5 gap-2.5 justify-start"
                    )}
                  >
                    {isWide ? (
                      <MailProviderIcon provider={key} fillContainer />
                    ) : (
                      <>
                        <div className="size-7 shrink-0 flex items-center justify-center">
                          <MailProviderIcon provider={key} fillContainer />
                        </div>
                        <span className="text-sm font-bold text-foreground truncate">{cfg.title}</span>
                      </>
                    )}
                  </div>

                  {/* Row 3: Provider Name + Subtitle */}
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-bold text-foreground truncate">{cfg.title}</p>
                    <p className="text-[11px] text-muted-foreground leading-snug line-clamp-2 min-h-[28px]">
                      {cfg.subtitle}
                    </p>
                  </div>

                  {/* Row 4: Footer Indicator */}
                  <div className="pt-1.5 border-t border-border/60 flex items-center justify-between text-[11px] font-semibold">
                    {isComingSoonItem ? (
                      <span className="text-violet-700 dark:text-violet-300 flex items-center gap-1">
                        <Clock className="size-3" />
                        Pre-Booking Open
                      </span>
                    ) : locked ? (
                      <span className="text-amber-700 dark:text-amber-400 flex items-center gap-1">
                        <Lock className="size-3" />
                        {canPurchaseAddons ? "Purchase Required" : "Contact Admin"}
                      </span>
                    ) : (
                      <span className={cn(isSelected ? "text-primary" : "text-foreground")}>
                        {isSelected ? "Selected" : "Click to Connect"}
                      </span>
                    )}
                    <ExternalLink className="size-3 text-muted-foreground opacity-70 group-hover:opacity-100" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN: SCREENSHOT 2 PRESENTATION ([ORG LOGO] + [MAIL PROVIDER]) & 1-CLICK CONNECT */}
        <div className="xl:col-span-5 xl:sticky xl:top-4 min-w-0">
          <Card className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
            <CardContent className="p-5 space-y-4">
              {/* Top Tier Status Pill */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-semibold text-muted-foreground">
                  #{presetMeta.orderNumber} • {presetMeta.badge}
                </span>
                {isComingSoon ? (
                  <Badge className="bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/25 text-[10px] gap-1">
                    <Clock className="size-2.5" /> Pre-Booking • Coming Soon
                  </Badge>
                ) : presetMeta.tier === "free" ? (
                  <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25 text-[10px]">
                    Free
                  </Badge>
                ) : isSelectedEntitled ? (
                  <Badge className="bg-primary/15 text-primary border border-primary/25 text-[10px]">
                    Pro Add-on Active
                  </Badge>
                ) : (
                  <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/25 text-[10px] gap-1">
                    <Crown className="size-2.5" /> Pro Add-on
                  </Badge>
                )}
              </div>

              {/* Screenshot 2 Paired Organization + Addon Showcase Header */}
              <AddonConnectModalShowcase
                compact
                addonName={presetMeta.title}
                description={presetMeta.subtitle}
                addonLogo={<MailProviderIcon provider={selectedPreset} fillContainer />}
                addonLogoWide={isWideMailLogo(selectedPreset)}
                permissions={!isProLocked ? presetMeta.permissionsRequested : []}
                dataCollected={!isProLocked ? presetMeta.dataCollected : []}
              />

              {connectError && (
                <div
                  role="alert"
                  className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive flex items-start gap-2.5"
                >
                  <AlertCircle className="size-4 shrink-0 mt-0.5" />
                  <span className="leading-snug font-medium">{connectError}</span>
                </div>
              )}

              {/* ── CASE 0: PRE-BOOKING / COMING SOON (iCloud) ── */}
              {isComingSoon ? (
                <div className="space-y-4 py-1">
                  <div className="rounded-xl border border-violet-500/30 bg-violet-500/10 p-4 space-y-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="size-9 rounded-lg bg-violet-500/20 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
                        <Clock className="size-4" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-foreground">
                          {presetMeta.title} Mail — Pre-Booking (Coming Soon)
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Scheduled for an upcoming MasterHRMS Mail release.
                        </p>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed pt-1">
                      Direct @icloud.com and @me.com synchronization is currently in <strong>Pre-Booking (Coming Soon)</strong>. Reserve early access below so your workspace is notified when it launches.
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCancelFlow}
                      className="h-9 px-4 text-xs"
                    >
                      Close
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={preBookedIcloud ? "outline" : "primary"}
                      onClick={handlePreBookIcloud}
                      className="h-9 px-5 text-xs font-semibold gap-2"
                    >
                      {preBookedIcloud ? (
                        <>
                          <CheckCircle2 className="size-3.5 text-emerald-600" />
                          <span>Pre-Booked (Notified at Launch)</span>
                        </>
                      ) : (
                        <>
                          <BellRing className="size-3.5" />
                          <span>Pre-Book iCloud Mail</span>
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              ) : isProLocked ? (
                <div className="space-y-4 py-1">
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="size-9 rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <Lock className="size-4" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-foreground">
                          {canPurchaseAddons
                            ? `${presetMeta.title} Pro Add-on Required`
                            : "This is a Pro Add-on — Contact Your Admin"}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {canPurchaseAddons
                            ? "Activate this paid add-on in Tenant Add-ons before connecting accounts."
                            : "Your organization has not activated this Pro Add-on yet."}
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-muted-foreground leading-relaxed pt-1">
                      {canPurchaseAddons
                        ? `Purchase and activate "${presetMeta.title}" from your Tenant Add-ons catalog to unlock 1-click connection for your organization.`
                        : `Only your Workspace Administrator can purchase or enable ${presetMeta.title}. External mailbox connections require a Mail add-on; MasterHRMS Default Mail is included with every workspace.`}
                    </p>
                  </div>

                  {canPurchaseAddons ? (
                    <Link
                      to={`/tenant/addon?addon=${encodeURIComponent(presetMeta.addonSlug || "")}`}
                      className="block"
                    >
                      <Button type="button" className="w-full h-10 text-xs font-semibold gap-2">
                        <Crown className="size-4" />
                        <span>Purchase {presetMeta.title} in Tenant Add-ons</span>
                      </Button>
                    </Link>
                  ) : (
                    <div className="rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-muted-foreground">
                      <AlertCircle className="size-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>Please contact your Workspace Admin to request {presetMeta.title} access.</span>
                    </div>
                  )}
                </div>
              ) : (
                /* ── CASE B: FREE PROVIDER OR PURCHASED/UNLOCKED PRO ADD-ON ── */
                <div className="space-y-4">

                  {/* ── PURE 1-CLICK EXTERNAL TAB BROWSER OAUTH (Gmail, Outlook, Zoho Mail, Yahoo) ── */}
                  {isPureOAuthProvider && (
                    <div className="space-y-2.5">
                      {selectedPreset === "zoho" && (
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                            Zoho Data Center Region
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            {(Object.keys(ZOHO_MAIL_REGIONS) as ZohoRegionKey[]).map((regionKey) => {
                              const spec = ZOHO_MAIL_REGIONS[regionKey];
                              const active = zohoRegion === regionKey;
                              return (
                                <button
                                  key={regionKey}
                                  type="button"
                                  onClick={() => setZohoRegion(regionKey)}
                                  className={cn(
                                    "rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-all cursor-pointer",
                                    active
                                      ? "border-primary bg-primary/10 text-primary"
                                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                                  )}
                                >
                                  {spec.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                      {isOAuthReady ? (
                        <>
                          <div className="flex items-center justify-end gap-2 pt-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={handleCancelFlow}
                              className="h-9 px-4 text-xs"
                            >
                              Cancel
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={isOAuthRedirecting}
                              onClick={() => handleOAuthConnect()}
                              className="h-9 px-5 text-xs font-semibold gap-2"
                            >
                              {isOAuthRedirecting ? (
                                <>
                                  <Loader2 className="size-3.5 animate-spin" />
                                  <span>
                                    {isWaitingExternalTab
                                      ? "Waiting for verification..."
                                      : "Connecting..."}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span>Connect now</span>
                                  <ExternalLink className="size-3.5 opacity-85" />
                                </>
                              )}
                            </Button>
                          </div>

                          {isWaitingExternalTab && (
                            <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-[11px] text-muted-foreground">
                              <span>Sign in &amp; approve inside the external tab — you will return here automatically.</span>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    try {
                                      authTabRef.current?.focus();
                                    } catch {}
                                  }}
                                  className="font-semibold text-primary hover:underline cursor-pointer"
                                >
                                  Focus Tab
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    try {
                                      if (authTabRef.current && !authTabRef.current.closed) {
                                        authTabRef.current.close();
                                      }
                                    } catch {}
                                    authTabRef.current = null;
                                    setIsWaitingExternalTab(false);
                                    setIsOAuthRedirecting(false);
                                  }}
                                  className="font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3.5 text-xs text-muted-foreground space-y-1.5">
                          <p className="font-semibold text-foreground flex items-center gap-1.5">
                            <AlertCircle className="size-4 text-amber-600 dark:text-amber-400" />
                            <span>
                              {isSecretUnreadable
                                ? `${presetMeta.title} Secret Needs Re-Encryption on This Server`
                                : `${presetMeta.title} Direct OAuth Not Enabled Yet`}
                            </span>
                          </p>
                          <p className="text-[11px] leading-relaxed">
                            {isSecretUnreadable ? (
                              isSuperAdmin ? (
                                <>
                                  {presetMeta.title} is enabled in the database, but its Client Secret cannot be decrypted with this server&apos;s <code className="font-mono">SETTINGS_ENCRYPTION_KEY</code>. Re-save the Client Secret in{" "}
                                  <Link to="/super/integrations" className="text-primary font-semibold underline">
                                    /super/integrations
                                  </Link>{" "}
                                  or set the matching key in <code className="font-mono">server/.env</code>.
                                </>
                              ) : (
                                <>
                                  {presetMeta.title} OAuth is configured, but its secret cannot be decrypted in this environment. Ask your Platform Super Admin to re-save it in <code className="font-mono">/super/integrations</code>.
                                </>
                              )
                            ) : isSuperAdmin ? (
                              <>
                                Configure Client ID &amp; Secret for {presetMeta.title} in{" "}
                                <Link to="/super/integrations" className="text-primary font-semibold underline">
                                  /super/integrations
                                </Link>{" "}
                                to enable 1-click browser connection.
                              </>
                            ) : (
                              <>
                                Please ask your Platform Super Admin to enable {presetMeta.title} OAuth credentials so you can connect directly with 1 click.
                              </>
                            )}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ── CREDENTIAL-BASED PROVIDER PRESETS (GoDaddy, Hostinger, Titan, Yahoo, Published iCloud) ── */}
                  {(selectedPreset === "godaddy" ||
                    selectedPreset === "hostinger" ||
                    selectedPreset === "titan" ||
                    selectedPreset === "yahoo" ||
                    (selectedPreset === "icloud" && icloudPublished && isSelectedEntitled)) && (
                    <form onSubmit={handleConnect} className="space-y-3 text-xs pt-1 border-t border-border/60">
                      {portalLink && (
                        <div className="rounded-xl border border-border/80 bg-muted/25 p-3 space-y-1.5">
                          <p className="text-[11px] text-muted-foreground leading-relaxed">
                            {presetMeta.passwordHint}
                          </p>
                          <a
                            href={portalLink.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-primary hover:underline"
                          >
                            <span>{portalLink.label}</span>
                            <ExternalLink className="size-3" />
                          </a>
                        </div>
                      )}

                      {/* Protocol Switcher: IMAP vs POP3 */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <Label className="text-[11px] font-semibold">Connection Protocol</Label>
                          <button
                            type="button"
                            onClick={() => setShowPresetServerSettings((v) => !v)}
                            className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                          >
                            {showPresetServerSettings ? "Hide server settings" : "Edit server / port"}
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-muted/60 border border-border/70">
                          <button
                            type="button"
                            onClick={() => handleProtocolSwitch("IMAP")}
                            className={cn(
                              "h-8 rounded-md text-xs font-semibold transition-all cursor-pointer",
                              incomingProtocol === "IMAP"
                                ? "bg-background text-primary shadow-2xs border border-primary/30"
                                : "text-muted-foreground hover:text-foreground"
                            )}
                          >
                            IMAP (Port {EMAIL_PROVIDER_PRESETS[selectedPreset].incomingPort})
                          </button>
                          <button
                            type="button"
                            onClick={() => handleProtocolSwitch("POP3")}
                            className={cn(
                              "h-8 rounded-md text-xs font-semibold transition-all cursor-pointer",
                              incomingProtocol === "POP3"
                                ? "bg-background text-primary shadow-2xs border border-primary/30"
                                : "text-muted-foreground hover:text-foreground"
                            )}
                          >
                            POP3 (Port {EMAIL_PROVIDER_PRESETS[selectedPreset].popPort || 995})
                          </button>
                        </div>
                        <p className="text-[11px] font-mono text-muted-foreground">
                          {incomingProtocol}: {incomingHost}:{incomingPort} ({incomingSecurity}) &bull; SMTP: {smtpHost}:{smtpPort} ({smtpSecurity})
                        </p>
                      </div>

                      {showPresetServerSettings && (
                        <div className="rounded-xl border border-border/70 bg-muted/20 p-3 space-y-2.5">
                          <div className="grid grid-cols-12 gap-2">
                            <div className="col-span-6 space-y-1">
                              <Label className="text-[11px] font-semibold">{incomingProtocol} Server</Label>
                              <Input
                                value={incomingHost}
                                onChange={(e) => setIncomingHost(e.target.value)}
                                className="h-8 text-xs font-sans"
                              />
                            </div>
                            <div className="col-span-2 space-y-1">
                              <Label className="text-[11px] font-semibold">Port</Label>
                              <Input
                                type="number"
                                value={incomingPort}
                                onChange={(e) => setIncomingPort(Number(e.target.value))}
                                className="h-8 text-xs font-sans px-2"
                              />
                            </div>
                            <div className="col-span-4 space-y-1">
                              <Label className="text-[11px] font-semibold">Type</Label>
                              <Select
                                value={incomingSecurity}
                                onValueChange={(nextSec) => {
                                  setIncomingSecurity(nextSec);
                                  const isPop = incomingProtocol === "POP3";
                                  if (nextSec === "SSL/TLS") setIncomingPort(isPop ? 995 : 993);
                                  else if (nextSec === "STARTTLS" || nextSec === "None") setIncomingPort(isPop ? 110 : 143);
                                }}
                              >
                                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="SSL/TLS">SSL/TLS</SelectItem>
                                  <SelectItem value="STARTTLS">STARTTLS</SelectItem>
                                  <SelectItem value="None">None</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                          <div className="grid grid-cols-12 gap-2">
                            <div className="col-span-6 space-y-1">
                              <Label className="text-[11px] font-semibold">SMTP Server</Label>
                              <Input
                                value={smtpHost}
                                onChange={(e) => setSmtpHost(e.target.value)}
                                className="h-8 text-xs font-sans"
                              />
                            </div>
                            <div className="col-span-2 space-y-1">
                              <Label className="text-[11px] font-semibold">Port</Label>
                              <Input
                                type="number"
                                value={smtpPort}
                                onChange={(e) => setSmtpPort(Number(e.target.value))}
                                className="h-8 text-xs font-sans px-2"
                              />
                            </div>
                            <div className="col-span-4 space-y-1">
                              <Label className="text-[11px] font-semibold">Type</Label>
                              <Select
                                value={smtpSecurity}
                                onValueChange={(nextSec) => {
                                  setSmtpSecurity(nextSec);
                                  if (nextSec === "SSL/TLS") setSmtpPort(465);
                                  else if (nextSec === "STARTTLS") setSmtpPort(587);
                                  else setSmtpPort(25);
                                }}
                              >
                                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="SSL/TLS">SSL/TLS</SelectItem>
                                  <SelectItem value="STARTTLS">STARTTLS</SelectItem>
                                  <SelectItem value="None">None</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold">
                          Email Address <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          type="email"
                          placeholder={selectedPreset === "yahoo" ? "you@yahoo.com" : "you@yourdomain.com"}
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="h-9 text-xs font-sans"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <Label className="text-[11px] font-semibold">
                            {presetMeta.passwordLabel} <span className="text-destructive">*</span>
                          </Label>
                          <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                            <Info className="size-3" /> AES-256-GCM Encrypted
                          </span>
                        </div>
                        <div className="relative">
                          <Input
                            type={showPass ? "text" : "password"}
                            placeholder={`Enter your ${presetMeta.passwordLabel.toLowerCase()}`}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="h-9 text-xs font-sans pr-9"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPass(!showPass)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            {showPass ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleCancelFlow}
                          className="h-9 px-4 text-xs"
                        >
                          Cancel
                        </Button>
                        <Button type="submit" size="sm" disabled={isConnecting} className="h-9 px-5 text-xs font-semibold gap-2">
                          {isConnecting && <Loader2 className="size-3.5 animate-spin" />}
                          <span>{isConnecting ? "Connecting..." : `Connect via ${incomingProtocol}`}</span>
                        </Button>
                      </div>
                    </form>
                  )}

                  {/* ── FREE #1 IMAP & #2 POP CUSTOM SERVER FORM ── */}
                  {presetMeta.isManual && (
                    <form onSubmit={handleConnect} className="space-y-3 text-xs pt-1 border-t border-border/60">
                      {manualListedConflict && (
                        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs space-y-2">
                          <div className="flex items-start gap-2 text-amber-800 dark:text-amber-300">
                            <AlertCircle className="size-4 shrink-0 mt-0.5" />
                            <p className="leading-snug">
                              <strong className="font-semibold">{manualListedConflict.title}</strong> has its own dedicated integration (#{manualListedConflict.orderNumber}) and cannot be added under generic {incomingProtocol}.
                            </p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleSelectPreset(manualListedConflict.key)}
                            className="h-7 text-[11px] font-semibold"
                          >
                            Switch to #{manualListedConflict.orderNumber} {manualListedConflict.title}
                          </Button>
                        </div>
                      )}
                      <div className="grid grid-cols-12 gap-2">
                        <div className="col-span-6 space-y-1">
                          <Label className="text-[11px] font-semibold">
                            {incomingProtocol} Server <span className="text-destructive">*</span>
                          </Label>
                          <Input
                            placeholder={
                              incomingProtocol === "POP3" ? "pop.yourdomain.com" : "imap.yourdomain.com"
                            }
                            value={incomingHost}
                            onChange={(e) => setIncomingHost(e.target.value)}
                            className="h-9 text-xs font-sans"
                          />
                        </div>
                        <div className="col-span-2 space-y-1">
                          <Label className="text-[11px] font-semibold">Port *</Label>
                          <Input
                            type="number"
                            value={incomingPort}
                            onChange={(e) => setIncomingPort(Number(e.target.value))}
                            className="h-9 text-xs font-sans px-2"
                          />
                        </div>
                        <div className="col-span-4 space-y-1">
                          <Label className="text-[11px] font-semibold">Type *</Label>
                          <Select
                            value={incomingSecurity}
                            onValueChange={(nextSec) => {
                              setIncomingSecurity(nextSec);
                              const isPop = incomingProtocol === "POP3";
                              if (nextSec === "SSL/TLS") setIncomingPort(isPop ? 995 : 993);
                              else if (nextSec === "STARTTLS" || nextSec === "None") setIncomingPort(isPop ? 110 : 143);
                            }}
                          >
                            <SelectTrigger className="h-9 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="SSL/TLS">SSL/TLS</SelectItem>
                              <SelectItem value="STARTTLS">STARTTLS</SelectItem>
                              <SelectItem value="None">None</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="grid grid-cols-12 gap-2">
                        <div className="col-span-6 space-y-1">
                          <Label className="text-[11px] font-semibold">
                            SMTP Server <span className="text-destructive">*</span>
                          </Label>
                          <Input
                            placeholder="smtp.yourdomain.com"
                            value={smtpHost}
                            onChange={(e) => setSmtpHost(e.target.value)}
                            className="h-9 text-xs font-sans"
                          />
                        </div>
                        <div className="col-span-2 space-y-1">
                          <Label className="text-[11px] font-semibold">Port *</Label>
                          <Input
                            type="number"
                            value={smtpPort}
                            onChange={(e) => setSmtpPort(Number(e.target.value))}
                            className="h-9 text-xs font-sans px-2"
                          />
                        </div>
                        <div className="col-span-4 space-y-1">
                          <Label className="text-[11px] font-semibold">Type *</Label>
                          <Select
                            value={smtpSecurity}
                            onValueChange={(nextSec) => {
                              setSmtpSecurity(nextSec);
                              if (nextSec === "SSL/TLS") setSmtpPort(465);
                              else if (nextSec === "STARTTLS") setSmtpPort(587);
                              else setSmtpPort(25);
                            }}
                          >
                            <SelectTrigger className="h-9 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="SSL/TLS">SSL/TLS</SelectItem>
                              <SelectItem value="STARTTLS">STARTTLS</SelectItem>
                              <SelectItem value="None">None</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold">
                          Email Address <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          type="email"
                          placeholder="you@yourdomain.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="h-9 text-xs"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold">
                          {presetMeta.passwordLabel} <span className="text-destructive">*</span>
                        </Label>
                        <div className="relative">
                          <Input
                            type={showPass ? "text" : "password"}
                            placeholder="Enter your mailbox password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="h-9 text-xs font-sans pr-9"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPass(!showPass)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            {showPass ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleCancelFlow}
                          className="h-9 px-4 text-xs"
                        >
                          Cancel
                        </Button>
                        <Button type="submit" size="sm" disabled={isConnecting} className="h-9 px-5 text-xs font-semibold gap-2">
                          {isConnecting && <Loader2 className="size-3.5 animate-spin" />}
                          <span>{isConnecting ? "Connecting..." : "Connect now"}</span>
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
