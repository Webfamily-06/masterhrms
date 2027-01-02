'use client';

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Alert } from "@/components/ui/alert";
import { AnimatedFileUpload } from "@/components/file-upload";

interface DigitalWalletConfigResponse {
  google: {
    enabled: boolean;
    configured: boolean;
    projectId: string;
    issuerId: string;
    serviceAccountEmail: string;
    hasPrivateKey: boolean;
    hasApiKey: boolean;
    apiKeyUid: string;
    enabledApis: string[];
    productionDomain: string;
    missingFields: string[];
    source: "super-admin" | "env" | "none";
    lastTestStatus: "success" | "failed" | "idle";
    lastTestMessage: string;
    lastTestedAt: string | null;
    consoleEnableApiUrl: string;
    consoleCredentialsUrl: string;
    walletBusinessConsoleUrl: string;
  };
  apple: {
    enabled: boolean;
    configured: boolean;
    passTypeIdentifier: string;
    teamIdentifier: string;
    hasPassCert: boolean;
    hasPassKey: boolean;
    hasWwdrCert: boolean;
    hasKeyPassphrase: boolean;
    missingFields: string[];
    source: "super-admin" | "env" | "none";
  };
  updatedAt: string | null;
}

export function PlatformDigitalWalletPanel() {
  const queryClient = useQueryClient();

  // Google Wallet & Suite form state
  const [googleEnabled, setGoogleEnabled] = useState(true);
  const [googleProjectId, setGoogleProjectId] = useState("");
  const [googleProductionDomain, setGoogleProductionDomain] = useState("https://masterhrms.com");
  const [googleIssuerId, setGoogleIssuerId] = useState("");
  const [googleServiceEmail, setGoogleServiceEmail] = useState("");
  const [googlePrivateKey, setGooglePrivateKey] = useState("");
  const [googleApiKey, setGoogleApiKey] = useState("");
  const [googleJsonPaste, setGoogleJsonPaste] = useState("");
  const [showGoogleKey, setShowGoogleKey] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);

  // Apple Wallet (optional / added later)
  const [appleExpanded, setAppleExpanded] = useState(false);
  const [appleEnabled, setAppleEnabled] = useState(false);
  const [applePassTypeId, setApplePassTypeId] = useState("pass.com.masterhrms.employeeid");
  const [appleTeamId, setAppleTeamId] = useState("");
  const [applePassCert, setApplePassCert] = useState("");
  const [applePassKey, setApplePassKey] = useState("");
  const [appleWwdrCert, setAppleWwdrCert] = useState("");
  const [applePassphrase, setApplePassphrase] = useState("");

  const { data, isLoading, isError, error, refetch } = useQuery<DigitalWalletConfigResponse>({
    queryKey: ["super-platform-digital-wallet"],
    queryFn: async () => {
      const res: any = await api.get("/super/integrations/digital-wallet");
      return (res?.data || res || {}) as DigitalWalletConfigResponse;
    },
    staleTime: 20_000,
  });

  useEffect(() => {
    if (!data?.google) return;
    setGoogleEnabled(Boolean(data.google.enabled));
    setGoogleProjectId(data.google.projectId || "");
    setGoogleProductionDomain(data.google.productionDomain || "https://masterhrms.com");
    setGoogleIssuerId(data.google.issuerId || "");
    setGoogleServiceEmail(data.google.serviceAccountEmail || "");
    setGooglePrivateKey(data.google.hasPrivateKey ? "••••••••••••••••••••••••••••••••" : "");
    setGoogleApiKey(data.google.hasApiKey ? "•••••••••••••••••••••••••••••••••••••••" : "");

    if (data.apple) {
      setAppleEnabled(Boolean(data.apple.enabled));
      setApplePassTypeId(data.apple.passTypeIdentifier || "pass.com.masterhrms.employeeid");
      setAppleTeamId(data.apple.teamIdentifier || "");
      setApplePassCert(data.apple.hasPassCert ? "••••••••••••••••" : "");
      setApplePassKey(data.apple.hasPassKey ? "••••••••••••••••" : "");
      setAppleWwdrCert(data.apple.hasWwdrCert ? "••••••••••••••••" : "");
      setApplePassphrase(data.apple.hasKeyPassphrase ? "••••••••" : "");
    }
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: async (scope: "google" | "apple") => {
      const payload =
        scope === "google"
          ? {
              googleEnabled,
              googleProjectId: googleProjectId.trim(),
              googleProductionDomain: googleProductionDomain.trim() || "https://masterhrms.com",
              googleIssuerId: googleIssuerId.trim(),
              googleServiceAccountEmail: googleServiceEmail.trim(),
              ...(googlePrivateKey.trim() && !googlePrivateKey.includes("••••") ? { googlePrivateKey: googlePrivateKey.trim() } : {}),
              ...(googleApiKey.trim() && !googleApiKey.includes("••••") ? { googleApiKey: googleApiKey.trim() } : {}),
              googleServiceAccountJson: googleJsonPaste.trim() || undefined,
            }
          : {
              appleEnabled,
              applePassTypeId: applePassTypeId.trim(),
              appleTeamId: appleTeamId.trim(),
              ...(applePassCert.trim() && !applePassCert.includes("••••") ? { applePassCertPem: applePassCert.trim() } : {}),
              ...(applePassKey.trim() && !applePassKey.includes("••••") ? { applePassKeyPem: applePassKey.trim() } : {}),
              ...(appleWwdrCert.trim() && !appleWwdrCert.includes("••••") ? { appleWwdrCertPem: appleWwdrCert.trim() } : {}),
              ...(applePassphrase.trim() && !applePassphrase.includes("••••") ? { appleKeyPassphrase: applePassphrase.trim() } : {}),
            };
      const res: any = await api.put("/super/integrations/digital-wallet", payload);
      return res?.data || res || {};
    },
    onSuccess: (_res, scope) => {
      if (scope === "google") setGoogleJsonPaste("");
      toast.success(
        scope === "google"
          ? "Google Wallet credentials encrypted & saved. Live across all tenants."
          : "Apple Wallet PassKit settings encrypted & saved."
      );
      queryClient.invalidateQueries({ queryKey: ["super-platform-digital-wallet"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to save Digital Wallet settings.");
    },
  });

  const testGoogleMutation = useMutation({
    mutationFn: async () => {
      const res: any = await api.post("/super/integrations/digital-wallet/test-google", {});
      return res?.data || res || {};
    },
    onSuccess: (res: any) => {
      toast.success(res?.message || "Google Wallet RS256 signing & API verified!");
      queryClient.invalidateQueries({ queryKey: ["super-platform-digital-wallet"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Google Wallet verification failed.");
      queryClient.invalidateQueries({ queryKey: ["super-platform-digital-wallet"] });
    },
  });

  const handleJsonUploadFile = async (file: File, onProgress: (fraction: number) => void) => {
    onProgress(0.3);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (parsed.project_id) setGoogleProjectId(String(parsed.project_id));
      if (parsed.client_email) setGoogleServiceEmail(String(parsed.client_email));
      if (parsed.private_key) setGooglePrivateKey(String(parsed.private_key));
      setGoogleJsonPaste(text);
      onProgress(1);
      toast.success(`Loaded Service Account JSON (${parsed.client_email || file.name}). Click Save to encrypt & activate.`);
      return { clientEmail: parsed.client_email || file.name };
    } catch {
      const msg = "Selected file is not a valid Google Service Account JSON key.";
      toast.error(msg);
      throw new Error(msg);
    }
  };

  const g = data?.google;
  const a = data?.apple;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border/80 bg-card/60 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
            <i className="ph-duotone ph-identification-card text-xl" />
          </div>
          <div>
            <h2 className="text-base font-bold tracking-tight text-foreground">
              Digital Employee ID &amp; Device Wallets
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Configure Google Wallet (Generic Pass JWT) and Apple Wallet (.pkpass) signing credentials for all tenants. Secrets are AES-256-GCM encrypted at rest.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={g?.hasApiKey ? "success" : "warning"}>
            Google Cloud API Key: {g?.hasApiKey ? "Stored (AES-256)" : "Missing"}
          </Badge>
          <Badge variant={g?.configured ? "success" : g?.hasPrivateKey ? "info" : "warning"}>
            Google Wallet: {g?.configured ? "Active" : g?.hasPrivateKey ? "SA Ready (Needs Issuer ID)" : "Needs Credentials"}
          </Badge>
          <Badge variant={a?.configured ? "success" : "soft"}>
            Apple Wallet: {a?.configured ? "Active" : "Optional / Later"}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
        {/* ── GOOGLE WALLET CARD (PRIMARY) ── */}
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs flex flex-col h-full min-w-0">
          <div className="px-5 py-4 border-b border-border/70 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="size-11 rounded-xl border border-border/80 bg-muted/30 p-1.5 flex items-center justify-center shrink-0 shadow-2xs">
                <img
                  src="/addons-icons/GoogleWallet.png"
                  alt="Google Wallet"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-foreground truncate">Google Wallet (Generic Pass API)</h3>
                  <Badge variant={g?.configured ? "success" : "soft"} className="text-[10px] shrink-0">
                    {g?.configured ? "Active" : "Android & Web"}
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground truncate">
                  1-tap &ldquo;Add to Google Wallet&rdquo; via RS256 signed JWT
                </p>
              </div>
            </div>
            <Switch
              checked={googleEnabled}
              onCheckedChange={setGoogleEnabled}
              aria-label="Enable Google Wallet"
            />
          </div>

          <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              {g?.lastTestMessage ? (
                <Alert variant={g.lastTestStatus === "success" ? "success" : "warning"}>
                  <span className="text-xs">{g.lastTestMessage}</span>
                </Alert>
              ) : null}

              {/* Quick Console Links & Provisioned GCP Suite Summary */}
              <div className="rounded-lg bg-muted/40 border border-border/70 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground mr-auto">
                    GCP Project: <strong className="text-foreground font-mono">{googleProjectId || "Not configured"}</strong>
                    <span className="mx-1.5 text-border">•</span>
                    Domain: <strong className="text-foreground font-mono">{googleProductionDomain || "https://masterhrms.com"}</strong>
                  </span>
                  <a
                    href={
                      g?.consoleCredentialsUrl ||
                      `https://console.cloud.google.com/apis/credentials?project=${encodeURIComponent(
                        googleProjectId || "your-gcp-project-id"
                      )}`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <i className="ph ph-key" />
                    Credentials
                  </a>
                  <span className="text-border">|</span>
                  <a
                    href={g?.walletBusinessConsoleUrl || "https://pay.google.com/business/console"}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <i className="ph ph-buildings" />
                    Get Issuer ID
                  </a>
                </div>
                {g?.enabledApis && g.enabledApis.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-border/60">
                    {g.enabledApis.map((apiName) => (
                      <Badge key={apiName} variant="success" className="text-[10px] font-mono">
                        <i className="ph-fill ph-check-circle mr-1" />
                        {apiName.replace(".googleapis.com", "")}
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* 1-Click JSON Key File Import */}
              <div className="space-y-2">
                <Label htmlFor="gw-google-json-paste" className="text-xs font-semibold">Import Google Service Account JSON (Fastest)</Label>
                <AnimatedFileUpload
                  variant="compact"
                  title="Google Service Account JSON Key"
                  subtitle="Auto-fills Project ID, Email & Private Key · AES-256 encrypted"
                  badgeLabel="GCP Key"
                  accept=".json,application/json"
                  multiple={false}
                  currentFileName={
                    g?.hasPrivateKey && g?.serviceAccountEmail
                      ? g.serviceAccountEmail
                      : null
                  }
                  onUploadFile={handleJsonUploadFile}
                  onRemoveFile={() => setGoogleJsonPaste("")}
                />
                <textarea
                  id="gw-google-json-paste"
                  name="googleServiceAccountJson"
                  aria-label="Google Service Account JSON"
                  rows={2}
                  value={googleJsonPaste}
                  onChange={(e) => setGoogleJsonPaste(e.target.value)}
                  placeholder='Optional: paste your downloaded GCP Service Account JSON here to auto-fill Project ID, Email & Private Key...'
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="gw-issuer-id" className="text-xs font-semibold">
                    Google Wallet Issuer ID *
                  </Label>
                  <Input
                    id="gw-issuer-id"
                    value={googleIssuerId}
                    onChange={(e) => setGoogleIssuerId(e.target.value)}
                    placeholder="3388000000012345678"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="gw-project-id" className="text-xs font-semibold">
                    GCP Project ID
                  </Label>
                  <Input
                    id="gw-project-id"
                    value={googleProjectId}
                    onChange={(e) => setGoogleProjectId(e.target.value)}
                    placeholder="your-gcp-project-id"
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="gw-api-key" className="text-xs font-semibold">
                      Google Cloud Production API Key
                    </Label>
                    {g?.apiKeyUid ? (
                      <span className="text-[10px] text-emerald-600 font-mono">
                        AES-256 • {g.apiKeyUid.slice(0, 8)}
                      </span>
                    ) : null}
                  </div>
                  <div className="relative">
                    <Input
                      id="gw-api-key"
                      type={showApiKey ? "text" : "password"}
                      value={googleApiKey}
                      onFocus={() => {
                        if (/^[•*]+$/.test(googleApiKey.trim())) setGoogleApiKey("");
                      }}
                      onChange={(e) => setGoogleApiKey(e.target.value)}
                      placeholder={g?.hasApiKey ? "Stored & encrypted (enter new to rotate)" : "AIza..."}
                      className="h-9 text-xs pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKey((v) => !v)}
                      className="absolute inset-y-0 right-0 px-2.5 flex items-center text-muted-foreground hover:text-foreground"
                      aria-label="Toggle Google API key visibility"
                    >
                      <i className={showApiKey ? "ph ph-eye-slash" : "ph ph-eye"} />
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="gw-prod-domain" className="text-xs font-semibold">
                    Production Base Domain
                  </Label>
                  <Input
                    id="gw-prod-domain"
                    value={googleProductionDomain}
                    onChange={(e) => setGoogleProductionDomain(e.target.value)}
                    placeholder="https://masterhrms.com"
                    className="h-9 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="gw-sa-email" className="text-xs font-semibold">
                  Service Account Email *
                </Label>
                <Input
                  id="gw-sa-email"
                  value={googleServiceEmail}
                  onChange={(e) => setGoogleServiceEmail(e.target.value)}
                  placeholder="wallet-issuer@your-gcp-project.iam.gserviceaccount.com"
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="gw-private-key" className="text-xs font-semibold">
                    Service Account Private Key (PEM) *
                  </Label>
                  <button
                    type="button"
                    onClick={() => setShowGoogleKey((v) => !v)}
                    className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                  >
                    <i className={showGoogleKey ? "ph ph-eye-slash" : "ph ph-eye"} />
                    {showGoogleKey ? "Hide" : "Show"}
                  </button>
                </div>
                {showGoogleKey ? (
                  <textarea
                    id="gw-private-key"
                    rows={3}
                    value={googlePrivateKey}
                    onChange={(e) => setGooglePrivateKey(e.target.value)}
                    placeholder="-----BEGIN PRIVATE KEY-----"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                ) : (
                  <Input
                    id="gw-private-key"
                    type="password"
                    value={googlePrivateKey}
                    onChange={(e) => setGooglePrivateKey(e.target.value)}
                    placeholder="-----BEGIN PRIVATE KEY-----"
                    className="h-9 text-xs"
                  />
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/60 mt-auto">
              <Button
                variant="primary"
                size="sm"
                disabled={saveMutation.isPending || isLoading}
                onClick={() => saveMutation.mutate("google")}
                className="h-8 text-xs gap-1.5"
              >
                <i className="ph ph-floppy-disk" />
                {saveMutation.isPending ? "Saving..." : "Save Google Wallet"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={testGoogleMutation.isPending || !g?.hasPrivateKey}
                onClick={() => testGoogleMutation.mutate()}
                className="h-8 text-xs gap-1.5"
              >
                <i className="ph ph-lightning" />
                {testGoogleMutation.isPending ? "Verifying..." : "Verify Signing & Enable APIs"}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* ── APPLE WALLET CARD (SYMMETRIC TWIN CONTAINER) ── */}
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs flex flex-col h-full min-w-0">
          <div className="px-5 py-4 border-b border-border/70 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="size-11 rounded-xl border border-border/80 bg-muted/30 p-1.5 flex items-center justify-center shrink-0 shadow-2xs">
                <svg viewBox="0 0 28 28" className="w-full h-full" fill="none" aria-label="Apple Wallet">
                  <rect x="2" y="3" width="24" height="22" rx="5.5" fill="#1C1C1E" />
                  <rect x="4.5" y="6" width="19" height="5" rx="2" fill="#0A84FF" />
                  <rect x="4.5" y="9" width="19" height="5" rx="2" fill="#30D158" />
                  <rect x="4.5" y="12" width="19" height="5" rx="2" fill="#FF9F0A" />
                  <rect x="4.5" y="15" width="19" height="7.5" rx="2" fill="#FF453A" />
                  <path d="M10.5 19.2c1.2 1.1 2.3 1.5 3.5 1.5s2.3-.4 3.5-1.5" stroke="#1C1C1E" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-foreground truncate">Apple Wallet (PassKit .pkpass)</h3>
                  <Badge variant={a?.configured ? "success" : "soft"} className="text-[10px] shrink-0">
                    {a?.configured ? "Active" : "Optional"}
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground truncate">
                  Native iOS Wallet pass signing via Pass Type Cert &amp; WWDR G4
                </p>
              </div>
            </div>
            <Switch
              checked={appleEnabled}
              onCheckedChange={setAppleEnabled}
              aria-label="Enable Apple Wallet"
            />
          </div>

          <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="rounded-lg bg-muted/40 border border-border/70 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    PassKit Status:{" "}
                    <strong className="text-foreground">
                      {a?.configured ? "Signed .pkpass Ready" : "Fallback Mode (Wallet PDF + vCard)"}
                    </strong>
                  </span>
                  <a
                    href="https://developer.apple.com/account/resources/identifiers/list/passTypeId"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <i className="ph ph-certificate" />
                    Apple Developer Portal
                  </a>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1 border-t border-border/60">
                  <Badge variant={a?.hasPassCert ? "success" : "soft"} className="text-[10px] font-mono">
                    Pass Cert: {a?.hasPassCert ? "Stored" : "Pending"}
                  </Badge>
                  <Badge variant={a?.hasPassKey ? "success" : "soft"} className="text-[10px] font-mono">
                    Private Key: {a?.hasPassKey ? "Stored" : "Pending"}
                  </Badge>
                  <Badge variant={a?.hasWwdrCert ? "success" : "soft"} className="text-[10px] font-mono">
                    WWDR G4: {a?.hasWwdrCert ? "Stored" : "Pending"}
                  </Badge>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="aw-pass-type" className="text-xs font-semibold">
                    Pass Type Identifier
                  </Label>
                  <Input
                    id="aw-pass-type"
                    value={applePassTypeId}
                    onChange={(e) => setApplePassTypeId(e.target.value)}
                    placeholder="pass.com.masterhrms.employeeid"
                    className="h-9 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="aw-team-id" className="text-xs font-semibold">
                    Apple Developer Team ID
                  </Label>
                  <Input
                    id="aw-team-id"
                    value={appleTeamId}
                    onChange={(e) => setAppleTeamId(e.target.value)}
                    placeholder="AB12CD34EF"
                    className="h-9 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-foreground">Apple PassKit PEM Certificates</p>
                    <p className="text-[11px] text-muted-foreground">
                      Paste Pass Signing Certificate, Private Key, and WWDR G4 PEM blocks.
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setAppleExpanded((v) => !v)}
                    className="h-7 px-2 text-xs text-primary shrink-0"
                  >
                    <i className={appleExpanded ? "ph ph-caret-up mr-1" : "ph ph-caret-down mr-1"} />
                    {appleExpanded ? "Compact" : "Expand"}
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="aw-pass-cert" className="text-xs font-semibold">Pass Signing Certificate (PEM)</Label>
                    <textarea
                      id="aw-pass-cert"
                      name="applePassCert"
                      aria-label="Pass Signing Certificate (PEM)"
                      rows={appleExpanded ? 3 : 2}
                      value={applePassCert}
                      onChange={(e) => setApplePassCert(e.target.value)}
                      placeholder="-----BEGIN CERTIFICATE-----"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="aw-pass-key" className="text-xs font-semibold">Pass Private Key (PEM)</Label>
                    <textarea
                      id="aw-pass-key"
                      name="applePassKey"
                      aria-label="Pass Private Key (PEM)"
                      rows={appleExpanded ? 3 : 2}
                      value={applePassKey}
                      onChange={(e) => setApplePassKey(e.target.value)}
                      placeholder="-----BEGIN PRIVATE KEY-----"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="aw-wwdr-cert" className="text-xs font-semibold">Apple WWDR G4 Certificate (PEM)</Label>
                    <textarea
                      id="aw-wwdr-cert"
                      name="appleWwdrCert"
                      aria-label="Apple WWDR G4 Certificate (PEM)"
                      rows={appleExpanded ? 3 : 2}
                      value={appleWwdrCert}
                      onChange={(e) => setAppleWwdrCert(e.target.value)}
                      placeholder="-----BEGIN CERTIFICATE-----"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="aw-key-passphrase" className="text-xs font-semibold">Key Passphrase (Optional)</Label>
                    <Input
                      id="aw-key-passphrase"
                      name="appleKeyPassphrase"
                      aria-label="Key Passphrase (Optional)"
                      type="password"
                      value={applePassphrase}
                      onChange={(e) => setApplePassphrase(e.target.value)}
                      placeholder="Optional private key passphrase"
                      className="h-9 text-xs"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      iOS employees automatically use Wallet PDF &amp; vCard fallback until PEM certs are configured.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/60 mt-auto">
              <Button
                variant="primary"
                size="sm"
                disabled={saveMutation.isPending || isLoading}
                onClick={() => saveMutation.mutate("apple")}
                className="h-8 text-xs gap-1.5"
              >
                <i className="ph ph-floppy-disk" />
                {saveMutation.isPending ? "Saving..." : "Save Apple Wallet Settings"}
              </Button>
              <span className="text-[11px] text-muted-foreground font-mono">
                PKCS#7 .pkpass
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
