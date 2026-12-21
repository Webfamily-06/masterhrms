"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { getCanonicalPublicOrigin } from "@/lib/platform-domain";
import { usePermissions } from "@/lib/permissions";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { toast } from "sonner";
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  Send,
  Unplug,
  ExternalLink,
  Copy,
  Check,
  ShieldCheck,
  KeyRound,
  PlugZap,
} from "lucide-react";

declare global {
  interface Window {
    FB?: {
      init: (params: Record<string, any>) => void;
      login: (
        callback: (response: { authResponse?: { code?: string; accessToken?: string }; status?: string }) => void,
        options?: Record<string, any>
      ) => void;
    };
    fbAsyncInit?: () => void;
  }
}

export type WhatsAppOnboardingScope = "PLATFORM" | "TENANT";

interface EmbeddedSignupConfigResponse {
  success: boolean;
  scope: WhatsAppOnboardingScope;
  platform: {
    embeddedSignupEnabled: boolean;
    ready: boolean;
    missingFields: string[];
    appId: string;
    configId: string;
    hasAppSecret: boolean;
    graphVersion: string;
    publicOrigin?: string;
    webhookPath: string;
    oauthCallbackPath: string;
    webhookUrl?: string;
    oauthCallbackUrl?: string;
    verifyToken: string;
    defaultTemplate: string;
    templateLanguage: string;
  };
  connection: {
    scope: WhatsAppOnboardingScope;
    connected: boolean;
    status: "connected" | "not_connected";
    mode: "embedded_signup" | "manual_token" | "sandbox";
    phoneNumberId: string;
    wabaId: string;
    displayPhone: string;
    verifiedName: string;
    qualityRating: string;
    codeVerificationStatus: string;
    subscribedAppsOk: boolean;
    registeredOk: boolean;
    hasAccessToken: boolean;
    connectedAt: string | null;
    connectedBy: string | null;
    lastSyncedAt: string | null;
    templates: Array<{
      name: string;
      status: string;
      category: string;
      language: string;
    }>;
  };
}

interface OnboardingStepResult {
  key: string;
  label: string;
  ok: boolean;
  detail: string;
}

export interface WhatsAppEmbeddedSignupPluginProps {
  /** PLATFORM = Super Admin gateway; TENANT = Organization workspace */
  scope?: WhatsAppOnboardingScope;
  /** Default active mode tab ("embedded" | "manual") */
  defaultMode?: "embedded" | "manual";
  /** Hide the outer card frame when embedded directly inside a modal */
  frameless?: boolean;
  /** Hide the 2-button Manual/Embedded switcher when the parent modal provides its own tabs */
  hideModeSwitch?: boolean;
  /** Callback when Super Admin clicks to open the dedicated Meta Embedded Signup config card */
  onOpenEmbeddedConfig?: () => void;
  /** Callback fired after successful Embedded Signup, manual connect, sync, or disconnect */
  onConnectionChange?: () => void;
  /** Callback fired when live Embedded Signup config & connection state loads */
  onStatusLoaded?: (info: {
    platformReady: boolean;
    connected: boolean;
    mode: "embedded_signup" | "manual_token" | "sandbox";
  }) => void;
  /** Compact spacing for embedding inside multi-section pages */
  compact?: boolean;
}

function getProductionOrigin(serverOrigin?: string): string {
  const fromServer = String(serverOrigin || "").trim().replace(/\/+$/, "");
  if (fromServer.startsWith("https://") && !fromServer.includes("localhost") && !fromServer.includes("127.0.0.1")) {
    return fromServer;
  }
  return getCanonicalPublicOrigin();
}

