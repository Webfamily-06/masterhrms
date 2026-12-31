'use client';
import {  createFileRoute  } from "@/src/lib/router-compat";
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { getCanonicalPublicOrigin } from "@/lib/platform-domain";
import { useSession, useCurrentProfile } from "@/lib/session";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { PlanGuard } from "@/components/plan-guard";
import { WhatsAppEmbeddedSignupPlugin } from "@/components/whatsapp/WhatsAppEmbeddedSignupPlugin";
import { toast } from "sonner";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import {
  MessageSquare,
  Plus,
  Send,
  Settings2,
  Trash2,
  CheckCircle2,
  XCircle,
  Loader2,
  Bell,
  Zap,
  FileText,
  Edit2,
  Play,
  Bot,
  Copy,
  RefreshCw,
  Terminal,
  ShieldCheck,
  ArrowRight,
  CornerDownLeft,
} from "lucide-react";



import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";
type WaTemplate = {
  id: string;
  name: string;
  body: string;
  trigger: string;
  enabled: boolean;
  createdAt: string;
};

type BotRule = {
  id: string;
  keyword: string;
  replyText: string;
  action: "reply_text" | "send_payslip" | "send_leave_balance" | "check_in_status";
  enabled: boolean;
};

type WaDeliveryLog = {
  id: string;
  recipient: string;
  phone?: string;
  template?: string;
  trigger?: string;
  status: "delivered" | "failed" | "sent";
  timestamp: string;
  direction?: "inbound" | "outbound";
  messagePreview?: string;
};

const TRIGGERS = [
  "New Employee Onboarding",
  "Payslip Generated",
  "Leave Request Approved",
  "Leave Request Rejected",
  "Biometric Check-in Delayed",
  "Performance Appraisal Completed",
];

const DEFAULT_BOT_RULES: BotRule[] = [
  {
    id: "bot-1",
    keyword: "PAYSLIP",
    replyText: "Here is your latest Payslip for this month! Check your employee portal under Payslips.",
    action: "send_payslip",
    enabled: true,
  },
  {
    id: "bot-2",
    keyword: "LEAVE",
    replyText:
      "Your Leave Balance: Casual: 4 Days | Sick: 6 Days | Earned: 12 Days. Type APPLY LEAVE to initiate.",
    action: "send_leave_balance",
    enabled: true,
  },
  {
    id: "bot-3",
    keyword: "ATTENDANCE",
    replyText: "Today's Clock-in: 09:14 AM (On Time) | Shift Ends: 06:00 PM.",
    action: "check_in_status",
    enabled: true,
  },
  {
    id: "bot-4",
    keyword: "HELP",
    replyText:
      "Master HRMS WhatsApp Assistant! Reply with: \n1. PAYSLIP - Get latest payslip\n2. LEAVE - Check leave balance\n3. ATTENDANCE - Today's check-in status",
    action: "reply_text",
    enabled: true,
  },
];

