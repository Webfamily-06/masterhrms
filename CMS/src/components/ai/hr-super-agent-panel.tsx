"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Bot,
  CheckCircle2,
  Clock,
  Download,
  MessageSquare,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
  Undo2,
  XCircle,
} from "lucide-react";

export type CopilotChannel = "web" | "mobile" | "whatsapp" | "slack" | "teams";

interface CopilotTurn {
  id: string;
  role: "user" | "assistant";
  channel: CopilotChannel;
  text: string;
  timestamp: string;
  intent?: string;
  mode?: string;
  requiresConfirmation?: boolean;
  originalMessage?: string;
  preview?: any;
  data?: any;
  receipt?: any;
  channelPayload?: any;
  confirmed?: boolean;
  llmAugmented?: boolean;
  provider?: string | null;
  error?: string;
}

const QUICK_PROMPTS = [
  "Check my leave balance",
  "Apply sick leave tomorrow",
  "Show my latest payslip",
  "Raise a payroll ticket: HRA mismatch",
  "Show pending approvals",
  "Show team attendance today",
];

const CHANNELS: Array<{ id: CopilotChannel; label: string; hint: string }> = [
  { id: "web", label: "Web", hint: "Unified HRMS Web Copilot" },
  { id: "whatsapp", label: "WhatsApp", hint: "Simulates WhatsApp Cloud webhook payload" },
  { id: "slack", label: "Slack", hint: "Simulates Slack Slash / Block Kit webhook" },
  { id: "teams", label: "Teams", hint: "Simulates MS Teams Bot Adaptive Card" },
  { id: "mobile", label: "Mobile", hint: "Expo Mobile Superapp Copilot" },
];

function buildSimulatedWebhookBody(channel: CopilotChannel, message: string, mode: "preview" | "execute") {
  if (channel === "slack") {
    return {
      command: "/hrms",
      text: message,
      user_name: "workspace.user",
      channel_name: "directmessage",
      mode,
    };
  }
  if (channel === "teams") {
    return {
      type: "message",
      channelId: "msteams",
      text: `<at>MasterHRMS</at> ${message}`,
      from: { id: "teams-sim-user", name: "Workspace User" },
      conversation: { id: "conv-sim-1" },
      mode,
    };
  }
  if (channel === "whatsapp") {
    return {
      object: "whatsapp_business_account",
      mode,
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ profile: { name: "Workspace User" } }],
                messages: [{ from: "919999999999", text: { body: message } }],
              },
            },
          ],
        },
      ],
    };
  }
  return { message, mode, channel };
}

