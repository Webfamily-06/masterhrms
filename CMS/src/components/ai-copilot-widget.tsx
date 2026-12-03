"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Clock,
  LifeBuoy,
  Loader2,
  Maximize2,
  MessageSquare,
  Minimize2,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Ticket,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useCurrentProfile } from "@/lib/session";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface QuickTemplate {
  id: string;
  title: string;
  prompt: string;
  category: string;
}

interface SuggestedAction {
  label: string;
  href?: string;
  action?: "escalate_ticket";
  prefill?: {
    subject: string;
    category: string;
    priority: string;
    description: string;
    scope?: "helpdesk" | "platform";
  };
}

interface Message {
  id: string;
  sender: "user" | "ai";
  text: string;
  timestamp: string;
  mode?: "llm" | "live_engine";
  provider?: string;
  intent?: string;
  suggestedActions?: SuggestedAction[];
}

interface TicketRecord {
  id: string;
  ticketCode: string;
  subject: string;
  category?: string;
  requestType?: string;
  priority: string;
  status: string;
  slaHours?: number;
  createdAt: string;
}

interface RecentTicketsPayload {
  helpdeskTickets: TicketRecord[];
  platformTickets: TicketRecord[];
  canEscalatePlatform: boolean;
  hasEmployeeProfile: boolean;
}

type WidgetTab = "chat" | "ticket" | "history";

const WELCOME_TEXT =
  "Hi! I am your **Support & HR Assistant**. Ask me about your **leave balance, attendance, payslips, company holidays, HR operations**, or raise a **Support Ticket** directly from here.";

function createWelcomeMessage(): Message {
  return {
    id: "welcome",
    sender: "ai",
    text: WELCOME_TEXT,
    timestamp: "",
    mode: "live_engine",
    provider: "Live Workspace Data",
    suggestedActions: [
      { label: "Leave Balance", href: "/me/leave" },
      { label: "Attendance & Clock", href: "/me/attendance" },
      { label: "Payslips", href: "/me/payroll" },
      { label: "Helpdesk", href: "/me/helpdesk" },
    ],
  };
}

