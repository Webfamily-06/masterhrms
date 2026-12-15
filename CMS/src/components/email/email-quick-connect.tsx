"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
  ChevronDown,
  ChevronUp,
  Info,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Link } from "@/lib/router-compat";
import {
  EMAIL_PROVIDER_PRESETS,
  ZOHO_MAIL_REGIONS,
  resolveProviderPresetSettings,
  type EmailProviderPresetKey,
  type ZohoRegionKey,
} from "@/lib/email-provider-presets";
import { MailProviderIcon } from "./mail-provider-icon";

const PRIMARY_CARDS: Array<{
  key: EmailProviderPresetKey;
  accentClass: string;
}> = [
  { key: "gmail", accentClass: "border-rose-500/30 hover:border-rose-500/60" },
  { key: "zoho", accentClass: "border-amber-500/30 hover:border-amber-500/60" },
  { key: "outlook", accentClass: "border-sky-500/30 hover:border-sky-500/60" },
  { key: "godaddy", accentClass: "border-teal-500/30 hover:border-teal-500/60" },
  { key: "hostinger", accentClass: "border-purple-500/30 hover:border-purple-500/60" },
  { key: "yahoo", accentClass: "border-violet-500/30 hover:border-violet-500/60" },
  { key: "icloud", accentClass: "border-cyan-500/30 hover:border-cyan-500/60" },
  { key: "manual_imap", accentClass: "border-emerald-500/30 hover:border-emerald-500/60" },
  { key: "manual_pop", accentClass: "border-indigo-500/30 hover:border-indigo-500/60" },
];