export function HrSuperAgentPanel({
  compact = false,
  defaultChannel = "web",
}: {
  compact?: boolean;
  defaultChannel?: CopilotChannel;
}) {
  const queryClient = useQueryClient();
  const [channel, setChannel] = useState<CopilotChannel>(defaultChannel);
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<CopilotTurn[]>([
    {
      id: "welcome",
      role: "assistant",
      channel: defaultChannel,
      text: "Hello! I am your Omnichannel HR Super Agent. Ask me in natural language to check leave balances, preview & submit leave requests, fetch published payslips, raise helpdesk tickets, review pending approvals, or check team attendance. Every write action runs a dry-run preview first and stays reversible for 7 days.",
      timestamp: new Date().toISOString(),
    },
  ]);

  const [ledgerChannelFilter, setLedgerChannelFilter] = useState<string>("all");
  const [ledgerStatusFilter, setLedgerStatusFilter] = useState<string>("all");
  const [undoTarget, setUndoTarget] = useState<any | null>(null);
  const [undoReason, setUndoReason] = useState("Reversed by operator within 7-day governance window");

  const { data: ledgerData, isLoading: ledgerLoading } = useQuery<any>({
    queryKey: ["hr-copilot-actions-ledger"],
    retry: false,
    queryFn: async () => {
      const res: any = await api.get("/api/v1/figma-suite/copilot/actions");
      if (res && typeof res === "object" && Array.isArray(res.actions)) return res;
      return res?.data || res || { actions: [] };
    },
  });

  const actions: any[] = ledgerData?.actions || [];

  const filteredActions = useMemo(() => {
    return actions.filter((a) => {
      if (ledgerChannelFilter !== "all" && a.channel !== ledgerChannelFilter) return false;
      if (ledgerStatusFilter !== "all" && a.status !== ledgerStatusFilter) return false;
      return true;
    });
  }, [actions, ledgerChannelFilter, ledgerStatusFilter]);

  const sendCommandMutation = useMutation({
    mutationFn: async ({
      message,
      mode,
      targetChannel,
    }: {
      message: string;
      mode: "preview" | "execute";
      targetChannel: CopilotChannel;
    }) => {
      const useWebhook = targetChannel === "slack" || targetChannel === "teams" || targetChannel === "whatsapp";
      const endpoint = useWebhook
        ? "/api/v1/figma-suite/copilot/channel-webhook"
        : "/api/v1/figma-suite/copilot/command";
      const payload = useWebhook
        ? buildSimulatedWebhookBody(targetChannel, message, mode)
        : { message, mode, channel: targetChannel };
      const res: any = await api.post(endpoint, payload);
      const unwrapped =
        res && typeof res === "object" && ("reply" in res || "intent" in res || "ok" in res)
          ? res
          : res?.data || res;
      return { res: unwrapped, message, mode, targetChannel };
    },
    onSuccess: ({ res, message, mode, targetChannel }) => {
      setTurns((prev) => {
        const updated =
          mode === "execute"
            ? prev.map((t) =>
                t.requiresConfirmation && t.originalMessage === message && !t.confirmed
                  ? { ...t, confirmed: true }
                  : t
              )
            : prev;
        return [
          ...updated,
          {
            id: `asst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            role: "assistant",
            channel: targetChannel,
            text: res?.reply || "Command completed.",
            timestamp: new Date().toISOString(),
            intent: res?.intent,
            mode: res?.mode,
            requiresConfirmation: Boolean(res?.requiresConfirmation),
            originalMessage: message,
            preview: res?.preview || null,
            data: res?.data || null,
            receipt: res?.receipt || null,
            channelPayload: res?.channelPayload || null,
            llmAugmented: Boolean(res?.llmAugmented),
            provider: res?.provider || null,
          },
        ];
      });
      if (mode === "execute" && res?.receipt) {
        toast.success("Action executed & recorded in 7-day reversible ledger");
        queryClient.invalidateQueries({ queryKey: ["hr-copilot-actions-ledger"] });
      }
    },
    onError: (err: any, vars) => {
      const errMsg = err?.response?.data?.error || err?.message || "Copilot request denied or failed.";
      setTurns((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          channel: vars.targetChannel,
          text: errMsg,
          timestamp: new Date().toISOString(),
          error: errMsg,
        },
      ]);
      toast.error(errMsg);
    },
  });

  const undoMutation = useMutation({
    mutationFn: async ({ actionId, reason }: { actionId: string; reason: string }) => {
      const res: any = await api.post(`/api/v1/figma-suite/copilot/actions/${actionId}/undo`, { reason });
      if (res && typeof res === "object" && ("receipt" in res || "ok" in res)) return res;
      return res?.data || res;
    },
    onSuccess: () => {
      toast.success("Copilot action rolled back cleanly and audited.");
      setUndoTarget(null);
      queryClient.invalidateQueries({ queryKey: ["hr-copilot-actions-ledger"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Unable to undo action");
    },
  });

  const handleSubmit = (rawText?: string) => {
    const text = String(rawText ?? input).trim();
    if (!text || sendCommandMutation.isPending) return;
    setTurns((prev) => [
      ...prev,
      {
        id: `usr-${Date.now()}`,
        role: "user",
        channel,
        text,
        timestamp: new Date().toISOString(),
      },
    ]);
    if (rawText === undefined) setInput("");
    sendCommandMutation.mutate({ message: text, mode: "preview", targetChannel: channel });
  };

  return (
    <div className={compact ? "space-y-4" : "grid grid-cols-1 xl:grid-cols-12 gap-5 items-start"}>
      {/* Left/Primary Interactive Copilot Console */}
      <Card className={compact ? "border-border/80" : "xl:col-span-7 border-border/80"}>
        <CardHeader className="pb-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <Sparkles className="size-4" />
              </div>
              <div>
                <CardTitle className="text-base font-bold">Omnichannel HR Super Agent</CardTitle>
                <CardDescription className="text-xs">
                  Natural-language intent engine · Dry-run preview first · 7-day reversible governance
                </CardDescription>
              </div>
            </div>
            <Badge variant="soft" className="gap-1 text-[11px]">
              <ShieldCheck className="size-3.5" /> Deterministic + Optional AI Gateway
            </Badge>
          </div>

          {/* Channel Simulator Bar */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border/70 bg-muted/30 p-1.5">
            <span className="text-[11px] font-semibold text-muted-foreground px-2">Channel Simulator:</span>
            {CHANNELS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setChannel(c.id)}
                title={c.hint}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  channel === c.id
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground hover:bg-background/60"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Quick Natural-Language Prompts */}
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => handleSubmit(prompt)}
                disabled={sendCommandMutation.isPending}
                className="rounded-full border border-border/80 bg-background px-3 py-1 text-xs text-muted-foreground hover:text-primary hover:border-primary/40 transition-colors cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Conversation Feed */}
          <div className="max-h-[420px] overflow-y-auto space-y-3 rounded-xl border border-border/70 bg-muted/15 p-3.5">
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={`flex flex-col gap-2 ${turn.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-sm ${
                    turn.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : turn.error
                      ? "bg-destructive/10 border border-destructive/30 text-destructive"
                      : "bg-card border border-border/80 text-foreground shadow-xs"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1 text-[10px] opacity-80">
                    <span className="font-semibold uppercase">{turn.role === "user" ? "You" : "Super Agent"}</span>
                    <span>·</span>
                    <span className="uppercase">{turn.channel}</span>
                    {turn.intent && (
                      <>
                        <span>·</span>
                        <span className="font-mono">{turn.intent}</span>
                      </>
                    )}
                    {turn.llmAugmented && (
                      <>
                        <span>·</span>
                        <span className="font-semibold text-primary">
                          AI Gateway{turn.provider ? ` (${String(turn.provider).toUpperCase()})` : ""}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap leading-relaxed">{turn.text}</p>

                  {/* Dry-Run Preview Card with Explicit Confirm */}
                  {turn.requiresConfirmation && turn.preview && (
                    <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                          <Clock className="size-3.5" /> Dry-Run Preview (No Changes Written Yet)
                        </span>
                        <Badge variant="warning" className="text-[10px]">
                          7-Day Reversible
                        </Badge>
                      </div>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                        {turn.preview.action === "apply_leave" && (
                          <>
                            <span className="text-muted-foreground">Leave Type:</span>
                            <span className="font-semibold">{turn.preview.leaveTypeName}</span>
                            <span className="text-muted-foreground">Dates:</span>
                            <span className="font-semibold">
                              {turn.preview.startDate} → {turn.preview.endDate} ({turn.preview.days}d)
                            </span>
                            <span className="text-muted-foreground">Reason:</span>
                            <span className="font-medium">{turn.preview.reason}</span>
                            {turn.preview.availableBalance !== null && (
                              <>
                                <span className="text-muted-foreground">Balance Impact:</span>
                                <span className="font-semibold">
                                  {turn.preview.availableBalance}d → {turn.preview.projectedBalanceAfter}d
                                </span>
                              </>
                            )}
                          </>
                        )}
                        {turn.preview.action === "raise_ticket" && (
                          <>
                            <span className="text-muted-foreground">Category:</span>
                            <span className="font-semibold">{turn.preview.category}</span>
                            <span className="text-muted-foreground">Priority / SLA:</span>
                            <span className="font-semibold uppercase">
                              {turn.preview.priority} ({turn.preview.slaHours}h)
                            </span>
                            <span className="text-muted-foreground">Subject:</span>
                            <span className="font-medium">{turn.preview.subject}</span>
                            <span className="text-muted-foreground">Routed To:</span>
                            <span className="font-medium">{turn.preview.assignedAgent}</span>
                          </>
                        )}
                      </div>

                      {!turn.confirmed ? (
                        <div className="flex items-center gap-2 pt-1">
                          <Button
                            size="xs"
                            variant="success"
                            disabled={sendCommandMutation.isPending}
                            onClick={() =>
                              sendCommandMutation.mutate({
                                message: turn.originalMessage || turn.text,
                                mode: "execute",
                                targetChannel: turn.channel,
                              })
                            }
                          >
                            <CheckCircle2 className="size-3.5" /> Confirm & Execute
                          </Button>
                          <Button
                            size="xs"
                            variant="ghost"
                            onClick={() =>
                              setTurns((prev) =>
                                prev.map((t) => (t.id === turn.id ? { ...t, confirmed: true } : t))
                              )
                            }
                          >
                            <XCircle className="size-3.5" /> Dismiss
                          </Button>
                        </div>
                      ) : (
                        <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          Action reviewed / handled.
                        </div>
                      )}
                    </div>
                  )}

                  {/* Leave Balance Structured Card */}
                  {turn.intent === "check_leave_balance" && Array.isArray(turn.data?.balances) && turn.data.balances.length > 0 && (
                    <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {turn.data.balances.slice(0, 6).map((b: any) => (
                        <div
                          key={b.leaveTypeId}
                          className="rounded-lg border border-border/70 bg-muted/30 px-2.5 py-2 text-xs flex items-center justify-between"
                        >
                          <div>
                            <div className="font-semibold">{b.leaveTypeName}</div>
                            <div className="text-[11px] text-muted-foreground">
                              Used {b.used}d · Pending {b.pending}d
                            </div>
                          </div>
                          <Badge variant="soft" className="text-xs font-bold">
                            {b.remaining}d left
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Published Payslip Link Card */}
                  {turn.intent === "view_payslip" && turn.data?.payslip && (
                    <div className="mt-2.5 rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-bold">Payslip {turn.data.payslip.periodLabel} (Published)</div>
                        <div className="text-muted-foreground">
                          Net Pay: ₹{Number(turn.data.payslip.netSalary || 0).toLocaleString("en-IN")}
                        </div>
                      </div>
                      <a
                        href={turn.data.payslip.pdfDownloadUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                      >
                        <Download className="size-3.5" /> Download PDF
                      </a>
                    </div>
                  )}

                  {/* Executed Action Receipt Badge */}
                  {turn.receipt && (
                    <div className="mt-2.5 rounded-lg border border-primary/25 bg-primary/5 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold text-primary">Governed Receipt #{String(turn.receipt.id).slice(0, 8)}</span>
                        <span className="text-muted-foreground ml-2">
                          Reversible until {String(turn.receipt.reversibleUntil).slice(0, 10)}
                        </span>
                      </div>
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => setUndoTarget(turn.receipt)}
                      >
                        <RotateCcw className="size-3" /> Undo
                      </Button>
                    </div>
                  )}

                  {/* Channel Adapter Native Payload Preview (Slack / Teams / WhatsApp) */}
                  {turn.channelPayload && (
                    <details className="mt-2 text-[11px] text-muted-foreground">
                      <summary className="cursor-pointer font-semibold flex items-center gap-1">
                        <Terminal className="size-3" /> View {turn.channel.toUpperCase()} Native Adapter Response
                      </summary>
                      <pre className="mt-1.5 max-h-36 overflow-auto rounded bg-background/80 p-2 text-[10px] font-mono border border-border/60">
                        {JSON.stringify(turn.channelPayload, null, 2)}
                      </pre>
                    </details>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Input Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSubmit();
            }}
            className="flex items-center gap-2"
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask via ${channel.toUpperCase()}... e.g. "Apply casual leave from 2026-12-28 to 2026-12-29 for family event"`}
              className="flex-1"
              disabled={sendCommandMutation.isPending}
            />
            <Button type="submit" disabled={sendCommandMutation.isPending || !input.trim()}>
              <Send className="size-4" />
              {sendCommandMutation.isPending ? "Running..." : "Send"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Right/Secondary 7-Day Reversible Action Ledger */}
      <Card className={compact ? "border-border/80" : "xl:col-span-5 border-border/80"}>
        <CardHeader className="pb-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <Undo2 className="size-4 text-primary" /> 7-Day Undo Action Ledger
              </CardTitle>
              <CardDescription className="text-xs">
                Every write executed across Web, WhatsApp, Slack, Teams, or Mobile can be rolled back within 7 days.
              </CardDescription>
            </div>
            <Badge variant="outline" className="text-xs">
              {actions.length} total
            </Badge>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(["all", "web", "whatsapp", "slack", "teams", "mobile"] as const).map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setLedgerChannelFilter(ch)}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold uppercase cursor-pointer border ${
                  ledgerChannelFilter === ch
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-transparent bg-muted/40 text-muted-foreground hover:text-foreground"
                }`}
              >
                {ch}
              </button>
            ))}
            <span className="mx-1 text-muted-foreground">|</span>
            {(["all", "executed", "undone"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setLedgerStatusFilter(st)}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold capitalize cursor-pointer border ${
                  ledgerStatusFilter === st
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-transparent bg-muted/40 text-muted-foreground hover:text-foreground"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {ledgerLoading ? (
            <div className="h-44 rounded-lg bg-muted/30 animate-pulse" />
          ) : filteredActions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground space-y-1">
              <Bot className="size-6 mx-auto opacity-50" />
              <div className="font-semibold text-foreground">No governed Copilot write actions yet</div>
              <div>Confirm a Leave or Helpdesk Ticket preview to see a 7-day reversible receipt appear here.</div>
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Action & Channel</TableHead>
                    <TableHead className="text-xs">Status</TableHead>
                    <TableHead className="text-xs text-right">Governance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredActions.map((act) => (
                    <TableRow key={act.id}>
                      <TableCell className="align-top">
                        <div className="text-xs font-semibold leading-snug">{act.summary}</div>
                        <div className="text-[11px] text-muted-foreground mt-0.5 flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" className="text-[10px] uppercase px-1.5 py-0">
                            {act.channel}
                          </Badge>
                          <span>{act.actorName || act.actorEmail}</span>
                          <span>· {String(act.createdAt).slice(0, 10)}</span>
                        </div>
                      </TableCell>
                      <TableCell className="align-top">
                        {act.status === "undone" ? (
                          <Badge variant="secondary" className="text-[10px]">
                            Undone
                          </Badge>
                        ) : act.isReversibleNow ? (
                          <Badge variant="success" className="text-[10px]">
                            Active ({act.remainingHours}h left)
                          </Badge>
                        ) : (
                          <Badge variant="warning" className="text-[10px]">
                            Window Expired
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="align-top text-right">
                        {act.status === "executed" && act.isReversibleNow ? (
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() => setUndoTarget(act)}
                          >
                            <RotateCcw className="size-3" /> Undo
                          </Button>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">
                            {act.status === "undone" ? "Rolled back" : "Locked (>7d)"}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Undo Confirmation Dialog */}
      <Dialog open={Boolean(undoTarget)} onOpenChange={(open) => !open && setUndoTarget(null)}>
        <DialogContent variant="modal">
          <DialogHeader>
            <DialogTitle>Confirm 7-Day Governance Rollback</DialogTitle>
            <DialogDescription>
              This will cleanly reverse the executed Copilot action and write an immutable audit entry.
            </DialogDescription>
          </DialogHeader>
          {undoTarget && (
            <div className="space-y-3 py-2">
              <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs space-y-1">
                <div className="font-semibold">{undoTarget.summary}</div>
                <div className="text-muted-foreground">
                  Channel: {String(undoTarget.channel).toUpperCase()} · Reversible until{" "}
                  {String(undoTarget.reversibleUntil).slice(0, 10)}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="copilot-undo-reason">Rollback Reason</Label>
                <Input
                  id="copilot-undo-reason"
                  value={undoReason}
                  onChange={(e) => setUndoReason(e.target.value)}
                  placeholder="Enter reason for audit trail"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setUndoTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={undoMutation.isPending}
              onClick={() =>
                undoTarget && undoMutation.mutate({ actionId: undoTarget.id, reason: undoReason })
              }
            >
              <RotateCcw className="size-4" />
              {undoMutation.isPending ? "Rolling back..." : "Confirm Rollback"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/**
 * Reusable slide-over drawer wrapper for embedding the HR Super Agent anywhere in the workspace.
 */
export function HrSuperAgentDrawer({
  triggerLabel = "Ask HR Super Agent",
  defaultChannel = "web",
  open,
  onOpenChange,
}: {
  triggerLabel?: string;
  defaultChannel?: CopilotChannel;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const isControlled = open !== undefined;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {!isControlled && (
        <SheetTrigger asChild>
          <Button variant="soft" size="sm" className="gap-1.5">
            <MessageSquare className="size-4" /> {triggerLabel}
          </Button>
        </SheetTrigger>
      )}
      <SheetContent
        side="right"
        className="w-full sm:max-w-2xl overflow-y-auto"
        data-testid="global-hr-copilot-drawer"
      >
        <SheetHeader className="pb-4">
          <SheetTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" /> HR Super Agent
          </SheetTitle>
          <SheetDescription>
            Execute natural-language HR queries and 7-day reversible actions across Web, WhatsApp, Slack, and Teams.
          </SheetDescription>
        </SheetHeader>
        {(!isControlled || open) && <HrSuperAgentPanel compact defaultChannel={defaultChannel} />}
      </SheetContent>
    </Sheet>
  );
}

export default HrSuperAgentPanel;