function renderInlineBold(line: string): React.ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedBotMessage({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5 text-xs leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1" />;
        }
        if (line.startsWith("- ") || line.startsWith("• ")) {
          return (
            <div key={idx} className="flex items-start gap-1.5 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/70" />
              <span>{renderInlineBold(line.slice(2))}</span>
            </div>
          );
        }
        const numberedMatch = line.match(/^(\d+\.)\s+(.*)$/);
        if (numberedMatch) {
          return (
            <div key={idx} className="flex items-start gap-1.5 pl-1">
              <span className="font-semibold text-primary shrink-0">{numberedMatch[1]}</span>
              <span>{renderInlineBold(numberedMatch[2])}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

function getTicketStatusBadgeClass(status: string): string {
  const normalized = (status || "").toLowerCase();
  if (normalized === "resolved" || normalized === "closed") {
    return "bg-emerald-500/10 text-emerald-600 border-emerald-500/20";
  }
  if (normalized === "in_progress" || normalized === "waiting") {
    return "bg-amber-500/10 text-amber-600 border-amber-500/20";
  }
  return "bg-sky-500/10 text-sky-600 border-sky-500/20";
}

function getPriorityBadgeClass(priority: string): string {
  const normalized = (priority || "").toLowerCase();
  if (normalized === "urgent" || normalized === "high") {
    return "bg-rose-500/10 text-rose-600 border-rose-500/20";
  }
  if (normalized === "medium") {
    return "bg-amber-500/10 text-amber-600 border-amber-500/20";
  }
  return "bg-slate-500/10 text-slate-600 border-slate-500/20";
}

export function AICopilotWidget() {
  const router = useRouter();
  const pathname = usePathname();
  const { data: profile } = useCurrentProfile();

  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<WidgetTab>("chat");

  const [templates, setTemplates] = useState<QuickTemplate[]>([]);
  const [messages, setMessages] = useState<Message[]>([createWelcomeMessage()]);
  const [inputPrompt, setInputPrompt] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [activeProviderLabel, setActiveProviderLabel] = useState<string>("Live Data");

  // Support ticket capabilities & list
  const [canEscalatePlatform, setCanEscalatePlatform] = useState(false);
  const [hasEmployeeProfile, setHasEmployeeProfile] = useState(true);
  const [recentTickets, setRecentTickets] = useState<{
    helpdeskTickets: TicketRecord[];
    platformTickets: TicketRecord[];
  }>({ helpdeskTickets: [], platformTickets: [] });
  const [ticketsLoading, setTicketsLoading] = useState(false);

  // Raise Ticket form state
  const [ticketScope, setTicketScope] = useState<"helpdesk" | "platform">("helpdesk");
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketCategory, setTicketCategory] = useState("Leave & Attendance");
  const [ticketPriority, setTicketPriority] = useState("medium");
  const [ticketDescription, setTicketDescription] = useState("");
  const [ticketSubmitting, setTicketSubmitting] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const storageKey = useMemo(() => {
    const tenantPart = profile?.tenant_id || profile?.tenantId || "default";
    const userPart = profile?.id || "anon";
    return `hrms_support_chat_v2:${tenantPart}:${userPart}`;
  }, [profile?.tenant_id, profile?.tenantId, profile?.id]);

  // Restore persisted conversation per tenant+user after client mount
  useEffect(() => {
    if (typeof window === "undefined" || !profile?.id) return;
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed.slice(-30));
          return;
        }
      }
      setMessages([createWelcomeMessage()]);
    } catch {
      setMessages([createWelcomeMessage()]);
    }
  }, [storageKey, profile?.id]);

  // Persist messages when updated
  useEffect(() => {
    if (typeof window === "undefined" || !profile?.id) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(messages.slice(-30)));
    } catch {
      // Ignore quota errors
    }
  }, [messages, storageKey, profile?.id]);

  const fetchTemplates = useCallback(async () => {
    try {
      const res = await api.get("/ai/quick-templates");
      const list = Array.isArray(res) ? res : res?.data || [];
      if (Array.isArray(list)) {
        setTemplates(list);
      }
    } catch {
      // Non-blocking fallback: widget remains usable without templates
    }
  }, []);

  const fetchRecentTickets = useCallback(async () => {
    setTicketsLoading(true);
    try {
      const res = await api.get("/ai/support-tickets/recent");
      const payload: RecentTicketsPayload = res?.data || res || {};
      const helpdeskList = Array.isArray(payload.helpdeskTickets) ? payload.helpdeskTickets : [];
      const platformList = Array.isArray(payload.platformTickets) ? payload.platformTickets : [];
      const allowPlatform = Boolean(payload.canEscalatePlatform);
      const hasEmp = payload.hasEmployeeProfile !== undefined ? Boolean(payload.hasEmployeeProfile) : true;

      setRecentTickets({
        helpdeskTickets: helpdeskList,
        platformTickets: platformList,
      });
      setCanEscalatePlatform(allowPlatform);
      setHasEmployeeProfile(hasEmp);

      if (!hasEmp && allowPlatform) {
        setTicketScope("platform");
      }
    } catch {
      // Ignore silently on background refresh
    } finally {
      setTicketsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchTemplates();
      fetchRecentTickets();
    }
  }, [isOpen, fetchTemplates, fetchRecentTickets]);

  useEffect(() => {
    if (isOpen && activeTab === "chat") {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen, activeTab]);

  const handleOpenEscalation = (prefill?: SuggestedAction["prefill"], fallbackPrompt?: string) => {
    const requestedScope =
      prefill?.scope === "platform" && canEscalatePlatform
        ? "platform"
        : !hasEmployeeProfile && canEscalatePlatform
          ? "platform"
          : "helpdesk";

    setTicketScope(requestedScope);
    setTicketSubject(
      prefill?.subject ||
        (fallbackPrompt ? `Support request: ${fallbackPrompt.slice(0, 72)}` : "Assistance needed from Workspace Chatbot"),
    );
    setTicketCategory(prefill?.category || "General");
    setTicketPriority(prefill?.priority || "medium");
    setTicketDescription(
      prefill?.description ||
        (fallbackPrompt
          ? `Raised from AI Support Chatbot (${pathname || "/"}).\n\nUser Question: ${fallbackPrompt}`
          : ""),
    );
    setActiveTab("ticket");
  };

  const handleSend = async (promptText?: string) => {
    const query = (promptText ?? inputPrompt).trim();
    if (!query || isLoading) return;

    const nowLabel = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const userMessage: Message = {
      id: `user-${Date.now()}`,
      sender: "user",
      text: query,
      timestamp: nowLabel,
    };

    const historySnapshot = messages
      .filter((m) => m.id !== "welcome")
      .slice(-8)
      .map((m) => ({ sender: m.sender, text: m.text }));

    setMessages((prev) => [...prev, userMessage]);
    if (!promptText) setInputPrompt("");
    setActiveTab("chat");
    setIsLoading(true);

    try {
      const res = await api.post("/ai/ask", {
        prompt: query,
        history: historySnapshot,
        currentPath: pathname || "/",
      });
      const payload = res?.data && typeof res.data === "object" && !res.response ? res.data : res;

      if (typeof payload?.canEscalatePlatform === "boolean") {
        setCanEscalatePlatform(payload.canEscalatePlatform);
      }
      if (typeof payload?.hasEmployeeProfile === "boolean") {
        setHasEmployeeProfile(payload.hasEmployeeProfile);
      }
      if (payload?.provider) {
        setActiveProviderLabel(
          payload.mode === "llm" ? `${String(payload.provider).toUpperCase()} AI` : "Live Data",
        );
      }

      const replyText =
        payload?.response ||
        "I processed your request, though no detailed answer was returned. You can escalate this to a support ticket below.";

      const aiMessage: Message = {
        id: `ai-${Date.now()}`,
        sender: "ai",
        text: replyText,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        mode: payload?.mode || "live_engine",
        provider: payload?.provider,
        intent: payload?.intent,
        suggestedActions: Array.isArray(payload?.suggestedActions) ? payload.suggestedActions : [],
      };

      setMessages((prev) => [...prev, aiMessage]);
    } catch (error: any) {
      toast.error(error?.message || "Failed to get support response");
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: "ai",
          text:
            error?.message ||
            "I could not reach the live assistant service right now. You can still submit a support ticket directly from the Raise Ticket tab.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          mode: "live_engine",
          suggestedActions: [
            {
              label: "Escalate to Support Ticket",
              action: "escalate_ticket",
              prefill: {
                subject: `Assistant inquiry: ${query.slice(0, 64)}`,
                category: "Technical",
                priority: "medium",
                description: `Question asked: ${query}\nPage: ${pathname || "/"}`,
                scope: !hasEmployeeProfile && canEscalatePlatform ? "platform" : "helpdesk",
              },
            },
          ],
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetChat = () => {
    const fresh = [createWelcomeMessage()];
    setMessages(fresh);
    if (typeof window !== "undefined" && profile?.id) {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(fresh));
      } catch {
        // ignore
      }
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketDescription.trim()) {
      toast.error("Please enter both a subject and description.");
      return;
    }

    setTicketSubmitting(true);
    try {
      const res = await api.post("/ai/support-ticket", {
        scope: ticketScope,
        subject: ticketSubject.trim(),
        category: ticketCategory,
        priority: ticketPriority,
        description: ticketDescription.trim(),
      });
      const created = res?.data || res || {};
      const ticketCode = created?.ticket?.ticketCode || created?.ticketCode || "TICKET";
      const createdScope = created?.scope || ticketScope;

      toast.success(`Ticket ${ticketCode} submitted (${createdScope === "platform" ? "Platform Support" : "HR Helpdesk"})`);

      setMessages((prev) => [
        ...prev,
        {
          id: `ticket-confirm-${Date.now()}`,
          sender: "ai",
          text: `Your support ticket **${ticketCode}** has been created under **${
            createdScope === "platform" ? "Platform Support" : "Internal HR Helpdesk"
          }** with priority **${ticketPriority.toUpperCase()}**.`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          mode: "live_engine",
          suggestedActions: [
            {
              label: createdScope === "platform" ? "Open Platform Support" : "Open My Helpdesk",
              href: createdScope === "platform" ? "/tenant/support" : "/me/helpdesk",
            },
          ],
        },
      ]);

      setTicketSubject("");
      setTicketDescription("");
      setTicketPriority("medium");
      await fetchRecentTickets();
      setActiveTab("history");
    } catch (error: any) {
      toast.error(error?.message || "Failed to submit support ticket");
    } finally {
      setTicketSubmitting(false);
    }
  };

  const totalRecentTickets = recentTickets.helpdeskTickets.length + recentTickets.platformTickets.length;

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end">
      {isOpen && (
        <div
          className={cn(
            "mb-3 flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-card text-foreground shadow-2xl transition-all duration-200",
            isExpanded
              ? "w-[560px] max-w-[calc(100vw-24px)] h-[650px] max-h-[calc(100vh-110px)]"
              : "w-[395px] max-w-[calc(100vw-24px)] h-[545px] max-h-[calc(100vh-110px)]",
          )}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-border/80 bg-gradient-to-r from-primary to-sky-600 px-4 py-3 text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 backdrop-blur-sm">
                <Bot className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-semibold">Support &amp; HR Assistant</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] font-medium">
                    <Sparkles className="h-2.5 w-2.5" />
                    {activeProviderLabel}
                  </span>
                </div>
                <p className="truncate text-[11px] text-white/80">
                  {profile?.tenant?.name || "Workspace"} &bull; Scoped live data &amp; tickets
                </p>
              </div>
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={handleResetChat}
                className="rounded-lg p-1.5 text-white/85 hover:bg-white/15 hover:text-white transition-colors"
                title="Start New Chat"
                aria-label="Start New Chat"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                className="rounded-lg p-1.5 text-white/85 hover:bg-white/15 hover:text-white transition-colors"
                title={isExpanded ? "Compact View" : "Expand View"}
                aria-label={isExpanded ? "Compact View" : "Expand View"}
              >
                {isExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1.5 text-white/85 hover:bg-white/15 hover:text-white transition-colors"
                title="Close Assistant"
                aria-label="Close Assistant"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-3 border-b border-border/80 bg-muted/40 p-1 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab("chat")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors",
                activeTab === "chat"
                  ? "bg-card text-foreground shadow-xs border border-border/70"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Chat
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("ticket")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors",
                activeTab === "ticket"
                  ? "bg-card text-foreground shadow-xs border border-border/70"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <LifeBuoy className="h-3.5 w-3.5" />
              Raise Ticket
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors",
                activeTab === "history"
                  ? "bg-card text-foreground shadow-xs border border-border/70"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Ticket className="h-3.5 w-3.5" />
              My Tickets
              {totalRecentTickets > 0 && (
                <span className="rounded-full bg-primary/10 px-1.5 py-0.2 text-[10px] font-semibold text-primary">
                  {totalRecentTickets}
                </span>
              )}
            </button>
          </div>

          {/* Tab 1: Chat */}
          {activeTab === "chat" && (
            <>
              <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-background/60">
                {messages.map((m, idx) => {
                  const isUser = m.sender === "user";
                  const previousUserPrompt =
                    !isUser && idx > 0 && messages[idx - 1]?.sender === "user" ? messages[idx - 1].text : "";
                  const hasExplicitEscalation = m.suggestedActions?.some((a) => a.action === "escalate_ticket");

                  return (
                    <div key={m.id} className={cn("flex flex-col", isUser ? "items-end" : "items-start")}>
                      <div
                        className={cn(
                          "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs shadow-xs",
                          isUser
                            ? "bg-primary text-primary-foreground rounded-br-sm"
                            : "bg-card border border-border/80 text-foreground rounded-tl-sm",
                        )}
                      >
                        {isUser ? (
                          <div className="whitespace-pre-wrap leading-relaxed">{m.text}</div>
                        ) : (
                          <FormattedBotMessage text={m.text} />
                        )}

                        {!isUser && m.suggestedActions && m.suggestedActions.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5 pt-2 border-t border-border/60">
                            {m.suggestedActions.map((act, aIdx) =>
                              act.action === "escalate_ticket" ? (
                                <button
                                  key={`${m.id}-act-${aIdx}`}
                                  type="button"
                                  onClick={() => handleOpenEscalation(act.prefill, previousUserPrompt)}
                                  className="inline-flex items-center gap-1 rounded-md border border-primary/25 bg-primary/10 px-2 py-1 text-[11px] font-medium text-primary hover:bg-primary/15 transition-colors"
                                >
                                  <LifeBuoy className="h-3 w-3" />
                                  {act.label}
                                </button>
                              ) : act.href ? (
                                <button
                                  key={`${m.id}-act-${aIdx}`}
                                  type="button"
                                  onClick={() => router.push(act.href!)}
                                  className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-muted/50 px-2 py-1 text-[11px] font-medium text-foreground hover:bg-muted transition-colors"
                                >
                                  {act.label}
                                  <ArrowUpRight className="h-3 w-3 text-muted-foreground" />
                                </button>
                              ) : null,
                            )}
                          </div>
                        )}
                      </div>

                      <div className="mt-1 flex items-center gap-2 px-1 text-[10px] text-muted-foreground">
                        {m.timestamp && <span>{m.timestamp}</span>}
                        {!isUser && m.id !== "welcome" && !hasExplicitEscalation && (
                          <button
                            type="button"
                            onClick={() => handleOpenEscalation(undefined, previousUserPrompt)}
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            <LifeBuoy className="h-2.5 w-2.5" />
                            Raise ticket
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {isLoading && (
                  <div className="flex items-start">
                    <div className="flex items-center gap-2 rounded-2xl rounded-tl-sm border border-border/80 bg-card px-3.5 py-2.5 text-xs text-muted-foreground shadow-xs">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                      Checking workspace records...
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Quick Prompts Bar */}
              {templates.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto border-t border-border/70 bg-muted/30 px-3 py-2">
                  {templates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleSend(tpl.prompt)}
                      disabled={isLoading}
                      className="shrink-0 rounded-full border border-border/80 bg-card px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:border-primary/40 hover:text-primary transition-colors disabled:opacity-50"
                      title={tpl.prompt}
                    >
                      {tpl.title}
                    </button>
                  ))}
                </div>
              )}

              {/* Input Footer */}
              <div className="border-t border-border/80 bg-card p-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSend();
                  }}
                  className="flex items-center gap-2"
                >
                  <Input
                    value={inputPrompt}
                    onChange={(e) => setInputPrompt(e.target.value)}
                    placeholder="Ask about leave, payslips, attendance, or HR..."
                    disabled={isLoading}
                    className="h-9 text-xs"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isLoading || !inputPrompt.trim()}
                    className="h-9 px-3"
                    aria-label="Send message"
                  >
                    {isLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  </Button>
                </form>
              </div>
            </>
          )}

          {/* Tab 2: Raise Ticket */}
          {activeTab === "ticket" && (
            <form onSubmit={handleSubmitTicket} className="flex-1 overflow-y-auto p-4 space-y-3 bg-background/60">
              <div className="rounded-xl border border-border/80 bg-card p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground">Submit Support Request</span>
                  <Badge variant="outline" className="text-[10px]">
                    {ticketScope === "platform" ? "Platform Support" : "Internal HR Helpdesk"}
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Creates a tracked support ticket immediately without leaving your current screen.
                </p>
              </div>

              {!hasEmployeeProfile && ticketScope === "helpdesk" && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/10 p-2.5 text-[11px] text-amber-700 dark:text-amber-400">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    Your user account is not linked to an Employee profile yet, so Internal HR Helpdesk tickets require
                    employee onboarding.{" "}
                    {canEscalatePlatform
                      ? "Switch Scope to Platform Support to contact Master SaaS Support."
                      : "Ask HR to link your employee profile."}
                  </div>
                </div>
              )}

              {canEscalatePlatform && (
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-muted-foreground">Destination Queue</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setTicketScope("helpdesk")}
                      className={cn(
                        "rounded-lg border px-2.5 py-2 text-left text-xs transition-colors",
                        ticketScope === "helpdesk"
                          ? "border-primary bg-primary/10 text-primary font-medium"
                          : "border-border/80 bg-card text-muted-foreground hover:text-foreground",
                      )}
                    >
                      Internal HR Helpdesk
                    </button>
                    <button
                      type="button"
                      onClick={() => setTicketScope("platform")}
                      className={cn(
                        "rounded-lg border px-2.5 py-2 text-left text-xs transition-colors",
                        ticketScope === "platform"
                          ? "border-primary bg-primary/10 text-primary font-medium"
                          : "border-border/80 bg-card text-muted-foreground hover:text-foreground",
                      )}
                    >
                      Platform SaaS Support
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground" htmlFor="chatbot-ticket-subject">
                  Subject
                </label>
                <Input
                  id="chatbot-ticket-subject"
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  placeholder="Short summary of your issue"
                  maxLength={140}
                  className="h-9 text-xs bg-card"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-muted-foreground" htmlFor="chatbot-ticket-category">
                    Category
                  </label>
                  <select
                    id="chatbot-ticket-category"
                    value={ticketCategory}
                    onChange={(e) => setTicketCategory(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:border-ring"
                  >
                    <option value="Leave & Attendance">Leave &amp; Attendance</option>
                    <option value="Payroll & Salary">Payroll &amp; Salary</option>
                    <option value="HR Policies">HR Policies</option>
                    <option value="IT & Hardware">IT &amp; Hardware</option>
                    <option value="Workplace & Facilities">Workplace &amp; Facilities</option>
                    <option value="Billing & Subscription">Billing &amp; Subscription</option>
                    <option value="Bug Report">Bug Report</option>
                    <option value="General">General</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-muted-foreground" htmlFor="chatbot-ticket-priority">
                    Priority
                  </label>
                  <select
                    id="chatbot-ticket-priority"
                    value={ticketPriority}
                    onChange={(e) => setTicketPriority(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:border-ring"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground" htmlFor="chatbot-ticket-description">
                  Description
                </label>
                <Textarea
                  id="chatbot-ticket-description"
                  value={ticketDescription}
                  onChange={(e) => setTicketDescription(e.target.value)}
                  placeholder="Describe the issue, dates affected, or steps to reproduce..."
                  rows={4}
                  className="text-xs bg-card resize-none"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button type="button" variant="outline" size="sm" onClick={() => setActiveTab("chat")}>
                  Back to Chat
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={ticketSubmitting || (!hasEmployeeProfile && ticketScope === "helpdesk")}
                >
                  {ticketSubmitting ? (
                    <>
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                      Submit Ticket
                    </>
                  )}
                </Button>
              </div>
            </form>
          )}

          {/* Tab 3: My Tickets */}
          {activeTab === "history" && (
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-background/60">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">Recent Support Tickets</span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={fetchRecentTickets}
                    disabled={ticketsLoading}
                  >
                    <RefreshCw className={cn("mr-1 h-3 w-3", ticketsLoading && "animate-spin")} />
                    Refresh
                  </Button>
                  <Button type="button" variant="soft" size="xs" onClick={() => setActiveTab("ticket")}>
                    New Ticket
                  </Button>
                </div>
              </div>

              {ticketsLoading && totalRecentTickets === 0 ? (
                <div className="flex items-center justify-center py-10 text-xs text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" />
                  Loading your tickets...
                </div>
              ) : totalRecentTickets === 0 ? (
                <div className="rounded-xl border border-dashed border-border/80 bg-card p-6 text-center space-y-2">
                  <Ticket className="mx-auto h-7 w-7 text-muted-foreground/70" />
                  <p className="text-xs font-medium text-foreground">No support tickets yet</p>
                  <p className="text-[11px] text-muted-foreground">
                    Ask a question in Chat or switch to Raise Ticket to submit an HR or platform request.
                  </p>
                  <Button type="button" variant="primary" size="xs" onClick={() => setActiveTab("ticket")}>
                    Create First Ticket
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {recentTickets.helpdeskTickets.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between px-0.5">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          HR Helpdesk
                        </span>
                        <button
                          type="button"
                          onClick={() => router.push("/me/helpdesk")}
                          className="inline-flex items-center gap-0.5 text-[11px] font-medium text-primary hover:underline"
                        >
                          View All
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      </div>
                      {recentTickets.helpdeskTickets.map((t) => (
                        <div
                          key={t.id}
                          className="rounded-xl border border-border/80 bg-card p-2.5 space-y-1.5 shadow-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[10px] font-semibold text-primary">
                                  {t.ticketCode}
                                </span>
                                <span className="text-[10px] text-muted-foreground capitalize">
                                  &bull; {t.category || t.requestType?.replace(/_/g, " ") || "Platform"}
                                </span>
                              </div>
                              <p className="truncate text-xs font-medium text-foreground">{t.subject}</p>
                            </div>
                            <span
                              className={cn(
                                "shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-medium capitalize",
                                getTicketStatusBadgeClass(t.status),
                              )}
                            >
                              {t.status.replace("_", " ")}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                            <span
                              className={cn(
                                "rounded border px-1.5 py-0.5 capitalize",
                                getPriorityBadgeClass(t.priority),
                              )}
                            >
                              {t.priority}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-2.5 w-2.5" />
                              {new Date(t.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {recentTickets.platformTickets.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between px-0.5">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Platform Support
                        </span>
                        <button
                          type="button"
                          onClick={() => router.push("/tenant/support")}
                          className="inline-flex items-center gap-0.5 text-[11px] font-medium text-primary hover:underline"
                        >
                          View All
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      </div>
                      {recentTickets.platformTickets.map((t) => (
                        <div
                          key={t.id}
                          className="rounded-xl border border-border/80 bg-card p-2.5 space-y-1.5 shadow-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[10px] font-semibold text-primary">
                                  {t.ticketCode}
                                </span>
                                <span className="text-[10px] text-muted-foreground capitalize">
                                  &bull; {t.category || t.requestType?.replace(/_/g, " ") || "Platform"}
                                </span>
                              </div>
                              <p className="truncate text-xs font-medium text-foreground">{t.subject}</p>
                            </div>
                            <span
                              className={cn(
                                "shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-medium capitalize",
                                getTicketStatusBadgeClass(t.status),
                              )}
                            >
                              {t.status.replace("_", " ")}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                            <span
                              className={cn(
                                "rounded border px-1.5 py-0.5 capitalize",
                                getPriorityBadgeClass(t.priority),
                              )}
                            >
                              {t.priority}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-2.5 w-2.5" />
                              {new Date(t.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="group flex h-12 items-center gap-2 rounded-full bg-gradient-to-r from-primary to-sky-600 px-4 text-white shadow-lg shadow-primary/25 transition-all hover:scale-[1.03] hover:shadow-xl active:scale-95"
        aria-label={isOpen ? "Close Support Assistant" : "Open Support Assistant"}
      >
        {isOpen ? <X className="h-5 w-5" /> : <Bot className="h-5 w-5" />}
        {!isOpen && <span className="text-xs font-semibold tracking-wide">Support AI</span>}
      </button>
    </div>
  );
}

export default AICopilotWidget;