function WhatsAppAlertsPage() {
  const qc = useQueryClient();
  const { user } = useSession();
  const { data: profile } = useCurrentProfile();
  const tenantId = profile?.tenant_id || "";
  const SLUG = `system-whatsapp-alerts-${tenantId}`;

  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [isBotModalOpen, setIsBotModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<WaTemplate | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [apiPhone, setApiPhone] = useState("");
  const [credsHydrated, setCredsHydrated] = useState(false);
  const [testPhone, setTestPhone] = useState("");
  const [isSendingTest, setIsSendingTest] = useState(false);

  const [simKeyword, setSimKeyword] = useState("PAYSLIP");
  const [simChatHistory, setSimChatHistory] = useState<
    { sender: "user" | "bot"; text: string; time: string }[]
  >([
    {
      sender: "bot",
      text: "Hi! Master HRMS Inbound WhatsApp Bot is Active. Type PAYSLIP, LEAVE, or ATTENDANCE.",
      time: "10:00 AM",
    },
  ]);

  const [templateForm, setTemplateForm] = useState({ name: "", body: "", trigger: TRIGGERS[0] });
  const [botForm, setBotForm] = useState<BotRule>({
    id: "",
    keyword: "",
    replyText: "",
    action: "reply_text",
    enabled: true,
  });

  const {
    data: storeData,
    isError: isStoreError,
    error: storeError,
    refetch: refetchStore,
  } = useQuery({
    queryKey: ["whatsapp-alerts", tenantId],
    enabled: Boolean(profile?.tenant_id),
    queryFn: async () => {
      try {
        const page = await api.get(`/cms/pages/${SLUG}`);
        if (page?.content) {
          const p = page.content;
          return {
            templates: (p.templates || []) as WaTemplate[],
            botRules: (p.botRules || DEFAULT_BOT_RULES) as BotRule[],
            logs: (p.logs || []) as WaDeliveryLog[],
            config: p.config || {},
          };
        }
        return {
          templates: [] as WaTemplate[],
          botRules: DEFAULT_BOT_RULES,
          logs: [] as WaDeliveryLog[],
          config: {},
        };
      } catch (err: any) {
        if (err?.status === 404) {
          return {
            templates: [] as WaTemplate[],
            botRules: DEFAULT_BOT_RULES,
            logs: [] as WaDeliveryLog[],
            config: {},
          };
        }
        throw err;
      }
    },
  });

  const templates = storeData?.templates ?? [];
  const botRules = storeData?.botRules ?? DEFAULT_BOT_RULES;
  const logs = storeData?.logs ?? [];
  const config = storeData?.config ?? {};
  const hasSavedApiKey = Boolean(
    config?.hasApiKey ||
      config?.hasApiToken ||
      config?.apiKey === "[REDACTED]" ||
      (typeof config?.apiKey === "string" && config.apiKey.trim().length > 0)
  );

  useEffect(() => {
    if (!storeData || credsHydrated) return;
    const savedPhone = String(storeData.config?.apiPhone || storeData.config?.phoneNumberId || "").trim();
    if (savedPhone) setApiPhone(savedPhone);
    setCredsHydrated(true);
  }, [storeData, credsHydrated]);

  const persist = useMutation({
    mutationFn: async (payload: any) => {
      await api.put(`/cms/pages/${SLUG}`, {
        title: "WhatsApp Alerts Config",
        content: payload,
        published: true,
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["whatsapp-alerts", tenantId] }),
    onError: (e: Error) => toast.error(e.message || "Failed to save WhatsApp configuration."),
  });

  function saveTemplate() {
    if (!templateForm.name.trim() || !templateForm.body.trim()) {
      return toast.error("Template name and message body are required.");
    }
    const nextTemplate: WaTemplate = editingTemplate
      ? {
          ...editingTemplate,
          name: templateForm.name.trim(),
          body: templateForm.body.trim(),
          trigger: templateForm.trigger || TRIGGERS[0],
        }
      : {
          id: `tpl-${Date.now()}`,
          name: templateForm.name.trim(),
          body: templateForm.body.trim(),
          trigger: templateForm.trigger || TRIGGERS[0],
          enabled: true,
          createdAt: new Date().toISOString(),
        };

    const updated = editingTemplate
      ? templates.map((t) => (t.id === editingTemplate.id ? nextTemplate : t))
      : [nextTemplate, ...templates];

    persist.mutate(
      { templates: updated, botRules, logs, config },
      {
        onSuccess: () => {
          setIsTemplateModalOpen(false);
          setEditingTemplate(null);
          setTemplateForm({ name: "", body: "", trigger: TRIGGERS[0] });
          toast.success(
            editingTemplate
              ? `Template "${nextTemplate.name}" updated!`
              : `Template "${nextTemplate.name}" created!`
          );
        },
      }
    );
  }

  function saveBotRule() {
    if (!botForm.keyword.trim() || !botForm.replyText.trim())
      return toast.error("Keyword and reply text are required");
    const newRule: BotRule = {
      ...botForm,
      id: botForm.id || `bot-${Date.now()}`,
      keyword: botForm.keyword.trim().toUpperCase(),
    };
    const updated = [newRule, ...botRules.filter((r) => r.id !== newRule.id)];
    persist.mutate(
      { templates, botRules: updated, logs, config },
      {
        onSuccess: () => {
          setIsBotModalOpen(false);
          setBotForm({ id: "", keyword: "", replyText: "", action: "reply_text", enabled: true });
          toast.success(`WhatsApp Bot Keyword "${newRule.keyword}" saved!`);
        },
      }
    );
  }

  function toggleTemplate(id: string, val: boolean) {
    const updated = templates.map((t) => (t.id === id ? { ...t, enabled: val } : t));
    persist.mutate(
      { templates: updated, botRules, logs, config },
      {
        onSuccess: () => toast.success(val ? "Template enabled." : "Template paused."),
      }
    );
  }

  function deleteTemplate(id: string) {
    persist.mutate(
      { templates: templates.filter((t) => t.id !== id), botRules, logs, config },
      {
        onSuccess: () => toast.success("Template deleted."),
      }
    );
  }

  function deleteBotRule(id: string) {
    const updated = botRules.filter((r) => r.id !== id);
    persist.mutate(
      { templates, botRules: updated, logs, config },
      {
        onSuccess: () => toast.success("Bot keyword rule deleted."),
      }
    );
  }

  function saveCredentials() {
    const nextConfig: Record<string, any> = {
      ...config,
      apiPhone: apiPhone.trim() || config?.apiPhone || "",
    };
    if (apiKey.trim()) {
      nextConfig.apiKey = apiKey.trim();
    } else {
      delete nextConfig.apiKey;
    }
    persist.mutate(
      { templates, botRules, logs, config: nextConfig },
      {
        onSuccess: () => {
          setApiKey("");
          toast.success("WhatsApp API credentials saved!");
        },
      }
    );
  }

  async function sendTestMessage() {
    if (!testPhone.trim()) return toast.error("Enter a test phone number");
    setIsSendingTest(true);
    try {
      const res: any = await api.post("/alerts/whatsapp/send", {
        phone: testPhone,
        message: templates[0]?.body || "Automated alert from Master ERP notification gateway.",
        templateName: templates[0]?.name || "Outbound Alert",
        recipient: "Verified Contact",
      });

      if (res?.log) {
        qc.invalidateQueries({ queryKey: ["whatsapp-alerts", tenantId] });
        toast.success(res?.message || `WhatsApp message dispatched to ${testPhone}!`);
      }
    } catch (err: any) {
      console.error("WhatsApp send error:", err);
      toast.error("Failed to send: " + (err.message || "Gateway error"));
    } finally {
      setIsSendingTest(false);
    }
  }

  // Live Inbound Bot Reply via Backend Engine
  async function handleSimulateBotMessage() {
    if (!simKeyword.trim()) return;
    const kw = simKeyword.trim().toUpperCase();
    const currentKw = kw;
    setSimKeyword("");

    const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const userMsg = { sender: "user" as const, text: currentKw, time: timeStr };

    try {
      const res: any = await api.post("/alerts/whatsapp/simulate", {
        keyword: currentKw,
        phone: testPhone || "+91 98765 43210",
        sender: profile?.full_name || "Staff Member",
      });

      const replyText = res?.replyText || "Bot response received.";
      const botMsg = { sender: "bot" as const, text: replyText, time: res?.time || timeStr };

      setSimChatHistory((prev) => [...prev, userMsg, botMsg]);
      qc.invalidateQueries({ queryKey: ["whatsapp-alerts", tenantId] });
      toast.success(`Inbound command "${currentKw}" processed!`);
    } catch (err: any) {
      console.error("Bot simulation error:", err);
      const fallbackMsg = {
        sender: "bot" as const,
        text: `Error querying server. Type HELP to see available commands.`,
        time: timeStr,
      };
      setSimChatHistory((prev) => [...prev, userMsg, fallbackMsg]);
    }
  }

  const webhookUrl = `${getCanonicalPublicOrigin()}/api/public/whatsapp-ess/webhook`;

  return (
    <PlanGuard moduleName="WhatsApp Alerts & Reminders" requiredPlan="starter">
      <div className="w-full min-w-0 space-y-5 page-enter">
        <PageHeader title="WhatsApp Alerts & Bot Engine" description="Automated outbound alerts & interactive inbound WhatsApp bot auto-responder." actions={<><Badge className="bg-emerald-600 text-white font-mono text-xs">Addon Active</Badge></>} />

        {isStoreError && (
          <Alert variant="danger" role="alert">
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              <AlertDescription className="text-xs">
                {(storeError as any)?.message || "Failed to load WhatsApp Alerts configuration."}
              </AlertDescription>
              <Button size="sm" variant="outline" onClick={() => refetchStore()} className="min-h-11">
                Retry
              </Button>
            </div>
          </Alert>
        )}

        <Tabs defaultValue="bot">
          <TabsList className="w-full sm:w-auto flex-wrap">
            <TabsTrigger value="bot" className="gap-1.5 text-xs">
              <Bot className="size-3.5" /> Inbound Bot Webhook ({botRules.length})
            </TabsTrigger>
            <TabsTrigger value="templates" className="gap-1.5 text-xs">
              <FileText className="size-3.5" /> Outbound Templates ({templates.length})
            </TabsTrigger>
            <TabsTrigger value="logs" className="gap-1.5 text-xs">
              <Bell className="size-3.5" /> Delivery Logs ({logs.length})
            </TabsTrigger>
            <TabsTrigger value="config" className="gap-1.5 text-xs">
              <Settings2 className="size-3.5" /> Meta Onboarding &amp; API
            </TabsTrigger>
          </TabsList>

          {/* INBOUND BOT WEBHOOK TAB */}
          <TabsContent value="bot" className="mt-4 space-y-5">
            {/* Webhook Endpoint Banner */}
            <Card className="p-4 bg-emerald-500/10 border-emerald-500/30 space-y-2">
              <div className="flex items-center justify-between">
                <div className="font-extrabold text-sm text-emerald-900 dark:text-emerald-300 flex items-center gap-2">
                  <Bot className="size-4 text-emerald-600" /> Inbound Webhook Endpoint
                </div>
                <Badge className="bg-emerald-600 text-white font-mono text-[10px]">
                  ACTIVE WEBHOOK
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Set this Webhook URL in your Twilio / Meta WhatsApp Business API Dashboard to
                process incoming messages automatically.
              </p>
              <div className="flex items-center gap-2">
                <Input
                  value={webhookUrl}
                  readOnly
                  className="font-mono text-xs bg-background h-8"
                />
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1.5 text-xs shrink-0 font-bold"
                  onClick={() => {
                    navigator.clipboard.writeText(webhookUrl);
                    toast.success("Webhook URL copied to clipboard!");
                  }}
                >
                  <Copy className="size-3.5" /> Copy URL
                </Button>
              </div>
            </Card>

            <div className="grid md:grid-cols-3 gap-5">
              {/* Bot Keyword Rules List */}
              <div className="md:col-span-2 space-y-3">
                <div className="flex justify-between items-center">
                  <h3 className="font-extrabold text-sm flex items-center gap-2">
                    <Terminal className="size-4 text-emerald-600" /> Auto-Responder Keyword Rules
                  </h3>
                  <Button
                    size="sm"
                    onClick={() => {
                      setBotForm({
                        id: "",
                        keyword: "",
                        replyText: "",
                        action: "reply_text",
                        enabled: true,
                      });
                      setIsBotModalOpen(true);
                    }}
                    className="gap-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <Plus className="size-4" /> Add Keyword Rule
                  </Button>
                </div>

                <div className="space-y-3">
                  {botRules.map((rule) => (
                    <Card key={rule.id} className="p-4 space-y-2 border">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Badge className="bg-primary text-primary-foreground font-mono text-xs font-black">
                              KEYWORDS: {rule.keyword}
                            </Badge>
                            <Badge variant="outline" className="text-[10px]">
                              {rule.action.toUpperCase()}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground font-mono whitespace-pre-line bg-secondary/40 p-2 rounded-md border mt-1">
                            {rule.replyText}
                          </p>
                        </div>
                        <Button aria-label="Delete"
                          size="icon"
                          variant="ghost"
                          className="size-7 text-destructive shrink-0"
                          onClick={() => deleteBotRule(rule.id)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              </div>

              {/* Live Interactive WhatsApp Simulator */}
              <Card className="p-4 border space-y-3 flex flex-col justify-between h-[450px]">
                <CardHeader className="p-0 pb-2 border-b">
                  <CardTitle className="text-xs font-extrabold flex items-center gap-2">
                    <MessageSquare className="size-4 text-emerald-600" /> WhatsApp Bot Simulator
                  </CardTitle>
                  <CardDescription className="text-[10px]">
                    Test inbound keyword auto-replies live.
                  </CardDescription>
                </CardHeader>

                <div className="flex-1 overflow-y-auto space-y-2 p-2 rounded-xl bg-slate-900 text-white text-xs font-sans">
                  {simChatHistory.map((chat, idx) => (
                    <div
                      key={idx}
                      className={`flex flex-col ${chat.sender === "user" ? "items-end" : "items-start"}`}
                    >
                      <div
                        className={`p-2.5 rounded-xl max-w-[85%] ${chat.sender === "user" ? "bg-emerald-600 text-white rounded-br-none" : "bg-slate-800 text-slate-100 rounded-bl-none border border-slate-700"}`}
                      >
                        <div className="whitespace-pre-line text-[11px]">{chat.text}</div>
                        <div className="text-[9px] opacity-60 text-right mt-1 font-mono">
                          {chat.time}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2">
                  <Input
                    value={simKeyword}
                    onChange={(e) => setSimKeyword(e.target.value)}
                    placeholder="Type keyword (e.g. PAYSLIP)..."
                    className="h-8 text-xs font-mono"
                    onKeyDown={(e) => e.key === "Enter" && handleSimulateBotMessage()}
                  />
                  <Button
                    size="sm"
                    onClick={handleSimulateBotMessage}
                    className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shrink-0"
                  >
                    Send
                  </Button>
                </div>
              </Card>
            </div>
          </TabsContent>

          {/* TEMPLATES TAB */}
          <TabsContent value="templates" className="mt-4 space-y-4">
            <div className="flex justify-between items-center">
              <p className="text-xs text-muted-foreground">
                Message templates with trigger rules and variable placeholders.
              </p>
              <Button
                size="sm"
                onClick={() => {
                  setEditingTemplate(null);
                  setTemplateForm({ name: "", body: "", trigger: TRIGGERS[0] });
                  setIsTemplateModalOpen(true);
                }}
                className="gap-1.5 text-xs font-bold"
              >
                <Plus className="size-4" /> Create Template
              </Button>
            </div>
            {templates.length === 0 ? (
              <EmptyState compact title="No templates yet" description="Create your first WhatsApp message template." />
            ) : (
              <div className="space-y-3">
                {templates.map((t) => (
                  <Card key={t.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm">{t.name}</span>
                          <Badge
                            variant="outline"
                            className="text-[10px] text-emerald-600 border-emerald-500/30"
                          >
                            <Zap className="size-2.5 mr-1" /> {t.trigger}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap">
                          {t.body}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Switch
                          checked={t.enabled}
                          onCheckedChange={(v) => toggleTemplate(t.id, v)}
                        />
                        <Button aria-label="Edit"
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          onClick={() => {
                            setEditingTemplate(t);
                            setTemplateForm({ name: t.name, body: t.body, trigger: t.trigger });
                            setIsTemplateModalOpen(true);
                          }}
                        >
                          <Edit2 className="size-3.5" />
                        </Button>
                        <Button aria-label="Delete"
                          size="icon"
                          variant="ghost"
                          className="size-7 text-destructive"
                          onClick={() => deleteTemplate(t.id)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* DELIVERY LOGS TAB */}
          <TabsContent value="logs" className="mt-4">
            {logs.length === 0 ? (
              <EmptyState compact title="No delivery logs" description="Logs will appear when messages are triggered or received." />
            ) : (
              <div className="overflow-x-auto rounded-xl border bg-card">
                <table className="w-full text-xs">
                  <thead className="bg-secondary/50 text-muted-foreground">
                    <tr>
                      {[
                        "Direction",
                        "Recipient / Sender",
                        "Phone",
                        "Template / Trigger",
                        "Status",
                        "Time",
                      ].map((h) => (
                        <th key={h} className="p-2.5 text-left font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((l) => (
                      <tr key={l.id} className="border-t hover:bg-secondary/20">
                        <td className="p-2.5">
                          <Badge
                            variant={l.direction === "inbound" ? "secondary" : "outline"}
                            className="text-[10px]"
                          >
                            {l.direction === "inbound" ? "INBOUND BOT" : "OUTBOUND"}
                          </Badge>
                        </td>
                        <td className="p-2.5 font-semibold">{l.recipient}</td>
                        <td className="p-2.5 font-mono text-muted-foreground">{l.phone}</td>
                        <td className="p-2.5">{l.template}</td>
                        <td className="p-2.5">
                          <Badge
                            className={
                              l.status === "sent"
                                ? "bg-emerald-100 text-emerald-700"
                                : l.status === "failed"
                                  ? "bg-red-100 text-red-700"
                                  : "bg-amber-100 text-amber-700"
                            }
                          >
                            {l.status === "sent" ? (
                              <CheckCircle2 className="size-3 mr-1" />
                            ) : (
                              <XCircle className="size-3 mr-1" />
                            )}
                            {l.status}
                          </Badge>
                        </td>
                        <td className="p-2.5 text-muted-foreground">{l.timestamp}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>

          {/* API CONFIG TAB */}
          <TabsContent value="config" className="mt-4 space-y-5">
            <WhatsAppEmbeddedSignupPlugin
              compact
              onConnectionChange={() => {
                qc.invalidateQueries({ queryKey: ["whatsapp-alerts", tenantId] });
              }}
            />
            <div className="max-w-xl space-y-5">
            <Card className="p-5 space-y-4 border">
              <CardHeader className="p-0 pb-3 border-b">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Settings2 className="size-4 text-primary" /> WhatsApp Business API Credentials
                </CardTitle>
                <CardDescription className="text-xs">
                  Configure your Twilio or WhatsApp Cloud API credentials for message delivery.
                </CardDescription>
              </CardHeader>
              <div className="space-y-3 text-xs">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">API Key / Access Token</Label>
                  <Input
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={
                      hasSavedApiKey
                        ? "•••••••••••••••• (saved — leave blank to keep existing key)"
                        : "EAAGxxxxxxxx"
                    }
                    className="text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Sender Phone Number ID</Label>
                  <Input
                    value={apiPhone}
                    onChange={(e) => setApiPhone(e.target.value)}
                    placeholder="+14155238886"
                    className="text-xs font-mono"
                  />
                </div>
                <Button
                  disabled={persist.isPending || isStoreError}
                  onClick={saveCredentials}
                  className="font-bold text-xs min-h-11"
                >
                  {persist.isPending ? "Saving..." : "Save Credentials"}
                </Button>
              </div>
            </Card>

            <Card className="p-5 space-y-3 border">
              <CardHeader className="p-0 pb-2">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Send className="size-4 text-emerald-600" /> Send Test Message
                </CardTitle>
              </CardHeader>
              <div className="flex gap-2">
                <Input
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  placeholder="+919876543210"
                  className="text-xs font-mono"
                />
                <Button
                  onClick={sendTestMessage}
                  disabled={isSendingTest}
                  className="font-bold text-xs shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                >
                  {isSendingTest ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Play className="size-3.5" />
                  )}{" "}
                  Send Test
                </Button>
              </div>
            </Card>
            </div>
          </TabsContent>
        </Tabs>

        {/* Create / Edit Template Modal */}
        <Dialog
          open={isTemplateModalOpen}
          onOpenChange={(open) => {
            setIsTemplateModalOpen(open);
            if (!open) {
              setEditingTemplate(null);
            }
          }}
        >
          <DialogContent className="sm:max-w-[480px]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <FileText className="size-5 text-emerald-600" />
                {editingTemplate ? "Edit WhatsApp Alert Template" : "Create WhatsApp Alert Template"}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2 text-xs">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Template Name *</Label>
                <Input
                  value={templateForm.name}
                  onChange={(e) => setTemplateForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g. Monthly Payslip Ready Alert"
                  className="text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Trigger Event</Label>
                <Select
                  value={templateForm.trigger}
                  onValueChange={(val) => setTemplateForm((prev) => ({ ...prev, trigger: val }))}
                >
                  <SelectTrigger className="text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TRIGGERS.map((trg) => (
                      <SelectItem key={trg} value={trg}>
                        {trg}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Message Body *</Label>
                <Textarea
                  rows={4}
                  value={templateForm.body}
                  onChange={(e) => setTemplateForm((prev) => ({ ...prev, body: e.target.value }))}
                  placeholder="Hi {{employee_name}}, your payslip for {{month}} is ready in MasterHRMS."
                  className="text-sm font-mono"
                />
              </div>
            </div>
            <DialogFooter className="gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setIsTemplateModalOpen(false);
                  setEditingTemplate(null);
                }}
                className="min-h-11"
              >
                Cancel
              </Button>
              <Button
                onClick={saveTemplate}
                disabled={persist.isPending || !templateForm.name.trim() || !templateForm.body.trim()}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold min-h-11"
              >
                {persist.isPending ? "Saving..." : editingTemplate ? "Save Template" : "Create Template"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Add Bot Rule Modal */}
        <Dialog open={isBotModalOpen} onOpenChange={setIsBotModalOpen}>
          <DialogContent className="sm:max-w-[440px]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Bot className="size-5 text-emerald-600" /> Add WhatsApp Bot Keyword Rule
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-3 py-2 text-xs">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Trigger Keyword *</Label>
                <Input
                  value={botForm.keyword}
                  onChange={(e) => setBotForm({ ...botForm, keyword: e.target.value })}
                  placeholder="e.g. PAYSLIP, LEAVE, SALARY"
                  className="text-xs font-mono uppercase"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Automated Reply Message *</Label>
                <Textarea
                  rows={4}
                  value={botForm.replyText}
                  onChange={(e) => setBotForm({ ...botForm, replyText: e.target.value })}
                  placeholder="Enter automated WhatsApp response text..."
                  className="text-xs font-mono"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsBotModalOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={saveBotRule}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
              >
                Save Keyword Rule
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </PlanGuard>
  );
}

export default WhatsAppAlertsPage;