export function EmailQuickConnect({
  onConnected,
  compact = false,
}: {
  onConnected?: (account: any) => void;
  compact?: boolean;
}) {
  const [selectedPreset, setSelectedPreset] = useState<EmailProviderPresetKey>("gmail");
  const [zohoRegion, setZohoRegion] = useState<ZohoRegionKey>("in");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);

  const [showServerDetails, setShowServerDetails] = useState(false);
  const [useSeparateSmtpCreds, setUseSeparateSmtpCreds] = useState(false);

  const [incomingProtocol, setIncomingProtocol] = useState<"IMAP" | "POP3">("IMAP");
  const [incomingHost, setIncomingHost] = useState("imap.gmail.com");
  const [incomingPort, setIncomingPort] = useState(993);
  const [incomingSecurity, setIncomingSecurity] = useState<string>("SSL/TLS");
  const [username, setUsername] = useState("");

  const [smtpHost, setSmtpHost] = useState("smtp.gmail.com");
  const [smtpPort, setSmtpPort] = useState(465);
  const [smtpSecurity, setSmtpSecurity] = useState<string>("SSL/TLS");
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpPassword, setSmtpPassword] = useState("");

  const [isConnecting, setIsConnecting] = useState(false);
  const [isOAuthRedirecting, setIsOAuthRedirecting] = useState(false);

  const { data: oauthAvailability } = useQuery<
    Record<string, { enabled: boolean; configured: boolean; ready: boolean; region?: string }>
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
    staleTime: 60_000,
  });

  const presetMeta = EMAIL_PROVIDER_PRESETS[selectedPreset];
  const oauthKey = presetMeta.oauthProvider;
  const isOAuthReady = Boolean(oauthKey && oauthAvailability?.[oauthKey]?.ready);

  const handleOAuthConnect = async () => {
    if (!oauthKey) return;
    setIsOAuthRedirecting(true);
    try {
      const res: any = await api.post(`/user/email-accounts/oauth/${oauthKey}/authorize`, {
        zohoRegion: selectedPreset === "zoho" ? zohoRegion : undefined,
        returnOrigin: typeof window !== "undefined" ? window.location.origin : undefined,
        returnPath: typeof window !== "undefined" ? window.location.pathname : "/email",
      });
      if (res?.url) {
        window.location.href = res.url;
        return;
      }
      toast.error(res?.error || "Could not start OAuth sign-in");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to initialize OAuth connection");
    } finally {
      setIsOAuthRedirecting(false);
    }
  };

  const handleSelectPreset = (key: EmailProviderPresetKey) => {
    setSelectedPreset(key);
    const meta = EMAIL_PROVIDER_PRESETS[key];
    const resolved = resolveProviderPresetSettings(key, {
      protocol: meta.incomingProtocol,
      zohoRegion,
    });
    setIncomingProtocol(resolved.incomingProtocol);
    setIncomingHost(resolved.incomingHost);
    setIncomingPort(resolved.incomingPort);
    setIncomingSecurity(resolved.incomingSecurity);
    setSmtpHost(resolved.smtpHost);
    setSmtpPort(resolved.smtpPort);
    setSmtpSecurity(resolved.smtpSecurity);
    setShowServerDetails(meta.isManual);
  };

  const handleProtocolSwitch = (proto: "IMAP" | "POP3") => {
    const resolved = resolveProviderPresetSettings(selectedPreset, {
      protocol: proto,
      zohoRegion,
    });
    setIncomingProtocol(proto);
    setIncomingPort(resolved.incomingPort);
    if (!presetMeta.isManual && resolved.incomingHost) {
      setIncomingHost(resolved.incomingHost);
    }
  };

  const handleZohoRegionSwitch = (region: ZohoRegionKey) => {
    setZohoRegion(region);
    if (selectedPreset === "zoho") {
      const resolved = resolveProviderPresetSettings("zoho", {
        protocol: incomingProtocol,
        zohoRegion: region,
      });
      setIncomingHost(resolved.incomingHost);
      setSmtpHost(resolved.smtpHost);
    }
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      toast.error("Please enter a valid email address.");
      return;
    }
    if (!incomingHost.trim() || !smtpHost.trim()) {
      toast.error("Incoming mail host and SMTP host are required.");
      setShowServerDetails(true);
      return;
    }
    if (!password.trim()) {
      toast.error(`Please enter your ${presetMeta.passwordLabel}.`);
      return;
    }

    setIsConnecting(true);
    try {
      const finalUsername = username.trim() || trimmedEmail;
      const finalSmtpUser = useSeparateSmtpCreds && smtpUser.trim() ? smtpUser.trim() : finalUsername;
      const finalSmtpPassword =
        useSeparateSmtpCreds && smtpPassword.trim() ? smtpPassword : password;

      const created: any = await api.post("/user/email-accounts", {
        email: trimmedEmail,
        displayName: displayName.trim() || `${presetMeta.title} (${trimmedEmail})`,
        fromName: displayName.trim() || trimmedEmail.split("@")[0],
        username: finalUsername,
        incomingProtocol,
        incomingHost: incomingHost.trim(),
        incomingPort: Number(incomingPort) || (incomingProtocol === "POP3" ? 995 : 993),
        incomingSecurity,
        incomingPassword: password,
        smtpHost: smtpHost.trim(),
        smtpPort: Number(smtpPort) || 465,
        smtpSecurity,
        smtpUser: finalSmtpUser,
        smtpPassword: finalSmtpPassword,
        isDefault: true,
      });

      const accountObj = created?.data || created;
      const accId = accountObj?.id;

      // Immediately verify Incoming & Outgoing connectivity so the user knows right away
      if (accId) {
        const [inRes, outRes] = await Promise.all([
          api.post(`/user/email-accounts/${accId}/test-incoming`).catch((err) => ({ success: false, message: err?.message })),
          api.post(`/user/email-accounts/${accId}/test-outgoing`).catch((err) => ({ success: false, message: err?.message })),
        ]);

        const inOk = Boolean((inRes as any)?.success);
        const outOk = Boolean((outRes as any)?.success);

        if (inOk && outOk) {
          toast.success(`${trimmedEmail} connected & verified (${incomingProtocol} + SMTP)!`);
        } else if (inOk || outOk) {
          toast.warning(
            `${trimmedEmail} saved. Partial verification: ${!inOk ? `${incomingProtocol}: ${(inRes as any)?.message || "check host/password"}` : ""} ${!outOk ? `SMTP: ${(outRes as any)?.message || "check SMTP"}` : ""}`.trim()
          );
        } else {
          toast.warning(
            `${trimmedEmail} saved, but server check returned: ${(inRes as any)?.message || (outRes as any)?.message || "verify app password / host in Settings"}`
          );
        }
      } else {
        toast.success(`${trimmedEmail} added!`);
      }

      onConnected?.(accountObj);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to connect mailbox");
    } finally {
      setIsConnecting(false);
    }
  };

  return (
    <Card className={cn("border shadow-xs", compact && "border-0 shadow-none")}>
      <CardContent className={cn("space-y-6", compact ? "p-1" : "p-6 md:p-8 max-w-4xl mx-auto")}>
        {!compact && (
          <div className="text-center space-y-2 max-w-xl mx-auto">
            <div className="size-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto border border-primary/20">
              <Mail className="size-6" />
            </div>
            <h3 className="text-lg font-bold text-foreground">Connect Your Email Account</h3>
            <p className="text-xs text-muted-foreground">
              Choose Google Mail, Zoho Mail, Outlook Mail, or configure a custom IMAP / POP3 server to sync your inbox and send emails directly from MasterHRMS.
            </p>
          </div>
        )}

        {/* Step 1: One-Click Provider Selection Cards */}
        <div className="space-y-2">
          <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            1. Select Mail Provider or Protocol
          </Label>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {PRIMARY_CARDS.map((card) => {
              const cfg = EMAIL_PROVIDER_PRESETS[card.key];
              const isSelected = selectedPreset === card.key;
              const oauthReady = Boolean(cfg.oauthProvider && oauthAvailability?.[cfg.oauthProvider]?.ready);
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => handleSelectPreset(card.key)}
                  className={cn(
                    "text-left rounded-xl border p-3 transition-all cursor-pointer flex flex-col justify-between gap-2",
                    isSelected
                      ? "border-primary bg-primary/5 ring-2 ring-primary/20 shadow-xs"
                      : cn("bg-card hover:bg-muted/40", card.accentClass)
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="size-8 rounded-lg bg-background border border-border/70 flex items-center justify-center shrink-0 shadow-2xs">
                      <MailProviderIcon provider={card.key} size={20} />
                    </span>
                    <div className="flex items-center gap-1">
                      {oauthReady && (
                        <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-emerald-500/30 text-emerald-600 bg-emerald-500/10">
                          OAuth
                        </Badge>
                      )}
                      {isSelected && <CheckCircle2 className="size-4 text-primary shrink-0" />}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-foreground">{cfg.title}</p>
                    <p className="text-[10px] text-muted-foreground leading-snug mt-0.5">{cfg.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Account Credentials & Optional Protocol Overrides */}
        <form onSubmit={handleConnect} className="space-y-4">
          <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MailProviderIcon provider={selectedPreset} size={20} />
                <span className="text-xs font-bold text-foreground">
                  2. {presetMeta.title} Account Credentials
                </span>
                <Badge variant="outline" className="text-[10px] font-mono">
                  {incomingProtocol} + SMTP
                </Badge>
              </div>

              <div className="flex items-center gap-2">
                {selectedPreset === "zoho" && (
                  <Select value={zohoRegion} onValueChange={(v) => handleZohoRegionSwitch(v as ZohoRegionKey)}>
                    <SelectTrigger className="h-7 text-[11px] w-[145px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.values(ZOHO_MAIL_REGIONS).map((reg) => (
                        <SelectItem key={reg.key} value={reg.key} className="text-xs">
                          Zoho {reg.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                {!presetMeta.isManual && (
                  <div className="inline-flex items-center rounded-lg border bg-background p-0.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => handleProtocolSwitch("IMAP")}
                      className={cn(
                        "px-2 py-0.5 rounded cursor-pointer transition-colors",
                        incomingProtocol === "IMAP" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                      )}
                    >
                      IMAP
                    </button>
                    <button
                      type="button"
                      onClick={() => handleProtocolSwitch("POP3")}
                      className={cn(
                        "px-2 py-0.5 rounded cursor-pointer transition-colors",
                        incomingProtocol === "POP3" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                      )}
                    >
                      POP3
                    </button>
                  </div>
                )}
              </div>
            </div>

            {isOAuthReady && oauthKey && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-3.5 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <MailProviderIcon provider={selectedPreset} size={22} className="shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground">
                      1-Click OAuth Enabled by Platform Admin
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Authorize directly with {presetMeta.title} without entering an App Password.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={isOAuthRedirecting}
                  onClick={handleOAuthConnect}
                  className="gap-2 shrink-0 text-xs"
                >
                  {isOAuthRedirecting ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      Redirecting...
                    </>
                  ) : (
                    <>
                      <MailProviderIcon provider={selectedPreset} size={15} />
                      Connect with {presetMeta.title}
                    </>
                  )}
                </Button>
              </div>
            )}

            <div className="flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-[11px] text-muted-foreground">
              <Info className="size-3.5 text-primary shrink-0 mt-0.5" />
              <span>{presetMeta.passwordHint}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Email Address *</Label>
                <Input
                  type="email"
                  required
                  placeholder={
                    selectedPreset === "gmail"
                      ? "you@gmail.com"
                      : selectedPreset === "zoho"
                      ? "you@company.zoho.in or custom domain"
                      : selectedPreset === "outlook"
                      ? "you@company.com / @outlook.com"
                      : "you@domain.com"
                  }
                  value={email}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEmail(val);
                    if (!username || username === email) setUsername(val);
                  }}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">{presetMeta.passwordLabel} *</Label>
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1 cursor-pointer"
                  >
                    {showPass ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
                    {showPass ? "Hide" : "Show"}
                  </button>
                </div>
                <Input
                  type={showPass ? "text" : "password"}
                  required
                  placeholder="Enter password or app password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-9 text-xs font-mono"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs font-semibold">Account Label / Sender Name (Optional)</Label>
                <Input
                  placeholder="e.g., Work Mailbox / HR Desk"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            {/* Expandable Manual / Custom Server Fields */}
            <div>
              <button
                type="button"
                onClick={() => setShowServerDetails((v) => !v)}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
              >
                <Server className="size-3.5" />
                <span>
                  {showServerDetails
                    ? "Hide IMAP / POP3 / SMTP Server Settings"
                    : `Server Settings (${incomingHost || "not set"}:${incomingPort} • ${smtpHost || "not set"}:${smtpPort})`}
                </span>
                {showServerDetails ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
              </button>

              {showServerDetails && (
                <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-border/60 text-xs">
                  <div className="space-y-2 rounded-lg border bg-card p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-foreground">Incoming ({incomingProtocol})</span>
                      <div className="inline-flex gap-1">
                        <Button
                          type="button"
                          size="xs"
                          variant={incomingProtocol === "IMAP" ? "default" : "outline"}
                          onClick={() => handleProtocolSwitch("IMAP")}
                        >
                          IMAP
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant={incomingProtocol === "POP3" ? "default" : "outline"}
                          onClick={() => handleProtocolSwitch("POP3")}
                        >
                          POP3
                        </Button>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="col-span-2 space-y-1">
                        <Label className="text-[11px]">Host *</Label>
                        <Input
                          required
                          placeholder={incomingProtocol === "POP3" ? "pop.domain.com" : "imap.domain.com"}
                          value={incomingHost}
                          onChange={(e) => setIncomingHost(e.target.value)}
                          className="h-8 text-xs font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Port</Label>
                        <Input
                          type="number"
                          value={incomingPort}
                          onChange={(e) => setIncomingPort(Number(e.target.value))}
                          className="h-8 text-xs font-mono"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[11px]">Security</Label>
                        <Select value={incomingSecurity} onValueChange={setIncomingSecurity}>
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="SSL/TLS">SSL / TLS</SelectItem>
                            <SelectItem value="STARTTLS">STARTTLS</SelectItem>
                            <SelectItem value="None">None</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Username</Label>
                        <Input
                          placeholder="Full email or username"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          className="h-8 text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 rounded-lg border bg-card p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-foreground">Outgoing (SMTP)</span>
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useSeparateSmtpCreds}
                          onChange={(e) => setUseSeparateSmtpCreds(e.target.checked)}
                          className="rounded border-border"
                        />
                        Separate SMTP login
                      </label>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="col-span-2 space-y-1">
                        <Label className="text-[11px]">SMTP Host *</Label>
                        <Input
                          required
                          placeholder="smtp.domain.com"
                          value={smtpHost}
                          onChange={(e) => setSmtpHost(e.target.value)}
                          className="h-8 text-xs font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Port</Label>
                        <Input
                          type="number"
                          value={smtpPort}
                          onChange={(e) => setSmtpPort(Number(e.target.value))}
                          className="h-8 text-xs font-mono"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[11px]">Security</Label>
                        <Select value={smtpSecurity} onValueChange={setSmtpSecurity}>
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="SSL/TLS">SSL / TLS</SelectItem>
                            <SelectItem value="STARTTLS">STARTTLS</SelectItem>
                            <SelectItem value="None">None</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      {useSeparateSmtpCreds && (
                        <div className="space-y-1">
                          <Label className="text-[11px]">SMTP User</Label>
                          <Input
                            placeholder="SMTP username"
                            value={smtpUser}
                            onChange={(e) => setSmtpUser(e.target.value)}
                            className="h-8 text-xs"
                          />
                        </div>
                      )}
                    </div>
                    {useSeparateSmtpCreds && (
                      <div className="space-y-1">
                        <Label className="text-[11px]">SMTP Password</Label>
                        <Input
                          type={showPass ? "text" : "password"}
                          placeholder="SMTP password"
                          value={smtpPassword}
                          onChange={(e) => setSmtpPassword(e.target.value)}
                          className="h-8 text-xs font-mono"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <ShieldCheck className="size-4 text-emerald-600 shrink-0" />
              <span>Credentials are encrypted at rest per user and verified before syncing.</span>
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <Link to="/settings/email-accounts">
                <Button type="button" variant="outline" size="sm" className="text-xs gap-1.5">
                  <Settings className="size-3.5" />
                  Advanced Settings
                </Button>
              </Link>
              <Button type="submit" size="sm" disabled={isConnecting} className="text-xs gap-2">
                {isConnecting ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Connecting & Verifying...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-3.5" />
                    Connect & Verify Mailbox
                  </>
                )}
              </Button>
            </div>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
