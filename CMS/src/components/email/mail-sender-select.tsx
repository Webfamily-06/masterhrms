"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

export interface MailSenderOption {
  id: string;
  kind: "platform" | "account" | "shared";
  email: string;
  name: string;
  label: string;
  provider: string;
  status: string;
  selectable: boolean;
  isDefault?: boolean;
  isPlatformDefault?: boolean;
  entitled?: boolean;
  notice?: string;
}

interface MailSenderSelectProps {
  module?: string;
  value: string;
  onChange: (senderId: string) => void;
  disabled?: boolean;
  id?: string;
  name?: string;
  label?: string;
  allowSetDefault?: boolean;
}

export function MailSenderSelect({
  module = "general",
  value,
  onChange,
  disabled = false,
  id = "module-mail-sender-select",
  name = "requestedSenderId",
  label = "From Email",
  allowSetDefault = true,
}: MailSenderSelectProps) {
  const qc = useQueryClient();
  const [savingDefault, setSavingDefault] = useState(false);

  const { data: senderData, isLoading } = useQuery<any>({
    queryKey: ["mail-senders", module],
    queryFn: async () => api.get("/mail/senders", { params: { module } }),
    staleTime: 30_000,
    retry: 1,
  });

  const senders: MailSenderOption[] = Array.isArray(senderData?.senders) ? senderData.senders : [];
  const defaultSenderId: string = senderData?.defaultSenderId || "platform";

  useEffect(() => {
    if (!senders.length) return;
    const current = senders.find((s) => s.id === value && s.selectable);
    if (current) return;
    const preferred = senders.find((s) => s.id === defaultSenderId && s.selectable);
    const fallback = senders.find((s) => s.selectable);
    const next = preferred?.id || fallback?.id || "platform";
    if (next && next !== value) {
      onChange(next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultSenderId, senders.length]);

  const activeSender = senders.find((s) => s.id === value) || senders.find((s) => s.id === defaultSenderId) || null;

  const setDefaultMutation = useMutation({
    mutationFn: async (senderId: string) => {
      setSavingDefault(true);
      return api.put("/mail/preferences", {
        moduleSenders: { [module]: senderId },
      });
    },
    onSuccess: () => {
      toast.success(`Saved as default sender for ${module}.`);
      qc.invalidateQueries({ queryKey: ["mail-senders"] });
      qc.invalidateQueries({ queryKey: ["mail-preferences"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save default sender."),
    onSettled: () => setSavingDefault(false),
  });

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="text-xs font-semibold text-foreground flex items-center gap-1.5">
          {label}
          {activeSender?.isPlatformDefault && (
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
              Default Mail
            </Badge>
          )}
        </Label>
        {allowSetDefault && activeSender?.selectable && (
          <button
            type="button"
            disabled={disabled || savingDefault || activeSender.id === defaultSenderId}
            onClick={() => setDefaultMutation.mutate(activeSender.id)}
            className="text-[11px] font-medium text-primary hover:underline disabled:text-muted-foreground disabled:no-underline disabled:cursor-default inline-flex items-center gap-1"
          >
            {savingDefault ? (
              <>
                <Loader2 className="size-3 animate-spin" /> Saving...
              </>
            ) : activeSender.id === defaultSenderId ? (
              <>
                <Check className="size-3" /> Module default
              </>
            ) : (
              "Set as default"
            )}
          </button>
        )}
      </div>

      <select
        id={id}
        name={name}
        disabled={disabled || isLoading}
        value={value || defaultSenderId}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-[44px] w-full rounded-md border border-input bg-background px-3 py-2 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
      >
        {senders.length === 0 && (
          <option value="platform">MasterHRMS Default Mail</option>
        )}
        {senders.map((s) => (
          <option key={s.id} value={s.id} disabled={!s.selectable}>
            {s.label || s.name} — {s.email}
            {s.isPlatformDefault ? " (MasterHRMS Default Mail)" : ` (${s.provider})`}
            {!s.selectable ? " [Unavailable — reconnect or add-on required]" : ""}
          </option>
        ))}
      </select>

      {activeSender?.notice && (
        <p className="text-[11px] text-muted-foreground leading-snug">{activeSender.notice}</p>
      )}
    </div>
  );
}