export function WhatsAppEmbeddedSignupPlugin({
  scope = "TENANT",
  defaultMode = "embedded",
  frameless = false,
  hideModeSwitch = false,
  onOpenEmbeddedConfig,
  onConnectionChange,
  onStatusLoaded,
  compact = false,
}: WhatsAppEmbeddedSignupPluginProps) {
  const { isSuperAdmin } = usePermissions();

  const [integrationMode, setIntegrationMode] = useState<"embedded" | "manual">(defaultMode);
  const [showEmbeddedSetup, setShowEmbeddedSetup] = useState(false);
  const [showManualForm, setShowManualForm] = useState(false);
  const [sdkLoaded, setSdkLoaded] = useState(false);
  const [sdkError, setSdkError] = useState<string | null>(null);
  const [isLaunching, setIsLaunching] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);

  const [registrationPin, setRegistrationPin] = useState("");
  const [testPhone, setTestPhone] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState("hello_world");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Manual Integration fields
  const [manualPhoneId, setManualPhoneId] = useState("");
  const [manualWabaId, setManualWabaId] = useState("");
  const [manualToken, setManualToken] = useState("");
  const [isManualConnecting, setIsManualConnecting] = useState(false);

  // Onboarding trace & status banner
  const [lastSteps, setLastSteps] = useState<OnboardingStepResult[]>([]);
  const [statusBanner, setStatusBanner] = useState<{ type: "idle" | "success" | "error" | "info"; text: string }>({
    type: "idle",
    text: "",
  });

  // Refs to correlate Meta's WA_EMBEDDED_SIGNUP / OAuth popup postMessages
  const sessionInfoRef = useRef<{ wabaId?: string; phoneNumberId?: string }>({});
  const oauthStateRef = useRef<string>("");
  const popupRef = useRef<Window | null>(null);

  const queryKey = ["whatsapp-embedded-signup-config", scope];

  const { data, isLoading, error, refetch } = useQuery<EmbeddedSignupConfigResponse>({
    queryKey,
    queryFn: async () => {
      const res: any = await api.get(`/whatsapp/embedded-signup/config?scope=${scope}`);
      return res?.data || res;
    },
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const platform = data?.platform;
  const connection = data?.connection;

  useEffect(() => {
    if (!platform || !connection || !onStatusLoaded) return;
    onStatusLoaded({
      platformReady: Boolean(platform.ready),
      connected: Boolean(connection.connected),
      mode: connection.mode,
    });
  }, [platform?.ready, connection?.connected, connection?.mode, onStatusLoaded]);

  useEffect(() => {
    if (platform?.defaultTemplate) {
      setSelectedTemplate(platform.defaultTemplate);
    }
  }, [platform?.defaultTemplate]);

  useEffect(() => {
    if (connection?.phoneNumberId && !manualPhoneId) {
      setManualPhoneId(connection.phoneNumberId);
    }
    if (connection?.wabaId && !manualWabaId) {
      setManualWabaId(connection.wabaId);
    }
  }, [connection?.phoneNumberId, connection?.wabaId, manualPhoneId, manualWabaId]);

  const isHttpsSecure = typeof window !== "undefined" && window.location.protocol === "https:";
  const productionOrigin = getProductionOrigin(platform?.publicOrigin);
  const fullWebhookUrl =
    platform?.webhookUrl || `${productionOrigin}${platform?.webhookPath || "/api/public/whatsapp-ess/webhook"}`;
  const fullOAuthCallbackUrl =
    platform?.oauthCallbackUrl ||
    `${productionOrigin}${platform?.oauthCallbackPath || "/api/public/whatsapp-ess/embedded-signup-callback"}`;

  const completeSignupOnServer = useCallback(
    async (payloadArgs: { code: string; redirectUri?: string; flowMode: "js_sdk" | "oauth_dialog" }) => {
      setIsCompleting(true);
      try {
        if (payloadArgs.flowMode === "js_sdk" && !sessionInfoRef.current.wabaId && !sessionInfoRef.current.phoneNumberId) {
          await new Promise((r) => setTimeout(r, 450));
        }

        const res: any = await api.post("/whatsapp/embedded-signup/complete", {
          scope,
          code: payloadArgs.code,
          wabaId: sessionInfoRef.current.wabaId,
          phoneNumberId: sessionInfoRef.current.phoneNumberId,
          pin: registrationPin.replace(/\D/g, "").slice(0, 6) || undefined,
          redirectUri: payloadArgs.redirectUri,
          flowMode: payloadArgs.flowMode,
        });

        const payload = res?.data || res || {};
        if (Array.isArray(payload.steps)) {
          setLastSteps(payload.steps);
        }

        const successMsg = payload.message || "WhatsApp Business Account connected successfully.";
        setStatusBanner({ type: "success", text: successMsg });
        setShowEmbeddedSetup(false);
        toast.success(successMsg);
        await refetch();
        onConnectionChange?.();
      } catch (err: any) {
        const msg = err?.response?.data?.error || err?.message || "Failed to complete Embedded Signup.";
        setStatusBanner({ type: "error", text: msg });
        toast.error(msg);
      } finally {
        setIsCompleting(false);
        setIsLaunching(false);
      }
    },
    [onConnectionChange, refetch, registrationPin, scope]
  );

  // Listen for BOTH Meta JS SDK WA_EMBEDDED_SIGNUP messages AND our OAuth Dialog Popup callback message
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleMessage = (event: MessageEvent) => {
      // 1. Official Meta JS SDK postMessage (Production HTTPS)
      if (event.origin === "https://www.facebook.com" || event.origin === "https://web.facebook.com") {
        try {
          const parsed = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
          if (!parsed || parsed.type !== "WA_EMBEDDED_SIGNUP") return;

          if (parsed.event === "FINISH" || parsed.event === "FINISH_ONLY_WABA") {
            const d = parsed.data || {};
            sessionInfoRef.current = {
              wabaId: d.waba_id ? String(d.waba_id) : sessionInfoRef.current.wabaId,
              phoneNumberId: d.phone_number_id ? String(d.phone_number_id) : sessionInfoRef.current.phoneNumberId,
            };
            setStatusBanner({
              type: "info",
              text: `Meta selected WABA ${d.waba_id || ""}${d.phone_number_id ? ` · Phone ID ${d.phone_number_id}` : ""}. Completing secure token exchange...`,
            });
          } else if (parsed.event === "CANCEL") {
            const step = parsed.data?.current_step || "onboarding";
            setIsLaunching(false);
            setStatusBanner({
              type: "info",
              text: `Meta Embedded Signup closed at step "${step}". You can launch again anytime.`,
            });
          } else if (parsed.event === "ERROR") {
            setIsLaunching(false);
            const msg = parsed.data?.error_message || "Meta Embedded Signup reported an error.";
            setStatusBanner({ type: "error", text: msg });
            toast.error(msg);
          }
        } catch {
          // Ignore non-JSON frames
        }
        return;
      }

      // 2. OAuth Dialog Popup Callback (Localhost HTTP + HTTPS fallback)
      if (event.data && typeof event.data === "object" && event.data.type === "MASTERHRMS_WA_EMBEDDED_OAUTH") {
        let trustedCallbackOrigin = window.location.origin;
        try {
          trustedCallbackOrigin = new URL(fullOAuthCallbackUrl, window.location.origin).origin;
        } catch {}
        if (event.origin !== window.location.origin && event.origin !== trustedCallbackOrigin) {
          return;
        }

        const { code, state, error: oauthErr, errorDescription } = event.data as Record<string, string>;
        if (!oauthStateRef.current || !state || state !== oauthStateRef.current) {
          return;
        }
        if (oauthErr) {
          setIsLaunching(false);
          const msg = errorDescription || oauthErr || "Meta Embedded Signup authorization was cancelled.";
          setStatusBanner({ type: "error", text: msg });
          toast.error(msg);
          return;
        }
        if (code) {
          setStatusBanner({
            type: "info",
            text: "Meta authorization code received. Exchanging token, discovering WABA & subscribing webhooks...",
          });
          void completeSignupOnServer({
            code,
            redirectUri: fullOAuthCallbackUrl,
            flowMode: "oauth_dialog",
          });
        }
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [completeSignupOnServer, fullOAuthCallbackUrl]);

  // Dynamically load Facebook JS SDK on HTTPS origins when platform Embedded Signup is configured
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!platform?.ready || !platform?.appId || !isHttpsSecure) {
      setSdkLoaded(false);
      return;
    }

    const initFb = () => {
      try {
        window.FB?.init({
          appId: platform.appId,
          autoLogAppEvents: true,
          xfbml: true,
          version: platform.graphVersion || "v20.0",
        });
        setSdkLoaded(true);
        setSdkError(null);
      } catch (e: any) {
        setSdkError(e?.message || "Failed to initialize Meta Facebook SDK.");
      }
    };

    if (window.FB) {
      initFb();
      return;
    }

    window.fbAsyncInit = initFb;
    if (!document.getElementById("facebook-jssdk")) {
      const script = document.createElement("script");
      script.id = "facebook-jssdk";
      script.src = "https://connect.facebook.net/en_US/sdk.js";
      script.async = true;
      script.defer = true;
      script.crossOrigin = "anonymous";
      script.onerror = () => {
        setSdkError("Facebook JS SDK blocked; OAuth Dialog Popup will be used automatically.");
      };
      document.body.appendChild(script);
    }
  }, [isHttpsSecure, platform?.ready, platform?.appId, platform?.graphVersion]);

  /**
   * Launch Official Meta OAuth Dialog Popup (works on BOTH http://localhost:3000 AND production https://!)
   */
  const launchOAuthDialogPopup = () => {
    if (!platform?.appId || !platform?.configId) return;

    const randHex =
      typeof window !== "undefined" && window.crypto?.getRandomValues
        ? Array.from(window.crypto.getRandomValues(new Uint8Array(12)))
            .map((b) => b.toString(16).padStart(2, "0"))
            .join("")
        : `${Date.now()}`;
    const state = `wa_${scope.toLowerCase()}_${randHex}`;
    oauthStateRef.current = state;

    const params = new URLSearchParams({
      client_id: platform.appId,
      config_id: platform.configId,
      response_type: "code",
      override_default_response_type: "true",
      redirect_uri: fullOAuthCallbackUrl,
      state,
      extras: JSON.stringify({ setup: {}, featureType: "", sessionInfoVersion: "3" }),
    });

    const authUrl = `https://www.facebook.com/${platform.graphVersion || "v20.0"}/dialog/oauth?${params.toString()}`;
    const width = 620;
    const height = 740;
    const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
    const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));

    const popup = window.open(
      authUrl,
      "masterhrms_meta_embedded_signup",
      `width=${width},height=${height},left=${left},top=${top},scrollbars=yes,resizable=yes`
    );

    if (!popup) {
      setIsLaunching(false);
      const msg = "Browser blocked the Meta Embedded Signup popup. Please allow popups for this site and click again.";
      setStatusBanner({ type: "error", text: msg });
      toast.error(msg);
      return;
    }

    popupRef.current = popup;
    setStatusBanner({
      type: "info",
      text: "Meta Embedded Signup popup opened. Complete Facebook Business sign-in and phone verification to finish automatically.",
    });

    const closeWatcher = window.setInterval(() => {
      if (popup.closed) {
        window.clearInterval(closeWatcher);
        setIsLaunching((prev) => (prev ? false : prev));
      }
    }, 600);
  };

  /**
   * Primary Embedded Signup Launcher:
   * - On Production HTTPS with Meta JS SDK loaded -> uses official FB.login() popup
   * - On http://localhost (or if JS SDK is blocked/unavailable) -> seamlessly uses Meta OAuth Dialog Popup
   */
  const handleLaunchEmbeddedSignup = (forceOAuthPopup = false) => {
    if (!platform?.ready) {
      toast.error("Configure Meta App ID, Meta App Secret, and Embedded Signup Config ID inside Meta Embedded Signup first.");
      return;
    }

    sessionInfoRef.current = {};
    setLastSteps([]);
    setIsLaunching(true);

    if (!forceOAuthPopup && isHttpsSecure && window.FB && sdkLoaded) {
      setStatusBanner({
        type: "info",
        text: "Meta JS SDK Embedded Signup opened. Sign in with Facebook Business to select or create your WABA.",
      });
      window.FB.login(
        (response) => {
          const code = response?.authResponse?.code;
          if (code) {
            void completeSignupOnServer({ code, flowMode: "js_sdk" });
          } else {
            setIsLaunching(false);
            setStatusBanner({
              type: "info",
              text: "Meta sign-in popup closed without returning an authorization code.",
            });
          }
        },
        {
          config_id: platform.configId,
          response_type: "code",
          override_default_response_type: true,
          extras: {
            setup: {},
            featureType: "",
            sessionInfoVersion: "3",
          },
        }
      );
      return;
    }

    // Localhost HTTP or JS SDK unavailable -> use official Meta OAuth Dialog Popup
    launchOAuthDialogPopup();
  };

  const handleManualConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualPhoneId.trim() || !manualToken.trim()) {
      toast.error("Enter both Phone Number ID and Permanent Access Token.");
      return;
    }
    setIsManualConnecting(true);
    try {
      const res: any = await api.post("/whatsapp/embedded-signup/manual-connect", {
        scope,
        phoneNumberId: manualPhoneId.trim(),
        wabaId: manualWabaId.trim() || undefined,
        accessToken: manualToken.trim(),
      });
      const payload = res?.data || res || {};
      toast.success(payload.message || "WhatsApp Business Account connected.");
      setStatusBanner({ type: "success", text: payload.message || "WhatsApp Business Account connected." });
      setManualToken("");
      setShowManualForm(false);
      await refetch();
      onConnectionChange?.();
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.message || "Manual connection failed.";
      setStatusBanner({ type: "error", text: msg });
      toast.error(msg);
    } finally {
      setIsManualConnecting(false);
    }
  };

  const handleSync = async () => {
    setIsSyncing(true);
    try {
      const res: any = await api.post("/whatsapp/embedded-signup/sync", { scope, resubscribe: true });
      const payload = res?.data || res || {};
      toast.success(payload.message || "WhatsApp account and templates synced.");
      setStatusBanner({ type: "success", text: payload.message || "Account synced." });
      await refetch();
      onConnectionChange?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Sync failed.");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSendTest = async () => {
    const cleaned = testPhone.replace(/[^\d]/g, "");
    if (cleaned.length < 10) {
      toast.error("Enter a valid WhatsApp phone number with country code (e.g. 919876543210).");
      return;
    }
    setIsSendingTest(true);
    try {
      const res: any = await api.post("/whatsapp/embedded-signup/test", {
        scope,
        testPhone: cleaned,
        templateName: selectedTemplate || platform?.defaultTemplate || "hello_world",
        languageCode: platform?.templateLanguage || "en_US",
      });
      const payload = res?.data || res || {};
      toast.success(payload.message || "Test WhatsApp template sent.");
      setStatusBanner({ type: "success", text: payload.message || "Test message sent." });
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.message || "Test message failed.";
      setStatusBanner({ type: "error", text: msg });
      toast.error(msg);
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleDisconnect = async () => {
    setIsDisconnecting(true);
    try {
      const res: any = await api.post("/whatsapp/embedded-signup/disconnect", { scope });
      const payload = res?.data || res || {};
      toast.success(payload.message || "WhatsApp Business Account disconnected.");
      setStatusBanner({ type: "info", text: payload.message || "Disconnected." });
      setLastSteps([]);
      setShowEmbeddedSetup(false);
      setShowManualForm(false);
      await refetch();
      onConnectionChange?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Disconnect failed.");
    } finally {
      setIsDisconnecting(false);
    }
  };

  const copyValue = (key: string, value: string, label: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    toast.success(`${label} copied`);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const onboardingStage = connection?.connected ? 4 : isCompleting ? 3 : isLaunching ? 2 : platform?.ready ? 1 : 0;

  const innerContent = (
    <div className={compact ? "space-y-4" : "space-y-5"}>
      {isLoading ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground py-6 justify-center">
          <Loader2 className="size-4 animate-spin text-primary" />
          Loading WhatsApp integration status...
        </div>
      ) : error ? (
        <Alert variant="ghost-danger">
          <div className="flex items-center justify-between gap-3 w-full text-xs">
            <span>{(error as any)?.message || "Could not load WhatsApp Embedded Signup status."}</span>
            <Button size="xs" variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        </Alert>
      ) : (
        <>
          {/* DEDICATED 2-BUTTON MODE SELECTOR: Embedded Signup (1st) vs Manual Integration (2nd) */}
          {!hideModeSwitch && (
            <div
              data-testid="whatsapp-mode-switcher"
              className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-1.5 rounded-xl border border-border/80 bg-muted/30"
            >
              <button
                type="button"
                data-testid="whatsapp-mode-embedded"
                onClick={() => setIntegrationMode("embedded")}
                className={`flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-left transition-all border ${
                  integrationMode === "embedded"
                    ? "bg-background border-emerald-500/40 shadow-xs text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:bg-background/50"
                }`}
              >
                <div
                  className={`size-9 rounded-lg flex items-center justify-center shrink-0 ${
                    integrationMode === "embedded"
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
                      variant={
                        connection?.connected && connection.mode === "embedded_signup"
                          ? "success"
                          : platform?.ready
                            ? "success"
                            : "warning"
                      }
                      className="text-[9px] px-1.5 py-0"
                    >
                      {connection?.connected && connection.mode === "embedded_signup"
                        ? "Connected"
                        : platform?.ready
                          ? "Ready"
                          : "Setup"}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                    One-click Meta popup using configured Tech Provider App
                  </p>
                </div>
              </button>

              <button
                type="button"
                data-testid="whatsapp-mode-manual"
                onClick={() => setIntegrationMode("manual")}
                className={`flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-left transition-all border ${
                  integrationMode === "manual"
                    ? "bg-background border-primary/40 shadow-xs text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:bg-background/50"
                }`}
              >
                <div
                  className={`size-9 rounded-lg flex items-center justify-center shrink-0 ${
                    integrationMode === "manual" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                  }`}
                >
                  <KeyRound className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-bold leading-tight">Manual Integration</p>
                    {connection?.connected && connection.mode === "manual_token" && (
                      <Badge variant="success" className="text-[9px] px-1.5 py-0">
                        Connected
                      </Badge>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                    Enter Phone Number ID, WABA ID &amp; System Token
                  </p>
                </div>
              </button>
            </div>
          )}

          {/* Live Status Banner */}
          {statusBanner.type !== "idle" && (
            <div
              className={`rounded-lg border px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                statusBanner.type === "success"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : statusBanner.type === "error"
                    ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                    : "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
              }`}
            >
              {statusBanner.type === "success" ? (
                <CheckCircle2 className="size-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
              )}
              <span>{statusBanner.text}</span>
            </div>
          )}

          {/* CONNECTED ACCOUNT SUMMARY (visible across both modes when active) */}
          {connection?.connected && (
            <div className="space-y-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.03] p-3.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="size-4 text-emerald-600" />
                  <span className="text-xs font-bold text-foreground">
                    Connected {scope === "PLATFORM" ? "Platform" : "Workspace"} WhatsApp Account
                  </span>
                  <Badge variant="success" className="text-[10px]">
                    {connection.mode === "embedded_signup" ? "Embedded Signup" : "Manual Token"}
                  </Badge>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Button type="button" size="xs" variant="outline" disabled={isSyncing} onClick={handleSync} className="gap-1">
                    <RefreshCw className={`size-3 ${isSyncing ? "animate-spin" : ""}`} />
                    Sync WABA
                  </Button>
                  {integrationMode === "embedded" && (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      data-testid="toggle-whatsapp-reconnect-panel"
                      onClick={() => setShowEmbeddedSetup((v) => !v)}
                      className="gap-1"
                    >
                      <PlugZap className="size-3" />
                      {showEmbeddedSetup ? "Hide Setup" : "Reconnect / Switch"}
                    </Button>
                  )}
                  {integrationMode === "manual" && connection.mode === "manual_token" && (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      data-testid="toggle-whatsapp-manual-form"
                      onClick={() => setShowManualForm((v) => !v)}
                      className="gap-1"
                    >
                      <KeyRound className="size-3" />
                      {showManualForm ? "Hide Config" : "Edit Credentials"}
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={isDisconnecting}
                    onClick={handleDisconnect}
                    className="gap-1 text-rose-600 border-rose-500/30 hover:bg-rose-500/5"
                  >
                    {isDisconnecting ? <Loader2 className="size-3 animate-spin" /> : <Unplug className="size-3" />}
                    Disconnect
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="rounded-lg border border-border/70 bg-background p-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Business Name &amp; Phone</p>
                  <p className="text-xs font-bold text-foreground mt-0.5 truncate">
                    {connection.verifiedName || "WhatsApp Business"}
                  </p>
                  <p className="text-[11px] font-mono text-muted-foreground">{connection.displayPhone || "Verified"}</p>
                </div>
                <div className="rounded-lg border border-border/70 bg-background p-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Phone ID &amp; WABA</p>
                  <p className="text-[11px] font-mono font-semibold text-foreground mt-0.5 break-all">
                    {connection.phoneNumberId || "—"}
                  </p>
                  <p className="text-[10px] font-mono text-muted-foreground truncate">WABA: {connection.wabaId || "—"}</p>
                </div>
                <div className="rounded-lg border border-border/70 bg-background p-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Webhook &amp; Quality</p>
                  <div className="flex items-center gap-1 mt-1 flex-wrap">
                    <Badge variant={connection.subscribedAppsOk ? "success" : "warning"} className="text-[10px]">
                      {connection.subscribedAppsOk ? "Webhook Active" : "Check Webhook"}
                    </Badge>
                    {connection.qualityRating && (
                      <Badge variant="info" className="text-[10px]">
                        {connection.qualityRating}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              {/* Send Live Test Template */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                <div className="sm:col-span-5">
                  <Input
                    value={testPhone}
                    onChange={(e) => setTestPhone(e.target.value)}
                    placeholder="Test E.164 phone (e.g. 919876543210)"
                    className="h-8 text-xs font-mono bg-background"
                  />
                </div>
                <div className="sm:col-span-4">
                  <Input
                    value={selectedTemplate}
                    onChange={(e) => setSelectedTemplate(e.target.value)}
                    placeholder="Template (hello_world)"
                    className="h-8 text-xs font-mono bg-background"
                  />
                </div>
                <div className="sm:col-span-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    disabled={isSendingTest}
                    onClick={handleSendTest}
                    className="w-full h-8 text-xs gap-1"
                  >
                    {isSendingTest ? <Loader2 className="size-3 animate-spin" /> : <Send className="size-3" />}
                    Send Test
                  </Button>
                </div>
              </div>

              {connection.templates && connection.templates.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {connection.templates.slice(0, 12).map((tpl, idx) => (
                    <button
                      key={`${tpl.name}-${tpl.language}-${idx}`}
                      type="button"
                      onClick={() => setSelectedTemplate(tpl.name)}
                      className={`px-2 py-0.5 rounded border text-[10px] font-mono inline-flex items-center gap-1 ${
                        selectedTemplate === tpl.name
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border/80 bg-background text-foreground"
                      }`}
                    >
                      <span>{tpl.name}</span>
                      <span className="text-muted-foreground">({tpl.language})</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* MODE A: USING EMBEDDED SIGNUP (setup wizard hidden once connected unless user clicks "Reconnect / Switch") */}
          {integrationMode === "embedded" && (
            <div data-testid="whatsapp-embedded-panel" className="space-y-3.5">
              {(!connection?.connected || showEmbeddedSetup) && (
                <>
                  {/* 4-Step Progress Strip */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                {[
                  { idx: 1, title: "1. Meta App Config", desc: platform?.ready ? `App ${platform.appId}` : "App ID & Config ID" },
                  { idx: 2, title: "2. Meta Popup Auth", desc: isHttpsSecure ? "HTTPS JS SDK" : "Production OAuth" },
                  { idx: 3, title: "3. WABA & Webhook", desc: "Auto-subscribe" },
                  { idx: 4, title: "4. Live Gateway", desc: "Templates & ESS ready" },
                ].map((s) => {
                  const done = onboardingStage >= s.idx;
                  const active = onboardingStage === s.idx - 1;
                  return (
                    <div
                      key={s.idx}
                      className={`rounded-lg border px-2.5 py-2 transition-colors ${
                        done
                          ? "border-emerald-500/35 bg-emerald-500/[0.06]"
                          : active
                            ? "border-primary/35 bg-primary/[0.04]"
                            : "border-border/70 bg-muted/20"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-semibold text-foreground truncate">{s.title}</span>
                        {done ? (
                          <CheckCircle2 className="size-3 text-emerald-600 shrink-0" />
                        ) : (
                          <span className="size-1.5 rounded-full bg-muted-foreground/40 shrink-0" />
                        )}
                      </div>
                      <p className="text-[10px] text-muted-foreground truncate mt-0.5">{s.desc}</p>
                    </div>
                  );
                })}
              </div>

              {/* Platform Credential Prerequisite Notice */}
              {!platform?.ready && (
                <div
                  data-testid="embedded-signup-platform-warning"
                  className="rounded-lg border border-amber-500/30 bg-amber-500/[0.06] p-3.5 flex items-start justify-between gap-3 flex-wrap"
                >
                  <div className="flex items-start gap-2.5">
                    <i className="ph ph-warning-circle text-lg text-amber-600 mt-0.5" />
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-foreground">
                        Configure Dedicated &ldquo;Meta Embedded Signup&rdquo; Integration First
                      </p>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        Missing platform credentials:{" "}
                        <span className="font-semibold text-foreground">
                          {(platform?.missingFields || ["Meta App ID", "Meta App Secret", "Embedded Signup Configuration ID"]).join(", ")}
                        </span>
                        . Once saved on Super Admin &rarr; Platform Integrations &rarr; Meta Embedded Signup, both Super Admin and every Tenant can connect in one click.
                      </p>
                    </div>
                  </div>
                  {onOpenEmbeddedConfig ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      data-testid="open-meta-embedded-config-btn"
                      onClick={onOpenEmbeddedConfig}
                      className="h-8 text-xs gap-1.5 shrink-0"
                    >
                      Configure Meta Embedded Signup
                      <ExternalLink className="size-3.5" />
                    </Button>
                  ) : isSuperAdmin ? (
                    <Link href="/super/integrations?provider=whatsapp-embedded-signup">
                      <Button size="sm" variant="primary" className="h-8 text-xs gap-1.5 shrink-0">
                        Configure in Super Admin
                        <ExternalLink className="size-3.5" />
                      </Button>
                    </Link>
                  ) : null}
                </div>
              )}

              {/* Embedded Signup Launch Card */}
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.04] p-4 space-y-3.5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-foreground">
                        {connection?.connected
                          ? "Reconnect or Switch WABA via Meta Embedded Signup"
                          : `Connect ${scope === "PLATFORM" ? "Platform" : "Workspace"} WhatsApp via Meta`}
                      </p>
                      <Badge variant={isHttpsSecure ? "success" : "info"} className="text-[10px]">
                        {isHttpsSecure ? "Production HTTPS · JS SDK" : "Production HTTPS · OAuth Callback"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Uses your configured Meta Tech Provider App{platform?.appId ? ` (${platform.appId})` : ""} to authenticate with Facebook Business, verify your WhatsApp phone number, exchange the token server-side, subscribe webhooks, and sync templates automatically.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <Button
                      type="button"
                      data-testid="launch-whatsapp-embedded-signup"
                      disabled={!platform?.ready || isLaunching || isCompleting}
                      onClick={() => handleLaunchEmbeddedSignup(false)}
                      className="h-9 px-4 text-xs font-bold bg-[#1877F2] hover:bg-[#166FE5] text-white gap-2 shadow-xs"
                    >
                      {isLaunching || isCompleting ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <i className="ph ph-whatsapp-logo text-base" />
                      )}
                      {isCompleting
                        ? "Completing WABA Setup..."
                        : isLaunching
                          ? "Waiting for Meta Popup..."
                          : "Connect WhatsApp with Meta"}
                    </Button>

                    {isHttpsSecure && platform?.ready && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isLaunching || isCompleting}
                        onClick={() => handleLaunchEmbeddedSignup(true)}
                        className="h-9 text-xs"
                        title="Use Meta OAuth Dialog Popup if browser extensions block connect.facebook.net"
                      >
                        OAuth Fallback
                      </Button>
                    )}
                  </div>
                </div>

                {/* Optional 6-digit PIN + OAuth Callback & Webhook URLs */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2.5 border-t border-emerald-500/15">
                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold text-foreground">
                      6-Digit Cloud API Registration PIN (Optional)
                    </Label>
                    <Input
                      maxLength={6}
                      inputMode="numeric"
                      value={registrationPin}
                      onChange={(e) => setRegistrationPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="Only needed for brand-new numbers"
                      className="h-8 text-xs font-mono bg-background"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold text-foreground">
                      {isHttpsSecure ? "Production Webhook Endpoint" : "Production OAuth Redirect URI (.env Configured)"}
                    </Label>
                    <div className="flex items-center gap-1.5">
                      <Input
                        readOnly
                        data-testid="whatsapp-active-callback-url"
                        value={isHttpsSecure ? fullWebhookUrl : fullOAuthCallbackUrl}
                        className="h-8 text-[11px] font-mono bg-background"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 px-2.5 shrink-0"
                        onClick={() =>
                          copyValue(
                            "cb",
                            isHttpsSecure ? fullWebhookUrl : fullOAuthCallbackUrl,
                            isHttpsSecure ? "Production Webhook URL" : "Production OAuth Redirect URI"
                          )
                        }
                      >
                        {copiedKey === "cb" ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                      </Button>
                    </div>
                  </div>
                </div>

                {sdkError && <p className="text-[11px] text-amber-600">{sdkError}</p>}
              </div>
                </>
              )}

              {/* Step-by-step execution trace */}
              {lastSteps.length > 0 && (
                <div className="rounded-lg border border-border/70 bg-muted/15 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-foreground">Onboarding Execution Log</p>
                    <button
                      type="button"
                      onClick={() => setLastSteps([])}
                      className="text-[11px] text-muted-foreground hover:text-foreground"
                    >
                      Dismiss
                    </button>
                  </div>
                  {lastSteps.map((st) => (
                    <div key={st.key} className="flex items-start gap-2 text-xs">
                      {st.ok ? (
                        <CheckCircle2 className="size-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="size-3.5 text-amber-600 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <span className="font-semibold text-foreground">{st.label}:</span>{" "}
                        <span className="text-muted-foreground">{st.detail}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* MODE B: MANUAL INTEGRATION (collapsed once connected via manual_token unless user clicks "Edit Credentials") */}
          {integrationMode === "manual" && (!connection?.connected || connection.mode !== "manual_token" || showManualForm) && (
            <form
              data-testid="whatsapp-manual-panel"
              onSubmit={handleManualConnect}
              className="rounded-xl border border-border/80 bg-muted/15 p-4 space-y-3.5"
            >
              <div>
                <p className="text-sm font-bold text-foreground">
                  Manual Meta Cloud API Integration
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Paste your existing Meta Phone Number ID, WhatsApp Business Account ID (WABA), and Permanent System User Access Token. MasterHRMS will verify via Graph API v20.0, subscribe webhooks, and sync templates.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Phone Number ID *</Label>
                  <Input
                    required
                    value={manualPhoneId}
                    onChange={(e) => setManualPhoneId(e.target.value)}
                    placeholder="109283746512345"
                    className="h-9 text-xs font-mono bg-background"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">WhatsApp Business Account ID (WABA)</Label>
                  <Input
                    value={manualWabaId}
                    onChange={(e) => setManualWabaId(e.target.value)}
                    placeholder="Optional WABA ID for webhook & templates"
                    className="h-9 text-xs font-mono bg-background"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Permanent System User Access Token *</Label>
                <Input
                  required
                  type="password"
                  value={manualToken}
                  onChange={(e) => setManualToken(e.target.value)}
                  placeholder="EAAG..."
                  className="h-9 text-xs font-mono bg-background"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Webhook Callback URL</Label>
                <div className="flex items-center gap-1.5">
                  <Input readOnly value={fullWebhookUrl} className="h-8 text-[11px] font-mono bg-background" />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 px-2.5 shrink-0"
                    onClick={() => copyValue("manual-wh", fullWebhookUrl, "Webhook Callback URL")}
                  >
                    {copiedKey === "manual-wh" ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                  </Button>
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <Button type="submit" size="sm" variant="primary" disabled={isManualConnecting} className="h-9 text-xs gap-1.5">
                  {isManualConnecting && <Loader2 className="size-3.5 animate-spin" />}
                  Verify, Subscribe Webhook &amp; Save
                </Button>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );

  if (frameless) {
    return (
      <div data-testid="whatsapp-embedded-signup-plugin" className="w-full">
        {innerContent}
      </div>
    );
  }

  return (
    <Card
      data-testid="whatsapp-embedded-signup-plugin"
      className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden"
    >
      <CardHeader className={compact ? "p-4 pb-3 border-b border-border/60" : "p-5 pb-4 border-b border-border/60"}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="size-11 rounded-xl border border-emerald-500/25 bg-emerald-500/10 flex items-center justify-center shrink-0">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-label="WhatsApp Business">
                <circle cx="12" cy="12" r="10.5" fill="#25D366" />
                <path
                  d="M16.9 14.3c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1-.2.2-.7.8-.8 1-.2.2-.3.2-.5.1-.2-.1-1-.4-2-1.2-.7-.6-1.2-1.4-1.4-1.7-.1-.2 0-.4.1-.5.1-.1.2-.3.4-.4.1-.1.2-.2.2-.4.1-.1 0-.3 0-.4-.1-.1-.6-1.4-.8-1.9-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.7.3-.2.2-.9.9-.9 2.1s.9 2.5 1 2.6c.1.2 1.8 2.8 4.4 3.9.6.3 1.1.4 1.5.5.6.2 1.2.2 1.6.1.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2-.1-.1-.2-.2-.4-.3z"
                  fill="#ffffff"
                />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-base font-bold text-foreground">
                  WhatsApp Business Integration
                </CardTitle>
                <Badge variant={connection?.connected ? "success" : platform?.ready ? "info" : "warning"} className="text-[10px]">
                  {connection?.connected ? "Connected" : platform?.ready ? "Embedded Signup Ready" : "Not Connected"}
                </Badge>
              </div>
              <CardDescription className="text-xs mt-0.5">
                Connect in one click via Meta Embedded Signup or configure manually using your Phone Number ID &amp; System Token.
              </CardDescription>
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className={compact ? "p-4" : "p-5"}>{innerContent}</CardContent>
    </Card>
  );
}
