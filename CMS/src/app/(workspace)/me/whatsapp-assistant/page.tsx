"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { toast } from "sonner";

const EMPLOYEE_SHORTCUTS = [
  "LEAVE BALANCE",
  "ATTENDANCE",
  "PAYSLIP",
  "FORM 130",
  "PENDING APPROVALS",
  "MENU",
];

export default function MeWhatsappAssistantPage() {
  const queryClient = useQueryClient();
  const [inputText, setInputText] = useState("");

  const { data: chatRes, isLoading, error } = useQuery<any>({
    queryKey: ["me-whatsapp-assistant"],
    queryFn: async () => {
      const res: any = await api.get("/me/whatsapp-bot/my-chat");
      return res?.data || res || {};
    },
    retry: false,
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const logs: any[] = Array.isArray(chatRes?.logs) ? chatRes.logs : [];

  const sendMut = useMutation({
    mutationFn: async (textOverride?: string) =>
      api.post("/me/whatsapp-bot/send", { message: (textOverride ?? inputText).trim() }),
    onSuccess: () => {
      setInputText("");
      queryClient.invalidateQueries({ queryKey: ["me-whatsapp-assistant"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to send command."),
  });

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="WhatsApp HR Assistant"
        description="Check leave balances, apply for leave, view payslips & Form 130, create helpdesk tickets, or approve team requests via simple chat commands."
      />

      {addonLocked ? (
        <Alert variant="warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>The <code>whatsapp-ess-bot</code> add-on is not enabled for your organization yet.</span>
            <Link href="/tenant/addon">
              <Button size="sm" variant="primary">Open Marketplace</Button>
            </Link>
          </div>
        </Alert>
      ) : (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader className="pb-3 border-b border-border/60">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-full bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
                  <i className="ph ph-whatsapp-logo text-xl" />
                </div>
                <div>
                  <CardTitle className="text-base font-semibold">MasterHRMS Conversational ESS Bot</CardTitle>
                  <CardDescription className="text-xs">Live connected to your Leave, Attendance, Payroll, and Helpdesk records.</CardDescription>
                </div>
              </div>
              <Badge variant="success">Online</Badge>
            </div>
          </CardHeader>

          <CardContent className="p-4 space-y-4">
            {/* Quick Action Pills */}
            <div className="flex flex-wrap gap-1.5">
              {EMPLOYEE_SHORTCUTS.map((cmd) => (
                <Button
                  key={cmd}
                  size="xs"
                  variant="outline"
                  disabled={sendMut.isPending}
                  onClick={() => sendMut.mutate(cmd)}
                >
                  {cmd}
                </Button>
              ))}
            </div>

            {/* Chat Transcript */}
            <div className="min-h-[320px] max-h-[460px] overflow-y-auto space-y-3 p-3 rounded-xl bg-muted/30 border border-border/60">
              {isLoading ? (
                <p className="text-xs text-muted-foreground text-center py-8">Loading chat...</p>
              ) : logs.length === 0 ? (
                <div className="text-center py-10 text-muted-foreground space-y-1">
                  <i className="ph ph-chat-circle-dots text-3xl opacity-60" />
                  <p className="text-sm font-medium text-foreground">Start a conversation</p>
                  <p className="text-xs">Tap any quick command above or type <code>MENU</code> to see available HR actions.</p>
                </div>
              ) : (
                logs.map((entry) => (
                  <div key={entry.id} className="space-y-2">
                    <div className="flex justify-end">
                      <div className="max-w-[80%] rounded-xl rounded-tr-none bg-primary text-primary-foreground px-3.5 py-2 text-xs">
                        {entry.rawMessage}
                      </div>
                    </div>
                    <div className="flex justify-start">
                      <div className="max-w-[85%] rounded-xl rounded-tl-none bg-card border border-border px-3.5 py-2.5 text-xs space-y-1 shadow-xs">
                        <pre className="whitespace-pre-wrap font-sans text-foreground leading-relaxed">{entry.replyText}</pre>
                        <div className="text-[10px] text-muted-foreground">
                          {new Date(entry.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} • {entry.parsedIntent}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Composer */}
            <div className="flex gap-2">
              <input
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && inputText.trim()) sendMut.mutate(undefined);
                }}
                placeholder="Type a command (e.g., APPLY LEAVE 1 CL Personal work or TICKET Laptop issue)..."
                className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
              <Button variant="primary" disabled={!inputText.trim() || sendMut.isPending} onClick={() => sendMut.mutate(undefined)}>
                <i className="ph ph-paper-plane-right mr-1.5" />
                Send
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
