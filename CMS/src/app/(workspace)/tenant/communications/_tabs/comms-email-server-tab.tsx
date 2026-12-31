"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { TenantMailSettings } from "@/components/email/tenant-mail-settings";
import { UserEmailAccountsSettings } from "@/components/settings/user-email-accounts-settings";
import { MailPreferencesCard } from "@/components/email/mail-preferences-card";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Mail, Server, UserCheck, Send, Save, Loader2, RefreshCw } from "lucide-react";

export default function CommsEmailServerTab() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const initialSub =
    searchParams?.get("sub") === "smtp"
      ? "smtp"
      : searchParams?.get("sub") === "accounts"
        ? "accounts"
        : "routing";
  const [sub, setSub] = useState<"routing" | "smtp" | "accounts">(initialSub);

  const [smtp, setSmtp] = useState({
    provider: "SMTP",
    driver: "smtp",
    host: "",
    port: "587",
    username: "",
    password: "",
    encryption: "TLS",
    fromAddress: "noreply@masterhrms.com",
    fromName: "MasterHRMS",
  });
  const [testEmailTo, setTestEmailTo] = useState("");

  useEffect(() => {
    const s = searchParams?.get("sub");
    if (s === "smtp" || s === "accounts" || s === "routing") setSub(s);
  }, [searchParams]);

  const {
    data: settingsData,
    isLoading: isSettingsLoading,
    isError: isSettingsError,
    error: settingsError,
    refetch: refetchSettings,
  } = useQuery({
    queryKey: ["tenant-system-settings", "email-server"],
    queryFn: async () => {
      const res: any = await api.get("/workspace/system-settings");
      return res?.data?.settings || res?.settings || res?.data || {};
    },
    enabled: sub === "smtp",
    staleTime: 30_000,
  });

  const isSmtpBlocked = isSettingsLoading || isSettingsError || !settingsData;

  useEffect(() => {
    if (settingsData?.email) {
      setSmtp((prev) => ({ ...prev, ...settingsData.email }));
    }
  }, [settingsData]);

  const saveSmtpMutation = useMutation({
    mutationFn: () => api.put("/workspace/system-settings/email", smtp),
    onSuccess: () => {
      toast.success("Workspace SMTP / mail transport settings saved.");
      queryClient.invalidateQueries({ queryKey: ["tenant-system-settings"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to save SMTP settings.");
    },
  });

  const testSmtpMutation = useMutation({
    mutationFn: () => {
      if (!testEmailTo.trim() || !testEmailTo.includes("@")) {
        throw new Error("Enter a valid recipient email for the test message.");
      }
      return api.post("/workspace/system-settings/test-email", {
        toEmail: testEmailTo.trim(),
        smtp,
      });
    },
    onSuccess: (res: any) => {
      toast.success(res?.message || "Test email dispatched successfully.");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Test email failed.");
    },
  });

  return (
    <div className="space-y-4">
      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border/80 bg-muted/25 p-1">
        <button
          type="button"
          onClick={() => setSub("routing")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            sub === "routing"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Mail className="h-3.5 w-3.5" /> Default Sender, Routing &amp; Delivery Logs
        </button>
        <button
          type="button"
          onClick={() => setSub("smtp")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            sub === "smtp"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Server className="h-3.5 w-3.5" /> Custom SMTP / Transport Server
        </button>
        <button
          type="button"
          onClick={() => setSub("accounts")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            sub === "accounts"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <UserCheck className="h-3.5 w-3.5" /> Connected Mailboxes (OAuth / IMAP)
        </button>
      </div>

      {sub === "routing" && <TenantMailSettings />}

      {sub === "smtp" && (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-bold">Workspace Outbound Mail Server (SMTP)</CardTitle>
              <CardDescription className="text-xs">
                Configure custom SMTP, Amazon SES, or SendGrid relay credentials for automated HR and payroll emails.
              </CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              disabled={saveSmtpMutation.isPending || isSmtpBlocked}
              onClick={() => saveSmtpMutation.mutate()}
              className="text-xs gap-1.5 min-h-11"
            >
              <Save className="h-3.5 w-3.5" />
              {saveSmtpMutation.isPending ? "Saving..." : "Save Mail Server"}
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {isSettingsLoading ? (
              <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                <span>Loading workspace SMTP configuration...</span>
              </div>
            ) : isSettingsError ? (
              <Alert variant="danger">
                <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                  <AlertDescription className="text-xs">
                    {(settingsError as any)?.message ||
                      "Unable to load existing SMTP settings. Editing is disabled to prevent overwriting live mail configuration."}
                  </AlertDescription>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => refetchSettings()}
                    className="gap-1.5 min-h-11"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Retry
                  </Button>
                </div>
              </Alert>
            ) : (
            <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Provider</Label>
                <Select
                  value={smtp.provider}
                  onValueChange={(v) => setSmtp((p) => ({ ...p, provider: v }))}
                >
                  <SelectTrigger className="text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SMTP">Custom SMTP</SelectItem>
                    <SelectItem value="SES">Amazon SES</SelectItem>
                    <SelectItem value="SendGrid">SendGrid</SelectItem>
                    <SelectItem value="Mailgun">Mailgun</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">SMTP Host</Label>
                <Input
                  value={smtp.host}
                  onChange={(e) => setSmtp((p) => ({ ...p, host: e.target.value }))}
                  placeholder="smtp.office365.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Port &amp; Encryption</Label>
                <div className="flex gap-2">
                  <Input
                    value={smtp.port}
                    onChange={(e) => setSmtp((p) => ({ ...p, port: e.target.value }))}
                    placeholder="587"
                    className="w-24"
                  />
                  <Select
                    value={smtp.encryption}
                    onValueChange={(v) => setSmtp((p) => ({ ...p, encryption: v }))}
                  >
                    <SelectTrigger className="text-xs flex-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TLS">TLS / STARTTLS</SelectItem>
                      <SelectItem value="SSL">SSL</SelectItem>
                      <SelectItem value="NONE">None</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Username</Label>
                <Input
                  value={smtp.username}
                  onChange={(e) => setSmtp((p) => ({ ...p, username: e.target.value }))}
                  placeholder="apikey or user@domain.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Password / App Key</Label>
                <Input
                  type="password"
                  value={smtp.password}
                  onChange={(e) => setSmtp((p) => ({ ...p, password: e.target.value }))}
                  placeholder="••••••••••••"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">From Address</Label>
                <Input
                  type="email"
                  value={smtp.fromAddress}
                  onChange={(e) => setSmtp((p) => ({ ...p, fromAddress: e.target.value }))}
                  placeholder="hr@company.com"
                />
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <Label className="text-xs font-semibold">From Display Name</Label>
                <Input
                  value={smtp.fromName}
                  onChange={(e) => setSmtp((p) => ({ ...p, fromName: e.target.value }))}
                  placeholder="Acme HR Team"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-2 border-t border-border/70 pt-4">
              <div className="space-y-1.5 flex-1 min-w-[220px]">
                <Label className="text-xs font-semibold">Send Test Email</Label>
                <Input
                  type="email"
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  placeholder="admin@company.com"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={testSmtpMutation.isPending || isSmtpBlocked}
                onClick={() => testSmtpMutation.mutate()}
                className="text-xs gap-1.5 min-h-11"
              >
                <Send className="h-3.5 w-3.5" />
                {testSmtpMutation.isPending ? "Sending..." : "Send Test Message"}
              </Button>
            </div>
            </>
            )}
          </CardContent>
        </Card>
      )}

      {sub === "accounts" && (
        <div className="space-y-5">
          <UserEmailAccountsSettings />
          <MailPreferencesCard />
        </div>
      )}
    </div>
  );
}
