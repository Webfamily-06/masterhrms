"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, API_BASE } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  ShieldAlert,
  ShieldCheck,
  Download,
  Copy,
  KeyRound,
  Loader2,
  ExternalLink,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";

export interface TenantSamlConfigView {
  tenantId: string;
  spEntityId: string;
  acsUrl: string;
  sloUrl: string;
  spMetadataUrl: string;
  idpName: string;
  idpEntityId: string;
  idpSsoUrl: string;
  idpSloUrl: string;
  idpCertificatePem: string;
  hasCertificate: boolean;
  certificateSummary: {
    valid: boolean;
    expired: boolean;
    subject?: string;
    issuer?: string;
    fingerprint256?: string;
    validFrom?: string;
    validTo?: string;
    error?: string;
  } | null;
  allowedDomains: string[];
  nameIdFormat: string;
  autoProvisionRole: string;
  enabled: boolean;
  wantAssertionsSigned: true;
  acsVerifierStatus: "xml_dsig_package_required";
  liveAcsEnabled: false;
  updatedAt: string | null;
  updatedBy: string | null;
}

interface SamlConfigApiResponse {
  config?: TenantSamlConfigView;
  data?: { config?: TenantSamlConfigView };
}

interface SamlAuthnPreviewResponse {
  redirectUrl?: string;
  data?: { redirectUrl?: string };
}

