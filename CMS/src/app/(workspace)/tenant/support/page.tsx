"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { format } from "date-fns";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  HelpCircle,
  Send,
  RefreshCw,
  CheckCircle2,
  Clock,
  MessageSquare,
} from "lucide-react";
import { toast } from "sonner";

interface TicketMessage {
  id: string;
  senderType: string;
  senderName: string;
  message: string;
  createdAt?: string;
}

interface PlatformTicket {
  id: string;
  ticketCode?: string;
  subject: string;
  requestType?: string;
  priority: string;
  status?: string;
  createdAt?: string;
  messages?: TicketMessage[];
}

function getErrMsg(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

function statusVariant(status?: string): "success" | "warning" | "info" | "soft" {
  const s = String(status || "").toLowerCase();
  if (s === "resolved" || s === "closed") return "success";
  if (s === "in_progress") return "info";
  if (s === "on_hold") return "warning";
  return "soft";
}

export default function TenantSupportPage() {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    subject: "",
    requestType: "Access Issue",
    priority: "medium",
    message: "",
  });
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");

  const { data: tickets = [], isLoading, refetch } = useQuery<PlatformTicket[]>({
    queryKey: ["tenant-platform-support-tickets"],
    queryFn: async () => {
      const res = await api.get<unknown>("/api/support/platform/tickets");
      return unwrapArray<PlatformTicket>(res);
    },
  });

  const createTicketMutation = useMutation({
    mutationFn: async () => {
      return api.post<PlatformTicket & { data?: PlatformTicket }>("/api/support/platform/tickets", {
        subject: form.subject.trim(),
        requestType: form.requestType,
        priority: form.priority,
        message: form.message.trim(),
      });
    },
    onSuccess: (created) => {
      const ticketCode = created?.ticketCode || created?.data?.ticketCode || "Created";
      toast.success(`Support ticket ${ticketCode} submitted to Platform Engineering.`);
      setForm({ subject: "", requestType: "Access Issue", priority: "medium", message: "" });
      qc.invalidateQueries({ queryKey: ["tenant-platform-support-tickets"] });
      const createdId = created?.id || created?.data?.id;
      if (createdId) setSelectedTicketId(createdId);
    },
    onError: (err: unknown) => {
      toast.error(getErrMsg(err, "Failed to submit support ticket."));
    },
  });

  const replyMutation = useMutation({
    mutationFn: async () => {
      if (!selectedTicketId) throw new Error("No ticket selected");
      return api.post(`/api/support/platform/tickets/${selectedTicketId}/messages`, {
        message: replyText.trim(),
      });
    },
    onSuccess: () => {
      setReplyText("");
      toast.success("Reply added to ticket.");
      qc.invalidateQueries({ queryKey: ["tenant-platform-support-tickets"] });
    },
    onError: (err: unknown) => {
      toast.error(getErrMsg(err, "Failed to send reply."));
    },
  });

  const selectedTicket =
    tickets.find((t) => t.id === selectedTicketId) || tickets[0] || null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.subject.trim() || !form.message.trim()) {
      toast.error("Subject and description are required.");
      return;
    }
    createTicketMutation.mutate();
  };

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Priority Platform Support"
        description="Raise support requests directly to Platform Engineering and track real-time ticket updates."
        actions={
          <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5">
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Tickets
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5 border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <HelpCircle className="h-4 w-4 text-primary" />
              Open Priority Support Ticket
            </CardTitle>
            <CardDescription className="text-xs">
              Tickets are logged to Platform Operations with full workspace audit context.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Issue Subject</Label>
                <Input
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  placeholder="Brief summary of the request or issue..."
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Request Category</Label>
                  <Select
                    value={form.requestType}
                    onValueChange={(v) => setForm({ ...form, requestType: v })}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Access Issue">Access Issue</SelectItem>
                      <SelectItem value="Addon Activation">Addon Activation</SelectItem>
                      <SelectItem value="Billing Inquiry">Billing Inquiry</SelectItem>
                      <SelectItem value="Technical Incident">Technical Incident</SelectItem>
                      <SelectItem value="Custom Domain / SSO">Custom Domain / SSO</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Priority</Label>
                  <Select
                    value={form.priority}
                    onValueChange={(v) => setForm({ ...form, priority: v })}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                      <SelectItem value="urgent">Urgent</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Detailed Description</Label>
                <Textarea
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  rows={4}
                  placeholder="Include reproduction steps, affected module, or timestamps..."
                  required
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                disabled={createTicketMutation.isPending}
                className="w-full gap-2"
              >
                <Send className="h-4 w-4" />
                {createTicketMutation.isPending ? "Submitting..." : "Submit Support Ticket"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7 border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-primary" />
                Workspace Support Tickets ({tickets.length})
              </span>
            </CardTitle>
            <CardDescription className="text-xs">
              Select a ticket to inspect conversation updates or post a follow-up message.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isLoading ? (
              <div className="py-8 text-center text-xs text-muted-foreground">Loading support tickets...</div>
            ) : tickets.length === 0 ? (
              <div className="py-10 text-center space-y-2 border border-dashed border-border rounded-lg">
                <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
                <p className="text-sm font-medium text-foreground">No support tickets logged yet</p>
                <p className="text-xs text-muted-foreground">
                  Use the form on the left if you need assistance from Platform Engineering.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-5 space-y-2 max-h-96 overflow-y-auto pr-1">
                  {tickets.map((t) => {
                    const active = selectedTicket?.id === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTicketId(t.id)}
                        className={`w-full text-left p-3 rounded-lg border transition-colors ${
                          active
                            ? "border-primary bg-primary/5"
                            : "border-border/80 hover:bg-muted/40"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[11px] font-mono font-semibold text-primary">
                            {t.ticketCode || "TIC"}
                          </span>
                          <Badge variant={statusVariant(t.status)} className="text-[10px]">
                            {String(t.status || "open").replace(/_/g, " ")}
                          </Badge>
                        </div>
                        <p className="text-xs font-semibold text-foreground line-clamp-1">{t.subject}</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {t.createdAt ? format(new Date(t.createdAt), "dd MMM yyyy") : "—"} · {t.priority}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {selectedTicket && (
                  <div className="md:col-span-7 flex flex-col justify-between border border-border/80 rounded-lg p-3.5 bg-muted/20">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2 border-b border-border/60 pb-2">
                        <div>
                          <p className="text-xs font-mono text-primary">{selectedTicket.ticketCode}</p>
                          <h4 className="text-sm font-semibold text-foreground">{selectedTicket.subject}</h4>
                          <p className="text-[11px] text-muted-foreground">
                            {selectedTicket.requestType} · Priority: {selectedTicket.priority}
                          </p>
                        </div>
                        <Badge variant={statusVariant(selectedTicket.status)}>
                          {String(selectedTicket.status || "open").replace(/_/g, " ")}
                        </Badge>
                      </div>

                      <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                        {(selectedTicket.messages || []).map((msg) => (
                          <div
                            key={msg.id}
                            className={`rounded-lg p-2.5 text-xs ${
                              msg.senderType === "super_admin"
                                ? "bg-primary/10 border border-primary/20"
                                : "bg-card border border-border/80"
                            }`}
                          >
                            <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-1">
                              <span className="font-semibold text-foreground">{msg.senderName}</span>
                              <span>
                                {msg.createdAt ? format(new Date(msg.createdAt), "dd MMM HH:mm") : ""}
                              </span>
                            </div>
                            <p className="text-foreground whitespace-pre-wrap">{msg.message}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 mt-3 border-t border-border/60 flex gap-2">
                      <Input
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Write a follow-up message..."
                        className="h-8 text-xs"
                      />
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={!replyText.trim() || replyMutation.isPending}
                        onClick={() => replyMutation.mutate()}
                        className="h-8 px-3 text-xs shrink-0"
                      >
                        Send
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
