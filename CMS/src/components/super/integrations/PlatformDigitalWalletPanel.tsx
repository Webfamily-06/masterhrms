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

interface DigitalWalletConfigResponse {
  google: {
    enabled: boolean;
    configured: boolean;
    projectId: string;
    issuerId: string;
    serviceAccountEmail: string;
    hasPrivateKey: boolean;
    missingFields: string[];
    source: "super-admin" | "env" | "none";
    lastTestStatus: "success" | "failed" | "idle";
    lastTestMessage: string;
    lastTestedAt: string | null;
    consoleEnableApiUrl: string;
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

  // Google Wallet form state
  const [googleEnabled, setGoogleEnabled] = useState(true);
  const [googleProjectId, setGoogleProjectId] = useState("masterhrms-ab50b");
  const [googleIssuerId, setGoogleIssuerId] = useState("");
  const [googleServiceEmail, setGoogleServiceEmail] = useState("");
  const [googlePrivateKey, setGooglePrivateKey] = useState("");
  const [googleJsonPaste, setGoogleJsonPaste] = useState("");
  const [showGoogleKey, setShowGoogleKey] = useState(false);

  // Apple Wallet (optional / added later)
  const [appleExpanded, setAppleExpanded] = useState(false);
  const [appleEnabled, setAppleEnabled] = useState(false);
  const [applePassTypeId, setApplePassTypeId] = useState("pass.com.masterhrms.employeeid");
  const [appleTeamId, setAppleTeamId] = useState("");
  const [applePassCert, setApplePassCert] = useState("");
  const [applePassKey, setApplePassKey] = useState("");
  const [appleWwdrCert, setAppleWwdrCert] = useState("");
  const [applePassphrase, setApplePassphrase] = useState("");

  const { data, isLoading } = useQuery<DigitalWalletConfigResponse>({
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
    setGoogleProjectId(data.google.projectId || "masterhrms-ab50b");
    setGoogleIssuerId(data.google.issuerId || "");
    setGoogleServiceEmail(data.google.serviceAccountEmail || "");
    setGooglePrivateKey(data.google.hasPrivateKey ? "••••••••••••••••••••••••••••••••" : "");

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
              googleIssuerId: googleIssuerId.trim(),
              googleServiceAccountEmail: googleServiceEmail.trim(),
              googlePrivateKey: googlePrivateKey.trim(),
              googleServiceAccountJson: googleJsonPaste.trim() || undefined,
            }
          : {
              appleEnabled,
              applePassTypeId: applePassTypeId.trim(),
              appleTeamId: appleTeamId.trim(),
              applePassCertPem: applePassCert.trim(),
              applePassKeyPem: applePassKey.trim(),
              appleWwdrCertPem: appleWwdrCert.trim(),
              appleKeyPassphrase: applePassphrase.trim(),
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

  const handleJsonUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (parsed.project_id) setGoogleProjectId(String(parsed.project_id));
      if (parsed.client_email) setGoogleServiceEmail(String(parsed.client_email));
      if (parsed.private_key) setGooglePrivateKey(String(parsed.private_key));
      setGoogleJsonPaste(text);
      toast.success(`Loaded Service Account JSON (${parsed.client_email || file.name}). Click Save to encrypt & activate.`);
    } catch {
      toast.error("Selected file is not a valid Google Service Account JSON key.");
    } finally {
      e.target.value = "";
    }
  };

  const g = data?.google;
  const a = data?.apple;

  return (
    <div className="space-y-4 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
            <i className="ph-duotone ph-identification-card text-primary text-xl" />
            Digital Employee ID &amp; Device Wallets
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Configure Google Wallet (Generic Pass JWT) and Apple Wallet (.pkpass) signing credentials once for all tenants. Secrets are AES-256-GCM encrypted at rest.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={g?.configured ? "success" : "warning"}>
            Google Wallet: {g?.configured ? "Active" : "Needs Credentials"}
          </Badge>
          <Badge variant={a?.configured ? "success" : "soft"}>
            Apple Wallet: {a?.configured ? "Active" : "Optional / Later"}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* ── GOOGLE WALLET CARD (PRIMARY) ── */}
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
                  <i className="ph-duotone ph-wallet text-xl" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-foreground">Google Wallet (Generic Pass API)</h3>
                  <p className="text-xs text-muted-foreground">
                    1-tap &ldquo;Add to Google Wallet&rdquo; on Android &amp; Web via RS256 signed JWT
                  </p>
                </div>
              </div>
              <Switch
                checked={googleEnabled}
                onCheckedChange={setGoogleEnabled}
                aria-label="Enable Google Wallet"
              />
            </div>

            {g?.lastTestMessage ? (
              <Alert variant={g.lastTestStatus === "success" ? "success" : "warning"}>
                <span className="text-xs">{g.lastTestMessage}</span>
              </Alert>
            ) : null}

            {/* Quick Console Links */}
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/40 border border-border/70 p-3">
              <span className="text-xs font-medium text-muted-foreground mr-auto">
                Google Cloud Project: <strong className="text-foreground">{googleProjectId || "masterhrms-ab50b"}</strong>
              </span>
              <a
                href={
                  g?.consoleEnableApiUrl ||
                  `https://console.cloud.google.com/apis/library/walletobjects.googleapis.com?project=${encodeURIComponent(
                    googleProjectId || "masterhrms-ab50b"
                  )}`
                }
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
              >
                <i className="ph ph-arrow-square-out" />
                Enable Wallet API
              </a>
              <span className="text-border">|</span>
              <a
                href={g?.walletBusinessConsoleUrl || "https://pay.google.com/business/console"}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
              >
                <i className="ph ph-buildings" />
                Get Issuer ID
              </a>
            </div>

            {/* 1-Click JSON Key File Import */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-semibold">Import Google Service Account JSON (Fastest)</Label>
                <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
                  <i className="ph ph-upload-simple" />
                  Upload .json key file
                  <input
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => void handleJsonUploadFile(e)}
                  />
                </label>
              </div>
              <textarea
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
                  placeholder="masterhrms-ab50b"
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
                placeholder="wallet-issuer@masterhrms-ab50b.iam.gserviceaccount.com"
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
                />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                variant="primary"
                size="sm"
                disabled={saveMutation.isPending || isLoading}
                onClick={() => saveMutation.mutate("google")}
              >
                <i className="ph ph-floppy-disk mr-1.5" />
                {saveMutation.isPending ? "Saving..." : "Save Google Wallet"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={testGoogleMutation.isPending || !g?.issuerId}
                onClick={() => testGoogleMutation.mutate()}
              >
                <i className="ph ph-lightning mr-1.5" />
                {testGoogleMutation.isPending ? "Verifying..." : "Test Signing & Enable API"}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* ── APPLE WALLET CARD (ADDED LATER) ── */}
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-lg bg-slate-900/10 dark:bg-muted text-foreground border border-border flex items-center justify-center shrink-0">
                  <i className="ph-duotone ph-device-mobile text-xl" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold text-foreground">Apple Wallet (PassKit .pkpass)</h3>
                    <Badge variant="soft">Add Later</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Native iOS Wallet pass signing via Apple Pass Type Certificate &amp; WWDR G4
                  </p>
                </div>
              </div>
              <Switch
                checked={appleEnabled}
                onCheckedChange={setAppleEnabled}
                aria-label="Enable Apple Wallet"
              />
            </div>

            <Alert variant="info">
              <div className="text-xs space-y-1">
                <p className="font-semibold">Ready whenever you obtain your Apple Developer Pass Type ID</p>
                <p>
                  Until Apple PassKit certificates are added below, iOS employees automatically receive the scannable
                  <strong> Wallet Digital ID PDF</strong> &amp; <strong>vCard (.vcf)</strong> fallback.
                </p>
              </div>
            </Alert>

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
                />
              </div>
            </div>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setAppleExpanded((v) => !v)}
              className="px-0 text-xs text-primary"
            >
              <i className={appleExpanded ? "ph ph-caret-up mr-1" : "ph ph-caret-down mr-1"} />
              {appleExpanded ? "Hide PassKit PEM Certificate Fields" : "Configure Apple PassKit PEM Certificates"}
            </Button>