interface SamlFormDraft {
  idpName: string;
  idpEntityId: string;
  idpSsoUrl: string;
  idpSloUrl: string;
  idpCertificatePem: string;
  allowedDomainsText: string;
  autoProvisionRole: string;
  enabled: boolean;
}

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export default function SamlSsoTab() {
  const qc = useQueryClient();

  const { data: config, isLoading } = useQuery<TenantSamlConfigView | null>({
    queryKey: ["tenant-saml-sso-config"],
    queryFn: async () => {
      const res = await api.get<SamlConfigApiResponse>("/api/v1/saml/config");
      return res?.config ?? res?.data?.config ?? null;
    },
  });

  const [draft, setDraft] = useState<Partial<SamlFormDraft>>({});
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const idpName = draft.idpName ?? config?.idpName ?? "";
  const idpEntityId = draft.idpEntityId ?? config?.idpEntityId ?? "";
  const idpSsoUrl = draft.idpSsoUrl ?? config?.idpSsoUrl ?? "";
  const idpSloUrl = draft.idpSloUrl ?? config?.idpSloUrl ?? "";
  const idpCertificatePem = draft.idpCertificatePem ?? config?.idpCertificatePem ?? "";
  const allowedDomainsText =
    draft.allowedDomainsText ?? (config?.allowedDomains || []).join(", ");
  const autoProvisionRole = draft.autoProvisionRole ?? config?.autoProvisionRole ?? "employee";
  const enabled = draft.enabled ?? Boolean(config?.enabled);

  const updateDraft = <K extends keyof SamlFormDraft>(field: K, value: SamlFormDraft[K]) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      return await api.put<SamlConfigApiResponse>("/api/v1/saml/config", {
        idpName: idpName.trim(),
        idpEntityId: idpEntityId.trim(),
        idpSsoUrl: idpSsoUrl.trim(),
        idpSloUrl: idpSloUrl.trim(),
        idpCertificatePem: idpCertificatePem.trim(),
        allowedDomains: allowedDomainsText,
        autoProvisionRole: autoProvisionRole.trim() || "employee",
        enabled,
      });
    },
    onSuccess: () => {
      setDraft({});
      toast.success("SAML 2.0 Identity Provider configuration saved and audited.");
      qc.invalidateQueries({ queryKey: ["tenant-saml-sso-config"] });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to save SAML 2.0 IdP configuration."));
    },
  });

  const previewMutation = useMutation({
    mutationFn: async () => {
      return await api.post<SamlAuthnPreviewResponse>("/api/v1/saml/authn-preview", {
        relayState: "/hr/dashboard",
      });
    },
    onSuccess: (res) => {
      const url = res?.redirectUrl || res?.data?.redirectUrl || null;
      setPreviewUrl(url);
      toast.success("Generated SAML 2.0 AuthnRequest preview URL.");
    },
    onError: (err: unknown) => {
      toast.error(
        getErrorMessage(err, "Save an HTTPS IdP SSO URL first to preview AuthnRequest.")
      );
    },
  });

  const copyValue = (val: string, label: string) => {
    if (!val) return;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(val).then(
        () => toast.success(`${label} copied to clipboard.`),
        () => toast.error("Failed to copy to clipboard.")
      );
    }
  };

  const handleDownloadSpMetadata = async () => {
    try {
      const base = API_BASE || "/api";
      const resp = await fetch(`${base}/v1/saml/sp-metadata`, {
        method: "GET",
        credentials: "include",
      });
      if (!resp.ok) throw new Error(`Failed to download SP metadata (HTTP ${resp.status})`);
      const blob = await resp.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "masterhrms-sp-metadata.xml";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success("MasterHRMS SP Metadata XML downloaded.");
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Failed to download SP Metadata XML."));
    }
  };

  if (isLoading) {
    return (
      <Card className="border border-border/80">
        <CardContent className="p-8 flex items-center justify-center gap-2 text-base text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
          Loading Enterprise SAML 2.0 SSO configuration...
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6" data-testid="saml-sso-settings-panel">
      {/* Honest Fail-Closed ACS Verifier Notice */}
      <div
        role="status"
        data-testid="saml-acs-fail-closed-banner"
        className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950/35 dark:text-amber-100 flex items-start gap-3"
      >
        <ShieldAlert className="size-5 text-amber-800 dark:text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold">ACS Assertion Verification Is Strictly Fail-Closed</h3>
            <Badge
              variant="outline"
              className="border-amber-700/40 bg-amber-100 text-amber-950 dark:bg-amber-900/50 dark:text-amber-100 font-semibold"
            >
              XMLDSig Package Approval Pending
            </Badge>
          </div>
          <p className="text-sm leading-relaxed">
            You can configure your Okta, Microsoft Entra ID, or JumpCloud metadata and download MasterHRMS Service Provider
            XML right now. The ACS callback endpoint strictly rejects unsigned assertions and blocks live session creation
            until cryptographic XMLDSig verification (<code>@node-saml/node-saml</code>) is approved and enabled.
          </p>
        </div>
      </div>

      {/* Section 1: Service Provider (MasterHRMS) Details & Metadata Download */}
      <Card className="border border-border/80">
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <ShieldCheck className="size-5 text-primary" />
                MasterHRMS Service Provider (SP) Details
              </CardTitle>
              <CardDescription className="text-sm mt-1">
                Provide these values or upload the SP Metadata XML into Microsoft Entra ID or Okta.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 gap-2 self-start sm:self-auto"
              onClick={handleDownloadSpMetadata}
              data-testid="download-sp-metadata-btn"
            >
              <Download className="size-4" />
              Download SP Metadata XML
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <Label htmlFor="saml-sp-entity-id" className="text-sm font-semibold">
                SP Entity ID (Audience URI)
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  id="saml-sp-entity-id"
                  readOnly
                  value={config?.spEntityId || ""}
                  className="min-h-11 text-base font-mono"
                />
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 min-w-11 shrink-0"
                  aria-label="Copy SP Entity ID"
                  onClick={() => copyValue(config?.spEntityId || "", "SP Entity ID")}
                >
                  <Copy className="size-4" />
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="saml-acs-url" className="text-sm font-semibold">
                Assertion Consumer Service (ACS) URL
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  id="saml-acs-url"
                  readOnly
                  value={config?.acsUrl || ""}
                  className="min-h-11 text-base font-mono"
                />
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 min-w-11 shrink-0"
                  aria-label="Copy ACS URL"
                  onClick={() => copyValue(config?.acsUrl || "", "ACS Callback URL")}
                >
                  <Copy className="size-4" />
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Section 2: Identity Provider (IdP) Configuration Form */}
      <Card className="border border-border/80">
        <CardHeader className="pb-4">
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <KeyRound className="size-5 text-primary" />
            Identity Provider (IdP) Metadata &amp; X.509 Certificate
          </CardTitle>
          <CardDescription className="text-sm mt-1">
            All IdP URLs require HTTPS and X.509 certificates are cryptographically parsed before saving.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <Label htmlFor="saml-idp-name" className="text-sm font-semibold">
                  Identity Provider Name
                </Label>
                <Input
                  id="saml-idp-name"
                  value={idpName}
                  onChange={(e) => updateDraft("idpName", e.target.value)}
                  placeholder="e.g. Microsoft Entra ID / Okta Corporate"
                  className="min-h-11 text-base"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="saml-idp-entity-id" className="text-sm font-semibold">
                  IdP Entity ID / Issuer URI
                </Label>
                <Input
                  id="saml-idp-entity-id"
                  value={idpEntityId}
                  onChange={(e) => updateDraft("idpEntityId", e.target.value)}
                  placeholder="https://sts.windows.net/<tenant-guid>/"
                  className="min-h-11 text-base"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="saml-idp-sso-url" className="text-sm font-semibold">
                  IdP Single Sign-On (SSO) URL (HTTPS)
                </Label>
                <Input
                  id="saml-idp-sso-url"
                  type="url"
                  value={idpSsoUrl}
                  onChange={(e) => updateDraft("idpSsoUrl", e.target.value)}
                  placeholder="https://login.microsoftonline.com/<tenant-guid>/saml2"
                  className="min-h-11 text-base"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="saml-idp-slo-url" className="text-sm font-semibold">
                  IdP Single Logout (SLO) URL <span className="font-normal text-muted-foreground">(Optional)</span>
                </Label>
                <Input
                  id="saml-idp-slo-url"
                  type="url"
                  value={idpSloUrl}
                  onChange={(e) => updateDraft("idpSloUrl", e.target.value)}
                  placeholder="https://login.microsoftonline.com/<tenant-guid>/saml2"
                  className="min-h-11 text-base"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="saml-allowed-domains" className="text-sm font-semibold">
                  Allowed Corporate Email Domains
                </Label>
                <Input
                  id="saml-allowed-domains"
                  value={allowedDomainsText}
                  onChange={(e) => updateDraft("allowedDomainsText", e.target.value)}
                  placeholder="company.com, subsidiary.in"
                  className="min-h-11 text-base"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="saml-default-role" className="text-sm font-semibold">
                  Default Auto-Provision Role
                </Label>
                <Input
                  id="saml-default-role"
                  value={autoProvisionRole}
                  onChange={(e) => updateDraft("autoProvisionRole", e.target.value)}
                  placeholder="employee"
                  className="min-h-11 text-base"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="saml-idp-cert" className="text-sm font-semibold">
                IdP X.509 Signing Certificate (PEM Format)
              </Label>
              <Textarea
                id="saml-idp-cert"
                rows={5}
                value={idpCertificatePem}
                onChange={(e) => updateDraft("idpCertificatePem", e.target.value)}
                placeholder={"-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----"}
                className="font-mono text-base"
              />
              {config?.certificateSummary?.valid && (
                <div className="rounded-lg border border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30 p-3 text-xs text-emerald-950 dark:text-emerald-100 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className="size-4 text-emerald-700 dark:text-emerald-300" />
                    Verified X.509 Certificate
                  </div>
                  {config.certificateSummary.fingerprint256 && (
                    <p className="font-mono break-all">
                      SHA-256: {config.certificateSummary.fingerprint256}
                    </p>
                  )}
                  {config.certificateSummary.validTo && (
                    <p>Valid Until: {config.certificateSummary.validTo}</p>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 pt-1">
              <input
                id="saml-config-enabled"
                type="checkbox"
                checked={enabled}
                onChange={(e) => updateDraft("enabled", e.target.checked)}
                className="h-5 w-5 rounded border-border"
              />
              <Label htmlFor="saml-config-enabled" className="text-sm font-medium cursor-pointer">
                Mark SAML 2.0 configuration ready for IdP validation (ACS stays fail-closed until XMLDSig verifier is installed)
              </Label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border/70">
              <Button
                type="button"
                variant="outline"
                className="min-h-11 gap-2"
                disabled={previewMutation.isPending || !idpSsoUrl.trim()}
                onClick={() => previewMutation.mutate()}
              >
                {previewMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ExternalLink className="size-4" />
                )}
                Preview AuthnRequest URL
              </Button>

              <Button
                type="submit"
                variant="primary"
                className="min-h-11 px-6 gap-2"
                disabled={saveMutation.isPending}
                data-testid="save-saml-config-btn"
              >
                {saveMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Save SAML Configuration
              </Button>
            </div>

            {previewUrl && (
              <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-1">
                <p className="text-xs font-semibold text-foreground">Generated SAML 2.0 AuthnRequest Preview URL</p>
                <p className="text-xs font-mono break-all text-muted-foreground">{previewUrl}</p>
              </div>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
