"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Loader2, Send, ExternalLink } from "lucide-react";
import { api } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

interface SenderOption {
  id: string;
  kind: "platform" | "account" | "shared";
  email: string;
  name: string;
  label?: string;
  provider: string;
  status: string;
  selectable: boolean;
  entitled: boolean;
  isPlatformDefault?: boolean;
  isDefault?: boolean;
  notice?: string;
}

const MODULE_LABELS: Record<string, string> = {
  finance: "Finance",
  crm: "CRM",
  recruitment: "Recruitment",
  hr: "HR",
  projects: "Projects",
  helpdesk: "Helpdesk",
  procurement: "Procurement",
  training: "Training",
  performance: "Performance",
  calendar: "Calendar",
  payroll: "Payroll",
  attendance: "Attendance",
  general: "General",
};

const selectClass =
  "min-h-[44px] w-full rounded-md border border-input bg-background px-3 py-2 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

export function MailPreferencesCard() {
  const qc = useQueryClient();
  const [defaultSenderId, setDefaultSenderId] = useState("");
  const [moduleSenders, setModuleSenders] = useState<Record<string, string>>({});

  const { data: senderData, isLoading: sendersLoading } = useQuery<any>({
    queryKey: ["mail-senders", "general"],
    queryFn: async () => api.get("/mail/senders", { params: { module: "general" } }),
    retry: 1,
  });

  const { data: prefData, isLoading: prefsLoading } = useQuery<any>({
    queryKey: ["mail-preferences-self"],
    queryFn: async () => api.get("/mail/preferences"),
    retry: 1,
  });

  useEffect(() => {
    if (!prefData) return;
    const prefs = prefData.preferences || {};
    setDefaultSenderId(typeof prefs.defaultSenderId === "string" ? prefs.defaultSenderId : "");
    setModuleSenders(prefs.moduleSenders && typeof prefs.moduleSenders === "object" ? prefs.moduleSenders : {});
  }, [prefData]);

  const senders: SenderOption[] = Array.isArray(senderData?.senders) ? senderData.senders : [];
  const selectableSenders = useMemo(
    () => senders.filter((s) => s.selectable),
    [senders]
  );
  const modules: string[] = Array.isArray(senderData?.modules) ? senderData.modules : Object.keys(MODULE_LABELS);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: any = {};
      if (defaultSenderId) payload.defaultSenderId = defaultSenderId;
      const cleanModules: Record<string, string> = {};
      for (const [mod, id] of Object.entries(moduleSenders)) {
        if (id) cleanModules[mod] = id;
      }
      payload.moduleSenders = cleanModules;
      return api.put("/mail/preferences", payload);
    },
    onSuccess: () => {
      toast.success("Mail sender preferences saved.");
      qc.invalidateQueries({ queryKey: ["mail-preferences-self"] });
      qc.invalidateQueries({ queryKey: ["mail-senders", "general"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save sender preferences."),
  });

  const isLoading = sendersLoading || prefsLoading;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <Send className="size-4 text-primary" /> My Preferred Senders
        </CardTitle>
        <CardDescription className="text-xs">
          Choose the sender used by default when you compose business email. Explicit sender selection in the composer always takes precedence.
          If your preferred mailbox loses access or entitlement, the next authorized sender is resolved automatically (down to MasterHRMS Default Mail).
          Tenant administrators configure module-wide defaults in{" "}
          <Link href="/tenant/mail-settings" className="text-primary hover:underline inline-flex items-center gap-1">
            Tenant Mail Settings <ExternalLink className="size-3" />
          </Link>.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground py-4">
            <Loader2 className="size-4 animate-spin" /> Loading available senders...
          </div>
        ) : (
          <>
            {senders.some((s) => !s.selectable) && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                Mailboxes marked as requiring reconnection or missing an add-on cannot be selected as active senders until reconnected above. MasterHRMS Default Mail remains available.
              </div>
            )}

            <div className="space-y-1.5 max-w-lg">
              <Label htmlFor="mail-pref-default-sender" className="text-sm font-medium">Preferred Default Sender</Label>
              <select
                id="mail-pref-default-sender"
                name="defaultSenderId"
                className={selectClass}
                value={defaultSenderId}
                onChange={(e) => setDefaultSenderId(e.target.value)}
              >
                <option value="">Automatic (use tenant/module default)</option>
                {selectableSenders.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label || s.name} — {s.email}
                    {s.isPlatformDefault ? " (MasterHRMS Default Mail)" : ` (${s.provider})`}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-muted-foreground">
                Only senders you are currently authorized to use are listed.
                {senderData?.platformDefault && (
                  <> Default Mail is always available: {senderData.platformDefault.fromEmail}.</>
                )}
              </p>
            </div>

            <div className="space-y-2.5">
              <p className="text-sm font-medium text-foreground">Per-Module Sender Overrides (optional)</p>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {modules.map((mod) => {
                  const selectId = `mail-pref-module-${mod}`;
                  return (
                  <div key={mod} className="space-y-1.5">
                    <Label htmlFor={selectId} className="text-xs text-muted-foreground capitalize block">{MODULE_LABELS[mod] || mod}</Label>
                    <select
                      id={selectId}
                      name={`moduleSender_${mod}`}
                      className={selectClass}
                      value={moduleSenders[mod] || ""}
                      onChange={(e) =>
                        setModuleSenders((prev) => ({ ...prev, [mod]: e.target.value }))
                      }
                    >
                      <option value="">Use my default / tenant routing</option>
                      {selectableSenders.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label || s.name} — {s.email}
                        </option>
                      ))}
                    </select>
                  </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-muted-foreground">
                External mailboxes require an active Mail add-on; MasterHRMS Default Mail works without any add-on.
              </p>
              <Button
                type="button"
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending}
                className="min-h-[44px] gap-1.5 shrink-0"
              >
                {saveMutation.isPending ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
                Save Preferences
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
