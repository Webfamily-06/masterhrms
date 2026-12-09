"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { getCanonicalPublicOrigin } from "@/lib/platform-domain";
import { Link } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { WhatsAppEmbeddedSignupPlugin } from "@/components/whatsapp/WhatsAppEmbeddedSignupPlugin";
import { toast } from "sonner";

const QUICK_COMMANDS = [
  "MENU",
  "LEAVE BALANCE",
  "APPLY LEAVE 1 CL Personal errand",
  "ATTENDANCE",
  "PAYSLIP",
  "FORM 130",
  "TICKET Need salary certificate",
  "PENDING APPROVALS",
];

export default function HrWhatsappBotPage() {
  const queryClient = useQueryClient();
  const [provider, setProvider] = useState("sandbox_whatsapp_v1");
  const [displayPhone, setDisplayPhone] = useState("");
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [verifyToken, setVerifyToken] = useState("masterhrms-wa-verify");
  const [isActive, setIsActive] = useState(true);

  // Simulator state
  const [simEmployeeId, setSimEmployeeId] = useState("");
  const [simMessage, setSimMessage] = useState("");
  const [simReply, setSimReply] = useState<any>(null);

  const { data: overviewRes, isLoading, error, refetch } = useQuery<any>({
    queryKey: ["hr-whatsapp-bot-overview"],
    queryFn: async () => {
      const res: any = await api.get("/hr/whatsapp-bot/overview");
      return res?.data || res || {};
    },
    retry: false,
  });

  const errCode = (error as any)?.code || (error as any)?.data?.code;
  const addonLocked = errCode === "ADDON_REQUIRED" || errCode === "ADDON_EXPIRED_READ_ONLY";
  const config = overviewRes?.config || null;
  const stats = overviewRes?.stats || { totalConversations: 0, processedCount: 0, leaveActions: 0, ticketsCreated: 0 };
  const logs: any[] = Array.isArray(overviewRes?.logs) ? overviewRes.logs : [];
  const employees: any[] = Array.isArray(overviewRes?.employees) ? overviewRes.employees : [];
  const webhookPath = overviewRes?.webhookUrlPath || "/api/public/whatsapp-ess/webhook";
  const fullWebhookUrl = overviewRes?.webhookUrl || `${getCanonicalPublicOrigin()}${webhookPath}`;

  useEffect(() => {
    if (config) {
      setProvider(config.provider || "sandbox_whatsapp_v1");
      setDisplayPhone(config.displayPhone || "");
      setPhoneNumberId(config.phoneNumberId || "");
      setVerifyToken(config.verifyToken || "masterhrms-wa-verify");
      setIsActive(config.isActive !== false);
    }
  }, [config]);

  useEffect(() => {
    if (!simEmployeeId && employees.length > 0) {
      setSimEmployeeId(employees[0].id);
    }
  }, [employees, simEmployeeId]);

  const saveConfigMut = useMutation({
    mutationFn: async () =>
      api.put("/hr/whatsapp-bot/config", {
        provider,
        displayPhone: displayPhone.trim(),
        phoneNumberId: phoneNumberId.trim() || undefined,
        verifyToken: verifyToken.trim(),
        isActive,
      }),
    onSuccess: () => {
      toast.success("WhatsApp Bot gateway settings saved.");
      queryClient.invalidateQueries({ queryKey: ["hr-whatsapp-bot-overview"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save bot config."),
  });

  const simulateMut = useMutation({
    mutationFn: async (msgOverride?: string) =>
      api.post("/hr/whatsapp-bot/simulate", {
        employeeId: simEmployeeId,
        message: (msgOverride ?? simMessage).trim(),
      }),
    onSuccess: (res: any) => {
      const data = res?.data || res || {};
      setSimReply(data);
      setSimMessage("");
      if (data.executionStatus && data.executionStatus !== "processed") {
        toast.warning(`Bot responded with status: ${data.executionStatus}`);
      } else {
        toast.success(`Executed intent: ${data.parsedIntent}`);
      }
      queryClient.invalidateQueries({ queryKey: ["hr-whatsapp-bot-overview"] });
    },
    onError: (err: any) => toast.error(err?.message || "Simulation failed."),
  });

  const handleSaveConfigSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyToken.trim().length < 6) {
      toast.error("Verify token must be at least 6 characters.");
      return;
    }
    if (provider !== "sandbox_whatsapp_v1" && !phoneNumberId.trim()) {
      toast.error("Phone Number ID is required for live BSP / Meta Cloud API providers.");
      return;
    }
    saveConfigMut.mutate();
  };

  const copyWebhookPath = async () => {
    try {
      await navigator.clipboard.writeText(fullWebhookUrl);
      toast.success("Production Webhook URL copied to clipboard.");
    } catch {
      toast.error("Unable to copy webhook URL.");
    }
  };

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <PageHeader
        title="WhatsApp Self-Service Bot Console"
        description="Configure Meta Cloud API / BSP webhooks and test conversational leave, attendance, payslip, Form 130, helpdesk, and manager approval flows."
      />

      {addonLocked ? (
        <Alert variant="ghost-warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
            <div className="flex items-start gap-2.5">
              <i className="ph ph-lock-key text-lg mt-0.5" />
              <div>
                <p className="font-semibold">WhatsApp Self-Service Bot Add-on Required</p>
                <p className="text-xs opacity-90">
                  Activate the <code>whatsapp-ess-bot</code> add-on from the App Marketplace to enable conversational HR self-service and manager WhatsApp approvals.
                </p>
              </div>
            </div>
            <Link href="/tenant/addon">
              <Button variant="primary" size="sm">
                <i className="ph ph-storefront mr-1.5" />
                Open Marketplace
              </Button>
            </Link>
          </div>
        </Alert>
      ) : (
        <>
          {error && (
            <Alert variant="ghost-danger">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
                <span className="text-xs">{(error as any)?.message || "Failed to load WhatsApp bot console."}</span>
                <Button size="xs" variant="outline" onClick={() => refetch()}>Retry</Button>
              </div>
            </Alert>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Conversations</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{stats.totalConversations}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{stats.processedCount} fulfilled automatically</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                  <i className="ph ph-whatsapp-logo text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Leave &amp; Approvals</p>
                  <p className="text-2xl font-bold text-primary mt-1">{stats.leaveActions}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Applied or approved via chat</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <i className="ph ph-calendar-check text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Tickets Logged</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{stats.ticketsCreated}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Auto-routed to Helpdesk</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center">
                  <i className="ph ph-lifebuoy text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Gateway Mode</p>
                  <p className="text-sm font-bold text-foreground mt-1.5 font-mono">
                    {config?.provider || "sandbox_whatsapp_v1"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {config?.isActive !== false ? "Active & Listening" : "Paused"}
                  </p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
                  <i className="ph ph-webhooks-logo text-xl" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Meta Embedded Signup Tenant Onboarding Plugin */}
          <WhatsAppEmbeddedSignupPlugin
            compact
            onConnectionChange={() => {
              queryClient.invalidateQueries({ queryKey: ["hr-whatsapp-bot-overview"] });
            }}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left: Live Sandbox Simulator */}
            <Card className="lg:col-span-7 border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="text-base font-semibold">Live WhatsApp ESS Sandbox Simulator</CardTitle>
                <CardDescription className="text-xs">
                  Test real database-backed WhatsApp commands as any employee or reporting manager without waiting for Meta BSP approval.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="text-xs font-medium block mb-1">Simulate Inbound Message As Employee</label>
                  <select
                    value={simEmployeeId}
                    onChange={(e) => setSimEmployeeId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  >
                    {employees.length === 0 ? (
                      <option value="">No active employees found</option>
                    ) : (
                      employees.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.employeeCode} — {e.firstName} {e.lastName} ({e.phone || "No phone"})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_COMMANDS.map((cmd) => (
                    <button
                      key={cmd}
                      type="button"
                      disabled={!simEmployeeId || simulateMut.isPending}
                      onClick={() => simulateMut.mutate(cmd)}
                      className="px-2.5 py-1 text-[11px] font-mono rounded-md border border-border bg-muted/40 hover:bg-primary/10 hover:text-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    value={simMessage}
                    maxLength={500}
                    onChange={(e) => setSimMessage(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && simMessage.trim() && simEmployeeId && !simulateMut.isPending) {
                        simulateMut.mutate(undefined);
                      }
                    }}
                    placeholder="Type WhatsApp command (e.g., LEAVE BALANCE or APPROVE A1B2C3D4)..."
                    className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                  <Button
                    variant="primary"
                    disabled={!simEmployeeId || !simMessage.trim() || simulateMut.isPending}
                    onClick={() => simulateMut.mutate(undefined)}
                  >
                    <i className="ph ph-paper-plane-right mr-1.5" />
                    {simulateMut.isPending ? "Sending..." : "Send"}
                  </Button>
                </div>

                {simReply && (
                  <div className="p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/20 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-emerald-700">Bot Reply</span>
                      <Badge variant={simReply.executionStatus === "processed" ? "success" : "warning"}>
                        Intent: {simReply.parsedIntent}
                      </Badge>
                    </div>
                    <pre className="text-xs whitespace-pre-wrap font-sans text-foreground leading-relaxed">
                      {simReply.replyText}
                    </pre>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Right: Meta Cloud API / BSP Gateway Config */}
            <Card className="lg:col-span-5 border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="text-base font-semibold">BSP / Meta Cloud Webhook Settings</CardTitle>
                <CardDescription className="text-xs">
                  Plug in Meta WhatsApp Cloud API, Gupshup, Interakt, or Twilio credentials whenever ready.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveConfigSubmit} className="space-y-3">
                  <div>
                    <label className="text-xs font-medium block mb-1">Provider Adapter</label>
                    <select
                      value={provider}
                      onChange={(e) => setProvider(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                    >
                      <option value="sandbox_whatsapp_v1">Built-in Sandbox Adapter (sandbox_whatsapp_v1)</option>
                      <option value="meta_cloud_api">Meta WhatsApp Cloud API</option>
                      <option value="gupshup">Gupshup BSP</option>
                      <option value="interakt">Interakt BSP</option>
                      <option value="twilio">Twilio WhatsApp Business</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium block mb-1">Production Webhook Callback URL (.env Configured)</label>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs font-mono text-muted-foreground break-all">
                        {fullWebhookUrl}
                      </div>
                      <Button type="button" size="xs" variant="outline" onClick={copyWebhookPath}>
                        <i className="ph ph-copy mr-1" />Copy
                      </Button>
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-medium block mb-1">Display Bot Phone</label>
                    <input
                      maxLength={40}
                      value={displayPhone}
                      onChange={(e) => setDisplayPhone(e.target.value)}
                      placeholder="+91 90000 12345"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-xs font-medium block mb-1">
                        Phone Number ID {provider !== "sandbox_whatsapp_v1" && "*"}
                      </label>
                      <input
                        required={provider !== "sandbox_whatsapp_v1"}
                        value={phoneNumberId}
                        onChange={(e) => setPhoneNumberId(e.target.value)}
                        placeholder="Meta Phone ID"
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium block mb-1">Verify Token *</label>
                      <input
                        required
                        minLength={6}
                        value={verifyToken}
                        onChange={(e) => setVerifyToken(e.target.value)}
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs pt-1">
                    <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
                    Enable automated inbound webhook replies
                  </label>
                  <Button type="submit" variant="primary" size="sm" disabled={saveConfigMut.isPending}>
                    <i className="ph ph-floppy-disk mr-1.5" />
                    {saveConfigMut.isPending ? "Saving..." : "Save Bot Configuration"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          {/* Audit Transcript Log */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Recent WhatsApp Bot Audit Log</CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <p className="text-xs text-muted-foreground text-center py-6">Loading logs...</p>
              ) : logs.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">
                  No WhatsApp bot sessions logged yet. Run a command in the Simulator above.
                </p>
              ) : (
                <div className="overflow-x-auto border border-border/80 rounded-lg">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border/80">
                        <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Employee</th>
                        <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Inbound Message</th>
                        <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Intent</th>
                        <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Status</th>
                        <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {logs.slice(0, 25).map((l) => (
                        <tr key={l.id} className="border-b border-border/60 hover:bg-muted/40">
                          <td className="p-3 font-medium text-foreground">
                            {l.employee ? `${l.employee.firstName} ${l.employee.lastName}` : l.fromPhone}
                          </td>
                          <td className="p-3 font-mono text-foreground max-w-xs truncate">{l.rawMessage}</td>
                          <td className="p-3"><Badge variant="soft">{l.parsedIntent}</Badge></td>
                          <td className="p-3">
                            <Badge variant={l.executionStatus === "processed" ? "success" : "warning"}>
                              {l.executionStatus}
                            </Badge>
                          </td>
                          <td className="p-3 text-muted-foreground">
                            {new Date(l.createdAt).toLocaleString("en-IN")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