            {appleExpanded ? (
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Pass Signing Certificate (PEM)</Label>
                  <textarea
                    rows={2}
                    value={applePassCert}
                    onChange={(e) => setApplePassCert(e.target.value)}
                    placeholder="-----BEGIN CERTIFICATE-----"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Pass Private Key (PEM)</Label>
                  <textarea
                    rows={2}
                    value={applePassKey}
                    onChange={(e) => setApplePassKey(e.target.value)}
                    placeholder="-----BEGIN PRIVATE KEY-----"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Apple WWDR G4 Certificate (PEM)</Label>
                  <textarea
                    rows={2}
                    value={appleWwdrCert}
                    onChange={(e) => setAppleWwdrCert(e.target.value)}
                    placeholder="-----BEGIN CERTIFICATE-----"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Key Passphrase (Optional)</Label>
                  <Input
                    type="password"
                    value={applePassphrase}
                    onChange={(e) => setApplePassphrase(e.target.value)}
                    placeholder="Optional private key passphrase"
                  />
                </div>
              </div>
            ) : null}

            <div className="flex items-center gap-2 pt-1">
              <Button
                variant="outline"
                size="sm"
                disabled={saveMutation.isPending || isLoading}
                onClick={() => saveMutation.mutate("apple")}
              >
                <i className="ph ph-floppy-disk mr-1.5" />
                Save Apple Wallet Settings
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
